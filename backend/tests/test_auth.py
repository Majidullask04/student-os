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


@pytest.mark.asyncio
async def test_jwks_es256_jwt_verification_and_forged_rejection(async_client: AsyncClient, db_session, monkeypatch):
    import base64
    from datetime import datetime, timedelta, timezone
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives import serialization
    from jose import jwt
    from app.core import security

    priv_key = ec.generate_private_key(ec.SECP256R1())
    pub_nums = priv_key.public_key().public_numbers()

    def b64url_uint(val: int) -> str:
        raw = val.to_bytes((val.bit_length() + 7) // 8, "big")
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")

    jwk_pub = {
        "kty": "EC",
        "crv": "P-256",
        "kid": "test-es256-key-1",
        "use": "sig",
        "alg": "ES256",
        "x": b64url_uint(pub_nums.x),
        "y": b64url_uint(pub_nums.y),
    }

    priv_pem = priv_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )

    user_id = str(uuid4())
    db_session.add(Profile(id=user_id, email="jwks@studentos.dev", name="JWKS User", full_name="JWKS User"))
    await db_session.commit()

    monkeypatch.setattr(security.settings, "SUPABASE_JWKS_URL", "https://example.supabase.co/auth/v1/.well-known/jwks.json")

    async def fake_fetch_jwks(jwks_url: str, force_refresh: bool = False):
        return [jwk_pub]

    monkeypatch.setattr(security, "_fetch_jwks", fake_fetch_jwks)

    valid_es256 = jwt.encode(
        {
            "sub": user_id,
            "email": "jwks@studentos.dev",
            "user_metadata": {"name": "JWKS User"},
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
        },
        priv_pem,
        algorithm="ES256",
        headers={"kid": "test-es256-key-1"},
    )
    ok_res = await async_client.get("/api/v1/profiles/me", headers={"Authorization": f"Bearer {valid_es256}"})
    assert ok_res.status_code == 200
    assert ok_res.json()["id"] == user_id

    # Forged ES256 signed with different key must fail with 401
    wrong_priv = ec.generate_private_key(ec.SECP256R1()).private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    forged_es256 = jwt.encode(
        {
            "sub": user_id,
            "email": "jwks@studentos.dev",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
        },
        wrong_priv,
        algorithm="ES256",
        headers={"kid": "test-es256-key-1"},
    )
    bad_res = await async_client.get("/api/v1/profiles/me", headers={"Authorization": f"Bearer {forged_es256}"})
    assert bad_res.status_code == 401
