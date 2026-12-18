# Kiến trúc hệ thống (thiết kế §7)

Cập nhật: 2026-12-18. Trạng thái: **bản thiết kế chờ duyệt**, chưa triển khai code.

Quy ước trong tài liệu:
- **[xác minh]**: đọc trực tiếp từ mã nguồn/tài liệu hiện có, kèm `đường_dẫn:dòng`.
- **[đề xuất]**: thiết kế mới, chưa có trong mã nguồn, cần người duyệt quyết định.
- Không có mã CVAT, logo/tên/hình CVAT trong thiết kế này.

---

## 1. Quyết định đã chốt và phạm vi

Từ `docs/PLATFORM_REQUIREMENTS.md`:

- Hệ thống riêng, không fork CVAT; mở rộng `server/` (FastAPI) hiện có; CVAT chỉ để học bố cục/ý tưởng (`docs/PLATFORM_REQUIREMENTS.md:4`).
- Công cụ 3D hiện có (Track A, F1–F30) được nhúng vào nền tảng, không đổi chức năng (`docs/PLATFORM_REQUIREMENTS.md:5,11`).
- PLY/LAS/BINPIT: bỏ qua, chừa interface decoder; hiện hỗ trợ PCD và BIN (`docs/PLATFORM_REQUIREMENTS.md:6,27`).
- Google Drive/Box do admin cấu hình (`docs/PLATFORM_REQUIREMENTS.md:7`).
- Models/Analytics: có chức năng thật; chưa có model sẵn nên Models chỉ làm đăng ký/thiết lập (`docs/PLATFORM_REQUIREMENTS.md:8,21-22`).
- Thứ tự giai đoạn: G0 sửa bảo mật + cập nhật FEATURES.md + ghi quyết định; G1 khung nền tảng, user/quyền, Projects/Tasks/Jobs, mở 3D BB từ Job, nhập (a)(b); G2 nhập (c), export, Models, Analytics; G3 3D SS; G4 2D (`docs/PLATFORM_REQUIREMENTS.md:53-58`).

Quyết định kỹ thuật đã ghi nhận trước đó:

- Giữ `ENTRYPOINT ["python", "app/server.py", "--no-browser"]` (`Dockerfile:67`) cho Docker cho tới khi FastAPI đủ 100% tính năng; Phase 07+ bọc dần endpoint nghiệp vụ vào FastAPI (`docs/PROGRESS.md:228`).
- `server/routers/auth.py` tái sử dụng logic `app/auth.py` nguyên trạng (psycopg2 sync), chưa đưa SQLAlchemy/asyncpg/pydantic_settings vì chưa cài và ưu tiên tái sử dụng code cũ (`docs/PROGRESS.md:221-224`).
- Migration `001` đã áp dụng; không sửa migration đã áp dụng, cần migration mới cho Track B (xem `docs/DATABASE.md`).

---

## 2. Kiến trúc triển khai hiện tại [xác minh]

### 2.1 Sơ đồ

```mermaid
flowchart LR
  U[Trình duyệt] -->|HTTP/HTTPS 80/443| N[nginx-proxy<br/>nginx:alpine<br/>2 vCPU / 256M]
  N -->|proxy /api, /, static| A[app<br/>python app/server.py --no-browser<br/>ThreadingHTTPServer 0.0.0.0:8770<br/>4 vCPU / 2G]
  A -->|psycopg2 sync| DB[(PostgreSQL 15<br/>db:5432 / 6 vCPU / 8G<br/>users, sessions, roles, audit_logs)]
  A --> W[(workspace-data<br/>/app/workspace<br/>bind /mnt/data/workspace)]
  A --> S[(./static :ro, ./uploads)]
  N -. serve trực tiếp không auth .-> UP[(./uploads)]
  A -. không dùng trong Docker .-> R[(Redis/worker<br/>chưa có)]
```

### 2.2 Thành phần đã xác minh

| Thành phần | Bằng chứng | Ghi chú |
|---|---|---|
| nginx-proxy | `docker-compose.yml:4-24`, `nginx.conf:55-57` | `nginx:alpine`, map 80/443 (`docker-compose.yml:7-9`), upstream `app:8770` (`nginx.conf:55-57`), limit CPU 2/RAM 256M (`docker-compose.yml:19-24`). |
| app | `docker-compose.yml:26-65`, `Dockerfile:37-67` | Build từ `Dockerfile`; entrypoint legacy (`Dockerfile:67`); port 8770 (`docker-compose.yml:33-34`); limit 4 vCPU/2G (`docker-compose.yml:54-59`). |
| app (bind) | `app/server.py:1726-1728` | Port mặc định 8770, bind `0.0.0.0`; `ThreadingHTTPServer` (`app/server.py:1727`). |
| app (volume) | `docker-compose.yml:35-38` | `workspace-data:/app/workspace`, `./static:/app/static:ro`, `./uploads:/app/uploads`. |
| app (env) | `docker-compose.yml:39-47` | `BRYCEN_BPO3D_PORT=8770`, `BRYCEN_BPO3D_HOME=/app/workspace`, `SECRET_KEY`, `JWT_SECRET`, `DATABASE_URL`, `ADMIN_*` truyền từ `.env`. Không chép giá trị. |
| app (health) | `docker-compose.yml:60-65`, `app/server.py:941+` | Healthcheck `http://localhost:8770/api/health`; `/api/health` thuộc danh sách public (`app/server.py:927,1110`). |
| db | `docker-compose.yml:67-91` | `postgres:15-alpine`, healthcheck `pg_isready` (`:86-91`), limit 6 vCPU/8G (`:80-85`). |
| db (init) | `docker-compose.yml:74-76` | `./migrations` mount vào `/docker-entrypoint-initdb.d:ro` — **chỉ chạy khi volume dữ liệu mới**; có ảnh hưởng migration về sau (xem `docs/DATABASE.md`). |
| workspace volume | `docker-compose.yml:93-99` | `workspace-data` là bind mount `/mnt/data/workspace`. |
| FastAPI hiện có | `server/main.py:20-59`, `server/routers/auth.py:24-25` | Chỉ có CORS, `/health`, `/`, router `/api/auth`; **chưa được Docker dùng** (`Dockerfile:67`, `docs/PROGRESS.md:228`). |
| Dockerfile copy | `Dockerfile:37-43` | Chỉ copy `core/`, `app/`, `tests/`, `docs/`, ontology, README, licenses; **chưa copy `server/`**. |
| Redis/worker | `requirements.txt:14` (`redis==5.0.1`) | Có khai báo thư viện Redis nhưng chưa có service/container Redis hoặc worker trong `docker-compose.yml`; chưa thấy nơi dùng Redis trong luồng hiện tại. |

### 2.3 Luồng runtime hiện tại (Track A) [xác minh]

- Giao diện tĩnh là HTML/JS thuần; `static/index.html` nạp các script bằng đường dẫn tuyệt đối gốc (`static/index.html:1,112`). Server legacy phục vụ chúng qua bảng `static` cố định (`app/server.py:1079-1080`) và `CACHE` nội dung file (`app/server.py:914-918`).
- `static/auth.js` là lớp đăng nhập JWT cho tool: lưu token vào `localStorage` với khoá `brycen3d_access_token`/`brycen3d_refresh_token` (`static/auth.js:12,34-38`), gắn `Authorization: Bearer` (`static/auth.js:36`), tự refresh qua `/api/auth/refresh` (`static/auth.js:69-84`), hiện overlay đăng nhập nếu cần (`static/auth.js:85-102`).
- `static/app.js` gọi API bằng `api()`; gắn Bearer từ `window.BrycenAuth` (`static/app.js:127-134`); nếu 401 `AUTH_REQUIRED` thì gọi `BrycenAuth.recover()` và thử lại một lần (`static/app.js:136-138`); tự gắn `_scene_lock_token` cho request ghi scene (`static/app.js:130`).
- Server legacy kiểm tra auth bằng `require_auth()`: decode JWT, tra `user_sessions.revoked_at` theo `hash_token(token)`, rồi lấy user active (`app/server.py:802-846`); các route public GET/POST nằm trong danh sách `public_paths` (`app/server.py:926-931`, `1109-1114`).
- Scene lock là file lock theo scene, lease mặc định 120 giây (`core/scene_lock.py:13-20`), chặn ghi ở các đường dẫn trong `scene_write_paths` (`app/server.py:1336-1352`).
- Lưu annotation một frame thay thế toàn bộ instances của frame đó qua `AnnotationStore.save()` (`app/annotation_store.py:599-658`); batch multi-frame có `apply_annotation_batch()` (`app/annotation_store.py:679+`). Chưa có số phiên bản/kiểm tra xung đột ghi đè trong `save()` (chỉ có `RLock` trong tiến trình, `app/annotation_store.py:62,603`).
- Dữ liệu nặng (point cloud) do trình duyệt tải và giải mã: cache LRU 128MB/8 entry (`static/point-cache.js:6,40-41`), Worker decode 2 slot (`static/point-cache.js:51-65`), asset phục vụ qua `/asset/<uuid>` (`app/server.py:413-420,1076`). Server không decode point cloud.

---

## 3. Kiến trúc đích [đề xuất]

### 3.1 Sơ đồ đích (G1–G2)

```mermaid
flowchart LR
  U[Trình duyệt<br/>Platform SPA + tab Tool 3D qua /platform/launch/<job>] --> N[nginx-proxy<br/>80/443, TLS nội bộ]
  N -->|/platform/*| P[Platform SPA tĩnh<br/>React+TS+Vite build]
  N -->|/api/platform/*, /api/auth/*| API[FastAPI<br/>services/api<br/>auth, phân quyền, projects/tasks/jobs,<br/>imports, models, analytics, tool-adapter]
  N -->|/ (Track A UI), /asset/*, /api/* tương thích| TOOL[Track A adapter/runtime<br/>giữ nguyên thuật toán & định dạng]
  API --> DB[(PostgreSQL 15<br/>schema auth hiện có + bảng Track B)]
  API --> WK[(workspace volume<br/>/app/workspace/jobs/...)]
  API --> UP[(uploads volume)]
  API --> LAN[(LAN/NAS mount :ro<br/>thư mục admin cho phép)]
  TOOL --> WK
  TOOL --> UP
  API -. G2 tùy chọn .-> MQ[(Redis)] -.-> WORKER[Worker<br/>services/worker]
  WORKER --> DB
  WORKER --> WK
  WORKER --> UP
  API -. gọi HTTP có timeout .-> MODEL[Model service<br/>admin đăng ký endpoint]
```

Ghi chú:

- Sơ đồ trên là **đích**; cách triển khai chuyển tiếp cụ thể cần chọn ở mục 3.2.
- Track A vẫn là nguồn sự thật cho thuật toán/định dạng: adapter gọi lại `core/`, `app/annotation_store.py`, `app/scene`… thay vì viết lại (luật bất biến #3).
- Model không chạy trên server nền tảng; chỉ gọi endpoint admin đăng ký (`docs/PLATFORM_REQUIREMENTS.md:21,51`).

### 3.2 Lộ trình triển khai FastAPI / Docker [đề xuất — cần duyệt]

Ràng buộc: Docker hiện chạy legacy (`Dockerfile:67`), FastAPI mới chỉ có auth (`server/main.py:37`), và chưa copy `server/` vào image (`Dockerfile:37-43`). Có 3 phương án:

| Phương án | Nội dung | Ưu | Nhược |
|---|---|---|---|
| **D1 (khuyến nghị)** — chạy song song tạm thời | Thêm service `platform-api` (FastAPI) vào compose nội bộ; nginx route `/platform/*`, `/api/platform/*` và **`/api/auth/*`** sang FastAPI; legacy auth trong `app/server.py` không còn public. Giữ `app` legacy cho `/` và `/api/*` nghiệp vụ của tool. Khi FastAPI đủ parity thì gộp về một entrypoint và cutover. | Không sửa hành vi tool; làm dần từng endpoint; test baseline Track A y nguyên. | Thêm container + route nginx; phải đồng bộ auth token giữa 2 process; sau khi chuyển `/api/auth/*` phải chạy UI gate (13 kịch bản) để xác nhận login/refresh/logout của tool vẫn hoạt động. |
| D2 — cutover một lần | Bọc lần lượt toàn bộ endpoint Track A vào FastAPI rồi mới bật nền tảng. | Một runtime duy nhất khi xong. | Lâu, gác G1; rủi ro regression lớn trước khi có nền tảng. |
| D3 — nhúng FastAPI trong legacy | Gọi ASGI từ `app/server.py`. | Một container. | Phức tạp, dễ ảnh hưởng Track A; không đáng làm. |

Khuyến nghị **D1** cho G1. Khi cutover cần xử lý: port 8770 vs `PORT` mặc định 8000 (`server/config.py:13`), healthcheck `/api/health` vs `/health` (`server/main.py:40`, `docker-compose.yml:61`), và `DATABASE_URL` host `db` trong compose (hiện mặc định `localhost` ở `server/config.py:16-24`; ghi chú `docs/PROGRESS.md:279-280`).

### 3.3 Cấu trúc thư mục

Hiện có (xác minh từ cây thư mục): `app/`, `core/`, `docs/`, `examples/`, `migrations/`, `runtime/`, `server/`, `static/`, `tests/`, `tests_legacy/`, `ui_shots/`, `workspace/`.
Chưa có: `platform/`, `services/`, `annotation/`, `importers/`, `exporters/`, `shared/`, `deploy/`.

| Thư mục đích (`docs/PLATFORM_REQUIREMENTS.md:33-43`) | Nội dung [đề xuất] | Hiện trạng |
|---|---|---|
| `platform/` | Ứng dụng giao diện nền tảng (React+TS+Vite): login, Projects, Tasks, Jobs, Models, Analytics, Admin. | Chưa có. |
| `services/api/` | API FastAPI, auth, phân quyền, projects/tasks/jobs, models, analytics, adapter API tương thích Track A. | Chưa có; hiện chỉ `server/` có auth skeleton. |
| `services/worker/` | Giải nén ZIP, quét thư mục LAN/Drive/Box, export, backup dài hạn; chọn Redis/DB queue ở mục 7. | Chưa có; legacy có `AnnotationBackupWorker` (`app/server.py:1663-1700`) và `XMLBackupWorker` (`app/server.py:1734-1736`). |
| `annotation/3d/common/` | Viewer/loader/camera/ghép ảnh, chỗ gắn decoder mới. | Chưa có; logic hiện ở `static/*.js`, `core/input_layout.py`, `static/point-codec.js`. |
| `annotation/3d/bb/` | Công cụ 3D BB hiện có. | Chưa có; đang là `static/` + `core/` + `app/`. |
| `annotation/3d/ss/`, `annotation/2d/` | Chừa chỗ giai đoạn G3/G4. | Chưa có. |
| `importers/`, `exporters/`, `shared/` | Adapter nhập/xuất, kiểu dùng chung. | Chưa có; `app/annotation_store.py:2365` có `export_zip`, `app/server.py:1521-1523` có `/api/export`. |
| `deploy/` | Proxy, backup/restore. | Chưa có; `nginx.conf`, `docker-compose.yml`, `Dockerfile` đang ở gốc repo. |

Quy tắc chuyển dịch [đề xuất]: không move/đổi tên file Track A trong G1; tạo adapter/thin wrapper trước, chỉ di chuyển module khi test Track A và baseline 51 test vẫn xanh (`docs/PROGRESS.md:289-300`).

---

## 4. Lựa chọn framework giao diện nền tảng

### 4.1 Hai phương án

| Tiêu chí | **Phương án A — React + TypeScript + Vite** (khuyến nghị) | Phương án B — mở rộng vanilla HTML/CSS/JS hiện có |
|---|---|---|
| Cấu trúc UI | Component hóa các màn Projects/Tasks/Jobs/Models/Analytics/Admin; state/typing rõ ràng; dễ test. | Ít công cụ mới; dùng lại cách viết `static/*.js`. |
| Build/Docker | Thêm bước `npm ci && npm run build` trong build stage; output tĩnh mount/nginx `/platform/`. Cần Node toolchain trong CI. | Không cần Node build; phục vụ tĩnh trực tiếp. |
| Tốc độ G1–G2 | Nhanh hơn khi nhiều bảng/form/phân quyền; dễ giữ mẫu UI nhất quán. | Nhanh ban đầu nhưng dễ rối khi có nhiều màn hình quản trị. |
| Rủi ro Track A | Thấp nếu platform là SPA riêng, không sửa `static/index.html`/`static/app.js`; tool giữ nguyên. | Cũng thấp nếu tạo file mới, nhưng dễ vô tình sửa lẫn `static/app.js`. |
| Kiểm thử UI | Playwright + component test (nếu thêm Vitest); cần quy ước nguồn. | Playwright như hiện có. |
| Phụ thuộc mới | React, React Router, Vite, TypeScript; tài liệu lockfile. | Không thêm. |

**Khuyến nghị: Phương án A**, đúng định hướng `docs/PLATFORM_REQUIREMENTS.md:61`, với các điều kiện:
- SPA nằm hoàn toàn ở `platform/`; không import/sửa mã Track A.
- Chỉ dùng CSS/theme/logo của BRYCEN; không dùng tài sản/logo/tên CVAT (`docs/PLATFORM_REQUIREMENTS.md:13`, luật #4).
- Nếu build SPA không khả thi trong G1, có thể hoãn UI framework nhưng vẫn giữ API/DB tách khỏi UI; quyết định này cần duyệt.

### 4.2 Backend: vì sao tiếp tục FastAPI (không chuyển Django/DRF) [đề xuất]

| Tiêu chí | FastAPI hiện có (`server/`) | Django + DRF |
|---|---|---|
| Tái sử dụng mã | Đã có `server/routers/auth.py` bọc `app/auth.py` (`docs/PROGRESS.md:207,223`); thêm router nghiệp vụ dần. | Phải dựng project/settings/ORM/app mới; khó bọc code legacy synchronous hơn. |
| Hiệu năng/async | Phù hợp API JSON, upload streaming; sync psycopg2 chạy trong threadpool của FastAPI. | Ổn định nhưng nặng framework; thêm ORM/migration riêng. |
| Rủi ro | Tự quản lý migration/DI nếu không dùng SQLAlchemy; cần kỷ luật cấu trúc. | Rủi ro cao hơn với luật bất biến #1/#3 vì dễ viết lại logic. |
| Kết luận | **Tiếp tục FastAPI** (`server/` → dần thành `services/api/` hoặc package mới), tái sử dụng `app/auth.py`. | Không chọn cho giai đoạn này. |

---

## 5. Nhúng công cụ 3D BB mà không đổi Track A

### 5.1 Ràng buộc mã nguồn đã xác minh

1. `static/index.html` dùng `<script src="/...">`, `<link href="/...">`, ảnh `/brycen-logo.png` — đường dẫn gốc tuyệt đối (`static/index.html:1,62,112`); server legacy có bảng map cố định các file này (`app/server.py:1079-1080`). Vì vậy **không đổi base path của tool nếu không sửa HTML/JS Track A**.
2. Khi khởi động, tool gọi `/api/ontology`, `/api/preferences`, `/api/session`, rồi `refreshScenes(false, saved.scene_id)`; nếu có ít nhất một scene và `manifest` chưa có, nó tự `openScene(select.value)` (`static/app.js:1292`), tức tự mở scene đầu tiên trong `/api/catalog`. Đây là điểm có thể dùng để mở Job mà không sửa tool: adapter trả `/api/catalog` chỉ còn scene của Job.
3. Tool gọi API bằng đường dẫn legacy cố định: `/api/ontology`, `/api/preferences`, `/api/session` (`static/app.js:1534`), `/api/scene`, `/api/review`, `/api/annotation`, `/api/scene-lock`… (`static/app.js:1293-1318`, `static/auth.js:53,75,88,105`). Vì vậy adapter phải giữ đúng contract đường dẫn/JSON của Track A, hoặc dùng proxy route.
4. Auth tool đọc token từ `localStorage` cố định (`static/auth.js:12,34-37`), không đọc token từ query/URL.
5. Định dạng annotation phải giữ nguyên schema Track A: một document `{version,dataId,sourceId,...,instances[],segments[],entities[],relations[]}` (`app/annotation_store.py:3-8,27-42`); `createdBy` lấy từ `user_id` của server (`app/server.py:65`, `app/annotation_store.py:623`), không lấy từ client.
6. Scene lock + lease của Track A được giữ (`core/scene_lock.py:13-20`, `app/server.py:1336-1352`); ghi annotation hiện thay thế cả frame (`app/annotation_store.py:599-658`), chưa có version check -> nền tảng bổ sung ở adapter/DB theo luồng đã chốt tại `docs/DATABASE.md` §5.1 (advisory lock + version server-side + ghi tạm/rename + `409`; giữ `423` scene-lock; không sửa JS tool).
7. Chế độ annotation/review hiện do client suy ra từ `operator_account.location` (`static/app.js:1116-1131`, `static/app.js:1534`); `operator_account.json`/`operator_accounts.json` là file dùng chung trong `WORK` (`app/server.py:128-156`). Adapter phải chuyển quyết định mode về server theo quy tắc đã chốt (`docs/DATABASE.md` §3.4: annotator chỉ ghi job được giao, `admin`/`project_manager` read-only trừ khi can thiệp có audit, reviewer không tự duyệt job mình làm, `completed` read-only, `viewer` 403 mở tool G1) và ánh xạ operator account sang user nền tảng, không để file dùng chung quyết định quyền.

### 5.2 Cách nhúng đã chốt cho G1 [đề xuất — cần duyệt]

**Phương án E1 — tab mới qua trang launcher `/platform/launch/<job>` (không dùng iframe)**

- Platform SPA ở `/platform/`; tool giữ tại `/` (không đổi asset root). Bấm mở Job sẽ mở **tab mới** tới `/platform/launch/<job>`; **không dùng iframe**.
- Luồng launcher:
  1. Tab launcher gọi API nền tảng bằng cookie phiên nền tảng (`HttpOnly; Secure; SameSite=Strict`) kèm kiểm tra Origin/CSRF; server kiểm tra membership/quyền với Job.
  2. Server (FastAPI/adapter) kiểm tra quyền theo project/Job và **chế độ** (mục 3.4 `docs/DATABASE.md`): `viewer` bị **403** ngay ở bước mở tool (G1); `annotator` chỉ mở được tool khi được giao job (`jobs.assignee_id`) ở stage `annotation`; `reviewer` ở stage `review`; `admin`/`project_manager` mở được nhưng mặc định `read_only`, ghi phải qua thao tác can thiệp có audit. Server cấp cặp **tool access token + tool refresh token** ngắn hạn, gắn `scope=tool`, `job_id`, `session_id`/`tool_session`; không đưa token vào URL/query/log/referrer.
  3. Launcher ghi token tool vào `localStorage` **chỉ với khoá riêng của tool** (hiện `static/auth.js:12` đọc cặp khoá `brycen3d_access_token`/`brycen3d_refresh_token`), rồi điều hướng tới tool `/`. Platform chỉ dùng cookie HttpOnly; không ghi/đọc localStorage và **không dùng chung khoá lưu** với tool.
- Token tool:
  - Access token `scope=tool` sống ngắn (cấu hình được); refresh token tool gắn đúng `job_id`, **xoay vòng** mỗi lần refresh (token cũ bị thu hồi; từ chối token cũ dùng lại nếu phát hiện).
  - **Thu hồi khi đóng Job** (nút đóng/đổi trạng thái Job hoặc best-effort `pagehide` từ tool), khi đăng xuất, **khi admin khoá user, đổi mật khẩu/reset mật khẩu hoặc đổi vai trò** → thu hồi **toàn bộ** `user_sessions` và `tool_sessions` của user trong cùng transaction (hiện `revoke_all_sessions` chỉ cập nhật `user_sessions`, `app/auth.py:381-391`; phần `tool_sessions` là bổ sung đề xuất). Hết hạn cũng bị từ chối. Token tool không dùng được cho API nền tảng/admin/analytics/models/storage.
  - Server lưu trạng thái session/tool session trong DB (`user_sessions` + `tool_sessions` với `access_mode`, `expires_at`, `last_seen_at`, `revoked_at`, `read_versions` theo `docs/DATABASE.md`); dọn session hết hạn/đã thu hồi khi khởi động/định kỳ; xác thực DB lỗi phải fail closed (không lặp lại nhánh bỏ qua exception ở `app/server.py:818-832`). Cơ chế migration cụ thể chờ duyệt.
- Mở tab tool thứ hai: launcher/SPA phát hiện đang có tab tool hoạt động (hoặc `tool_sessions` còn hiệu lực của user) và **cảnh báo xác nhận** trước khi tiếp tục; nếu tiếp tục, tab mới ghi đè token tool trong localStorage nên tab cũ có thể mất phiên. G1 vẫn khuyến nghị một tab tool hoạt động/trình duyệt; không dùng chung token giữa các Job.
- Allowlist route `scope=tool`: chỉ các cặp method+path có trong bảng adapter 5.3 được phép; **mọi route ngoài bảng adapter trả 403** (kể cả route mới chưa khai báo, `/api/settings`, `/api/browse`, `/api/work-info/admin*`, `/api/platform/*`). Không fallback xuống handler legacy khi route không có trong allowlist.
- Khi **mất kết nối hoặc tool token hết hạn đang có nhãn chưa lưu**: tool phải giữ bản nháp/pending edits trên trang, hiển thị cảnh báo và không tự tải lại làm mất nhãn; sau khi refresh token hợp lệ (rotation) thì cho phép thử lưu lại theo cơ chế version server-side + scene-lock hiện có (server ghi nhớ version đã phát cho `tool_session` trong `read_versions`, không cần tool gửi `expected_version` và không sửa JS tool; xung đột trả `409` kèm `error` tiếng Việt, tool tự hiển thị qua `api()`/`status()`/toast — `static/app.js:136-138,1489-1497`, `static/editor.js:1194-1195,1232-1233,1243-1255` — và giữ bản nháp vì edits chỉ bị xoá khi lưu thành công `static/editor.js:1180,1190,1038-1048`); nếu refresh token hết hạn/bị thu hồi hoặc Job đã đóng thì vẫn giữ bản nháp để người dùng chép/xuất hoặc mở lại Job, không xoá im lặng. **Bổ sung test UI/blackbox cho kịch bản này** (mô phỏng rớt mạng, 401/refresh hết hạn, 409 xung đột khi đang `dirty`/pending edits).
- **Server quyết định chế độ annotation/review** từ vai trò của user trong project (`project_members`) và `jobs.stage`/trạng thái Job; adapter/tool-session trả mode đã quyết định cho tool. Quy tắc đã chốt (chi tiết `docs/DATABASE.md` §3.4): stage `annotation` chỉ `annotator` được giao (`jobs.assignee_id = user.id`) được ghi annotation; `reviewer` ghi review/QA ở stage `review` và **không được approve job mà mình đã làm việc trên đó** (403 + audit); **`admin`/`project_manager` mở tool read-only**, muốn ghi phải bật "can thiệp" có lý do qua endpoint riêng, mỗi lần ghi ghi audit; job `completed` **read-only**, mọi ghi bị từ chối; **`viewer` mở tool bị 403 ở G1**; `annotator` chỉ xem metrics của chính mình. Adapter **ánh xạ `operator_account` sang user nền tảng** (profile tổng hợp theo user/job; không đọc file chung `operator_account.json`/`operator_accounts.json`) và từ chối ghi nếu mode không khớp. Tool-scope không được tự đổi mode bằng `POST /api/operator-account*`. Ma trận quyền là hằng số trong code kèm test endpoint × vai trò; nếu profile operator hiện có không đủ biểu diễn quyết định của server, đề xuất cần duyệt một bản vá nhỏ ở lớp adapter/UI và ghi `docs/NOTES.md` trước khi sửa.
- Điểm 5.1 mục 2 vẫn dùng được: khi mở tab mới, tool tự mở scene duy nhất trong `/api/catalog` của Job (`static/app.js:1292`) nếu adapter trả catalog đúng Job; không dùng iframe và không đặt token nền tảng vào localStorage.
- Phương án cũ E2 (wrapper/bridge) và E3 (origin riêng) không chọn cho G1; E3 vẫn là hướng tăng cường sau nếu cần đa tab thật sự.

### 5.3 Adapter contract [đề xuất]

Adapter nằm giữa tool và nền tảng; cách ly logic:

- **API tương thích Track A** (giữ URL/JSON hiện có) → gọi **service nền tảng** xác thực quyền theo Job → gọi **engine Track A** (các hàm/transaction hiện có) → ghi DB version + workspace files.
- Mapping chính:

| Tool gọi (legacy) | Nguồn hiện tại [xác minh] | Hành vi adapter [đề xuất] |
|---|---|---|
| `GET /api/catalog`, `/api/scenes` | `app/server.py:1035-1070` | Trả catalog rút gọn chỉ gồm scene của Job (từ `scenes`/manifest DB), đúng shape hiện có. |
| `GET /api/scene`, `/api/frame` | `app/server.py:1050-1072` | Map `scene.id` → `job.scene_id`; kiểm tra quyền user với project/job. |
| `GET /asset/<key>` | `app/server.py:413-420,1076` | Phục vụ file đã import, kiểm tra asset thuộc Job; không dùng path tùy ý. |
| `GET/POST /api/annotation`, `/api/annotation/batch` | `app/server.py:1399-1435` | Giữ schema/response Track A (`app/annotation_store.py:3-8`, `app/server.py:1415`); luồng chốt tại `docs/DATABASE.md` §5.1: kiểm tra tool session + mode + scene-lock (`423` như cũ), `pg_advisory_xact_lock(job, scene, frame)`, đối chiếu version server nhớ trong `tool_sessions.read_versions`, ghi file tạm + `os.replace`, `INSERT` version mới + prune retention (20 bản + ghim) + activity/audit trong transaction, commit; lệch trả `409` JSON `{error}` (tool tự hiển thị, không sửa JS); batch khóa frame tăng dần, rollback cả batch khi một frame xung đột; startup cleanup file tạm/đối soát DB ↔ workspace. |
| `/api/review`, `/api/review-errors`, `/api/qa/*`, `/api/annotation-keys`, `/api/annotation-fixed`, `/api/annotation-rotation-lock` | `app/server.py:1436-1563` | Chạy engine hiện có; kiểm tra mode (`reviewer` ở stage `review`; `completed` read-only; `admin`/`project_manager` chỉ khi `intervene` + audit); ghi trực tiếp `activity_events` (+ upsert ngày) và `audit_logs` khi can thiệp; không đổi định dạng file Track A. |
| `/api/scene-lock` | `app/server.py:1315-1335`, `core/scene_lock.py:13-20` | Giữ nguyên lease 120s và hành vi Track A; gia cố kiểm tra quyền Job/tool session; không thay scene-lock bằng DB ở G1. |
| `/api/ontology` | `app/server.py:1389-1398` | Trả labels project (mục 3.4/3.2 `docs/DATABASE.md`); không cho ghi ontology toàn cục từ tool job; API nền tảng chặn xoá/bớt nhãn đang được sử dụng (`409`, audit). |
| `/api/settings`, `/api/browse`, `/api/operator-account*`, `/api/work-info/admin*` | `app/server.py:1292-1298`, `1564-1653` | Bị từ chối/khóa trong tool-scope; nền tảng quản lý cấu hình qua API riêng. |
| `GET/POST /api/session`, `/api/preferences` | `app/server.py:1564-1600` | Trả preference/session của user/job (hoặc workspace job trong G1); xem quyết định per-user ở `docs/DATABASE.md`. |

- Ghi chú: các đường dẫn trên là **contract tool nhìn thấy**; service nội bộ của nền tảng dùng route mới (`/api/jobs/{job_id}/annotations`…) để import/export/models gọi, tránh trùng logic.
- **Mọi thao tác thành công qua adapter** ghi `activity_events` trực tiếp (partition tháng) và upsert `activity_daily_summary` trong/ngay sau transaction nghiệp vụ; `audit_logs` append-only ghi cho thao tác bảo mật/can thiệp/đổi quyền/khoá user/chặn nhãn; adapter dùng role DB `app` không có `UPDATE/DELETE/TRUNCATE` trên `audit_logs`.
- **Revoke & cleanup:** đóng Job/thu hồi session/đổi vai trò/khoá user/đổi-reset mật khẩu → thu hồi `user_sessions` + `tool_sessions`; request tool-scope kế tiếp bị 401/403 (fail closed nếu DB lỗi); startup dọn file tạm, session hết hạn/đã revoke và đối soát workspace ↔ DB `is_current` (chi tiết `docs/DATABASE.md` §5.1).

---

## 6. Danh sách endpoint

### 6.1 Endpoint hiện có — auth FastAPI [xác minh]

| Method | Path | Vị trí | Ghi chú |
|---|---|---|---|
| POST | `/api/auth/login` | `server/routers/auth.py:24,125-126` | Bọc `authenticate_user`; trả access/refresh; mặc định `expires_in: 3600` (`server/routers/auth.py:39`) trong khi access token 30 phút (`server/config.py:31`, `app/auth.py:28`). |
| POST | `/api/auth/logout` | `server/routers/auth.py:182-183` | Gọi `revoke_session` (`server/routers/auth.py:19` import). |
| GET | `/api/auth/me` | `server/routers/auth.py:215` | Xác thực Bearer qua `get_current_user` (`server/routers/auth.py:73-120`). |
| POST | `/api/auth/refresh` | `server/routers/auth.py:235` | Luân chuyển/revoke refresh cũ (`server/routers/auth.py:269-278`). |
| GET | `/api/auth/health` | `server/routers/auth.py:290` | Health module auth. |
| GET | `/health` | `server/main.py:40-48` | Khác `/api/health` của legacy (`docker-compose.yml:61`). |
| GET | `/` | `server/main.py:51-59` | Trả metadata JSON, không serve UI. |

- Router prefix `/api/auth` (`server/routers/auth.py:24`); Bearer security `HTTPBearer(auto_error=False)` (`server/routers/auth.py:25`); CORS `BACKEND_CORS_ORIGINS` hardcode localhost/domain mẫu (`server/main.py:28-34`, `server/config.py:41-45`).
- Cấu hình mặc định chưa an toàn: `JWT_SECRET`/`SECRET_KEY` có default `dev-secret-change-in-production` (`server/config.py:28-29`, `app/auth.py:26`), và startup in `DATABASE_URL` ra log (`server/main.py:14`).
- **Quyết định G1**: nginx chuyển toàn bộ `/api/auth/*` sang FastAPI (`server/routers/auth.py`); các route auth legacy trong `app/server.py` (`app/server.py:943-960,1123-1272`) không còn public/không expose qua nginx. Đây là thay đổi bảo mật, đã ghi lý do vào `docs/NOTES.md`, chờ duyệt; sau khi đổi phải chạy UI gate (`test_ui_gate.py`) kiểm tra luồng login/refresh/logout của tool.

### 6.2 Endpoint legacy Track A (contract tương thích) [xác minh]

| Nhóm | Route (rút gọn) | Vị trí |
|---|---|---|
| Auth | Legacy `POST /api/auth/login`, `/logout`, `/refresh`, `/me`; GET `/api/auth/me` (không còn public/expose) | `app/server.py:943-960,1123-1272`; nginx chuyển `/api/auth/*` sang FastAPI `server/routers/auth.py:24` |
| Catalog/scene/frame | `GET /api/catalog`, `/api/scenes`, `/api/scene`, `/api/frame` | `app/server.py:1035-1072` |
| Asset/static | `GET /asset/<uuid>`, `/`, `/app.js`, `/style.css`, các JS khác | `app/server.py:914-918,1076-1080` |
| Annotation | `GET/POST /api/annotation`, `/api/annotation/batch`, `/api/annotation/bulk-delete`, `/api/annotation-keys`, `/api/annotation-fixed`, `/api/annotation-rotation-lock`, `/api/annotation-locks` | `app/server.py:1021-1032,1399-1520` |
| Review/QA | `/api/review`, `/api/review-errors`, `/api/review/tag-percent`, `/api/review-history`, `/api/qa/*` | `app/server.py:1525-1563` |
| Preferences/session/settings/ontology | `/api/preferences`, `/api/session`, `/api/settings`, `/api/ontology` | `app/server.py:1564-1600`, `1389-1398` |
| Work info/time | `/api/work-info`, `/api/work-info/admin*`, `/api/work-time`, `/api/work-config` | `app/server.py:1275-1312` |
| Lock/lifetime | `/api/scene-lock`, `/api/instance`, `/api/app-lifetime` | `app/server.py:1313-1335` |
| Import/export/local | `/api/import`, `/api/download`, `/api/connect`, `/api/login`, `/api/export`, `/api/browse`, `/api/pause`, `/api/resume`, `/api/stop` | `app/server.py:1521-1653` |

Lưu ý bảo mật [xác minh]: danh sách public GET/POST hiện gồm `/api/auth/`, `/api/health`, `/api/instance`, `/api/scenes`, `/api/scene`, `/api/work-config`, `/api/ontology`, `/api/preferences`, `/api/annotation-locks`, `/api/app-lifetime`, `/api/browse` (`app/server.py:926-931,1109-1114`); trong đó `/api/scene`, `/api/ontology`, `/api/preferences`, `/api/annotation-locks`, `/api/browse` không nên public. Kiểm tra Origin bị comment (`app/server.py:1094-1096`). Đây là các mục G0 phải sửa trước G1 (mục 10). Ngoài ra từ G1, `/api/auth/*` do nginx chuyển sang FastAPI; danh sách public legacy không được chứa `/api/auth/` nữa và legacy auth không được gọi trực tiếp.

### 6.3 Endpoint nền tảng đề xuất [đề xuất — chưa triển khai]

Tất cả dưới tiền tố `/api/platform` (nginx route sang FastAPI; D1); dùng JSON, phân trang, mã lỗi RFC7807 hoặc JSON thống nhất; mọi truy vấn kiểm tra quyền theo membership/project ở server (chống IDOR).

| Nhóm | Endpoint đề xuất | Ghi chú |
|---|---|---|
| Auth/self | `GET /api/auth/me`, `POST /api/auth/refresh`, `POST /api/auth/logout` (tái dùng endpoint hiện có) | Không tạo hệ auth thứ hai; dùng chung `app/auth.py`. |
| Admin user/role | `GET/POST /api/platform/users`; `GET/PATCH /api/platform/users/{id}`; `POST /api/platform/users/{id}/lock`; `POST /api/platform/users/{id}/unlock`; `POST /api/platform/users/{id}/reset-password`; `POST /api/platform/users/{id}/role`; `GET /api/platform/roles`; `GET /api/platform/audit-logs?actor=&action=&from=&to=&page=` | Lõi PLATFORM §2.1; audit log chỉ admin (append-only); **không hard-delete user** — chỉ khoá/mở/đổi vai trò/reset mật khẩu; các thao tác này thu hồi **toàn bộ** `user_sessions` + `tool_sessions` của user và ghi `audit_logs`; vai trò toàn cục chỉ `admin`/`user`; không trả password hash/token. |
| Projects | `GET/POST /api/platform/projects`; `GET/PATCH/DELETE /api/platform/projects/{id}`; `GET/POST /api/platform/projects/{id}/labels`; `DELETE /api/platform/projects/{id}/labels/{label}`; `GET/POST/DELETE /api/platform/projects/{id}/members` | Lọc theo membership; project `dimension` (`2d`,`3d`) + `annotation_type` (`bb`,`ss`); vai trò project ở `project_members.project_role` (`project_manager`,`annotator`,`reviewer`,`viewer`); xoá/bớt nhãn đang dùng → `409` + audit. |
| Tasks | `GET/POST /api/platform/projects/{id}/tasks`; `GET/PATCH /api/platform/tasks/{id}` | Task thuộc project. |
| Jobs | `GET/POST /api/platform/tasks/{id}/jobs`; `GET/PATCH /api/platform/jobs/{id}`; `POST /api/platform/jobs/{id}/assign`; `POST /api/platform/jobs/{id}/stage`; `POST /api/platform/jobs/{id}/open`; `POST /api/platform/jobs/{id}/close`; `POST /api/platform/jobs/{id}/intervene`; `POST /api/platform/jobs/{id}/approve` | `open` kiểm tra mode: `viewer` 403 G1; `annotator` chỉ job được giao; `admin`/`project_manager` mặc định read-only; cấp cặp tool token ngắn hạn (`scope=tool`, `job_id`, `tool_session`, `access_mode`) cho launcher; `close` thu hồi tool session; mở tab tool thứ hai cảnh báo xác nhận; route ngoài allowlist 403. `intervene` (admin/project_manager, bắt buộc `reason`, job chưa `completed`) đổi `access_mode='intervene'` + ghi `audit_logs` (`job.intervene`), mọi lần ghi sau đó ghi audit; `approve`/chuyển stage kiểm tra reviewer không phải người đã làm việc trên job (403 + audit `job.approve_blocked`), ghim phiên bản annotation khi chuyển stage/`completed`; `completed` read-only. |
| Intervention | `POST /api/platform/jobs/{id}/intervene` (nội bộ/launcher); `GET /api/platform/jobs/{id}/intervention` (trạng thái) | Chỉ `admin`/`project_manager`; không áp dụng cho job `completed`; kết thúc tool session/đóng job/hết hạn thì thu hồi, quay lại `read_only`. |
| Upload/import | `POST /api/platform/imports` (upload file/thư mục theo chunk); `POST /api/platform/imports/zip` (chunk/init/complete); `GET /api/platform/imports/{id}`; `GET /api/platform/imports/{id}/errors` | G1 nhập (a)(b); chống zip-slip/zip-bomb; lưu `import_jobs`. |
| Storage connections | `GET/POST /api/platform/storage-connections`; `PATCH/DELETE /api/platform/storage-connections/{id}`; `POST /api/platform/storage-connections/{id}/test`; `POST /api/platform/imports/scan` | G2; chỉ admin; credential mã hoá, không trả lại plaintext/log. |
| Annotations nội bộ | `GET /api/platform/jobs/{job_id}/scenes/{scene_id}/annotations`; `GET /api/platform/annotations/{job_id}/versions?frame=`; `GET/PUT /api/platform/jobs/{job_id}/annotations/{frame}` (nội bộ) | Tool vẫn gọi đường dẫn legacy qua adapter; endpoint này cho import/export/analytics. `versions` chỉ trả các bản còn giữ theo retention (20 bản gần nhất + ghim `stage_transition`/`completed`); ghi nội bộ cũng theo advisory lock + version + `409`/read-only rule; `completed` từ chối ghi. |
| Export | `POST /api/platform/jobs/{job_id}/exports`; `GET /api/platform/exports/{id}`; `GET /api/platform/exports/{id}/download` | G2; 3D BB dùng exporter hiện có (`app/annotation_store.py:2365`, `app/server.py:1521-1523`). |
| Models | `GET/POST /api/platform/models`; `GET/PATCH/DELETE /api/platform/models/{id}`; `POST /api/platform/models/{id}/test`; `GET/POST/DELETE /api/platform/projects/{id}/models` | Chỉ đăng ký/cấu hình/kiểm tra kết nối; không upload/chạy code model. |
| Analytics | `GET /api/platform/analytics/summary?from=&to=&project_id=&task_id=&user_id=`; `GET /api/platform/analytics/daily?from=&to=&project_id=&task_id=&user_id=`; `GET /api/platform/analytics/activity`; `GET /api/platform/analytics/export.csv` | Đọc `activity_daily_summary` cho tổng hợp ngày + `activity_events` (partition tháng) khi cần chi tiết; phân quyền theo project; **annotator bị server ép `user_id=self`** (chỉ metrics của mình), admin xem toàn bộ, project_manager xem project mình, reviewer xem review metrics, viewer read-only. |
| Activity/audit | `GET /api/platform/activity`; audit dùng endpoint admin ở trên | Adapter/service ghi trực tiếp `activity_events` + upsert `activity_daily_summary`; `audit_logs` append-only (role `app` chỉ INSERT/SELECT), ghi trong transaction với thao tác bảo mật/can thiệp. |
| Health | `/health` (FastAPI), `/api/health` (legacy) | Cần align khi cutover (`docs/PROGRESS.md:229`). |

---

## 7. Đăng nhập và luồng token cho công cụ

### 7.1 Hiện trạng [xác minh]

```mermaid
sequenceDiagram
  participant B as Browser (static/auth.js)
  participant L as Legacy app/server.py
  participant F as FastAPI server/routers/auth.py
  participant D as PostgreSQL
  B->>L: POST /api/auth/login {username,password}
  L->>D: authenticate_user + INSERT user_sessions
  L-->>B: access_token, refresh_token, expires_in=3600
  B->>B: localStorage access/refresh
  B->>L: GET /api/... + Authorization: Bearer
  L->>D: hash_token -> user_sessions.revoked_at, get_user_by_id active
  B->>L: POST /api/auth/refresh
  L->>D: validate refresh, revoke cũ, tạo session mới
```

- Token HS256, access 30 phút, refresh 7 ngày, bcrypt 12 rounds (`app/auth.py:26-30`, `server/config.py:30-33`).
- Legacy login trả `expires_in: 3600` (`app/server.py:1161`) trong khi access token sống 30 phút (600 giây? 30*60=1800 giây) — sai lệch hiển thị; FastAPI `LoginResponse` cũng mặc định 3600 (`server/routers/auth.py:39`). Đề xuất sửa thống nhất khi chuyển sang wrapper (ghi chú, không sửa code bây giờ).
- Mọi request protected của legacy truy vấn `user_sessions` để check revoke (`app/server.py:818-832`) + `get_user_by_id` (`app/server.py:834-836`); FastAPI `get_current_user` tái tạo semantics (`server/routers/auth.py:73-120`).
- Refresh token rotation/revoke cũ có ở cả hai phía (`app/server.py:1221-1272`, `server/routers/auth.py:269-278`).
- Logout revoke theo access token và/hoặc refresh token (`app/server.py:1173-1198`).

### 7.2 Luồng đăng nhập/token đã chốt cho nền tảng + công cụ [đề xuất — cần duyệt]

Nguyên tắc đã chốt (thay cho các phương án T1/T2 cũ):

- **Nền tảng (Platform SPA)**: đăng nhập qua FastAPI `/api/auth/*`; token phiên nền tảng lưu trong cookie **`HttpOnly; Secure; SameSite=Strict`** (không lộ cho JS). Mọi request ghi/đọc nhạy cảm kiểm tra **Origin/CSRF** ngay từ G1; CORS dùng allowlist domain thật, không `*` khi có credentials.
- **Tool 3D**: giữ `localStorage` **chỉ cho token tool** (khoá riêng của tool như `static/auth.js:12`), không lưu token nền tảng trong localStorage; nền tảng **không dùng chung khoá lưu** với tool. Token tool có `scope=tool`, gắn `job_id` + `tool_session`, không dùng được cho API nền tảng/admin/analytics/models/storage.
- **Mở tool**: bấm mở Job từ Platform SPA mở **tab mới** tới trang launcher `/platform/launch/<job>` (không dùng iframe). Launcher gọi API nền tảng bằng cookie + CSRF/Origin, server kiểm tra membership/quyền Job, cấp cặp tool access + refresh token, ghi vào `localStorage` khoá tool rồi điều hướng tới `/`. Không đưa token vào URL/query/log/referrer.
- **Vòng đời token tool**: access token ngắn hạn (cấu hình được); refresh token tool gắn đúng `job_id`, **xoay vòng** mỗi lần refresh (token cũ bị thu hồi, từ chối dùng lại); **thu hồi khi đóng Job** (nút đóng/đổi trạng thái Job hoặc best-effort `pagehide`), khi đăng xuất, và **khi admin khoá user, đổi mật khẩu/reset mật khẩu hoặc đổi vai trò** → thu hồi **toàn bộ** `user_sessions` + `tool_sessions` của user; hết hạn bị từ chối. Lưu `user_sessions` + `tool_sessions` (`access_mode`, `expires_at`, `last_seen_at`, `read_versions`, `revoked_at` — xem `docs/DATABASE.md` §3.2). Tool session có `expires_at` không muộn hơn session cha; `last_seen_at` cập nhật có giới hạn tần suất; startup/định kỳ dọn session hết hạn/đã revoke; xác thực DB lỗi → fail closed (không bỏ qua như nhánh exception của `require_auth` hiện tại `app/server.py:818-832`).
- **Mở tab tool thứ hai**: launcher/SPA phát hiện đang có tab tool hoạt động (`tool_sessions` còn hiệu lực) và **cảnh báo xác nhận** trước khi tiếp tục; nếu tiếp tục, tab mới ghi đè token tool trong localStorage nên tab cũ có thể mất phiên.
- **Allowlist route `scope=tool`**: chỉ các cặp method+path trong bảng adapter 5.3 được phép; **mọi route ngoài bảng adapter trả 403** (kể cả `/api/settings`, `/api/browse`, `/api/work-info/admin*`, `/api/platform/*`); không fallback xuống handler legacy.
- **Chế độ annotation/review**: server quyết định từ vai trò user trong project (`project_members.project_role`) + vai trò toàn cục (`admin`/`user`) và giai đoạn/trạng thái Job (`jobs.stage`), không phụ thuộc file `operator_account*.json` dùng chung; adapter ánh xạ `operator_account` sang user nền tảng và từ chối ghi nếu mode không khớp. Quy tắc đã chốt (`docs/DATABASE.md` §3.4): chỉ `annotator` được giao (`jobs.assignee_id`) ghi được annotation ở stage `annotation`; `reviewer` ghi review/QA ở stage `review` và không được duyệt job mình đã làm (403 + audit); `admin`/`project_manager` mở tool **read-only**, muốn ghi phải bật can thiệp (`intervene`) có lý do + audit mọi lần ghi; job `completed` **read-only**; `viewer` **403** mở tool ở G1; `annotator` chỉ xem metrics của mình. Ma trận quyền là hằng số code + test endpoint × vai trò.
- **Rủi ro mất kết nối/hết hạn/xung đột khi đang có nhãn chưa lưu**: bắt buộc giữ bản nháp trên trang, cảnh báo, không tự tải lại làm mất nhãn; tool không gửi `expected_version` nên server ghi nhớ version đã phát theo `tool_session.read_versions` (ghi nhận mỗi khi trả dữ liệu annotation cho tool) và kiểm tra dưới advisory lock `(job, scene, frame)` khi lưu (`docs/DATABASE.md` §5.1). Xung đột trả `409` JSON `{error}` tiếng Việt; tool tự hiển thị qua `api()` (`static/app.js:136-138`), `status('Lỗi lưu ...', true)` (`static/editor.js:1194-1195,1232-1233`,`:242`) và toast lưu thất bại (`static/editor.js:1243-1255`, `static/app.js:1489-1497`), giữ bản nháp vì chỉ xoá pending khi lưu OK (`static/editor.js:1180,1190,1038-1048`) — **không sửa JS tool**. Sau khi refresh token hợp lệ thì thử lưu lại; nếu refresh hết hạn/bị thu hồi hoặc Job đã đóng thì vẫn giữ bản nháp để người dùng chép/xuất. Có test UI/blackbox cho các kịch bản này.
- **Auth routing**: nginx chuyển `/api/auth/*` sang FastAPI (`server/routers/auth.py`); legacy auth (`app/server.py:943-960,1123-1272`) không còn public. Đây là thay đổi bảo mật, ghi lý do vào `docs/NOTES.md`, chờ duyệt; chạy UI gate để kiểm tra.

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant P as Platform SPA (/platform)
  participant API as Platform API (FastAPI)
  participant D as PostgreSQL
  participant L as Launcher /platform/launch/<job> (tab mới)
  participant T as Tool 3D (tab "/", Track A)

  U->>P: Đăng nhập
  P->>API: POST /api/auth/login (Origin/CSRF check)
  API->>D: xác thực + user_sessions
  API-->>P: Set-Cookie HttpOnly; SameSite=Strict
  U->>P: Bấm mở Job
  P->>L: Mở tab mới /platform/launch/<job> (không iframe)
  L->>API: POST /api/platform/jobs/{id}/open (cookie + Origin/CSRF)
  API->>D: kiểm tra membership/quyền/mode (viewer 403 G1; annotator phải được giao; admin/PM read_only); tạo user_sessions + tool_sessions (job_id, access_mode, expires_at, read_versions)
  API-->>L: tool_access_token + tool_refresh_token (scope=tool, job_id, ngắn hạn)
  L->>T: ghi token tool vào localStorage khoá riêng của tool rồi điều hướng "/"
  T->>API: GET /api/catalog (Bearer tool token)
  API-->>T: chỉ scene của Job (allowlist check)
  T->>API: GET /api/annotation... (adapter ghi read_versions theo tool_session)
  T->>API: POST /api/annotation / batch (tool token + _scene_lock_token)
  API->>D: kiểm tra tool session/mode/scene-lock; advisory lock (job, scene, frame); đối chiếu read_versions
  alt lệch version
    API-->>T: 409 {"error": "..."} (tool hiển thị lỗi, giữ bản nháp)
  else khớp
    API->>D: ghi file tạm + rename; INSERT version + prune + activity/audit; COMMIT
    API-->>T: response tương thích Track A
  end
  T->>API: POST /api/auth/refresh (rotation refresh token tool)
  API->>D: thu hồi refresh cũ, cấp cặp mới; từ chối token cũ dùng lại
  U->>P: Đóng Job / đăng xuất / admin khoá user-đổi mật khẩu-đổi vai trò
  P->>API: POST /api/platform/jobs/{id}/close (thu hồi tool_sessions)
  API->>D: revoke tool session + toàn bộ user_sessions/tool_sessions của user liên quan
```

Lưu ý: `docs/PLATFORM_REQUIREMENTS.md:48` yêu cầu `JWT_SECRET` không có default ở production; hiện `server/config.py:29` và `app/auth.py:26` còn default -> phải fail-fast ở G0. Không chép/ghi lại giá trị bí mật nào vào tài liệu/log. Không dùng iframe, không đặt token nền tảng vào localStorage, không dùng chung khoá lưu giữa nền tảng và tool.

---

## 8. Đánh giá tải và khả năng mở rộng

### 8.1 Thông số đã xác minh

- Quy mô mục tiêu: 1.000 tài khoản, 100 concurrent users, server 40 vCPU / 256 GB RAM, không GPU (`docs/REQUIREMENTS.md:150-176` có bảng sizing; dòng 20-24 `docs/REQUIREMENTS.md` ghi 1,000 accounts, 100 concurrent, horizontal).
- Resource hiện tại: nginx 2 vCPU/256M; app 4 vCPU/2G; db 6 vCPU/8G (`docker-compose.yml:19-24,52-59,78-85`). Chưa có `replicas`; compose không có Redis/worker.
- Frame point cloud 6–15 MB theo yêu cầu `docs/PLATFORM_REQUIREMENTS.md:63`; client tải trọn file và decode bằng Web Worker, cache LRU 128MB/8 entry (`static/point-cache.js:6,51-65`).
- Server chỉ stream file và xử lý JSON/metadata; không decode point cloud trên server (hiện trạng `app/server.py:1076,914-918`; `static/point-cache.js:71` là fallback decode phía client).
- Ghi nhãn: mỗi `POST /api/annotation` ghi một frame; `POST /api/annotation/batch` ghi nhiều frame; body limit 20MB cho `/api/annotation/batch` và `/api/review-errors`, 128MB cho `/api/qa/*`, còn lại 2MB (`app/server.py:1097-1103`); nginx `client_max_body_size 128M` (`nginx.conf:84`).
- Rate limit hiện tại: api 100r/s, login 5r/s, static 200r/s (`nginx.conf:62-64`); timeout proxy 300s (`nginx.conf:75`); `/ws/` timeout 86400 nhưng chưa thấy route WebSocket trong legacy GET/POST.
- Lưu annotation hiện không kiểm tra version khi ghi đè (`app/annotation_store.py:599-658`), chỉ lock file/lease 120s (`core/scene_lock.py:13-20`) và `RLock` trong tiến trình (`app/annotation_store.py:62`). Adapter G1 bổ sung `pg_advisory_xact_lock(job, scene, frame)` + đối chiếu `tool_sessions.read_versions` + `409` khi lệch (mục 5.2/5.3, `docs/DATABASE.md` §5.1); không đổi engine Track A. Retention `annotations` giữ 20 bản gần nhất/frame + bản ghim (`stage_transition`,`completed`) nên tăng trưởng DB bị chặn trên; `activity_events` chia partition tháng + `activity_daily_summary` để Analytics không quét toàn bộ log.
- Ghi annotation đi qua adapter: mỗi save là một transaction có advisory lock + ghi file tạm/rename + `INSERT` version; batch chunk nhiều frame là một transaction, khóa theo `frame_no` tăng dần. `activity_events`/daily summary ghi trong cùng transaction khi có DB write; audit append-only (`app` role chỉ INSERT/SELECT).

### 8.2 Ước tính [đề xuất, cần đo thực tế]

Các giả định ghi rõ:

| Kịch bản | Giả định | Băng thông đọc point cloud ước tính | Nhận xét |
|---|---|---|---|
| Trung bình | 100 user active; mỗi user tải 1 frame mỗi 30 giây; frame 10 MB; cache hit 0% | 100 × 10 MB / 30s ≈ 33 MB/s ≈ 267 Mbps | Trong khả năng LAN 1–10 Gbps; cache client 128MB/8 entry làm giảm mạnh tải khi lùi/tiến frame. |
| Cao | 100 user; 1 frame mỗi 10 giây; frame 15 MB; cache hit 50% | 50 × 15 MB / 10s ≈ 75 MB/s ≈ 600 Mbps | Cần theo dõi NIC/disk/nginx; nên bật cache HTTP cho asset bất biến (xem dưới). |
| Ghi annotation | 100 user; 2 lần lưu/giây/user; JSON nhỏ vài chục–vài trăm KB | ~200 request/s + DB write | Cần connection pool/psycopg2 hợp lý; hiện `get_db_connection()` mở kết nối mới mỗi lần (`app/auth.py:70-72`), cần benchmark/tối ưu. |

- **Client cache/HTTP cache**: asset URL có UUID (`app/server.py:413-420`) nhưng `serve()` trả `Cache-Control: no-cache` (`app/server.py:917`), nên reload có thể tải lại. Tối ưu đề xuất (cần duyệt vì chạm Track A): cache immutable cho `/asset/<uuid>` đã tồn tại, ETag; giữ điểm nhạy cảm `no-store` cho API JSON.
- **CPU/RAM server**: không tốn CPU decode point cloud; chi phí chính là Python request/JSON, auth DB query mỗi request (`app/server.py:818-836`), Postgres và I/O đọc file. 40 vCPU/256GB đủ về lý thuyết, nhưng `ThreadingHTTPServer` + GIL có thể nghẽn CPU trước khi hết RAM; cần load test 100 concurrent trước khi khẳng định.
- **Đĩa**: dung lượng dữ liệu (GB) chưa có trong `docs/DISCOVERY.md` (câu hỏi mở dòng 68-75). Cần tính thêm bản sao workspace/backups/DB; theo dõi tỉ lệ tăng.
- **Mở rộng ngang**: legacy giữ state trong bộ nhớ per-process (`SCENES`, `FILES` ở `app/server.py:72,74`; `AssetCache` per-process `app/server.py:724`) và asset URL chỉ tra trong `FILES` của process; nếu chạy nhiều replica sau nginx sẽ lỗi 404 `/asset/<uuid>` hoặc trạng thái lệch nếu không có sticky session/shared asset registry. Vì vậy **G1 khuyến nghị 1 replica app**; chỉ scale ngang sau khi:
  1) chuyển mapping asset/state sang DB/shared store hoặc sticky session (cần đánh giá);
  2) scene lock dùng cơ chế an toàn đa tiến trình (file lock trên FS hỗ trợ atomic hoặc DB lock);
  3) storage dùng chung `/mnt/data/workspace` và uploads; kiểm tra hiệu năng.
- **Worker/queue**: task dài hiện có `AnnotationBackupWorker` (`app/server.py:1663-1700,1737-1738`) và `XMLBackupWorker` (`app/server.py:1734-1736`), chạy thread trong app; G1/G2 thêm giải nén ZIP, quét LAN, export. Xem quyết định mục 10.

---

## 9. Bản đồ tính năng F1–F30 (Track A) và màn hình Track B [đề xuất]

- `docs/FEATURES.md` hiện chưa có cột Track; theo `docs/PLATFORM_REQUIREMENTS.md:12`, G0 cần thêm cột Track (A/B). Các dòng tham chiếu trong `docs/FEATURES.md:5-34` được ghi trước khi có auth layer và trước các thay đổi dòng trong `app/server.py`; khi cập nhật G0 phải rà lại đường_dẫn:dòng.
- Đề xuất phân loại: **F1–F30 đều là Track A** (hành vi hiện có, giữ nguyên). Các tính năng nền tảng mới là Track B (B01… tương ứng PLATFORM §2).

| Nhóm F | Tính năng Track A hiện có | Adapter/điểm chạm dự kiến [đề xuất] |
|---|---|---|
| F1–F4 | Khởi server, catalog/scene/frame (`docs/FEATURES.md:5-8`) | Tool vẫn khởi động như cũ; khi trong Job, adapter `/api/catalog`, `/api/scene`, `/api/frame` lọc theo Job (`static/app.js:1292`). |
| F5–F7 | Annotation CRUD, batch, keys/fixed/rotation/locks (`:9-11`) | Chạy nguyên engine `AnnotationStore` (`app/annotation_store.py:599-658,679+`); thêm version/lock check ở adapter + DB. |
| F8–F11 | Review state, review errors, QA, tag percent (`:12-15`) | Giữ API/engine; đồng bộ sự kiện sang `activity_events`; không đổi UI. |
| F12–F16 | Preferences, session, settings, ontology, operator account (`:16-20`) | Adapter map ontology project labels; settings/operator/admin bị giới hạn trong tool-scope; preferences/session theo user (quyết định ở DATABASE.md). |
| F17–F19 | Work info, work info admin, work time (`:21-23`) | Giữ nguyên trong workspace Job; tổng hợp vào `activity_events`/analytics; chú ý source read-only LAN. |
| F20–F21 | Scene lock lease, app lifetime (`:24-25`) | Giữ scene-lock Track A; app-lifetime phù hợp single-instance/browser page, cần xem lại khi nhiều user/server. |
| F22–F26 | Import/download/browse, export, pause/resume/stop, asset, static UI (`:26-30`) | Track A giữ nguyên; nền tảng bổ sung API import/export riêng cho Job; G0 sửa bảo mật `/api/browse`. |
| F27–F30 | Undo/redo, activity log, XML snapshot worker, work config (`:31-34`) | Giữ code core; F28 ghi thêm `activity_events`; F29 worker chuyển dần sang `services/worker` nếu chọn W2/W3. |

Màn hình Track B [đề xuất, học bố cục CVAT, dùng thương hiệu BRYCEN]:
1. Đăng nhập; 2. Projects (danh sách + tạo/sửa, badge 2D/3D, labels, members); 3. Tasks/Jobs (bảng, lọc trạng thái, gán người, mở công cụ); 4. Models (đăng ký/cấu hình/test kết nối/gắn project); 5. Analytics (bộ lọc ngày/user/project/task, biểu đồ/bảng, xuất CSV); 6. Admin (users, roles, khoá/reset mật khẩu, audit log, storage connections).

---

## 10. Các điểm cần quyết định trước khi viết code

### 10.1 Bảo mật G0 (bắt buộc theo PLATFORM §5; mọi thay đổi ghi `docs/NOTES.md`, chờ duyệt)

| # | Vấn đề đã xác minh | Hướng xử lý đề xuất | Bằng chứng |
|---|---|---|---|
| S1 | `/api/browse` đang public ở cả GET/POST; `list_subdirectories` nhận `path` tùy ý, không thấy kiểm tra thư mục gốc/chặn symlink; bản Docker headless từng ghi nhận `POST /api/browse` dùng hộp thoại GUI không chạy (`docs/NOTES.md:365-385`) | Bắt buộc đăng nhập + quyền admin; chỉ trong root cho phép; resolve path và chặn `..`/symlink; không dùng hộp thoại GUI trong Docker. | `app/server.py:926-931,1081-1085,1109-1114,1650-1653`; `app/folder_picker.py:16-49` |
| S2 | Kiểm tra Origin bị comment; nginx đang set `Access-Control-Allow-Origin: *` kèm `Allow-Credentials: true` (không hợp lệ/không an toàn khi dùng cookie) | Khôi phục kiểm tra Origin hoặc CSRF token; cấu hình CORS allowlist theo domain thật; bỏ `*` khi có credentials. | `app/server.py:1094-1096`; `nginx.conf:126-143,152-165` |
| S3 | `JWT_SECRET` có default ở cả FastAPI/legacy; startup FastAPI in `DATABASE_URL` | Fail-fast nếu thiếu `JWT_SECRET` ở production; không log secret/URL có mật khẩu. | `server/config.py:28-29`; `app/auth.py:26`; `server/main.py:14` |
| S4 | Mật khẩu admin bị ghi trong `docs/PROGRESS.md:214` (không chép lại giá trị) | Xoá khỏi tài liệu; xoá lịch sử git nếu đã commit; đổi mật khẩu admin; ghi `docs/NOTES.md`. | `docs/PLATFORM_REQUIREMENTS.md:49`; `docs/PROGRESS.md:214` |
| S5 | `/uploads/` được nginx phục vụ trực tiếp, không auth | Chỉ phục vụ file qua API có kiểm tra quyền hoặc dùng signed URL/route nội bộ; không expose trực tiếp toàn bộ `/uploads/`. | `nginx.conf:114-120` |
| S6 | Nhiều route nhạy cảm nằm trong public list (`/api/scene`, `/api/ontology`, `/api/preferences`, `/api/annotation-locks`, `/api/app-lifetime`, `/api/browse`) | Rà soát, chỉ giữ public tối thiểu (login/health/instance nếu thật cần); route còn lại bắt buộc auth. | `app/server.py:926-931,1109-1114` |
| S7 | Upload/import/Drive/Box/model chưa có hoặc chưa chống tấn công | Khi làm G1/G2: chống zip-slip/zip-bomb (giới hạn dung lượng, số file, độ sâu), chỉ nhận đuôi cho phép, chặn SSRF, mã hoá credential Drive/Box, không ghi log secret, giới hạn model endpoint/timeout/kích thước. | `docs/PLATFORM_REQUIREMENTS.md:50-51` |
| S8 | Rà soát `innerHTML` trong `static/app.js`: 3 vị trí (`static/app.js:742,767` gán chuỗi SVG tĩnh; `static/app.js:1531` dùng `select.innerHTML` chuỗi tĩnh rồi tạo `<option>` bằng `textContent`) — thêm `static/auth.js:43` (overlay HTML tĩnh) và `static/review-errors.js` (nhiều vị trí SVG/HTML tĩnh, dữ liệu động dùng `textContent`) | **Chỉ ghi `docs/NOTES.md` và chờ duyệt; không tự sửa mã Track A.** Đề xuất thay dần `innerHTML` bằng DOM API/textContent nếu cần, giữ nguyên giao diện/hành vi. | `static/app.js:742,767,1531`; `static/auth.js:43`; `static/review-errors.js:43,160,232,275,345,472,485,584,587,589` |
| S9 | Legacy auth (`app/server.py:943-960,1123-1272`) vẫn public; `/api/auth/*` chưa chuyển hẳn sang FastAPI | nginx chuyển `/api/auth/*` sang FastAPI; legacy auth không còn public; kiểm tra bằng UI gate (`test_ui_gate.py`, 13 kịch bản) sau khi chuyển. Thay đổi bảo mật ghi `docs/NOTES.md`, chờ duyệt. | `nginx.conf`; `server/routers/auth.py:24`; `app/server.py:926-931,943-960,1123-1272` |

### 10.2 Quyết định kiến trúc cần duyệt

| # | Câu hỏi/quyết định | Phương án | Khuyến nghị |
|---|---|---|---|
| D1 | Cách chạy FastAPI trong G1 (khi Docker còn legacy) | D1 chạy `platform-api` song song + nginx route; D2 cutover một lần; D3 nhúng ASGI | **D1** (mục 3.2) |
| D2 | UI stack nền tảng | A React+TS+Vite; B vanilla static | **A** (mục 4.1) |
| D3 | Cách nhúng tool và truyền job_id/token | E1 tab mới qua launcher `/platform/launch/<job>` + tool token/refresh token gắn job (không iframe); E2 wrapper/bridge; E3 origin riêng | **E1 (tab mới/launcher, không iframe) cho G1**; cảnh báo khi mở tab tool thứ hai; E3 là hướng tăng cường sau nếu cần đa tab thật sự |
| D4 | Lưu token trình duyệt | Nền tảng: cookie `HttpOnly; Secure; SameSite=Strict` + kiểm tra Origin/CSRF ngay từ G1; tool: `localStorage` chỉ cho token tool (khoá riêng), không dùng chung khoá lưu; route `/api/auth/*` qua FastAPI, legacy auth không public | **Đã chốt như mô tả** (mục 7.2); ghi lý do thay đổi bảo mật vào `docs/NOTES.md`, chờ duyệt trước khi sửa code |
| D5 | Worker/queue cho tác vụ dài (giải nén ZIP, quét LAN/Drive/Box, export, backup) | W1 thread trong app (đơn giản, mất job khi restart); W2 Redis + worker riêng (đã có `redis` trong requirements nhưng chưa dùng); W3 PostgreSQL job queue (`import_jobs`/`export_jobs`, `FOR UPDATE SKIP LOCKED`) + worker riêng, không cần Redis | **W3 cho G2** (hoặc W1 cho G1 nếu chấp nhận restart làm lại); cần duyệt vì ảnh hưởng container/resource |
| D6 | Lớp truy cập DB cho Track B + migration runner | M1 tiếp tục psycopg2 sync thô + SQL migration + runner nhỏ (script ghi `schema_migrations`, advisory lock); M2 thêm SQLAlchemy 2 + Alembic (trộn 2 lớp với auth cũ) | **M1** để tái sử dụng auth, giảm phụ thuộc; M2 nếu team muốn ORM lâu dài |
| D7 | Nguồn sự thật cho annotation/workspace | S1 file workspace là bản làm việc + DB lưu snapshot/version; S2 DB là chính, materialize workspace cho engine Track A; S3 giữ file hoàn toàn, DB chỉ metadata | **Đã chốt theo luồng `docs/DATABASE.md` §5.1:** file workspace vẫn là nơi `AnnotationStore` đọc/ghi (không đổi Track A); DB lưu `annotations` versioned; ghi file tạm + `os.replace` trước, `INSERT` version + commit DB là ranh giới xác nhận; startup cleanup đối soát file ↔ bản `is_current`. S2 để sau nếu cần multi-replica. |
| D8 | Lưu trữ nguồn dữ liệu & upload | Giữ `workspace-data` bind `/mnt/data/workspace`, `./uploads`; thêm mount LAN có thể chỉ đọc hoặc copy lên server (chưa chốt) | Cần duyệt đường dẫn mount/volume và chính sách backup; **câu hỏi copy LAN lên server hay chỉ tham chiếu đang mở** (`## Việc còn mở`) |
| D9 | Scale ngang | 1 app replica trong G1; nhiều replica sau khi xử lý state trong bộ nhớ (`SCENES`/`FILES`/`AssetCache`), asset registry, scene lock đa tiến trình, worker | **1 replica trước**, có tiêu chí chuyển đổi |
| D10 | Phân quyền: vai trò toàn cục vs project membership | Vai trò toàn cục chỉ `admin`/`user`; vai trò project thật trong `project_members.project_role` (`project_manager`,`annotator`,`reviewer`,`viewer`); giữ dòng `manager` cũ làm alias; ma trận quyền là hằng số code + test endpoint × vai trò; chi tiết `docs/DATABASE.md` §3.4 | **Đã chốt theo 8 điều chỉnh** (chờ duyệt tổng thể trước khi viết migration 002): annotator chỉ ghi job được giao; admin/project_manager read-only trừ khi can thiệp có audit; reviewer không tự duyệt job mình làm; completed read-only; viewer 403 mở tool G1; annotator chỉ xem metrics của mình |

### 10.3 Trả lời câu hỏi mở (đã chốt)

Từ các câu hỏi ở `docs/DISCOVERY.md:68-75` [xác minh]:

- **Mạng**: triển khai trong **LAN nội bộ**; dùng **HTTPS nội bộ** (chứng chỉ nội bộ/self-signed do admin cài đặt, không public internet).
- **Dung lượng dữ liệu**: tối đa **5 TB** dữ liệu.
- **Cấu hình**: cấu hình storage/settings **theo từng project**, do **admin** đặt (không cấu hình toàn cục kiểu `settings.json` dùng chung).
- **Số replica**: **1 replica** app (đúng D9); chưa scale ngang cho tới khi có DB/shared state, asset registry, scene lock đa tiến trình.
- **Câu hỏi còn mở**: có giữ/migrate dữ liệu local cũ (`workspace/*.json`, `activity.log`, `edits/`) khi lên nền tảng hay không — **chưa có quyết định**, cần người dùng xác nhận trước khi làm bước migrate.
- **Câu hỏi còn mở**: dữ liệu LAN/NAS/Drive/Box nguồn được **copy lên server** hay chỉ **tham chiếu/mount read-only** — xem `## Việc còn mở` cuối tài liệu.

### 10.4 Danh sách việc G0 theo thứ tự (chờ duyệt trước khi làm)

1. S3: fail-fast khi thiếu `JWT_SECRET`/`SECRET_KEY` ở production; bỏ log `DATABASE_URL` chứa secret.
2. S2/S6/S9: khôi phục kiểm tra Origin/CSRF + CORS allowlist (bỏ `*` khi có credentials); thu public legacy route tối thiểu; chuyển `/api/auth/*` sang FastAPI, legacy auth không còn public; kiểm tra UI gate 13/13.
3. S1: `/api/browse` bắt buộc đăng nhập + admin, chặn traversal/symlink, chỉ trong root cho phép, không dùng hộp thoại GUI; giữ đề xuất phương án 1 đã chọn trong `docs/NOTES.md`.
4. S5: `/uploads/` không phục vụ trực tiếp, chỉ qua API có kiểm tra quyền.
5. S4: xoá mật khẩu admin khỏi `docs/PROGRESS.md`:214 (không chép lại giá trị), đổi mật khẩu admin, xoá lịch sử git nếu đã commit, ghi `docs/NOTES.md`.
6. S8: chỉ ghi kết quả rà soát `innerHTML` vào `docs/NOTES.md` và chờ duyệt (không sửa `static/app.js`/`static/auth.js`/`static/review-errors.js`).
7. Cập nhật `docs/FEATURES.md`: thêm cột Track (A/B); rà lại `đường_dẫn:dòng` cho các dòng F1–F30 sau khi có auth layer.
8. Ghi các quyết định đã chốt ở mục 10.2/10.3 và D10 (`docs/DATABASE.md`) vào tài liệu; ghi các thay đổi bảo mật vào `docs/NOTES.md` chờ duyệt.
9. Chạy lại baseline `python -m pytest tests/ -q` (51 passed) và UI gate 13/13; xác nhận Track A không đổi hành vi/định dạng file.

---

## 11. Kiểm chứng sau khi triển khai (đề xuất, chưa làm)

- Giữ baseline `python -m pytest tests/ -q` xanh (hiện 51 passed, `docs/PROGRESS.md:265-268,292-300`) sau mỗi bước.
- UI Gate 13/13 local (`docs/PROGRESS.md:293-300`) trước/sau khi thêm adapter.
- `docker compose up -d --build` sạch trên máy có Docker (máy dev hiện không có Docker CLI theo `docs/PROGRESS.md:188`).
- Test bảo mật: `/api/browse` chặn traversal/symlink, CSRF/Origin, CORS, JWT thiếu config, upload zip-slip/bomb, model endpoint giới hạn.
- Test luồng launcher/token tool: mở qua `/platform/launch/<job>` (tab mới, không iframe), refresh token tool xoay vòng, token cũ bị từ chối, thu hồi khi đóng Job/đăng xuất/khoá user, mở tab tool thứ hai cảnh báo xác nhận, route ngoài allowlist trả 403.
- Test UI/blackbox kịch bản mất kết nối/hết hạn khi đang có nhãn chưa lưu: bản nháp được giữ, cảnh báo, không tự tải lại; refresh hợp lệ lưu lại được; refresh hết hạn/bị thu hồi/Job đóng vẫn giữ bản nháp để chép/xuất.
- Test chuyển `/api/auth/*` sang FastAPI: legacy auth không còn public; chạy UI gate 13/13.
- Test phân quyền theo D10: toàn cục chỉ `admin`/`user`, vai trò project ở `project_members.project_role` (`project_manager`/`annotator`/`reviewer`/`viewer`); **test parametrized mọi endpoint × vai trò** theo hằng số quyền trong code (`tests/test_permission_matrix.py`), kèm test phạm vi membership/chống IDOR; server quyết định mode annotation/review từ vai trò + `jobs.stage`; ánh xạ operator account sang user nền tảng.
- Test quy tắc mode đã chốt: annotator chỉ ghi được job được giao (`jobs.assignee_id`) ở stage `annotation`, job người khác/ngoài stage bị từ chối; admin/project_manager mở tool read-only, request ghi bị từ chối khi chưa `intervene`, sau `POST /api/platform/jobs/{id}/intervene` (có lý do) ghi được và có `audit_logs` + `activity_events` đánh dấu can thiệp; job `completed` từ chối mọi ghi (kể cả intervene); reviewer không được approve job mình đã làm (403 + audit `job.approve_blocked`); viewer mở tool 403 ở G1 và không có `tool_sessions`; annotator analytics chỉ nhận `user_id=self` dù truyền query khác.
- Test lưu annotation đồng thời/version: hai request cùng `(job, scene, frame)` với cùng `expected` → một commit version mới, request kia nhận `409` JSON `{error}`; batch nhiều frame khóa theo thứ tự tăng dần, không deadlock, một frame lệch → rollback cả batch; file kết quả/DB không lệch; test Playwright/blackbox xác nhận tool hiển thị lỗi 409/423 ở panel + toast và giữ bản nháp **không sửa JS tool**; test startup cleanup xóa file tạm rác (đúng pattern adapter), materialize lại file từ DB `is_current` khi lệch, dọn session hết hạn/revoke; không xóa file nguồn/backup Track A.
- Test retention `annotations`: 25 lần lưu liên tiếp một frame chỉ còn 20 bản gần nhất; bản ghim `stage_transition`/`completed` không bị prune; bản `is_current` luôn giữ; `GET /api/platform/annotations/{job_id}/versions` phản ánh đúng.
- Test thu hồi session: khoá/mở khoá user, đổi mật khẩu/reset mật khẩu, đổi vai trò → thu hồi toàn bộ `user_sessions` + `tool_sessions` trong cùng transaction; request tool kế tiếp bị từ chối; DB lỗi khi xác thực → fail closed.
- Test `audit_logs` append-only: role DB `app` `UPDATE`/`DELETE`/`TRUNCATE` bị permission denied; `INSERT`/`SELECT` thành công; ghi audit cho can thiệp/khoá user/đổi quyền/chặn xoá nhãn/chặn self-approve.
- Test nhãn đang dùng: xoá/bớt label còn trong annotation hiện hành/track → `409`, không đổi dữ liệu, có audit; label không dùng xoá theo quyền.
- Test `activity_events` partition tháng + `activity_daily_summary`: ghi vào partition tháng hiện tại/tương lai/default; upsert không nhân đôi với cột NULL (unique index biểu thức PostgreSQL 15); đối soát summary với partition; adapter ghi trực tiếp khi request thành công (không chờ đọc `activity.log`); endpoint analytics daily trả đúng theo filter/quyền.
- Load test 100 concurrent đọc frame 6–15 MB và ghi annotation; đo CPU/RAM/Disk/DB connection; kiểm tra `pg_advisory_xact_lock` không gây nghẽn toàn cục khi 100 user lưu các frame khác nhau.

---

## Việc còn mở

- **Dữ liệu LAN/NAS/Drive/Box nguồn: copy lên server hay chỉ tham chiếu (mount read-only)?** Chưa chốt. Ảnh hưởng đến: dung lượng lưu trữ/workspace job (giới hạn dữ liệu 5 TB ở mục 10.3), `storage_connections`/`import_jobs`, khả năng ghi `00.Data`/`work_info`/Error XML/`Backup/` khi nguồn read-only, backup/khôi phục, startup cleanup quét workspace job và chính sách import G1/G2. Cần người quyết định trước khi làm G1 import và trước khi chốt phương án D8; đối chiếu mục `## Việc còn mở` trong `docs/DATABASE.md`.
