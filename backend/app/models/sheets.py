import uuid
from sqlalchemy import Column, String, DateTime, Text, UniqueConstraint
from app.models.base import TimeStampedBase


class PracticeProblemProgress(TimeStampedBase):
    __tablename__ = "practice_problem_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "sheet_id", "problem_id", name="uq_user_sheet_problem"),
    )

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    sheet_id = Column(String(100), nullable=False, index=True)
    problem_id = Column(String(100), nullable=False, index=True)
    status = Column(String(32), default="todo", nullable=False)  # todo, attempted, solved
    notes = Column(Text, nullable=True)
    completed_at = Column(DateTime, nullable=True)
