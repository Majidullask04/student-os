from typing import Dict, Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from datetime import datetime, timezone
import uuid

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.auth import Profile, UserSkill
from app.models.roadmap import Roadmap, RoadmapModule, RoadmapTask
from app.models.project import Project, ProjectMilestone
from app.models.academic import AcademicCourse
from app.models.career import Job
from app.models.document import ResourceChunk

router = APIRouter(prefix="/mcp", tags=["mcp"])

class MCPRequest(BaseModel):
    jsonrpc: Optional[str] = "2.0"
    method: str
    params: Optional[Dict[str, Any]] = {}
    id: Optional[Any] = 1

MCP_TOOL_DEFINITIONS = [
    {
        "name": "get_student_context",
        "description": "Returns authenticated student's profile, target role, weekly hours, and skills.",
        "inputSchema": {"type": "object", "properties": {}}
    },
    {
        "name": "list_roadmaps",
        "description": "Lists all roadmaps and completion percentages for the student.",
        "inputSchema": {"type": "object", "properties": {}}
    },
    {
        "name": "save_custom_roadmap",
        "description": "Persists a newly created custom roadmap with modules and tasks directly to the Student OS database.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "target_role": {"type": "string"},
                "weekly_hours": {"type": "integer"},
                "modules": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "title": {"type": "string"},
                            "description": {"type": "string"},
                            "estimated_hours": {"type": "number"},
                            "tasks": {
                                "type": "array",
                                "items": {
                                    "type": "object",
                                    "properties": {
                                        "title": {"type": "string"},
                                        "description": {"type": "string"},
                                        "task_type": {"type": "string"},
                                        "priority": {"type": "string"},
                                        "estimated_mins": {"type": "integer"}
                                    },
                                    "required": ["title"]
                                }
                            }
                        },
                        "required": ["title", "tasks"]
                    }
                }
            },
            "required": ["title", "modules"]
        }
    },
    {
        "name": "toggle_roadmap_task",
        "description": "Marks a roadmap task completed or incomplete.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "task_id": {"type": "string"},
                "completed": {"type": "boolean"}
            },
            "required": ["task_id", "completed"]
        }
    },
    {
        "name": "search_knowledge",
        "description": "Searches student's indexed documents and notes.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "limit": {"type": "integer"}
            },
            "required": ["query"]
        }
    },
    {
        "name": "create_project",
        "description": "Creates a new student portfolio project with architecture summary and milestone checklist.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "description": {"type": "string"},
                "role": {"type": "string"},
                "technologies": {"type": "array", "items": {"type": "string"}},
                "milestones": {"type": "array", "items": {"type": "string"}}
            },
            "required": ["title", "description"]
        }
    },
    {
        "name": "log_attendance",
        "description": "Logs +1 Present or +1 Absent for an academic course.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "course_code": {"type": "string"},
                "status": {"type": "string", "enum": ["present", "absent"]}
            },
            "required": ["course_code", "status"]
        }
    },
    {
        "name": "list_jobs",
        "description": "Lists curated job postings and skill requirements matching student profile.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "limit": {"type": "integer"}
            }
        }
    }
]

@router.post("")
async def handle_mcp_call(
    req: MCPRequest,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Model Context Protocol (MCP) JSON-RPC 2.0 handler.
    Allows laptop terminal agents (OpenCode, Antigravity, Claude Code, Cursor)
    to interact directly with Student OS via PAT tokens.
    """
    user_id = user["id"]
    method = req.method
    params = req.params or {}

    # 1. MCP Protocol Handshake & Tool Discovery
    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req.id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "student-os-mcp-server", "version": "2.0.0"}
            }
        }

    elif method == "tools/list":
        return {
            "jsonrpc": "2.0",
            "id": req.id,
            "result": {"tools": MCP_TOOL_DEFINITIONS}
        }

    # 2. Tool Execution
    elif method == "tools/call":
        tool_name = params.get("name")
        args = params.get("arguments", {})

        try:
            # -------------------------------------------------------------
            # Tool: get_student_context
            # -------------------------------------------------------------
            if tool_name == "get_student_context":
                p_res = await db.execute(select(Profile).where(Profile.id == user_id))
                prof = p_res.scalar_one_or_none()
                s_res = await db.execute(select(UserSkill).where(UserSkill.user_id == user_id))
                skills = [{"name": s.name, "proficiency": s.proficiency} for s in s_res.scalars().all()]
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {
                        "content": [{
                            "type": "text",
                            "text": f"Student Profile: {prof.name if prof else 'Student'}, Role: {prof.target_role if prof else 'AI Engineer'}, Hours/Week: {prof.weekly_hours if prof else 10}, Skills: {skills}"
                        }]
                    }
                }

            # -------------------------------------------------------------
            # Tool: list_roadmaps
            # -------------------------------------------------------------
            elif tool_name == "list_roadmaps":
                r_res = await db.execute(select(Roadmap).where(Roadmap.user_id == user_id))
                roadmaps = r_res.scalars().all()
                text_out = "\n".join([f"- [{r.id}] {r.title} ({r.progress_pct}% done, active: {r.is_active})" for r in roadmaps])
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {"content": [{"type": "text", "text": text_out or "No roadmaps found."}]}
                }

            # -------------------------------------------------------------
            # Tool: save_custom_roadmap
            # -------------------------------------------------------------
            elif tool_name == "save_custom_roadmap":
                title = args.get("title", "Custom Terminal Roadmap")
                modules = args.get("modules", [])

                new_rm = Roadmap(
                    user_id=user_id,
                    title=title,
                    target_role=args.get("target_role", title),
                    source_type="mcp_agent",
                    is_active=True,
                    weekly_hours_budget=args.get("weekly_hours", 10),
                    status="in_progress",
                    progress_pct=0,
                    overall_percentage=0,
                    generated_by_agent="mcp_laptop_agent"
                )
                db.add(new_rm)
                await db.flush()

                for m_idx, m_data in enumerate(modules):
                    mod = RoadmapModule(
                        roadmap_id=new_rm.id,
                        stage_number=m_idx + 1,
                        order_index=m_idx + 1,
                        title=m_data.get("title", f"Module {m_idx + 1}"),
                        description=m_data.get("description", ""),
                        status="In Progress" if m_idx == 0 else "Upcoming",
                        estimated_hours=float(m_data.get("estimated_hours", 10.0)),
                    )
                    db.add(mod)
                    await db.flush()

                    for t_idx, t_data in enumerate(m_data.get("tasks", [])):
                        task = RoadmapTask(
                            module_id=mod.id,
                            user_id=user_id,
                            title=t_data.get("title", f"Task {t_idx + 1}"),
                            description=t_data.get("description", ""),
                            task_type=t_data.get("task_type", "Hands-on"),
                            priority=t_data.get("priority", "medium"),
                            estimated_mins=int(t_data.get("estimated_mins", 120)),
                            completed=False,
                            is_completed=False
                        )
                        db.add(task)

                await db.commit()
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {"content": [{"type": "text", "text": f"Successfully created roadmap '{title}' with ID: {new_rm.id}"}]}
                }

            # -------------------------------------------------------------
            # Tool: toggle_roadmap_task
            # -------------------------------------------------------------
            elif tool_name == "toggle_roadmap_task":
                task_id = args.get("task_id")
                completed = args.get("completed", True)
                stmt = update(RoadmapTask).where(
                    RoadmapTask.id == task_id,
                    RoadmapTask.user_id == user_id
                ).values(
                    completed=completed,
                    is_completed=completed,
                    completed_at=datetime.now(timezone.utc) if completed else None
                )
                await db.execute(stmt)
                await db.commit()
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {"content": [{"type": "text", "text": f"Task {task_id} updated to completed={completed}"}]}
                }

            # -------------------------------------------------------------
            # Tool: search_knowledge
            # -------------------------------------------------------------
            elif tool_name == "search_knowledge":
                query = args.get("query", "").lower()
                limit = args.get("limit", 5)
                stmt = select(ResourceChunk).order_by(ResourceChunk.created_at.desc()).limit(limit)
                chunks = (await db.execute(stmt)).scalars().all()
                results = [f"[Page {c.page_number}]: {c.content[:300]}..." for c in chunks if query in c.content.lower()]
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {"content": [{"type": "text", "text": "\n\n".join(results) or "No matching chunks found."}]}
                }

            # -------------------------------------------------------------
            # Tool: create_project
            # -------------------------------------------------------------
            elif tool_name == "create_project":
                title = args.get("title", "Portfolio Project")
                description = args.get("description", "")
                proj = Project(
                    user_id=user_id,
                    title=title,
                    description=description,
                    role=args.get("role", "AI Engineer"),
                    technologies=args.get("technologies", ["Python", "FastAPI"]),
                    status="in_progress"
                )
                db.add(proj)
                await db.flush()

                for m_idx, m_title in enumerate(args.get("milestones", ["Phase 1: Architecture", "Phase 2: MVP"])):
                    db.add(ProjectMilestone(
                        project_id=proj.id,
                        order_index=m_idx + 1,
                        title=m_title,
                        is_completed=False
                    ))
                await db.commit()
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {"content": [{"type": "text", "text": f"Project '{title}' saved with ID: {proj.id}"}]}
                }

            # -------------------------------------------------------------
            # Tool: log_attendance
            # -------------------------------------------------------------
            elif tool_name == "log_attendance":
                code = args.get("course_code", "").upper().strip()
                status_str = args.get("status", "present").lower()
                stmt = select(AcademicCourse).where(AcademicCourse.user_id == user_id, AcademicCourse.code == code)
                course = (await db.execute(stmt)).scalar_one_or_none()
                if not course:
                    return {
                        "jsonrpc": "2.0",
                        "id": req.id,
                        "result": {"content": [{"type": "text", "text": f"Course code '{code}' not found."}]}
                    }
                course.classes_total += 1
                if status_str == "present":
                    course.classes_attended += 1
                await db.commit()
                pct = round((course.classes_attended / course.classes_total) * 100, 1)
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {"content": [{"type": "text", "text": f"Attendance logged for {course.name} ({code}): {course.classes_attended}/{course.classes_total} ({pct}%)"}]}
                }

            # -------------------------------------------------------------
            # Tool: list_jobs
            # -------------------------------------------------------------
            elif tool_name == "list_jobs":
                limit = args.get("limit", 5)
                stmt = select(Job).limit(limit)
                jobs = (await db.execute(stmt)).scalars().all()
                out = "\n".join([f"- [{j.title} @ {j.company}] Skills: {', '.join(j.skills or [])}" for j in jobs])
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "result": {"content": [{"type": "text", "text": out or "No jobs listed."}]}
                }

            else:
                return {
                    "jsonrpc": "2.0",
                    "id": req.id,
                    "error": {"code": -32601, "message": f"Method/Tool '{tool_name}' not found."}
                }

        except Exception as e:
            return {
                "jsonrpc": "2.0",
                "id": req.id,
                "error": {"code": -32000, "message": f"Tool execution failed: {str(e)}"}
            }

    return {
        "jsonrpc": "2.0",
        "id": req.id,
        "error": {"code": -32601, "message": f"Unrecognized JSON-RPC method: {method}"}
    }
