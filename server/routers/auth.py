from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List
import datetime

# Import app.auth functions directly (reuse existing logic)
from app.auth import (
    authenticate_user,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_token,
    get_user_by_id,
    create_session,
    validate_refresh_token,
    revoke_session,
    revoke_all_sessions,
    log_audit,
    get_db_connection,
    AuthError,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])
security = HTTPBearer(auto_error=False)


# ==================== Pydantic Schemas (match app/server.py contracts) ====================

class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in: int = 3600
    user: Dict[str, Any]


class RefreshRequest(BaseModel):
    refresh_token: str


class RefreshResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in: int = 3600


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class LogoutResponse(BaseModel):
    ok: bool = True
    message: str = "Đăng xuất thành công"


class MeResponse(BaseModel):
    user: Dict[str, Any]


class ErrorResponse(BaseModel):
    error: str


# ==================== Auth Dependency (match require_auth semantics: app/server.py:802-836) ====================

async def get_current_user(request: Request, credentials: HTTPAuthorizationCredentials = Depends(security)) -> Dict[str, Any]:
    """Verify access token and return user info. Matches require_auth semantics exactly."""
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    
    token = credentials.credentials
    
    try:
        payload = decode_token(token)
    except AuthError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    
    # Check if token is revoked (match app/server.py:818-832)
    token_hash = hash_token(token)
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("""
                    SELECT revoked_at FROM user_sessions 
                    WHERE access_token_hash = %s
                """, (token_hash,))
                row = cur.fetchone()
                if row and row["revoked_at"]:
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token revoked")
    except HTTPException:
        raise
    except Exception:
        pass  # On DB error, proceed (same as original: pass silently)
    
    # Get user and check active
    user = get_user_by_id(payload.get("sub"))
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    
    return {
        "user_id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role_name,
        "permissions": user.permissions,
        "is_superuser": user.is_superuser,
    }


# ==================== Endpoints ====================

@router.post("/login", response_model=LoginResponse, responses={400: {"model": ErrorResponse}, 401: {"model": ErrorResponse}})
async def login(request: Request, login_data: LoginRequest):
    """Login endpoint - matches app/server.py:1123-1171"""
    username = login_data.username.strip()
    password = login_data.password
    
    if not username or not password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu tên đăng nhập hoặc mật khẩu")
    
    user = authenticate_user(username, password)
    if not user:
        log_audit(
            None, "login_failed", "user", None,
            {"username": username, "reason": "invalid_credentials"},
            request.client.host if request.client else None,
            request.headers.get("User-Agent")
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tên đăng nhập hoặc mật khẩu không đúng")
    
    # Create tokens (calling convention: user_id, username, role_name, permissions, is_superuser)
    access_token = create_access_token(user.id, user.username, user.role_name, user.permissions, user.is_superuser)
    refresh_token = create_refresh_token(user.id, user.username)
    
    # Store refresh token in database (match app/server.py:1141-1151)
    refresh_token_hash = hash_token(refresh_token)
    expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO user_sessions (user_id, refresh_token_hash, access_token_hash, expires_at, ip_address, user_agent)
                VALUES (%s, %s, %s, %s, %s, %s)
            """, (user.id, refresh_token_hash, hash_token(access_token), expires_at,
                 request.client.host if request.client else None, request.headers.get("User-Agent")))
            conn.commit()
    
    log_audit(
        user.id, "login", "user", user.id,
        {"username": username},
        request.client.host if request.client else None,
        request.headers.get("User-Agent")
    )
    
    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user={
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role_name,
            "permissions": user.permissions,
            "is_superuser": user.is_superuser,
        }
    )


@router.post("/logout", response_model=LogoutResponse)
async def logout(request: Request, logout_data: LogoutRequest, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Logout endpoint - matches app/server.py:1173-1198"""
    log_audit(
        current_user["user_id"], "logout", "user", current_user["user_id"],
        {}, request.client.host if request.client else None, request.headers.get("User-Agent")
    )
    
    # Revoke the session bound to the presented access token and/or the refresh token in the body
    token = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[7:]
    
    refresh_token = (logout_data.refresh_token or "").strip() if logout_data.refresh_token else ""
    
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            if token:
                cur.execute("""
                    UPDATE user_sessions SET revoked_at = NOW()
                    WHERE access_token_hash = %s
                """, (hash_token(token),))
            if refresh_token:
                cur.execute("""
                    UPDATE user_sessions SET revoked_at = NOW()
                    WHERE refresh_token_hash = %s
                """, (hash_token(refresh_token),))
            conn.commit()
    
    return LogoutResponse()


@router.get("/me", response_model=MeResponse, responses={401: {"model": ErrorResponse}})
async def me(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Get current user - matches app/server.py:1200-1219"""
    user = get_user_by_id(current_user["user_id"])
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    
    return MeResponse(
        user={
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role_name,
            "permissions": user.permissions,
            "is_superuser": user.is_superuser,
        }
    )


@router.post("/refresh", response_model=RefreshResponse, responses={400: {"model": ErrorResponse}, 401: {"model": ErrorResponse}, 500: {"model": ErrorResponse}})
async def refresh(request: Request, refresh_data: RefreshRequest):
    """Refresh tokens - matches app/server.py:1221-1270"""
    try:
        refresh_token = refresh_data.refresh_token.strip()
        if not refresh_token:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu refresh token")
        
        refresh_token_hash = hash_token(refresh_token)
        
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("""
                    SELECT user_id, expires_at, revoked_at FROM user_sessions
                    WHERE refresh_token_hash = %s
                    ORDER BY created_at DESC
                    LIMIT 1
                """, (refresh_token_hash,))
                row = cur.fetchone()
                if not row or row["revoked_at"] or row["expires_at"] < datetime.datetime.now(datetime.timezone.utc):
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token không hợp lệ hoặc đã hết hạn")
                
                user_id = row["user_id"]
                user = get_user_by_id(user_id)
                if not user or not user.is_active:
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Người dùng không tồn tại hoặc đã bị khóa")
                
                # Create new tokens
                new_access_token = create_access_token(user.id, user.username, user.role_name, user.permissions, user.is_superuser)
                new_refresh_token = create_refresh_token(user.id, user.username)
                new_refresh_token_hash = hash_token(new_refresh_token)
                new_expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)
                
                # Revoke old session and create new one
                cur.execute("""
                    UPDATE user_sessions SET revoked_at = NOW()
                    WHERE refresh_token_hash = %s
                """, (refresh_token_hash,))
                cur.execute("""
                    INSERT INTO user_sessions (user_id, refresh_token_hash, access_token_hash, expires_at, ip_address, user_agent)
                    VALUES (%s, %s, %s, %s, %s, %s)
                """, (user.id, new_refresh_token_hash, hash_token(new_access_token), new_expires_at,
                     request.client.host if request.client else None, request.headers.get("User-Agent")))
                conn.commit()
        
        return RefreshResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Lỗi refresh token: {str(e)}")


@router.get("/health")
async def auth_health():
    """Health check for auth router"""
    return {"status": "ok"}
