import json
from typing import Dict, Any, Optional, List
from fastapi import APIRouter, Depends, HTTPException, Body
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.assessment import Assessment, AssessmentAttempt
from app.models.auth import UserSkill
from app.models.observability import ActivityLog
from app.agents.assessment_agent import assessment_agent

router = APIRouter(prefix="/assessment", tags=["assessment"])

class AssessmentGenerateDTO(BaseModel):
    topic: Optional[str] = "Python & AsyncIO"
    difficulty: Optional[str] = "Intermediate"
    skill_name: Optional[str] = None

class AssessmentSubmitDTO(BaseModel):
    assessment_id: Optional[str] = None
    topic: str
    answers: Dict[str, Any]

@router.post("/generate")
async def generate_assessment_endpoint(
    dto: AssessmentGenerateDTO,
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Generates an adaptive diagnostic assessment and persists the challenge."""
    user_id = user["id"]
    topic = dto.topic or "Python & AsyncIO"
    difficulty = dto.difficulty or "Intermediate"

    quiz_data = await assessment_agent.generate_assessment(
        user_id=user_id,
        topic=topic,
        difficulty=difficulty
    )

    questions = quiz_data.get("questions", [])
    assessment_rec = Assessment(
        user_id=user_id,
        title=quiz_data.get("title", f"{topic} Assessment"),
        topic=topic,
        skill_name=dto.skill_name or topic,
        difficulty=difficulty,
        questions=questions,
        total_questions=len(questions)
    )
    db.add(assessment_rec)
    await db.commit()
    await db.refresh(assessment_rec)

    # Sanitize questions so correct answers are not exposed in client payload
    client_questions = []
    for q in questions:
        client_questions.append({
            "id": q.get("id"),
            "question": q.get("question"),
            "options": q.get("options", []),
            "code_snippet": q.get("code_snippet")
        })

    return {
        "assessment_id": assessment_rec.id,
        "title": assessment_rec.title,
        "topic": assessment_rec.topic,
        "difficulty": assessment_rec.difficulty,
        "questions": client_questions,
        "total_questions": len(client_questions),
        "time_limit_mins": 15
    }

@router.post("/submit")
async def submit_assessment_endpoint(
    dto: AssessmentSubmitDTO,
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Evaluates student submission, calculates score, updates verified skills,
    records activity XP, and persists assessment attempt.
    """
    user_id = user["id"]
    result = await assessment_agent.evaluate_submission_and_adapt(
        user_id=user_id,
        topic=dto.topic,
        answers=dto.answers
    )

    score_pct = result.get("scorePercentage") or result.get("score", 75)
    passed = score_pct >= 70

    # Save attempt
    assessment_id = dto.assessment_id
    if not assessment_id:
        # Fallback to latest assessment for topic
        stmt = select(Assessment).where(
            Assessment.user_id == user_id,
            Assessment.topic == dto.topic
        ).order_by(Assessment.created_at.desc()).limit(1)
        latest = (await db.execute(stmt)).scalar_one_or_none()
        assessment_id = latest.id if latest else "generic-assessment"

    attempt = AssessmentAttempt(
        assessment_id=assessment_id,
        user_id=user_id,
        score_percentage=score_pct,
        total_questions=len(dto.answers),
        correct_answers=int(len(dto.answers) * (score_pct / 100.0)),
        user_answers=dto.answers,
        detailed_feedback=result.get("feedback", []),
        passed=passed
    )
    db.add(attempt)

    # Update or add verified UserSkill
    norm = dto.topic.strip().lower()
    skill_stmt = select(UserSkill).where(UserSkill.user_id == user_id, UserSkill.normalized_name == norm)
    skill = (await db.execute(skill_stmt)).scalar_one_or_none()
    if skill:
        skill.proficiency = max(skill.proficiency, score_pct)
        skill.verified_via_assessment = True
        skill.last_assessed_at = datetime.now(timezone.utc)
    else:
        db.add(UserSkill(
            user_id=user_id,
            name=dto.topic.strip(),
            normalized_name=norm,
            proficiency=score_pct,
            level="Advanced" if score_pct >= 85 else "Intermediate",
            verified_via_assessment=True,
            last_assessed_at=datetime.now(timezone.utc)
        ))

    # Log XP
    db.add(ActivityLog(
        user_id=user_id,
        activity_type="assessment",
        title=f"Completed {dto.topic} Assessment ({score_pct}%)",
        duration_mins=15,
        xp_earned=50 if passed else 20
    ))

    await db.commit()
    return result

@router.get("/history")
async def get_assessment_history(
    user: Dict[str, Any] = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns previous assessment attempts for user."""
    user_id = user["id"]
    stmt = select(AssessmentAttempt).where(AssessmentAttempt.user_id == user_id).order_by(AssessmentAttempt.completed_at.desc())
    attempts = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": a.id,
            "assessmentId": a.assessment_id,
            "scorePercentage": a.score_percentage,
            "passed": a.passed,
            "completedAt": a.completed_at.isoformat()
        }
        for a in attempts
    ]
