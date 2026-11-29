import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, JSON, ForeignKey
from app.db.session import Base
from app.models.base import TimeStampedBase

class Project(TimeStampedBase):
    __tablename__ = "projects"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    role = Column(String(100), default="AI Engineer", nullable=False)
    difficulty = Column(String(50), default="Intermediate", nullable=False)
    technologies = Column(JSON, default=list, nullable=True)
    github_url = Column(Text, nullable=True)
    live_url = Column(Text, nullable=True)
    status = Column(String(50), default="in_progress", nullable=False) # planning, in_progress, completed
    architecture_overview = Column(Text, nullable=True)
    estimated_hours = Column(Float, default=20.0, nullable=False)
    completed_hours = Column(Float, default=0.0, nullable=False)


class ProjectMilestone(Base):
    __tablename__ = "project_milestones"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    order_index = Column(Integer, default=1, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    is_completed = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
