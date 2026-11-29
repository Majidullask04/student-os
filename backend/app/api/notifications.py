from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.observability import Notification

router = APIRouter(prefix="/notifications", tags=["notifications"])

@router.get("")
async def list_notifications(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists student notifications."""
    user_id = user["id"]
    stmt = select(Notification).where(Notification.user_id == user_id).order_by(Notification.created_at.desc()).limit(50)
    notifications = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": n.id,
            "type": n.type,
            "title": n.title,
            "body": n.body,
            "actionUrl": n.action_url or n.link,
            "action_url": n.action_url or n.link,
            "read": n.is_read or n.read,
            "isRead": n.is_read or n.read,
            "createdAt": n.created_at.isoformat()
        }
        for n in notifications
    ]

@router.patch("/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Marks a single notification as read."""
    user_id = user["id"]
    res = await db.execute(
        update(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == user_id
        ).values(is_read=True, read=True)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"success": True, "detail": "Marked as read"}

@router.post("/read-all")
async def mark_all_read(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Marks all notifications as read for current user."""
    user_id = user["id"]
    await db.execute(
        update(Notification).where(Notification.user_id == user_id).values(is_read=True, read=True)
    )
    await db.commit()
    return {"success": True, "detail": "All notifications marked as read"}
