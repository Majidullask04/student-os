import os
import time
import asyncio
import hashlib
import secrets
from typing import Optional, Dict, Any, List
from uuid import UUID
import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

security = HTTPBearer(auto_error=False)

JWT_ALGORITHM = "HS256"
ASYMMETRIC_ALGORITHMS = {"ES256", "ES384", "ES512", "RS256", "RS384", "RS512"}
_JWKS_CACHE: Dict[str, tuple[float, List[Dict[str, Any]]]] = {}
_JWKS_TTL_SECONDS = 600.0


def _resolve_jwks_url() -> str:
    if settings.SUPABASE_JWKS_URL:
        return settings.SUPABASE_JWKS_URL.strip()
    if settings.SUPABASE_URL:
        return f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/.well-known/jwks.json"
    return ""


async def _fetch_jwks(jwks_url: str, force_refresh: bool = False) -> List[Dict[str, Any]]:
    now = time.monotonic()
    cached = _JWKS_CACHE.get(jwks_url)
    if not force_refresh and cached and (now - cached[0]) < _JWKS_TTL_SECONDS:
        return cached[1]
    async with httpx.AsyncClient(timeout=10.0) as client:
        res = await client.get(jwks_url)
        res.raise_for_status()
        keys = res.json().get("keys", [])
    _JWKS_CACHE[jwks_url] = (now, keys)
    return keys


def _build_jwt_identity(payload: Dict[str, Any], auth_type: str = "jwt") -> Dict[str, Any]:
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token payload missing subject identifier (sub)",
            headers={"WWW-Authenticate": "Bearer"},
        )
    email = payload.get("email", "")
    metadata = payload.get("user_metadata", {}) or {}
    name = (
        metadata.get("name")
        or metadata.get("full_name")
        or (email.split("@")[0] if email else "Student")
    )
    return {
        "id": str(user_id),
        "email": email,
        "name": name,
        "role": payload.get("role", "authenticated"),
        "auth_type": auth_type,
        "is_authenticated": True,
    }

# -----------------------------------------------------------------------------
# AES-256-GCM Cryptographic Key Management (Zero-Cost BYOK Security)
# -----------------------------------------------------------------------------

def _derive_32byte_key(secret_key: Optional[str] = None) -> bytes:
    key_str = secret_key or settings.ENCRYPTION_KEY
    if not key_str:
        # Fallback for unconfigured test runs if not provided
        key_str = "student-os-default-test-encryption-key-32b"
    # Try hex decode if 64 chars hex
    if len(key_str) == 64:
        try:
            return bytes.fromhex(key_str)
        except ValueError:
            pass
    # Otherwise SHA-256 digest to ensure exact 32 bytes
    return hashlib.sha256(key_str.encode("utf-8")).digest()


def encrypt_api_key(plain_key: str, secret_key: Optional[str] = None) -> bytes:
    """
    Encrypts an API key using AES-256-GCM with a random 12-byte nonce.
    Returns: nonce (12 bytes) + ciphertext + tag.
    """
    if not plain_key:
        return b""
    aes_key = _derive_32byte_key(secret_key)
    aesgcm = AESGCM(aes_key)
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, plain_key.encode("utf-8"), None)
    return nonce + ciphertext


def decrypt_api_key(encrypted_data: bytes, secret_key: Optional[str] = None) -> str:
    """
    Decrypts an AES-256-GCM encrypted API key.
    """
    if not encrypted_data or len(encrypted_data) < 13:
        return ""
    aes_key = _derive_32byte_key(secret_key)
    aesgcm = AESGCM(aes_key)
    nonce = encrypted_data[:12]
    ciphertext = encrypted_data[12:]
    try:
        decrypted_bytes = aesgcm.decrypt(nonce, ciphertext, None)
        return decrypted_bytes.decode("utf-8")
    except Exception as e:
        raise ValueError(f"Decryption failed: corrupted key or invalid secret. {e}")


# -----------------------------------------------------------------------------
# Personal Access Tokens (PAT) for Laptop Terminal Agents / MCP Server
# -----------------------------------------------------------------------------

def generate_pat() -> tuple[str, str, str]:
    """
    Generates a revocable Personal Access Token.
    Returns: (raw_token, prefix, sha256_hash)
    Prefix is first 16 chars for display/identification.
    """
    random_part = secrets.token_urlsafe(32)
    raw_token = f"student_os_pat_{random_part}"
    prefix = raw_token[:19] # "student_os_pat_..."
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    return raw_token, prefix, token_hash


def hash_pat(raw_token: str) -> str:
    """Hashes a raw PAT token with SHA-256 for lookup."""
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


# -----------------------------------------------------------------------------
# Verified Supabase JWT & PAT Authentication Dependency
# -----------------------------------------------------------------------------

async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> Dict[str, Any]:
    """
    Strict cryptographic authentication for all protected endpoints.
    - Missing credentials -> HTTP 401 Unauthorized
    - 'student_os_pat_*' tokens -> validated against active api_tokens
    - Supabase JWTs -> cryptographic signature & expiration verification via SUPABASE_JWT_SECRET
    - Zero fallback to mock dummy users or dummy UUIDs.
    """
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()

    # 1. Check for Laptop Terminal Agent Personal Access Token (PAT)
    if token.startswith("student_os_pat_"):
        token_hash = hash_pat(token)
        # Import lazily to avoid circular dependencies
        from app.db.session import async_session_factory
        from app.models.auth import ApiToken
        from sqlalchemy import select
        from datetime import datetime, timezone

        async with async_session_factory() as session:
            stmt = select(ApiToken).where(
                ApiToken.token_hash == token_hash,
                ApiToken.revoked_at.is_(None)
            )
            res = await session.execute(stmt)
            pat = res.scalar_one_or_none()
            if not pat:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or revoked Personal Access Token",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            # Update last used timestamp
            pat.last_used_at = datetime.now(timezone.utc)
            await session.commit()

            return {
                "id": str(pat.user_id),
                "email": "pat-agent@studentos.dev",
                "name": pat.name or "MCP Terminal Agent",
                "scopes": pat.scopes or [],
                "auth_type": "pat",
                "is_authenticated": True
            }

    # 2. Strict Supabase JWT Verification (JWKS asymmetric + HS256 secret)
    try:
        unverified_header = jwt.get_unverified_header(token)
    except JWTError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authentication token: {str(e)}",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_alg = (unverified_header.get("alg") or "").upper()
    token_kid = unverified_header.get("kid")
    jwks_url = _resolve_jwks_url()

    if token_alg in ASYMMETRIC_ALGORITHMS and jwks_url:
        try:
            keys = await _fetch_jwks(jwks_url)
            matching_key = next((k for k in keys if not token_kid or k.get("kid") == token_kid), None)
            if not matching_key and token_kid:
                keys = await _fetch_jwks(jwks_url, force_refresh=True)
                matching_key = next((k for k in keys if k.get("kid") == token_kid), None)
            if not matching_key:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid authentication token: matching JWK not found",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            payload = jwt.decode(
                token,
                matching_key,
                algorithms=[token_alg],
                options={
                    "verify_signature": True,
                    "verify_exp": True,
                    "verify_aud": False,
                },
            )
            return _build_jwt_identity(payload, auth_type="jwks_jwt")
        except jwt.ExpiredSignatureError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication token has expired",
                headers={"WWW-Authenticate": "Bearer"},
            )
        except HTTPException:
            raise
        except JWTError as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid authentication token: {str(e)}",
                headers={"WWW-Authenticate": "Bearer"},
            )
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Authentication verification failed: {str(e)}",
                headers={"WWW-Authenticate": "Bearer"},
            )

    jwt_secret = settings.SUPABASE_JWT_SECRET
    if not jwt_secret and settings.TESTING:
        jwt_secret = "test-jwt-secret-min-32-chars-long-abcdef"

    if jwt_secret:
        try:
            # Decode and verify signature, exp, and iat
            payload = jwt.decode(
                token,
                jwt_secret,
                algorithms=[JWT_ALGORITHM],
                options={
                    "verify_signature": True,
                    "verify_exp": True,
                    "verify_aud": False  # Supabase aud is typically 'authenticated'
                }
            )
            return _build_jwt_identity(payload, auth_type="jwt")
        except jwt.ExpiredSignatureError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication token has expired",
                headers={"WWW-Authenticate": "Bearer"},
            )
        except JWTError as e:
            # In non-testing mode, allow tokens to be verified directly against Supabase Auth when configured.
            if settings.TESTING:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail=f"Invalid authentication token: {str(e)}",
                    headers={"WWW-Authenticate": "Bearer"},
                )
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Authentication verification failed: {str(e)}",
                headers={"WWW-Authenticate": "Bearer"},
            )

    # 3. Verify token directly via Supabase Auth (supports SUPABASE_URL + SUPABASE_SECRET_KEY)
    from app.services.supabase_service import supabase_service

    if supabase_service.is_connected():
        try:
            auth_res = await asyncio.to_thread(supabase_service.client.auth.get_user, token)
            supa_user = getattr(auth_res, "user", None)
            if not supa_user:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid authentication token",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            email = getattr(supa_user, "email", "") or ""
            metadata = getattr(supa_user, "user_metadata", None) or {}
            name = metadata.get("name") or metadata.get("full_name") or (email.split("@")[0] if email else "Student")
            return {
                "id": str(supa_user.id),
                "email": email,
                "name": name,
                "role": getattr(supa_user, "role", "authenticated") or "authenticated",
                "auth_type": "supabase_jwt",
                "is_authenticated": True,
            }
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid authentication token: {str(e)}",
                headers={"WWW-Authenticate": "Bearer"},
            )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid authentication token: Supabase auth verifier is not configured",
        headers={"WWW-Authenticate": "Bearer"},
    )
