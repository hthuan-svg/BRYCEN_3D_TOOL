"""Admin API (Track B, bước 1.4): quản lý user + audit log.

docs/DATABASE.md §3.2/§3.4:
- Không xoá cứng user; khoá = is_active=false qua PATCH.
- Khoá / đổi vai trò / reset mật khẩu thu hồi MỌI phiên (kể cả phiên tool — tool
  token là dòng user_sessions bị chặn theo revoked_at, app/server.py:818-832)
  trong CÙNG một transaction với thay đổi, kèm 1 dòng audit_logs.
- Không thể khoá hoặc hạ vai trò admin cuối cùng (409).

shortcut: bảng tool_sessions chưa tồn tại (thuộc bước mở Job, DB7); khi bảng đó
được tạo phải bổ sung thu hồi ở từng endpoint ghi dưới đây.
"""
import json
import re
import uuid
from typing import Any, Dict, List, Optional

import psycopg2
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel

from app.auth import get_db_connection, hash_password
from server.routers.platform import platform_guard

router = APIRouter(prefix="/api/platform", tags=["admin"])

USERNAME_RE = re.compile(r"^[A-Za-z0-9._-]{3,100}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PASSWORD_MIN, PASSWORD_MAX = 8, 64

_USER_COLUMNS = """
    u.id, u.username, u.email, u.full_name, u.is_active, u.is_superuser,
    u.created_at, u.last_login, r.name AS role
"""


def _bad(message: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)


class CreateUserRequest(BaseModel):
    username: str
    email: str
    password: str
    full_name: Optional[str] = None
    role: str = "user"


class UpdateUserRequest(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None


class ResetPasswordRequest(BaseModel):
    new_password: str


def _validate_identity(username: str, email: str, full_name: Optional[str] = None) -> None:
    if not USERNAME_RE.fullmatch(username):
        raise _bad("Tên đăng nhập phải dài 3-100 ký tự (chữ, số, dấu . _ -)")
    if not email or len(email) > 255 or not EMAIL_RE.fullmatch(email):
        raise _bad("Email không hợp lệ")
    if full_name is not None and len(full_name) > 255:
        raise _bad("Họ tên quá dài (tối đa 255 ký tự)")


def _validate_password(password: str) -> None:
    if not password or not (PASSWORD_MIN <= len(password) <= PASSWORD_MAX):
        raise _bad(f"Mật khẩu phải dài {PASSWORD_MIN}-{PASSWORD_MAX} ký tự")


def _insert_audit(
    cur,
    request: Request,
    actor: Dict[str, Any],
    action: str,
    resource_id: str,
    details: Dict[str, Any],
) -> None:
    """1 dòng audit_logs cho mỗi thao tác; chi tiết không bao giờ chứa mật khẩu."""
    cur.execute(
        """
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details, ip_address, user_agent)
        VALUES (%s, %s, 'user', %s, %s, %s, %s)
        """,
        (
            actor["user_id"],
            action,
            resource_id,
            json.dumps(details),
            request.client.host if request.client else None,
            request.headers.get("User-Agent"),
        ),
    )


def _fetch_user(cur, user_id: str) -> Optional[Dict[str, Any]]:
    try:
        uuid.UUID(user_id)
    except (ValueError, AttributeError):
        return None
    cur.execute(
        f"""
        SELECT {_USER_COLUMNS}
        FROM users u LEFT JOIN roles r ON u.role_id = r.id
        WHERE u.id = %s
        """,
        (user_id,),
    )
    return cur.fetchone()


def _count_other_active_admins(cur, user_id: str) -> int:
    cur.execute(
        """
        SELECT count(*) AS n FROM users u LEFT JOIN roles r ON u.role_id = r.id
        WHERE u.is_active = TRUE AND u.id <> %s
          AND (r.name = 'admin' OR u.is_superuser = TRUE)
        """,
        (user_id,),
    )
    return cur.fetchone()["n"]


@router.get("/users")
async def list_users(
    current_user: dict = Depends(platform_guard),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT count(*) AS total FROM users")
            total = cur.fetchone()["total"]
            cur.execute(
                f"""
                SELECT {_USER_COLUMNS}
                FROM users u LEFT JOIN roles r ON u.role_id = r.id
                ORDER BY u.created_at DESC, u.id
                LIMIT %s OFFSET %s
                """,
                (limit, offset),
            )
            users = cur.fetchall()
    return {"users": [dict(u) for u in users], "total": total, "limit": limit, "offset": offset}


@router.post("/users")
async def create_user(
    payload: CreateUserRequest,
    request: Request,
    current_user: dict = Depends(platform_guard),
):
    """Tạo user (không trả mật khẩu trong response; audit không chứa mật khẩu)."""
    _validate_identity(payload.username, payload.email, payload.full_name)
    _validate_password(payload.password)

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM roles WHERE name = %s", (payload.role,))
            role_row = cur.fetchone()
            if role_row is None:
                raise _bad("Vai trò không tồn tại")

            cur.execute(
                "SELECT username, email FROM users WHERE username = %s OR email = %s",
                (payload.username, payload.email),
            )
            duplicate = cur.fetchone()
            if duplicate is not None:
                conflict = (
                    "Tên đăng nhập đã tồn tại"
                    if duplicate["username"] == payload.username
                    else "Email đã tồn tại"
                )
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT, detail=conflict
                )

            try:
                cur.execute(
                    """
                    INSERT INTO users (username, email, password_hash, full_name, role_id, is_active)
                    VALUES (%s, %s, %s, %s, %s, TRUE)
                    RETURNING id
                    """,
                    (
                        payload.username,
                        payload.email,
                        hash_password(payload.password),
                        payload.full_name,
                        str(role_row["id"]),
                    ),
                )
            except psycopg2.errors.UniqueViolation:
                # Race với pre-check phía trên (điều kiện UNIQUE vẫn là lái chốt).
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Tên đăng nhập hoặc email đã tồn tại",
                )
            new_id = str(cur.fetchone()["id"])
            _insert_audit(
                cur,
                request,
                current_user,
                "user.create",
                new_id,
                {"username": payload.username, "role": payload.role},
            )
            user = _fetch_user(cur, new_id)
        conn.commit()
    return {"user": dict(user)}


@router.patch("/users/{user_id}")
async def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    request: Request,
    current_user: dict = Depends(platform_guard),
):
    """Sửa một phần: full_name, email, role, is_active (khoá/mở khoá).

    Khoá (is_active=false) và đổi vai trò thu hồi mọi phiên trong cùng transaction.
    """
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            user = _fetch_user(cur, user_id)
            if user is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Không tìm thấy người dùng",
                )

            provided = payload.model_dump(exclude_none=True)
            if not provided:
                raise _bad("Không có trường nào để cập nhật")

            changes: Dict[str, Any] = {}
            if "full_name" in provided and provided["full_name"] != user["full_name"]:
                if not provided["full_name"] or len(provided["full_name"]) > 255:
                    raise _bad("Họ tên không hợp lệ")
                changes["full_name"] = provided["full_name"]
            if "email" in provided and provided["email"] != user["email"]:
                _validate_identity(user["username"], provided["email"])
                changes["email"] = provided["email"]
            role_changed = "role" in provided and provided["role"] != user["role"]
            if role_changed:
                cur.execute("SELECT id FROM roles WHERE name = %s", (provided["role"],))
                role_row = cur.fetchone()
                if role_row is None:
                    raise _bad("Vai trò không tồn tại")
                changes["role"] = provided["role"]
            lock = "is_active" in provided and provided["is_active"] is not user["is_active"]
            if lock:
                changes["is_active"] = provided["is_active"]

            if changes:
                target_is_admin = user["role"] == "admin" or user["is_superuser"]
                demotes_or_locks = (
                    (role_changed and provided["role"] != "admin")
                    or ("is_active" in changes and provided["is_active"] is False)
                )
                if target_is_admin and demotes_or_locks:
                    if _count_other_active_admins(cur, user_id) == 0:
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail="Không thể khoá hoặc hạ vai trò admin cuối cùng",
                        )

                set_clauses, params = [], []
                if "full_name" in changes:
                    set_clauses.append("full_name = %s")
                    params.append(changes["full_name"])
                if "email" in changes:
                    set_clauses.append("email = %s")
                    params.append(changes["email"])
                if role_changed:
                    set_clauses.append("role_id = %s")
                    params.append(str(role_row["id"]))
                if lock:
                    set_clauses.append("is_active = %s")
                    params.append(provided["is_active"])
                params.append(user_id)
                cur.execute(
                    f"UPDATE users SET {', '.join(set_clauses)}, updated_at = NOW() WHERE id = %s",
                    params,
                )

                # Khoá hoặc đổi vai trò => thu hồi mọi phiên đang mở (cả phiên tool).
                revoke = lock and provided["is_active"] is False
                if revoke or role_changed:
                    cur.execute(
                        """
                        UPDATE user_sessions
                        SET revoked_at = NOW()
                        WHERE user_id = %s AND revoked_at IS NULL
                        """,
                        (user_id,),
                    )

                if revoke:
                    action = "user.lock"
                elif "is_active" in changes and len(changes) == 1:
                    action = "user.unlock"
                else:
                    action = "user.update"
                _insert_audit(
                    cur,
                    request,
                    current_user,
                    action,
                    user_id,
                    {"username": user["username"], "fields": sorted(changes)},
                )
                user = _fetch_user(cur, user_id)
        conn.commit()
    return {"user": dict(user)}


@router.post("/users/{user_id}/reset-password")
async def reset_password(
    user_id: str,
    payload: ResetPasswordRequest,
    request: Request,
    current_user: dict = Depends(platform_guard),
):
    """Admin đặt mật khẩu mới (không cần mật khẩu cũ) và thu hồi mọi phiên."""
    _validate_password(payload.new_password)
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            user = _fetch_user(cur, user_id)
            if user is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Không tìm thấy người dùng",
                )
            cur.execute(
                "UPDATE users SET password_hash = %s, updated_at = NOW() WHERE id = %s",
                (hash_password(payload.new_password), user_id),
            )
            cur.execute(
                """
                UPDATE user_sessions
                SET revoked_at = NOW()
                WHERE user_id = %s AND revoked_at IS NULL
                """,
                (user_id,),
            )
            # Chi tiết audit KHÔNG chứa mật khẩu mới.
            _insert_audit(
                cur,
                request,
                current_user,
                "user.reset_password",
                user_id,
                {"username": user["username"]},
            )
        conn.commit()
    return {"ok": True}


@router.get("/audit-logs")
async def list_audit_logs(
    current_user: dict = Depends(platform_guard),
    user_id: Optional[str] = Query(None, description="Lọc theo user bị tác động (resource_id)"),
    action: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
):
    where, params = [], []
    if user_id:
        try:
            params.append(str(uuid.UUID(user_id)))
        except ValueError:
            raise _bad("user_id không hợp lệ")
        where.append("a.resource_id = %s")
    if action:
        params.append(action)
        where.append("a.action = %s")
    where_sql = f"WHERE {' AND '.join(where)}" if where else ""

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"SELECT count(*) AS total FROM audit_logs a {where_sql}", params
            )
            total = cur.fetchone()["total"]
            cur.execute(
                f"""
                SELECT a.id, a.user_id AS actor_id, u.username AS actor_username,
                       a.action, a.resource_type, a.resource_id, a.details,
                       host(a.ip_address) AS ip_address, a.created_at
                FROM audit_logs a LEFT JOIN users u ON a.user_id = u.id
                {where_sql}
                ORDER BY a.created_at DESC, a.id
                LIMIT %s OFFSET %s
                """,
                params + [limit, offset],
            )
            logs = cur.fetchall()
    return {"logs": [dict(l) for l in logs], "total": total, "limit": limit, "offset": offset}
