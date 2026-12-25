# Tiến độ

Cập nhật: 2026-12-25.

## G1.3 — Ma trận phân quyền + guard API nền tảng (Bước 1.3)
- `server/permissions.py` (mới): ma trận vai trò dạng code — `ACCOUNT_ROLES`, `PROJECT_ROLES`,
  `ROLE_PERMISSIONS` đúng `docs/DATABASE.md` §3.4; `effective_roles`; `ENDPOINT_POLICY` +
  `PUBLIC_PLATFORM_ENDPOINTS`; `endpoint_allowed` **fail-closed** (route chưa khai báo → 403).
- `server/routers/platform.py`: `platform_guard` — Origin/CSRF cho method không an toàn → xác thực
  Bearer hoặc cookie `platform_session` → chặn token `scope=tool` trước khi chạm DB → kiểm revoke/
  active tái dùng `get_current_user` → tra policy theo route template (HEAD quy về GET).
  `GET /api/platform/projects` + `GET /api/platform/projects/{project_id}`: admin thấy mọi project,
  user thường lọc theo `project_members` (membership là lớp thứ hai sau policy); non-member nhận
  **404** (không lộ project tồn tại). `/health` vẫn public.
- `server/routers/auth.py`: cookie `platform_session` HttpOnly/SameSite=strict/Path=/ (Secure khi
  https); login/refresh set, logout xoá. Body JSON login/refresh không đổi (tool Track A không bị ảnh hưởng).
- `app/auth.py`: `create_access_token` thêm kwarg `scope` tuỳ chọn (payload mặc định giữ nguyên).
- Test mới `tests/test_permission_matrix.py`: Part A (không cần DB — ma trận, policy, CSRF, cookie,
  tool-scope) + Part B (PostgreSQL scratch — membership, IDOR, luồng cookie).

### Kiểm chứng
- `python -m pytest tests/ -q` → **200 passed, 49 skipped** (skip là test cần Docker/PG/env).
- `tests/test_permission_matrix.py` trên scratch PostgreSQL (container `brycen-pg13-scratch`, :55432,
  env `BRYCEN_TEST_PG_URL`): **29 passed** (20 Part A + 9 Part B).
- Scratch stack WSL2 (project `brycen-g13-scratch`, nginx :80): `tests/test_step_1_2_platform_nginx.py`
  **9 passed**; `test_ui_gate.py` **13 passed, 0 failed**.
- Ghi chú bảo mật + vận hành: `docs/NOTES.md` (G1.3) — chờ duyệt theo luật #9.

### Còn tồn đọng
- Các endpoint ghi (Tasks, Jobs, Models, Analytics) thuộc bước sau; khi thêm route mới phải khai báo
  trong `ENDPOINT_POLICY` (fail-closed) — test sẽ nhắc nếu quên.
- Scratch stack + container PG scratch còn chạy trong WSL2 (chỉ dữ liệu giả; xoá khi không cần:
  `docker compose -p brycen-g13-scratch down`, `docker rm -f brycen-pg13-scratch` — không dùng `-v` trên stack thật).

## G1.2 — platform-api (FastAPI) song song legacy, nginx tách route
- FastAPI `server/main.py` + `server/routers/auth.py`: login/logout/me (GET+POST)/refresh — contract parity với `app/server.py` (body `{"error": ...}`, 401 `AUTH_REQUIRED`, thông điệp 400/401/403 giống hệt); token phát hành bởi cùng `app.auth` (single issuer, cùng `JWT_SECRET`, cùng bảng `user_sessions`).
- Port origin gate legacy (mọi POST phải same-origin/allowlist) vào FastAPI; `GET /api/auth/me` không check origin (giống legacy). CORS siết theo env `BRYCEN_BPO3D_ALLOWED_ORIGINS`.
- nginx: upstream `platform_api`; route `/api/auth/*`, `/api/platform/*`, `/platform/*` → FastAPI; phần còn lại → legacy. `docker-compose.yml`: service `platform-api` (uvicorn :8000, không expose port, healthcheck riêng); `Dockerfile` copy `server/`.
- `server/__init__.py` phải tồn tại (regular package): nếu không, `app/server.py` (legacy) che module `server` khi `app/` nằm trên `sys.path` (test và cả container PYTHONPATH).
- **Dockerfile fix**: `python:3.10-slim` (trixie) → `python:3.10-slim-bookworm` để có `postgresql-client-15`; bỏ pgdg keyserver vì unreachable container.

## Kiểm chứng Docker (scratch stack WSL2)
- `docker compose -p brycen-g12-scratch ... up -d --build`: app/platform-api/db/nginx healthy.
- Scene giả: `workspace/Download/Data_Result/20250101/.../result/0001.json` → `discover()` trả 1 scene.
- `tests/test_step_1_2_platform_nginx.py`: **9 passed** — login/refresh/logout/cross-origin.
- `test_ui_gate.py`: **13 passed, 0 failed** — UI gate 13/13 green qua nginx port 80.
- Stack down (không `-v`), scratch volume giữ lại.

## G1.1 — Nền DB platform + migration runner (chưa commit)
- `migrations/002_platform_schema.sql` (bảng platform riêng), `app/migration_runner.py` chạy tự động trong `deploy/entrypoint.sh`; test `tests/test_step_1_1_migrations.py`.

## Lịch sử cũ
- G0.x (G0.2–G0.8): xem [`PROGRESS_ARCHIVE.md`](PROGRESS_ARCHIVE.md).

## Còn tồn đọng (đã giảm)
- Chưa rewrite lịch sử Git (cần duyệt).
- `/asset/<key>` legacy chưa xác thực (giữ nguyên Track A, ghi `docs/NOTES.md`).
- PG client version compatibility (Dockerfile đã sửa, test backup/restore cần D2).
