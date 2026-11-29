from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.resources import Creator, UserCreatorFollow

router = APIRouter(prefix="/creators", tags=["creators"])

@router.get("")
async def list_creators(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Returns all creators from the database with live followed state
    for the authenticated student.
    """
    user_id = user["id"]
    stmt = select(Creator).order_by(Creator.follower_count.desc())
    creators = (await db.execute(stmt)).scalars().all()

    # Get user follows
    follows_res = await db.execute(
        select(UserCreatorFollow.creator_id).where(UserCreatorFollow.user_id == user_id)
    )
    followed_ids = set(follows_res.scalars().all())

    return [
        {
            "id": c.id,
            "name": c.name,
            "handle": c.handle,
            "avatarUrl": c.avatar_url,
            "avatar_url": c.avatar_url,
            "verified": c.verified,
            "followers": c.followers,
            "followerCount": c.follower_count,
            "follower_count": c.follower_count,
            "platform": c.platform,
            "bio": c.bio,
            "tags": c.tags or [],
            "featuredSeries": c.featured_series or [],
            "featured_series": c.featured_series or [],
            "whyRelevant": c.why_relevant,
            "why_relevant": c.why_relevant,
            "roadmapCoverage": c.roadmap_coverage or {},
            "roadmap_coverage": c.roadmap_coverage or {},
            "isFollowing": c.id in followed_ids,
            "is_following": c.id in followed_ids
        }
        for c in creators
    ]

@router.get("/{creator_id}")
async def get_creator(
    creator_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Fetches details for a single creator."""
    user_id = user["id"]
    stmt = select(Creator).where(Creator.id == creator_id)
    creator = (await db.execute(stmt)).scalar_one_or_none()
    if not creator:
        raise HTTPException(status_code=404, detail="Creator not found")

    is_following = bool((await db.execute(
        select(UserCreatorFollow).where(
            UserCreatorFollow.user_id == user_id,
            UserCreatorFollow.creator_id == creator_id
        )
    )).scalar_one_or_none())

    return {
        "id": creator.id,
        "name": creator.name,
        "handle": creator.handle,
        "avatarUrl": creator.avatar_url,
        "verified": creator.verified,
        "followers": creator.followers,
        "platform": creator.platform,
        "bio": creator.bio,
        "tags": creator.tags or [],
        "featuredSeries": creator.featured_series or [],
        "whyRelevant": creator.why_relevant,
        "roadmapCoverage": creator.roadmap_coverage or {},
        "isFollowing": is_following,
        "is_following": is_following
    }

@router.post("/{creator_id}/follow")
async def toggle_creator_follow(
    creator_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Transactional follow/unfollow toggle.
    Updates followed state and live follower count.
    """
    user_id = user["id"]
    creator_stmt = select(Creator).where(Creator.id == creator_id)
    creator = (await db.execute(creator_stmt)).scalar_one_or_none()
    if not creator:
        raise HTTPException(status_code=404, detail="Creator not found")

    follow_stmt = select(UserCreatorFollow).where(
        UserCreatorFollow.user_id == user_id,
        UserCreatorFollow.creator_id == creator_id
    )
    existing = (await db.execute(follow_stmt)).scalar_one_or_none()

    if existing:
        await db.execute(
            delete(UserCreatorFollow).where(
                UserCreatorFollow.user_id == user_id,
                UserCreatorFollow.creator_id == creator_id
            )
        )
        creator.follower_count = max(0, creator.follower_count - 1)
        is_following = False
    else:
        db.add(UserCreatorFollow(user_id=user_id, creator_id=creator_id))
        creator.follower_count += 1
        is_following = True

    await db.commit()

    return {
        "success": True,
        "creatorId": creator_id,
        "isFollowing": is_following,
        "is_following": is_following,
        "followerCount": creator.follower_count
    }
