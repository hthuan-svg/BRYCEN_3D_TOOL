"""Docker/Nginx integration checks for protected uploads (Range + Content-Type)."""
import hashlib
import json
import os
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / "app"))

BASE_URL = os.environ.get("BRYCEN_NGINX_TEST_URL")
ADMIN_USERNAME = os.environ.get("BRYCEN_UI_GATE_ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.environ.get("BRYCEN_BPO3D_ADMIN_PASSWORD")
JWT_SECRET = os.environ.get("JWT_SECRET")
UPLOAD_KEY = os.environ.get("BRYCEN_UPLOAD_TEST_FILE")
HOST_PATH = os.environ.get("BRYCEN_UPLOAD_TEST_HOST_PATH")

pytestmark = pytest.mark.skipif(
    not all([BASE_URL, ADMIN_PASSWORD, JWT_SECRET, UPLOAD_KEY]),
    reason=(
        "set BRYCEN_NGINX_TEST_URL, BRYCEN_BPO3D_ADMIN_PASSWORD, JWT_SECRET and "
        "BRYCEN_UPLOAD_TEST_FILE to run Docker/Nginx upload checks"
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


def _admin_session():
    payload = json.dumps(
        {"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD}
    ).encode("utf-8")
    status, _, body = _request(
        "/api/auth/login",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Origin": BASE_URL.rstrip("/"),
        },
        data=payload,
    )
    assert status == 200, f"admin login failed with HTTP {status}"
    return json.loads(body)


def _mint_token(user_id):
    from upload_access import create_download_token

    return create_download_token(UPLOAD_KEY, user_id, secret=JWT_SECRET)


def _encoded_key():
    return quote(UPLOAD_KEY, safe="/")


def test_direct_upload_paths_are_not_publicly_served():
    encoded = _encoded_key()
    for path in (f"/uploads/{encoded}", f"/_internal_uploads/{encoded}"):
        status, _, _ = _request(path)
        assert status == 404


def test_upload_api_requires_authentication_through_nginx():
    session = _admin_session()
    token = _mint_token(session["user"]["id"])

    status, _, _ = _request(f"/api/uploads/{token}")

    assert status == 401


def test_logged_in_user_downloads_large_frame_with_range_and_content_type():
    session = _admin_session()
    token = _mint_token(session["user"]["id"])
    auth_headers = {"Authorization": f"Bearer {session['access_token']}"}
    endpoint = f"/api/uploads/{token}"

    status, headers, full_body = _request(endpoint, headers=auth_headers)
    assert status == 200
    assert headers.get("Content-Type", "").startswith("application/octet-stream")
    assert "Cache-Control" in headers
    assert "private" in headers.get("Cache-Control", "").lower()
    assert "no-store" in headers.get("Cache-Control", "").lower()
    assert 6 * 1024 * 1024 <= len(full_body) <= 15 * 1024 * 1024
    assert headers.get("Accept-Ranges") == "bytes"
    if HOST_PATH:
        expected = Path(HOST_PATH).read_bytes()
        assert hashlib.sha256(full_body).digest() == hashlib.sha256(expected).digest()

    range_start = 1024 * 1024
    range_end = range_start + 4095
    status, headers, partial_body = _request(
        endpoint,
        headers={**auth_headers, "Range": f"bytes={range_start}-{range_end}"},
    )
    assert status == 206
    assert headers.get("Content-Type", "").startswith("application/octet-stream")
    assert headers.get("Content-Range") == (
        f"bytes {range_start}-{range_end}/{len(full_body)}"
    )
    assert partial_body == full_body[range_start:range_end + 1]

    tail_start = len(full_body) - 256
    status, headers, tail_body = _request(
        endpoint,
        headers={**auth_headers, "Range": f"bytes={tail_start}-"},
    )
    assert status == 206
    assert headers.get("Content-Range") == (
        f"bytes {tail_start}-{len(full_body) - 1}/{len(full_body)}"
    )
    assert tail_body == full_body[tail_start:]
