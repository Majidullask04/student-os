import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, JSON, ForeignKey
from app.db.session import Base
from app.models.base import TimeStampedBase

class AcademicSemester(Base):
    __tablename__ = "academic_semesters"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    semester_number = Column(Integer, default=1, nullable=False)
    sgpa = Column(Float, default=0.0, nullable=False)
    is_current = Column(Boolean, default=True, nullable=False)
    total_credits = Column(Float, default=0.0, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class AcademicCourse(Base):
    __tablename__ = "academic_courses"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    semester_id = Column(String(36), ForeignKey("academic_semesters.id", ondelete="CASCADE"), nullable=True, index=True)
    code = Column(String(50), nullable=False)
    name = Column(String(255), nullable=False)
    credits = Column(Float, default=4.0, nullable=False)
    grade = Column(String(10), nullable=True)
    grade_points = Column(Float, default=0.0, nullable=True)
    classes_attended = Column(Integer, default=0, nullable=False)
    classes_total = Column(Integer, default=0, nullable=False)
    min_attendance_pct = Column(Float, default=75.0, nullable=False)
    next_exam_date = Column(DateTime, nullable=True)
    syllabus_notes = Column(Text, nullable=True)
    progress = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class AcademicEvent(Base):
    __tablename__ = "academic_events"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    course_id = Column(String(36), ForeignKey("academic_courses.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(255), nullable=False)
    event_type = Column(String(50), default="exam", nullable=False) # exam, assignment, deadline
    event_date = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
