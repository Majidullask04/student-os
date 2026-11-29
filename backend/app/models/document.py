import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, DateTime, Text, JSON, ForeignKey
from app.db.session import Base

class Document(Base):
    __tablename__ = "documents"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    source_type = Column(String(50), default="upload", nullable=False) # pdf, image, docx, markdown, text, url
    mime_type = Column(String(100), nullable=True)
    file_size_bytes = Column(Integer, default=0, nullable=False)
    source_url = Column(Text, nullable=True)
    status = Column(String(50), default="pending", nullable=False) # pending, processing, ready, failed
    storage_path = Column(Text, nullable=True)
    extracted_text = Column(Text, nullable=True)
    extracted_outline = Column(JSON, default=dict, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class ResourceChunk(Base):
    __tablename__ = "resource_chunks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=True, index=True)
    resource_id = Column(String(36), nullable=True, index=True)
    content = Column(Text, nullable=False)
    page_number = Column(Integer, nullable=True)
    chunk_index = Column(Integer, default=0, nullable=False)
    metadata_ = Column("metadata", JSON, default=dict, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
