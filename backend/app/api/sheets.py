import json
import os
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.sheets import PracticeProblemProgress

router = APIRouter(prefix="/sheets", tags=["sheets"])

DATA_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "data",
)

SHEET_FILES: Dict[str, str] = {
    "student-os-foundations-150": "foundations_150_sheet.json",
    "student-os-dsa-sheet": "dsa_leetcode_sheet.json",
}

ALLOWED_STATUSES = {"todo", "attempted", "solved"}


@lru_cache(maxsize=4)
def _load_sheet(sheet_id: str) -> Dict[str, Any]:
    filename = SHEET_FILES.get(sheet_id)
    if not filename:
        raise HTTPException(status_code=404, detail=f"Practice sheet '{sheet_id}' not found")
    path = os.path.join(DATA_DIR, filename)
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail=f"Data file for '{sheet_id}' is missing")
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


class ProblemProgressUpdateDTO(BaseModel):
    status: Literal["todo", "attempted", "solved"] = "solved"
    notes: Optional[str] = None


def _compute_stats(total: int, rows: List[PracticeProblemProgress]) -> Dict[str, Any]:
    solved = sum(1 for r in rows if r.status == "solved")
    attempted = sum(1 for r in rows if r.status == "attempted")
    percent = round((solved / total) * 100, 1) if total > 0 else 0.0
    return {
        "totalProblems": total,
        "solvedCount": solved,
        "attemptedCount": attempted,
        "percent": percent,
    }


@router.get("")
async def list_sheets(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Lists available practice sheets with the current user's completion summary."""
    user_id = user["id"]
    all_rows = (
        await db.execute(
            select(PracticeProblemProgress).where(PracticeProblemProgress.user_id == user_id)
        )
    ).scalars().all()

    rows_by_sheet: Dict[str, List[PracticeProblemProgress]] = {}
    for row in all_rows:
        rows_by_sheet.setdefault(row.sheet_id, []).append(row)

    summaries = []
    for sheet_id in SHEET_FILES:
        data = _load_sheet(sheet_id)
        total = int(data.get("total_problems") or len(data.get("problems", [])))
        stats = _compute_stats(total, rows_by_sheet.get(sheet_id, []))
        summaries.append(
            {
                "sheetId": data.get("sheet_id", sheet_id),
                "title": data.get("title", sheet_id),
                "description": data.get("description") or data.get("source_note") or "",
                "totalSprints": data.get("total_sprints"),
                "totalTopics": data.get("total_topics"),
                **stats,
            }
        )
    return summaries


@router.get("/{sheet_id}")
async def get_sheet(
    sheet_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Returns a full practice sheet enriched with the current user's progress."""
    data = _load_sheet(sheet_id)
    user_id = user["id"]

    rows = (
        await db.execute(
            select(PracticeProblemProgress).where(
                PracticeProblemProgress.user_id == user_id,
                PracticeProblemProgress.sheet_id == sheet_id,
            )
        )
    ).scalars().all()

    progress_map: Dict[str, Dict[str, Any]] = {
        r.problem_id: {
            "status": r.status,
            "notes": r.notes or "",
            "completedAt": r.completed_at.isoformat() if r.completed_at else None,
        }
        for r in rows
    }

    total = int(data.get("total_problems") or len(data.get("problems", [])))
    stats = _compute_stats(total, rows)

    return {
        **data,
        "progress": progress_map,
        "stats": stats,
    }


@router.put("/{sheet_id}/problems/{problem_id}")
async def update_problem_progress(
    sheet_id: str,
    problem_id: str,
    dto: ProblemProgressUpdateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Updates completion status and optional notes for a single problem."""
    data = _load_sheet(sheet_id)
    valid_ids = {str(p.get("id")) for p in data.get("problems", [])}
    if problem_id not in valid_ids:
        raise HTTPException(
            status_code=404,
            detail=f"Problem '{problem_id}' not found in sheet '{sheet_id}'",
        )

    user_id = user["id"]
    existing = (
        await db.execute(
            select(PracticeProblemProgress).where(
                PracticeProblemProgress.user_id == user_id,
                PracticeProblemProgress.sheet_id == sheet_id,
                PracticeProblemProgress.problem_id == problem_id,
            )
        )
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if existing:
        existing.status = dto.status
        if dto.notes is not None:
            existing.notes = dto.notes
        existing.completed_at = now if dto.status == "solved" else None
        record = existing
    else:
        record = PracticeProblemProgress(
            user_id=user_id,
            sheet_id=sheet_id,
            problem_id=problem_id,
            status=dto.status,
            notes=dto.notes,
            completed_at=now if dto.status == "solved" else None,
        )
        db.add(record)

    await db.commit()
    await db.refresh(record)

    rows = (
        await db.execute(
            select(PracticeProblemProgress).where(
                PracticeProblemProgress.user_id == user_id,
                PracticeProblemProgress.sheet_id == sheet_id,
            )
        )
    ).scalars().all()
    total = int(data.get("total_problems") or len(data.get("problems", [])))

    return {
        "problemId": record.problem_id,
        "status": record.status,
        "notes": record.notes or "",
        "completedAt": record.completed_at.isoformat() if record.completed_at else None,
        "stats": _compute_stats(total, rows),
    }
