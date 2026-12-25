"""Platform management API (Track B).

Bước 1.2: health probe để kiểm chứng nginx tách route sang platform-api.
Bước 1.3: nền tảng phân quyền (docs/DATABASE.md §3.4, docs/ARCHITECTURE.md §7):
- platform_guard: Origin/CSRF cho method không an toàn, xác thực Bearer hoặc
  cookie platform_session, chặn token scope=tool trước khi chạm DB, rồi tra
  ENDPOINT_POLICY (fail-closed) theo vai trò hiệu lực.
- GET /api/platform/projects và /{project_id}: đọc theo membership (chống
  IDOR); non-member nhận 404 để không lộ project tồn tại (docs/DATABASE.md:489).
Các endpoint quản trị thật (Tasks, Jobs, Models, Analytics) thuộc các bước sau.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials

from app.auth import decode_token, get_db_connection
from server.permissions import effective_roles, endpoint_allowed
from server.routers.auth import (
    PLATFORM_COOKIE_NAME,
    _auth_required,
    _origin_allowed,
    get_current_user,
)

router = APIRouter(prefix="/api/platform", tags=["platform"])

# Legacy applies the same-origin gate to every unsafe method (app/server.py:941-967,
# 1200-1201). GET/HEAD/OPTIONS are exempt: SameSite=Strict cookies are never
# attached to cross-site requests, so reading cannot be CSRFed.
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


def csrf_guard(request: Request) -> None:
    """Origin/CSRF gate for unsafe methods (same policy as legacy POSTs)."""
    if request.method in SAFE_METHODS:
        return
    if not _origin_allowed(request):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Origin không hợp lệ"
        )


def _request_token(request: Request) -> str | None:
    """Bearer token first (tool/API clients), platform cookie second (UI)."""
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        if token:
            return token
    return request.cookies.get(PLATFORM_COOKIE_NAME)


def _is_admin(user: dict) -> bool:
    return bool(user.get("is_superuser")) or user.get("role") == "admin"


async def platform_guard(request: Request) -> dict:
    """Authentication + CSRF + endpoint policy for /api/platform endpoints.

    Token scope=tool is rejected before any DB access (docs/ARCHITECTURE.md:314).
    """
    csrf_guard(request)

    token = _request_token(request)
    if not token:
        raise _auth_required()

    try:
        payload = decode_token(token)
    except Exception:
        raise _auth_required()

    if payload.get("scope") == "tool":
        # Tool tokens chỉ đi qua allowlist adapter, không gọi API nền tảng.
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token công cụ không được phép gọi API nền tảng",
        )

    # Reuse the legacy-parity verification (revocation + active user).
    user = await get_current_user(
        request, HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
    )

    route = request.scope.get("route")
    template = getattr(route, "path", None) or request.url.path
    # HEAD mirrors GET (starlette adds it to every GET route); policy is declared
    # per GET template.
    method = "GET" if request.method == "HEAD" else request.method
    roles = effective_roles(_is_admin(user), None)
    if not endpoint_allowed(method, template, roles):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Không có quyền truy cập tài nguyên này",
        )
    return user


_PROJECT_COLUMNS = """
    p.id, p.name, p.description, p.dimension, p.annotation_type,
    p.created_by, p.created_at, p.updated_at
"""


@router.get("/health")
async def platform_health():
    """Health probe used to verify the nginx routing split (G1.2)."""
    return {"status": "ok", "service": "platform-api"}


@router.get("/projects")
async def list_projects(current_user: dict = Depends(platform_guard)):
    """Admin thấy mọi project; user khác chỉ project có membership
    (docs/DATABASE.md:495 — scope là lớp thứ hai sau ENDPOINT_POLICY)."""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            if _is_admin(current_user):
                cur.execute(
                    f"SELECT {_PROJECT_COLUMNS} FROM projects p ORDER BY p.created_at, p.id"
                )
                rows = cur.fetchall()
            else:
                cur.execute(
                    f"""
                    SELECT {_PROJECT_COLUMNS}
                    FROM projects p
                    JOIN project_members pm ON pm.project_id = p.id
                    WHERE pm.user_id = %s
                    ORDER BY p.created_at, p.id
                    """,
                    (current_user["user_id"],),
                )
                rows = cur.fetchall()
    return {"projects": [dict(row) for row in rows]}


@router.get("/projects/{project_id}")
async def get_project(project_id: str, current_user: dict = Depends(platform_guard)):
    """Chi tiết project theo membership; non-member nhận 404 (không lộ project
    tồn tại — IDOR, docs/DATABASE.md:489)."""
    try:
        pid = uuid.UUID(project_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy project"
        )

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"SELECT {_PROJECT_COLUMNS} FROM projects p WHERE p.id = %s",
                (str(pid),),
            )
            project = cur.fetchone()
            if project is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Không tìm thấy project",
                )
            if not _is_admin(current_user):
                cur.execute(
                    """
                    SELECT 1 FROM project_members
                    WHERE project_id = %s AND user_id = %s
                    """,
                    (str(pid), current_user["user_id"]),
                )
                if cur.fetchone() is None:
                    # 404 thay vì 403 để không xác nhận project tồn tại.
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Không tìm thấy project",
                    )
    return {"project": dict(project)}
