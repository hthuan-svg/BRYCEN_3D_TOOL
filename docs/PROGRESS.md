# Tiến độ

Cập nhật: 2026-12-25.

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
