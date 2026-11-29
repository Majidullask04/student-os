import json
import logging
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
from sqlalchemy import select, update
from app.db.session import async_session_factory
from app.models.observability import StudentMemory
from app.services.llm_provider import llm_provider

logger = logging.getLogger(__name__)

class AgentMemoryManager:
    """
    Structured Behavioral & Episodic Memory Manager.
    Extracts high-dimensional insights (learning style, weak topics, strong topics,
    career goals, constraints) and upserts them deduplicated into student_memories.
    """

    async def save_interaction(
        self,
        user_id: str,
        role: str,
        content: str,
        metadata: Optional[Dict[str, Any]] = None
    ) -> None:
        """Stores interaction turn in database."""
        meta = metadata or {}
        category = meta.get("category", "general_turn")
        key = meta.get("key", f"turn_{int(datetime.now().timestamp())}")

        async with async_session_factory() as session:
            # Check for existing memory with same user, category, and key to prevent duplicates
            stmt = select(StudentMemory).where(
                StudentMemory.user_id == user_id,
                StudentMemory.category == category,
                StudentMemory.key == key
            )
            existing = (await session.execute(stmt)).scalar_one_or_none()
            if existing:
                existing.value = content
                existing.updated_at = datetime.now(timezone.utc)
            else:
                session.add(StudentMemory(
                    user_id=user_id,
                    category=category,
                    key=key,
                    value=content,
                    confidence=float(meta.get("confidence", 1.0))
                ))
            await session.commit()

    async def get_recent_history(self, user_id: str, limit: int = 10) -> List[Dict[str, Any]]:
        """Retrieves recent student memory entries."""
        async with async_session_factory() as session:
            stmt = select(StudentMemory).where(
                StudentMemory.user_id == user_id
            ).order_by(StudentMemory.created_at.desc()).limit(limit)
            records = (await session.execute(stmt)).scalars().all()
            return [
                {
                    "category": r.category,
                    "key": r.key,
                    "value": r.value,
                    "confidence": r.confidence,
                    "created_at": r.created_at.isoformat()
                }
                for r in records
            ]

    async def upsert_insight(
        self,
        user_id: str,
        category: str,
        key: str,
        value: str,
        confidence: float = 1.0
    ) -> None:
        """Upserts a deduplicated student insight on (user_id, category, key)."""
        async with async_session_factory() as session:
            stmt = select(StudentMemory).where(
                StudentMemory.user_id == user_id,
                StudentMemory.category == category,
                StudentMemory.key == key
            )
            existing = (await session.execute(stmt)).scalar_one_or_none()
            if existing:
                existing.value = value
                existing.confidence = confidence
                existing.updated_at = datetime.now(timezone.utc)
            else:
                session.add(StudentMemory(
                    user_id=user_id,
                    category=category,
                    key=key,
                    value=value,
                    confidence=confidence
                ))
            await session.commit()

    async def extract_student_insights(self, user_id: str) -> Dict[str, Any]:
        """
        Extracts structured student insights (learning_style, weak_topics,
        strong_topics, career_goals, constraints) with deduplication.
        """
        async with async_session_factory() as session:
            stmt = select(StudentMemory).where(StudentMemory.user_id == user_id)
            records = (await session.execute(stmt)).scalars().all()

            learning_style = "Practical / Project-based"
            weak_topics = set()
            strong_topics = set()
            career_goals = set()
            constraints = set()

            for r in records:
                cat = r.category.lower()
                val = r.value.strip()
                if not val:
                    continue
                if cat == "learning_style":
                    learning_style = val
                elif cat in ("weak_topics", "struggles", "gap"):
                    weak_topics.add(val)
                elif cat in ("strong_topics", "strengths"):
                    strong_topics.add(val)
                elif cat in ("career_goals", "target_role"):
                    career_goals.add(val)
                elif cat in ("constraints", "time_budget"):
                    constraints.add(val)

            return {
                "learning_style": learning_style,
                "weak_topics": list(weak_topics),
                "strong_topics": list(strong_topics),
                "career_goals": list(career_goals),
                "constraints": list(constraints),
                "total_memories": len(records)
            }

memory_manager = AgentMemoryManager()
