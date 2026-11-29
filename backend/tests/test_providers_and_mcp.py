import pytest
from httpx import AsyncClient
from uuid import uuid4
from tests.conftest import make_test_jwt
from app.models.auth import Profile, ApiToken
from app.core.security import generate_pat

@pytest.mark.asyncio
async def test_byok_encrypted_key_lifecycle(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="byokuser@studentos.dev", name="BYOK User"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Save BYOK Groq Key
    res = await async_client.post(
        "/api/v1/providers/byok",
        json={
            "provider": "groq",
            "api_key": "gsk_test1234567890abcdef9999",
            "default_model": "llama-3.3-70b-versatile"
        },
        headers=headers
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["provider"]["key_last4"] == "9999"
    provider_id = data["provider"]["id"]

    # 2. List providers - verify plaintext key is NEVER exposed
    list_res = await async_client.get("/api/v1/providers", headers=headers)
    assert list_res.status_code == 200
    providers = list_res.json()
    assert len(providers) >= 1
    assert providers[0]["key_last4"] == "9999"
    assert "api_key" not in providers[0]
    assert "gsk_test1234567890abcdef9999" not in str(list_res.text)

    # 3. Test ping endpoint
    ping_res = await async_client.post(
        "/api/v1/providers/test",
        json={"provider": "groq", "api_key": "mock-key", "model": "llama-3.3-70b-versatile"},
        headers=headers
    )
    assert ping_res.status_code == 200

@pytest.mark.asyncio
async def test_pat_token_generation_and_revocation(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="patuser@studentos.dev", name="PAT User"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # Generate PAT
    gen_res = await async_client.post(
        "/api/v1/providers/tokens",
        json={"name": "Cursor Agent", "scopes": ["read", "write"]},
        headers=headers
    )
    assert gen_res.status_code == 200
    pat_data = gen_res.json()
    assert pat_data["success"] is True
    raw_pat = pat_data["token"]
    assert raw_pat.startswith("student_os_pat_")
    token_id = pat_data["id"]

    # List PATs
    list_res = await async_client.get("/api/v1/providers/tokens", headers=headers)
    assert list_res.status_code == 200
    assert any(t["id"] == token_id for t in list_res.json())

    # Revoke PAT
    rev_res = await async_client.delete(f"/api/v1/providers/tokens/{token_id}", headers=headers)
    assert rev_res.status_code == 200

    # Ensure revoked PAT is rejected
    mcp_call = await async_client.post(
        "/api/v1/mcp",
        json={"jsonrpc": "2.0", "method": "initialize", "id": 1},
        headers={"Authorization": f"Bearer {raw_pat}"}
    )
    assert mcp_call.status_code == 401

@pytest.mark.asyncio
async def test_mcp_server_protocol_and_tools(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="mcpclient@studentos.dev", name="MCP Client"))

    # Provision active PAT
    raw_token, prefix, token_hash = generate_pat()
    db_session.add(ApiToken(
        user_id=user_id,
        name="Laptop Agent",
        token_prefix=prefix,
        token_hash=token_hash,
        scopes=["read", "write"]
    ))
    await db_session.commit()

    mcp_headers = {"Authorization": f"Bearer {raw_token}"}

    # 1. MCP Handshake
    init_res = await async_client.post(
        "/api/v1/mcp",
        json={"jsonrpc": "2.0", "method": "initialize", "id": 1},
        headers=mcp_headers
    )
    assert init_res.status_code == 200
    assert init_res.json()["result"]["serverInfo"]["name"] == "student-os-mcp-server"

    # 2. MCP Tools List
    tools_res = await async_client.post(
        "/api/v1/mcp",
        json={"jsonrpc": "2.0", "method": "tools/list", "id": 2},
        headers=mcp_headers
    )
    assert tools_res.status_code == 200
    tool_names = [t["name"] for t in tools_res.json()["result"]["tools"]]
    assert "get_student_context" in tool_names
    assert "save_custom_roadmap" in tool_names
    assert "toggle_roadmap_task" in tool_names
    assert "create_project" in tool_names
    assert "log_attendance" in tool_names

    # 3. MCP Tool Call: save_custom_roadmap
    save_res = await async_client.post(
        "/api/v1/mcp",
        json={
            "jsonrpc": "2.0",
            "method": "tools/call",
            "params": {
                "name": "save_custom_roadmap",
                "arguments": {
                    "title": "Distributed Systems via MCP",
                    "target_role": "Backend Architect",
                    "weekly_hours": 12,
                    "modules": [
                        {
                            "title": "Raft Consensus",
                            "description": "Understanding leader election and log replication",
                            "estimated_hours": 8.0,
                            "tasks": [
                                {
                                    "title": "Implement state machine replication",
                                    "task_type": "Hands-on",
                                    "priority": "high",
                                    "estimated_mins": 180
                                }
                            ]
                        }
                    ]
                }
            },
            "id": 3
        },
        headers=mcp_headers
    )
    assert save_res.status_code == 200
    assert "Successfully created roadmap" in save_res.json()["result"]["content"][0]["text"]

@pytest.mark.asyncio
async def test_manual_json_roadmap_import(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="manualuser@studentos.dev", name="Manual User"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Test prompt extraction
    prompt_res = await async_client.post(
        "/api/v1/roadmap/extract-prompt",
        json={"title": "Computer Networks Syllabus", "raw_text": "OSI 7 Layers, TCP/IP, Socket Programming"},
        headers=headers
    )
    assert prompt_res.status_code == 200
    assert "TARGET JSON SCHEMA" in prompt_res.json()["prompt"]

    # 2. Test importing user pasted JSON
    import_res = await async_client.post(
        "/api/v1/roadmap/import-json",
        json={
            "title": "Computer Networks Manual Import",
            "target_role": "Network Engineer",
            "weekly_hours": 8,
            "modules": [
                {
                    "title": "Transport Layer Protocols",
                    "description": "TCP flow control and UDP datagrams",
                    "estimated_hours": 6.0,
                    "tasks": [
                        {
                            "title": "Build raw socket server in Python",
                            "task_type": "Hands-on",
                            "priority": "high",
                            "estimated_mins": 90,
                            "source_page_ref": "Unit 3"
                        }
                    ]
                }
            ]
        },
        headers=headers
    )
    assert import_res.status_code == 200
    data = import_res.json()
    assert data["title"] == "Computer Networks Manual Import"
    assert len(data["stages"]) == 1
    assert data["stages"][0]["tasks"][0]["source_page_ref"] == "Unit 3"
