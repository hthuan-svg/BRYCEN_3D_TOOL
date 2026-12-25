"""Step 1.4 tests: admin API — users (create/edit/lock/reset password/roles) + audit log.

Contract (step 1.4 + docs/DATABASE.md:451-452,644):
- No hard delete; lock = is_active=false via PATCH.
- Lock, password reset and role change revoke EVERY open user_sessions row in
  the same transaction (tool tokens included: a tool token is a user_sessions
  row checked against revoked_at, app/server.py:818-832).
- The last active admin cannot be locked or demoted (409).
- Every operation writes an audit_logs row; details never contain a password.

Part A runs DB-free (policy + route table). Part B needs BRYCEN_TEST_PG_URL
pointing at a scratch PostgreSQL server, same pattern as
tests/test_permission_matrix.py:267-298.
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
from fastapi.testclient import TestClient  # noqa: E402

from server.main import app  # noqa: E402
from server.permissions import (  # noqa: E402
    ENDPOINT_POLICY,
    PROJECT_ROLES,
    endpoint_allowed,
)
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

TEST_PASSWORD = secrets.token_urlsafe(18)
ADMIN_RESET_PASSWORD = "NewPass-" + secrets.token_urlsafe(12)

ADMIN_ROUTES = [
    ("GET", "/api/platform/users"),
    ("POST", "/api/platform/users"),
    ("PATCH", "/api/platform/users/{user_id}"),
    ("POST", "/api/platform/users/{user_id}/reset-password"),
    ("GET", "/api/platform/audit-logs"),
]


# ==================== Part A: policy & routes (DB-free) ====================

def test_policy_users_and_audit_admin_only():
    """Quản lý user/role, lock/reset mật khẩu, audit log: chỉ admin
    (docs/DATABASE.md:493 — ma trận quyền)."""
    for method, template in ADMIN_ROUTES:
        assert endpoint_allowed(method, template, {"admin"}), (method, template)
        for role in ("user",) + PROJECT_ROLES:
            assert not endpoint_allowed(method, template, {role}), (method, template, role)


def test_no_hard_delete_user_route():
    """Không xoá cứng user: không có route/policy DELETE cho users
    (docs/DATABASE.md:451)."""
    user_routes = [
        r for r in app.routes
        if getattr(r, "path", "").startswith("/api/platform/users")
    ]
    assert user_routes, "users routes phải tồn tại"
    assert all(
        "DELETE" not in getattr(r, "methods", set()) for r in user_routes
    )
    assert ("DELETE", "/api/platform/users/{user_id}") not in ENDPOINT_POLICY


# ==================== Part B: scratch PostgreSQL ====================

DB_NAME = "brycen_step14_admin"


def _admin_db_url(dbname: str) -> str:
    from urllib.parse import quote, urlsplit, urlunsplit

    parts = urlsplit(PG_ADMIN_URL)
    host = parts.hostname or "127.0.0.1"
    port = f":{parts.port}" if parts.port else ""
    user = quote(parts.username or "postgres", safe="")
    password = quote(parts.password or "", safe="")
    return urlunsplit((parts.scheme, f"{user}:{password}@{host}{port}", f"/{dbname}", parts.query, ""))


@pytest.fixture(scope="module")
def admin_db():
    """Scratch DB + migrations + 1 admin; redirects app.auth to it."""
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
        with app_auth.get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM roles WHERE name = %s", ("admin",))
                admin_role = str(cur.fetchone()["id"])
                cur.execute(
                    """
                    INSERT INTO users (username, email, password_hash, full_name, role_id, is_superuser)
                    VALUES ('admin', 'admin@scratch.local', %s, 'Admin', %s, TRUE)
                    RETURNING id
                    """,
                    (app_auth.hash_password(TEST_PASSWORD), admin_role),
                )
                admin_id = str(cur.fetchone()["id"])
                conn.commit()
        yield {"url": url, "admin_id": admin_id}
    finally:
        app_auth.DATABASE_URL = original_url


def _login(username: str, password: str = TEST_PASSWORD):
    return client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
        headers=SAME_ORIGIN,
    )


def _auth_headers(token: str) -> dict:
    # Method ghi trên /api/platform bắt buộc Origin (platform_guard → csrf_guard).
    return {"Authorization": f"Bearer {token}", **SAME_ORIGIN}


def _admin_headers():
    response = _login("admin")
    assert response.status_code == 200, response.text
    return _auth_headers(response.json()["access_token"])


def _uniq(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def _user_payload(username: str, role: str = "user", **overrides) -> dict:
    payload = {
        "username": username,
        "email": f"{username}@scratch.local",
        "password": "UserPass-" + secrets.token_urlsafe(12),
        "full_name": "User " + username,
        "role": role,
    }
    payload.update(overrides)
    return payload


def _create_user(headers: dict, username: str, role: str = "user", **overrides):
    payload = _user_payload(username, role, **overrides)
    # Ghi nhớ mật khẩu đã dùng lúc tạo (token_urlsafe sinh mới mỗi lần gọi).
    _USED_PASSWORDS[username] = payload["password"]
    return client.post(
        "/api/platform/users",
        json=payload,
        headers=headers,
    )


_USED_PASSWORDS: dict = {}


def _password_of(username: str) -> str:
    """Password đã dùng khi tạo user (test không hard-code mật khẩu)."""
    return _USED_PASSWORDS[username]


# ---- tạo user ----

def test_create_user_then_login(admin_db):
    headers = _admin_headers()
    username = _uniq("newuser")
    response = _create_user(headers, username)
    assert response.status_code == 200, response.text
    created = response.json()["user"]
    assert created["username"] == username
    assert created["role"] == "user"
    assert created["is_active"] is True
    assert "password" not in str(created)

    logged = _login(username, _password_of(username))
    assert logged.status_code == 200, logged.text
    assert logged.json()["user"]["username"] == username


def test_create_user_validation(admin_db):
    headers = _admin_headers()
    base = {"email": "ok@scratch.local", "password": "GoodPass-123", "role": "user"}
    bad_payloads = [
        {"username": "ab"},  # quá ngắn
        {"email": "khong-phai-email"},
        {"password": "ngan"},
        {"role": "khongton tai"},
    ]
    for bad in bad_payloads:
        payload = {**base, "username": _uniq("bad"), **bad}
        response = client.post("/api/platform/users", json=payload, headers=headers)
        assert response.status_code == 400, (bad, response.status_code, response.text)
        assert "error" in response.json()


def test_duplicate_username_or_email_conflict(admin_db):
    headers = _admin_headers()
    first = _create_user(headers, _uniq("dup"))
    assert first.status_code == 200, first.text
    created = first.json()["user"]

    dup_username = _create_user(headers, created["username"])
    assert dup_username.status_code == 409, dup_username.text

    dup_email = client.post(
        "/api/platform/users",
        json={
            "username": _uniq("dup2"),
            "email": created["email"],
            "password": "GoodPass-123",
        },
        headers=headers,
    )
    assert dup_email.status_code == 409, dup_email.text


def test_non_admin_gets_403_on_users_and_audit(admin_db):
    admin_headers = _admin_headers()
    username = _uniq("plain")
    created = _create_user(admin_headers, username)
    assert created.status_code == 200, created.text
    password = _password_of(username)
    logged = _login(username, password)
    user_headers = _auth_headers(logged.json()["access_token"])

    assert client.get("/api/platform/users", headers=user_headers).status_code == 403
    assert client.get("/api/platform/audit-logs", headers=user_headers).status_code == 403
    assert client.post(
        "/api/platform/users", json={"username": "x"}, headers=user_headers
    ).status_code == 403


def test_list_users_paginated(admin_db):
    headers = _admin_headers()
    username = _uniq("listed")
    assert _create_user(headers, username).status_code == 200
    response = client.get(
        "/api/platform/users", params={"limit": 1, "offset": 0}, headers=headers
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["limit"] == 1 and len(body["users"]) == 1
    assert body["total"] >= 2  # admin + user vừa tạo


# ---- khoá user & thu hồi phiên (test bắt buộc của bước) ----

def _open_user_session(admin_headers: dict, username: str):
    """Tạo user, đăng nhập, trả (user_id, access_token, refresh_token, password)."""
    created = _create_user(admin_headers, username)
    assert created.status_code == 200, created.text
    user_id = created.json()["user"]["id"]
    password = _password_of(username)
    logged = _login(username, password)
    assert logged.status_code == 200, logged.text
    data = logged.json()
    return user_id, data["access_token"], data["refresh_token"], password


def test_lock_user_rejects_open_sessions(admin_db):
    """Khoá user thì phiên đang mở bị từ chối (yêu cầu bước 1.4)."""
    headers = _admin_headers()
    user_id, access_token, refresh_token, _ = _open_user_session(
        headers, _uniq("lockme")
    )

    lock = client.patch(
        f"/api/platform/users/{user_id}", json={"is_active": False}, headers=headers
    )
    assert lock.status_code == 200, lock.text
    assert lock.json()["user"]["is_active"] is False

    # Mọi dòng phiên của user phải bị revoked trong cùng giao dịch.
    with app_auth.get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT revoked_at FROM user_sessions WHERE user_id = %s",
                (user_id,),
            )
            rows = cur.fetchall()
    assert rows, "user phải có ít nhất một phiên đang mở trước khi khoá"
    assert all(row["revoked_at"] is not None for row in rows)

    # Access token còn "đang mở" bị từ chối ở request kế tiếp.
    rejected = client.get(
        "/api/platform/projects", headers={"Authorization": f"Bearer {access_token}"}
    )
    assert rejected.status_code == 401, rejected.text

    # Refresh token cũng bị từ chối.
    refreshed = client.post(
        "/api/auth/refresh", json={"refresh_token": refresh_token}, headers=SAME_ORIGIN
    )
    assert refreshed.status_code == 401, refreshed.text


def test_locked_user_login_rejected_cleanly(admin_db):
    """User bị khoá đăng nhập lại nhận lỗi sạch (403), không phải 500."""
    headers = _admin_headers()
    username = _uniq("locked")
    user_id, _, _, password = _open_user_session(headers, username)
    assert client.patch(
        f"/api/platform/users/{user_id}", json={"is_active": False}, headers=headers
    ).status_code == 200
    response = _login(username, password)
    assert response.status_code == 403, response.text
    assert "error" in response.json()


def test_unlock_user_allows_login(admin_db):
    headers = _admin_headers()
    username = _uniq("unlock")
    created = _create_user(headers, username)
    user_id = created.json()["user"]["id"]
    password = _password_of(username)
    assert client.patch(
        f"/api/platform/users/{user_id}", json={"is_active": False}, headers=headers
    ).status_code == 200
    unlocked = client.patch(
        f"/api/platform/users/{user_id}", json={"is_active": True}, headers=headers
    )
    assert unlocked.status_code == 200, unlocked.text
    assert _login(username, password).status_code == 200


def test_delete_user_not_allowed(admin_db):
    headers = _admin_headers()
    user_id = _create_user(headers, _uniq("deleteme")).json()["user"]["id"]
    response = client.delete(f"/api/platform/users/{user_id}", headers=headers)
    assert response.status_code == 405, response.text


# ---- reset mật khẩu ----

def test_reset_password_revokes_and_rotates(admin_db):
    headers = _admin_headers()
    username = _uniq("resetme")
    user_id, access_token, _, old_password = _open_user_session(headers, username)

    reset = client.post(
        f"/api/platform/users/{user_id}/reset-password",
        json={"new_password": ADMIN_RESET_PASSWORD},
        headers=headers,
    )
    assert reset.status_code == 200, reset.text

    # Phiên đang mở bị thu hồi.
    with app_auth.get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT revoked_at FROM user_sessions WHERE user_id = %s", (user_id,)
            )
            assert all(row["revoked_at"] is not None for row in cur.fetchall())
    assert (
        client.get(
            "/api/platform/projects",
            headers={"Authorization": f"Bearer {access_token}"},
        ).status_code
        == 401
    )

    # Mật khẩu cũ không dùng được, mật khẩu mới đăng nhập được.
    assert _login(username, old_password).status_code == 401
    assert _login(username, ADMIN_RESET_PASSWORD).status_code == 200

    # Audit không chứa mật khẩu.
    logs = client.get(
        "/api/platform/audit-logs", params={"action": "user.reset_password"},
        headers=headers,
    ).json()["logs"]
    assert logs and logs[0]["resource_id"] == user_id
    assert ADMIN_RESET_PASSWORD not in str(logs[0]["details"])


# ---- đổi vai trò ----

def test_role_change_revokes_sessions_and_applies(admin_db):
    headers = _admin_headers()
    username = _uniq("roleme")
    user_id, access_token, _, password = _open_user_session(headers, username)

    changed = client.patch(
        f"/api/platform/users/{user_id}", json={"role": "viewer"}, headers=headers
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["user"]["role"] == "viewer"

    # Đổi vai trò thu hồi mọi phiên đang mở.
    with app_auth.get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT revoked_at FROM user_sessions WHERE user_id = %s", (user_id,)
            )
            assert all(row["revoked_at"] is not None for row in cur.fetchall())
    assert (
        client.get(
            "/api/platform/projects",
            headers={"Authorization": f"Bearer {access_token}"},
        ).status_code
        == 401
    )

    # Đăng nhập lại có vai trò mới.
    relogged = _login(username, password)
    assert relogged.status_code == 200
    me = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {relogged.json()['access_token']}"},
    )
    assert me.json()["user"]["role"] == "viewer"


# ---- không khoá admin cuối cùng ----

def test_cannot_lock_last_admin(admin_db):
    headers = _admin_headers()
    admin_id = admin_db["admin_id"]

    blocked = client.patch(
        f"/api/platform/users/{admin_id}", json={"is_active": False}, headers=headers
    )
    assert blocked.status_code == 409, blocked.text

    # Dữ liệu không đổi và phiên admin không bị thu hồi.
    with app_auth.get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT is_active FROM users WHERE id = %s", (admin_id,))
            assert cur.fetchone()["is_active"] is True
    assert client.get("/api/platform/users", headers=headers).status_code == 200


def test_cannot_demote_last_admin(admin_db):
    headers = _admin_headers()
    admin_id = admin_db["admin_id"]
    blocked = client.patch(
        f"/api/platform/users/{admin_id}", json={"role": "user"}, headers=headers
    )
    assert blocked.status_code == 409, blocked.text
    with app_auth.get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT r.name AS role FROM users u
                LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = %s
                """,
                (admin_id,),
            )
            assert cur.fetchone()["role"] == "admin"


def test_second_admin_can_be_locked(admin_db):
    headers = _admin_headers()
    admin2_name = _uniq("admin2")
    created = _create_user(headers, admin2_name, role="admin")
    assert created.status_code == 200, created.text
    admin2_id = created.json()["user"]["id"]
    password = _password_of(admin2_name)
    logged = _login(admin2_name, password)
    admin2_token = logged.json()["access_token"]

    lock = client.patch(
        f"/api/platform/users/{admin2_id}", json={"is_active": False}, headers=headers
    )
    assert lock.status_code == 200, lock.text
    assert (
        client.get(
            "/api/platform/projects",
            headers={"Authorization": f"Bearer {admin2_token}"},
        ).status_code
        == 401
    )


# ---- audit log ----

def test_audit_logs_written_for_every_operation(admin_db):
    headers = _admin_headers()
    username = _uniq("audited")
    created = _create_user(headers, username)
    user_id = created.json()["user"]["id"]
    client.patch(
        f"/api/platform/users/{user_id}", json={"is_active": False}, headers=headers
    )
    client.patch(
        f"/api/platform/users/{user_id}", json={"is_active": True}, headers=headers
    )
    client.post(
        f"/api/platform/users/{user_id}/reset-password",
        json={"new_password": ADMIN_RESET_PASSWORD},
        headers=headers,
    )

    logs = client.get(
        "/api/platform/audit-logs",
        params={"user_id": user_id, "limit": 50},
        headers=headers,
    ).json()
    actions = [log["action"] for log in logs["logs"]]
    assert actions == [
        "user.reset_password", "user.unlock", "user.lock", "user.create"
    ]
    assert all(log["resource_type"] == "user" for log in logs["logs"])
    assert ADMIN_RESET_PASSWORD not in str(logs["logs"])
    assert logs["total"] == 4


def test_audit_log_action_filter(admin_db):
    headers = _admin_headers()
    assert _create_user(headers, _uniq("filtered")).status_code == 200
    response = client.get(
        "/api/platform/audit-logs",
        params={"action": "user.create", "limit": 200},
        headers=headers,
    )
    body = response.json()
    assert body["logs"], "phải có ít nhất một bản ghi user.create"
    assert all(log["action"] == "user.create" for log in body["logs"])
