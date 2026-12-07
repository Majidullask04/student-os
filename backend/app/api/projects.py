import json
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.project import Project, ProjectMilestone
from app.services.llm_provider import llm_provider

router = APIRouter(prefix="/projects", tags=["projects"])

class ProjectCreateDTO(BaseModel):
    title: str
    description: str
    role: Optional[str] = "AI Engineer"
    difficulty: Optional[str] = "Intermediate"
    technologies: Optional[List[str]] = []
    techStack: Optional[List[str]] = None
    status: Optional[str] = "In Progress"
    github_url: Optional[str] = None
    live_url: Optional[str] = None
    architecture_overview: Optional[str] = None
    estimated_hours: Optional[float] = 20.0
    milestones: Optional[List[str]] = []

class ProjectUpdateDTO(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    role: Optional[str] = None
    difficulty: Optional[str] = None
    technologies: Optional[List[str]] = None
    techStack: Optional[List[str]] = None
    github_url: Optional[str] = None
    live_url: Optional[str] = None
    status: Optional[str] = None
    architecture_overview: Optional[str] = None
    estimated_hours: Optional[float] = None
    completed_hours: Optional[float] = None

class MilestoneToggleDTO(BaseModel):
    is_completed: bool

class GenerateProjectDTO(BaseModel):
    role: Optional[str] = "AI Engineer"
    skills: Optional[List[str]] = ["Python", "FastAPI"]
    difficulty: Optional[str] = "Intermediate"
    topic: Optional[str] = None

STATUS_LABELS = {
    "in_progress": "In Progress",
    "completed": "Completed",
    "idea": "Idea",
}


def _status_to_label(value: Optional[str]) -> str:
    if not value:
        return "In Progress"
    normalized = value.strip().lower().replace(" ", "_").replace("-", "_")
    return STATUS_LABELS.get(normalized, "In Progress")


def _status_to_db(value: Optional[str]) -> str:
    if not value:
        return "in_progress"
    normalized = value.strip().lower().replace(" ", "_").replace("-", "_")
    return normalized if normalized in STATUS_LABELS else "in_progress"


async def _hydrate_project(proj: Project, db: AsyncSession) -> Dict[str, Any]:
    stmt = select(ProjectMilestone).where(
        ProjectMilestone.project_id == proj.id
    ).order_by(ProjectMilestone.order_index.asc())
    milestones = (await db.execute(stmt)).scalars().all()
    completed_count = sum(1 for m in milestones if m.is_completed)
    progress_pct = int((completed_count / len(milestones)) * 100) if milestones else 0
    technologies = proj.technologies or []

    return {
        "id": proj.id,
        "title": proj.title,
        "description": proj.description,
        "role": proj.role,
        "difficulty": proj.difficulty,
        "technologies": technologies,
        "techStack": technologies,
        "githubUrl": proj.github_url,
        "github_url": proj.github_url,
        "liveUrl": proj.live_url,
        "live_url": proj.live_url,
        "status": _status_to_label(proj.status),
        "statusRaw": proj.status,
        "architectureOverview": proj.architecture_overview,
        "architecture_overview": proj.architecture_overview,
        "estimatedHours": proj.estimated_hours,
        "completedHours": proj.completed_hours,
        "progress": progress_pct,
        "category": "Portfolio",
        "milestones": [
            {
                "id": m.id,
                "orderIndex": m.order_index,
                "title": m.title,
                "description": m.description,
                "isCompleted": m.is_completed,
                "is_completed": m.is_completed
            }
            for m in milestones
        ],
        "createdAt": proj.created_at.isoformat()
    }

@router.get("")
async def list_projects(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists all portfolio projects for the student."""
    user_id = user["id"]
    stmt = select(Project).where(Project.user_id == user_id).order_by(Project.created_at.desc())
    projects = (await db.execute(stmt)).scalars().all()
    return [await _hydrate_project(p, db) for p in projects]

@router.get("/{project_id}")
async def get_project(
    project_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Fetches details for a specific project."""
    user_id = user["id"]
    stmt = select(Project).where(Project.id == project_id, Project.user_id == user_id)
    proj = (await db.execute(stmt)).scalar_one_or_none()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    return await _hydrate_project(proj, db)

@router.post("")
async def create_project(
    dto: ProjectCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Creates a new student portfolio project."""
    user_id = user["id"]
    new_proj = Project(
        user_id=user_id,
        title=dto.title,
        description=dto.description,
        role=dto.role or "AI Engineer",
        difficulty=dto.difficulty or "Intermediate",
        technologies=dto.techStack or dto.technologies or [],
        github_url=dto.github_url,
        live_url=dto.live_url,
        architecture_overview=dto.architecture_overview,
        estimated_hours=dto.estimated_hours or 20.0,
        status=_status_to_db(dto.status)
    )
    db.add(new_proj)
    await db.flush()

    # Add milestones
    milestones = dto.milestones or ["1. Architecture & Design", "2. Core API Implementation", "3. Testing & CI/CD", "4. Deployment & Showcase"]
    for idx, m_title in enumerate(milestones):
        db.add(ProjectMilestone(
            project_id=new_proj.id,
            order_index=idx + 1,
            title=m_title,
            is_completed=False
        ))

    await db.commit()
    await db.refresh(new_proj)
    return await _hydrate_project(new_proj, db)

@router.patch("/{project_id}")
async def update_project(
    project_id: str,
    dto: ProjectUpdateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Updates project fields."""
    user_id = user["id"]
    stmt = select(Project).where(Project.id == project_id, Project.user_id == user_id)
    proj = (await db.execute(stmt)).scalar_one_or_none()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")

    update_data = dto.model_dump(exclude_unset=True)
    if "techStack" in update_data:
        update_data["technologies"] = update_data.pop("techStack")
    if "status" in update_data:
        update_data["status"] = _status_to_db(update_data["status"])
    for field, val in update_data.items():
        if hasattr(proj, field):
            setattr(proj, field, val)

    proj.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return await _hydrate_project(proj, db)

@router.delete("/{project_id}")
async def delete_project(
    project_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Deletes a portfolio project."""
    user_id = user["id"]
    res = await db.execute(
        delete(Project).where(Project.id == project_id, Project.user_id == user_id)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"success": True, "detail": "Project deleted"}

@router.patch("/{project_id}/milestones/{milestone_id}")
async def toggle_project_milestone(
    project_id: str,
    milestone_id: str,
    dto: MilestoneToggleDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Toggles milestone completion status."""
    user_id = user["id"]
    # Verify project ownership
    proj_stmt = select(Project).where(Project.id == project_id, Project.user_id == user_id)
    proj = (await db.execute(proj_stmt)).scalar_one_or_none()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")

    m_stmt = select(ProjectMilestone).where(
        ProjectMilestone.id == milestone_id,
        ProjectMilestone.project_id == project_id
    )
    milestone = (await db.execute(m_stmt)).scalar_one_or_none()
    if not milestone:
        raise HTTPException(status_code=404, detail="Milestone not found")

    milestone.is_completed = dto.is_completed
    milestone.completed_at = datetime.now(timezone.utc) if dto.is_completed else None

    # Check if all milestones completed
    all_m = (await db.execute(select(ProjectMilestone).where(ProjectMilestone.project_id == project_id))).scalars().all()
    if all(m.is_completed for m in all_m):
        proj.status = "completed"
    else:
        proj.status = "in_progress"

    await db.commit()
    return {"success": True, "milestone_id": milestone_id, "is_completed": dto.is_completed}

@router.post("/generate")
async def generate_project_blueprint(
    dto: GenerateProjectDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Generates a personalized production portfolio project blueprint via AI
    and commits it directly to the database before returning.
    """
    user_id = user["id"]
    role = dto.role or "AI Engineer"
    skills_str = ", ".join(dto.skills or ["Python", "FastAPI"])

    system_prompt = (
        "You are an Elite Portfolio Architect for student software engineers.\n"
        "Design an impressive, real-world portfolio project that proves practical capability to hiring managers.\n"
        "Respond with a valid JSON object matching this schema:\n"
        "{\n"
        '  "title": "Clear catchy title",\n'
        '  "description": "Executive summary of the problem and solution",\n'
        '  "role": "Target role",\n'
        '  "difficulty": "Beginner | Intermediate | Advanced",\n'
        '  "technologies": ["Tech1", "Tech2", "Tech3"],\n'
        '  "architecture_overview": "Detailed markdown architectural design with components and data flow",\n'
        '  "estimated_hours": 25,\n'
        '  "milestones": ["Milestone 1: Spec", "Milestone 2: Core Engine", "Milestone 3: UI/API", "Milestone 4: Testing & Deployment"]\n'
        "}"
    )

    prompt = f"Design a {dto.difficulty or 'Intermediate'} project for an aspiring {role} focusing on skills: {skills_str}. Topic: {dto.topic or 'Modern AI Systems'}."

    try:
        content, _ = await llm_provider.generate_text(
            prompt=prompt,
            system_prompt=system_prompt,
            user_id=user_id,
            json_mode=True
        )
        parsed = json.loads(content)
        if not isinstance(parsed, dict) or not parsed.get("title"):
            raise ValueError("Provider returned an incomplete blueprint.")
    except Exception as exc:
        # Surface the failure. A fabricated blueprint would look like real work.
        raise HTTPException(
            status_code=502,
            detail=(
                "The project architect could not generate a blueprint. "
                "Check that an AI provider is configured in Settings and try again."
            ),
        ) from exc

    new_proj = Project(
        user_id=user_id,
        title=parsed.get("title", f"{role} Capstone Project"),
        description=parsed.get("description", "Comprehensive capstone project."),
        role=role,
        difficulty=parsed.get("difficulty", "Intermediate"),
        technologies=parsed.get("technologies", ["Python", "FastAPI"]),
        architecture_overview=parsed.get("architecture_overview", "Standard three-tier architecture."),
        estimated_hours=float(parsed.get("estimated_hours", 20.0)),
        status="in_progress"
    )
    db.add(new_proj)
    await db.flush()

    for idx, m_title in enumerate(parsed.get("milestones", [])):
        db.add(ProjectMilestone(
            project_id=new_proj.id,
            order_index=idx + 1,
            title=m_title,
            is_completed=False
        ))

    await db.commit()
    await db.refresh(new_proj)
    return await _hydrate_project(new_proj, db)
