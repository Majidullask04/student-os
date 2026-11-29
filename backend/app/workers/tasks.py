import asyncio
import os
import json
import logging
from typing import Optional, Dict, Any
from datetime import datetime, timezone
from sqlalchemy import select
from app.core.config import settings
from app.db.session import async_session_factory
from app.models.roadmap import RoadmapGenerationJob, Roadmap, RoadmapModule, RoadmapTask
from app.models.document import Document, ResourceChunk
from app.models.observability import Notification
from app.services.document_extractor import document_extractor
from app.services.llm_provider import llm_provider

logger = logging.getLogger(__name__)

async def process_roadmap_generation_job(job_id: str):
    """
    Asynchronous 4-stage document-to-custom-roadmap pipeline:
    Stage 1: Extracting text & outline
    Stage 2: Indexing RAG chunks (pgvector / tsvector)
    Stage 3: Generating custom roadmap via learning_agent
    Stage 4: Persisting roadmap and notifying user
    """
    logger.info(f"[Worker] Starting roadmap generation job: {job_id}")

    async with async_session_factory() as session:
        # Load job
        res = await session.execute(select(RoadmapGenerationJob).where(RoadmapGenerationJob.id == job_id))
        job = res.scalar_one_or_none()
        if not job:
            logger.error(f"[Worker] Job {job_id} not found.")
            return

        user_id = job.user_id
        document_id = job.document_id

        try:
            # -----------------------------------------------------------------
            # Stage 1: Extracting
            # -----------------------------------------------------------------
            job.status = "extracting"
            job.progress_pct = 25
            job.stage_message = "Extracting curriculum, weekly units, and text outlines..."
            await session.commit()

            doc_text = ""
            doc_pages = []
            doc_title = "Custom Roadmap"

            if document_id:
                doc_res = await session.execute(select(Document).where(Document.id == document_id))
                doc = doc_res.scalar_one_or_none()
                if doc:
                    doc_title = doc.title
                    # If already extracted
                    if doc.extracted_text:
                        doc_text = doc.extracted_text
                    elif doc.source_url:
                        extracted = await document_extractor.extract_from_url(doc.source_url)
                        doc_text = extracted["text"]
                        doc_pages = extracted["pages"]
                        doc.extracted_text = doc_text
                        doc.extracted_outline = extracted["outline"]
                        doc.status = "ready"
                    await session.commit()

            if not doc_text:
                doc_text = f"Curriculum outline for {doc_title}. Core modules, practical tasks, and assessment benchmarks."

            # -----------------------------------------------------------------
            # Stage 2: Indexing RAG
            # -----------------------------------------------------------------
            job.status = "indexing_rag"
            job.progress_pct = 50
            job.stage_message = "Chunking curriculum into knowledge index for conversational assistant..."
            await session.commit()

            # Create chunks (approx 600 words per chunk)
            words = doc_text.split()
            chunk_size = 350
            overlap = 50
            chunks = []
            for i in range(0, len(words), chunk_size - overlap):
                chunk_words = words[i:i + chunk_size]
                chunk_content = " ".join(chunk_words)
                if chunk_content.strip():
                    chunks.append(chunk_content)

            if not chunks:
                chunks = [doc_text]

            for idx, c_text in enumerate(chunks[:20]): # Index first 20 chunks
                # Check if embedding can be generated
                emb = await llm_provider.generate_embedding(c_text, user_id=user_id)
                rc = ResourceChunk(
                    document_id=document_id,
                    content=c_text,
                    page_number=min(idx + 1, len(doc_pages) if doc_pages else 1),
                    chunk_index=idx,
                    metadata_={"has_vector": emb is not None}
                )
                session.add(rc)
            await session.commit()

            # -----------------------------------------------------------------
            # Stage 3: Generating Custom Roadmap via Learning Agent
            # -----------------------------------------------------------------
            job.status = "generating_roadmap"
            job.progress_pct = 75
            job.stage_message = "Synthesizing personalized study blueprint, hours, and task milestones..."
            await session.commit()

            from app.agents.learning_agent import learning_agent
            from app.models.auth import UserSkill

            skills_res = await session.execute(select(UserSkill).where(UserSkill.user_id == user_id))
            user_skills = [s.name for s in skills_res.scalars().all()]

            roadmap_blueprint = await learning_agent.generate_roadmap_from_document(
                document_text=doc_text[:8000],
                user_skills=user_skills,
                target_role=doc_title,
                user_id=user_id
            )

            # -----------------------------------------------------------------
            # Stage 4: Persist Roadmap atomically & Notify
            # -----------------------------------------------------------------
            new_roadmap = Roadmap(
                user_id=user_id,
                title=roadmap_blueprint.get("title") or doc_title,
                target_role=roadmap_blueprint.get("target_role") or doc_title,
                source_type="uploaded_document" if document_id else "ai_role",
                source_document_id=document_id,
                is_active=True,
                weekly_hours_budget=roadmap_blueprint.get("weekly_hours") or 10,
                status="in_progress",
                progress_pct=0,
                overall_percentage=0,
                generated_by_agent="learning_agent"
            )
            session.add(new_roadmap)
            await session.flush()

            modules_data = roadmap_blueprint.get("modules", [])
            for m_idx, m_data in enumerate(modules_data):
                module = RoadmapModule(
                    roadmap_id=new_roadmap.id,
                    stage_number=m_idx + 1,
                    order_index=m_idx + 1,
                    title=m_data.get("title", f"Module {m_idx + 1}"),
                    description=m_data.get("description", ""),
                    status="In Progress" if m_idx == 0 else "Upcoming",
                    estimated_hours=float(m_data.get("estimated_hours", 10.0)),
                    why_this_step=m_data.get("why_this_step", ""),
                    source_section=m_data.get("source_section", "")
                )
                session.add(module)
                await session.flush()

                tasks_data = m_data.get("tasks", [])
                module.total_tasks = len(tasks_data)
                for t_idx, t_data in enumerate(tasks_data):
                    task = RoadmapTask(
                        module_id=module.id,
                        user_id=user_id,
                        title=t_data.get("title", f"Task {t_idx + 1}"),
                        description=t_data.get("description", ""),
                        task_type=t_data.get("task_type", "Hands-on"),
                        priority=t_data.get("priority", "medium"),
                        estimated_hours=float(t_data.get("estimated_hours", 2.0)),
                        estimated_mins=int(t_data.get("estimated_mins", 120)),
                        resource_url=t_data.get("resource_url"),
                        source_page_ref=t_data.get("source_page_ref") or f"Page {m_idx + 1}",
                        completed=False,
                        is_completed=False,
                        in_progress=False
                    )
                    session.add(task)

            # Mark job ready
            job.status = "ready"
            job.progress_pct = 100
            job.roadmap_id = new_roadmap.id
            job.stage_message = "Your personalized roadmap is ready!"
            job.completed_at = datetime.now(timezone.utc)

            # Notification
            session.add(Notification(
                user_id=user_id,
                type="roadmap_change",
                title="Roadmap Generated",
                body=f"Your custom roadmap '{new_roadmap.title}' has been successfully built and indexed.",
                action_url=f"/roadmap?id={new_roadmap.id}"
            ))

            await session.commit()
            logger.info(f"[Worker] Job {job_id} successfully completed. Roadmap ID: {new_roadmap.id}")

        except Exception as e:
            logger.exception(f"[Worker] Job {job_id} failed: {e}")
            job.status = "failed"
            job.error_message = str(e)
            job.stage_message = f"Failed: {str(e)}"
            job.completed_at = datetime.now(timezone.utc)
            await session.commit()


def dispatch_roadmap_job(job_id: str):
    """
    Dispatches roadmap generation. Uses ARQ with Redis when REDIS_URL is configured,
    and falls back to non-blocking asyncio.create_task for zero-cost single-container deploys.
    """
    if settings.REDIS_URL:
        try:
            from arq import create_pool
            from arq.connections import RedisSettings

            async def _enqueue():
                redis = await create_pool(RedisSettings.from_dsn(settings.REDIS_URL))
                await redis.enqueue_job("process_roadmap_generation_job", job_id)
                await redis.close()

            asyncio.create_task(_enqueue())
            return
        except Exception as e:
            logger.warning(f"[Worker] Could not queue to ARQ: {e}. Falling back to asyncio task.")

    # In-process asynchronous task fallback
    asyncio.create_task(process_roadmap_generation_job(job_id))


# ARQ Worker Settings
class WorkerSettings:
    functions = [process_roadmap_generation_job]
    redis_settings = None
    if settings.REDIS_URL:
        try:
            from arq.connections import RedisSettings
            redis_settings = RedisSettings.from_dsn(settings.REDIS_URL)
        except Exception:
            pass
