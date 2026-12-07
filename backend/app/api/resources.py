from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.resources import Resource, SavedResource
from app.models.observability import Bookmark
from app.models.document import Document, ResourceChunk
from app.services.context_service import context_service
from app.services.document_extractor import document_extractor
from app.services.llm_provider import llm_provider

router = APIRouter(prefix="/resources", tags=["resources"])

class LiveScrapeRequest(BaseModel):
    url: str

class BookmarkToggleRequest(BaseModel):
    resource_id: str

@router.get("")
async def list_resources(
    category: Optional[str] = None,
    difficulty: Optional[str] = None,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns curated learning resources with bookmark status."""
    user_id = user["id"]
    query = select(Resource).order_by(Resource.rating.desc())
    if category and category != "All":
        query = query.where(Resource.category == category)
    if difficulty and difficulty != "All":
        query = query.where(Resource.difficulty == difficulty)

    res = await db.execute(query)
    resources = res.scalars().all()

    # Get user bookmarks
    saved_res = await db.execute(
        select(SavedResource.resource_id).where(SavedResource.user_id == user_id)
    )
    saved_ids = set(saved_res.scalars().all())

    return [
        {
            "id": r.id,
            "title": r.title,
            "platform": r.platform,
            "creator": r.creator,
            "thumbnailUrl": r.thumbnail_url,
            "thumbnail_url": r.thumbnail_url,
            "category": r.category,
            "tags": r.tags or [],
            "difficulty": r.difficulty,
            "duration": r.duration,
            "url": r.url,
            "rating": r.rating,
            "isBookmarked": r.id in saved_ids,
            "is_bookmarked": r.id in saved_ids
        }
        for r in resources
    ]

@router.get("/live-search")
async def live_search(
    q: str = Query(..., min_length=2),
    num_results: int = Query(10, ge=1, le=50),
    user: dict = Depends(get_current_user)
):
    """
    Protected real-time educational content search via Context.dev
    (with automatic free-tier fallback).
    """
    return await context_service.search_educational_content(query=q, num_results=num_results)

@router.post("/live-scrape")
async def live_scrape(
    req: LiveScrapeRequest,
    user: dict = Depends(get_current_user)
):
    """
    Protected URL scraper extracting clean markdown for syllabus/roadmap nodes.
    """
    return await context_service.scrape_educational_resource(url=req.url)

@router.post("/bookmark")
async def toggle_resource_bookmark(
    req: BookmarkToggleRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Toggles bookmark on a resource."""
    user_id = user["id"]
    stmt = select(SavedResource).where(
        SavedResource.user_id == user_id,
        SavedResource.resource_id == req.resource_id
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()
    bookmark_stmt = select(Bookmark).where(
        Bookmark.user_id == user_id,
        Bookmark.item_type == "resource",
        Bookmark.item_id == req.resource_id,
    )
    existing_bookmark = (await db.execute(bookmark_stmt)).scalar_one_or_none()

    if existing:
        await db.delete(existing)
        if existing_bookmark:
            await db.delete(existing_bookmark)
        is_bookmarked = False
    else:
        resource = (
            await db.execute(select(Resource).where(Resource.id == req.resource_id))
        ).scalar_one_or_none()
        if not resource:
            raise HTTPException(status_code=404, detail="Resource not found")
        db.add(SavedResource(user_id=user_id, resource_id=req.resource_id))
        # Keep the polymorphic bookmarks table in sync so the Bookmarks page
        # shows resource saves made from the library.
        if not existing_bookmark:
            db.add(
                Bookmark(
                    user_id=user_id,
                    item_type="resource",
                    item_id=req.resource_id,
                    title=resource.title,
                    url=resource.url,
                    tags=resource.tags or [],
                )
            )
        is_bookmarked = True

    await db.commit()
    return {"success": True, "resourceId": req.resource_id, "isBookmarked": is_bookmarked}

@router.post("/upload")
async def upload_resource_document(
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Uploads a document, parses it, and indexes it into RAG chunks."""
    user_id = user["id"]
    file_bytes = await file.read()

    extracted = await document_extractor.extract_from_file_bytes(
        file_bytes=file_bytes,
        filename=file.filename or "doc.pdf",
        content_type=file.content_type or "application/pdf",
        user_id=user_id
    )

    doc = Document(
        user_id=user_id,
        title=extracted["title"],
        source_type=extracted["source_type"],
        file_size_bytes=len(file_bytes),
        status="ready",
        extracted_text=extracted["text"],
        extracted_outline=extracted["outline"]
    )
    db.add(doc)
    await db.flush()

    # Index chunks
    words = extracted["text"].split()
    chunk_size = 300
    overlap = 50
    for idx, i in enumerate(range(0, len(words), chunk_size - overlap)):
        c_text = " ".join(words[i:i + chunk_size])
        if c_text.strip():
            db.add(ResourceChunk(
                document_id=doc.id,
                content=c_text,
                page_number=idx + 1,
                chunk_index=idx
            ))

    await db.commit()
    return {
        "success": True,
        "document_id": doc.id,
        "title": doc.title,
        "status": doc.status
    }
