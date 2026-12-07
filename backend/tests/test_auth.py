import pytest
from httpx import AsyncClient
from uuid import uuid4
from app.core.security import encrypt_api_key, decrypt_api_key, generate_pat, hash_pat
from app.models.auth import ApiToken, Profile
from tests.conftest import make_test_jwt

@pytest.mark.asyncio
async def test_unauthenticated_request_returns_401(async_client: AsyncClient):
    # Testing protected endpoint without Bearer token
    res = await async_client.get("/api/v1/profiles/me")
    assert res.status_code == 401
    data = res.json()
    assert "detail" in data
    assert "Authentication required" in data["detail"]

@pytest.mark.asyncio
async def test_forged_jwt_returns_401(async_client: AsyncClient):
    # Token signed with incorrect secret key
    forged_token = make_test_jwt(str(uuid4()), secret="wrong-forged-secret-key-1234567890")
    res = await async_client.get("/api/v1/profiles/me", headers={"Authorization": f"Bearer {forged_token}"})
    assert res.status_code == 401
    assert "Invalid authentication token" in res.json()["detail"] or "Signature verification failed" in res.json()["detail"]

@pytest.mark.asyncio
async def test_expired_jwt_returns_401(async_client: AsyncClient):
    expired_token = make_test_jwt(str(uuid4()), expired=True)
    res = await async_client.get("/api/v1/profiles/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert res.status_code == 401
    assert "expired" in res.json()["detail"].lower()

@pytest.mark.asyncio
async def test_valid_jwt_authenticates(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    # Provision profile
    profile = Profile(id=user_id, email="realstudent@studentos.dev", name="Real Student", full_name="Real Student")
    db_session.add(profile)
    await db_session.commit()

    token = make_test_jwt(user_id, email="realstudent@studentos.dev", name="Real Student")
    res = await async_client.get("/api/v1/profiles/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    data = res.json()
    assert data["id"] == user_id
    assert data["email"] == "realstudent@studentos.dev"

@pytest.mark.asyncio
async def test_aes_256_gcm_encryption_roundtrip():
    original_key = "gsk_123456789abcdefghijklmnopqrstuvwxyz_secret_api_key"
    encrypted = encrypt_api_key(original_key)
    assert encrypted != original_key.encode()
    assert len(encrypted) > 12 # Has 12-byte nonce + ciphertext + tag
    decrypted = decrypt_api_key(encrypted)
    assert decrypted == original_key

@pytest.mark.asyncio
async def test_pat_token_generation_and_auth(async_client: AsyncClient, db_session):
    user_id = str(uuid4())
    raw_token, prefix, token_hash = generate_pat()
    assert raw_token.startswith("student_os_pat_")
    assert len(token_hash) == 64

    # Save PAT token to DB
    pat_record = ApiToken(
        user_id=user_id,
        name="Test Laptop Agent",
        token_prefix=prefix,
        token_hash=token_hash,
        scopes=["read", "write"]
    )
    profile = Profile(id=user_id, email="patowner@studentos.dev", name="PAT Owner", full_name="PAT Owner")
    db_session.add(profile)
    db_session.add(pat_record)
    await db_session.commit()

    # Authenticate via PAT
    res = await async_client.get("/api/v1/profiles/me", headers={"Authorization": f"Bearer {raw_token}"})
    assert res.status_code == 200
    data = res.json()
    assert data["id"] == user_id


def test_supabase_secret_key_supported_in_settings_and_service(monkeypatch):
    from app.core.config import Settings
    from app.services.supabase_service import SupabaseService

    cfg = Settings(
        ENVIRONMENT="production",
        TESTING=False,
        ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        SUPABASE_URL="https://example.supabase.co",
        SUPABASE_SECRET_KEY="sb_secret_test_key",
    )
    cfg.validate_secrets()

    from app.services import supabase_service as supa_mod
    monkeypatch.setattr(supa_mod.settings, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(supa_mod.settings, "SUPABASE_SECRET_KEY", "sb_secret_test_key")
    monkeypatch.setattr(supa_mod.settings, "SUPABASE_SERVICE_ROLE_KEY", "")
    monkeypatch.setattr(supa_mod.settings, "SUPABASE_ANON_KEY", "")
    monkeypatch.setattr(supa_mod.settings, "SUPABASE_PUBLISHABLE_KEY", "")
    svc = SupabaseService()
    assert svc.url == "https://example.supabase.co"
    assert svc.key == "sb_secret_test_key"
