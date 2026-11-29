import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Float, Boolean, DateTime, Text, JSON
from app.db.session import Base

class Resource(Base):
    __tablename__ = "resources"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String(255), nullable=False)
    platform = Column(String(100), default="Course", nullable=False)
    creator = Column(String(100), nullable=False)
    thumbnail_url = Column(Text, nullable=True)
    category = Column(String(100), nullable=False)
    tags = Column(JSON, default=list, nullable=True)
    difficulty = Column(String(50), default="Beginner", nullable=False)
    duration = Column(String(50), default="1h", nullable=False)
    url = Column(Text, nullable=False)
    rating = Column(Float, default=4.8, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class Creator(Base):
    __tablename__ = "creators"

    id = Column(String(100), primary_key=True) # slug (e.g. 'karpathy')
    name = Column(String(255), nullable=False)
    handle = Column(String(100), nullable=False)
    avatar_url = Column(Text, nullable=True)
    verified = Column(Boolean, default=True, nullable=False)
    followers = Column(String(50), default="0", nullable=False)
    follower_count = Column(Float, default=0, nullable=False)
    platform = Column(String(50), default="YouTube", nullable=False)
    bio = Column(Text, nullable=True)
    tags = Column(JSON, default=list, nullable=True)
    featured_series = Column(JSON, default=list, nullable=True)
    why_relevant = Column(Text, nullable=True)
    roadmap_coverage = Column(JSON, default=dict, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class UserCreatorFollow(Base):
    __tablename__ = "user_creator_follows"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    creator_id = Column(String(100), nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class SavedResource(Base):
    __tablename__ = "saved_resources"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    resource_id = Column(String(36), nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
