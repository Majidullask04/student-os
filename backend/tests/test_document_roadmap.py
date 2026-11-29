import pytest
from httpx import AsyncClient
from uuid import uuid4
from sqlalchemy import select
from tests.conftest import make_test_jwt
from app.models.auth import Profile
from app.models.roadmap import Roadmap, RoadmapGenerationJob, RoadmapTask
from app.models.document import Document, ResourceChunk
from app.workers.tasks import process_roadmap_generation_job

@pytest.mark.asyncio
async def test_document_to_roadmap_pipeline_execution(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="pipelineuser@studentos.dev", name="Pipeline User"))
    await db_session.commit()

    token = make_test_jwt(user_id)
    headers = {"Authorization": f"Bearer {token}"}

    sample_syllabus = b"""# Course: Cloud Native Distributed Systems
Unit 1: Containers and Docker Fundamentals
- Container isolation, cgroups, and namespaces.
- Writing production multi-stage Dockerfiles.

Unit 2: Kubernetes Orchestration & Service Mesh
- Pods, Deployments, and StatefulSets.
- Ingress controllers and mutual TLS.

Unit 3: Distributed Consensus & Fault Tolerance
- Raft consensus state machine replication.
- Handling network partitions and split brain.
"""

    # 1. Trigger /roadmap/from-document
    upload_res = await async_client.post(
        "/api/v1/roadmap/from-document",
        files={"file": ("cloud_native_syllabus.md", sample_syllabus, "text/markdown")},
        data={"title": "Cloud Native Architecture", "weekly_hours": "10"},
        headers=headers
    )
    assert upload_res.status_code == 202
    data = upload_res.json()
    job_id = data["job_id"]
    doc_id = data["document_id"]
    assert job_id is not None

    # 2. Execute background worker pipeline synchronously for verification
    await process_roadmap_generation_job(job_id)

    # 3. Check job status via API
    status_res = await async_client.get(f"/api/v1/roadmap/jobs/{job_id}", headers=headers)
    assert status_res.status_code == 200
    job_status = status_res.json()
    assert job_status["status"] == "ready"
    assert job_status["progress_pct"] == 100
    roadmap_id = job_status["roadmap_id"]
    assert roadmap_id is not None

    # 4. Verify indexed resource chunks exist with page numbers
    chunks_stmt = select(ResourceChunk).where(ResourceChunk.document_id == doc_id)
    chunks = (await db_session.execute(chunks_stmt)).scalars().all()
    assert len(chunks) >= 1
    assert any(c.page_number is not None for c in chunks)

    # 5. Verify persisted roadmap with source_page_ref
    rm_stmt = select(Roadmap).where(Roadmap.id == roadmap_id)
    roadmap = (await db_session.execute(rm_stmt)).scalar_one_or_none()
    assert roadmap is not None
    assert "Cloud Native" in roadmap.title

    tasks_stmt = select(RoadmapTask).where(RoadmapTask.user_id == user_id)
    tasks = (await db_session.execute(tasks_stmt)).scalars().all()
    assert len(tasks) >= 2
    assert any(t.source_page_ref is not None for t in tasks)
