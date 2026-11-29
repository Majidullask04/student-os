from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.observability import Bookmark

router = APIRouter(prefix="/bookmarks", tags=["bookmarks"])

class BookmarkCreateDTO(BaseModel):
    item_type: str # resource, creator, job, project, community, document
    item_id: str
    title: str
    url: Optional[str] = None
    tags: Optional[List[str]] = []
    notes: Optional[str] = None

@router.get("")
async def list_bookmarks(
    item_type: Optional[str] = None,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists polymorphic bookmarks saved by the student."""
    user_id = user["id"]
    stmt = select(Bookmark).where(Bookmark.user_id == user_id).order_by(Bookmark.created_at.desc())
    if item_type and item_type.lower() != "all":
        stmt = stmt.where(Bookmark.item_type == item_type.lower())

    bookmarks = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": b.id,
            "itemType": b.item_type,
            "item_type": b.item_type,
            "itemId": b.item_id,
            "item_id": b.item_id,
            "title": b.title,
            "url": b.url,
            "tags": b.tags or [],
            "notes": b.notes,
            "status": b.status,
            "createdAt": b.created_at.isoformat()
        }
        for b in bookmarks
    ]

@router.post("")
async def create_bookmark(
    dto: BookmarkCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Adds a polymorphic item to student's bookmarks."""
    user_id = user["id"]
    # Check if existing
    stmt = select(Bookmark).where(
        Bookmark.user_id == user_id,
        Bookmark.item_type == dto.item_type,
        Bookmark.item_id == dto.item_id
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        return {"id": existing.id, "title": existing.title, "already_saved": True}

    bookmark = Bookmark(
        user_id=user_id,
        item_type=dto.item_type.lower(),
        item_id=dto.item_id,
        title=dto.title,
        url=dto.url,
        tags=dto.tags or [],
        notes=dto.notes
    )
    db.add(bookmark)
    await db.commit()
    await db.refresh(bookmark)
    return {"id": bookmark.id, "title": bookmark.title, "success": True}

@router.delete("/{bookmark_id}")
async def delete_bookmark(
    bookmark_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Removes a bookmark."""
    user_id = user["id"]
    res = await db.execute(
        delete(Bookmark).where(Bookmark.id == bookmark_id, Bookmark.user_id == user_id)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Bookmark not found")
    return {"success": True, "detail": "Bookmark removed"}
