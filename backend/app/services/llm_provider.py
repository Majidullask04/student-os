import os
import time
import json
import httpx
from typing import Optional, Dict, Any, Tuple, List
from sqlalchemy import select
from app.core.config import settings
from app.core.security import decrypt_api_key
from app.db.session import async_session_factory
from app.models.auth import UserAIProvider

class LLMProviderAdapter:
    """
    Unified Zero-Cost Pluggable AI Provider Layer.
    Resolves the user's active AI credentials in priority order:
    1. Mode 1: OpenRouter OAuth PKCE (user's own free/selected models)
    2. Mode 2: Encrypted BYOK (Google Gemini, Groq, OpenAI)
    3. Mode 3: Local Ollama / LM Studio (http://localhost:11434/v1)
    4. Mode 4: Platform default GEMINI_API_KEY (if configured by owner)
    5. Mode 5: Zero-Key Manual JSON Bridge (copy prompt / paste JSON)
    """

    async def get_active_provider_for_user(self, user_id: Optional[str]) -> Optional[Dict[str, Any]]:
        """Resolves active user AI provider from DB with decrypted API key."""
        if not user_id:
            return None

        async with async_session_factory() as session:
            stmt = select(UserAIProvider).where(
                UserAIProvider.user_id == user_id,
                UserAIProvider.is_active.is_(True)
            ).order_by(UserAIProvider.created_at.desc())
            res = await session.execute(stmt)
            provider_record = res.scalar_one_or_none()

            if not provider_record:
                return None

            api_key = ""
            if provider_record.encrypted_api_key:
                try:
                    api_key = decrypt_api_key(provider_record.encrypted_api_key)
                except Exception as e:
                    print(f"[LLMProvider] Failed to decrypt user key: {e}")

            return {
                "id": provider_record.id,
                "provider": provider_record.provider,
                "api_key": api_key,
                "base_url": provider_record.base_url,
                "default_model": provider_record.default_model,
            }

    async def generate_text(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        user_id: Optional[str] = None,
        temperature: float = 0.7,
        json_mode: bool = False,
        model_override: Optional[str] = None
    ) -> Tuple[str, Dict[str, Any]]:
        """
        Generates text using the resolved active provider.
        Returns: (generated_text, telemetry_dict)
        telemetry_dict contains: {latency_ms, prompt_tokens, completion_tokens, total_tokens, model, provider}
        """
        start_time = time.perf_counter()
        active = await self.get_active_provider_for_user(user_id)

        # Fallback to platform Gemini key if user has no provider configured
        if not active and settings.GEMINI_API_KEY:
            active = {
                "provider": "gemini",
                "api_key": settings.GEMINI_API_KEY,
                "base_url": None,
                "default_model": "gemini-1.5-flash",
            }

        # If no active provider and no platform key, return informative error or mock response in test mode
        if not active:
            if settings.TESTING:
                latency_ms = int((time.perf_counter() - start_time) * 1000)
                if json_mode:
                    mock_payload: Dict[str, Any] = {
                        "status": "test_ok",
                        "content": "Sample generated output",
                    }
                    if "project" in prompt.lower() or "milestones" in prompt.lower():
                        mock_payload.update({
                            "title": "FastAPI Portfolio Service",
                            "description": "Production-ready API service with automated tests.",
                            "role": "Backend Engineer",
                            "difficulty": "Intermediate",
                            "technologies": ["Python", "FastAPI", "SQLAlchemy"],
                            "architecture": "Async REST service with relational persistence.",
                            "milestones": [
                                "1. Design Spec",
                                "2. Core Logic",
                                "3. Testing & CI/CD",
                                "4. Deploy",
                            ],
                        })
                    mock_content = json.dumps(mock_payload)
                else:
                    mock_content = "Sample generated output for testing."
                return mock_content, {
                    "latency_ms": max(latency_ms, 5),
                    "prompt_tokens": len(prompt.split()),
                    "completion_tokens": len(mock_content.split()),
                    "total_tokens": len(prompt.split()) + len(mock_content.split()),
                    "model": "test-mock",
                    "provider": "mock"
                }
            raise ValueError(
                "No AI provider configured. Please connect an OpenRouter account or add a free-tier Gemini API key in Settings -> AI Provider."
            )

        provider = active["provider"].lower()
        api_key = active.get("api_key", "")
        model = model_override or active.get("default_model") or "gemini-1.5-flash"
        base_url = active.get("base_url")

        content, usage = await self._call_provider(
            provider=provider,
            api_key=api_key,
            base_url=base_url,
            model=model,
            prompt=prompt,
            system_prompt=system_prompt,
            temperature=temperature,
            json_mode=json_mode
        )

        latency_ms = int((time.perf_counter() - start_time) * 1000)
        telemetry = {
            "latency_ms": latency_ms,
            "prompt_tokens": usage.get("prompt_tokens", len(prompt) // 4),
            "completion_tokens": usage.get("completion_tokens", len(content) // 4),
            "total_tokens": usage.get("total_tokens", (len(prompt) + len(content)) // 4),
            "model": model,
            "provider": provider
        }
        return content, telemetry

    async def _call_provider(
        self,
        provider: str,
        api_key: str,
        base_url: Optional[str],
        model: str,
        prompt: str,
        system_prompt: Optional[str],
        temperature: float,
        json_mode: bool
    ) -> Tuple[str, Dict[str, Any]]:
        """Direct HTTP dispatcher across OpenRouter, Gemini, Groq, OpenAI, and Ollama."""
        async with httpx.AsyncClient(timeout=60.0) as client:
            # 1. OpenRouter, Groq, OpenAI, Ollama (OpenAI-compatible /v1/chat/completions)
            if provider in ("openrouter", "groq", "openai", "ollama"):
                endpoint = base_url
                if not endpoint:
                    if provider == "openrouter":
                        endpoint = "https://openrouter.ai/api/v1/chat/completions"
                    elif provider == "groq":
                        endpoint = "https://api.groq.com/openai/v1/chat/completions"
                    elif provider == "openai":
                        endpoint = "https://api.openai.com/v1/chat/completions"
                    elif provider == "ollama":
                        endpoint = "http://localhost:11434/v1/chat/completions"

                if not endpoint.endswith("/chat/completions"):
                    endpoint = endpoint.rstrip("/") + "/chat/completions"

                messages = []
                if system_prompt:
                    messages.append({"role": "system", "content": system_prompt})
                messages.append({"role": "user", "content": prompt})

                headers = {"Content-Type": "application/json"}
                if api_key:
                    headers["Authorization"] = f"Bearer {api_key}"
                if provider == "openrouter":
                    headers["HTTP-Referer"] = "https://student-os.dev"
                    headers["X-Title"] = "Student OS"

                payload: Dict[str, Any] = {
                    "model": model,
                    "messages": messages,
                    "temperature": temperature,
                }
                if json_mode:
                    payload["response_format"] = {"type": "json_object"}

                res = await client.post(endpoint, json=payload, headers=headers)
                if res.status_code >= 400:
                    raise ValueError(f"AI Provider ({provider}) returned error {res.status_code}: {res.text}")

                data = res.json()
                content = data["choices"][0]["message"]["content"]
                usage = data.get("usage", {})
                return content, usage

            # 2. Google Gemini API (Direct REST endpoint)
            elif provider == "gemini":
                api_model = model or "gemini-1.5-flash"
                if not api_model.startswith("models/"):
                    api_model = f"models/{api_model}"
                url = f"https://generativelanguage.googleapis.com/v1beta/{api_model}:generateContent?key={api_key}"

                contents = []
                if system_prompt:
                    contents.append({"role": "user", "parts": [{"text": f"System Instructions: {system_prompt}"}]})
                contents.append({"role": "user", "parts": [{"text": prompt}]})

                generation_config: Dict[str, Any] = {"temperature": temperature}
                if json_mode:
                    generation_config["responseMimeType"] = "application/json"

                body = {
                    "contents": contents,
                    "generationConfig": generation_config
                }

                res = await client.post(url, json=body, headers={"Content-Type": "application/json"})
                if res.status_code >= 400:
                    raise ValueError(f"Gemini API returned error {res.status_code}: {res.text}")

                data = res.json()
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                usage_metadata = data.get("usageMetadata", {})
                usage = {
                    "prompt_tokens": usage_metadata.get("promptTokenCount", 0),
                    "completion_tokens": usage_metadata.get("candidatesTokenCount", 0),
                    "total_tokens": usage_metadata.get("totalTokenCount", 0),
                }
                return content, usage

            else:
                raise ValueError(f"Unsupported AI provider: {provider}")

    async def generate_vision_text(
        self,
        image_bytes: bytes,
        mime_type: str,
        prompt: str,
        user_id: Optional[str] = None
    ) -> Tuple[str, Dict[str, Any]]:
        """Multimodal vision parsing for scanned PDFs, mind maps, and visual diagrams."""
        import base64
        start_time = time.perf_counter()
        active = await self.get_active_provider_for_user(user_id)
        if not active and settings.GEMINI_API_KEY:
            active = {
                "provider": "gemini",
                "api_key": settings.GEMINI_API_KEY,
                "default_model": "gemini-1.5-flash",
            }

        if not active:
            if settings.TESTING:
                return "Sample extracted syllabus outline from vision test.", {"latency_ms": 10, "model": "mock-vision"}
            raise ValueError("Vision extraction requires an active Gemini, OpenAI, or OpenRouter vision provider.")

        provider = active["provider"].lower()
        api_key = active.get("api_key", "")
        b64_img = base64.b64encode(image_bytes).decode("utf-8")

        async with httpx.AsyncClient(timeout=90.0) as client:
            if provider == "gemini":
                model = active.get("default_model") or "gemini-1.5-flash"
                if not model.startswith("models/"):
                    model = f"models/{model}"
                url = f"https://generativelanguage.googleapis.com/v1beta/{model}:generateContent?key={api_key}"
                body = {
                    "contents": [{
                        "parts": [
                            {"text": prompt},
                            {"inlineData": {"mimeType": mime_type, "data": b64_img}}
                        ]
                    }]
                }
                res = await client.post(url, json=body, headers={"Content-Type": "application/json"})
                if res.status_code >= 400:
                    raise ValueError(f"Gemini Vision failed ({res.status_code}): {res.text}")
                data = res.json()
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                latency_ms = int((time.perf_counter() - start_time) * 1000)
                return content, {"latency_ms": latency_ms, "model": model, "provider": "gemini"}

            else:
                # OpenRouter / OpenAI vision
                endpoint = "https://openrouter.ai/api/v1/chat/completions" if provider == "openrouter" else "https://api.openai.com/v1/chat/completions"
                model = active.get("default_model") or ("google/gemini-2.0-flash-exp:free" if provider == "openrouter" else "gpt-4o-mini")
                payload = {
                    "model": model,
                    "messages": [{
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64_img}"}}
                        ]
                    }]
                }
                headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
                res = await client.post(endpoint, json=payload, headers=headers)
                if res.status_code >= 400:
                    raise ValueError(f"Vision provider failed ({res.status_code}): {res.text}")
                data = res.json()
                content = data["choices"][0]["message"]["content"]
                latency_ms = int((time.perf_counter() - start_time) * 1000)
                return content, {"latency_ms": latency_ms, "model": model, "provider": provider}

    async def generate_embedding(self, text: str, user_id: Optional[str] = None) -> Optional[List[float]]:
        """Generates 768-dim embedding via Gemini text-embedding-004 if configured; returns None if not available."""
        active = await self.get_active_provider_for_user(user_id)
        api_key = None
        if active and active.get("provider") == "gemini":
            api_key = active.get("api_key")
        elif settings.GEMINI_API_KEY:
            api_key = settings.GEMINI_API_KEY

        if not api_key:
            return None

        url = f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={api_key}"
        body = {
            "model": "models/text-embedding-004",
            "content": {"parts": [{"text": text[:2000]}]}
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.post(url, json=body, headers={"Content-Type": "application/json"})
                if res.status_code == 200:
                    data = res.json()
                    return data.get("embedding", {}).get("values")
        except Exception as e:
            print(f"[LLMProvider] Embedding generation failed: {e}")
        return None

    async def test_connection(
        self,
        provider: str,
        api_key: str,
        base_url: Optional[str] = None,
        model: Optional[str] = None
    ) -> Tuple[bool, str]:
        """Performs a lightweight ping test against the target provider."""
        try:
            test_model = model or ("gemini-1.5-flash" if provider == "gemini" else ("llama-3.3-70b-versatile" if provider == "groq" else "gpt-4o-mini"))
            content, _ = await self._call_provider(
                provider=provider,
                api_key=api_key,
                base_url=base_url,
                model=test_model,
                prompt="Respond with 'PONG'",
                system_prompt="You are a healthcheck bot.",
                temperature=0.1,
                json_mode=False
            )
            return True, f"Connection verified successfully with {provider} ({test_model})."
        except Exception as e:
            return False, f"Connection failed: {str(e)}"

llm_provider = LLMProviderAdapter()
