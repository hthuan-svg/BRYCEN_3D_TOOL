"""Step 1.2 tests: platform-api (FastAPI) parallel to legacy + nginx routing.

Covers:
- nginx.conf routes /api/auth/*, /api/platform/*, /platform/* to platform-api;
  everything else still goes to the legacy app backend.
- docker-compose.yml defines the platform-api service with aligned DB/port/health.
- Dockerfile ships the server package.
- FastAPI contract parity with the legacy auth handlers (error shapes, logout
  without Bearer, POST /api/auth/me, single token issuer via app.auth).

DB-free only: DB-backed flows are covered by tests/test_step_1_2_platform_nginx.py
(Docker scratch) so this module never needs PostgreSQL.
"""
import os
import secrets
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

# Compose/nginx configuration is plain text / YAML: no external deps needed.
NGINX_CONF = (ROOT / "nginx.conf").read_text(encoding="utf-8")
COMPOSE = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
DOCKERFILE = (ROOT / "Dockerfile").read_text(encoding="utf-8")


# ==================== nginx routing ====================

def _location_body(location: str) -> str:
    """Return the body of the nginx `location <location> { ... }` block.
    Brace-depth aware so nested `if (...) { ... }` blocks don't truncate it."""
    for marker in (f"location {location} ", f"location {location}{{"):
        idx = NGINX_CONF.find(marker)
        if idx != -1:
            break
    else:
        pytest.fail(f"location {location} not found in nginx.conf")
    open_brace = NGINX_CONF.find("{", idx + len(marker))
    depth = 0
    for i in range(open_brace, len(NGINX_CONF)):
        if NGINX_CONF[i] == "{":
            depth += 1
        elif NGINX_CONF[i] == "}":
            depth -= 1
            if depth == 0:
                return NGINX_CONF[open_brace + 1:i]
    return NGINX_CONF[open_brace + 1:]


def test_nginx_defines_platform_api_upstream():
    assert "upstream platform_api" in NGINX_CONF
    assert "server platform-api:8000" in NGINX_CONF


@pytest.mark.parametrize(
    "location",
    ["/api/auth/", "/api/auth/login", "/api/platform/", "/platform/"],
)
def test_nginx_routes_platform_paths_to_fastapi(location):
    assert "proxy_pass http://platform_api;" in _location_body(location)


@pytest.mark.parametrize(
    "location",
    ["/api/", "/", "/ws/"],
)
def test_nginx_keeps_legacy_backend_for_tool_traffic(location):
    assert "proxy_pass http://app_backend;" in _location_body(location)


def test_nginx_login_rate_limit_kept_on_new_route():
    assert "limit_req zone=login" in _location_body("/api/auth/login")


# ==================== docker-compose service ====================

def test_compose_defines_platform_api_service():
    import yaml

    config = yaml.safe_load(COMPOSE)
    services = config.get("services", {})
    assert "platform-api" in services
    service = services["platform-api"]
    env = service.get("environment", [])
    env_text = "\n".join(env)
    # DB must point at the compose db host like the legacy app does
    # (docker-compose.yml app service DATABASE_URL).
    assert "DATABASE_URL=postgresql://app:" in env_text
    assert "@db:5432/brycen" in env_text
    # Single token issuer: same secrets as the legacy app container.
    assert "JWT_SECRET=${JWT_SECRET}" in env_text
    assert "SECRET_KEY=${SECRET_KEY}" in env_text
    # Healthcheck aligned with the FastAPI /health endpoint.
    healthcheck = service.get("healthcheck", {})
    assert "/health" in " ".join(healthcheck.get("test", []))
    # Wait for legacy app health so migration 002 (deploy/entrypoint.sh)
    # has completed before the platform API serves auth.
    depends_on = service.get("depends_on", {})
    assert depends_on.get("app", {}).get("condition") == "service_healthy"
    assert depends_on.get("db", {}).get("condition") == "service_healthy"
    # No host port mapping: platform-api stays internal behind nginx.
    assert not service.get("ports")


def test_compose_platform_api_runs_uvicorn_not_legacy_entrypoint():
    # Dockerfile ENTRYPOINT (brycen-entrypoint) execs the legacy server, so the
    # platform service must override the entrypoint with uvicorn.
    import yaml

    config = yaml.safe_load(COMPOSE)
    service = config["services"]["platform-api"]
    entrypoint = service.get("entrypoint") or []
    entrypoint_text = " ".join(entrypoint) if isinstance(entrypoint, list) else str(entrypoint)
    assert "uvicorn" in entrypoint_text
    assert "server.main:app" in entrypoint_text


def test_compose_nginx_depends_on_platform_api():
    import yaml

    config = yaml.safe_load(COMPOSE)
    nginx = config["services"]["nginx-proxy"]
    depends = nginx.get("depends_on", [])
    if isinstance(depends, dict):
        assert "platform-api" in depends
    else:
        assert "platform-api" in depends


def test_dockerfile_copies_server_package():
    assert "COPY server/ ./server/" in DOCKERFILE


def test_platform_static_index_exists():
    index = ROOT / "server" / "platform_static" / "index.html"
    assert index.is_file()
    content = index.read_text(encoding="utf-8")
    assert "BRYCEN" in content


# ==================== FastAPI app (DB-free contract parity) ====================

# server/config.py and app/auth.py capture env at import time; set dev-safe
# values BEFORE importing server.main. The dummy secret is generated per run
# and is not a real credential.
os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("JWT_SECRET", secrets.token_urlsafe(32))
os.environ.setdefault("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/brycen")

httpx = pytest.importorskip("httpx")
from fastapi.testclient import TestClient  # noqa: E402

from server.main import app  # noqa: E402
import app.auth as app_auth  # noqa: E402
import server.routers.auth as fastapi_auth  # noqa: E402

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_platform_health_endpoint():
    response = client.get("/api/platform/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "platform-api"


def test_platform_ui_served():
    response = client.get("/platform/")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")


SAME_ORIGIN = {"Origin": "http://testserver"}  # TestClient default Host: testserver


def test_error_bodies_use_legacy_error_shape():
    """Legacy returns {"error": ...}; FastAPI default is {"detail": ...}.
    POSTs must carry a same-origin Origin header (app/server.py:1200-1201)."""
    response = client.post("/api/auth/login", json={}, headers=SAME_ORIGIN)
    assert response.status_code == 400
    body = response.json()
    assert body.get("error") == "Thiếu tên đăng nhập hoặc mật khẩu"
    assert "detail" not in body


def test_refresh_missing_token_contract():
    response = client.post("/api/auth/refresh", json={}, headers=SAME_ORIGIN)
    assert response.status_code == 400
    body = response.json()
    assert body.get("error") == "Thiếu refresh token"
    assert "detail" not in body


def test_get_me_without_token_matches_legacy_401():
    """Legacy GET has no origin check (app/server.py:999-1054) but requires auth."""
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    body = response.json()
    assert body.get("error") == "Yêu cầu xác thực"
    assert body.get("code") == "AUTH_REQUIRED"


def test_post_me_without_origin_matches_legacy_403():
    """Legacy enforces the origin check on every POST (app/server.py:1200-1201)."""
    response = client.post("/api/auth/me")
    assert response.status_code == 403
    body = response.json()
    assert body.get("error") == "Origin không hợp lệ"


def test_post_me_without_token_matches_legacy_401():
    response = client.post("/api/auth/me", headers=SAME_ORIGIN)
    assert response.status_code == 401
    body = response.json()
    assert body.get("error") == "Yêu cầu xác thực"
    assert body.get("code") == "AUTH_REQUIRED"


def test_post_rejects_cross_origin():
    """Origin not same-origin and not allowlisted must be rejected (app/server.py:941-967)."""
    response = client.post(
        "/api/auth/login", json={}, headers={"Origin": "http://evil.example"}
    )
    assert response.status_code == 403
    body = response.json()
    assert body.get("error") == "Origin không hợp lệ"


def test_post_login_null_origin_rejected():
    """Legacy treats Origin 'null' as invalid (app/server.py:945-946)."""
    response = client.post("/api/auth/login", json={}, headers={"Origin": "null"})
    assert response.status_code == 403
    assert response.json().get("error") == "Origin không hợp lệ"


def test_logout_without_bearer_matches_legacy():
    """Legacy logout needs no Bearer (app/server.py:1267-1292): it revokes by
    the refresh token in the body and always answers 200."""
    response = client.post("/api/auth/logout", json={}, headers=SAME_ORIGIN)
    assert response.status_code == 200
    body = response.json()
    assert body.get("ok") is True


def test_single_token_issuer_reuses_app_auth():
    """Tokens must be issued by the exact app/auth functions (one issuer)."""
    assert fastapi_auth.create_access_token is app_auth.create_access_token
    assert fastapi_auth.create_refresh_token is app_auth.create_refresh_token
    assert fastapi_auth.authenticate_user is app_auth.authenticate_user
    assert fastapi_auth.decode_token is app_auth.decode_token
