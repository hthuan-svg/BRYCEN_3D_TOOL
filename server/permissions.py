"""Permission matrix for the Track B platform (docs/DATABASE.md §3.4).

Single source of truth read by routers/dependencies instead of scattering
`if role == ...` checks (docs/DATABASE.md:488):
- ROLE_PERMISSIONS: role × resource × actions. Suffix actions encode the scope
  condition applied by the endpoint layer: `write:assigned` (own job only),
  `write:intervene` (only with audited intervention), `approve:not_self`
  (reviewer cannot approve a job they worked on), `read:self` (own metrics).
- ENDPOINT_POLICY: {(method, route_template) → allowed roles}, fail-closed for
  undeclared routes (endpoint_allowed returns False).
Membership/project scoping (anti-IDOR) is the second layer applied inside
endpoints (docs/DATABASE.md:489).
"""
from typing import Dict, FrozenSet, Iterable, Set, Tuple

# Global account roles (docs/DATABASE.md:464-471). Legacy 'manager' rows are an
# alias of 'user' + project membership (docs/DATABASE.md:473) and are not part
# of this matrix.
ACCOUNT_ROLES = ("admin", "user")

# Real per-project roles (project_members.project_role, migrations/002_platform_schema.sql:37).
PROJECT_ROLES = ("project_manager", "annotator", "reviewer", "viewer")

# Roles recognised by ENDPOINT_POLICY: global roles + project roles.
PLATFORM_ROLES = frozenset(ACCOUNT_ROLES) | frozenset(PROJECT_ROLES)

_ADMIN = frozenset({"admin"})

_F = frozenset

ROLE_PERMISSIONS: Dict[str, Dict[str, FrozenSet[str]]] = {
    # admin: toàn quyền, bỏ qua membership (docs/DATABASE.md:470)
    "admin": {
        "users": _F({"manage"}),
        "audit": _F({"read"}),
        "storage": _F({"manage"}),
        "models": _F({"manage"}),
        "projects": _F({"read", "write"}),
        "tasks": _F({"read", "write"}),
        "jobs": _F({"read", "write", "approve", "intervene"}),
        # Ghi annotation/review chỉ khi bật "can thiệp" + audit (docs/DATABASE.md:503-505)
        "annotations": _F({"read", "write:intervene"}),
        "reviews": _F({"read", "write:intervene"}),
        "analytics": _F({"read"}),
        "tool": _F({"open_readonly"}),
        "imports": _F({"read", "write"}),
        "exports": _F({"read", "write"}),
    },
    # 'user' toàn cục không tự có quyền project nào nếu không có membership
    # (docs/DATABASE.md:471); quyền thật đến từ project_role.
    "user": {},
    # project_manager: trong project mình, không quản trị user/storage/models toàn cục
    # (docs/DATABASE.md:481)
    "project_manager": {
        "projects": _F({"read", "write"}),
        "tasks": _F({"read", "write"}),
        "jobs": _F({"read", "write", "approve", "intervene"}),
        "annotations": _F({"read", "write:intervene"}),
        "reviews": _F({"read", "write:intervene"}),
        "analytics": _F({"read"}),
        "tool": _F({"open_readonly"}),
        "imports": _F({"read", "write"}),
        "exports": _F({"read", "write"}),
    },
    # annotator: ghi annotation chỉ job được giao ở stage 'annotation';
    # analytics chỉ metrics của chính mình; không export/admin (docs/DATABASE.md:482)
    "annotator": {
        "projects": _F({"read"}),
        "tasks": _F({"read"}),
        "jobs": _F({"read"}),
        "annotations": _F({"read", "write:assigned"}),
        "reviews": _F({"read"}),
        "analytics": _F({"read:self"}),
        "tool": _F({"open_readonly"}),
    },
    # reviewer: ghi review/QA stage 'review'; không duyệt job mình đã làm;
    # không sửa annotation gốc; không admin/export (docs/DATABASE.md:483)
    "reviewer": {
        "projects": _F({"read"}),
        "tasks": _F({"read"}),
        "jobs": _F({"read", "approve:not_self"}),
        "annotations": _F({"read"}),
        "reviews": _F({"read", "write"}),
        "analytics": _F({"read"}),
        "tool": _F({"open_readonly"}),
    },
    # viewer: chỉ đọc; mở tool bị 403 hoàn toàn ở G1 (docs/DATABASE.md:484,502)
    "viewer": {
        "projects": _F({"read"}),
        "tasks": _F({"read"}),
        "jobs": _F({"read"}),
        "annotations": _F({"read"}),
        "reviews": _F({"read"}),
        "analytics": _F({"read"}),
    },
}


def effective_roles(is_admin: bool, project_role: str | None) -> Set[str]:
    """Global role + project role combined (docs/DATABASE.md:470-471)."""
    if is_admin:
        return {"admin"}
    roles = {"user"}
    if project_role:
        roles.add(project_role)
    return roles


# (method, route_template) served without authentication (uptime/nginx probes).
PUBLIC_PLATFORM_ENDPOINTS: Set[Tuple[str, str]] = {
    ("GET", "/api/platform/health"),
}

ENDPOINT_POLICY: Dict[Tuple[str, str], FrozenSet[str]] = {
    # Đọc project mở cho mọi vai trò; phạm vi (membership) lọc ở endpoint
    # (docs/DATABASE.md:495).
    ("GET", "/api/platform/projects"): PLATFORM_ROLES,
    ("GET", "/api/platform/projects/{project_id}"): PLATFORM_ROLES,
    # Bước 1.4 — API admin: quản lý user và audit log, chỉ admin
    # (docs/DATABASE.md:493 — "Quản lý user/role, lock/reset mật khẩu, audit log").
    ("GET", "/api/platform/users"): _ADMIN,
    ("POST", "/api/platform/users"): _ADMIN,
    ("PATCH", "/api/platform/users/{user_id}"): _ADMIN,
    ("POST", "/api/platform/users/{user_id}/reset-password"): _ADMIN,
    ("GET", "/api/platform/audit-logs"): _ADMIN,
}


def endpoint_allowed(method: str, route_template: str, roles: Iterable[str]) -> bool:
    """Fail-closed lookup: a route/method not declared in ENDPOINT_POLICY denies
    every role (docs/DATABASE.md:488-489)."""
    allowed = ENDPOINT_POLICY.get((method, route_template))
    if allowed is None:
        return False
    return not allowed.isdisjoint(roles)
