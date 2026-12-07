from typing import Dict, Any, List
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime, timezone, timedelta

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.roadmap import Roadmap, RoadmapTask
from app.models.auth import UserSkill, Profile
from app.models.assessment import AssessmentAttempt
from app.models.observability import ActivityLog
from app.models.project import Project

router = APIRouter(prefix="/progress", tags=["progress"])

@router.get("/summary")
async def get_progress_summary(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Computes real progress telemetry:
    - Active Roadmap %
    - Real activity streak (consecutive days of logged activity)
    - Total study hours
    - 12-week activity heatmap matrix
    - Assessment score trend
    - Skill proficiency radar values
    """
    user_id = user["id"]

    # 1. Active Roadmap Progress
    rm_stmt = select(Roadmap).where(Roadmap.user_id == user_id, Roadmap.is_active.is_(True))
    roadmap = (await db.execute(rm_stmt)).scalar_one_or_none()
    roadmap_pct = roadmap.progress_pct if roadmap else 0

    # 2. Activity Logs & Study Hours
    logs_stmt = select(ActivityLog).where(ActivityLog.user_id == user_id).order_by(ActivityLog.occurred_on.desc())
    logs = (await db.execute(logs_stmt)).scalars().all()

    total_mins = sum(l.duration_mins for l in logs)
    study_hours = round(total_mins / 60.0, 1)

    # 3. Real Streak Calculation
    streak = 0
    now_date = datetime.now(timezone.utc).date()
    dates_with_activity = sorted(list({l.occurred_on.date() for l in logs}), reverse=True)

    if dates_with_activity:
        if dates_with_activity[0] == now_date or dates_with_activity[0] == (now_date - timedelta(days=1)):
            current_check = dates_with_activity[0]
            for act_date in dates_with_activity:
                if act_date == current_check:
                    streak += 1
                    current_check -= timedelta(days=1)
                else:
                    break

    # 4. 12-Week Activity Heatmap (84 days)
    heatmap = []
    activity_by_day = {}
    for l in logs:
        d_str = l.occurred_on.strftime("%Y-%m-%d")
        activity_by_day[d_str] = activity_by_day.get(d_str, 0) + 1

    for day_offset in range(83, -1, -1):
        day = now_date - timedelta(days=day_offset)
        d_key = day.strftime("%Y-%m-%d")
        count = activity_by_day.get(d_key, 0)
        level = min(4, count)
        heatmap.append({
            "date": d_key,
            "count": count,
            "level": level
        })

    # 5. Assessment Trend
    attempts_stmt = select(AssessmentAttempt).where(
        AssessmentAttempt.user_id == user_id
    ).order_by(AssessmentAttempt.completed_at.asc()).limit(10)
    attempts = (await db.execute(attempts_stmt)).scalars().all()
    assessment_trend = [
        {
            "id": a.id,
            "score": a.score_percentage,
            "passed": a.passed,
            "date": a.completed_at.strftime("%b %d")
        }
        for a in attempts
    ]

    # 6. Skill Radar
    skills_stmt = select(UserSkill).where(UserSkill.user_id == user_id).order_by(UserSkill.proficiency.desc()).limit(6)
    skills = (await db.execute(skills_stmt)).scalars().all()
    skill_radar = [
        {
            "skill": s.name,
            "proficiency": s.proficiency,
            "level": s.level
        }
        for s in skills
    ]

    # 7. Task totals for the active roadmap
    task_total_stmt = select(func.count(RoadmapTask.id)).where(
        RoadmapTask.user_id == user_id
    )
    total_topics = (await db.execute(task_total_stmt)).scalar() or 0

    completed_topics_stmt = select(func.count(RoadmapTask.id)).where(
        RoadmapTask.user_id == user_id,
        RoadmapTask.completed.is_(True)
    )
    completed_topics = (await db.execute(completed_topics_stmt)).scalar() or 0

    # 8. Project counts
    project_total_stmt = select(func.count(Project.id)).where(Project.user_id == user_id)
    projects_count = (await db.execute(project_total_stmt)).scalar() or 0

    active_project_stmt = select(func.count(Project.id)).where(
        Project.user_id == user_id,
        Project.status == "in_progress"
    )
    active_projects = (await db.execute(active_project_stmt)).scalar() or 0

    return {
        "streak": streak,
        "studyHours": study_hours,
        "study_hours": study_hours,
        "roadmapPercentage": roadmap_pct,
        "roadmap_percentage": roadmap_pct,
        "completedTasks": completed_topics,
        "completed_tasks": completed_topics,
        "totalTopics": total_topics,
        "total_topics": total_topics,
        "projectsCount": projects_count,
        "projects_count": projects_count,
        "activeProjects": active_projects,
        "active_projects": active_projects,
        "totalXp": sum(l.xp_earned for l in logs),
        "heatmap": heatmap,
        "assessmentTrend": assessment_trend,
        "skillRadar": skill_radar
    }


@router.get("/activity")
async def get_activity_log(
    limit: int = 50,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns the user's real activity log, newest first."""
    user_id = user["id"]
    stmt = (
        select(ActivityLog)
        .where(ActivityLog.user_id == user_id)
        .order_by(ActivityLog.occurred_on.desc())
        .limit(min(max(limit, 1), 200))
    )
    logs = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": log.id,
            "type": log.activity_type,
            "title": log.title,
            "durationMins": log.duration_mins,
            "duration_mins": log.duration_mins,
            "xp": log.xp_earned,
            "xp_earned": log.xp_earned,
            "date": log.occurred_on.isoformat(),
            "occurredOn": log.occurred_on.isoformat(),
        }
        for log in logs
    ]
