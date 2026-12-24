"""Security tests for G0.7/S5: authenticated upload delivery via Nginx."""
import base64
import json
import os
import re
import socket
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest
import yaml

PROJECT_ROOT = Path(__file__).resolve().parents[1]
TESTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / "app"))
sys.path.insert(0, str(TESTS_DIR))
from fixtures.server import server_fixture


def find_test_port():
    for port in range(38770, 38870):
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
def upload_access():
    import upload_access as module
    return module


IDENTITIES = {
    "admin-token": {
        "user_id": "admin-1",
        "username": "admin",
        "role": "admin",
        "permissions": {"all": True},
        "is_superuser": False,
    },
    "superuser-token": {
        "user_id": "root-1",
        "username": "root",
        "role": "custom",
        "permissions": {},
        "is_superuser": True,
    },
    "manager-token": {
        "user_id": "manager-1",
        "username": "manager",
        "role": "manager",
        "permissions": {"read": ["*"], "write": ["projects"]},
        "is_superuser": False,
    },
    "annotator-token": {
        "user_id": "user-1",
        "username": "annotator",
        "role": "annotator",
        "permissions": {
            "read": ["scenes", "annotations", "ontology"],
            "write": ["annotations", "reviews"],
            "delete": ["own_annotations"],
        },
        "is_superuser": False,
    },
    "viewer-token": {
        "user_id": "user-2",
        "username": "viewer",
        "role": "viewer",
        "permissions": {"read": ["scenes", "annotations", "ontology", "reports"]},
        "is_superuser": False,
    },
    "no-read-token": {
        "user_id": "user-3",
        "username": "no-read",
        "role": "custom",
        "permissions": {"read": ["annotations"], "write": []},
        "is_superuser": False,
    },
}


@pytest.fixture
def fake_auth(monkeypatch, server):
    import app.server as server_module

    def fake_require_auth(handler):
        authorization = handler.headers.get("Authorization", "")
        token = authorization.removeprefix("Bearer ")
        return IDENTITIES.get(token)

    monkeypatch.setattr(server_module, "require_auth", fake_require_auth)
    return server_module


def request(server, path, auth_token=None, headers=None):
    request_headers = dict(headers or {})
    if auth_token:
        request_headers["Authorization"] = f"Bearer {auth_token}"
    req = Request(server["url"] + path, headers=request_headers)
    try:
        with urlopen(req, timeout=10) as response:
            return response.status, dict(response.headers), response.read()
    except HTTPError as error:
        return error.code, dict(error.headers), error.read()


def _write_frame(root, relative_path="dataset/frame_0001.pcd", size=8 * 1024 * 1024):
    target = root / relative_path
    target.parent.mkdir(parents=True, exist_ok=True)
    data = (bytes(range(256)) * ((size // 256) + 1))[:size]
    target.write_bytes(data)
    return target, data


def _location_blocks(config_text):
    blocks = []
    for match in re.finditer(r"location\s+([^{]+)\{", config_text):
        depth = 1
        index = match.end()
        while index < len(config_text) and depth:
            if config_text[index] == "{":
                depth += 1
            elif config_text[index] == "}":
                depth -= 1
            index += 1
        blocks.append((match.group(1).strip(), config_text[match.end():index - 1]))
    return blocks


# ---------------------------------------------------------------------------
# Token/crypto and path resolution unit checks
# ---------------------------------------------------------------------------


def test_token_is_opaque_random_and_not_derived_from_path(tmp_path, upload_access):
    root = tmp_path / "uploads"
    root.mkdir()
    file_path = root / "dataset" / "frame_0001.pcd"
    file_path.parent.mkdir(parents=True)
    file_path.write_bytes(b"frame-bytes")
    secret = os.urandom(32)

    token_a = upload_access.create_download_token(
        "dataset/frame_0001.pcd", "user-1", secret=secret
    )
    token_b = upload_access.create_download_token(
        "dataset/frame_0001.pcd", "user-1", secret=secret
    )

    assert token_a != token_b
    assert "dataset" not in token_a
    assert "frame_0001" not in token_a
    decoded = base64.urlsafe_b64decode(token_a + "=" * (-len(token_a) % 4))
    assert b"dataset" not in decoded
    assert b"frame_0001" not in decoded

    user = {"user_id": "user-1", "permissions": {"read": ["scenes"]}}
    target = upload_access.resolve_download_request(
        token_a, user, secret=secret, upload_root=root
    )
    assert target.accel_path == "/_internal_uploads/dataset/frame_0001.pcd"
    assert target.content_type == "application/octet-stream"
    assert target.size == len(b"frame-bytes")


def test_token_rejects_tampering_expiry_and_wrong_user(tmp_path, upload_access):
    root = tmp_path / "uploads"
    root.mkdir()
    file_path = root / "dataset" / "frame_0001.pcd"
    file_path.parent.mkdir(parents=True)
    file_path.write_bytes(b"frame-bytes")
    secret = os.urandom(32)
    owner = {"user_id": "user-1", "permissions": {"read": ["scenes"]}}
    other = {"user_id": "user-2", "permissions": {"read": ["scenes"]}}
    token = upload_access.create_download_token(
        "dataset/frame_0001.pcd", "user-1", secret=secret, now=1000, ttl_seconds=10
    )

    tampered = token[:-1] + ("A" if token[-1] != "A" else "B")
    with pytest.raises(upload_access.UploadAccessError) as error:
        upload_access.resolve_download_request(
            tampered, owner, secret=secret, now=1005, upload_root=root
        )
    assert error.value.status_code == 404

    with pytest.raises(upload_access.UploadAccessError) as error:
        upload_access.resolve_download_request(
            token, owner, secret=secret, now=1010, upload_root=root
        )
    assert error.value.status_code == 404

    with pytest.raises(upload_access.UploadAccessError) as error:
        upload_access.resolve_download_request(
            token, other, secret=secret, now=1005, upload_root=root
        )
    assert error.value.status_code == 403


def test_scene_read_permission_matrix(upload_access):
    has_scene_read = upload_access.has_scene_read_permission
    assert has_scene_read(IDENTITIES["admin-token"])
    assert has_scene_read(IDENTITIES["superuser-token"])
    assert has_scene_read(IDENTITIES["manager-token"])
    assert has_scene_read(IDENTITIES["annotator-token"])
    assert has_scene_read(IDENTITIES["viewer-token"])
    assert not has_scene_read(IDENTITIES["no-read-token"])
    assert not has_scene_read({"permissions": "invalid"})
    assert not has_scene_read(None)


@pytest.mark.parametrize(
    "storage_key",
    [
        "../outside.pcd",
        "dataset/../../outside.pcd",
        "/etc/passwd",
        "dataset\\frame_0001.pcd",
        "dataset//frame_0001.pcd",
        "./dataset/frame_0001.pcd",
        "dataset/./frame_0001.pcd",
        "",
    ],
)
def test_storage_key_validation_rejects_traversal_and_absolute_paths(
    tmp_path, upload_access, storage_key
):
    root = tmp_path / "uploads"
    dataset = root / "dataset"
    dataset.mkdir(parents=True)
    (dataset / "frame_0001.pcd").write_bytes(b"ok")
    (tmp_path / "outside.pcd").write_bytes(b"outside")
    secret = os.urandom(32)
    token = upload_access.create_download_token(storage_key, "user-1", secret=secret)
    owner = {"user_id": "user-1", "permissions": {"read": ["scenes"]}}

    with pytest.raises(upload_access.UploadAccessError) as error:
        upload_access.resolve_download_request(
            token, owner, secret=secret, upload_root=root
        )
    assert error.value.status_code == 404


def test_symlink_escaping_upload_root_is_rejected(tmp_path, upload_access):
    root = tmp_path / "uploads"
    root.mkdir()
    outside = tmp_path / "outside.pcd"
    outside.write_bytes(b"outside")
    link = root / "dataset" / "escape.pcd"
    link.parent.mkdir()
    try:
        os.symlink(outside, link)
    except (OSError, NotImplementedError):
        pytest.skip("symlink creation unavailable on this platform")
    secret = os.urandom(32)
    token = upload_access.create_download_token(
        "dataset/escape.pcd", "user-1", secret=secret
    )
    owner = {"user_id": "user-1", "permissions": {"read": ["scenes"]}}

    with pytest.raises(upload_access.UploadAccessError) as error:
        upload_access.resolve_download_request(
            token, owner, secret=secret, upload_root=root
        )
    assert error.value.status_code == 404


# ---------------------------------------------------------------------------
# Legacy app route checks
# ---------------------------------------------------------------------------


def test_upload_api_requires_authentication(
    server, upload_access, tmp_path, monkeypatch
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root)
    token = upload_access.create_download_token("dataset/frame_0001.pcd", "user-1")

    status, _, _ = request(server, f"/api/uploads/{token}")

    assert status == 401


def test_direct_uploads_path_is_not_served_by_app(server, tmp_path, monkeypatch):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root)

    status, _, body = request(server, "/uploads/dataset/frame_0001.pcd")

    assert status == 404
    assert b"frame" not in body


def test_authenticated_user_gets_private_accel_redirect_for_large_frame(
    server, fake_auth, upload_access, tmp_path, monkeypatch
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _, data = _write_frame(root, size=8 * 1024 * 1024)
    token = upload_access.create_download_token("dataset/frame_0001.pcd", "user-1")

    status, headers, body = request(
        server, f"/api/uploads/{token}", auth_token="annotator-token"
    )

    assert status == 200
    assert headers.get("X-Accel-Redirect") == (
        "/_internal_uploads/dataset/frame_0001.pcd"
    )
    assert headers.get("Content-Type", "").startswith("application/octet-stream")
    assert headers.get("Cache-Control") == "private, no-store"
    assert headers.get("X-Content-Type-Options") == "nosniff"
    assert body == b""
    assert len(data) == 8 * 1024 * 1024


def test_accel_redirect_percent_encodes_path_segments(
    server, fake_auth, upload_access, tmp_path, monkeypatch
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root, "dataset/frame 0001#.pcd", size=128)
    token = upload_access.create_download_token(
        "dataset/frame 0001#.pcd", "user-1"
    )

    status, headers, _ = request(
        server, f"/api/uploads/{token}", auth_token="annotator-token"
    )

    assert status == 200
    assert headers.get("X-Accel-Redirect") == (
        "/_internal_uploads/dataset/frame%200001%23.pcd"
    )


def test_upload_token_cannot_be_reused_by_another_user(
    server, fake_auth, upload_access, tmp_path, monkeypatch
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root)
    token = upload_access.create_download_token("dataset/frame_0001.pcd", "user-1")

    status, _, _ = request(
        server, f"/api/uploads/{token}", auth_token="viewer-token"
    )

    assert status == 403


def test_upload_requires_scene_read_permission(
    server, fake_auth, upload_access, tmp_path, monkeypatch
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root)
    token = upload_access.create_download_token("dataset/frame_0001.pcd", "user-3")

    status, _, _ = request(
        server, f"/api/uploads/{token}", auth_token="no-read-token"
    )

    assert status == 403


@pytest.mark.parametrize(
    "auth_token",
    [
        "admin-token",
        "superuser-token",
        "manager-token",
        "annotator-token",
        "viewer-token",
    ],
)
def test_roles_with_scene_read_can_download(
    server, fake_auth, upload_access, tmp_path, monkeypatch, auth_token
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root)
    user_id = IDENTITIES[auth_token]["user_id"]
    token = upload_access.create_download_token("dataset/frame_0001.pcd", user_id)

    status, headers, _ = request(
        server, f"/api/uploads/{token}", auth_token=auth_token
    )

    assert status == 200
    assert headers.get("X-Accel-Redirect") == (
        "/_internal_uploads/dataset/frame_0001.pcd"
    )


@pytest.mark.parametrize("storage_key", ["dataset/missing.pcd", "../outside.pcd"])
def test_invalid_or_missing_targets_return_404(
    server, fake_auth, upload_access, tmp_path, monkeypatch, storage_key
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    root.mkdir()
    (tmp_path / "outside.pcd").write_bytes(b"outside")
    token = upload_access.create_download_token(storage_key, "user-1")

    status, _, _ = request(
        server, f"/api/uploads/{token}", auth_token="annotator-token"
    )

    assert status == 404


def test_expired_and_malformed_tokens_return_404(
    server, fake_auth, upload_access, tmp_path, monkeypatch
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root)
    expired = upload_access.create_download_token(
        "dataset/frame_0001.pcd", "user-1", ttl_seconds=-1
    )

    for token in (expired, "not-a-valid-token"):
        status, _, _ = request(
            server, f"/api/uploads/{token}", auth_token="annotator-token"
        )
        assert status == 404


@pytest.mark.parametrize(
    ("filename", "expected_type"),
    [
        ("dataset/frame.pcd", "application/octet-stream"),
        ("dataset/frame.bin", "application/octet-stream"),
        ("dataset/meta.json", "application/json"),
        ("dataset/preview.png", "image/png"),
    ],
)
def test_content_type_mapping(
    server, fake_auth, upload_access, tmp_path, monkeypatch, filename, expected_type
):
    root = tmp_path / "uploads"
    monkeypatch.setenv("BRYCEN_BPO3D_UPLOADS_ROOT", str(root))
    _write_frame(root, filename, size=64)
    token = upload_access.create_download_token(filename, "user-1")

    status, headers, _ = request(
        server, f"/api/uploads/{token}", auth_token="annotator-token"
    )

    assert status == 200
    assert headers.get("Content-Type", "").startswith(expected_type)


# ---------------------------------------------------------------------------
# Nginx and Compose configuration checks
# ---------------------------------------------------------------------------


def test_nginx_blocks_direct_uploads_and_only_serves_internal_location():
    config_text = (PROJECT_ROOT / "nginx.conf").read_text(encoding="utf-8")
    blocks = _location_blocks(config_text)

    internal_blocks = [
        (location, body)
        for location, body in blocks
        if "/_internal_uploads/" in location
    ]
    assert len(internal_blocks) == 1
    location, body = internal_blocks[0]
    assert "internal;" in body
    assert "alias /app/uploads/;" in body
    assert location == "^~ /_internal_uploads/"

    public_blocks = [
        (location, body)
        for location, body in blocks
        if re.search(r"(^|\s)/uploads/?($|\s)", location)
    ]
    assert public_blocks, "nginx must explicitly deny /uploads requests"
    for _, body in public_blocks:
        assert "return 404;" in body
        assert "alias" not in body
        assert "proxy_pass" not in body

    alias_blocks = [
        (location, body)
        for location, body in blocks
        if "alias /app/uploads/" in body
    ]
    assert len(alias_blocks) == 1
    assert "internal;" in alias_blocks[0][1]


def test_compose_mounts_uploads_read_only_into_nginx():
    compose = yaml.safe_load(
        (PROJECT_ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    )
    services = compose["services"]
    assert "./uploads:/app/uploads:ro" in services["nginx-proxy"]["volumes"]
    assert "./uploads:/app/uploads" in services["app"]["volumes"]
