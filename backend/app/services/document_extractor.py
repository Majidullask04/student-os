import io
import re
import os
from typing import Dict, Any, List, Optional
from pypdf import PdfReader
from docx import Document as DocxDocument
from app.services.llm_provider import llm_provider
from app.services.context_service import context_service

class DocumentExtractorService:
    """
    Multi-format document & syllabus parser:
    - Text PDFs (page by page with character tracking)
    - Low-density / Scanned PDFs & visual planner maps (multimodal vision via LLMProviderAdapter)
    - Images (PNG, JPG, JPEG, WEBP)
    - Word DOCX documents
    - Markdown & Plain Text
    - Live Web URLs (via context_service)
    """

    async def extract_from_file_bytes(
        self,
        file_bytes: bytes,
        filename: str,
        content_type: str,
        user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Parses file bytes into structured text, page chunks, and document outline.
        Returns: {
            "title": str,
            "text": str,
            "pages": [{"page_number": int, "content": str}],
            "outline": dict,
            "source_type": str
        }
        """
        fname_lower = filename.lower()
        title = os.path.splitext(filename)[0].replace("_", " ").title()

        # 1. PDF Documents
        if fname_lower.endswith(".pdf") or "pdf" in content_type:
            return await self._extract_pdf(file_bytes, title, user_id)

        # 2. Images (PNG, JPG, WEBP, etc.)
        elif any(fname_lower.endswith(ext) for ext in [".png", ".jpg", ".jpeg", ".webp"]) or "image" in content_type:
            return await self._extract_image(file_bytes, title, content_type or "image/png", user_id)

        # 3. DOCX Documents
        elif fname_lower.endswith(".docx") or "wordprocessing" in content_type:
            return self._extract_docx(file_bytes, title)

        # 4. Markdown and Plain Text
        else:
            return self._extract_text(file_bytes, title)

    async def extract_from_url(self, url: str) -> Dict[str, Any]:
        """Scrapes web URL and extracts structured markdown."""
        scrape_res = await context_service.scrape_educational_resource(url)
        content = scrape_res.get("markdown", "")
        title = scrape_res.get("title") or url
        return {
            "title": title,
            "text": content,
            "pages": [{"page_number": 1, "content": content}],
            "outline": {"sections": [title]},
            "source_type": "url"
        }

    async def _extract_pdf(self, file_bytes: bytes, title: str, user_id: Optional[str]) -> Dict[str, Any]:
        reader = PdfReader(io.BytesIO(file_bytes))
        pages_data = []
        full_text_parts = []
        low_density_pages = []

        for idx, page in enumerate(reader.pages):
            page_num = idx + 1
            extracted = page.extract_text() or ""
            extracted_clean = extracted.strip()
            pages_data.append({"page_number": page_num, "content": extracted_clean})
            full_text_parts.append(f"--- Page {page_num} ---\n{extracted_clean}")

            # Check text density: low density (< 60 chars) implies scanned page or image diagram
            if len(extracted_clean) < 60:
                low_density_pages.append(page_num)

        combined_text = "\n\n".join(full_text_parts)

        # If the whole PDF has virtually no text (scanned PDF), attempt vision extraction on raw bytes
        if len(combined_text.strip()) < 100:
            try:
                vision_prompt = (
                    "You are an expert academic curriculum parser. Extract the full syllabus, course outline, "
                    "learning modules, weekly topics, assignments, and prerequisites from this scanned document. "
                    "Format clearly with headings and bullet points."
                )
                vision_text, _ = await llm_provider.generate_vision_text(
                    image_bytes=file_bytes,
                    mime_type="application/pdf",
                    prompt=vision_prompt,
                    user_id=user_id
                )
                combined_text = vision_text
                pages_data = [{"page_number": 1, "content": vision_text}]
            except Exception as e:
                print(f"[DocumentExtractor] PDF vision fallback warning: {e}")

        outline = self._extract_outline_from_text(combined_text)
        return {
            "title": title,
            "text": combined_text,
            "pages": pages_data,
            "outline": outline,
            "source_type": "pdf"
        }

    async def _extract_image(self, file_bytes: bytes, title: str, mime_type: str, user_id: Optional[str]) -> Dict[str, Any]:
        prompt = (
            "Analyze this planner map, syllabus diagram, or study roadmap. "
            "Extract all modules, topic nodes, dependencies, timelines, and milestones in structured markdown."
        )
        try:
            extracted_text, _ = await llm_provider.generate_vision_text(
                image_bytes=file_bytes,
                mime_type=mime_type,
                prompt=prompt,
                user_id=user_id
            )
        except Exception as e:
            extracted_text = f"Visual planner map: {title}. Automatic vision analysis error: {e}"

        outline = self._extract_outline_from_text(extracted_text)
        return {
            "title": title,
            "text": extracted_text,
            "pages": [{"page_number": 1, "content": extracted_text}],
            "outline": outline,
            "source_type": "image"
        }

    def _extract_docx(self, file_bytes: bytes, title: str) -> Dict[str, Any]:
        doc = DocxDocument(io.BytesIO(file_bytes))
        paragraphs = []
        for p in doc.paragraphs:
            if p.text.strip():
                paragraphs.append(p.text.strip())
        content = "\n\n".join(paragraphs)
        outline = self._extract_outline_from_text(content)
        return {
            "title": title,
            "text": content,
            "pages": [{"page_number": 1, "content": content}],
            "outline": outline,
            "source_type": "docx"
        }

    def _extract_text(self, file_bytes: bytes, title: str) -> Dict[str, Any]:
        content = file_bytes.decode("utf-8", errors="replace")
        outline = self._extract_outline_from_text(content)
        return {
            "title": title,
            "text": content,
            "pages": [{"page_number": 1, "content": content}],
            "outline": outline,
            "source_type": "text"
        }

    def _extract_outline_from_text(self, text: str) -> Dict[str, Any]:
        sections = []
        for line in text.split("\n"):
            line_str = line.strip()
            if line_str.startswith("#") or line_str.startswith("Module") or line_str.startswith("Chapter") or line_str.startswith("Week"):
                sections.append(line_str.lstrip("#").strip())
        return {"sections": sections[:25]}

document_extractor = DocumentExtractorService()
