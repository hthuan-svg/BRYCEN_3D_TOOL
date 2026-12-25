"""Auth router (Track B) - contract parity with the legacy handlers.

The legacy contract being mirrored (app/server.py):
- login:      1217-1265 (400/401 bodies, response fields)
- logout:     1267-1292 (no Bearer required, revoke by token/refresh_token, always 200)
- me:         GET 1037-1054 and POST 1294-1313 (POST is NOT public: 904-909)
- refresh:    1315-1364 (400/401 bodies, rotation)
- origin:     941-967 + 1200-1201 (every POST must pass the same-origin gate)
- 401 shape:  894-896 ({'error': 'Yêu cầu xác thực', 'code': 'AUTH_REQUIRED'})

Tokens are issued by the same app.auth functions as the legacy server (single
issuer, same JWT_SECRET, same user_sessions table).
"""
import datetime
import json
import os
import urllib.parse
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

# Import app.auth functions directly (reuse existing logic)
from app.auth import (
    authenticate_user,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_token,
    get_user_by_id,
    log_audit,
    get_db_connection,
    AuthError,
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])
security = HTTPBearer(auto_error=False)


# ==================== Response Schemas (match app/server.py contracts) ====================

from pydantic import BaseModel  # noqa: E402


class LoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in: int = 3600
    user: Dict[str, Any]


class RefreshResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in: int = 3600


class LogoutResponse(BaseModel):
    ok: bool = True
    message: str = "Đăng xuất thành công"


class MeResponse(BaseModel):
    user: Dict[str, Any]


class ErrorResponse(BaseModel):
    error: str


# ==================== Origin gate (port of app/server.py:912-967, 1200-1201) ====================

def _normalized_origin(value: str) -> Optional[str]:
    """Return a normalized HTTP(S) origin, or None for invalid values."""
    try:
        parsed = urllib.parse.urlsplit(value)
        if (
            parsed.scheme.lower() not in ("http", "https")
            or not parsed.netloc
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in ("", "/")
            or parsed.query
            or parsed.fragment
        ):
            return None
        port = parsed.port
        host = parsed.hostname
        if not host:
            return None
        netloc = host.lower()
        if ":" in netloc and not netloc.startswith("["):
            netloc = f"[{netloc}]"
        default_port = 443 if parsed.scheme.lower() == "https" else 80
        if port is not None and port != default_port:
            netloc = f"{netloc}:{port}"
        return f"{parsed.scheme.lower()}://{netloc}"
    except (ValueError, TypeError):
        return None


def _origin_allowed(request: Request) -> bool:
    """Same-origin (or allowlisted) check applied by legacy to every POST."""
    origin = request.headers.get("Origin")
    if origin is None:
        return False
    if origin.strip().lower() == "null":
        return False
    normalized = _normalized_origin(origin)
    if normalized is None:
        return False

    configured = os.environ.get("BRYCEN_BPO3D_ALLOWED_ORIGINS", "")
    allowed = {
        value
        for item in configured.split(",")
        if (value := _normalized_origin(item.strip())) is not None
    }
    if normalized in allowed:
        return True

    forwarded_proto = request.headers.get("X-Forwarded-Proto", "").split(",", 1)[0].strip().lower()
    scheme = forwarded_proto if forwarded_proto in ("http", "https") else "http"
    request_origin = _normalized_origin(f"{scheme}://{request.headers.get('Host', '')}")
    return normalized == request_origin


async def verify_origin(request: Request) -> None:
    """Dependency: reject cross-origin POSTs exactly like app/server.py:1200-1201."""
    if not _origin_allowed(request):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Origin không hợp lệ"
        )


# ==================== Platform session cookie (Bước 1.3) ====================
# Track B platform UI authenticates with an HttpOnly cookie instead of keeping
# the access token in JS (docs/ARCHITECTURE.md:305-317). The tool (Track A)
# keeps reading the JSON body, so login/refresh responses are unchanged apart
# from the extra Set-Cookie header.

PLATFORM_COOKIE_NAME = "platform_session"


def _request_is_https(request: Request) -> bool:
    forwarded = request.headers.get("X-Forwarded-Proto", "").split(",", 1)[0].strip().lower()
    if forwarded in ("http", "https"):
        return forwarded == "https"
    return request.url.scheme == "https"


def set_platform_cookie(response: Response, token: str, *, secure: bool = False) -> None:
    """HttpOnly + SameSite=Strict + Path=/; Secure khi đi qua https."""
    response.set_cookie(
        PLATFORM_COOKIE_NAME,
        token,
        max_age=JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
        httponly=True,
        samesite="strict",
        secure=secure,
    )


def clear_platform_cookie(response: Response) -> None:
    response.delete_cookie(
        PLATFORM_COOKIE_NAME, path="/", httponly=True, samesite="strict"
    )


# ==================== Body helper (legacy: json.loads(body or b'{}'), app/server.py:1202) ====================

async def _read_json_dict(request: Request) -> dict:
    body = await request.body()
    if not body:
        return {}
    try:
        data = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


# ==================== Auth Dependencies (match require_auth semantics: app/server.py:805-846) ====================

def _auth_required() -> HTTPException:
    """Legacy send_auth_required body (app/server.py:894-896)."""
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"error": "Yêu cầu xác thực", "code": "AUTH_REQUIRED"},
    )


async def get_current_user(
    request: Request, credentials: HTTPAuthorizationCredentials = Depends(security)
) -> Dict[str, Any]:
    """Verify access token and return user info. Matches require_auth exactly:
    every failure mode answers the legacy 401 body (app/server.py:894-896)."""
    if not credentials or not credentials.credentials:
        raise _auth_required()

    token = credentials.credentials

    try:
        payload = decode_token(token)
    except AuthError:
        raise _auth_required()
    except Exception:
        raise _auth_required()

    if not payload:
        raise _auth_required()

    # Check if token is revoked (match app/server.py:821-833)
    token_hash = hash_token(token)
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT revoked_at FROM user_sessions
                    WHERE access_token_hash = %s
                """,
                    (token_hash,),
                )
                row = cur.fetchone()
                if row and row["revoked_at"]:
                    raise _auth_required()
    except HTTPException:
        raise
    except Exception:
        pass  # On DB error, proceed (same as legacy: pass silently)

    # Get user and check active
    user = get_user_by_id(payload.get("sub"))
    if not user or not user.is_active:
        raise _auth_required()

    return {
        "user_id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role_name,
        "permissions": user.permissions,
        "is_superuser": user.is_superuser,
    }


async def get_optional_user(
    request: Request, credentials: HTTPAuthorizationCredentials = Depends(security)
) -> Optional[Dict[str, Any]]:
    """Like get_current_user but returns None instead of raising. Logout uses it
    so an expired/absent access token still allows revocation (app/server.py:1268)."""
    try:
        return await get_current_user(request, credentials)
    except HTTPException:
        return None


def _user_payload(user) -> Dict[str, Any]:
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role_name,
        "permissions": user.permissions,
        "is_superuser": user.is_superuser,
    }


# ==================== Endpoints ====================

@router.post(
    "/login",
    response_model=LoginResponse,
    responses={400: {"model": ErrorResponse}, 401: {"model": ErrorResponse}},
    dependencies=[Depends(verify_origin)],
)
async def login(request: Request, response: Response):
    """Login endpoint - matches app/server.py:1217-1265"""
    body = await _read_json_dict(request)
    raw_username = body.get("username")
    raw_password = body.get("password")
    username = raw_username.strip() if isinstance(raw_username, str) else ""
    password = raw_password if isinstance(raw_password, str) else ""

    if not username or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thiếu tên đăng nhập hoặc mật khẩu",
        )

    try:
        user = authenticate_user(username, password)
    except AuthError as exc:
        # User bị khoá: lỗi sạch thay vì 500 (authenticate_user raise AuthError,
        # app/auth.py:262-263); nội dung khớp legacy app/server.py:1339.
        raise HTTPException(
            status_code=exc.status_code,
            detail="Người dùng không tồn tại hoặc đã bị khóa",
        ) from exc
    if not user:
        log_audit(
            None, "login_failed", "user", None,
            {"username": username, "reason": "invalid_credentials"},
            request.client.host if request.client else None,
            request.headers.get("User-Agent"),
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tên đăng nhập hoặc mật khẩu không đúng",
        )

    # Create tokens (calling convention: user_id, username, role_name, permissions, is_superuser)
    access_token = create_access_token(user.id, user.username, user.role_name, user.permissions, user.is_superuser)
    refresh_token = create_refresh_token(user.id, user.username)

    # Store refresh token in database (match app/server.py:1239-1245)
    refresh_token_hash = hash_token(refresh_token)
    expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO user_sessions (user_id, refresh_token_hash, access_token_hash, expires_at, ip_address, user_agent)
                VALUES (%s, %s, %s, %s, %s, %s)
            """,
                (user.id, refresh_token_hash, hash_token(access_token), expires_at,
                 request.client.host if request.client else None, request.headers.get("User-Agent")),
            )
            conn.commit()

    log_audit(
        user.id, "login", "user", user.id,
        {"username": username},
        request.client.host if request.client else None,
        request.headers.get("User-Agent"),
    )

    set_platform_cookie(response, access_token, secure=_request_is_https(request))

    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=_user_payload(user),
    )


@router.post(
    "/logout",
    response_model=LogoutResponse,
    dependencies=[Depends(verify_origin)],
)
async def logout(
    request: Request,
    response: Response,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    """Logout endpoint - matches app/server.py:1267-1292: no Bearer required, the
    refresh token in the body is sufficient proof of session ownership."""
    if current_user:
        log_audit(
            current_user["user_id"], "logout", "user", current_user["user_id"],
            {}, request.client.host if request.client else None,
            request.headers.get("User-Agent"),
        )

    token = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[7:].strip() or None

    body = await _read_json_dict(request)
    raw_refresh = body.get("refresh_token")
    refresh_token = raw_refresh.strip() if isinstance(raw_refresh, str) else ""

    # Open the DB only when there is something to revoke (Track B robustness:
    # same observable contract as app/server.py:1279-1291 without a pointless
    # connection when neither token nor refresh_token is present).
    if token or refresh_token:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                if token:
                    cur.execute(
                        """
                        UPDATE user_sessions SET revoked_at = NOW()
                        WHERE access_token_hash = %s
                    """,
                        (hash_token(token),),
                    )
                if refresh_token:
                    cur.execute(
                        """
                        UPDATE user_sessions SET revoked_at = NOW()
                        WHERE refresh_token_hash = %s
                    """,
                        (hash_token(refresh_token),),
                    )
                conn.commit()

    clear_platform_cookie(response)

    return LogoutResponse()


async def _me_payload(current_user: Dict[str, Any]) -> MeResponse:
    user = get_user_by_id(current_user["user_id"])
    if not user:
        raise _auth_required()
    return MeResponse(user=_user_payload(user))


@router.get("/me", response_model=MeResponse, responses={401: {"model": ErrorResponse}})
async def me(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Get current user - matches app/server.py:1037-1054"""
    return await _me_payload(current_user)


@router.post(
    "/me",
    response_model=MeResponse,
    responses={401: {"model": ErrorResponse}},
    dependencies=[Depends(verify_origin)],
)
async def me_post(current_user: Dict[str, Any] = Depends(get_current_user)):
    """POST /api/auth/me - legacy serves it too (app/server.py:1294-1313) and it
    is NOT public (not in PUBLIC_API_ROUTES, app/server.py:904-909)."""
    return await _me_payload(current_user)


@router.post(
    "/refresh",
    response_model=RefreshResponse,
    responses={400: {"model": ErrorResponse}, 401: {"model": ErrorResponse}, 500: {"model": ErrorResponse}},
    dependencies=[Depends(verify_origin)],
)
async def refresh(request: Request, response: Response):
    """Refresh tokens - matches app/server.py:1315-1364"""
    try:
        body = await _read_json_dict(request)
        raw_token = body.get("refresh_token")
        refresh_token = raw_token.strip() if isinstance(raw_token, str) else ""
        if not refresh_token:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu refresh token"
            )

        refresh_token_hash = hash_token(refresh_token)

        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT user_id, expires_at, revoked_at FROM user_sessions
                    WHERE refresh_token_hash = %s
                    ORDER BY created_at DESC
                    LIMIT 1
                """,
                    (refresh_token_hash,),
                )
                row = cur.fetchone()
                if not row or row["revoked_at"] or row["expires_at"] < datetime.datetime.now(datetime.timezone.utc):
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="Refresh token không hợp lệ hoặc đã hết hạn",
                    )

                user_id = row["user_id"]
                user = get_user_by_id(user_id)
                if not user or not user.is_active:
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="Người dùng không tồn tại hoặc đã bị khóa",
                    )

                # Create new tokens
                new_access_token = create_access_token(user.id, user.username, user.role_name, user.permissions, user.is_superuser)
                new_refresh_token = create_refresh_token(user.id, user.username)
                new_refresh_token_hash = hash_token(new_refresh_token)
                new_expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)

                # Revoke old session and create new one
                cur.execute(
                    """
                    UPDATE user_sessions SET revoked_at = NOW()
                    WHERE refresh_token_hash = %s
                """,
                    (refresh_token_hash,),
                )
                cur.execute(
                    """
                    INSERT INTO user_sessions (user_id, refresh_token_hash, access_token_hash, expires_at, ip_address, user_agent)
                    VALUES (%s, %s, %s, %s, %s, %s)
                """,
                    (user.id, new_refresh_token_hash, hash_token(new_access_token), new_expires_at,
                     request.client.host if request.client else None, request.headers.get("User-Agent")),
                )
                conn.commit()

        set_platform_cookie(response, new_access_token, secure=_request_is_https(request))

        return RefreshResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Lỗi refresh token: {str(e)}")
