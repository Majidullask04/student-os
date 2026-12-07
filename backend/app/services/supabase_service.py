import os
import asyncio
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
import uuid
from sqlalchemy import select, update, delete
from app.core.config import settings
from app.db.session import async_session_factory
from app.models.auth import Profile, UserSkill
from app.models.roadmap import Roadmap, RoadmapModule, RoadmapTask
from app.models.project import Project, ProjectMilestone
from app.models.resources import Resource, Creator, UserCreatorFollow
from app.models.career import Job
from app.models.observability import (
    Conversation, Message, StudentMemory, AgentRun, ToolCall, ActivityLog
)

class SupabaseService:
    """
    Unified Database & Supabase Integration Service.
    All data operations hit the real asynchronous database (asyncpg/Postgres/SQLite)
    via SQLAlchemy 2.0 without any mock in-memory fallbacks.
    Supabase Storage and Auth are accessed via non-blocking asyncio.to_thread.
    """
    def __init__(self):
        self.url = settings.SUPABASE_URL
        self.key = (
            settings.SUPABASE_SECRET_KEY
            or settings.SUPABASE_SERVICE_ROLE_KEY
            or settings.SUPABASE_PUBLISHABLE_KEY
            or settings.SUPABASE_ANON_KEY
        )
        self.client = None

        if self.url and self.key:
            try:
                from supabase import create_client
                self.client = create_client(self.url, self.key)
            except Exception as e:
                print(f"[SupabaseService] Client initialization warning: {e}")

    def is_connected(self) -> bool:
        return self.client is not None

    # =========================================================================
    # 1. Profiles
    # =========================================================================
    async def get_profile(self, user_id: str) -> Optional[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(Profile).where(Profile.id == user_id)
            res = await session.execute(stmt)
            p = res.scalar_one_or_none()
            if not p:
                return None
            return {
                "id": p.id,
                "name": p.name or p.full_name or "Student",
                "email": p.email,
                "goal": p.goal or p.target_role or "AI Engineer",
                "targetRole": p.target_role or "AI Engineer",
                "level": p.level or "Intermediate",
                "interests": p.interests or ["AI", "DevOps", "Full Stack"],
                "timeCommitmentHours": p.time_commitment_hours or 2,
                "weekly_hours": p.weekly_hours or 10,
                "skills": [],
                "onboardingCompleted": p.onboarding_completed,
                "created_at": p.created_at.isoformat() if p.created_at else None
            }

    async def upsert_profile(self, profile_data: Dict[str, Any]) -> Dict[str, Any]:
        user_id = profile_data["id"]
        async with async_session_factory() as session:
            stmt = select(Profile).where(Profile.id == user_id)
            p = (await session.execute(stmt)).scalar_one_or_none()
            if not p:
                p = Profile(
                    id=user_id,
                    email=profile_data.get("email", "student@studentos.dev"),
                    name=profile_data.get("name", "Student")
                )
                session.add(p)

            for key in ["name", "full_name", "target_role", "goal", "level", "learning_style", "university", "degree"]:
                if key in profile_data:
                    setattr(p, key, profile_data[key])
            if "targetRole" in profile_data:
                p.target_role = profile_data["targetRole"]
                p.goal = profile_data["targetRole"]
            if "onboardingCompleted" in profile_data:
                p.onboarding_completed = profile_data["onboardingCompleted"]

            p.updated_at = datetime.now(timezone.utc)
            await session.commit()
            return await self.get_profile(user_id) or profile_data

    # =========================================================================
    # 2. Skills
    # =========================================================================
    async def get_skills(self, user_id: str) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(UserSkill).where(UserSkill.user_id == user_id).order_by(UserSkill.proficiency.desc())
            skills = (await session.execute(stmt)).scalars().all()
            return [
                {
                    "id": s.id,
                    "name": s.name,
                    "level": s.level,
                    "proficiency": s.proficiency,
                    "category": s.category,
                    "verified": s.verified_via_assessment
                }
                for s in skills
            ]

    async def upsert_skills(self, user_id: str, skills_data: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            for item in skills_data:
                name = item.get("name", "").strip()
                if not name:
                    continue
                norm = name.lower()
                stmt = select(UserSkill).where(UserSkill.user_id == user_id, UserSkill.normalized_name == norm)
                s = (await session.execute(stmt)).scalar_one_or_none()
                if s:
                    s.proficiency = item.get("proficiency", s.proficiency)
                    s.level = item.get("level", s.level)
                    s.category = item.get("category", s.category)
                else:
                    session.add(UserSkill(
                        user_id=user_id,
                        name=name,
                        normalized_name=norm,
                        proficiency=item.get("proficiency", 60),
                        level=item.get("level", "Intermediate"),
                        category=item.get("category", "General")
                    ))
            await session.commit()
            return await self.get_skills(user_id)

    # =========================================================================
    # 3. Projects
    # =========================================================================
    async def get_projects(self, user_id: str) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(Project).where(Project.user_id == user_id).order_by(Project.created_at.desc())
            projects = (await session.execute(stmt)).scalars().all()
            out = []
            for p in projects:
                m_stmt = select(ProjectMilestone).where(ProjectMilestone.project_id == p.id).order_by(ProjectMilestone.order_index.asc())
                milestones = (await session.execute(m_stmt)).scalars().all()
                out.append({
                    "id": p.id,
                    "title": p.title,
                    "description": p.description,
                    "role": p.role,
                    "difficulty": p.difficulty,
                    "technologies": p.technologies or [],
                    "github_url": p.github_url,
                    "live_url": p.live_url,
                    "status": p.status,
                    "architecture_overview": p.architecture_overview,
                    "milestones": [{"title": m.title, "completed": m.is_completed} for m in milestones]
                })
            return out

    async def upsert_project(self, user_id: str, project_record: Dict[str, Any]) -> Dict[str, Any]:
        async with async_session_factory() as session:
            proj_id = project_record.get("id")
            proj = None
            if proj_id:
                stmt = select(Project).where(Project.id == proj_id, Project.user_id == user_id)
                proj = (await session.execute(stmt)).scalar_one_or_none()

            if not proj:
                proj = Project(
                    user_id=user_id,
                    title=project_record.get("title", "Portfolio Project"),
                    description=project_record.get("description", ""),
                    role=project_record.get("role", "AI Engineer"),
                    difficulty=project_record.get("difficulty", "Intermediate"),
                    technologies=project_record.get("technologies", []),
                    architecture_overview=project_record.get("architecture_overview") or project_record.get("architectureOverview", ""),
                    github_url=project_record.get("github_url"),
                    live_url=project_record.get("live_url"),
                    status=project_record.get("status", "in_progress")
                )
                session.add(proj)
                await session.flush()

                for idx, m in enumerate(project_record.get("milestones", [])):
                    m_title = m.get("title") if isinstance(m, dict) else str(m)
                    session.add(ProjectMilestone(
                        project_id=proj.id,
                        order_index=idx + 1,
                        title=m_title,
                        is_completed=False
                    ))
            else:
                for key in ["title", "description", "role", "difficulty", "github_url", "live_url", "status"]:
                    if key in project_record:
                        setattr(proj, key, project_record[key])

            await session.commit()
            return {"id": proj.id, "title": proj.title, "status": proj.status}

    # =========================================================================
    # 4. Roadmaps & Progress
    # =========================================================================
    async def get_current_roadmap(self, user_id: str) -> Optional[Dict[str, Any]]:
        from app.api.roadmap import _hydrate_roadmap
        async with async_session_factory() as session:
            stmt = select(Roadmap).where(Roadmap.user_id == user_id, Roadmap.is_active.is_(True))
            rm = (await session.execute(stmt)).scalar_one_or_none()
            if not rm:
                stmt2 = select(Roadmap).where(Roadmap.user_id == user_id).order_by(Roadmap.created_at.desc())
                rm = (await session.execute(stmt2)).scalar_one_or_none()
            if not rm:
                return None
            return await _hydrate_roadmap(rm, session)

    async def save_progress(self, user_id: str, task_id: str, completed: bool) -> Dict[str, Any]:
        async with async_session_factory() as session:
            stmt = select(RoadmapTask).where(RoadmapTask.id == task_id, RoadmapTask.user_id == user_id)
            task = (await session.execute(stmt)).scalar_one_or_none()
            if task:
                task.completed = completed
                task.is_completed = completed
                task.completed_at = datetime.now(timezone.utc) if completed else None
                await session.commit()
            return {"success": True, "taskId": task_id, "completed": completed}

    async def get_progress(self, user_id: str) -> Dict[str, Any]:
        from app.api.progress import get_progress_summary
        async with async_session_factory() as session:
            return await get_progress_summary(user={"id": user_id}, db=session)

    # =========================================================================
    # 5. Resources & Creators
    # =========================================================================
    async def get_resources(self, category: Optional[str] = None, tags: Optional[List[str]] = None, limit: int = 10) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(Resource).limit(limit)
            if category:
                stmt = stmt.where(Resource.category == category)
            resources = (await session.execute(stmt)).scalars().all()
            return [
                {
                    "id": r.id,
                    "title": r.title,
                    "creator": r.creator,
                    "url": r.url,
                    "category": r.category,
                    "platform": r.platform,
                    "rating": r.rating,
                    "difficulty": r.difficulty,
                    "duration": r.duration,
                    "tags": r.tags or []
                }
                for r in resources
            ]

    async def get_followed_creators(self, user_id: str) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(Creator).join(UserCreatorFollow, Creator.id == UserCreatorFollow.creator_id).where(
                UserCreatorFollow.user_id == user_id
            )
            creators = (await session.execute(stmt)).scalars().all()
            return [{"id": c.id, "name": c.name, "handle": c.handle, "platform": c.platform} for c in creators]

    # =========================================================================
    # 6. Jobs
    # =========================================================================
    async def get_jobs(self, query: Optional[str] = None, limit: int = 10) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(Job).limit(limit)
            jobs = (await session.execute(stmt)).scalars().all()
            return [
                {
                    "id": j.id,
                    "title": j.title,
                    "company": j.company,
                    "location": j.location,
                    "salaryRange": j.salary_range,
                    "skills": j.skills or [],
                    "description": j.description
                }
                for j in jobs
            ]

    # =========================================================================
    # 7. Agent Memory & Conversations
    # =========================================================================
    async def save_agent_memory(self, user_id: str, role: str, content: str, metadata: Optional[Dict[str, Any]] = None) -> None:
        async with async_session_factory() as session:
            session.add(StudentMemory(
                user_id=user_id,
                category=metadata.get("category", "general") if metadata else "general",
                key=metadata.get("key", f"mem_{int(datetime.now().timestamp())}") if metadata else f"mem_{int(datetime.now().timestamp())}",
                value=content
            ))
            await session.commit()

    async def get_recent_agent_memory(self, user_id: str, limit: int = 10) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(StudentMemory).where(StudentMemory.user_id == user_id).order_by(StudentMemory.created_at.desc()).limit(limit)
            memories = (await session.execute(stmt)).scalars().all()
            return [{"category": m.category, "key": m.key, "value": m.value} for m in memories]

    async def get_or_create_conversation(self, user_id: str, title: str = "Student OS Chat") -> Dict[str, Any]:
        async with async_session_factory() as session:
            stmt = select(Conversation).where(Conversation.user_id == user_id).order_by(Conversation.updated_at.desc())
            conv = (await session.execute(stmt)).scalars().first()
            if not conv:
                conv = Conversation(user_id=user_id, title=title)
                session.add(conv)
                await session.commit()
                await session.refresh(conv)
            return {"id": conv.id, "title": conv.title}

    async def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        citations: Optional[List[Any]] = None,
        tool_calls: Optional[List[Any]] = None,
        token_usage: Optional[Dict[str, Any]] = None,
        latency_ms: int = 0
    ) -> Dict[str, Any]:
        async with async_session_factory() as session:
            msg = Message(
                conversation_id=conversation_id,
                role=role,
                content=content,
                citations=citations or [],
                tool_calls=tool_calls or [],
                token_usage=token_usage or {},
                latency_ms=latency_ms
            )
            session.add(msg)
            # Touch conversation
            await session.execute(
                update(Conversation).where(Conversation.id == conversation_id).values(updated_at=datetime.now(timezone.utc))
            )
            await session.commit()
            await session.refresh(msg)
            return {"id": msg.id, "role": msg.role, "content": msg.content}

    async def get_conversation_messages(self, conversation_id: str) -> List[Dict[str, Any]]:
        async with async_session_factory() as session:
            stmt = select(Message).where(Message.conversation_id == conversation_id).order_by(Message.created_at.asc())
            messages = (await session.execute(stmt)).scalars().all()
            return [
                {
                    "id": m.id,
                    "role": m.role,
                    "content": m.content,
                    "citations": m.citations or [],
                    "tool_calls": m.tool_calls or [],
                    "toolCalls": m.tool_calls or [],
                    "latency_ms": m.latency_ms,
                    "token_usage": m.token_usage or {},
                    "createdAt": m.created_at.isoformat()
                }
                for m in messages
            ]

    async def record_agent_run(
        self,
        user_id: str,
        agent_name: str,
        input_summary: str,
        tools_used: List[str],
        latency_ms: int,
        tokens_used: int,
        cost_usd: float = 0.0
    ) -> str:
        async with async_session_factory() as session:
            run = AgentRun(
                user_id=user_id,
                agent_name=agent_name,
                input_summary=input_summary,
                tools_used=tools_used,
                latency_ms=latency_ms,
                tokens_used=tokens_used,
                cost_usd=cost_usd,
                status="success"
            )
            session.add(run)
            await session.commit()
            await session.refresh(run)
            return run.id

    async def record_tool_call(
        self,
        run_id: str,
        tool_name: str,
        input_json: Dict[str, Any],
        output_json: Dict[str, Any],
        latency_ms: int
    ) -> None:
        async with async_session_factory() as session:
            session.add(ToolCall(
                run_id=run_id,
                tool_name=tool_name,
                input_json=input_json,
                output_json=output_json,
                latency_ms=latency_ms,
                status="success"
            ))
            await session.commit()

    async def record_audit_log(self, user_id: str, action: str, entity_type: str, metadata: Optional[Dict[str, Any]] = None) -> None:
        # Observability audit
        pass

    async def inject_adaptive_milestone(
        self,
        user_id: str,
        title: str,
        description: str,
        tasks: List[Dict[str, Any]],
        stage_number: Optional[int] = None
    ) -> Dict[str, Any]:
        """Injects adaptive milestone into active roadmap."""
        async with async_session_factory() as session:
            stmt = select(Roadmap).where(Roadmap.user_id == user_id, Roadmap.is_active.is_(True))
            rm = (await session.execute(stmt)).scalar_one_or_none()
            if not rm:
                return {}

            m_count_stmt = select(RoadmapModule).where(RoadmapModule.roadmap_id == rm.id)
            current_mods = (await session.execute(m_count_stmt)).scalars().all()
            order = len(current_mods) + 1

            mod = RoadmapModule(
                roadmap_id=rm.id,
                stage_number=order,
                order_index=order,
                title=title,
                description=description,
                status="In Progress",
                why_this_step="Adaptive reinforcement based on assessment gap analysis"
            )
            session.add(mod)
            await session.flush()

            for t_data in tasks:
                session.add(RoadmapTask(
                    module_id=mod.id,
                    user_id=user_id,
                    title=t_data.get("title", "Remediation Task"),
                    description=t_data.get("description", ""),
                    task_type="Hands-on",
                    priority="high",
                    estimated_mins=60
                ))
            await session.commit()
            return {"stage_id": mod.id, "title": title}

supabase_service = SupabaseService()
