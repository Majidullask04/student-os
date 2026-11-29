from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.community import Community, CommunityPost, CommunityReply, CommunityVote

router = APIRouter(prefix="/community", tags=["community"])

class PostCreateDTO(BaseModel):
    title: str
    content: str
    category: Optional[str] = "General"
    community_id: Optional[str] = None

class ReplyCreateDTO(BaseModel):
    content: str

@router.get("/posts")
async def list_posts(
    category: Optional[str] = None,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists community posts with user vote status."""
    user_id = user["id"]
    stmt = select(CommunityPost).order_by(CommunityPost.created_at.desc())
    if category and category != "All":
        stmt = stmt.where(CommunityPost.category == category)

    posts = (await db.execute(stmt)).scalars().all()

    # User upvotes
    votes_res = await db.execute(
        select(CommunityVote.post_id).where(CommunityVote.user_id == user_id)
    )
    user_voted_post_ids = set(votes_res.scalars().all())

    return [
        {
            "id": p.id,
            "title": p.title,
            "content": p.content,
            "author": p.author_name,
            "authorName": p.author_name,
            "author_name": p.author_name,
            "category": p.category,
            "upvotes": p.upvotes,
            "replies": p.reply_count,
            "reply_count": p.reply_count,
            "hasUpvoted": p.id in user_voted_post_ids,
            "has_upvoted": p.id in user_voted_post_ids,
            "createdAt": p.created_at.isoformat(),
            "created_at": p.created_at.isoformat()
        }
        for p in posts
    ]

@router.post("/posts")
async def create_post(
    dto: PostCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Creates a new community post."""
    user_id = user["id"]
    author_name = user.get("name") or "Student"

    # Default community resolution
    comm_id = dto.community_id
    if not comm_id:
        comm = (await db.execute(select(Community).limit(1))).scalar_one_or_none()
        comm_id = comm.id if comm else "comm-general"

    post = CommunityPost(
        community_id=comm_id,
        user_id=user_id,
        title=dto.title,
        content=dto.content,
        author_name=author_name,
        category=dto.category or "General",
        upvotes=1,
        reply_count=0
    )
    db.add(post)
    await db.flush()

    # Author auto-upvotes their own post
    db.add(CommunityVote(user_id=user_id, post_id=post.id, vote_type="up"))
    await db.commit()
    await db.refresh(post)

    return {
        "id": post.id,
        "title": post.title,
        "author": post.author_name,
        "category": post.category,
        "upvotes": post.upvotes,
        "hasUpvoted": True
    }

@router.get("/posts/{post_id}")
async def get_post_detail(
    post_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Fetches single post with its threaded replies."""
    user_id = user["id"]
    stmt = select(CommunityPost).where(CommunityPost.id == post_id)
    post = (await db.execute(stmt)).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    has_upvoted = bool((await db.execute(
        select(CommunityVote).where(CommunityVote.user_id == user_id, CommunityVote.post_id == post_id)
    )).scalar_one_or_none())

    replies_stmt = select(CommunityReply).where(CommunityReply.post_id == post_id).order_by(CommunityReply.created_at.asc())
    replies = (await db.execute(replies_stmt)).scalars().all()

    return {
        "id": post.id,
        "title": post.title,
        "content": post.content,
        "author": post.author_name,
        "authorName": post.author_name,
        "category": post.category,
        "upvotes": post.upvotes,
        "hasUpvoted": has_upvoted,
        "createdAt": post.created_at.isoformat(),
        "replies": [
            {
                "id": r.id,
                "author": r.author_name,
                "content": r.content,
                "createdAt": r.created_at.isoformat()
            }
            for r in replies
        ]
    }

@router.post("/posts/{post_id}/replies")
async def add_reply(
    post_id: str,
    dto: ReplyCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Adds a reply to a post."""
    user_id = user["id"]
    stmt = select(CommunityPost).where(CommunityPost.id == post_id)
    post = (await db.execute(stmt)).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    reply = CommunityReply(
        post_id=post_id,
        user_id=user_id,
        author_name=user.get("name") or "Student",
        content=dto.content
    )
    db.add(reply)
    post.reply_count += 1
    await db.commit()
    await db.refresh(reply)

    return {
        "id": reply.id,
        "author": reply.author_name,
        "content": reply.content,
        "createdAt": reply.created_at.isoformat()
    }

@router.post("/posts/{post_id}/vote")
async def toggle_post_vote(
    post_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Idempotently toggles upvote on a post; prevents double voting."""
    user_id = user["id"]
    post_stmt = select(CommunityPost).where(CommunityPost.id == post_id)
    post = (await db.execute(post_stmt)).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")

    vote_stmt = select(CommunityVote).where(
        CommunityVote.user_id == user_id,
        CommunityVote.post_id == post_id
    )
    existing_vote = (await db.execute(vote_stmt)).scalar_one_or_none()

    if existing_vote:
        await db.delete(existing_vote)
        post.upvotes = max(0, post.upvotes - 1)
        has_upvoted = False
    else:
        db.add(CommunityVote(user_id=user_id, post_id=post_id, vote_type="up"))
        post.upvotes += 1
        has_upvoted = True

    await db.commit()
    return {"success": True, "postId": post_id, "upvotes": post.upvotes, "hasUpvoted": has_upvoted}
