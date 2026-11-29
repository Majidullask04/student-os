import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, JSON, ForeignKey
from app.db.session import Base
from app.models.base import TimeStampedBase

class Job(Base):
    __tablename__ = "jobs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String(255), nullable=False)
    company = Column(String(255), nullable=False)
    company_logo = Column(Text, nullable=True)
    location = Column(String(255), default="Remote", nullable=False)
    type = Column(String(50), default="Full-time", nullable=False)
    salary_range = Column(String(100), nullable=True)
    description = Column(Text, nullable=False)
    requirements = Column(JSON, default=list, nullable=True)
    skills = Column(JSON, default=list, nullable=True)
    apply_url = Column(Text, nullable=True)
    source = Column(String(50), default="curated", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class JobMatch(Base):
    __tablename__ = "job_matches"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    job_id = Column(String(36), ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    fit_score = Column(Integer, default=0, nullable=False)
    technical_fit = Column(Integer, default=0, nullable=False)
    experience_fit = Column(Integer, default=0, nullable=False)
    matched_skills = Column(JSON, default=list, nullable=True)
    missing_skills = Column(JSON, default=list, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class JobApplication(TimeStampedBase):
    __tablename__ = "job_applications"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    job_id = Column(String(36), nullable=False, index=True)
    status = Column(String(50), default="saved", nullable=False) # saved, applied, interviewing, offer, rejected
    fit_score = Column(Integer, default=0, nullable=False)
    tailored_resume_md = Column(Text, nullable=True)
    cover_letter_md = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
