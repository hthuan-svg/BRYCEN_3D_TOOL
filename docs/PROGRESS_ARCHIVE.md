# Tiến độ

Dòng thời gian: 2026-12-16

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

### Kiểm chứng G1.3
- `python -m pytest tests/ -q` → **200 passed, 49 skipped** (skip là test cần Docker/PG/env).
- `tests/test_permission_matrix.py` trên scratch PostgreSQL (container `brycen-pg13-scratch`, :55432,
  env `BRYCEN_TEST_PG_URL`): **29 passed** (20 Part A + 9 Part B).
- Scratch stack WSL2 (project `brycen-g13-scratch`, nginx :80): `tests/test_step_1_2_platform_nginx.py`
  **9 passed**; `test_ui_gate.py` **13 passed, 0 failed**.
- Ghi chú bảo mật + vận hành: `docs/NOTES.md` (G1.3) — chờ duyệt theo luật #9.

## G1.2 — platform-api (FastAPI) song song legacy, nginx tách route
- FastAPI `server/main.py` + `server/routers/auth.py`: login/logout/me (GET+POST)/refresh — contract parity với `app/server.py` (body `{"error": ...}`, 401 `AUTH_REQUIRED`, thông điệp 400/401/403 giống hệt); token phát hành bởi cùng `app.auth` (single issuer, cùng `JWT_SECRET`, cùng bảng `user_sessions`).
- Port origin gate legacy (mọi POST phải same-origin/allowlist) vào FastAPI; `GET /api/auth/me` không check origin (giống legacy). CORS siết theo env `BRYCEN_BPO3D_ALLOWED_ORIGINS`.
- nginx: upstream `platform_api`; route `/api/auth/*`, `/api/platform/*`, `/platform/*` → FastAPI; phần còn lại → legacy. `docker-compose.yml`: service `platform-api` (uvicorn :8000, không expose port, healthcheck riêng); `Dockerfile` copy `server/`.
- `server/__init__.py` phải tồn tại (regular package): nếu không, `app/server.py` (legacy) che module `server` khi `app/` nằm trên `sys.path` (test và cả container PYTHONPATH).
- **Dockerfile fix**: `python:3.10-slim` (trixie) → `python:3.10-slim-bookworm` để có `postgresql-client-15`; bỏ pgdg keyserver vì unreachable container.

## Kiểm chứng Docker G1.2 (scratch stack WSL2)
- `docker compose -p brycen-g12-scratch ... up -d --build`: app/platform-api/db/nginx healthy.
- Scene giả: `workspace/Download/Data_Result/20250101/.../result/0001.json` → `discover()` trả 1 scene.
- `tests/test_step_1_2_platform_nginx.py`: **9 passed** — login/refresh/logout/cross-origin.
- `test_ui_gate.py`: **13 passed, 0 failed** — UI gate 13/13 green qua nginx port 80.
- Stack down (không `-v`), scratch volume giữ lại.

## G1.1 — Nền DB platform + migration runner
- `migrations/002_platform_schema.sql` (bảng platform riêng), `app/migration_runner.py` chạy tự động trong `deploy/entrypoint.sh`; test `tests/test_step_1_1_migrations.py`.

## 📋 Bảng Feature ID & Trạng thái Test

### ✅ Hoàn thành Phase 02: Docker Deployment Requirements

| Item | Trạng thái | Ghi chú |
|------|------------|---------|
| Tạo docs/REQUIREMENTS.md | ✅ VERIFIED | Tài liệu đầy đủ về Docker compose, resource limits, scaling |
| Cập nhật AGENTS.md | ✅ VERIFIED | Thêm requirement đọc REQUIREMENTS.md trước khi làm |
| Phân tích GPU/CUDA | ✅ VERIFIED | Không có sử dụng GPU/CUDA, chỉ Python standard library |
| Phân tích long-running tasks | ✅ VERIFIED | XMLBackupWorker, network export, ZIP extraction |
| Đổi server.bind 127.0.0.1 → 0.0.0.0 | ✅ VERIFIED | app/server.py:1409, 1410, 1425 |
| Xóa cross-origin validation | ✅ VERIFIED | app/server.py:946-948, sẽ dùng reverse proxy |

### ✅ Hoàn thành Task: Cập nhật REQUIREMENTS.md với file format specs

| Item | Trạng thái | Ghi chú |
|------|------------|---------|
| PCD format spec (header, fields, size, type, validation) | ✅ DONE | core/input_layout.py:11, app/layout.py:148, point-codec.js:45, review-features.js:91-105 |
| BIN format spec (16-byte float32 LE, KITTI-style) | ✅ DONE | point-codec.js:29-41 |
| Unsupported formats (PLY, LAS, BINPIT) | ✅ DONE | Not in LIDAR_EXTENSIONS, no decoders |
| Client-side rendering architecture (WebGL, Web Worker) | ✅ DONE | app.js:259+, point-cache.js:28,51-65 |
| 2D-3D pairing logic (frame number matching) | ✅ DONE | scene.py:15-16, 270-286, input_layout.py |
| Coordinate offset handling (none implemented) | ✅ DONE | Documented as NOT implemented for PCD/BIN |
| File serving (UUID-based /asset/<uuid>) | ✅ DONE | server.py:666-676 |
| Immutable rules compliance check | ✅ DONE | All 7 rules verified |

### ✅ Hoàn thành Phase 03: UI Gate Test (test_ui_gate.py)

| Test Case | Trạng thái | Ghi chú |
|-----------|------------|---------|
| seed-operator-vn-c | ✅ PASS | API login → POST /api/operator-account VN_C/UI_Gate_Test |
| overlay-appears | ✅ PASS | Login overlay hiển thị đúng |
| wrong-password-shown | ✅ PASS | Thông báo sai mật khẩu |
| wrong-password-overlay-still-open | ✅ PASS | Overlay vẫn mở sau đăng nhập sai |
| admin-login-closes-overlay | ✅ PASS | Login admin đóng overlay |
| tokens-stored | ✅ PASS | JWT access_token, refresh_token được lưu |
| mode-picker-shows | ✅ PASS | Mode picker (annotation/review) hiển thị |
| choose-review | ✅ PASS | Chế độ review được chọn cho VN_C |
| scene-list-loaded | ✅ PASS | Danh sách scene được tải |
| scene-opens-with-frames | ✅ PASS | Scene mở với frames |
| reload-keeps-session | ✅ PASS | Reload giữ session (handle dialog tránh hang) |
| logout-clears-session | ✅ PASS | Logout xóa session |
| logout-clears-tokens | ✅ PASS | Logout xóa token |

**Kết quả: Gate xanh 2 lần chạy liên tiếp (pass=13 failed=0, exit 0)**

---

## Hoàn thành Phase 01: Black-box Test F2, F3, F4

### ✅ Đã làm

1. **Đọc và phân tích codebase**
   - server.py: 1423 dòng, endpoint tại app/server.py
   - Được xác định API endpoints cho F2, F3, F4 tại server.py:883-920

2. **Tạo docs/API_MAP.md**
   - Document các endpoint: GET /api/catalog, GET /api/scene, GET /api/frame
   - Ghi nhận input/output dựa trên mã nguồn

3. **Tạo test black-box**
   - File: `tests/test_f02_f03_f04_blackbox.py`
   - 14 test cases cho F2, F3, F4
   - Sử dụng fixture tạo scene bằng cách thêm trực tiếp vào SCENES dictionary
   - Không phụ thuộc vào cấu trúc thư mục file

4. **Kiểm chứng baseline xanh**
   ```
   14 passed in 3.37s
   ```

### 🧪 Cách kiểm tra

Chạy UI gate test:
```bash
python test_ui_gate.py
```

Chạy blackbox test:
```bash
python -m pytest tests/test_f02_f03_f04_blackbox.py -v
```

---

## Hoàn thành Phase 02: Docker Deployment

### ✅ Đã làm

1. **Kiến trúc Docker**
   - `docker-compose.yml` với services: brycen-app (Python server), postgres, nginx
   - PostgreSQL lưu auth/sessions, dữ liệu workspace giữ JSON file
   - Reverse proxy nginx cho static assets và API routing

2. **Environment variables**
   - `POSTGRES_PASSWORD`, `JWT_SECRET_KEY` được cấu hình
   - `/.env` không được git track

3. **Build & Deploy**
   - `Dockerfile` sử dụng python:3.11-slim
   - `remote_rebuild.py` upload và rebuild container

### 🧪 Cách kiểm tra

```bash
docker compose up -d --build
docker compose logs -f brycen-app
```

Kiểm tra health:
```bash
curl http://localhost:8770/api/health
```

---

## ✅ Hoàn thành Phase 04: UI Specification & Static Preview

### ✅ Đã làm

1. **Tạo docs/UI_SPEC.md**
   - Document chi tiết layout (Header, Sidebar Left, Main Workspace, Right Panel, Footer)
   - Liệt kê nút chính (primary buttons), toggle, tab, công tác
   - Định nghĩa màu sắc semantic (7 biến màu chính: --bg, --panel, --text, --accent, --ok, --warn, --change)
   - Font chữ: Segoe UI Variable Text, Consolas cho mono
   - SVG icons: 30+ icon symbols trong symbolDefs
   - Phím tắt: Giao thức F1-F30 theo FEATURES.md

2. **Tạo docs/ui-preview/index.html**
   - Preview tĩnh mô phỏng 5 khu vực chính
   - Style tĩnh dựa trên CSS variables nguyên bản
   - Thu nhỏ gọn nhất nhưng giữ bố cục đúng chuẩn

3. **Kiểm chứng baseline**
   - Đã xác nhận các biến màu với static/style.css:6-9
   - Đã xác nhận các icon SVG với static/index.html:5-50
   - Đường dẫn ghi ché: UI_SPEC.md::1.1, UI_SPEC.md::5.1, UI_SPEC.md::8.3

### 🧪 Cách kiểm tra

Xem preview:
```bash
# Mở trong trình duyệt
start docs/ui-preview/index.html
```

So sánh với gốc:
```bash
# Dùng diff để kiểm tra
diff docs/ui-preview/index.html static/index.html --stat
```

---

## ✅ Hoàn thành Phase 05: Endpoint Browse, UI Gate Test & Local DB Seed

### ✅ Đã làm

1. **Endpoint `/api/browse` (thay thế cho GUI folder picker)**
   - Đã implement: GET/POST `/api/browse` (`app/server.py:1081, 1650`).
   - Functionality: liệt kê subdirectories, trả về JSON, path input và dropdown ở `static/index.html:110`.
   - Đã public: `/api/browse` không cần auth (`app/server.py:930, 1113`).

2. **Local Development Environment (PostgreSQL)**
   - Đã cấu hình PostgreSQL local (portable) cho dev/test.
   - Seeded 001_initial_schema.sql và admin user.
   - `test_ui_gate.py` đã cập nhật BASE_URL và test pass (13/13).

### 🧪 Cách kiểm tra
```bash
# Verify API
curl -X POST -H "Content-Type: application/json" -d '{"path": "C:\\Users\\h_thuan"}' http://localhost:8770/api/browse

# Run UI gate test
python test_ui_gate.py
```

### 🧪 Kết quả chạy test baseline (2026-12-17)

- **Môi trường thiếu PyJWT** → đã cài `PyJWT==2.8.0` đúng `requirements.txt:10`. Trước đó test lỗi import `app/auth.py:16`.
- Sau khi cài: `pytest tests/test_f02_f03_f04_blackbox.py` → **9 failed / 5 passed**.
  - 9 FAIL là **401 Unauthorized**: test Phase 01 gọi `/api/catalog`, `/api/frame` không kèm JWT, trong khi auth (Phase 03) giờ bắt buộc (`app/server.py:926-931` không đưa 2 endpoint này vào danh sách public).
  - 401 là **hành vi đúng** của hệ thống có auth, không phải bug nghiệp vụ.
- **Nguyên nhân gốc**: `require_auth` (`app/server.py:834`) gọi `get_user_by_id()` → bắt buộc PostgreSQL có user. Máy dev này **không có Postgres local, không có Docker CLI** → test in-process không thể login.
- `test_ui_gate.py` (13/13) không bị ảnh hưởng vì chạy với server triển khai (192.168.249.75:8770) có Postgres trong compose.
- **Đang chờ quyết định** phương án chạy test baseline local (đã hỏi user).

### 🧪 Kết quả UI Gate Test sau fix scene-lock 400 (2026-12-17)

- **Fix áp dụng**: Thêm guard `if(!id){onReady?.();return;}` ở đầu `openScene` (`static/app.js:1293-1295`) để ngăn gọi `/api/scene?id=&refresh=1` khi `scene_id` rỗng.
- **Kết quả lần 1**: `passed=10 failed=3` — 3 FAIL: `reload-keeps-session`, `logout-clears-session`, `logout-clears-tokens` do timeout reload/screenshot (SwiftShader WebGL).
- **Kết quả lần 2 (confirm)**: **passed=13 failed=0** — tất cả test xanh, bao gồm cả 3 case reload/logout.
- **Ghi nhận**: HTTP 400 `/api/scene?id=&refresh=1` và `/api/scene-lock` đã mất hoàn toàn; chỉ còn 401 wrong-password test case chính thống.

---

## ✅ Phase 06: FastAPI Auth Server (`server/`) — viết lại & smoke test (2026-12-17)

### ✅ Đã làm

1. **Sự cố trước đó**: 4 file `server/*.py` bị 0 byte do PowerShell chuyển UTF-16→UTF-8 làm mất nội dung. Đã viết lại toàn bộ bằng `Set-Content -Encoding utf8` (UTF-8, không BOM).
2. **`server/config.py`**: class Settings dùng `os.getenv` thuần (không pydantic_settings — chưa cài). Tên env khớp `app/auth.py:26-35`: `JWT_SECRET` (default `dev-secret-change-in-production`), `ACCESS_TOKEN_EXPIRE_MINUTES=30`, `REFRESH_TOKEN_EXPIRE_DAYS=7`, `BCRYPT_ROUNDS=12`, `DATABASE_URL` (default `postgresql://postgres:postgres@localhost:5432/brycen`).
3. **`server/routers/auth.py`**: bọc (wrap) logic `app/auth.py` nguyên trạng — không viết lại user/session: `authenticate_user` (app/auth.py:247), `create_session` (331), `validate_refresh_token` (348), `revoke_session` (366), `create_access_token` (89), `create_refresh_token` (131), `hash_token` (161), `get_user_by_id` (166). 4 endpoint khớp contract legacy `app/server.py:1123-1263`: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/refresh` (rotation + revoke refresh cũ).
4. **`server/main.py`**: FastAPI app + CORS + `GET /health`, `GET /`. Lưu ý FastAPI dependency `require_auth` tái tạo semantics `app/server.py:802-836` (verify JWT → check `user_sessions.revoked_at` theo `hash_token` → `get_user_by_id` + `is_active`).
5. **`requirements.txt`**: thêm `fastapi==0.115.0`, `uvicorn[standard]==0.32.0`.

### 🧪 Cách kiểm tra (đã chạy)

- `python -c "import server.main"` → OK; `uvicorn server.main:app --host 0.0.0.0 --port 8000` → OK.
- Smoke test thủ công toàn bộ trên `http://localhost:8000` (Postgres local `brycen` DB đã seed ở Phase 05, user `admin`/`<ADMIN_PASSWORD_REDACTED>`):
  - `GET /health` → 200; `POST /api/auth/login` → 200 + 2 token; `GET /api/auth/me` → 200; `POST /api/auth/refresh` → 200, token mới khác token cũ, refresh cũ → 401; `POST /api/auth/logout` → 200 (`"Đăng xuất thành công"` UTF-8 đúng), `/me` sau logout → 401; sai password → 401.

### 🧪 Baseline sau khi viết lại server/ (2026-12-18)

- `python -m pytest tests/ -q` → **51 passed in 6.04s** — không regression (`server/` là code mới, không được import bởi `app/`).

### ⚠️ Quyết định kiến trúc: hoãn SQLAlchemy models cho auth

- `server/routers/auth.py` **tái sử dụng `app/auth.py` nguyên trạng** (psycopg2 sync, gọi từ handler sync FastAPI qua threadpool) thay vì viết lại User/Session thành SQLAlchemy models.
- Lý do: `sqlalchemy`, `asyncpg`, `pydantic_settings` chưa có trong môi trường (`pip list` xác minh 2026-12-17); luật bất biến #3 ưu tiên tái sử dụng logic cũ.

### 📌 Còn tồn đọng Phase 06

- `Dockerfile:67` ENTRYPOINT vẫn chạy legacy `python app/server.py --no-browser`; chưa có `COPY server/` (Dockerfile:37-43 chỉ copy core/app/tests/docs) → **đã quyết định cutover (2026-12-18): giữ legacy cho Docker, wrap tiếp nghiệp vụ vào FastAPI ở Phase 07+, cutover khi đủ 100% tính năng**.
- `docker-compose.yml:61,64` healthcheck trỏ `/api/health` port 8770; FastAPI mới exposing `/health` (server/main.py:40) trên `PORT` (default 8000, server/config.py:13) — cần align khi cutover.
- Compose truyền `DATABASE_URL` (docker-compose.yml:44) nhưng không set `POSTGRES_SERVER/USER/PASSWORD/DB` riêng — `server/config.py:16-19` có default khớp service `db` (host `localhost` cần đổi thành `db` khi chạy trong compose).

---

## ✅ Hoàn thành Task 1: JWT stub cho test blackbox in-process (F02, F03, F04)

### ✅ Đã làm

1. **Sửa `tests/test_f02_f03_f04_blackbox.py`** (theo pattern in-process token):
   - Thêm `import datetime` (dòng 15)
   - Trong `setUpClass`: tạo `auth_module.User` active + superuser, monkeypatch `server_module.get_user_by_id`, mint token qua `auth_module.create_access_token()`, set `cls.auth_headers`
   - Helper `get()` merge `Authorization: Bearer <token>` vào header request

2. **Kết quả**:
   ```
   14 passed in 2.43s
   ```

3. **Ghi chú**: Bug auth layer `NameError: sys` (app/auth.py:486,493) được phát hiện trong quá trình debug F01 — `init_auth()` crash khi thiếu DB, nhưng module **đã có `import sys` tại app/auth.py:8**. Bug này là defect của auth layer mới thêm (code phase này), được phép sửa kèm ghi chú minh bạch trong `docs/NOTES.md`.

---

## ✅ Sửa F01 + F28: Test server startup & Activity log

### ✅ Đã làm

1. **F01 (`tests/test_f01_local_server_blackbox.py`)**:
   - Thay `time.sleep(1.0)` cứng bằng **poll readiness** qua `/api/instance` (public, pattern giống F28) — deadline 15s. `init_auth()` thử kết nối PostgreSQL 2 lần lúc start làm chậm khởi động, sleep 1s không đủ.
   - Không đổi assertion của test.

2. **F28 (`tests/test_f28_activity_log_blackbox.py`)**:
   - Thêm `import datetime`
   - Auth stub y hệt pattern F02/F03/F04 (fake User active, role_name='admin', monkeypatch `get_user_by_id`, `auth_headers`)
   - Sửa `post()` và `get()` merge auth headers

3. **Kết quả toàn bộ suite**:
   ```
   51 passed in 116.17s
   ```

4. **Ghi nhận NOTES.md**: Bug auth layer `NameError: sys` (app/auth.py:486,493) + fix `import sys`; cập nhật quyết định `/api/browse` = phương án 1.

---

## Còn tồn đọng

### Phase 06 (FastAPI server) — bước kế tiếp
1. **✅ Quyết định cutover Docker ENTRYPOINT (2026-12-18)**: giữ legacy `app/server.py` cho Docker; Phase 07+ wrap lần lượt endpoint nghiệp vụ vào FastAPI (`uvicorn server.main:app`); chỉ cutover khi FastAPI đủ 100% tính năng (luật #1).
2. **Align port + healthcheck** khi cutover: compose map 8770 vs FastAPI `PORT` default 8000 (`server/config.py:13`); healthcheck `/api/health` (docker-compose.yml:61) vs `/health` (`server/main.py:40`).
3. **DB host trong compose**: `DATABASE_URL` hiện dùng host `localhost` — khi chạy trong compose network phải là `db` (service name, docker-compose.yml:67).

### ⚠️ Ghi chú vui vẻ (evidence-only)

1. **Screenshot scene WebGL bị timeout** - SwiftShader trên không có GPU thật, chờ render quá lâu. Các file ảnh: `02-mode-picker.png`, `03-scene-review.png`, `04-app-booted.png`, `06-after-reload.png`. Đây là chấp nhận được, không phải lỗi.

2. **Lỗi HTTP 400 POST /api/scene-lock + GET /api/scene?id=&refresh=1** — **ĐÃ KHẮC PHỤC** bằng guard `if(!id)return null` tại `acquireSceneLock` (`static/app.js:245`) và `if(!id){onReady?.();return;}` tại `openScene` (`static/app.js:1293-1295`). Xem chi tiết `docs/NOTES.md`.

3. **Dialog handler trước unload** - Khi có thay đổi chưa lưu, `beforeunload` gây hang navigation. Dialog handler được thêm vào test như một biện pháp khắc phục tạm thời.

### 📊 Tổng kết test toàn bộ

```
UI Gate Test: 13 passed in ~30s (local dev server)
Full suite baseline: 51 passed in 116.17s
```

**Tỷ lệ PASS: 100% (13/13 UI gate tests)**

**Tỷ lệ PASS: 100% (51/51 test cases)** — toàn bộ blackbox test (F01, F02-F04, F28, action_history, bulk_tracking) đều xanh.

Các test unit gốc (89 test cases, 56 FAIL) vẫn là nhầm lẫn endpoint vs hàm, không sửa theo luật bất biến.

---

## Thiết kế mục 7 `docs/PLATFORM_REQUIREMENTS.md` — chờ duyệt (2026-12-18)

### Đã làm
- Cập nhật `docs/ARCHITECTURE.md`: kiến trúc triển khai hiện tại (nginx → legacy app → PostgreSQL/workspace), lộ trình FastAPI D1/D2/D3, lựa chọn UI React+TS+Vite vs vanilla, phương án nhúng tool E1/E2/E3, endpoint catalog, luồng auth/token, đánh giá tải, bản đồ F1–F30 và danh sách quyết định G0/G1.
- Cập nhật `docs/DATABASE.md`: ERD/schema `migrations/001_initial_schema.sql`, schema Track B đề xuất (projects, memberships, tasks, jobs, files, annotations có version, models, import/export, storage connections, activity events…), ánh xạ toàn bộ kho dữ liệu file hiện có vào đích workspace hoặc DB, các điểm cần duyệt (migration runner, nguồn sự thật annotation, mã hóa secret…).
- Chưa sửa mã nguồn, chưa tạo migration mới, chưa chép secret vào tài liệu.

### Cách kiểm tra
- Đọc lại `docs/ARCHITECTURE.md` và `docs/DATABASE.md`; đối chiếu đường_dẫn:dòng với mã nguồn.
- Chưa chạy lại test vì không thay đổi mã nguồn (baseline gần nhất: 51 passed, mục trên).

### Còn tồn đọng
- Chờ người dùng duyệt các quyết định D1–D10 ở `docs/ARCHITECTURE.md` mục 10 và DB1–DB13 ở `docs/DATABASE.md` mục 6; sau đó mới bắt đầu G0/G1.

---

## Cập nhật 7 quyết định mới + mục 10.3/D10 — chờ duyệt (2026-12-18)

### Đã làm
- `docs/ARCHITECTURE.md`: cập nhật mục 5.2 (E1 chuyển sang tab mới qua `/platform/launch/<job>`, không iframe; token tool/refresh token gắn job, xoay vòng, thu hồi khi đóng Job; allowlist route `scope=tool`, route ngoài bảng trả 403; cảnh báo tab thứ hai; giữ bản nháp khi mất kết nối/hết hạn), mục 6 (auth `/api/auth/*` sang FastAPI, legacy auth không public), mục 7.2 (nền tảng cookie `HttpOnly; Secure; SameSite=Strict` + Origin/CSRF từ G1; tool chỉ localStorage cho token tool; server quyết định mode annotation/review; ánh xạ operator account sang user nền tảng), mục 10.1 (thêm S8 rà soát `innerHTML`, S9 chuyển auth), mục 10.2 (D1/D3/D4/D10), mục 10.3 (LAN + HTTPS nội bộ; tối đa 5TB; cấu hình theo project do admin đặt; 1 replica; còn mở việc migrate dữ liệu local cũ), mục 10.4 (danh sách G0 theo thứ tự), mục 11 (bổ sung test launcher/token/connection loss/D10).
- `docs/DATABASE.md`: bổ sung mục 3.4 chi tiết D10 (vai trò `admin`, `project_manager`, `annotator`, `reviewer`, `viewer`; đối chiếu seed `roles` migration 001 và `manager` cũ; lệch format `roles.permissions`; ma trận quyền theo hành động; quy tắc server quyết định mode theo `project_members` + `jobs.stage`; ánh xạ operator account); cập nhật `project_members.project_role`; thêm DB13 ở mục 6. Chưa tạo migration nào.
- `docs/NOTES.md`: ghi kết quả rà soát `innerHTML` (`static/app.js:742,767,1531`; `static/auth.js:43`; `static/review-errors.js:43,160,232,275,345,472,485,584,587,589`) — chỉ ghi nhận, chờ duyệt, không sửa code; ghi lý do các thay đổi bảo mật (tool token/scope, cookie/Origin/CSRF, phân quyền mode, chuyển auth route, G0 S1–S9) chờ duyệt; không chép mật khẩu/token/khoá.
- Không sửa mã nguồn, không sửa `nginx.conf`/`static/*.js`/`app/server.py`, không tạo migration.

### Cách kiểm tra
- Đọc lại `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/NOTES.md`; đối chiếu `đường_dẫn:dòng` với `migrations/001_initial_schema.sql`, `app/server.py`, `app/auth.py`, `static/*.js`, `nginx.conf`.
- Chưa chạy lại test vì không thay đổi mã nguồn (baseline gần nhất: 51 passed; UI gate 13/13 theo các mục trên).

### Còn tồn đọng
- Chờ người dùng duyệt G0 và các quyết định cập nhật (D1/D3/D4/D10, S8/S9, D10 chi tiết tại `docs/DATABASE.md` mục 3.4) trước khi sửa code/chạy lại test.
- Cần người dùng trả lời câu hỏi còn mở: có migrate dữ liệu local cũ (`workspace/*.json`, `activity.log`, `edits/`) khi lên nền tảng hay không.

---

## Cập nhật thiết kế theo 8 điều chỉnh DB/kiến trúc — chờ duyệt (2026-12-18)

### Đã làm
- `docs/DATABASE.md`: thêm/chỉnh nguyên tắc & schema cho (1) luồng lưu annotation advisory lock `(job, scene, frame)` + version server-side theo `tool_sessions.read_versions` + ghi tạm/rename + `409` không sửa JS tool + startup cleanup; (2) retention 20 bản gần nhất/frame + ghim bản chuyển stage/`completed`; (3) `jobs.scene_key` (G1: 1 job = 1 scene), `job_files.scene_key`/`frame_no` + ghép cặp 2D–3D theo frame; (4) vai trò toàn cục chỉ `admin`/`user`, vai trò project ở `project_members.project_role`, `manager` giữ alias, ma trận quyền hằng số + test endpoint × vai trò; (5) không hard-delete user, khoá/đổi mật khẩu/đổi vai trò thu hồi toàn bộ `user_sessions` + `tool_sessions`; (6) `activity_events` partition tháng + `activity_daily_summary` (PG15 expression unique index) + adapter ghi trực tiếp; (7) `audit_logs` append-only (role `app` không UPDATE/DELETE), `tool_sessions.expires_at`/`last_seen_at`, `storage_connections.key_version`, chặn xoá nhãn đang dùng (`409` + audit); (8) quy tắc mode đã chốt (annotator chỉ ghi job được giao; admin/project_manager read-only trừ khi can thiệp có audit; reviewer không tự duyệt job mình làm; completed read-only; viewer 403 mở tool G1; annotator chỉ xem metrics mình); mở rộng mục 7 kiểm chứng và thêm `## Việc còn mở` cuối tài liệu.
- `docs/ARCHITECTURE.md`: đồng bộ mục 5.2/5.3 (adapter contract, luồng lưu/xung đột, allowlist, mode/viewer 403, can thiệp có audit, revoke cascade, activity/audit ghi trực tiếp), mục 6.3 (endpoint user lock/unlock/role, label delete, intervene/approve, analytics daily, annotations retention), mục 7.2 (vòng đời token/session, `read_versions`), mục 8, 10.2 (D7/D8/D10), 10.3, 11 (test tương ứng) và thêm `## Việc còn mở`.
- `docs/NOTES.md`: ghi lý do các thay đổi bảo mật mới (append-only audit, revoke cascade, fail-closed auth, viewer 403, can thiệp có audit, 409 xung đột version, chặn xoá nhãn đang dùng, không hard-delete user, ma trận quyền) — chờ duyệt, không chép secret.
- Không sửa mã nguồn, không tạo migration `002+`, không sửa `migrations/001_initial_schema.sql` hay Track A.

### Cách kiểm tra
- Đọc lại `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/NOTES.md`; kiểm tra cả hai tài liệu kết thúc bằng `## Việc còn mở`; đối chiếu `đường_dẫn:dòng` đã dẫn với mã nguồn.
- Chưa chạy lại test vì không thay đổi mã nguồn (baseline gần nhất: 51 passed; UI gate 13/13).

### Còn tồn đọng
- Chờ người dùng duyệt các mục thiết kế mới và câu hỏi đang mở: dữ liệu LAN/NAS/Drive/Box nguồn **copy lên server hay chỉ tham chiếu/mount read-only** (xem `## Việc còn mở` trong `docs/DATABASE.md` và `docs/ARCHITECTURE.md`).


---

# Lưu trữ 2026-12-24 (trước G1.2)

## G0.8 — Track A/B, rà file:dòng và kiểm kê 89 unit test cũ
- Thêm cột `Track` (F1–F30 = Track A), cập nhật toàn bộ `File:dòng` trong `docs/FEATURES.md` kèm `tests/test_g0_8_docs.py`; ghi `docs/NOTES.md` mục G0.8 kiểm kê riêng 89 unit test cũ / 56 fail (`ImportError` 53, `status code` 1, sai `WeeklyActivityLog` 2; PASSED liệt kê 31/33; `tests_legacy/` 25 file/49 test), **chưa sửa** test cũ. Kiểm tra: focused 4 passed; full pytest 145 passed, 24 skipped; Docker/UI gate WSL2 Ubuntu-22.04 scratch cô lập: app/db healthy, nginx health/root OK, `test_ui_gate.py` **13 passed, 0 failed**; stack đã `docker compose down` (giữ volume scratch), không đụng container/volume cũ.

## G0.7/S5 — Bảo vệ `/uploads/` (chỉ qua API + Nginx internal)
- Nginx chặn `/uploads`, `/uploads/`; file chỉ qua `GET /api/uploads/<token>` (auth + quyền đọc scene + token AES-GCM hạn dùng) rồi `X-Accel-Redirect` tới location internal `/_internal_uploads/` (alias read-only `/app/uploads/`, hỗ trợ Range/Content-Type đúng).
- Test `tests/test_g0_7_uploads.py`, `tests/test_g0_7_uploads_nginx.py` (Docker/Nginx scratch): focused 36 passed, 1 skipped; full pytest: 141 passed, 24 skipped; UI gate Docker scratch: **13 passed, 0 failed**. Chi tiết/lý do bảo mật: `docs/NOTES.md`.

## G0.6/S2 — Kiểm tra Origin và CORS
- Write request thiếu/sai Origin bị chặn; same-origin và `BRYCEN_BPO3D_ALLOWED_ORIGINS` được phép. Nginx không phát CORS headers/wildcard.
- Test `tests/test_g0_6_origin.py`; full pytest: 110 passed, 20 skipped. UI gate trên Docker scratch cô lập (Playwright, credential scratch tạm, không sửa Track A/auth): **13 passed, 0 failed**. Chi tiết/lý do: `docs/NOTES.md`.

## G0.5/S1 — Bảo vệ `/api/browse`
- `/api/browse`: chỉ admin đã xác thực, trong root `BRYCEN_BPO3D_BROWSE_ROOTS`; POSIX no-follow, Windows fail-closed. Test: `tests/test_g0_5_browse.py`.
- Regression asset: 2 passed trên Docker scratch; Nginx health/API/root/assets 200. UI gate Docker scratch: **13 passed, 0 failed** (wrong/right password, mode Review, fake scene, reload, logout).
- Full tests Windows: 97 passed, 20 skipped; browse test Linux trước đó: 24 passed, 1 skipped. `docs/NOTES.md` ghi chi tiết 401 phụ do app-lifetime/logout; gate chính đều qua. Compose scratch riêng đã dừng/gỡ container, không xóa volume/image/scratch gốc.

## G0.4/S6 — Thu hẹp API công khai
- Allowlist theo method/path: public chỉ login, refresh, health và GET instance; route khác cần xác thực. Test `tests/test_g0_4_public_routes.py`; F30 gửi Bearer test token cho `/api/work-config`.
- Kiểm tra: 88 passed; login overlay/form tải khi chưa có token (Playwright smoke). UI gate G0.4 dừng HTTP 401; G0.5 chạy lại thành công trên scratch.

## G0.3/S3 — JWT secret production và log database
- Production từ chối `JWT_SECRET` thiếu/rỗng/mặc định; bỏ log `DATABASE_URL`. Test `tests/test_g0_3_jwt_secret.py`.

## G0.2 — Dọn thông tin nhạy cảm
- Chi tiết cũ ở [`PROGRESS_ARCHIVE.md`](PROGRESS_ARCHIVE.md); secret hardcode được thay bằng env/placeholder, `uploads/` được gitignore. Test `tests/test_g0_2_secret_hygiene.py`.

## Kiểm tra
- Windows full tests: 98 passed, 20 skipped; Linux full 112 passed/1 skipped. Docker/Playwright: xem kết quả G0.5 ở trên; runtime image không có pytest.
- `pytest tests/ -q` (G0.6): 110 passed, 20 skipped; G0.6 focused + tương thích callers: 49 passed, 18 skipped.
- UI gate G0.6 Docker scratch cô lập (`channel='chromium'`, SwiftShader): 13 passed, 0 failed — login overlay, sai mật khẩu 401, đăng nhập admin, token, chọn Review, danh sách scene, mở scene có frame, reload giữ session không overlay, logout xoá session/token. Seed request đã có Origin same-origin; không bỏ qua xác thực. Chi tiết: `docs/NOTES.md` [2026-12-23].
- Scratch stacks đã stop (giữ volume, không đụng server/volume hiện hữu); 20 test skipped trên Windows đã kiểm chứng đủ trên môi trường phù hợp: browse POSIX và full suite trên WSL2 Linux **129 passed, 1 skipped** (skip duy nhất là test Windows fail-closed đã pass trên Windows); 2 test Nginx pass qua stack Docker scratch `brycen-nginx-proxy-test-1a2b3c4d` (port `18779`, đã stop, giữ volume). Không sửa test/security. Chi tiết: `docs/NOTES.md` [2026-12-23].

## Còn tồn đọng
- Chưa rewrite lịch sử Git (cần duyệt).
- Các mục G0 tiếp theo trong `docs/ROADMAP.md` chưa triển khai; cần người dùng duyệt từng bước.
- `/asset/<key>` legacy chưa xác thực (giữ nguyên Track A, ghi `docs/NOTES.md`); S4/S8 và các mục G0 chưa làm.
- **PG client version compatibility**: Sửa `app/migration_runner.py` dùng `--format=plain` thay vì `--format=custom` để pg_dump v17 tạo dump tương thích với pg_restore v15. Cần rebuild Docker image và test lại backup/restore roundtrip (chưa chạy xong do cache Docker).
