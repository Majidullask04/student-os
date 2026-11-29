import pytest
from httpx import AsyncClient
from uuid import uuid4
from sqlalchemy import select
from tests.conftest import make_test_jwt
from app.models.auth import Profile
from app.models.observability import AgentRun, ToolCall, StudentMemory
from app.agents.tools import TOOL_REGISTRY
from app.agents.memory import memory_manager

@pytest.mark.asyncio
async def test_all_registered_tools_are_async_and_callable():
    # Verify every tool in TOOL_REGISTRY is a coroutine function (Flaw 11)
    import inspect
    for tool_name, tool_fn in TOOL_REGISTRY.items():
        assert inspect.iscoroutinefunction(tool_fn), f"Tool {tool_name} must be an async coroutine function"

@pytest.mark.asyncio
async def test_orchestrator_chat_and_observability_logging(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="chatuser@studentos.dev", name="Chat User"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # Execute chat request
    res = await async_client.post(
        "/api/v1/agent/chat",
        json={"message": "I want to build a portfolio project with FastAPI", "mode": "project"},
        headers=headers
    )
    assert res.status_code == 200
    data = res.json()
    assert "reply" in data
    assert len(data["toolCalls"]) >= 1
    assert data["latency_ms"] >= 0

    # Verify agent_runs and tool_calls logged in database
    run_stmt = select(AgentRun).where(AgentRun.user_id == user_id)
    agent_run = (await db_session.execute(run_stmt)).scalar_one_or_none()
    assert agent_run is not None
    assert agent_run.latency_ms >= 0

    tool_stmt = select(ToolCall).where(ToolCall.run_id == agent_run.id)
    tool_calls = (await db_session.execute(tool_stmt)).scalars().all()
    assert len(tool_calls) >= 1

@pytest.mark.asyncio
async def test_structured_deduplicated_memory_upsert(db_session):
    user_id = str(uuid4())
    # Upsert insight
    await memory_manager.upsert_insight(
        user_id=user_id,
        category="weak_topics",
        key="concurrency",
        value="Struggling with event loop blocking",
        confidence=0.9
    )
    # Upsert again with updated value - should not duplicate
    await memory_manager.upsert_insight(
        user_id=user_id,
        category="weak_topics",
        key="concurrency",
        value="Improved: understanding asyncio.gather vs TaskGroup",
        confidence=0.95
    )

    insights = await memory_manager.extract_student_insights(user_id)
    assert "weak_topics" in insights
    assert len(insights["weak_topics"]) == 1
    assert "Improved" in insights["weak_topics"][0]
