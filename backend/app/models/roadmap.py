import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, JSON, ForeignKey
from app.db.session import Base
from app.models.base import TimeStampedBase

class Roadmap(TimeStampedBase):
    __tablename__ = "roadmaps"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    goal = Column(String(255), nullable=True)
    target_role = Column(String(255), nullable=False)
    source_type = Column(String(50), default="ai_role", nullable=False) # ai_role, uploaded_document, url_scrape, manual_json, mcp_agent
    source_document_id = Column(String(36), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    target_deadline = Column(DateTime, nullable=True)
    weekly_hours_budget = Column(Integer, default=10, nullable=False)
    status = Column(String(50), default="in_progress", nullable=False)
    progress_pct = Column(Integer, default=0, nullable=False)
    overall_percentage = Column(Integer, default=0, nullable=False)
    generated_by_agent = Column(String(100), default="learning_agent", nullable=False)


class RoadmapModule(Base):
    __tablename__ = "roadmap_modules"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    roadmap_id = Column(String(36), ForeignKey("roadmaps.id", ondelete="CASCADE"), nullable=False, index=True)
    stage_number = Column(Integer, default=1, nullable=False)
    order_index = Column(Integer, default=1, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(50), default="Upcoming", nullable=False) # Completed, In Progress, Upcoming
    estimated_hours = Column(Float, default=10.0, nullable=False)
    percentage = Column(Integer, default=0, nullable=False)
    total_tasks = Column(Integer, default=0, nullable=False)
    completed_tasks = Column(Integer, default=0, nullable=False)
    source_section = Column(Text, nullable=True)
    why_this_step = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class RoadmapTask(Base):
    __tablename__ = "roadmap_tasks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    module_id = Column(String(36), ForeignKey("roadmap_modules.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    task_type = Column(String(50), default="Hands-on", nullable=False) # Theory, Hands-on, Project, Security
    task_level = Column(String(50), default="Core", nullable=False)
    priority = Column(String(20), default="medium", nullable=False) # high, medium, low
    estimated_hours = Column(Float, default=2.0, nullable=False)
    estimated_mins = Column(Integer, default=120, nullable=False)
    resource_url = Column(Text, nullable=True)
    source_page_ref = Column(String(100), nullable=True)
    completed = Column(Boolean, default=False, nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)
    in_progress = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    due_date = Column(DateTime, nullable=True)
    dependencies = Column(JSON, default=list, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class RoadmapSubtask(Base):
    __tablename__ = "roadmap_subtasks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    task_id = Column(String(36), ForeignKey("roadmap_tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    completed = Column(Boolean, default=False, nullable=False)


class RoadmapGenerationJob(Base):
    __tablename__ = "roadmap_generation_jobs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    document_id = Column(String(36), nullable=True)
    roadmap_id = Column(String(36), nullable=True)
    status = Column(String(50), default="queued", nullable=False) # queued, extracting, indexing_rag, generating_roadmap, ready, failed
    progress_pct = Column(Integer, default=0, nullable=False)
    stage_message = Column(Text, default="Job queued", nullable=False)
    error_message = Column(Text, nullable=True)
    started_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    completed_at = Column(DateTime, nullable=True)
