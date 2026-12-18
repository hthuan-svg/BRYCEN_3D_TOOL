"""Regression tests for production JWT secret enforcement and log hygiene."""

import asyncio
import os
import subprocess
import sys
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[1]
RUNTIME_MODULES = ("app.auth", "server.config")
DEFAULT_JWT_SECRET = "dev-secret-change-in-production"


def run_python(
    code: str, **environment: str | None
) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    for key, value in environment.items():
        if value is None:
            env.pop(key, None)
        else:
            env[key] = value
    env["PYTHONPATH"] = str(ROOT)
    return subprocess.run(
        [sys.executable, "-c", code],
        cwd=ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


@pytest.mark.parametrize("module", RUNTIME_MODULES)
@pytest.mark.parametrize("jwt_secret", (None, DEFAULT_JWT_SECRET))
def test_production_rejects_missing_or_default_jwt_secret(module, jwt_secret):
    result = run_python(
        f"import {module}",
        APP_ENV="production",
        JWT_SECRET=jwt_secret,
    )

    assert result.returncode != 0
    output = result.stdout + result.stderr
    assert "JWT_SECRET" in output
    assert "production" in output.lower()


@pytest.mark.parametrize("module", RUNTIME_MODULES)
def test_production_accepts_explicit_jwt_secret(module):
    result = run_python(
        f"import {module}",
        APP_ENV="production",
        JWT_SECRET="test-only-production-secret",
    )

    assert result.returncode == 0, result.stderr


def test_server_startup_log_does_not_contain_database_url_or_password():
    code = """
import asyncio
from server.main import lifespan

async def main():
    async with lifespan(None):
        pass

asyncio.run(main())
"""
    result = run_python(
        code,
        APP_ENV="production",
        JWT_SECRET="test-only-production-secret",
        DATABASE_URL="postgresql://postgres:db-log-secret@db/brycen",
    )

    assert result.returncode == 0, result.stderr
    assert "db-log-secret" not in result.stdout
    assert "postgresql://" not in result.stdout
    assert "Database:" not in result.stdout
