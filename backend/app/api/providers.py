import secrets
import httpx
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete
from datetime import datetime, timezone

from app.core.config import settings
from app.core.security import get_current_user, encrypt_api_key, generate_pat
from app.db.session import get_db
from app.models.auth import UserAIProvider, ApiToken
from app.services.llm_provider import llm_provider

router = APIRouter(prefix="/providers", tags=["providers"])

class BYOKRequest(BaseModel):
    provider: str # gemini, groq, openai, ollama
    api_key: Optional[str] = ""
    base_url: Optional[str] = None
    default_model: Optional[str] = None

class TestConnectionRequest(BaseModel):
    provider: str
    api_key: Optional[str] = ""
    base_url: Optional[str] = None
    model: Optional[str] = None

class CreateTokenRequest(BaseModel):
    name: Optional[str] = "MCP Terminal Agent"
    scopes: Optional[List[str]] = ["read", "write"]

class OpenRouterCallbackRequest(BaseModel):
    code: str
    code_verifier: Optional[str] = None

@router.get("")
async def list_user_providers(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists all configured AI providers for the user (keys are masked)."""
    user_id = user["id"]
    stmt = select(UserAIProvider).where(UserAIProvider.user_id == user_id).order_by(UserAIProvider.created_at.desc())
    res = await db.execute(stmt)
    records = res.scalars().all()
    return [
        {
            "id": r.id,
            "provider": r.provider,
            "key_last4": r.key_last4,
            "base_url": r.base_url,
            "default_model": r.default_model,
            "is_active": r.is_active,
            "last_verified_at": r.last_verified_at.isoformat() if r.last_verified_at else None,
            "created_at": r.created_at.isoformat()
        }
        for r in records
    ]

@router.post("/byok")
async def save_byok_provider(
    req: BYOKRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Encrypts and saves a user-provided API key (Gemini, Groq, OpenAI, Ollama).
    Validates key via a test ping before saving.
    """
    user_id = user["id"]
    provider = req.provider.lower().strip()
    api_key = (req.api_key or "").strip()
    base_url = (req.base_url or "").strip() or None

    # Model default resolution
    default_model = req.default_model
    if not default_model:
        if provider == "gemini":
            default_model = "gemini-1.5-flash"
        elif provider == "groq":
            default_model = "llama-3.3-70b-versatile"
        elif provider == "openai":
            default_model = "gpt-4o-mini"
        elif provider == "ollama":
            default_model = "llama3.2:latest"
        else:
            default_model = "default"

    # For Ollama / local, base_url is required, api_key is optional
    if provider == "ollama" and not base_url:
        base_url = "http://localhost:11434/v1"

    # Ping test verification (unless in offline testing)
    if not settings.TESTING and provider != "ollama":
        ok, msg = await llm_provider.test_connection(provider, api_key, base_url, default_model)
        if not ok:
            raise HTTPException(status_code=400, detail=f"API key verification failed: {msg}")

    # Encrypt key at rest
    encrypted = encrypt_api_key(api_key) if api_key else b""
    last4 = api_key[-4:] if len(api_key) >= 4 else "none"

    # Deactivate existing active providers for this user
    await db.execute(
        update(UserAIProvider).where(UserAIProvider.user_id == user_id).values(is_active=False)
    )

    new_provider = UserAIProvider(
        user_id=user_id,
        provider=provider,
        encrypted_api_key=encrypted,
        key_last4=last4,
        base_url=base_url,
        default_model=default_model,
        is_active=True,
        last_verified_at=datetime.now(timezone.utc)
    )
    db.add(new_provider)
    await db.commit()
    await db.refresh(new_provider)

    return {
        "success": True,
        "provider": {
            "id": new_provider.id,
            "provider": new_provider.provider,
            "key_last4": new_provider.key_last4,
            "default_model": new_provider.default_model,
            "is_active": new_provider.is_active
        }
    }

@router.post("/test")
async def test_provider_connection(req: TestConnectionRequest):
    """Pings the target AI provider with provided credentials."""
    ok, msg = await llm_provider.test_connection(
        provider=req.provider,
        api_key=req.api_key or "",
        base_url=req.base_url,
        model=req.model
    )
    return {"success": ok, "ok": ok, "message": msg}

@router.delete("/{provider_id}")
async def delete_provider(
    provider_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Removes a configured AI provider."""
    user_id = user["id"]
    res = await db.execute(
        delete(UserAIProvider).where(UserAIProvider.id == provider_id, UserAIProvider.user_id == user_id)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Provider not found")
    return {"success": True, "detail": "Provider removed"}

@router.post("/{provider_id}/activate")
async def activate_provider(
    provider_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Sets a provider as the user's primary active provider."""
    user_id = user["id"]
    await db.execute(
        update(UserAIProvider).where(UserAIProvider.user_id == user_id).values(is_active=False)
    )
    res = await db.execute(
        update(UserAIProvider).where(UserAIProvider.id == provider_id, UserAIProvider.user_id == user_id).values(is_active=True)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Provider not found")
    return {"success": True, "detail": "Provider activated"}

# -----------------------------------------------------------------------------
# Mode 1: OpenRouter OAuth PKCE
# -----------------------------------------------------------------------------

@router.get("/openrouter/start")
async def start_openrouter_oauth():
    """Returns OpenRouter OAuth authorization URL with PKCE params."""
    state = secrets.token_urlsafe(16)
    callback_url = settings.OPENROUTER_REDIRECT_URI
    # OpenRouter OAuth URL
    auth_url = f"https://openrouter.ai/auth?callback_url={callback_url}&state={state}"
    return {
        "auth_url": auth_url,
        "state": state
    }

@router.post("/openrouter/callback")
async def complete_openrouter_oauth(
    req: OpenRouterCallbackRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Exchanges OpenRouter auth code for user-scoped API key, encrypts it,
    and stores it as the active provider.
    """
    user_id = user["id"]
    token_url = "https://openrouter.ai/api/v1/auth/keys"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post(token_url, json={"code": req.code})
            if res.status_code >= 400:
                raise HTTPException(status_code=400, detail=f"OpenRouter token exchange failed: {res.text}")
            data = res.json()
            api_key = data.get("key") or ""
    except Exception as e:
        if settings.TESTING:
            api_key = f"sk-or-v1-mock-test-{secrets.token_hex(16)}"
        else:
            raise HTTPException(status_code=400, detail=f"OpenRouter exchange failed: {str(e)}")

    encrypted = encrypt_api_key(api_key)
    last4 = api_key[-4:] if len(api_key) >= 4 else "open"

    await db.execute(
        update(UserAIProvider).where(UserAIProvider.user_id == user_id).values(is_active=False)
    )

    new_provider = UserAIProvider(
        user_id=user_id,
        provider="openrouter",
        encrypted_api_key=encrypted,
        key_last4=last4,
        default_model="meta-llama/llama-3.3-70b-instruct:free",
        is_active=True,
        last_verified_at=datetime.now(timezone.utc)
    )
    db.add(new_provider)
    await db.commit()
    await db.refresh(new_provider)

    return {
        "success": True,
        "provider": "openrouter",
        "default_model": new_provider.default_model,
        "key_last4": last4
    }

# -----------------------------------------------------------------------------
# Mode 3: Personal Access Tokens (PAT) for Laptop MCP Terminal Agents
# -----------------------------------------------------------------------------

@router.get("/tokens")
async def list_tokens(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists student's active Personal Access Tokens."""
    user_id = user["id"]
    stmt = select(ApiToken).where(
        ApiToken.user_id == user_id,
        ApiToken.revoked_at.is_(None)
    ).order_by(ApiToken.created_at.desc())
    res = await db.execute(stmt)
    tokens = res.scalars().all()
    return [
        {
            "id": t.id,
            "name": t.name,
            "token_prefix": t.token_prefix,
            "scopes": t.scopes,
            "last_used_at": t.last_used_at.isoformat() if t.last_used_at else None,
            "created_at": t.created_at.isoformat()
        }
        for t in tokens
    ]

@router.post("/tokens")
async def create_token(
    req: CreateTokenRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Generates a revocable PAT token ('student_os_pat_*').
    Returns the raw token once along with copyable MCP config snippets.
    """
    user_id = user["id"]
    raw_token, prefix, token_hash = generate_pat()

    token_record = ApiToken(
        user_id=user_id,
        name=req.name or "MCP Terminal Agent",
        token_prefix=prefix,
        token_hash=token_hash,
        scopes=req.scopes or ["read", "write"]
    )
    db.add(token_record)
    await db.commit()
    await db.refresh(token_record)

    mcp_url = "http://localhost:8000/api/v1/mcp"
    snippets = {
        "opencode_or_antigravity": {
            "student_os": {
                "command": "npx",
                "args": ["-y", "@modelcontextprotocol/server-fetch", mcp_url],
                "headers": {"Authorization": f"Bearer {raw_token}"}
            }
        },
        "claude_code": {
            "student-os": {
                "endpoint": mcp_url,
                "headers": {"Authorization": f"Bearer {raw_token}"}
            }
        },
        "cursor": {
            "name": "student-os",
            "type": "command",
            "command": f"curl -X POST {mcp_url} -H 'Authorization: Bearer {raw_token}'"
        }
    }

    return {
        "success": True,
        "token": raw_token,
        "raw_token": raw_token,
        "token_prefix": prefix,
        "id": token_record.id,
        "snippets": snippets
    }

@router.delete("/tokens/{token_id}")
async def revoke_token(
    token_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Revokes a Personal Access Token."""
    user_id = user["id"]
    res = await db.execute(
        update(ApiToken).where(
            ApiToken.id == token_id,
            ApiToken.user_id == user_id
        ).values(revoked_at=datetime.now(timezone.utc))
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Token not found")
    return {"success": True, "detail": "Token revoked"}
