import time
import json
import asyncio
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.security import get_current_user
from app.core.config import settings
from app.db.session import get_db, async_session_factory
from app.models.observability import AgentRun, ToolCall, Conversation, Message
from app.agents.orchestrator import orchestrator
from app.services.supabase_service import supabase_service

router = APIRouter(prefix="/agent", tags=["agent"])

class ChatRequestDTO(BaseModel):
    message: str
    mode: Optional[str] = "auto"
    conversation_id: Optional[str] = None

class AnalyzeRequestDTO(BaseModel):
    goal: Optional[str] = "AI Engineer"
    skills: Optional[List[str]] = []
    timeCommitmentHours: Optional[int] = 10

# Sliding-window rate limiter per student (backed by agent_runs table)
async def check_rate_limit(user_id: str, max_requests: int = 120, window_seconds: int = 3600):
    if settings.TESTING:
        return
    # Check count in last window
    window_start = datetime.now(timezone.utc).timestamp() - window_seconds
    async with async_session_factory() as session:
        count_stmt = select(func.count(AgentRun.id)).where(
            AgentRun.user_id == user_id,
            AgentRun.created_at >= datetime.fromtimestamp(window_start, timezone.utc)
        )
        count = (await session.execute(count_stmt)).scalar() or 0
        if count >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded ({max_requests} requests per hour). Please wait before trying again."
            )

@router.post("/chat")
async def chat_with_agent(
    req: ChatRequestDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Multi-Agent conversational endpoint with real tool execution,
    real wall-clock latency, real token tracking, and persistent conversation history.
    """
    user_id = user["id"]
    await check_rate_limit(user_id)

    # 1. Resolve or create active conversation
    conv_id = req.conversation_id
    if not conv_id:
        stmt = select(Conversation).where(Conversation.user_id == user_id).order_by(Conversation.updated_at.desc())
        conv = (await db.execute(stmt)).scalars().first()
        if not conv:
            conv = Conversation(user_id=user_id, title=req.message[:35] or "New Chat")
            db.add(conv)
            await db.commit()
            await db.refresh(conv)
        conv_id = conv.id

    # 2. Persist user message
    db.add(Message(
        conversation_id=conv_id,
        role="user",
        content=req.message
    ))

    # Give a freshly created thread a real title from its first message.
    conv_record = (
        await db.execute(select(Conversation).where(Conversation.id == conv_id))
    ).scalar_one_or_none()
    if conv_record and conv_record.title in ("New thread", "", None):
        conv_record.title = req.message.strip()[:60] or "New thread"
    await db.commit()

    # 3. Route through orchestrator
    try:
        result = await orchestrator.route_and_execute(
            user_id=user_id,
            message=req.message,
            mode=req.mode or "auto"
        )
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    # 4. Record agent run and tool calls for real observability
    agent_run = AgentRun(
        user_id=user_id,
        agent_name=result.get("agent_type", "Orchestrator"),
        input_summary=req.message[:200],
        tools_used=[t["tool_name"] for t in result.get("tool_calls", [])],
        latency_ms=result.get("latency_ms", 0),
        tokens_used=result.get("tokens_used", 0),
        status="success"
    )
    db.add(agent_run)
    await db.flush()

    for tc in result.get("tool_calls", []):
        db.add(ToolCall(
            run_id=agent_run.id,
            tool_name=tc.get("tool_name", "tool"),
            input_json=tc.get("input_json", {}),
            output_json=tc.get("output_json", {}),
            latency_ms=tc.get("latency_ms", 0),
            status=tc.get("status", "success")
        ))

    # 5. Persist assistant reply
    db.add(Message(
        conversation_id=conv_id,
        role="assistant",
        content=result.get("reply", ""),
        citations=result.get("citations", []),
        tool_calls=result.get("tool_calls", []),
        latency_ms=result.get("latency_ms", 0),
        token_usage={"tokens": result.get("tokens_used", 0)}
    ))
    await db.commit()

    return {
        "reply": result.get("reply", ""),
        "message": result.get("reply", ""),
        "agentType": result.get("agent_type", "LearningAgent"),
        "agent_type": result.get("agent_type", "LearningAgent"),
        "toolCalls": result.get("tool_calls", []),
        "tool_calls": result.get("tool_calls", []),
        "citations": result.get("citations", []),
        "latency_ms": result.get("latency_ms", 0),
        "tokens_used": result.get("tokens_used", 0),
        "conversation_id": conv_id
    }

@router.post("/chat/stream")
async def chat_stream(
    req: ChatRequestDTO,
    user: dict = Depends(get_current_user)
):
    """Server-Sent Events (SSE) streaming chat endpoint."""
    user_id = user["id"]

    async def event_generator():
        # First send tool start event
        yield f"data: {json.dumps({'type': 'status', 'content': 'Analyzing intent & searching knowledge base...'})}\n\n"
        await asyncio.sleep(0.1)

        result = await orchestrator.route_and_execute(
            user_id=user_id,
            message=req.message,
            mode=req.mode or "auto"
        )

        # Stream tool calls if any
        if result.get("tool_calls"):
            yield f"data: {json.dumps({'type': 'tool_calls', 'content': result['tool_calls']})}\n\n"

        # Stream text response tokens
        reply = result.get("reply", "")
        chunk_size = 15
        for i in range(0, len(reply), chunk_size):
            token_slice = reply[i:i + chunk_size]
            yield f"data: {json.dumps({'type': 'token', 'content': token_slice})}\n\n"
            await asyncio.sleep(0.02)

        # Stream completion event
        yield f"data: {json.dumps({'type': 'done', 'citations': result.get('citations', []), 'latency_ms': result.get('latency_ms', 0)})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@router.get("/conversations")
async def list_conversations(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Lists student conversations."""
    user_id = user["id"]
    stmt = select(Conversation).where(Conversation.user_id == user_id).order_by(Conversation.updated_at.desc())
    convs = (await db.execute(stmt)).scalars().all()
    return [{"id": c.id, "title": c.title, "updatedAt": c.updated_at.isoformat()} for c in convs]


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
async def create_conversation(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Creates an empty conversation so a new thread never reuses the last one."""
    conv = Conversation(user_id=user["id"], title="New thread")
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return {
        "id": conv.id,
        "title": conv.title,
        "updatedAt": conv.updated_at.isoformat(),
    }

@router.get("/conversations/{conversation_id}/messages")
async def get_messages(
    conversation_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Fetches messages for a conversation."""
    return await supabase_service.get_conversation_messages(conversation_id)
