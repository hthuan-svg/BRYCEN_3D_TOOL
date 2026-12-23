"""Security tests for the configured-root /api/browse endpoint."""
import json
import os
import socket
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import pytest

TESTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS_DIR))
from fixtures.server import server_fixture


def find_test_port():
    for port in range(18770, 18870):
        with socket.socket() as probe:
            try:
                probe.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError("No available test server port")


@pytest.fixture(scope="module")
def server():
    with server_fixture(port=find_test_port()) as instance:
        yield instance


@pytest.fixture
def auth_roles(monkeypatch, server):
    import app.server as server_module

    identities = {
        "admin-token": {"user_id": 1, "role": "admin", "is_superuser": False},
        "superuser-token": {"user_id": 3, "role": "user", "is_superuser": True},
        "user-token": {"user_id": 2, "role": "user", "is_superuser": False},
    }

    def fake_require_auth(handler):
        authorization = handler.headers.get("Authorization", "")
        return identities.get(authorization.removeprefix("Bearer "))

    monkeypatch.setattr(server_module, "require_auth", fake_require_auth)
    return server_module


def request(server, method, path, token=None):
    headers = {"Origin": server["url"]} if method == "POST" else {}
    body = None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if method == "POST":
        headers["Content-Type"] = "application/json"
        body = json.dumps({"path": path}).encode("utf-8")
        path = "/api/browse"
    elif path:
        path = "/api/browse?" + urlencode({"path": path})
    else:
        path = "/api/browse"

    req = Request(server["url"] + path, data=body, headers=headers, method=method)
    try:
        with urlopen(req, timeout=5) as response:
            return response.status, json.loads(response.read())
    except HTTPError as error:
        return error.code, json.loads(error.read())


@pytest.mark.parametrize("method", ["GET", "POST"])
def test_browse_requires_authentication(server, method):
    status, body = request(server, method, "")
    assert status == 401, body


@pytest.mark.parametrize("method", ["GET", "POST"])
def test_browse_requires_admin(server, auth_roles, tmp_path, monkeypatch, method):
    allowed_root = tmp_path / "allowed"
    allowed_root.mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, _ = request(server, method, str(allowed_root), token="user-token")

    assert status == 403


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.skipif(os.name == "nt", reason="Browse is intentionally disabled on native Windows")
def test_admin_can_list_directories_inside_configured_root(
    server, auth_roles, tmp_path, monkeypatch, method
):
    allowed_root = tmp_path / "allowed"
    child = allowed_root / "scene"
    child.mkdir(parents=True)
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, body = request(server, method, str(allowed_root), token="admin-token")

    assert status == 200
    assert body["directories"] == [{"name": "scene", "path": str(child)}]


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.parametrize(
    "requested_path",
    [
        "../",
        "child/../../outside",
        "child/invalid:name",
    ],
)
@pytest.mark.skipif(os.name == "nt", reason="Browse is intentionally disabled on native Windows")
def test_browse_rejects_parent_traversal(
    server, auth_roles, tmp_path, monkeypatch, method, requested_path
):
    allowed_root = tmp_path / "allowed"
    allowed_root.mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, _ = request(
        server, method, requested_path, token="admin-token"
    )

    assert status == 400


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.skipif(os.name == "nt", reason="Browse is intentionally disabled on native Windows")
def test_browse_rejects_absolute_path_outside_root(
    server, auth_roles, tmp_path, monkeypatch, method
):
    allowed_root = tmp_path / "allowed"
    outside = tmp_path / "outside"
    allowed_root.mkdir()
    outside.mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, _ = request(server, method, str(outside), token="admin-token")

    assert status == 400


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.skipif(os.name == "nt", reason="Browse is intentionally disabled on native Windows")
def test_browse_rejects_symlink_that_escapes_root(
    server, auth_roles, tmp_path, monkeypatch, method
):
    allowed_root = tmp_path / "allowed"
    outside = tmp_path / "outside"
    allowed_root.mkdir()
    outside.mkdir()
    (outside / "secret.txt").touch()
    link = allowed_root / "escape"
    try:
        link.symlink_to(outside, target_is_directory=True)
    except (OSError, NotImplementedError) as error:
        pytest.skip(f"Symlink creation unavailable: {error}")
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, _ = request(server, method, str(link), token="admin-token")

    assert status == 400


def test_browse_rejects_windows_absolute_path_on_linux(
    server, auth_roles, tmp_path, monkeypatch
):
    if os.name != "posix":
        pytest.skip("This case targets POSIX path handling")
    allowed_root = tmp_path / "allowed"
    allowed_root.mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, _ = request(
        server, "GET", r"C:\outside\folder", token="admin-token"
    )

    assert status == 400


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.skipif(os.name == "nt", reason="Browse is intentionally disabled on native Windows")
def test_browse_rejects_very_long_path(
    server, auth_roles, tmp_path, monkeypatch, method
):
    allowed_root = tmp_path / "allowed"
    allowed_root.mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, _ = request(server, method, "x" * 5000, token="admin-token")

    assert status == 400


@pytest.mark.parametrize("method", ["GET", "POST"])
def test_browse_fails_closed_when_no_roots_are_configured(
    server, auth_roles, monkeypatch, method
):
    monkeypatch.delenv("BRYCEN_BPO3D_BROWSE_ROOTS", raising=False)

    status, _ = request(server, method, "", token="admin-token")

    assert status == 403


@pytest.mark.skipif(os.name != "nt", reason="Native Windows fail-closed behavior")
def test_browse_fails_closed_on_native_windows(server, auth_roles, tmp_path, monkeypatch):
    allowed_root = tmp_path / "allowed"
    allowed_root.mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    status, _ = request(server, "GET", str(allowed_root), token="admin-token")

    assert status == 403


@pytest.mark.skipif(os.name == "nt", reason="POSIX directory-handle behavior")
def test_listing_stays_anchored_if_root_path_is_replaced_after_open(
    tmp_path, monkeypatch
):
    import folder_picker

    allowed_root = tmp_path / "allowed"
    moved_root = tmp_path / "moved"
    outside_root = tmp_path / "outside"
    allowed_root.mkdir()
    outside_root.mkdir()
    (allowed_root / "inside").mkdir()
    (outside_root / "outside-secret").mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))

    real_scandir = os.scandir
    replaced = False

    def swap_root_then_scan(directory):
        nonlocal replaced
        if not replaced:
            replaced = True
            allowed_root.rename(moved_root)
            allowed_root.symlink_to(outside_root, target_is_directory=True)
        return real_scandir(directory)

    monkeypatch.setattr(folder_picker.os, "scandir", swap_root_then_scan)

    result = folder_picker.list_subdirectories(str(allowed_root))

    assert [item["name"] for item in result] == ["inside"]


@pytest.mark.parametrize("method", ["GET", "POST"])
@pytest.mark.skipif(os.name == "nt", reason="Browse is intentionally disabled on native Windows")
def test_browse_returns_controlled_error_if_directory_listing_fails(
    server, auth_roles, monkeypatch, tmp_path, method
):
    allowed_root = tmp_path / "allowed"
    allowed_root.mkdir()
    monkeypatch.setenv("BRYCEN_BPO3D_BROWSE_ROOTS", str(allowed_root))
    import folder_picker

    def fail_listing(path=""):
        raise OSError("filesystem changed during listing")

    monkeypatch.setattr(folder_picker, "list_subdirectories", fail_listing)

    status, body = request(server, method, str(allowed_root), token="admin-token")

    assert status == 400
    assert body["error"] == "Không thể đọc thư mục"

