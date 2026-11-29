import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Boolean, DateTime, Text, LargeBinary, JSON
from app.db.session import Base
from app.models.base import TimeStampedBase

class Profile(TimeStampedBase):
    __tablename__ = "profiles"

    id = Column(String(36), primary_key=True) # UUID string matching Supabase auth user_id
    email = Column(String(255), unique=True, nullable=False)
    name = Column(String(255), default="Student", nullable=False)
    full_name = Column(String(255), nullable=True)
    avatar_url = Column(Text, nullable=True)
    university = Column(String(255), nullable=True)
    degree = Column(String(255), nullable=True)
    branch = Column(String(255), nullable=True)
    graduation_year = Column(Integer, nullable=True)
    goal = Column(String(255), default="AI Engineer", nullable=True)
    target_role = Column(String(255), default="AI Engineer", nullable=True)
    level = Column(String(50), default="Intermediate", nullable=True)
    weekly_hours = Column(Integer, default=10, nullable=True)
    time_commitment_hours = Column(Integer, default=2, nullable=True)
    learning_style = Column(String(50), default="Practical / Project-based", nullable=True)
    onboarding_completed = Column(Boolean, default=False, nullable=False)
    interests = Column(JSON, default=list, nullable=True)
    settings = Column(JSON, default=dict, nullable=True)


class UserSkill(Base):
    __tablename__ = "user_skills"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    normalized_name = Column(String(100), nullable=False, index=True)
    category = Column(String(100), default="General", nullable=False)
    proficiency = Column(Integer, default=50, nullable=False) # 0 to 100
    level = Column(String(50), default="Intermediate", nullable=False)
    verified_via_assessment = Column(Boolean, default=False, nullable=False)
    last_assessed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class UserAIProvider(Base):
    __tablename__ = "user_ai_providers"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    provider = Column(String(50), nullable=False) # openrouter, gemini, groq, openai, ollama
    encrypted_api_key = Column(LargeBinary, nullable=True)
    key_last4 = Column(String(8), nullable=True)
    base_url = Column(String(255), nullable=True)
    default_model = Column(String(100), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    last_verified_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)


class ApiToken(Base):
    __tablename__ = "api_tokens"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), nullable=False, index=True)
    name = Column(String(100), default="MCP Laptop Agent", nullable=False)
    token_prefix = Column(String(32), nullable=False)
    token_hash = Column(String(64), unique=True, nullable=False, index=True) # SHA-256
    scopes = Column(JSON, default=list, nullable=True)
    last_used_at = Column(DateTime, nullable=True)
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
