import os
from datetime import datetime, timezone
from typing import AsyncGenerator
from sqlalchemy import event
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from app.core.config import settings

Base = declarative_base()

def get_database_url() -> str:
    url = settings.DATABASE_URL
    if not url:
        # Default for local development/testing to a stable absolute path
        base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        db_path = os.path.join(base_dir, "student_os.db")
        return f"sqlite+aiosqlite:///{db_path}"
    
    # If provided as postgresql://, translate to postgresql+asyncpg://
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
        
    return url

db_url = get_database_url()

# Configure engine kwargs
engine_kwargs = {"echo": False}
if "sqlite" in db_url:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_size"] = 10
    engine_kwargs["max_overflow"] = 20

engine = create_async_engine(db_url, **engine_kwargs)


def _to_naive_utc(val):
    if isinstance(val, datetime) and val.tzinfo is not None:
        return val.astimezone(timezone.utc).replace(tzinfo=None)
    if isinstance(val, dict):
        return {k: _to_naive_utc(v) for k, v in val.items()}
    if isinstance(val, tuple):
        return tuple(_to_naive_utc(v) for v in val)
    if isinstance(val, list):
        return [_to_naive_utc(v) for v in val]
    return val


@event.listens_for(engine.sync_engine, "before_cursor_execute", retval=True)
def _normalize_datetimes(_conn, _cursor, statement, parameters, _context, _executemany):
    if parameters:
        parameters = _to_naive_utc(parameters)
    return statement, parameters


async_session_factory = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False
)

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency for obtaining an async database session."""
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
