"""Step 1.3 tests: permission matrix (docs/DATABASE.md §3.4) + platform cookie/CSRF.

Part A runs DB-free (constants, policy, tool-token gate, cookie flags).
Part B needs BRYCEN_TEST_PG_URL pointing at a scratch PostgreSQL server,
same pattern as tests/test_step_1_1_migrations.py:21-25, and covers the
endpoint × role table including "user A không thấy project của B" (IDOR).
"""
import os
import secrets
import sys
import uuid
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

# server/config.py and app/auth.py capture env at import time; set dev-safe
# values BEFORE importing server.main. The dummy secret is generated per run
# and is not a real credential.
os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("JWT_SECRET", secrets.token_urlsafe(32))
os.environ.setdefault("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/brycen")

PG_ADMIN_URL = os.environ.get("BRYCEN_TEST_PG_URL")

httpx = pytest.importorskip("httpx")  # noqa: E402
from fastapi import HTTPException, Response  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from server.main import app  # noqa: E402
from server.permissions import (  # noqa: E402
    ENDPOINT_POLICY,
    PROJECT_ROLES,
    PUBLIC_PLATFORM_ENDPOINTS,
    ROLE_PERMISSIONS,
    effective_roles,
    endpoint_allowed,
)
from server.routers.auth import clear_platform_cookie, set_platform_cookie  # noqa: E402
from server.routers.platform import csrf_guard  # noqa: E402
import app.auth as app_auth  # noqa: E402

# TestClient hard-codes client host "testclient", which is not a valid INET
# for user_sessions.ip_address; wrap the app to present a real one (test-only).
class _ValidClientHost:
    def __init__(self, asgi_app):
        self.asgi_app = asgi_app

    async def __call__(self, scope, receive, send):
        if scope.get("type") == "http":
            scope["client"] = ("127.0.0.1", 50000)
        await self.asgi_app(scope, receive, send)


client = TestClient(_ValidClientHost(app))
SAME_ORIGIN = {"Origin": "http://testserver"}  # TestClient default Host: testserver

ALL_ACCOUNT_ROLES = ["admin", "project_manager", "annotator", "reviewer", "viewer"]


# ==================== Part A: constants & policy (DB-free) ====================

def test_matrix_admin_only_rules():
    """User/role management, storage connections, global models: admin only."""
    for resource in ("users", "storage", "models"):
        assert "manage" in ROLE_PERMISSIONS["admin"][resource]
        for role in PROJECT_ROLES:
            assert resource not in ROLE_PERMISSIONS[role]


def test_matrix_read_open_to_all_roles():
    """Reading projects/tasks/jobs is open to every role (scope applies at the
    endpoint, DATABASE.md:495)."""
    for role in ("admin",) + PROJECT_ROLES:
        assert "read" in ROLE_PERMISSIONS[role]["projects"]
        assert "read" in ROLE_PERMISSIONS[role]["tasks"]
        assert "read" in ROLE_PERMISSIONS[role]["jobs"]


def test_matrix_annotator_writes_only_assigned_annotations():
    assert ROLE_PERMISSIONS["annotator"]["annotations"] == frozenset(
        {"read", "write:assigned"}
    )
    # Reviewer đọc annotation gốc nhưng không sửa (DATABASE.md:483)
    assert ROLE_PERMISSIONS["reviewer"]["annotations"] == frozenset({"read"})
    # Viewer chỉ đọc (DATABASE.md:484)
    assert ROLE_PERMISSIONS["viewer"]["annotations"] == frozenset({"read"})


def test_matrix_reviewer_writes_reviews_and_cannot_self_approve():
    assert ROLE_PERMISSIONS["reviewer"]["reviews"] == frozenset({"read", "write"})
    assert "approve:not_self" in ROLE_PERMISSIONS["reviewer"]["jobs"]
    assert "approve" not in ROLE_PERMISSIONS["annotator"]["jobs"]


def test_matrix_viewer_cannot_open_tool():
    """viewer mở tool bị 403 hoàn toàn ở G1 (DATABASE.md:484,502)."""
    assert "tool" not in ROLE_PERMISSIONS["viewer"]
    for role in ("admin", "project_manager", "annotator", "reviewer"):
        assert "open_readonly" in ROLE_PERMISSIONS[role]["tool"]


def test_matrix_intervene_only_admin_and_project_manager():
    for role in ("admin", "project_manager"):
        assert "intervene" in ROLE_PERMISSIONS[role]["jobs"]
    for role in ("annotator", "reviewer", "viewer"):
        assert "intervene" not in ROLE_PERMISSIONS[role].get("jobs", frozenset())


def test_matrix_import_export_admin_and_project_manager_only():
    for role in ("admin", "project_manager"):
        assert "write" in ROLE_PERMISSIONS[role]["imports"]
        assert "write" in ROLE_PERMISSIONS[role]["exports"]
    for role in ("annotator", "reviewer", "viewer"):
        assert "imports" not in ROLE_PERMISSIONS[role]
        assert "exports" not in ROLE_PERMISSIONS[role]


def test_matrix_user_global_role_has_no_direct_power():
    """Vai trò toàn cục 'user' không tự có quyền project nào (DATABASE.md:471)."""
    assert ROLE_PERMISSIONS["user"] == {}


def test_effective_roles_combines_global_and_project_role():
    assert effective_roles(is_admin=True, project_role=None) == {"admin"}
    assert effective_roles(is_admin=False, project_role=None) == {"user"}
    assert effective_roles(is_admin=False, project_role="annotator") == {
        "user",
        "annotator",
    }


def test_policy_unknown_route_template_denied():
    """Fail-closed: route chưa khai báo trong ENDPOINT_POLICY bị từ chối."""
    assert (
        endpoint_allowed("DELETE", "/api/platform/nonexistent", {"admin"}) is False
    )


def test_policy_method_role_not_listed_denied():
    assert (
        endpoint_allowed("GET", "/api/platform/projects", {"viewer"}) is True
    )
    assert (
        endpoint_allowed("POST", "/api/platform/projects", {"admin"}) is False
    )
    assert (
        endpoint_allowed("GET", "/api/platform/projects/{project_id}", {"user"})
        is True
    )


def test_endpoint_policy_covers_all_platform_routes():
    """Mọi route /api/platform phải nằm trong ENDPOINT_POLICY hoặc danh sách
    public — thêm endpoint mới mà quên khai báo sẽ đỏ ngay (DATABASE.md:489)."""
    covered = set(ENDPOINT_POLICY) | set(PUBLIC_PLATFORM_ENDPOINTS)
    for route in app.routes:
        path = getattr(route, "path", "")
        if not path.startswith("/api/platform"):
            continue
        for method in getattr(route, "methods", ()):  # HEAD mirrors GET
            if method == "HEAD":
                continue
            assert (method, path) in covered, f"{method} {path} thiếu ENDPOINT_POLICY"


def test_tool_scope_token_rejected_on_platform_api():
    """Token tool (scope=tool) không gọi được /api/platform/* — bị chặn trước
    khi chạm DB (ARCHITECTURE.md:310)."""
    token = app_auth.create_access_token(
        str(uuid.uuid4()), "tooluser", "user", {}, False, scope="tool"
    )
    response = client.get(
        "/api/platform/projects", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 403
    assert "error" in response.json()


def test_platform_projects_require_auth():
    response = client.get("/api/platform/projects")
    assert response.status_code == 401
    body = response.json()
    assert body["error"] == "Yêu cầu xác thực"
    assert body["code"] == "AUTH_REQUIRED"


def _request(method: str, headers=None):
    from starlette.requests import Request

    scope = {
        "type": "http",
        "method": method,
        "headers": [
            (k.lower().encode(), v.encode()) for k, v in (headers or {}).items()
        ],
        "path": "/api/platform/projects",
        "raw_path": b"/api/platform/projects",
        "scheme": "http",
        "server": ("testserver", 80),
        "query_string": b"",
    }
    return Request(scope)


def test_csrf_guard_blocks_post_without_origin():
    with pytest.raises(HTTPException) as exc:
        csrf_guard(_request("POST"))
    assert exc.value.status_code == 403
    assert "Origin" in str(exc.value.detail)


def test_csrf_guard_allows_get_without_origin():
    assert csrf_guard(_request("GET")) is None


def test_csrf_guard_blocks_post_cross_origin():
    with pytest.raises(HTTPException) as exc:
        csrf_guard(_request("POST", {"Origin": "http://evil.example"}))
    assert exc.value.status_code == 403


def test_platform_cookie_flags_httponly_strict():
    response = Response()
    set_platform_cookie(response, "token-value", secure=False)
    header = response.headers["set-cookie"]
    assert header.startswith("platform_session=token-value")
    assert "HttpOnly" in header
    assert "SameSite=strict" in header
    assert "Path=/" in header
    assert "Secure" not in header


def test_platform_cookie_secure_flag_when_https():
    response = Response()
    set_platform_cookie(response, "t", secure=True)
    assert "Secure" in response.headers["set-cookie"]


def test_clear_platform_cookie_expires_it():
    response = Response()
    clear_platform_cookie(response)
    header = response.headers["set-cookie"]
    assert "platform_session=" in header
    assert "Max-Age=0" in header or "expires=Thu, 01 Jan 1970" in header


# ==================== Part B: endpoint × role table (scratch PostgreSQL) ====================

DB_NAME = "brycen_step13_matrix"
TEST_PASSWORD = secrets.token_urlsafe(18)


def _admin_db_url(dbname: str) -> str:
    from urllib.parse import quote, urlsplit, urlunsplit

    parts = urlsplit(PG_ADMIN_URL)
    host = parts.hostname or "127.0.0.1"
    port = f":{parts.port}" if parts.port else ""
    user = quote(parts.username or "postgres", safe="")
    password = quote(parts.password or "", safe="")
    return urlunsplit((parts.scheme, f"{user}:{password}@{host}{port}", f"/{dbname}", parts.query, ""))


@pytest.fixture(scope="session")
def matrix_db():
    """Scratch DB + migrations + seed users/projects; redirects app.auth to it."""
    if not PG_ADMIN_URL:
        pytest.skip("set BRYCEN_TEST_PG_URL to a scratch PostgreSQL server")
    import psycopg2
    from app import migration_runner as mr

    conn = psycopg2.connect(PG_ADMIN_URL)
    conn.autocommit = True
    try:
        with conn.cursor() as cur:
            cur.execute(f'DROP DATABASE IF EXISTS "{DB_NAME}"')
            cur.execute(f'CREATE DATABASE "{DB_NAME}"')
    finally:
        conn.close()

    url = _admin_db_url(DB_NAME)
    mr.apply_migrations(
        url,
        migrations_dir=ROOT / "migrations",
        backup_dir=Path(os.environ.get("BRYCEN_TEST_TMP", ".")),
        pg_dump_command="pg_dump-must-not-be-needed-on-empty-db",
        app_password=None,
    )

    original_url = app_auth.DATABASE_URL
    app_auth.DATABASE_URL = url
    try:
        yield _seed(app_auth)
    finally:
        app_auth.DATABASE_URL = original_url


def _seed(app):
    """Seed 1 admin + 5 users and 2 projects; returns account/project lookup."""
    with app.get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM roles WHERE name = %s", ("admin",))
            admin_role = cur.fetchone()["id"]
            cur.execute("SELECT id FROM roles WHERE name = %s", ("user",))
            user_role = cur.fetchone()["id"]

            accounts = {}
            for username, role_id, superuser in [
                ("admin", admin_role, True),
                ("user_a", user_role, False),
                ("user_b", user_role, False),
                ("user_rev", user_role, False),
                ("user_view", user_role, False),
                ("user_none", user_role, False),
            ]:
                cur.execute(
                    """
                    INSERT INTO users (username, email, password_hash, role_id, is_superuser)
                    VALUES (%s, %s, %s, %s, %s)
                    ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash
                    RETURNING id
                    """,
                    (
                        username,
                        f"{username}@scratch.local",
                        app.hash_password(TEST_PASSWORD),
                        role_id,
                        superuser,
                    ),
                )
                accounts[username] = str(cur.fetchone()["id"])

            cur.execute(
                """
                INSERT INTO projects (name, description, dimension, annotation_type, created_by)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id
                """,
                ("Project A (của A)", None, "3d", "bb", accounts["user_b"]),
            )
            project_p1 = str(cur.fetchone()["id"])
            cur.execute(
                """
                INSERT INTO projects (name, description, dimension, annotation_type, created_by)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id
                """,
                ("Project B (của B)", None, "3d", "bb", accounts["user_b"]),
            )
            project_p2 = str(cur.fetchone()["id"])

            for project_id, user_id, role in [
                (project_p1, accounts["user_a"], "annotator"),
                (project_p1, accounts["user_rev"], "reviewer"),
                (project_p1, accounts["user_view"], "viewer"),
                (project_p2, accounts["user_b"], "project_manager"),
            ]:
                cur.execute(
                    """
                    INSERT INTO project_members (project_id, user_id, project_role)
                    VALUES (%s, %s, %s)
                    """,
                    (project_id, user_id, role),
                )
            conn.commit()

    return {
        "accounts": accounts,
        "p1": project_p1,
        "p2": project_p2,
        "visible": {
            # Ma trận đọc: dữ liệu lọc theo membership (DATABASE.md:495)
            "admin": {project_p1, project_p2},
            "user_a": {project_p1},
            "user_rev": {project_p1},
            "user_view": {project_p1},
            "user_b": {project_p2},
            "user_none": set(),
        },
    }


def _login(username: str):
    response = client.post(
        "/api/auth/login",
        json={"username": username, "password": TEST_PASSWORD},
        headers=SAME_ORIGIN,
    )
    assert response.status_code == 200, response.text
    return response


def test_login_sets_httponly_strict_cookie(matrix_db):
    response = _login("user_a")
    cookies = response.headers.get_list("set-cookie")
    session = next(c for c in cookies if c.startswith("platform_session="))
    assert "HttpOnly" in session
    assert "SameSite=strict" in session
    assert "Path=/" in session


def test_platform_api_accepts_cookie_without_bearer(matrix_db):
    """Nền tảng xác thực bằng cookie HttpOnly; không cần token trong JS."""
    response = _login("user_a")
    assert response.status_code == 200
    visible = matrix_db["visible"]["user_a"]
    list_response = client.get("/api/platform/projects")  # cookie được TestClient giữ
    assert list_response.status_code == 200
    ids = {p["id"] for p in list_response.json()["projects"]}
    assert ids == visible


def test_list_projects_endpoint_by_role(matrix_db):
    """Bảng endpoint × vai trò: GET /api/platform/projects lọc theo membership."""
    data = matrix_db
    for username, expected in data["visible"].items():
        response = _login(username)
        token = response.json()["access_token"]
        listed = client.get(
            "/api/platform/projects", headers={"Authorization": f"Bearer {token}"}
        )
        assert listed.status_code == 200, (username, listed.text)
        ids = {p["id"] for p in listed.json()["projects"]}
        assert ids == expected, username


def test_detail_project_endpoint_by_role(matrix_db):
    """Bảng endpoint × vai trò: GET /api/platform/projects/{id}.
    Non-member nhận 404 (không lộ project tồn tại) — IDOR."""
    data = matrix_db
    for username, visible in data["visible"].items():
        response = _login(username)
        token = response.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        for project_id in (data["p1"], data["p2"]):
            detail = client.get(
                f"/api/platform/projects/{project_id}", headers=headers
            )
            if project_id in visible:
                assert detail.status_code == 200, (username, project_id)
                assert detail.json()["project"]["id"] == project_id
            else:
                assert detail.status_code == 404, (username, project_id)


def test_user_a_cannot_see_project_of_user_b(matrix_db):
    """Yêu cầu của bước 1.3: user A không thấy project của B — cả list lẫn detail."""
    data = matrix_db
    response = _login("user_a")
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    listed = client.get("/api/platform/projects", headers=headers)
    ids = {p["id"] for p in listed.json()["projects"]}
    assert data["p2"] not in ids
    detail = client.get(f"/api/platform/projects/{data['p2']}", headers=headers)
    assert detail.status_code == 404


def test_detail_unknown_project_404_for_admin_too(matrix_db):
    response = _login("admin")
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    detail = client.get(f"/api/platform/projects/{uuid.uuid4()}", headers=headers)
    assert detail.status_code == 404


def test_tool_scope_token_of_real_user_rejected(matrix_db):
    """Token scope=tool của user thật cũng không gọi được API nền tảng."""
    data = matrix_db
    user_id = data["accounts"]["user_a"]
    token = app_auth.create_access_token(user_id, "user_a", "user", {}, False, scope="tool")
    listed = client.get(
        "/api/platform/projects", headers={"Authorization": f"Bearer {token}"}
    )
    assert listed.status_code == 403


def test_refresh_sets_new_platform_cookie(matrix_db):
    response = _login("user_none")
    old_refresh = response.json()["refresh_token"]
    rotated = client.post(
        "/api/auth/refresh",
        json={"refresh_token": old_refresh},
        headers=SAME_ORIGIN,
    )
    assert rotated.status_code == 200
    cookies = rotated.headers.get_list("set-cookie")
    assert any(c.startswith("platform_session=") for c in cookies)


def test_logout_clears_platform_cookie(matrix_db):
    response = _login("user_none")
    refresh_token = response.json()["refresh_token"]
    out = client.post(
        "/api/auth/logout",
        json={"refresh_token": refresh_token},
        headers=SAME_ORIGIN,
    )
    assert out.status_code == 200
    cookies = out.headers.get_list("set-cookie")
    cleared = next((c for c in cookies if c.startswith("platform_session=")), None)
    assert cleared is not None
    assert "Max-Age=0" in cleared or "expires=Thu, 01 Jan 1970" in cleared
