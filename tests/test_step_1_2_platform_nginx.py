"""Docker/Nginx integration checks for step 1.2 (platform-api behind nginx).

Requires a scratch stack where nginx routes /api/auth/* and /api/platform/* to
the FastAPI platform-api service and everything else to the legacy app:
- BRYCEN_NGINX_TEST_URL   e.g. http://localhost
- BRYCEN_BPO3D_ADMIN_PASSWORD  admin password seeded by the stack
- optional BRYCEN_UI_GATE_ADMIN_USERNAME (default: admin)
"""
import json
import os
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

BASE_URL = os.environ.get("BRYCEN_NGINX_TEST_URL")
ADMIN_USERNAME = os.environ.get("BRYCEN_UI_GATE_ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.environ.get("BRYCEN_BPO3D_ADMIN_PASSWORD")

pytestmark = pytest.mark.skipif(
    not all([BASE_URL, ADMIN_PASSWORD]),
    reason=(
        "set BRYCEN_NGINX_TEST_URL and BRYCEN_BPO3D_ADMIN_PASSWORD to run "
        "Docker/Nginx platform-api routing checks"
    ),
)


def _request(path, method="GET", headers=None, data=None):
    request = Request(
        BASE_URL.rstrip("/") + path,
        data=data,
        headers=dict(headers or {}),
        method=method,
    )
    try:
        with urlopen(request, timeout=30) as response:
            return response.status, dict(response.headers), response.read()
    except HTTPError as error:
        return error.code, dict(error.headers), error.read()


def _json_body(status, body):
    try:
        return json.loads(body.decode("utf-8"))
    except Exception:
        pytest.fail(f"non-JSON body for HTTP {status}: {body[:120]!r}")


def _login(username=ADMIN_USERNAME, password=ADMIN_PASSWORD):
    status, _, body = _request(
        "/api/auth/login",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Origin": BASE_URL.rstrip("/"),
        },
        data=json.dumps({"username": username, "password": password}).encode("utf-8"),
    )
    return status, _json_body(status, body)


def test_nginx_health_and_platform_ui():
    status, headers, body = _request("/health")
    assert status == 200

    status, headers, body = _request("/platform/")
    assert status == 200
    assert headers.get("Content-Type", "").startswith("text/html")
    assert b"BRYCEN" in body


def test_platform_api_health_routed_through_nginx():
    status, _, body = _request("/api/platform/health")
    assert status == 200
    payload = _json_body(status, body)
    assert payload["status"] == "ok"
    assert payload["service"] == "platform-api"


def test_login_missing_fields_legacy_contract():
    status, _, body = _request(
        "/api/auth/login",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Origin": BASE_URL.rstrip("/"),
        },
        data=b"{}",
    )
    assert status == 400
    payload = _json_body(status, body)
    assert payload.get("error") == "Thiếu tên đăng nhập hoặc mật khẩu"
    assert "detail" not in payload


def test_login_wrong_password_legacy_contract():
    status, payload = _login(password="definitely-wrong-password")
    assert status == 401
    assert payload.get("error") == "Tên đăng nhập hoặc mật khẩu không đúng"
    assert "detail" not in payload


def test_post_rejects_cross_origin_through_nginx():
    """Legacy parity: POST with a foreign Origin must be 403 (app/server.py:1200-1201)."""
    status, _, body = _request(
        "/api/auth/login",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Origin": "http://evil.example",
        },
        data=json.dumps({"username": ADMIN_USERNAME, "password": "x"}).encode("utf-8"),
    )
    assert status == 403
    assert _json_body(status, body).get("error") == "Origin không hợp lệ"


def test_login_success_contract():
    status, payload = _login()
    assert status == 200
    assert payload.get("token_type") == "Bearer"
    assert payload.get("expires_in") == 3600
    assert payload.get("access_token") and payload.get("refresh_token")
    assert payload["user"]["username"] == ADMIN_USERNAME


def test_me_and_legacy_app_accept_fastapi_token():
    """Token issued by platform-api must be honored by the legacy tool API."""
    status, payload = _login()
    assert status == 200
    auth = {"Authorization": "Bearer " + payload["access_token"]}

    status, _, body = _request("/api/auth/me", headers=auth)
    assert status == 200
    assert _json_body(status, body)["user"]["username"] == ADMIN_USERNAME

    status, _, _ = _request("/api/preferences", headers=auth)
    assert status == 200


def test_refresh_rotates_and_rejects_old_token():
    status, payload = _login()
    assert status == 200
    old_refresh = payload["refresh_token"]

    status, _, body = _request(
        "/api/auth/refresh",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Origin": BASE_URL.rstrip("/"),
        },
        data=json.dumps({"refresh_token": old_refresh}).encode("utf-8"),
    )
    assert status == 200
    rotated = _json_body(status, body)
    assert rotated.get("access_token") and rotated.get("refresh_token")
    assert rotated["refresh_token"] != old_refresh

    # Old refresh token was revoked by the rotation.
    status, _, body = _request(
        "/api/auth/refresh",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Origin": BASE_URL.rstrip("/"),
        },
        data=json.dumps({"refresh_token": old_refresh}).encode("utf-8"),
    )
    assert status == 401


def test_logout_without_bearer_revokes_session():
    """Client logout (static/auth.js:103-106) sends no Authorization header."""
    status, payload = _login()
    assert status == 200
    access_token = payload["access_token"]

    status, _, body = _request(
        "/api/auth/logout",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Origin": BASE_URL.rstrip("/"),
        },
        data=json.dumps({"refresh_token": payload["refresh_token"]}).encode("utf-8"),
    )
    assert status == 200
    assert _json_body(status, body).get("ok") is True

    # Session revoked server-side: the old access token is no longer valid.
    status, _, _ = _request(
        "/api/auth/me", headers={"Authorization": "Bearer " + access_token}
    )
    assert status == 401
