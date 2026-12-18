"""Shared security configuration checks."""

DEFAULT_JWT_SECRET = "dev-secret-change-in-production"


def validate_jwt_secret(environment: str | None, jwt_secret: str | None) -> str:
    """Return the configured JWT secret or fail fast for unsafe production config."""
    environment_name = (environment or "development").strip().lower()
    secret = jwt_secret or ""

    if environment_name == "production" and (
        not secret.strip() or secret == DEFAULT_JWT_SECRET
    ):
        raise RuntimeError(
            "JWT_SECRET must be set to a non-default value when APP_ENV=production"
        )

    return secret
