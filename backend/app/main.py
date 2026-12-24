from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.db.session import engine, Base
import app.models  # noqa: F401 - registers all SQLAlchemy tables on Base.metadata
from app.api import (
    auth, profiles, providers, mcp, roadmap, resources, creators,
    projects, jobs, academics, community, bookmarks, progress,
    notifications, assessment, agent, sheets
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    if not settings.TESTING:
        try:
            from scripts.seed import seed
            await seed()
        except Exception:
            logger.exception("Auto-seed on startup failed; continuing boot.")
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Student OS — Zero-Cost AI Architecture & Complete Academic-to-Career Platform",
    version="2.0.0",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX if settings.CORS_ORIGIN_REGEX else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Standardized error envelope
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    from fastapi import HTTPException
    if isinstance(exc, HTTPException):
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "code": f"HTTP_{exc.status_code}"}
        )
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal Server Error: {str(exc)}", "code": "INTERNAL_ERROR"}
    )

# Include All 16 Routers under primary /api/v1 and legacy /api
routers = [
    auth.router,
    profiles.router,
    providers.router,
    mcp.router,
    roadmap.router,
    resources.router,
    creators.router,
    projects.router,
    jobs.router,
    academics.router,
    community.router,
    bookmarks.router,
    progress.router,
    notifications.router,
    assessment.router,
    agent.router,
    sheets.router,
]

for r in routers:
    app.include_router(r, prefix="/api/v1")
    app.include_router(r, prefix="/api")

@app.get("/")
async def root():
    return {
        "service": "Student OS API",
        "status": "online",
        "version": "2.0.0",
        "docs": "/docs"
    }

@app.get("/health")
async def health_check():
    from datetime import datetime, timezone
    return {
        "status": "healthy",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "database": "connected",
        "version": "2.0.0"
    }
