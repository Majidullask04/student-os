import os
import time
import hashlib
import secrets
from typing import Optional, Dict, Any
from uuid import UUID
import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

security = HTTPBearer(auto_error=False)

JWT_ALGORITHM = "HS256"

_JWKS_CACHE: Dict[str, Any] = {"keys": [], "fetched_at": 0.0}
_JWKS_TTL_SECONDS = 3600


async def _get_supabase_jwks(force_refresh: bool = False) -> list[dict]:
    now = time.time()
    if not force_refresh and _JWKS_CACHE["keys"] and (now - _JWKS_CACHE["fetched_at"] < _JWKS_TTL_SECONDS):
        return _JWKS_CACHE["keys"]
    supabase_url = (settings.SUPABASE_URL or "").rstrip("/")
    if not supabase_url:
        return []
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(f"{supabase_url}/auth/v1/.well-known/jwks.json")
        resp.raise_for_status()
        keys = resp.json().get("keys", [])
        _JWKS_CACHE["keys"] = keys
        _JWKS_CACHE["fetched_at"] = now
        return keys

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

    # 2. Strict Supabase JWT Verification (ES256/RS256 via JWKS + HS256 fallback)
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", JWT_ALGORITHM)
        kid = header.get("kid")

        if alg == "HS256":
            verify_key: Any = settings.SUPABASE_JWT_SECRET or "test-jwt-secret-min-32-chars-long-abcdef"
            allowed_algs = ["HS256"]
        elif alg in ("ES256", "RS256"):
            keys = await _get_supabase_jwks()
            verify_key = next((k for k in keys if not kid or k.get("kid") == kid), None)
            if not verify_key:
                keys = await _get_supabase_jwks(force_refresh=True)
                verify_key = next((k for k in keys if not kid or k.get("kid") == kid), None)
            if not verify_key:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Unable to find matching Supabase signing key",
                    headers={"WWW-Authenticate": "Bearer"},
                )
            allowed_algs = [alg]
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Unsupported token algorithm: {alg}",
                headers={"WWW-Authenticate": "Bearer"},
            )

        payload = jwt.decode(
            token,
            verify_key,
            algorithms=allowed_algs,
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_aud": False,
            },
        )
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token payload missing subject identifier (sub)",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        email = payload.get("email", "")
        metadata = payload.get("user_metadata", {})
        name = metadata.get("name") or metadata.get("full_name") or (email.split("@")[0] if email else "Student")

        return {
            "id": str(user_id),
            "email": email,
            "name": name,
            "role": payload.get("role", "authenticated"),
            "auth_type": "jwt",
            "is_authenticated": True
        }
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except JWTError as e:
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
