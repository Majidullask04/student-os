import pytest
from uuid import uuid4
from app.models.document import Document, ResourceChunk
from app.agents.rag_service import rag_service

@pytest.mark.asyncio
async def test_hybrid_rag_search_with_citations(db_session):
    user_id = str(uuid4())
    doc = Document(
        user_id=user_id,
        title="Distributed Systems Syllabus",
        source_type="pdf",
        status="ready"
    )
    db_session.add(doc)
    await db_session.flush()

    chunk1 = ResourceChunk(
        document_id=doc.id,
        content="Raft is a consensus algorithm designed as an alternative to Paxos. It achieves consensus via leader election and log replication.",
        page_number=4,
        chunk_index=0
    )
    chunk2 = ResourceChunk(
        document_id=doc.id,
        content="MapReduce is a programming model and an associated implementation for processing large data sets with a parallel, distributed algorithm.",
        page_number=8,
        chunk_index=1
    )
    db_session.add(chunk1)
    db_session.add(chunk2)
    await db_session.commit()

    # Query for consensus / Raft
    results = await rag_service.search_knowledge(query="How does Raft leader election work?", top_k=2, user_id=user_id)
    assert len(results) >= 1
    top_hit = results[0]
    assert "Raft" in top_hit["snippet"]
    assert top_hit["citationId"] == "[1]"
    assert top_hit["page_number"] == 4
    assert top_hit["source_page_ref"] == "Page 4"
