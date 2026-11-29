import os
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from jose import jwt
from datetime import datetime, timedelta, timezone

# Ensure test secrets and flags are set before importing config
os.environ["TESTING"] = "True"
os.environ["ENVIRONMENT"] = "development"
os.environ["SUPABASE_JWT_SECRET"] = "test-jwt-secret-for-student-os-unit-tests-32chars"
os.environ["ENCRYPTION_KEY"] = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"

from app.core.config import settings
from app.db.session import engine, Base, async_session_factory
from app.main import app

def make_test_jwt(user_id: str, email: str = "teststudent@studentos.dev", name: str = "Test Student", expired: bool = False, secret: str = None) -> str:
    key = secret or settings.SUPABASE_JWT_SECRET or "test-jwt-secret-for-student-os-unit-tests-32chars"
    exp = datetime.now(timezone.utc) + (timedelta(days=-1) if expired else timedelta(days=7))
    payload = {
        "sub": user_id,
        "email": email,
        "aud": "authenticated",
        "user_metadata": {"name": name, "full_name": name},
        "exp": exp,
        "iat": datetime.now(timezone.utc)
    }
    return jwt.encode(payload, key, algorithm="HS256")

@pytest_asyncio.fixture(scope="session", autouse=True)
async def init_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)

@pytest_asyncio.fixture
async def db_session():
    async with async_session_factory() as session:
        yield session
        await session.rollback()

@pytest_asyncio.fixture
async def async_client():
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test"
    ) as client:
        yield client
