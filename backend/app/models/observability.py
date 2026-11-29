import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, JSON, ForeignKey, Numeric
from app.db.session import Base
from app.models.base import TimeStampedBase

class Bookmark(Base):
    __tablename__ = "bookmarks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    item_type = Column(String(50), nullable=False) # resource, creator, job, project, community, document
    item_id = Column(String(100), nullable=False)
    title = Column(String(255), nullable=False)
    url = Column(Text, nullable=True)
    tags = Column(JSON, default=list, nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(50), default="saved", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    activity_type = Column(String(50), nullable=False) # task_completion, assessment, project_update, attendance
    title = Column(String(255), nullable=False)
    duration_mins = Column(Integer, default=30, nullable=False)
    xp_earned = Column(Integer, default=10, nullable=False)
    occurred_on = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    type = Column(String(50), nullable=False) # creator_update, roadmap_change, deadline, job_match, streak, system
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=True)
    action_url = Column(Text, nullable=True)
    link = Column(Text, nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class Conversation(TimeStampedBase):
    __tablename__ = "conversations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    title = Column(String(255), default="New conversation", nullable=False)


class Message(Base):
    __tablename__ = "messages"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    conversation_id = Column(String(36), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False) # user, assistant, system, tool
    content = Column(Text, nullable=False)
    citations = Column(JSON, default=list, nullable=True)
    tool_calls = Column(JSON, default=list, nullable=True)
    token_usage = Column(JSON, default=dict, nullable=True)
    latency_ms = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class StudentMemory(TimeStampedBase):
    __tablename__ = "student_memories"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    category = Column(String(50), nullable=False) # learning_style, weak_topics, strong_topics, career_goals, constraints
    key = Column(String(100), nullable=False)
    value = Column(Text, nullable=False)
    confidence = Column(Float, default=1.0, nullable=False)


class AgentRun(Base):
    __tablename__ = "agent_runs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=True, index=True)
    agent_name = Column(String(100), nullable=False)
    input_summary = Column(Text, nullable=True)
    tools_used = Column(JSON, default=list, nullable=True)
    status = Column(String(50), default="success", nullable=False)
    latency_ms = Column(Integer, default=0, nullable=False)
    tokens_used = Column(Integer, default=0, nullable=False)
    cost_usd = Column(Numeric(10, 6), default=0.0, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class ToolCall(Base):
    __tablename__ = "tool_calls"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    run_id = Column(String(36), ForeignKey("agent_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    tool_name = Column(String(100), nullable=False)
    input_json = Column(JSON, default=dict, nullable=True)
    output_json = Column(JSON, default=dict, nullable=True)
    latency_ms = Column(Integer, default=0, nullable=False)
    status = Column(String(50), default="success", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
