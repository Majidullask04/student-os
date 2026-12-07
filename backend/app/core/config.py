import os
from typing import List, Any, Union, Optional
from pydantic import field_validator
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "Student OS API"
    API_V1_STR: str = "/api/v1"
    
    # Supabase credentials & JWT Auth
    SUPABASE_URL: str = ""
    SUPABASE_SECRET_KEY: str = ""
    SUPABASE_PUBLISHABLE_KEY: str = ""
    SUPABASE_JWKS_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_JWT_SECRET: str = ""
    
    # Encryption key for BYOK API keys (AES-256-GCM, 32 bytes hex or string)
    ENCRYPTION_KEY: str = ""
    
    # Database (asyncpg for PostgreSQL; aiosqlite for tests)
    DATABASE_URL: str = ""
    
    # OpenRouter OAuth PKCE
    OPENROUTER_REDIRECT_URI: str = "http://localhost:5173/settings?oauth=openrouter"
    
    # Optional services
    REDIS_URL: Optional[str] = None
    CONTEXT_DEV_API_KEY: Optional[str] = None
    GEMINI_API_KEY: Optional[str] = None
    
    # Environment & Testing
    ENVIRONMENT: str = "development"
    TESTING: bool = False
    
    # CORS origins
    CORS_ORIGINS: Union[str, List[str]] = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://localhost:3030,http://127.0.0.1:3030,http://localhost:8000,https://student-os.vercel.app"
    CORS_ORIGIN_REGEX: str = r"https:\/\/.*\.amplifyapp\.com"

    @field_validator("CORS_ORIGINS", mode="after")
    @classmethod
    def assemble_cors_origins(cls, v: Any) -> List[str]:
        if isinstance(v, str):
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return []

    def validate_secrets(self) -> None:
        """Fail fast if required security secrets are missing in non-testing mode."""
        if self.TESTING:
            return
        errors = []
        has_supabase_server_auth = bool(
            self.SUPABASE_JWKS_URL
            or (self.SUPABASE_URL and (self.SUPABASE_SECRET_KEY or self.SUPABASE_SERVICE_ROLE_KEY))
        )
        if not self.SUPABASE_JWT_SECRET and not has_supabase_server_auth:
            if self.ENVIRONMENT.lower() == "production":
                errors.append(
                    "SUPABASE_JWKS_URL, SUPABASE_JWT_SECRET, or (SUPABASE_URL + SUPABASE_SECRET_KEY) is required in production."
                )
        if not self.ENCRYPTION_KEY:
            if self.ENVIRONMENT.lower() == "production":
                errors.append("ENCRYPTION_KEY is required in production.")
        if errors:
            raise ValueError(f"Security Configuration Error: {', '.join(errors)}")

    class Config:
        env_file = (".env", "backend/.env")
        extra = "allow"

settings = Settings()
# Execute check
settings.validate_secrets()
