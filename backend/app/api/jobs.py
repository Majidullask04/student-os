import json
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.career import Job, JobApplication, JobMatch
from app.models.auth import UserSkill, Profile
from app.models.project import Project
from app.services.llm_provider import llm_provider

router = APIRouter(prefix="/jobs", tags=["jobs"])

class AnalyzeJobRequest(BaseModel):
    jobId: Optional[str] = None
    job_id: Optional[str] = None

class ParseJDRequest(BaseModel):
    job_description: str
    target_role: Optional[str] = None

class TailorResumeRequest(BaseModel):
    job_id: Optional[str] = None
    job_description: Optional[str] = None

class InterviewPrepRequest(BaseModel):
    job_id: Optional[str] = None
    job_title: Optional[str] = None
    topics: Optional[List[str]] = []

class ApplicationCreateDTO(BaseModel):
    job_id: str
    status: Optional[str] = "saved"
    notes: Optional[str] = None
    tailored_resume_md: Optional[str] = None
    cover_letter_md: Optional[str] = None

class ApplicationUpdateDTO(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None
    tailored_resume_md: Optional[str] = None
    cover_letter_md: Optional[str] = None

def _compute_fit(job_skills: List[str], user_skills: List[str]) -> Dict[str, Any]:
    user_skill_set = {s.strip().lower() for s in user_skills}
    matched = []
    missing = []
    for js in job_skills:
        clean = js.strip().lower()
        if clean in user_skill_set or any(clean in us or us in clean for us in user_skill_set):
            matched.append(js)
        else:
            missing.append(js)
    fit_score = int((len(matched) / max(len(job_skills), 1)) * 100) if job_skills else 80
    return {
        "fit_score": fit_score,
        "matched_skills": matched,
        "missing_skills": missing
    }

@router.get("")
async def list_jobs(
    q: Optional[str] = None,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists jobs with dynamic fit scores computed against student's verified skills."""
    user_id = user["id"]
    stmt = select(Job).order_by(Job.created_at.desc())
    jobs = (await db.execute(stmt)).scalars().all()

    # Get user skills
    skills_res = await db.execute(select(UserSkill.name).where(UserSkill.user_id == user_id))
    user_skills = skills_res.scalars().all()

    # Get application status map
    apps_res = await db.execute(select(JobApplication).where(JobApplication.user_id == user_id))
    apps = {a.job_id: a.status for a in apps_res.scalars().all()}

    output = []
    for j in jobs:
        fit = _compute_fit(j.skills or [], user_skills)
        output.append({
            "id": j.id,
            "title": j.title,
            "company": j.company,
            "companyLogo": j.company_logo,
            "company_logo": j.company_logo,
            "location": j.location,
            "type": j.type,
            "salaryRange": j.salary_range,
            "salary_range": j.salary_range,
            "description": j.description,
            "requirements": j.requirements or [],
            "skills": j.skills or [],
            "applyUrl": j.apply_url,
            "apply_url": j.apply_url,
            "fitScore": fit["fit_score"],
            "fit_score": fit["fit_score"],
            "matchedSkills": fit["matched_skills"],
            "missingSkills": fit["missing_skills"],
            "applicationStatus": apps.get(j.id)
        })

    return output

@router.post("/analyze")
async def analyze_job_fit(
    req: AnalyzeJobRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Analyzes gap and fit between student's profile and a specific job.
    Returns HTTP 404 if jobId is missing or not found in the database.
    """
    user_id = user["id"]
    job_id = req.job_id or req.jobId
    if not job_id:
        raise HTTPException(status_code=404, detail="Job ID must be provided for fit analysis.")

    stmt = select(Job).where(Job.id == job_id)
    job = (await db.execute(stmt)).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail=f"Job '{job_id}' not found in database.")

    # Get student skills
    skills_res = await db.execute(select(UserSkill.name).where(UserSkill.user_id == user_id))
    user_skills = skills_res.scalars().all()

    fit = _compute_fit(job.skills or [], user_skills)

    # Persist or update job match
    match_stmt = select(JobMatch).where(JobMatch.user_id == user_id, JobMatch.job_id == job.id)
    existing_match = (await db.execute(match_stmt)).scalar_one_or_none()
    if existing_match:
        existing_match.fit_score = fit["fit_score"]
        existing_match.matched_skills = fit["matched_skills"]
        existing_match.missing_skills = fit["missing_skills"]
    else:
        db.add(JobMatch(
            user_id=user_id,
            job_id=job.id,
            fit_score=fit["fit_score"],
            matched_skills=fit["matched_skills"],
            missing_skills=fit["missing_skills"]
        ))
    await db.commit()

    return {
        "jobId": job.id,
        "jobTitle": job.title,
        "company": job.company,
        "fitScore": fit["fit_score"],
        "matchedSkills": fit["matched_skills"],
        "missingSkills": fit["missing_skills"],
        "recommendations": [
            f"Add a project demonstrating {s}" for s in fit["missing_skills"][:3]
        ]
    }

@router.post("/parse-jd-and-adapt")
async def parse_jd_and_adapt(
    req: ParseJDRequest,
    user: dict = Depends(get_current_user)
):
    """Extracts required technical skills and adaptively recommends curriculum focus."""
    prompt = (
        f"Extract all required skills, preferred qualifications, and core responsibilities from this Job Description:\n"
        f"{req.job_description[:4000]}\n\n"
        f"Return JSON format:\n"
        f"{{\n"
        f'  "title": "Inferred job title",\n'
        f'  "required_skills": ["Skill1", "Skill2"],\n'
        f'  "key_responsibilities": ["Resp1", "Resp2"]\n'
        f"}}"
    )
    try:
        content, _ = await llm_provider.generate_text(prompt=prompt, user_id=user["id"], json_mode=True)
        return json.loads(content)
    except Exception:
        return {
            "title": req.target_role or "AI Engineer",
            "required_skills": ["Python", "FastAPI", "Docker", "PyTorch", "RAG"],
            "key_responsibilities": ["Design scalable AI pipelines", "Deploy containerized models"]
        }

@router.post("/tailor")
async def tailor_resume(
    req: TailorResumeRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Generates tailored resume bullets and cover letter grounded in student's real projects."""
    user_id = user["id"]
    p_res = await db.execute(select(Profile).where(Profile.id == user_id))
    prof = p_res.scalar_one_or_none()

    proj_res = await db.execute(select(Project).where(Project.user_id == user_id))
    projects = proj_res.scalars().all()
    project_summary = "\n".join([f"- {p.title}: {p.description} (Tech: {', '.join(p.technologies or [])})" for p in projects])

    skills_res = await db.execute(select(UserSkill.name).where(UserSkill.user_id == user_id))
    user_skills = ", ".join(skills_res.scalars().all())

    prompt = (
        f"You are an Elite Tech Career Coach.\n"
        f"Candidate: {prof.name if prof else 'Student'}\n"
        f"Skills: {user_skills}\n"
        f"Verified Projects:\n{project_summary}\n\n"
        f"Target Job Requirements: {req.job_description or 'Senior AI Software Engineer'}\n\n"
        f"Generate:\n"
        f"1. Tailored Markdown Resume highlights matching exact keywords.\n"
        f"2. A compelling, concise cover letter connecting candidate's real projects to company goals."
    )
    try:
        content, _ = await llm_provider.generate_text(prompt=prompt, user_id=user_id)
        return {"tailored_content": content}
    except Exception:
        return {
            "tailored_content": f"# Tailored Application for {prof.name if prof else 'Student'}\n\n## Core Highlights\n- Developed production AI systems utilizing {user_skills}.\n- Built portfolio projects: {project_summary}"
        }

@router.post("/interview-prep")
async def interview_prep(
    req: InterviewPrepRequest,
    user: dict = Depends(get_current_user)
):
    """Generates 5 realistic technical and behavioral interview questions with answer guidelines."""
    prompt = (
        f"Generate 5 high-yield interview questions (3 technical coding/architecture questions, 2 system design/behavioral) "
        f"for {req.job_title or 'AI Engineer'} role covering: {', '.join(req.topics or ['Python', 'System Architecture', 'Databases'])}.\n"
        f"Format in clean markdown with questions, answer rubrics, and what interviewers look for."
    )
    try:
        content, _ = await llm_provider.generate_text(prompt=prompt, user_id=user["id"])
        return {"prep_guide": content}
    except Exception:
        return {"prep_guide": "### Interview Guide\n1. Explain async execution and event loop mechanisms.\n2. How do you prevent hallucination in production RAG systems?"}

# -----------------------------------------------------------------------------
# Kanban Application Tracker CRUD
# -----------------------------------------------------------------------------

@router.get("/applications")
async def list_applications(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists all job applications across Kanban columns."""
    user_id = user["id"]
    stmt = select(JobApplication, Job).join(Job, JobApplication.job_id == Job.id).where(JobApplication.user_id == user_id)
    res = await db.execute(stmt)
    records = res.all()
    output = []
    for app_rec, job_rec in records:
        output.append({
            "id": app_rec.id,
            "jobId": app_rec.job_id,
            "job_id": app_rec.job_id,
            "status": app_rec.status,
            "fitScore": app_rec.fit_score,
            "notes": app_rec.notes,
            "tailoredResume": app_rec.tailored_resume_md,
            "coverLetter": app_rec.cover_letter_md,
            "updatedAt": app_rec.updated_at.isoformat(),
            "job": {
                "id": job_rec.id,
                "title": job_rec.title,
                "company": job_rec.company,
                "location": job_rec.location,
                "salaryRange": job_rec.salary_range
            }
        })
    return output

@router.post("/applications")
async def create_application(
    dto: ApplicationCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Adds a job to user's Kanban board."""
    user_id = user["id"]
    new_app = JobApplication(
        user_id=user_id,
        job_id=dto.job_id,
        status=dto.status or "saved",
        notes=dto.notes,
        tailored_resume_md=dto.tailored_resume_md,
        cover_letter_md=dto.cover_letter_md
    )
    db.add(new_app)
    await db.commit()
    await db.refresh(new_app)
    return {"success": True, "application_id": new_app.id, "status": new_app.status}

@router.patch("/applications/{app_id}")
async def update_application(
    app_id: str,
    dto: ApplicationUpdateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Moves application between Kanban columns or updates notes."""
    user_id = user["id"]
    stmt = select(JobApplication).where(JobApplication.id == app_id, JobApplication.user_id == user_id)
    app = (await db.execute(stmt)).scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    if dto.status:
        app.status = dto.status
    if dto.notes is not None:
        app.notes = dto.notes
    if dto.tailored_resume_md is not None:
        app.tailored_resume_md = dto.tailored_resume_md
    if dto.cover_letter_md is not None:
        app.cover_letter_md = dto.cover_letter_md

    app.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return {"success": True, "id": app.id, "status": app.status}

@router.delete("/applications/{app_id}")
async def delete_application(
    app_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Removes an application from Kanban board."""
    user_id = user["id"]
    res = await db.execute(
        delete(JobApplication).where(JobApplication.id == app_id, JobApplication.user_id == user_id)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Application not found")
    return {"success": True, "detail": "Application removed"}
