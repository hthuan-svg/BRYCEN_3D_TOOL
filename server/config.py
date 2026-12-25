"""Server configuration - Environment variables and settings (UTF-8)."""
import os
from pathlib import Path

from app.security import DEFAULT_JWT_SECRET, validate_jwt_secret


class Settings:
    """Plain settings class using os.getenv - compatible with pydantic v2 and app/auth.py config."""

    # Server
    PROJECT_NAME: str = "BRYCEN BPO 3D"
    ENVIRONMENT: str = os.getenv("APP_ENV") or os.getenv("ENVIRONMENT", "development")
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))

    # Database - aligned with app/auth.py:26-35
    POSTGRES_SERVER: str = os.getenv("POSTGRES_SERVER", "localhost")
    POSTGRES_USER: str = os.getenv("POSTGRES_USER", "postgres")
    POSTGRES_PASSWORD: str = os.getenv("POSTGRES_PASSWORD", "postgres")
    POSTGRES_DB: str = os.getenv("POSTGRES_DB", "brycen")

    # Construct DATABASE_URL from components (matching app/auth.py default)
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        f"postgresql://{POSTGRES_USER}:{POSTGRES_PASSWORD}@{POSTGRES_SERVER}/{POSTGRES_DB}"
    )

    # Security - aligned with app/auth.py:26-30
    SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-secret-change-in-production")
    JWT_SECRET: str = validate_jwt_secret(
        ENVIRONMENT,
        os.getenv("JWT_SECRET", DEFAULT_JWT_SECRET),
    )
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
    REFRESH_TOKEN_EXPIRE_DAYS: int = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7"))
    BCRYPT_ROUNDS: int = int(os.getenv("BCRYPT_ROUNDS", "12"))

    # Paths
    BASE_DIR: Path = Path(__file__).parent.parent
    WORKSPACE_DIR: Path = Path(os.getenv("BRYCEN_BPO3D_HOME", "workspace"))
    DATA_DIR: Path = BASE_DIR / "data"

    # CORS - same-origin deployment: no cross-origin permission is emitted by
    # default; optional allowlist via BRYCEN_BPO3D_ALLOWED_ORIGINS (same env var
    # as the legacy origin gate, app/server.py:951-958).
    BACKEND_CORS_ORIGINS: list[str] = [
        value.strip()
        for value in os.getenv("BRYCEN_BPO3D_ALLOWED_ORIGINS", "").split(",")
        if value.strip()
    ]

    # Profiles (VN/MM)
    PROFILES: dict = {
        "VN": {
            "download_dest": "/data/downloads_vn",
            "cache_root": "/data/cache_vn"
        },
        "MM": {
            "download_dest": "/data/downloads_mm",
            "cache_root": "/data/cache_mm"
        }
    }


settings = Settings()
