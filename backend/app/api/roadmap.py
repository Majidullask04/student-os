import json
import uuid
import asyncio
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db, async_session_factory
from app.models.roadmap import Roadmap, RoadmapModule, RoadmapTask, RoadmapGenerationJob
from app.models.document import Document
from app.models.observability import ActivityLog
from app.workers.tasks import dispatch_roadmap_job
from app.services.document_extractor import document_extractor
from app.services.llm_provider import llm_provider

router = APIRouter(tags=["roadmap"])

class TaskToggleDTO(BaseModel):
    taskId: Optional[str] = None
    task_id: Optional[str] = None
    completed: bool

class GenerateRoadmapDTO(BaseModel):
    role: Optional[str] = "AI Engineer"
    weekly_hours: Optional[int] = 10
    focus_areas: Optional[List[str]] = []

class ImportJsonDTO(BaseModel):
    title: str
    target_role: Optional[str] = None
    weekly_hours: Optional[int] = 10
    modules: List[Dict[str, Any]]

class ExtractPromptRequest(BaseModel):
    title: Optional[str] = "Custom Study Roadmap"
    raw_text: Optional[str] = None
    source_url: Optional[str] = None

# Helper to format a roadmap into the frontend expected JSON structure
async def _hydrate_roadmap(roadmap: Roadmap, db: AsyncSession) -> Dict[str, Any]:
    # Fetch modules
    m_res = await db.execute(
        select(RoadmapModule).where(RoadmapModule.roadmap_id == roadmap.id).order_by(RoadmapModule.order_index.asc())
    )
    modules = m_res.scalars().all()

    stages_out = []
    total_tasks_count = 0
    total_completed_tasks = 0

    for m in modules:
        t_res = await db.execute(
            select(RoadmapTask).where(RoadmapTask.module_id == m.id).order_by(RoadmapTask.created_at.asc())
        )
        tasks = t_res.scalars().all()
        tasks_out = []
        completed_in_mod = 0
        for t in tasks:
            is_done = bool(t.completed or t.is_completed)
            if is_done:
                completed_in_mod += 1
                total_completed_tasks += 1
            total_tasks_count += 1
            tasks_out.append({
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "taskType": t.task_type,
                "task_type": t.task_type,
                "taskLevel": t.task_level,
                "priority": t.priority,
                "estimatedHours": t.estimated_hours,
                "estimated_hours": t.estimated_hours,
                "estimated_mins": t.estimated_mins,
                "completed": is_done,
                "is_completed": is_done,
                "inProgress": t.in_progress,
                "resourceUrl": t.resource_url,
                "source_page_ref": t.source_page_ref,
                "dependencies": t.dependencies or []
            })

        mod_pct = int((completed_in_mod / len(tasks)) * 100) if tasks else 0
        stages_out.append({
            "id": m.id,
            "number": m.stage_number,
            "stageNumber": m.stage_number,
            "stage_number": m.stage_number,
            "title": m.title,
            "description": m.description,
            "status": m.status,
            "estimatedHours": m.estimated_hours,
            "estimated_hours": m.estimated_hours,
            "totalTasks": len(tasks),
            "completedTasks": completed_in_mod,
            "percentage": mod_pct,
            "whyThisStep": m.why_this_step,
            "source_section": m.source_section,
            "tasks": tasks_out
        })

    overall_pct = int((total_completed_tasks / total_tasks_count) * 100) if total_tasks_count else 0
    return {
        "id": roadmap.id,
        "title": roadmap.title,
        "goal": roadmap.goal or roadmap.title,
        "targetRole": roadmap.target_role,
        "target_role": roadmap.target_role,
        "sourceType": roadmap.source_type,
        "source_type": roadmap.source_type,
        "source_document_id": roadmap.source_document_id,
        "isActive": roadmap.is_active,
        "is_active": roadmap.is_active,
        "weekly_hours_budget": roadmap.weekly_hours_budget,
        "overallPercentage": overall_pct,
        "progress_pct": overall_pct,
        "stages": stages_out,
        "modules": stages_out
    }

# -----------------------------------------------------------------------------
# Active Roadmap & Multi-Roadmap Switcher
# -----------------------------------------------------------------------------

@router.get("/roadmap")
@router.get("/roadmap/active")
async def get_active_roadmap(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns active roadmap for user; generates an adaptive one if none exists."""
    user_id = user["id"]
    stmt = select(Roadmap).where(
        Roadmap.user_id == user_id,
        Roadmap.is_active.is_(True)
    ).order_by(Roadmap.created_at.desc())
    res = await db.execute(stmt)
    roadmap = res.scalar_one_or_none()

    if not roadmap:
        # Check any roadmap
        stmt2 = select(Roadmap).where(Roadmap.user_id == user_id).order_by(Roadmap.created_at.desc())
        roadmap = (await db.execute(stmt2)).scalar_one_or_none()

    if not roadmap:
        # Generate initial foundational roadmap
        from app.agents.learning_agent import learning_agent
        from app.models.auth import Profile, UserSkill
        p_res = await db.execute(select(Profile).where(Profile.id == user_id))
        prof = p_res.scalar_one_or_none()
        s_res = await db.execute(select(UserSkill).where(UserSkill.user_id == user_id))
        skills = [s.name for s in s_res.scalars().all()]

        blueprint = await learning_agent.generate_adaptive_roadmap({
            "targetRole": prof.target_role if prof else "AI Engineer",
            "skills": skills,
            "weekly_hours": prof.weekly_hours if prof else 10,
            "user_id": user_id
        })

        roadmap = Roadmap(
            user_id=user_id,
            title=blueprint.get("title", f"{prof.target_role if prof else 'AI Engineer'} Roadmap"),
            target_role=blueprint.get("target_role", "AI Engineer"),
            source_type="ai_role",
            is_active=True,
            weekly_hours_budget=10,
            status="in_progress"
        )
        db.add(roadmap)
        await db.flush()

        for m_idx, m_data in enumerate(blueprint.get("modules", [])):
            mod = RoadmapModule(
                roadmap_id=roadmap.id,
                stage_number=m_idx + 1,
                order_index=m_idx + 1,
                title=m_data.get("title", f"Module {m_idx + 1}"),
                description=m_data.get("description", ""),
                status="In Progress" if m_idx == 0 else "Upcoming",
                estimated_hours=float(m_data.get("estimated_hours", 10.0)),
                why_this_step=m_data.get("why_this_step", "")
            )
            db.add(mod)
            await db.flush()

            for t_idx, t_data in enumerate(m_data.get("tasks", [])):
                db.add(RoadmapTask(
                    module_id=mod.id,
                    user_id=user_id,
                    title=t_data.get("title", f"Task {t_idx + 1}"),
                    description=t_data.get("description", ""),
                    task_type=t_data.get("task_type", "Hands-on"),
                    priority=t_data.get("priority", "medium"),
                    estimated_mins=int(t_data.get("estimated_mins", 120)),
                    completed=False
                ))

        await db.commit()
        await db.refresh(roadmap)

    return await _hydrate_roadmap(roadmap, db)

@router.get("/roadmaps")
async def list_user_roadmaps(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists all roadmaps created by the user."""
    user_id = user["id"]
    stmt = select(Roadmap).where(Roadmap.user_id == user_id).order_by(Roadmap.created_at.desc())
    roadmaps = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "targetRole": r.target_role,
            "target_role": r.target_role,
            "sourceType": r.source_type,
            "source_type": r.source_type,
            "isActive": r.is_active,
            "is_active": r.is_active,
            "progress_pct": r.progress_pct,
            "overallPercentage": r.progress_pct,
            "createdAt": r.created_at.isoformat()
        }
        for r in roadmaps
    ]

@router.get("/roadmaps/{roadmap_id}")
async def get_roadmap_by_id(
    roadmap_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Fetches a specific roadmap by ID."""
    user_id = user["id"]
    stmt = select(Roadmap).where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id)
    roadmap = (await db.execute(stmt)).scalar_one_or_none()
    if not roadmap:
        raise HTTPException(status_code=404, detail="Roadmap not found")
    return await _hydrate_roadmap(roadmap, db)

@router.patch("/roadmaps/{roadmap_id}/activate")
async def activate_roadmap(
    roadmap_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Sets a roadmap as active."""
    user_id = user["id"]
    await db.execute(
        update(Roadmap).where(Roadmap.user_id == user_id).values(is_active=False)
    )
    res = await db.execute(
        update(Roadmap).where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id).values(is_active=True)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Roadmap not found")
    return {"success": True, "detail": "Roadmap set as active"}

@router.delete("/roadmaps/{roadmap_id}")
async def delete_roadmap(
    roadmap_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Deletes a roadmap."""
    user_id = user["id"]
    res = await db.execute(
        delete(Roadmap).where(Roadmap.id == roadmap_id, Roadmap.user_id == user_id)
    )
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Roadmap not found")
    return {"success": True, "detail": "Roadmap deleted"}

# -----------------------------------------------------------------------------
# Task Checkoff & Progress Recalculation
# -----------------------------------------------------------------------------

@router.patch("/roadmap/tasks/{task_id}")
@router.post("/progress")
async def update_task_progress(
    req: TaskToggleDTO,
    task_id: Optional[str] = None,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Marks task complete/incomplete.
    Recalculates module & roadmap progress percentage and records activity log.
    """
    user_id = user["id"]
    target_id = task_id or req.task_id or req.taskId
    if not target_id:
        raise HTTPException(status_code=400, detail="task_id is required")

    stmt = select(RoadmapTask).where(RoadmapTask.id == target_id, RoadmapTask.user_id == user_id)
    task = (await db.execute(stmt)).scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    task.completed = req.completed
    task.is_completed = req.completed
    task.completed_at = datetime.now(timezone.utc) if req.completed else None

    # Find roadmap and recalculate
    mod_stmt = select(RoadmapModule).where(RoadmapModule.id == task.module_id)
    mod = (await db.execute(mod_stmt)).scalar_one_or_none()
    overall_percentage = 0

    if mod:
        rm_stmt = select(Roadmap).where(Roadmap.id == mod.roadmap_id)
        rm = (await db.execute(rm_stmt)).scalar_one_or_none()

        # Recalculate tasks in roadmap
        all_tasks_res = await db.execute(
            select(RoadmapTask).join(RoadmapModule).where(RoadmapModule.roadmap_id == mod.roadmap_id)
        )
        all_tasks = all_tasks_res.scalars().all()
        done_count = sum(1 for t in all_tasks if (t.id == task.id and req.completed) or (t.id != task.id and (t.completed or t.is_completed)))
        overall_percentage = int((done_count / len(all_tasks)) * 100) if all_tasks else 0

        if rm:
            rm.progress_pct = overall_percentage
            rm.overall_percentage = overall_percentage

    # Log XP if completed
    if req.completed:
        db.add(ActivityLog(
            user_id=user_id,
            activity_type="task_completion",
            title=f"Completed task: {task.title}",
            duration_mins=task.estimated_mins or 30,
            xp_earned=25
        ))

    await db.commit()

    return {
        "success": True,
        "taskId": target_id,
        "completed": req.completed,
        "overallPercentage": overall_percentage,
        "progress_pct": overall_percentage
    }

# -----------------------------------------------------------------------------
# Document & Planner-Map to Custom Roadmap Pipeline
# -----------------------------------------------------------------------------

@router.post("/roadmap/from-document", status_code=status.HTTP_202_ACCEPTED)
async def create_roadmap_from_document(
    file: Optional[UploadFile] = File(None),
    source_url: Optional[str] = Form(None),
    title: Optional[str] = Form(None),
    target_deadline: Optional[str] = Form(None),
    weekly_hours: Optional[int] = Form(10),
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Accepts PDF, image map, DOCX, MD, TXT, or URL.
    Creates Document & RoadmapGenerationJob records and dispatches background worker.
    Returns HTTP 202 Accepted with job_id for live progress tracking.
    """
    user_id = user["id"]
    if not file and not source_url:
        raise HTTPException(status_code=400, detail="Must provide either a file or a source_url.")

    doc_title = title or "Custom Syllabus"
    extracted_text = ""
    extracted_outline = {}
    source_type = "url" if source_url else "upload"
    file_size = 0

    if file:
        file_bytes = await file.read()
        file_size = len(file_bytes)
        doc_title = title or file.filename or "Uploaded Document"
        content_type = file.content_type or "application/octet-stream"

        extracted = await document_extractor.extract_from_file_bytes(
            file_bytes=file_bytes,
            filename=file.filename or "upload.pdf",
            content_type=content_type,
            user_id=user_id
        )
        extracted_text = extracted["text"]
        extracted_outline = extracted["outline"]
        source_type = extracted["source_type"]

    document = Document(
        user_id=user_id,
        title=doc_title,
        source_type=source_type,
        file_size_bytes=file_size,
        source_url=source_url,
        status="ready" if extracted_text else "processing",
        extracted_text=extracted_text,
        extracted_outline=extracted_outline
    )
    db.add(document)
    await db.flush()

    job = RoadmapGenerationJob(
        user_id=user_id,
        document_id=document.id,
        status="queued",
        progress_pct=10,
        stage_message="Queued document for roadmap synthesis"
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    # Dispatch to background task runner
    dispatch_roadmap_job(job.id)

    return {
        "success": True,
        "job_id": job.id,
        "document_id": document.id,
        "status": job.status,
        "stage_message": job.stage_message
    }

@router.get("/roadmap/jobs/{job_id}")
async def get_roadmap_job_status(
    job_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns current status and progress percentage of a generation job."""
    user_id = user["id"]
    stmt = select(RoadmapGenerationJob).where(
        RoadmapGenerationJob.id == job_id,
        RoadmapGenerationJob.user_id == user_id
    )
    job = (await db.execute(stmt)).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    return {
        "job_id": job.id,
        "status": job.status,
        "progress_pct": job.progress_pct,
        "stage_message": job.stage_message,
        "roadmap_id": job.roadmap_id,
        "error_message": job.error_message
    }

@router.get("/roadmap/jobs/{job_id}/stream")
async def stream_job_status(
    job_id: str,
    user: dict = Depends(get_current_user)
):
    """Server-Sent Events (SSE) stream for live job progress."""
    user_id = user["id"]

    async def event_generator():
        last_progress = -1
        for _ in range(60): # Stream for up to 60 seconds
            async with async_session_factory() as session:
                stmt = select(RoadmapGenerationJob).where(
                    RoadmapGenerationJob.id == job_id,
                    RoadmapGenerationJob.user_id == user_id
                )
                job = (await session.execute(stmt)).scalar_one_or_none()
                if not job:
                    yield f"data: {json.dumps({'error': 'Job not found'})}\n\n"
                    break

                if job.progress_pct != last_progress or job.status in ("ready", "failed"):
                    last_progress = job.progress_pct
                    payload = {
                        "job_id": job.id,
                        "status": job.status,
                        "progress_pct": job.progress_pct,
                        "stage_message": job.stage_message,
                        "roadmap_id": job.roadmap_id,
                        "error_message": job.error_message
                    }
                    yield f"data: {json.dumps(payload)}\n\n"

                if job.status in ("ready", "failed"):
                    break

            await asyncio.sleep(1.0)

    return StreamingResponse(event_generator(), media_type="text/event-stream")

# -----------------------------------------------------------------------------
# Mode 4: Zero-Key Manual JSON Bridge (100% Free Mobile / Desktop Fallback)
# -----------------------------------------------------------------------------

@router.post("/roadmap/extract-prompt")
async def extract_prompt_for_manual_mode(
    req: ExtractPromptRequest,
    user: dict = Depends(get_current_user)
):
    """
    Extracts text from input and generates a complete, copyable prompt
    containing the target Roadmap JSON Schema for users to paste into free ChatGPT/Gemini.
    """
    title = req.title or "Custom Learning Plan"
    content = req.raw_text or ""
    if req.source_url and not content:
        scraped = await document_extractor.extract_from_url(req.source_url)
        content = scraped.get("text", "")

    json_schema = {
        "title": "Exact title of the study roadmap",
        "target_role": "Target role (e.g. AI Engineer)",
        "weekly_hours": 10,
        "modules": [
            {
                "title": "Module Title",
                "description": "Short module overview",
                "estimated_hours": 8.0,
                "why_this_step": "Educational rationale",
                "tasks": [
                    {
                        "title": "Actionable task name",
                        "description": "Specific exercise or resource",
                        "task_type": "Theory | Hands-on | Project | Security",
                        "priority": "high | medium | low",
                        "estimated_mins": 90,
                        "source_page_ref": "Page 1 or Section 2"
                    }
                ]
            }
        ]
    }

    prompt_text = (
        f"You are a Principal Curriculum Architect for Student OS.\n"
        f"I have a course syllabus / curriculum titled '{title}'.\n"
        f"Generate a comprehensive, actionable study roadmap matching the exact JSON schema below.\n"
        f"Return ONLY valid raw JSON with no conversational text or markdown codeblocks.\n\n"
        f"TARGET JSON SCHEMA:\n{json.dumps(json_schema, indent=2)}\n\n"
        f"SYLLABUS CONTENT:\n{content[:6000]}"
    )

    return {
        "title": title,
        "prompt": prompt_text,
        "instructions": "Copy this structured prompt, paste it into your free ChatGPT or Gemini app, and then paste the returned JSON back into Student OS."
    }

@router.post("/roadmap/import-json")
async def import_json_roadmap(
    req: ImportJsonDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Validates user-provided JSON from their own free ChatGPT/Gemini
    and saves it directly as a real, persistent roadmap.
    """
    user_id = user["id"]
    if not req.modules:
        raise HTTPException(status_code=400, detail="Roadmap must contain at least one module.")

    new_roadmap = Roadmap(
        user_id=user_id,
        title=req.title,
        target_role=req.target_role or req.title,
        source_type="manual_json",
        is_active=True,
        weekly_hours_budget=req.weekly_hours or 10,
        status="in_progress",
        progress_pct=0,
        overall_percentage=0,
        generated_by_agent="manual_json_bridge"
    )
    db.add(new_roadmap)
    await db.flush()

    for m_idx, m_data in enumerate(req.modules):
        mod = RoadmapModule(
            roadmap_id=new_roadmap.id,
            stage_number=m_idx + 1,
            order_index=m_idx + 1,
            title=m_data.get("title", f"Module {m_idx + 1}"),
            description=m_data.get("description", ""),
            status="In Progress" if m_idx == 0 else "Upcoming",
            estimated_hours=float(m_data.get("estimated_hours", 10.0)),
            why_this_step=m_data.get("why_this_step", "")
        )
        db.add(mod)
        await db.flush()

        for t_idx, t_data in enumerate(m_data.get("tasks", [])):
            db.add(RoadmapTask(
                module_id=mod.id,
                user_id=user_id,
                title=t_data.get("title", f"Task {t_idx + 1}"),
                description=t_data.get("description", ""),
                task_type=t_data.get("task_type", "Hands-on"),
                priority=t_data.get("priority", "medium"),
                estimated_mins=int(t_data.get("estimated_mins", 120)),
                source_page_ref=t_data.get("source_page_ref"),
                completed=False
            ))

    await db.commit()
    return await _hydrate_roadmap(new_roadmap, db)
