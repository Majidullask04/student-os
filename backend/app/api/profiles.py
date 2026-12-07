from typing import List, Optional, Any, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from datetime import datetime, timezone

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.auth import Profile, UserSkill
from app.models.resources import UserCreatorFollow

router = APIRouter(prefix="/profiles", tags=["profiles"])

class ProfileUpdateDTO(BaseModel):
    name: Optional[str] = None
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None
    university: Optional[str] = None
    degree: Optional[str] = None
    branch: Optional[str] = None
    graduation_year: Optional[int] = None
    goal: Optional[str] = None
    target_role: Optional[str] = None
    level: Optional[str] = None
    weekly_hours: Optional[int] = None
    time_commitment_hours: Optional[int] = None
    learning_style: Optional[str] = None
    interests: Optional[List[str]] = None
    settings: Optional[Dict[str, Any]] = None

class OnboardingRequestDTO(BaseModel):
    name: Optional[str] = None
    university: Optional[str] = None
    degree: Optional[str] = None
    branch: Optional[str] = None
    graduation_year: Optional[int] = None
    target_role: Optional[str] = "AI Engineer"
    weekly_hours: Optional[int] = 10
    time_commitment_hours: Optional[int] = None
    learning_style: Optional[str] = "Practical / Project-based"
    level: Optional[str] = "Intermediate"
    skills: Optional[List[str]] = []
    interests: Optional[List[str]] = []
    followed_creator_ids: Optional[List[str]] = []
    diagnostic_baseline: Optional[Dict[str, Any]] = {}

class SkillCreateDTO(BaseModel):
    name: str
    category: Optional[str] = "General"
    proficiency: Optional[int] = 50
    level: Optional[str] = "Intermediate"

class SkillUpdateDTO(BaseModel):
    proficiency: Optional[int] = None
    level: Optional[str] = None
    category: Optional[str] = None

def _profile_to_dict(p: Profile) -> Dict[str, Any]:
    return {
        "id": p.id,
        "email": p.email,
        "name": p.name or p.full_name or "Student",
        "full_name": p.full_name,
        "avatar_url": p.avatar_url,
        "university": p.university,
        "degree": p.degree,
        "branch": p.branch,
        "graduation_year": p.graduation_year,
        "goal": p.goal or p.target_role or "AI Engineer",
        "targetRole": p.target_role or "AI Engineer",
        "target_role": p.target_role or "AI Engineer",
        "level": p.level or "Intermediate",
        "weekly_hours": p.weekly_hours or 10,
        "timeCommitmentHours": p.time_commitment_hours or 0,
        "learning_style": p.learning_style or "Practical",
        "onboarding_completed": p.onboarding_completed,
        "onboardingCompleted": p.onboarding_completed,
        "interests": p.interests or [],
        "settings": p.settings or {}
    }

@router.get("/me")
@router.get("")
async def get_my_profile(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Fetches profile for the currently authenticated user from the database."""
    user_id = user["id"]
    stmt = select(Profile).where(Profile.id == user_id)
    res = await db.execute(stmt)
    profile = res.scalar_one_or_none()

    if not profile:
        # Create initial profile record if not found
        profile = Profile(
            id=user_id,
            email=user.get("email") or "student@studentos.dev",
            name=user.get("name") or "Student",
            full_name=user.get("name") or "Student",
            target_role="AI Engineer",
            weekly_hours=10
        )
        db.add(profile)
        await db.commit()
        await db.refresh(profile)

    return _profile_to_dict(profile)

@router.patch("/me")
@router.patch("")
@router.post("")
async def update_my_profile(
    dto: ProfileUpdateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Updates profile fields for the authenticated student."""
    user_id = user["id"]
    stmt = select(Profile).where(Profile.id == user_id)
    res = await db.execute(stmt)
    profile = res.scalar_one_or_none()

    if not profile:
        profile = Profile(id=user_id, email=user.get("email", ""), name=user.get("name", "Student"))
        db.add(profile)

    update_data = dto.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        if hasattr(profile, field):
            setattr(profile, field, val)

    profile.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(profile)
    return _profile_to_dict(profile)

@router.post("/onboarding")
async def complete_onboarding(
    dto: OnboardingRequestDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Completes student onboarding and seeds initial skills."""
    user_id = user["id"]
    stmt = select(Profile).where(Profile.id == user_id)
    res = await db.execute(stmt)
    profile = res.scalar_one_or_none()

    if not profile:
        profile = Profile(id=user_id, email=user.get("email", ""), name=user.get("name", "Student"))
        db.add(profile)

    if dto.name:
        profile.name = dto.name
        profile.full_name = dto.name
    if dto.university:
        profile.university = dto.university
    if dto.degree:
        profile.degree = dto.degree
    if dto.branch:
        profile.branch = dto.branch
    if dto.graduation_year:
        profile.graduation_year = dto.graduation_year
    if dto.target_role:
        profile.target_role = dto.target_role
        profile.goal = dto.target_role
    if dto.weekly_hours:
        profile.weekly_hours = dto.weekly_hours
    if dto.time_commitment_hours is not None:
        profile.time_commitment_hours = dto.time_commitment_hours
    if dto.learning_style:
        profile.learning_style = dto.learning_style
    if dto.level:
        profile.level = dto.level
    if dto.interests:
        profile.interests = dto.interests

    settings_payload = dict(profile.settings or {})
    if dto.followed_creator_ids is not None:
        settings_payload["followedCreatorIds"] = dto.followed_creator_ids
    if dto.diagnostic_baseline is not None:
        settings_payload["diagnosticBaseline"] = dto.diagnostic_baseline
    profile.settings = settings_payload

    # Persist creator follows so the Creators page reflects the onboarding choices.
    if dto.followed_creator_ids:
        existing_follows = await db.execute(
            select(UserCreatorFollow.creator_id).where(
                UserCreatorFollow.user_id == user_id
            )
        )
        followed_now = set(existing_follows.scalars().all())
        for creator_id in dto.followed_creator_ids:
            if creator_id and creator_id not in followed_now:
                db.add(UserCreatorFollow(user_id=user_id, creator_id=creator_id))

    profile.onboarding_completed = True
    profile.updated_at = datetime.now(timezone.utc)

    # Provision user skills
    if dto.skills:
        for skill_name in dto.skills:
            norm = skill_name.strip().lower()
            existing_skill = await db.execute(
                select(UserSkill).where(UserSkill.user_id == user_id, UserSkill.normalized_name == norm)
            )
            if not existing_skill.scalar_one_or_none():
                db.add(UserSkill(
                    user_id=user_id,
                    name=skill_name.strip(),
                    normalized_name=norm,
                    proficiency=60,
                    level="Intermediate",
                    category="Core"
                ))

    await db.commit()
    await db.refresh(profile)
    return _profile_to_dict(profile)

@router.get("/skills")
async def get_user_skills(
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Fetches all skills for the authenticated student."""
    user_id = user["id"]
    stmt = select(UserSkill).where(UserSkill.user_id == user_id).order_by(UserSkill.proficiency.desc())
    res = await db.execute(stmt)
    skills = res.scalars().all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "normalized_name": s.normalized_name,
            "category": s.category,
            "proficiency": s.proficiency,
            "level": s.level,
            "verified_via_assessment": s.verified_via_assessment,
            "last_assessed_at": s.last_assessed_at.isoformat() if s.last_assessed_at else None
        }
        for s in skills
    ]

@router.post("/skills")
async def add_user_skill(
    dto: SkillCreateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Adds a new skill to student profile."""
    user_id = user["id"]
    norm = dto.name.strip().lower()
    stmt = select(UserSkill).where(UserSkill.user_id == user_id, UserSkill.normalized_name == norm)
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        existing.proficiency = dto.proficiency or existing.proficiency
        existing.level = dto.level or existing.level
        await db.commit()
        await db.refresh(existing)
        return {"id": existing.id, "name": existing.name, "proficiency": existing.proficiency, "level": existing.level}

    new_skill = UserSkill(
        user_id=user_id,
        name=dto.name.strip(),
        normalized_name=norm,
        category=dto.category or "General",
        proficiency=dto.proficiency or 50,
        level=dto.level or "Intermediate"
    )
    db.add(new_skill)
    await db.commit()
    await db.refresh(new_skill)
    return {"id": new_skill.id, "name": new_skill.name, "proficiency": new_skill.proficiency, "level": new_skill.level}

@router.patch("/skills/{skill_id}")
async def update_user_skill(
    skill_id: str,
    dto: SkillUpdateDTO,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Updates proficiency or level of an existing skill."""
    user_id = user["id"]
    stmt = select(UserSkill).where(UserSkill.id == skill_id, UserSkill.user_id == user_id)
    skill = (await db.execute(stmt)).scalar_one_or_none()
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found")

    if dto.proficiency is not None:
        skill.proficiency = max(0, min(100, dto.proficiency))
    if dto.level is not None:
        skill.level = dto.level
    if dto.category is not None:
        skill.category = dto.category

    await db.commit()
    await db.refresh(skill)
    return {"id": skill.id, "name": skill.name, "proficiency": skill.proficiency, "level": skill.level}

@router.delete("/skills/{skill_id}")
async def delete_user_skill(
    skill_id: str,
    user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Deletes a skill from student profile."""
    user_id = user["id"]
    stmt = delete(UserSkill).where(UserSkill.id == skill_id, UserSkill.user_id == user_id)
    res = await db.execute(stmt)
    await db.commit()
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Skill not found")
    return {"success": True, "detail": "Skill removed"}
