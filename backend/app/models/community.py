import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, ForeignKey, PrimaryKeyConstraint
from app.db.session import Base
from app.models.base import TimeStampedBase

class Community(Base):
    __tablename__ = "communities"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False)
    slug = Column(String(100), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)
    track = Column(String(100), nullable=True)
    member_count = Column(Integer, default=0, nullable=False)


class CommunityPost(TimeStampedBase):
    __tablename__ = "community_posts"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    community_id = Column(String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    author_name = Column(String(255), default="Student", nullable=False)
    category = Column(String(100), default="General", nullable=False)
    upvotes = Column(Integer, default=0, nullable=False)
    reply_count = Column(Integer, default=0, nullable=False)


class CommunityReply(Base):
    __tablename__ = "community_replies"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), nullable=False, index=True)
    author_name = Column(String(255), default="Student", nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class CommunityVote(Base):
    __tablename__ = "community_votes"

    user_id = Column(String(36), nullable=False)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    vote_type = Column(String(10), default="up", nullable=False) # up
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        PrimaryKeyConstraint("user_id", "post_id"),
    )
