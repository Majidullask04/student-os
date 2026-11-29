import math
import re
from typing import Dict, Any, List, Optional
from sqlalchemy import select
from app.db.session import async_session_factory
from app.models.document import ResourceChunk, Document
from app.services.llm_provider import llm_provider

def cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    """Computes cosine similarity between two numeric vectors."""
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot_product = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot_product / (norm_a * norm_b)

class RAGService:
    """
    Hybrid pgvector cosine + full-text lexical knowledge retrieval.
    Zero-Cost: if user has no embedding key, gracefully degrades to full-text BM25 search.
    """

    async def search_knowledge(
        self,
        query: str,
        top_k: int = 3,
        threshold: float = 0.25,
        user_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Executes single-pass hybrid search across indexed document resource chunks.
        """
        if not query.strip():
            return []

        # 1. Generate query embedding if provider is available
        query_embedding = await llm_provider.generate_embedding(query, user_id=user_id)

        # 2. Fetch chunks from real database
        async with async_session_factory() as session:
            stmt = select(ResourceChunk, Document).outerjoin(
                Document, ResourceChunk.document_id == Document.id
            ).order_by(ResourceChunk.created_at.desc()).limit(50)
            res = await session.execute(stmt)
            rows = res.all()

            if not rows:
                return []

            scored_results = []
            query_tokens = set(re.findall(r"\w+", query.lower()))

            for chunk, doc in rows:
                content = chunk.content
                content_lower = content.lower()

                # Lexical score (BM25 term overlap)
                content_tokens = set(re.findall(r"\w+", content_lower))
                overlap = len(query_tokens.intersection(content_tokens))
                lexical_score = overlap / max(len(query_tokens), 1)

                # Vector score
                vector_score = 0.0
                chunk_emb = (chunk.metadata_ or {}).get("embedding")
                if query_embedding and chunk_emb:
                    vector_score = cosine_similarity(query_embedding, chunk_emb)

                # Hybrid blend (65% vector + 35% lexical if vector available, else 100% lexical)
                if query_embedding and chunk_emb:
                    final_score = 0.65 * vector_score + 0.35 * lexical_score
                else:
                    final_score = lexical_score

                if final_score >= threshold or overlap > 0:
                    doc_title = doc.title if doc else "Course Syllabus"
                    page_num = chunk.page_number or 1
                    scored_results.append({
                        "id": chunk.id,
                        "title": doc_title,
                        "snippet": content[:350],
                        "page_number": page_num,
                        "source_page_ref": f"Page {page_num}",
                        "score": round(final_score, 3),
                        "similarity": round(final_score, 3)
                    })

            # Sort descending by score
            scored_results.sort(key=lambda x: x["score"], reverse=True)
            top_results = scored_results[:top_k]

            # Assign citation IDs
            for idx, item in enumerate(top_results, 1):
                item["citationId"] = f"[{idx}]"

            return top_results

rag_service = RAGService()
