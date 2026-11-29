import pytest
from httpx import AsyncClient
from uuid import uuid4
from tests.conftest import make_test_jwt
from app.models.auth import Profile
from app.models.resources import Creator, Resource
from app.models.career import Job

@pytest.mark.asyncio
async def test_creators_follow_toggle(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="creatoruser@studentos.dev", name="Creator Fan"))
    db_session.add(Creator(
        id="karpathy_test",
        name="Andrej Karpathy",
        handle="@karpathy",
        platform="YouTube",
        followers="1M",
        follower_count=1000000.0
    ))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Follow creator
    res = await async_client.post("/api/v1/creators/karpathy_test/follow", headers=headers)
    assert res.status_code == 200
    assert res.json()["isFollowing"] is True
    assert res.json()["followerCount"] == 1000001.0

    # 2. Verify list shows followed
    list_res = await async_client.get("/api/v1/creators", headers=headers)
    c_item = next(c for c in list_res.json() if c["id"] == "karpathy_test")
    assert c_item["isFollowing"] is True

    # 3. Unfollow creator
    unfollow_res = await async_client.post("/api/v1/creators/karpathy_test/follow", headers=headers)
    assert unfollow_res.status_code == 200
    assert unfollow_res.json()["isFollowing"] is False
    assert unfollow_res.json()["followerCount"] == 1000000.0

@pytest.mark.asyncio
async def test_academics_attendance_logging(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="studentacademic@studentos.dev", name="Academic Student"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create Course
    c_res = await async_client.post(
        "/api/v1/academics/courses",
        json={"code": "CS301", "name": "Distributed Systems", "credits": 4.0, "min_attendance_pct": 75.0},
        headers=headers
    )
    assert c_res.status_code == 200
    course_id = c_res.json()["id"]

    # 2. Log +1 Present
    p_res = await async_client.post(
        f"/api/v1/academics/courses/{course_id}/attendance",
        json={"action": "present"},
        headers=headers
    )
    assert p_res.status_code == 200
    data = p_res.json()
    assert data["classes_attended"] == 1
    assert data["classes_total"] == 1
    assert data["attendance_pct"] == 100.0

    # 3. Log +1 Absent
    a_res = await async_client.post(
        f"/api/v1/academics/courses/{course_id}/attendance",
        json={"action": "absent"},
        headers=headers
    )
    assert a_res.status_code == 200
    data = a_res.json()
    assert data["classes_attended"] == 1
    assert data["classes_total"] == 2
    assert data["attendance_pct"] == 50.0
    assert data["status"] == "danger"
    assert data["classes_needed"] >= 1

@pytest.mark.asyncio
async def test_jobs_fit_and_404_handling(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="jobseeker@studentos.dev", name="Job Seeker"))
    db_session.add(Job(
        id="job-ai-1",
        title="AI Engineer",
        company="Anthropic",
        description="Build LLM applications",
        skills=["Python", "FastAPI", "Docker", "PyTorch"]
    ))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # Analyze existing job
    res = await async_client.post("/api/v1/jobs/analyze", json={"jobId": "job-ai-1"}, headers=headers)
    assert res.status_code == 200
    assert "fitScore" in res.json()

    # Analyze missing job -> must return 404
    missing_res = await async_client.post("/api/v1/jobs/analyze", json={"jobId": "non-existent-job-xyz"}, headers=headers)
    assert missing_res.status_code == 404

    # Missing ID altogether -> 404
    empty_res = await async_client.post("/api/v1/jobs/analyze", json={}, headers=headers)
    assert empty_res.status_code == 404

@pytest.mark.asyncio
async def test_community_posts_and_idempotent_upvotes(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="commuser@studentos.dev", name="Community User"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create post
    create_res = await async_client.post(
        "/api/v1/community/posts",
        json={"title": "How to optimize RAG retrieval latency?", "content": "Using HNSW and hybrid tsvector search."},
        headers=headers
    )
    assert create_res.status_code == 200
    post_id = create_res.json()["id"]

    # 2. Add reply
    reply_res = await async_client.post(
        f"/api/v1/community/posts/{post_id}/replies",
        json={"content": "Check out pgvector cosine similarity with limit 5."},
        headers=headers
    )
    assert reply_res.status_code == 200

    # 3. Toggle vote (should toggle off since author auto-upvoted)
    vote_res = await async_client.post(f"/api/v1/community/posts/{post_id}/vote", headers=headers)
    assert vote_res.status_code == 200
    assert vote_res.json()["hasUpvoted"] is False

    # Toggle vote back on
    vote_on_res = await async_client.post(f"/api/v1/community/posts/{post_id}/vote", headers=headers)
    assert vote_on_res.status_code == 200
    assert vote_on_res.json()["hasUpvoted"] is True

@pytest.mark.asyncio
async def test_projects_crud_lifecycle(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="projuser@studentos.dev", name="Project Maker"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create project
    p_res = await async_client.post(
        "/api/v1/projects",
        json={
            "title": "Autonomous Coding Agent",
            "description": "Agent tool use harness",
            "role": "AI Systems Engineer",
            "technologies": ["Python", "AsyncIO", "FastAPI"]
        },
        headers=headers
    )
    assert p_res.status_code == 200
    proj_id = p_res.json()["id"]
    milestone_id = p_res.json()["milestones"][0]["id"]

    # 2. Toggle milestone
    m_res = await async_client.patch(
        f"/api/v1/projects/{proj_id}/milestones/{milestone_id}",
        json={"is_completed": True},
        headers=headers
    )
    assert m_res.status_code == 200
    assert m_res.json()["is_completed"] is True

    # 3. Delete project
    del_res = await async_client.delete(f"/api/v1/projects/{proj_id}", headers=headers)
    assert del_res.status_code == 200
