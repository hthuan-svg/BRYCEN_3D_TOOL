"""
Authentication module for BRYCEN BPO 3D
Provides JWT-based authentication, password hashing, and user management.
"""
import os
import hashlib
import secrets
import sys
import uuid
import datetime
import json
from typing import Optional, Dict, Any, List
from dataclasses import dataclass
from pathlib import Path

import bcrypt
import jwt
import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv
from app.security import DEFAULT_JWT_SECRET, validate_jwt_secret

# Load environment variables
load_dotenv()

# Configuration
APP_ENV = os.getenv("APP_ENV") or os.getenv("ENVIRONMENT", "development")
JWT_SECRET = validate_jwt_secret(
    APP_ENV,
    os.getenv("JWT_SECRET", DEFAULT_JWT_SECRET),
)
JWT_ALGORITHM = 'HS256'
JWT_ACCESS_TOKEN_EXPIRE_MINUTES = 30
JWT_REFRESH_TOKEN_EXPIRE_DAYS = 7
BCRYPT_ROUNDS = 12

DATABASE_URL = os.getenv(
    'DATABASE_URL',
    'postgresql://postgres:postgres@localhost:5432/brycen'
)


@dataclass
class User:
    """User data class"""
    id: str
    username: str
    email: str
    full_name: Optional[str]
    role_id: Optional[str]
    role_name: Optional[str]
    permissions: Dict[str, Any]
    is_active: bool
    is_superuser: bool
    created_at: datetime.datetime


@dataclass
class TokenPair:
    """Access and refresh token pair"""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int = JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60


class AuthError(Exception):
    """Authentication error"""
    def __init__(self, message: str, status_code: int = 401):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


def get_db_connection():
    """Get database connection"""
    return psycopg2.connect(DATABASE_URL, cursor_factory=RealDictCursor)


def hash_password(password: str) -> str:
    """Hash password using bcrypt"""
    salt = bcrypt.gensalt(rounds=BCRYPT_ROUNDS)
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')


def verify_password(password: str, password_hash: str) -> bool:
    """Verify password against hash"""
    try:
        return bcrypt.checkpw(password.encode('utf-8'), password_hash.encode('utf-8'))
    except Exception:
        return False


def create_access_token(
    user: User | str,
    username: str = None,
    role_name: str = None,
    permissions: Dict = None,
    is_superuser: bool = False,
    expires_delta: Optional[datetime.timedelta] = None,
    scope: Optional[str] = None,
) -> str:
    """Create JWT access token - supports both User object and individual parameters"""
    # Handle both calling conventions:
    # 1. create_access_token(user: User, expires_delta)
    # 2. create_access_token(user_id, username, role_name, permissions, is_superuser, expires_delta)
    if isinstance(user, User):
        user_id = user.id
        username = user.username
        role_name = user.role_name
        permissions = user.permissions
        is_superuser = user.is_superuser
    else:
        user_id = user
        if username is None or role_name is None:
            raise ValueError("When passing user_id as string, username and role_name are required")
    
    if expires_delta:
        expire = datetime.datetime.utcnow() + expires_delta
    else:
        expire = datetime.datetime.utcnow() + datetime.timedelta(minutes=JWT_ACCESS_TOKEN_EXPIRE_MINUTES)

    payload = {
        'sub': user_id,
        'username': username,
        'role': role_name,
        'permissions': permissions or {},
        'is_superuser': is_superuser,
        'exp': expire,
        'iat': datetime.datetime.utcnow(),
        'jti': uuid.uuid4().hex,
        'type': 'access'
    }
    # Optional scope claim (e.g. 'tool' for tool tokens); default payload is
    # unchanged so Track A tokens stay byte-identical in structure.
    if scope is not None:
        payload['scope'] = scope
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str, username: str = None, expires_delta: Optional[datetime.timedelta] = None) -> str:
    """Create JWT refresh token - supports both user_id only and user_id+username"""
    if expires_delta:
        expire = datetime.datetime.utcnow() + expires_delta
    else:
        expire = datetime.datetime.utcnow() + datetime.timedelta(days=JWT_REFRESH_TOKEN_EXPIRE_DAYS)
    
    payload = {
        'sub': user_id,
        'exp': expire,
        'iat': datetime.datetime.utcnow(),
        'jti': uuid.uuid4().hex,
        'type': 'refresh'
    }
    if username:
        payload['username'] = username
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> Dict[str, Any]:
    """Decode and validate JWT token"""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise AuthError("Token has expired", 401)
    except jwt.InvalidTokenError:
        raise AuthError("Invalid token", 401)


def hash_token(token: str) -> str:
    """Hash token for storage"""
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


def get_user_by_id(user_id: str) -> Optional[User]:
    """Get user by ID"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT u.*, r.name as role_name, r.permissions
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                WHERE u.id = %s
            """, (user_id,))
            row = cur.fetchone()
            if row:
                return User(
                    id=str(row['id']),
                    username=row['username'],
                    email=row['email'],
                    full_name=row['full_name'],
                    role_id=str(row['role_id']) if row['role_id'] else None,
                    role_name=row['role_name'],
                    permissions=row['permissions'] or {},
                    is_active=row['is_active'],
                    is_superuser=row['is_superuser'],
                    created_at=row['created_at']
                )
    return None


def get_user_by_username(username: str) -> Optional[User]:
    """Get user by username"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT u.*, r.name as role_name, r.permissions
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                WHERE u.username = %s
            """, (username,))
            row = cur.fetchone()
            if row:
                return User(
                    id=str(row['id']),
                    username=row['username'],
                    email=row['email'],
                    full_name=row['full_name'],
                    role_id=str(row['role_id']) if row['role_id'] else None,
                    role_name=row['role_name'],
                    permissions=row['permissions'] or {},
                    is_active=row['is_active'],
                    is_superuser=row['is_superuser'],
                    created_at=row['created_at']
                )
    return None


def get_user_by_email(email: str) -> Optional[User]:
    """Get user by email"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT u.*, r.name as role_name, r.permissions
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                WHERE u.email = %s
            """, (email,))
            row = cur.fetchone()
            if row:
                return User(
                    id=str(row['id']),
                    username=row['username'],
                    email=row['email'],
                    full_name=row['full_name'],
                    role_id=str(row['role_id']) if row['role_id'] else None,
                    role_name=row['role_name'],
                    permissions=row['permissions'] or {},
                    is_active=row['is_active'],
                    is_superuser=row['is_superuser'],
                    created_at=row['created_at']
                )
    return None


def authenticate_user(username: str, password: str) -> Optional[User]:
    """Authenticate user with username and password"""
    user = get_user_by_username(username)
    if not user:
        return None
    if not user.is_active:
        raise AuthError("Account is disabled", 403)
    # Get password hash from database
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT password_hash FROM users WHERE id = %s", (user.id,))
            row = cur.fetchone()
            if row and verify_password(password, row['password_hash']):
                return user
    return None


def create_user(
    username: str,
    email: str,
    password: str,
    full_name: Optional[str] = None,
    role_name: str = 'viewer',
    is_superuser: bool = False
) -> User:
    """Create a new user"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            # Get role ID
            cur.execute("SELECT id FROM roles WHERE name = %s", (role_name,))
            role_row = cur.fetchone()
            if not role_row:
                raise AuthError(f"Role '{role_name}' does not exist", 400)
            role_id = role_row['id']

            password_hash = hash_password(password)
            cur.execute("""
                INSERT INTO users (username, email, password_hash, full_name, role_id, is_superuser)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id
            """, (username, email, password_hash, full_name, role_id, is_superuser))
            user_id = cur.fetchone()['id']
            conn.commit()

    return get_user_by_id(str(user_id))


def update_user(user_id: str, **kwargs) -> Optional[User]:
    """Update user fields"""
    allowed_fields = {'email', 'full_name', 'role_id', 'is_active', 'is_superuser'}
    updates = {k: v for k, v in kwargs.items() if k in allowed_fields and v is not None}
    if not updates:
        return get_user_by_id(user_id)

    set_clause = ', '.join([f"{k} = %s" for k in updates.keys()])
    values = list(updates.values()) + [user_id]

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(f"UPDATE users SET {set_clause} WHERE id = %s", values)
            conn.commit()

    return get_user_by_id(user_id)


def change_password(user_id: str, old_password: str, new_password: str) -> bool:
    """Change user password"""
    user = get_user_by_id(user_id)
    if not user:
        return False

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT password_hash FROM users WHERE id = %s", (user_id,))
            row = cur.fetchone()
            if not row or not verify_password(old_password, row['password_hash']):
                return False

            new_hash = hash_password(new_password)
            cur.execute("UPDATE users SET password_hash = %s WHERE id = %s", (new_hash, user_id))
            conn.commit()
    return True


def create_session(user_id: str, refresh_token: str, user_agent: str = None, ip_address: str = None) -> str:
    """Create user session"""
    refresh_token_hash = hash_token(refresh_token)
    expires_at = datetime.datetime.utcnow() + datetime.timedelta(days=JWT_REFRESH_TOKEN_EXPIRE_DAYS)

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO user_sessions (user_id, refresh_token_hash, user_agent, ip_address, expires_at)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id
            """, (user_id, refresh_token_hash, user_agent, ip_address, expires_at))
            session_id = cur.fetchone()['id']
            conn.commit()
    return str(session_id)


def validate_refresh_token(refresh_token: str) -> Optional[str]:
    """Validate refresh token and return user_id"""
    refresh_token_hash = hash_token(refresh_token)

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT user_id FROM user_sessions
                WHERE refresh_token_hash = %s
                AND expires_at > NOW()
                AND revoked_at IS NULL
            """, (refresh_token_hash,))
            row = cur.fetchone()
            if row:
                return str(row['user_id'])
    return None


def revoke_session(refresh_token: str) -> bool:
    """Revoke a refresh token session"""
    refresh_token_hash = hash_token(refresh_token)

    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE user_sessions
                SET revoked_at = NOW()
                WHERE refresh_token_hash = %s
            """, (refresh_token_hash,))
            conn.commit()
            return cur.rowcount > 0


def revoke_all_sessions(user_id: str) -> int:
    """Revoke all sessions for a user"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE user_sessions
                SET revoked_at = NOW()
                WHERE user_id = %s AND revoked_at IS NULL
            """, (user_id,))
            conn.commit()
            return cur.rowcount


def cleanup_expired_sessions() -> int:
    """Clean up expired sessions"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM user_sessions WHERE expires_at < NOW()")
            conn.commit()
            return cur.rowcount


def log_audit(
    user_id: Optional[str],
    action: str,
    resource_type: str = None,
    resource_id: str = None,
    details: Dict = None,
    ip_address: str = None,
    user_agent: str = None
):
    """Log audit event"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details, ip_address, user_agent)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
            """, (user_id, action, resource_type, resource_id,
                  json.dumps(details) if details else None, ip_address, user_agent))
            conn.commit()


def get_all_users(limit: int = 100, offset: int = 0) -> List[User]:
    """Get all users with pagination"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT u.*, r.name as role_name, r.permissions
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                ORDER BY u.created_at DESC
                LIMIT %s OFFSET %s
            """, (limit, offset))
            rows = cur.fetchall()
            return [
                User(
                    id=str(row['id']),
                    username=row['username'],
                    email=row['email'],
                    full_name=row['full_name'],
                    role_id=str(row['role_id']) if row['role_id'] else None,
                    role_name=row['role_name'],
                    permissions=row['permissions'] or {},
                    is_active=row['is_active'],
                    is_superuser=row['is_superuser'],
                    created_at=row['created_at']
                )
                for row in rows
            ]


def get_all_roles() -> List[Dict[str, Any]]:
    """Get all roles"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM roles ORDER BY name")
            return [dict(row) for row in cur.fetchall()]


def ensure_default_roles():
    """Ensure default roles exist in database (idempotent)"""
    default_roles = [
        ('admin', 'Full system administrator', '{"all": true}'),
        ('manager', 'Project manager with oversight', '{"read": ["*"], "write": ["projects", "annotations", "reviews"], "delete": ["own"]}'),
        ('annotator', 'Annotation worker', '{"read": ["scenes", "annotations", "ontology"], "write": ["annotations", "reviews"], "delete": ["own_annotations"]}'),
        ('reviewer', 'Quality reviewer', '{"read": ["scenes", "annotations", "reviews", "errors"], "write": ["reviews", "errors"], "delete": []}'),
        ('viewer', 'Read-only access', '{"read": ["scenes", "annotations", "ontology", "reports"], "write": [], "delete": []}')
    ]
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            for name, description, permissions in default_roles:
                cur.execute("""
                    INSERT INTO roles (name, description, permissions)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (name) DO NOTHING
                """, (name, description, permissions))
            conn.commit()


def init_auth():
    """Initialize authentication system - ensure roles exist and create default admin user"""
    try:
        ensure_default_roles()
        print('Default roles ensured', flush=True)
    except Exception as e:
        print(f'Roles initialization warning: {e}', file=sys.stderr, flush=True)
    try:
        result = init_default_admin()
        if result:
            print('Default admin user initialized', flush=True)
        return result
    except Exception as e:
        print(f'Admin initialization warning: {e}', file=sys.stderr, flush=True)
        return None


def init_default_admin():
    """Initialize default admin user from environment"""
    admin_username = os.getenv('ADMIN_USERNAME', 'admin')
    admin_email = os.getenv('ADMIN_EMAIL', 'admin@brycen.local')
    admin_password = os.getenv('ADMIN_PASSWORD')

    if not admin_password:
        return None

    existing = get_user_by_username(admin_username)
    if existing:
        return existing

    return create_user(
        username=admin_username,
        email=admin_email,
        password=admin_password,
        full_name='System Administrator',
        role_name='admin',
        is_superuser=True
    )


# Permission checking
def has_permission(user: User, resource: str, action: str) -> bool:
    """Check if user has permission for resource/action"""
    if user.is_superuser:
        return True

    permissions = user.permissions or {}

    # Check wildcard
    if permissions.get('all') is True:
        return True

    # Check specific resource permissions
    resource_perms = permissions.get(resource)
    if resource_perms:
        if action in resource_perms:
            return True
        if '*' in resource_perms:
            return True

    # Check global read/write/delete
    for perm_type in ['read', 'write', 'delete']:
        if perm_type in permissions:
            perms = permissions[perm_type]
            if resource in perms or '*' in perms:
                if perm_type == action or perm_type == 'all':
                    return True

    return False


def require_permission(resource: str, action: str):
    """Decorator factory for permission checking"""
    def decorator(func):
        def wrapper(*args, **kwargs):
            # This will be implemented in the server middleware
            # The actual check happens in the request handler
            return func(*args, **kwargs)
        return wrapper
    return decorator
