"""Access control for files under the uploads directory (G0.7/S5).

The application resolves an opaque, user-bound token to a validated path under
the uploads root and answers with X-Accel-Redirect. Nginx then serves the file
from an internal location with Range and Content-Type handling.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import mimetypes
import os
import re
import time
import urllib.parse
from dataclasses import dataclass
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

try:
    from app.security import DEFAULT_JWT_SECRET
except ImportError:  # when app/ is directly on sys.path (legacy entrypoint)
    from security import DEFAULT_JWT_SECRET


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_TTL_SECONDS = 600
MAX_TOKEN_LENGTH = 4096
MAX_STORAGE_KEY_LENGTH = 1024
_TOKEN_RE = re.compile(r"[A-Za-z0-9_-]+")
_AAD = b"brycen-bpo-3d:upload-download:v1"
_KEY_DOMAIN = b"brycen-bpo-3d:upload-token-key:v1\x00"
_TOKEN_VERSION = 1

MIME_BY_SUFFIX = {
    ".pcd": "application/octet-stream",
    ".bin": "application/octet-stream",
    ".ply": "application/octet-stream",
    ".las": "application/octet-stream",
    ".laz": "application/octet-stream",
    ".npy": "application/octet-stream",
    ".npz": "application/octet-stream",
    ".json": "application/json",
    ".txt": "text/plain; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
}


class UploadAccessError(Exception):
    """Controlled error returned by upload download resolution."""

    def __init__(self, status_code: int, message: str, code: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.code = code


@dataclass(frozen=True)
class UploadTarget:
    accel_path: str
    content_type: str
    size: int


def _derive_key(secret=None) -> bytes:
    if secret is None:
        secret = os.environ.get("JWT_SECRET", DEFAULT_JWT_SECRET)
    if isinstance(secret, str):
        secret = secret.encode("utf-8")
    if not isinstance(secret, (bytes, bytearray)) or not secret:
        raise ValueError("upload token secret is not configured")
    return hashlib.sha256(_KEY_DOMAIN + bytes(secret)).digest()


def create_download_token(
    storage_key: str,
    user_id,
    *,
    ttl_seconds: int = DEFAULT_TTL_SECONDS,
    secret=None,
    now=None,
) -> str:
    """Create an opaque, encrypted token bound to a storage key and user."""
    if not isinstance(storage_key, str):
        raise ValueError("storage_key must be a string")
    issued_at = time.time() if now is None else now
    payload = {
        "v": _TOKEN_VERSION,
        "k": storage_key,
        "u": str(user_id),
        "exp": int(issued_at) + int(ttl_seconds),
    }
    plaintext = json.dumps(
        payload, ensure_ascii=False, separators=(",", ":")
    ).encode("utf-8")
    nonce = os.urandom(12)
    ciphertext = AESGCM(_derive_key(secret)).encrypt(nonce, plaintext, _AAD)
    token = base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")
    return token.rstrip("=")


def _decode_token(token, secret=None):
    if not isinstance(token, str) or not token or len(token) > MAX_TOKEN_LENGTH:
        return None
    if not _TOKEN_RE.fullmatch(token):
        return None
    try:
        raw = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))
    except (binascii.Error, ValueError):
        return None
    if base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=") != token:
        return None
    if len(raw) < 12 + 16 + 1:
        return None
    nonce, ciphertext = raw[:12], raw[12:]
    try:
        plaintext = AESGCM(_derive_key(secret)).decrypt(nonce, ciphertext, _AAD)
        payload = json.loads(plaintext.decode("utf-8"))
    except (InvalidTag, ValueError, UnicodeDecodeError, OSError):
        return None
    if not isinstance(payload, dict):
        return None
    if payload.get("v") != _TOKEN_VERSION:
        return None
    if not isinstance(payload.get("k"), str):
        return None
    if not isinstance(payload.get("u"), str):
        return None
    expires_at = payload.get("exp")
    if not isinstance(expires_at, int) or isinstance(expires_at, bool):
        return None
    return payload


def has_scene_read_permission(user_info) -> bool:
    """Match auth.has_permission(user, 'scenes', 'read') for handler identities."""
    if not isinstance(user_info, dict):
        return False
    if user_info.get("is_superuser") is True:
        return True
    permissions = user_info.get("permissions")
    if not isinstance(permissions, dict):
        return False
    if permissions.get("all") is True:
        return True

    resource_perms = permissions.get("scenes")
    if isinstance(resource_perms, (list, tuple, set, frozenset)):
        if "read" in resource_perms or "*" in resource_perms:
            return True

    global_read = permissions.get("read")
    if isinstance(global_read, (list, tuple, set, frozenset)):
        if "scenes" in global_read or "*" in global_read:
            return True
    return False


def _default_upload_root() -> Path:
    configured = os.environ.get("BRYCEN_BPO3D_UPLOADS_ROOT")
    if configured:
        return Path(configured).resolve()
    return (PROJECT_ROOT / "uploads").resolve()


def _resolve_storage_path(storage_key, upload_root):
    if not isinstance(storage_key, str) or not storage_key:
        return None
    if len(storage_key) > MAX_STORAGE_KEY_LENGTH:
        return None
    if "\x00" in storage_key or "\\" in storage_key:
        return None
    if storage_key.startswith("/") or re.match(r"^[A-Za-z]:", storage_key):
        return None
    if any(ord(char) < 32 or ord(char) == 127 for char in storage_key):
        return None
    parts = storage_key.split("/")
    if any(part in ("", ".", "..") for part in parts):
        return None

    try:
        root = Path(upload_root).resolve()
        candidate = (root / Path(*parts)).resolve(strict=True)
        candidate.relative_to(root)
    except (OSError, RuntimeError, ValueError):
        return None
    if candidate == root or not candidate.is_file():
        return None
    return candidate


def content_type_for(filename: str) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix in MIME_BY_SUFFIX:
        return MIME_BY_SUFFIX[suffix]
    guessed, _ = mimetypes.guess_type(filename)
    return guessed or "application/octet-stream"


def resolve_download_request(
    token,
    user_info,
    *,
    secret=None,
    now=None,
    upload_root=None,
) -> UploadTarget:
    """Validate token, user, permission and path; return X-Accel target info."""
    payload = _decode_token(token, secret=secret)
    if payload is None:
        raise UploadAccessError(
            404, "Không tìm thấy file", "UPLOAD_NOT_FOUND"
        )

    current_time = time.time() if now is None else now
    if current_time >= payload["exp"]:
        raise UploadAccessError(
            404, "Không tìm thấy file", "UPLOAD_NOT_FOUND"
        )

    current_user_id = user_info.get("user_id") if isinstance(user_info, dict) else None
    if payload["u"] != str(current_user_id):
        raise UploadAccessError(
            403, "Không có quyền truy cập", "FORBIDDEN"
        )
    if not has_scene_read_permission(user_info):
        raise UploadAccessError(
            403, "Không có quyền truy cập", "FORBIDDEN"
        )

    root = Path(upload_root) if upload_root is not None else _default_upload_root()
    storage_key = payload["k"]
    path = _resolve_storage_path(storage_key, root)
    if path is None:
        raise UploadAccessError(
            404, "Không tìm thấy file", "UPLOAD_NOT_FOUND"
        )
    try:
        size = path.stat().st_size
    except OSError:
        raise UploadAccessError(
            404, "Không tìm thấy file", "UPLOAD_NOT_FOUND"
        ) from None
    accel_path = "/_internal_uploads/" + urllib.parse.quote(storage_key, safe="/")
    return UploadTarget(
        accel_path=accel_path,
        content_type=content_type_for(path.name),
        size=size,
    )
