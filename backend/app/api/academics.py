import math
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.academic import AcademicSemester, AcademicCourse, AcademicEvent

router = APIRouter(prefix="/academics", tags=["academics"])

class SemesterCreateDTO(BaseModel):
    semester_number: int
    sgpa: Optional[float] = 0.0
    is_current: Optional[bool] = True
    total_credits: Optional[float] = 20.0

class CourseCreateDTO(BaseModel):
    semester_id: Optional[str] = None
    code: str
    name: str
    credits: Optional[float] = 4.0
    min_attendance_pct: Optional[float] = 75.0
    classes_attended: Optional[int] = 0
    classes_total: Optional[int] = 0
    grade: Optional[str] = None
    syllabus_notes: Optional[str] = None

class AttendanceLogDTO(BaseModel):
    action: str # "present" or "absent"

class EventCreateDTO(BaseModel):
    course_id: Optional[str] = None
    title: str
    event_type: Optional[str] = "exam"
    event_date: datetime

def _calculate_attendance_metrics(attended: int, total: int, min_pct: float = 75.0) -> Dict[str, Any]:
    if total == 0:
        return {
            "current_pct": 100.0,
            "status": "safe",
            "safe_bunks": 0,
            "classes_needed": 0,
            "message": "No classes held yet."
        }
    current_pct = round((attended / total) * 100.0, 1)
    target = min_pct / 100.0

    if current_pct >= min_pct:
        # Safe bunks math: (attended - target * total) / target
        safe_bunks = int((attended - target * total) / target)
        return {
            "current_pct": current_pct,
            "status": "safe",
            "safe_bunks": max(0, safe_bunks),
            "classes_needed": 0,
            "message": f"You can safely miss {max(0, safe_bunks)} class{'es' if safe_bunks != 1 else ''} and stay above {min_pct}%."
        }
    else:
        # Classes needed math: (target * total - attended) / (1 - target)
        needed = math.ceil((target * total - attended) / (1 - target))
        return {
            "current_pct": current_pct,
            "status": "danger",
            "safe_bunks": 0,
            "classes_needed": max(1, needed),
            "message": f"Attendance critical! You must attend the next {max(1, needed)} consecutive class{'es' if needed != 1 else ''} to reach {min_pct}%."
        }

@router.get("/summary")
async def get_academics_summary(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns overview: CGPA, courses count, attendance alerts, upcoming exams."""
    user_id = user["id"]
    sem_res = await db.execute(select(AcademicSemester).where(AcademicSemester.user_id == user_id))
    semesters = sem_res.scalars().all()
    cgpa = round(sum(s.sgpa for s in semesters) / len(semesters), 2) if semesters else 8.5

    courses_res = await db.execute(select(AcademicCourse).where(AcademicCourse.user_id == user_id))
    courses = courses_res.scalars().all()

    low_attendance_count = 0
    total_attended = 0
    total_classes = 0
    for c in courses:
        total_attended += c.classes_attended
        total_classes += c.classes_total
        pct = (c.classes_attended / c.classes_total * 100) if c.classes_total > 0 else 100
        if pct < c.min_attendance_pct:
            low_attendance_count += 1

    overall_attendance = round((total_attended / total_classes * 100), 1) if total_classes > 0 else 100.0

    events_res = await db.execute(
        select(AcademicEvent).where(AcademicEvent.user_id == user_id).order_by(AcademicEvent.event_date.asc())
    )
    events = events_res.scalars().all()

    return {
        "cgpa": cgpa,
        "semestersCount": len(semesters),
        "coursesCount": len(courses),
        "overallAttendance": overall_attendance,
        "criticalAttendanceCount": low_attendance_count,
        "upcomingEventsCount": len(events)
    }

@router.get("/courses")
async def list_courses(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists student courses with attendance stats and safe bunk math."""
    user_id = user["id"]
    stmt = select(AcademicCourse).where(AcademicCourse.user_id == user_id).order_by(AcademicCourse.code.asc())
    courses = (await db.execute(stmt)).scalars().all()
    out = []
    for c in courses:
        metrics = _calculate_attendance_metrics(c.classes_attended, c.classes_total, c.min_attendance_pct)
        out.append({
            "id": c.id,
            "semester_id": c.semester_id,
            "code": c.code,
            "name": c.name,
            "credits": c.credits,
            "grade": c.grade,
            "classesAttended": c.classes_attended,
            "classes_attended": c.classes_attended,
            "classesTotal": c.classes_total,
            "classes_total": c.classes_total,
            "minAttendancePct": c.min_attendance_pct,
            "min_attendance_pct": c.min_attendance_pct,
            "attendancePct": metrics["current_pct"],
            "attendance_pct": metrics["current_pct"],
            "status": metrics["status"],
            "safeBunks": metrics["safe_bunks"],
            "safe_bunks": metrics["safe_bunks"],
            "classesNeeded": metrics["classes_needed"],
            "classes_needed": metrics["classes_needed"],
            "attendanceMessage": metrics["message"],
            "syllabusNotes": c.syllabus_notes,
            "progress": c.progress
        })
    return out

@router.post("/courses")
async def create_course(
    dto: CourseCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Adds a new academic course."""
    user_id = user["id"]
    course = AcademicCourse(
        user_id=user_id,
        semester_id=dto.semester_id,
        code=dto.code.upper().strip(),
        name=dto.name.strip(),
        credits=dto.credits or 4.0,
        min_attendance_pct=dto.min_attendance_pct or 75.0,
        classes_attended=dto.classes_attended or 0,
        classes_total=dto.classes_total or 0,
        grade=dto.grade,
        syllabus_notes=dto.syllabus_notes
    )
    db.add(course)
    await db.commit()
    await db.refresh(course)
    return {"id": course.id, "code": course.code, "name": course.name}

@router.post("/courses/{course_id}/attendance")
async def log_course_attendance(
    course_id: str,
    dto: AttendanceLogDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    One-click '+1 Present' or '+1 Absent' logging.
    Recalculates attendance % and returns updated safe-bunk / classes-needed metrics.
    """
    user_id = user["id"]
    stmt = select(AcademicCourse).where(AcademicCourse.id == course_id, AcademicCourse.user_id == user_id)
    course = (await db.execute(stmt)).scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    course.classes_total += 1
    if dto.action.lower() == "present":
        course.classes_attended += 1

    await db.commit()
    await db.refresh(course)

    metrics = _calculate_attendance_metrics(course.classes_attended, course.classes_total, course.min_attendance_pct)
    return {
        "id": course.id,
        "classes_attended": course.classes_attended,
        "classes_total": course.classes_total,
        "attendance_pct": metrics["current_pct"],
        "status": metrics["status"],
        "safe_bunks": metrics["safe_bunks"],
        "classes_needed": metrics["classes_needed"],
        "message": metrics["message"]
    }

@router.delete("/courses/{course_id}")
async def delete_course(
    course_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Deletes an academic course."""
    user_id = user["id"]
    res = await db.execute(
        delete(AcademicCourse).where(AcademicCourse.id == course_id, AcademicCourse.user_id == user_id)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Course not found")
    return {"success": True, "detail": "Course deleted"}

@router.get("/events")
async def list_events(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists academic exams and assignment deadlines."""
    user_id = user["id"]
    stmt = select(AcademicEvent).where(AcademicEvent.user_id == user_id).order_by(AcademicEvent.event_date.asc())
    events = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": e.id,
            "title": e.title,
            "eventType": e.event_type,
            "event_type": e.event_type,
            "eventDate": e.event_date.isoformat(),
            "event_date": e.event_date.isoformat(),
            "courseId": e.course_id
        }
        for e in events
    ]

@router.post("/events")
async def create_event(
    dto: EventCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Creates an academic milestone / exam date."""
    user_id = user["id"]
    event = AcademicEvent(
        user_id=user_id,
        course_id=dto.course_id,
        title=dto.title,
        event_type=dto.event_type or "exam",
        event_date=dto.event_date
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)
    return {"id": event.id, "title": event.title, "event_date": event.event_date.isoformat()}

@router.delete("/events/{event_id}")
async def delete_event(
    event_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Deletes an academic event."""
    user_id = user["id"]
    res = await db.execute(
        delete(AcademicEvent).where(AcademicEvent.id == event_id, AcademicEvent.user_id == user_id)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Event not found")
    return {"success": True, "detail": "Event deleted"}

