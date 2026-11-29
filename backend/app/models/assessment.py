import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, JSON, ForeignKey
from app.db.session import Base
from app.models.base import TimeStampedBase

class Assessment(TimeStampedBase):
    __tablename__ = "assessments"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    topic = Column(String(100), nullable=False)
    skill_name = Column(String(100), nullable=False)
    difficulty = Column(String(50), default="Intermediate", nullable=False)
    questions = Column(JSON, default=list, nullable=False)
    total_questions = Column(Integer, default=5, nullable=False)
    time_limit_mins = Column(Integer, default=15, nullable=False)


class AssessmentAttempt(Base):
    __tablename__ = "assessment_attempts"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    assessment_id = Column(String(36), ForeignKey("assessments.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), nullable=False, index=True)
    score_percentage = Column(Integer, default=0, nullable=False)
    total_questions = Column(Integer, default=5, nullable=False)
    correct_answers = Column(Integer, default=0, nullable=False)
    user_answers = Column(JSON, default=dict, nullable=False)
    detailed_feedback = Column(JSON, default=list, nullable=True)
    passed = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
