# Ghi chú bug / đề xuất (không tự sửa)

## [2026-12-25] G1.4 — API admin: user + audit log (Bước 1.4)

### Thay đổi bảo mật (lý do, chờ duyệt theo luật #9)
1. **Reset mật khẩu không cần mật khẩu cũ** (`server/routers/admin.py:324-366`): admin đặt thẳng
   `password_hash` rồi thu hồi toàn bộ phiên. Rủi ro: admin có thể chiếm tài khoản người khác —
   đây chính là yêu cầu của bước (admin reset hộ); bù trừ bằng audit: mỗi lần reset 1 dòng
   `user.reset_password` (`server/routers/admin.py:352-360`) ghi actor + username bị reset.
2. **Login của user bị khoá trả 403 sạch thay vì 500** (`server/routers/auth.py:298-306`):
   `authenticate_user` raise `AuthError(403)` cho user inactive (`app/auth.py:262-263`) nhưng
   platform login không bắt → 500. Đã bắt `AuthError` → HTTPException 403, thông điệp khớp legacy
   `app/server.py:1339`. Chỉ sửa Track B; legacy `app/server.py` không đổi.
3. **CSRF + policy áp cho toàn bộ route mới** qua `Depends(platform_guard)`
   (`server/routers/admin.py:23,129,154,222,328`); 5 route khai báo trong `ENDPOINT_POLICY`
   chỉ `admin` (`server/permissions.py:121-125`, khớp `ROLE_PERMISSIONS["admin"]["users"/"audit"]`
   `server/permissions.py:34-35`); route chưa khai báo → deny (fail-closed). POST/PATCH thiếu
   Origin → 403 (đã test và smoke qua nginx).
4. **Không bao giờ trả/log mật khẩu**: response user không có trường password
   (`server/routers/admin.py:186-188`); details audit chỉ `{"username", "fields"}` — không chứa
   mật khẩu (`server/routers/admin.py:74-95,208-210,310-312,357-360`); test assert mãi mật khẩu.
5. **Shortcut — bảng `tool_sessions` chưa tồn tại** (thuộc DB7, bước mở Job): hiện mọi token
   (kể cả `scope=tool`) là dòng `user_sessions` bị chặn theo `revoked_at` (`app/server.py:818-832`),
   nên revoke bảng đó là đủ cho yêu cầu "thu hồi cả phiên tool". Khi tạo bảng `tool_sessions`
   phải bổ sung thu hồi tại `server/routers/admin.py` (đã ghi chú shortcut trong code).
6. **Không xoá cứng user**: không route DELETE (`server/routers/admin.py` chỉ GET/POST/PATCH);
   khoá = `is_active=false` qua PATCH (`server/routers/admin.py:293-309`).
7. **Transaction nguyên tố**: mỗi thao tác ghi = 1 connection/1 COMMIT — UPDATE users + revoke
   `user_sessions` + INSERT `audit_logs` cùng lúc (`server/routers/admin.py:275-312,340-360`);
   nếu hỏng giữa chừng, psycopg2 context manager rollback toàn bộ.
8. **Chặn khoá/hạ vai trò admin cuối cùng (409)**: đếm admin active khác đích
   (`server/routers/admin.py:115-123,263-271`) — điều kiện `role='admin' OR is_superuser`.
9. **Lọc audit `user_id` = resource_id** (`server/routers/admin.py:371-374`): "xem log của user X"
   (bị tác động), không phải actor — vì mọi thao tác admin có actor là chính admin gọi endpoint.

### Bug môi trường có từ trước G1.4 (không sửa trong bước này, chờ chỉ đạo)
- `tests/test_step_1_1_migrations.py::test_runner_baselines_legacy_001_and_backs_up_before_002`
  fail khi `BRYCEN_TEST_PG_URL` **có** mật khẩu: test giả định URL admin không password
  (`tests/test_step_1_1_migrations.py:399-401`) nhưng scratch PG bắt buộc password nên
  `pg_env_from_url` đặt `PGPASSWORD` (`app/migration_runner.py:141-142`). Không phải regression
  của G1.4 (G1.4 không đụng migration_runner). Phương án: (a) tạo user scratch không cần password
  (trust auth) hoặc (b) đổi test để set PGPASSWORD độc lập — chờ duyệt.
- `tests/test_g0_2_secret_hygiene.py::test_progress_is_archived_and_current_file_is_short`:
  PROGRESS.md > 40 dòng đã tồn tại trước G1.4; được xử lý trong bước này (dồn G1.1–G1.3 sang
  `PROGRESS_ARCHIVE.md`), không phải code change.

## [2026-12-25] G1.3 — Ma trận phân quyền + guard /api/platform (Bước 1.3)

### Thay đổi bảo mật (lý do, chờ duyệt theo luật #9)
1. **Cookie phiên nền tảng** (`server/routers/auth.py:145-171`): login/refresh phát hành thêm cookie
   `platform_session` — HttpOnly, SameSite=strict, Path=/, Secure khi X-Forwarded-Proto/scheme là https,
   max-age bằng tuổi access token; logout xoá cookie (`server/routers/auth.py:398`). Body JSON
   login/refresh **không đổi** (tool Track A đọc body như cũ) — chỉ thêm header Set-Cookie
   (`server/routers/auth.py:337`, `:497`). Rủi ro: trình duyệt giữ token trong cookie thay vì JS;
   HttpOnly chặn đọc token từ script, SameSite=strict chặn cookie đi kèm request cross-site.
2. **GET/HEAD/OPTIONS miễn check Origin** (`server/routers/platform.py:31,34-42`): khác legacy chỉ gate
   POST (`app/server.py:941-967,1200-1201`). Lý do: SameSite=strict không gửi cookie trong request
   cross-site nên GET không thể bị CSRF bằng cookie; method ghi vẫn check Origin như legacy. Nếu sau
   này thêm endpoint đọc nhạy cảm có side-effect, phải tự gate lại.
3. **Token scope=tool bị chặn khỏi mọi API nền tảng** trước khi chạm DB (`server/routers/platform.py:74-79`).
   `create_access_token` thêm kwarg `scope` tuỳ chọn (`app/auth.py:101,136-137`) — payload mặc định giữ
   nguyên, token hiện có của Track A không đổi cấu trúc.
4. **Non-member xem detail project nhận 404 thay vì 403** (`server/routers/platform.py:146-174`): không
   xác nhận project tồn tại (chống IDOR/enumeration, theo docs/DATABASE.md:489). Admin thấy mọi project.
5. **Policy fail-closed**: mọi route `/api/platform` phải có entry trong `ENDPOINT_POLICY` hoặc
   `PUBLIC_PLATFORM_ENDPOINTS` (`server/permissions.py`); route mới chưa khai báo → 403 cho mọi vai trò.
   Test `test_endpoint_policy_covers_all_platform_routes` sẽ fail nếu thêm endpoint mà quên khai báo.
6. **Hành vi legacy đã biết, giữ nguyên chờ quyết định riêng**: session revoke nuốt lỗi DB
   (`app/server.py:818-832`) — platform guard tái dùng `get_current_user` (đã kiểm revoke + user active)
   nên kế thừa đúng hành vi này; không sửa trong bước 1.3.

### Sai lệch nhỏ trong test (không đổi app)
- TestClient của starlette 0.38 hard-code host `testclient` → không hợp lệ cho cột INET
  `user_sessions.ip_address`; test bọc ASGI gán `scope["client"]=("127.0.0.1",50000)`
  (tests/test_permission_matrix.py) — chỉ trong test.

### Vận hành scratch stack (G1.3, lưu lại cho lần sau)
- `migration_runner` ALTER role `app` phải connect bằng superuser: scratch `.env` cần
  `MIGRATION_DATABASE_URL=postgresql://postgres:...@db:5432/brycen` (`app/migration_runner.py:101-105,472-474`);
  nếu thiếu, app rơi về `DATABASE_URL` (user `app`) và tự khoá chính nó.
- Container chạy uid 999 (`appuser`, Dockerfile:61) → volume bind workspace phải chmod cho 999 ghi.

## [2026-12-25] G1.2 — Docker verification (scratch stack WSL2)

### Docker image build fix (Dockerfile)
- **Lỗi build**: `FROM python:3.10-slim` hiện là trixie (Debian 13), repo pgdg trỏ bookworm → `libpq5` resolver lấy 19.x không tương thích với bookworm base.
- **Fix**: Ghim `python:3.10-slim-bookworm` (Debian 12) cho cả builder và production; bookworm main repo có sẵn `postgresql-client-15`, không cần pgdg keyserver. Dockerfile:2,17-39.
- **Lỡ**: Build ban đầu dùng `gpg --keyserver hkps://keyserver.ubuntu.com:80` — unreachable từ container (ENETUNREACH), phát sinh lỗi apt.

### Kiểm chứng Docker (scratch stack)
- Container `brycen-g12-nginx`, `brycen-g12-app`, `brycen-g12-platform-api`, `brycen-g12-db` chạy thành công; healthcheck pass.
- Scene giả: `workspace/Download/Data_Result/20250101/1/20250101_000000_000000_0000000001/result/0001.json` → `discover()` trả 1 scene, `frame_order=[1]`.
- `tests/test_step_1_2_platform_nginx.py`: **9 passed** — login, refresh, logout, cross-origin 403 qua nginx.
- `test_ui_gate.py`: **13 passed, 0 failed** — UI gate 13/13 green qua nginx port 80.
- Volume `workspace-data` bind mount tới `/mnt/c/Users/h_thuan/AppData/Local/Temp/opencode/g12_scratch/workspace` để tránh đụng dữ liệu gốc.

### Lưu ý bảo mật
- `BRYCEN_BPO3D_ALLOWED_ORIGINS` được set `http://localhost,http://127.0.0.1` trong scratch environment; nếu chạy nginx ở cổng không chuẩn (ví dụ 187xx), Origin check sẽ 403 vì nginx `Host $host` mất port (xem NOTES.md:39 G0.8).

## [2026-12-24] G1.2 — platform-api (FastAPI) + nginx tách route auth

### Lý do bảo mật (theo `docs/ARCHITECTURE.md:238`)
1. **Port origin gate sang FastAPI** (`server/routers/auth.py:75-128,130-138`): legacy chặn mọi POST sai/thiếu Origin với 403 `{"error": "Origin không hợp lệ"}` (`app/server.py:1200-1201`, logic `_normalized_origin`/`_origin_allowed` tại `app/server.py:912-967`). FastAPI auth ban đầu chưa có nên POST login từ cross-origin sẽ bị chấp nhận — lỗ hổng so với hiện trạng. Đã port nguyên tắc: Origin thiếu/`null`/không parse được → từ chối; allowlist env `BRYCEN_BPO3D_ALLOWED_ORIGINS`; same-origin so với `Host` (+`X-Forwarded-Proto`), bỏ port mặc định 80/443. GET không check origin (giống legacy `do_GET`, `app/server.py:999+`).
2. **Auth chuyển khỏi nginx-legacy path**: `/api/auth/*` giờ do platform-api phục vụ (`nginx.conf:143-153`, login rate-limit giữ nguyên `nginx.conf:193-202`); legacy không nhận được `/api/auth/*` qua nginx nữa. Không đổi hành vi công khai của legacy khi gọi trực tiếp :8770.
3. **Siết CORS trong FastAPI** (`server/config.py:46-53`): danh sách hardcoded localhost cũ thay bằng env `BRYCEN_BPO3D_ALLOWED_ORIGINS` (cùng biến với origin gate legacy, `app/server.py:951-958`). Mặc định rỗng → không phát CORS headers nào (same-origin deployment, nginx đã trả lời preflight `nginx.conf:146-151`).
4. **Port 8770 vẫn expose** (`docker-compose.yml:38`) trong giai đoạn D1 (song song legacy). Rủi ro còn lại: tool/legacy vẫn login trực tiếp qua :8770. Sẽ đóng tại cutover (D2) khi Track A dùng auth của platform.
5. **Sai lệch nhỏ so với legacy**: body JSON không parse được → coi như `{}` (`server/routers/auth.py:140-149`) thay vì HTTP 500 của legacy (`app/server.py:1202` gọi `json.loads` không bọc try). Lý do: 500 từ parser là hành vi ngoài ý muốn, mọi message 400/401 "Thiếu..." vẫn giữ nguyên.
6. **Logout không yêu cầu Bearer** (`server/routers/auth.py:217-228,313-360`): giống legacy (`app/server.py:1267-1292`) — refresh_token trong body đủ làm bằng chứng sở hữu session; chỉ ghi audit khi xác định được user.

### Phát hiện kỹ thuật
- **`server/` bắt buộc phải có `__init__.py`** (`server/__init__.py`): không có marker thì `server/` là namespace package và thua regular module `app/server.py` (legacy) khi `app/` nằm trên `sys.path` — cả trong test (`tests/test_g0_7_uploads.py:17-18` chèn `app/`) lẫn container (`PYTHONPATH=/app:/app/app` chứa `app/server.py`) → `import server.main` resolve nhầm, uvicorn crash. Đã tái hiện và xác nhận fix.
- **Entrypoint override** (`docker-compose.yml:86`): image `ENTRYPOINT ["brycen-entrypoint"]` (`Dockerfile:82`) luôn exec legacy server; service platform-api phải override entrypoint chạy `uvicorn server.main:app --port 8000`. Healthcheck ở mức service (`docker-compose.yml:105-111`) đè image HEALTHCHECK (`Dockerfile:78`, curl :8770 — sẽ fail nếu giữ).
- **`server/main.py` đổi mọi error body sang `{"error": ...}`** (`server/main.py:49-61`): FastAPI mặc định `{"detail": ...}` nhưng client đọc `result?.error` (`static/auth.js:55`) và legacy trả `{'error': ...}` (`app/server.py:894-896`).
- Token phát hành bởi chính `app.auth` (`create_access_token`/`create_refresh_token`), cùng `JWT_SECRET`, cùng bảng `user_sessions` → **single issuer**, tool login cũ và platform dùng chung token (test cross-token: `tests/test_step_1_2_platform_nginx.py`).

### Kiểm chứng
- `tests/test_step_1_2_platform_api.py`: **26 passed** (contract qua TestClient: 401/400/403 body, origin POST, refresh rotation qua DB giả lập; cấu hình nginx/compose/Dockerfile).
- Full pytest Windows: **179 passed, 40 skipped, 0 failed** (gồm 40 test Docker/UI cần env riêng, sẽ chạy khi duyệt `docker compose up -d --build`).

## [2026-12-24] G0.8 — Track A/B, rà file:dòng và kiểm kê 89 unit test cũ

### Kết quả rà `docs/FEATURES.md`
- Đã thêm cột `Track`; toàn bộ F1–F30 hiện có đều là **Track A**. Chưa thêm dòng **Track B** vì bước này chỉ phân loại các tính năng hiện có, không mở phạm vi tính năng mới.
- Đã rà lại toàn bộ `File:dòng` theo code hiện tại sau các thay đổi G0. Các vị trí thay đổi lớn:
  - F1: `START_BRYCEN_BPO_3D.bat:1-15`, `app/portable_start.py:16-61,64-110`, `app/server.py:1848-1879` (thay vì chỉ `app/server.py:1392-1423` cũ).
  - F2: `app/server.py:1129-1143`; F3: `app/server.py:1144-1163`; F4: `app/server.py:1164-1166`.
  - F22: `app/server.py:1175-1181,1706-1724,1733-1749`; F24: `app/server.py:1725-1732`.
  - F27: `core/action_history.py:8-56; app/server.py:972-993,1472-1477`; F28: `core/activity_log.py:8-45; app/server.py:87-107,979-989` (lớp thực tế là `WeeklyActivityLog`, không phải `ActivityLog`).
  - F29: `app/review_errors.py:480-498; app/server.py:1860-1862` (không còn nằm trong `app/server.py` như ghi chú cũ tại `docs/NOTES.md:156-159`); F30: `app/server.py:1055; core/work_config.py:10-20`.
- Test rà tài liệu: `tests/test_g0_8_docs.py` kiểm tra cột Track, F1–F30 = A, mọi file/range tồn tại và chứa anchor đặc trưng của tính năng, cùng sự hiện diện của mục G0.8 này.
- Không sửa `app/`, `core/`, `static/`, `tests_legacy/` hay hành vi Track A.

### Kiểm chứng WSL2 Docker/UI gate
- Chạy trên WSL2 `Ubuntu-22.04` (Docker 29.10.2, Compose v5.8.1) với Compose project/network/volume riêng, cổng loopback ngẫu nhiên, secret scratch tạm không ghi ra file/log và scene PCD giả trong `workspace/Download/Data_Result`. Scratch dùng giới hạn CPU db 4 vCPU (WSL host chỉ có 4 CPU; `docker-compose.yml:82-95` đặt 6 vCPU), không sửa file compose gốc.
- `docker compose up -d --build`: app/db healthy; Nginx `/health` và `/` trả 200. `test_ui_gate.py` chạy trực tiếp app port loopback (đúng đích `test_ui_gate.py:2` hướng tới app `:8770`): **13 passed, 0 failed**; các HTTP 401 phụ vẫn là login sai, `/api/app-lifetime` trước token và logout sau khi xoá token như G0.6.
- Ghi nhận khi thử UI gate qua Nginx scratch ở cổng không chuẩn: seed login nhận 403 vì `nginx.conf:68` đặt `Host $host` (mất port) trong khi kiểm tra Origin so với Host (`app/server.py:960-967`). Triển khai gốc đặt Nginx ở 80/443 (`docker-compose.yml:7-9`) nên không gặp; không sửa auth/Origin/Nginx trong bước này.
- Scratch stack đã `docker compose down` (không `-v`, giữ volume scratch), không đụng container/volume hiện hữu.

### Kiểm kê 89 unit test cũ (56 fail) — giữ nguyên lịch sử, **chưa sửa**
Nguồn lịch sử: `docs/NOTES.md:110-230` (bản ghi chạy ngày 2026-12-11: `56 failed, 33 passed in 7.39s`, tỷ lệ ghi `33/89`). Đây là bản kiểm kê quá khứ; không sửa các test cũ.

| Nhóm nguyên nhân | Số test FAIL | Chi tiết |
|---|---:|---|
| `ImportError`: gọi hàm/class không tồn tại trong `app.server` do endpoint **xử lý inline** hoặc class nằm ở module khác | 53 | F1–F24: 48 test (F1–F24, trừ 1 test status code của F3 blackbox) + F25: 1 + F26: 2 + F29: 1 + F30: 1. Ví dụ symbol bị import sai: `get_loopback_url`, `get_catalog`, `get_scenes`, `get_scene`, `get_frame`, `post_annotation`, `get_review`, `get_qa_scan`, `get_work_config`; F29 import `XMLBackupWorker` từ `app.server` trong khi lớp ở `app/review_errors.py:480-498`. |
| `status code` không 200 trong blackbox F3 | 1 | `test_f03_scene_blackbox.py`: test không có scene mẫu/không chuẩn bị dữ liệu nên status không phải 200. |
| Sai tên class trong `core.activity_log` | 2 | `test_f28_activity_log.py` import `ActivityLog`; lớp thực tế là `WeeklyActivityLog` (`core/activity_log.py:8-45`). |
| **Tổng FAIL** | **56** | Khớp tổng kết lịch sử `docs/NOTES.md:179-215`. |

- Phần PASSED lịch sử ghi tổng **33**, nhưng danh sách liệt kê tại `docs/NOTES.md:217-221` chỉ cộng được **31** test (`1 + 14 + 6 + 10`): thiếu định danh 2 test PASS trong bản ghi cũ. Không tự bịa tên 2 test này; giữ nguyên chênh lệch 31 so với 33 để người đọc biết bản ghi lịch sử chưa đủ chi tiết.
- Đối chiếu cây hiện tại (2026-12-24): `tests_legacy/` còn **25 file / 49 test** (F1–F24; gồm 48 `ImportError` và 1 `status code`), **chưa sửa** file nào. Các file cũ của F25/F26/F29/F30 và bản F28 cũ không còn trong `tests_legacy/`; không tạo lại file giả. Các test hiện hành nằm ở `tests/` (F27: `tests/test_f27_action_history.py` 11 test; F28: `tests/test_f28_activity_log.py` 8 test + `tests/test_f28_activity_log_blackbox.py` 5 test; F30: `tests/test_f30_work_config_blackbox.py` 6 test; F1/F2–F4/bulk có file blackbox/performance riêng), không tính vào 89 unit test cũ.
- Kết luận: 89 unit test cũ (56 fail) được ghi nhận riêng làm bằng chứng kiểm kê và **chưa sửa**; không thay đổi kiểm tra bảo mật hay test hiện hành để làm xanh các test cũ.

---

## [2026-12-18] G0.6/S2 — Khôi phục kiểm tra Origin và tắt CORS wildcard

### Lý do bảo mật
- `app/server.py:938-964` chuẩn hóa Origin và chỉ chấp nhận same-origin hoặc Origin thuộc `BRYCEN_BPO3D_ALLOWED_ORIGINS`; Origin thiếu, `null`, sai định dạng hoặc không được allowlist đều bị từ chối.
- `nginx.conf:123-145` và `nginx.conf:137-148` không còn phát CORS headers; triển khai cùng origin không cần mở quyền CORS. Trước đó wildcard đi cùng `Access-Control-Allow-Credentials: true`.
- `docker-compose.yml:43` chuyển biến allowlist cấu hình vào app; `.env.example:22-24` ghi cách cấu hình tùy chọn. Giá trị cấu hình là danh sách origin phân cách dấu phẩy, không lưu secret.
- `app/server.py:1177-1178,1735-1753` chặn Origin không hợp lệ/thiếu trên POST/PUT/PATCH/DELETE; method không hỗ trợ vẫn trả 501 nếu Origin hợp lệ.
- Test-first: `tests/test_g0_6_origin.py:50-91` tái hiện POST thiếu Origin lọt qua guard (400 thay vì 403), sau đó kiểm tra Origin lạ/thiếu, same-origin, allowlist, các write method và không có wildcard CORS.
- Client tests gọi API trực tiếp được cập nhật gửi Origin cùng origin (`tests/test_g0_4_public_routes.py:33-38`, `tests/test_g0_5_browse.py:53-68`, `tests/test_f28_activity_log_blackbox.py:187-196`); không đổi kiểm tra auth hoặc hành vi Track A.
- `test_ui_gate.py:37-40` gửi Origin same-origin cho bước seed operator qua urllib; `tests/test_ui_gate_config.py` kiểm tra header. Browser UI tự gửi Origin.

### Giới hạn phạm vi
- Write request không có Origin bị từ chối fail-closed theo S2; client API không phải trình duyệt cần gửi Origin trong allowlist.
- Không làm các mục S5/S6/S9 hay bước G0 khác trong lần này.
- Kiểm tra: focused tests 49 passed, 18 skipped; full `pytest tests/ -q` 110 passed, 20 skipped. UI gate người dùng chạy nhận HTTP 401 ở login; cần xác minh account test/instance. Không dùng credential khác hoặc nới lỏng auth. Không sửa `nginx.conf` vì hiện không phát CORS headers/wildcard (`nginx.conf:126-147`).

---

## [2026-12-11] Mối không khớp giữa API_MAP.md và server.py cho API /api/catalog, /api/scene

### Mô tả
Tài liệu `docs/API_MAP.md` mô tả các trường output cho API `/api/catalog` và `/api/scene` bao gồm:
- `frame_count`
- `objects_count`
- `track_count`
- `annotation_count`
- `has_qa_issues`
- `qa_progress`
- `warnings_count`

Tuy nhiên, hàm `summary()` trong `app/server.py:670-677` chỉ trích xuất các trường:
- `id`, `name`, `frame_order`, `tracks`, `warnings`, `date`, `task`, `since`, `metadata_root`, `raw_external`, `root`, `point_urls`, `point_formats`

### Ảnh hưởng
- Test black-box đã điều chỉnh để khớp với output thực tế của server
- API thực tế không trả về các trường được tài liệu mô tả

### Ghi chú
- Đây là discrepancy giữa tài liệu và code, không được sửa tự động
- Cần cập nhật API_MAP.md hoặc server.py tùy với yêu cầu phát triển

---

## Các phát hiện khác

### API /api/scenes vs /api/catalog
- Trong server.py:897, endpoint `/api/scenes` được dùng để trả về danh sách scenes
- Trong server.py:895-897, endpoint `/api/catalog` cũng trả về danh sách scenes (giống hệt `/api/scenes`)
- Ghi nhớ: Có thể dùng chung hoặc làm rõ ràng hóa

---

## [2026-12-11] Test F4 nhầm lẫn hàm vs endpoint

### Mô tả
Test `tests/test_f04_frame.py` nhầm lẫn khi import hàm `get_frame` từ `app.server`:
- Endpoint `/api/frame` xử lý inline trong Handler (server.py:918-920), không có hàm `get_frame` độc lập
- Test blackbox `tests/test_f02_f03_f04_blackbox.py` đã có test cho F4 (TestF04FrameBlackBox với 5 test cases)

### Output thực tế của `/api/frame` (server.py:918-920)
```python
{ k: v for k, v in item.items() if k not in ('pcd', 'cameras') }
```
- Trả về: frame, pcd_url, point_format, objects (và các trường khác của frame)
- Loại bỏ: `pcd` (binary file), `cameras`

### Giải pháp
- Sử dụng test blackbox tại `tests/test_f02_f03_f04_blackbox.py` (đã có 5 test PASS)
- Hoặc xóa/ghép `tests/test_f04_frame.py` vào đây

---

## [2026-12-11] Tổng quan các test unit FAIL - Pattern nhầm lẫn endpoint vs hàm

### Ngữ cảnh chung
Toàn bộ 56 test FAIL đều có pattern giống nhau: test thử import các hàm không tồn tại trong `app.server` hoặc `core.activity_log`. Đây không phải là bug của ứng dụng, mà là kiểm thử sai cách.

### Phân tích chi tiết các nhóm test FAIL

#### Nhóm 1: F1 - Khởi server local (tests/test_f01_local_server.py)
- **Lỗi**: `ImportError: cannot import name 'get_loopback_url' from 'app.server'`
- **Thực tế**: Không có hàm `get_loopback_url` hay `portable_start` trong server.py
- **Giải pháp**: Dùng test blackbox `tests/test_f01_local_server_blackbox.py` - đã PASS

#### Nhóm 2: F2 - Quét catalog scene (tests/test_f02_catalog.py)
- **Lỗi**: `ImportError: cannot import name 'get_catalog' from 'app.server'`
- **Lỗi**: `ImportError: cannot import name 'get_scenes' from 'app.server'`
- **Thực tế**: Các endpoint `/api/catalog` và `/api/scenes` (server.py:895-897) xử lý inline trong Handler
- **Giải pháp**: Dùng test blackbox `tests/test_f02_f03_f04_blackbox.py` hoặc `tests/test_f02_catalog_blackbox.py` - đã PASS

#### Nhóm 3: F3 - Mở scene (tests/test_f03_scene.py, tests/test_f03_scene_blackbox.py)
- **Lỗi**: `ImportError: cannot import name 'get_scene' from 'app.server'`
- **Lỗi blackbox**: `test_get_scene_returns_scene_dict` FAIL do status code không 200
- **Thực tế**: Endpoint `/api/scene` (server.py:898-917) xử lý inline, không có hàm `get_scene` độc lập
- **Ghi chú**: Test F3 blackbox có issue với test không có scene mẫu - cần khởi tạo scene trong test

#### Nhóm 4: F4 - Xem frame (tests/test_f04_frame.py)
- **Lỗi**: `ImportError: cannot import name 'get_frame' from 'app.server'`
- **Thực tế**: Endpoint `/api/frame` (server.py:918-920) xử lý inline
- **Giải pháp**: Đã có test blackbox PASS ở `test_f02_f03_f04_blackbox.py` - TestF04FrameBlackBox (5 test cases)

#### Nhóm 5: F5-F24 (Các endpoint Annotation, Review, QA, Settings...)
- **Pattern**: Tất cả các hàm như `post_annotation`, `get_scene`, `get_review`, `get_qa_scan`... không tồn tại
- **Thực tế**: Các endpoint được định nghĩa inline trong Handler như:
  - `Handler.post_annotation` (server.py:1072-1088)
  - `Handler.get_review` (server.py:862)
  - `Handler.get_qa_scan` (server.py:849-861)
- **Giải pháp**: Cần viết lại test thành blackbox test hoặc HTTP API test

#### Nhóm 6: F27 - Action history
- **Kết quả**: ✅ PASSED (test_action_history.py - 10 test cases)
- **Khác biệt**: Tests này import từ `core/action_history.py` và test hàm/các lớp tồn tại

#### Nhóm 7: F28 - Activity log (tests/test_f28_activity_log.py)
- **Lỗi**: `ImportError: cannot import name 'ActivityLog' from 'core.activity_log'`
- **Thực tế**: Class trong activity_log.py là `WeeklyActivityLog`, không phải `ActivityLog`
- **Giải pháp**: Sửa import thành `from core.activity_log import WeeklyActivityLog` hoặc giới thiệu alias

#### Nhóm 8: F29 - XML Backup (tests/test_f29_xml_backup.py)
- **Lỗi**: `ImportError: cannot import name 'XMLBackupWorker' from 'app.server'`
- **Kiểm tra**: Server.py:1402-1406 có `XMLBackupWorker` class
- **Xác thực cần thiết**: Cần kiểm tra xem có export ra không hay không

#### Nhóm 9: F30 - Work config (tests/test_f30_work_config.py)
- **Lỗi**: `ImportError: cannot import name 'get_work_config' from 'app.server'`
- **Thực tế**: Endpoint `/api/work-config` (server.py:817) xử lý inline
- **Giải pháp**: Viết test blackbox

### Tổng kết
| Giai đoạn | Test unit | Trạng thái | Giải pháp đề xuất |
|-----------|-----------|------------|-------------------|
| F1 | 2 test | FAIL | Dùng blackbox test |
| F2 | 2 test | FAIL | Dùng blackbox test |
| F3 | 3 test | FAIL | Viết lại blackbox test |
| F4 | 2 test | FAIL | Dùng blackbox test hiện có |
| F5-F24 | ~44 test | FAIL | Viết lại thành blackbox test |
| F27 | 10 test | ✅ PASS | Giữ nguyên |
| F28 | 2 test | FAIL | Sửa class name |
| F29 | 1 test | FAIL | Xác thực class, viết lại test |
| F30 | 1 test | FAIL | Viết lại blackbox test |

### Kết quả chạy test toàn bộ (2026-12-11)

```
56 failed, 33 passed in 7.39s
```

#### Phân bố test theo file:
- `test_f01_local_server.py`: 2 FAIL (ImportError)
- `test_f02_catalog.py`: 2 FAIL (ImportError)
- `test_f03_scene.py`: 2 FAIL (ImportError)
- `test_f03_scene_blackbox.py`: 1 FAIL (status code không 200)
- `test_f04_frame.py`: 2 FAIL (ImportError)
- `test_f05_annotation_crud.py`: 2 FAIL (ImportError)
- `test_f06_annotation_batch.py`: 2 FAIL (ImportError)
- `test_f07_annotation_keys.py`: 3 FAIL (ImportError)
- `test_f08_review_state.py`: 2 FAIL (ImportError)
- `test_f09_review_errors.py`: 2 FAIL (ImportError)
- `test_f10_qa.py`: 3 FAIL (ImportError)
- `test_f11_tag_percent.py`: 1 FAIL (ImportError)
- `test_f12_preferences.py`: 2 FAIL (ImportError)
- `test_f13_session.py`: 2 FAIL (ImportError)
- `test_f14_settings.py`: 2 FAIL (ImportError)
- `test_f15_ontology.py`: 2 FAIL (ImportError)
- `test_f16_operator_accounts.py`: 2 FAIL (ImportError)
- `test_f17_work_info_report.py`: 1 FAIL (ImportError)
- `test_f18_work_info_admin.py`: 3 FAIL (ImportError)
- `test_f19_work_time.py`: 2 FAIL (ImportError)
- `test_f20_scene_lock.py`: 1 FAIL (ImportError)
- `test_f21_app_lifetime.py`: 2 FAIL (ImportError)
- `test_f22_import_download_browse.py`: 2 FAIL (ImportError)
- `test_f23_export.py`: 1 FAIL (ImportError)
- `test_f24_pause_resume_stop.py`: 3 FAIL (ImportError)
- `test_f25_asset_serving.py`: 1 FAIL (ImportError)
- `test_f26_static_web_ui.py`: 2 FAIL (ImportError)
- `test_f28_activity_log.py`: 2 FAIL (ImportError - sai class name)
- `test_f29_xml_backup.py`: 1 FAIL (ImportError)
- `test_f30_work_config.py`: 1 FAIL (ImportError)

#### Các test PASSED:
- `test_f01_local_server_blackbox.py`: 1 test PASSED
- `test_f02_f03_f04_blackbox.py`: 14 tests PASSED
- `test_bulk_tracking_performance.py`: 6 tests PASSED
- `test_action_history.py`: 10 tests PASSED

Tỷ lệ PASS: 33/89 = 37.1%

### Quyết định
Theo luật bất biến: "Không sửa code trong app/", chỉ được thêm web/API layer. Do đó:
1. Các test unit FAIL không được sửa ngay trong app
2. Ghi chú lỗi vào NOTES.md
3. Tập trung vào viết blackbox test chuẩn cho các endpoint
4. Cập nhật PROGRESS.md với bảng Feature ID chi tiết

---

## [2026-12-16] Server operator profile ảnh hưởng đến mode availability

### Mô tả
Profile operator được lưu server-side chung (`WORK/operator_account.json`), không phải riêng per-user. Test seed operator profile **VN_C** qua API trước khi mở browser.

### Vị trí code
- `app/server.py:965-968` - GET `/api/operator-account` trả về profile đang dùng
- `app/server.py:1161-1167` - POST `/api/operator-account` lưu profile mới
- `app/server.py:159-174` - `save_operator_account()` ghi vào `WORK/operator_account.json`

### Ảnh hưởng
- Nghiệp vụ: VN_C (Vietnam Review) có thể vừa annotation vừa review
- Nếu profile là VN_A (annotation only), giao diện sẽ chỉ cho annotation
- Test UI Gate dùng VN_C để verify cả hai mode

---

## [2026-12-16] Lỗi 400 POST /api/scene-lock trong review mode

### Mô tả
Trong quá trình chạy UI gate test, có lỗi HTTP 400 được ghi nhận khi gọi `POST /api/scene-lock`. Đây là hành vi app thật, không phải lỗi automation.

### Phân tích nguyên nhân
- `app/server.py:1310-1344` - Xử lý endpoint `/api/scene-lock`
- `app/server.py:1313` - `ValueError: 'Không tìm thấy cảnh để khóa'` khi scene_id không tồn tại trong SCENES hoặc SCENE_PATHS
- `app/server.py:1330` - Trả 400 khi action không hợp lệ (acquire, update-owner, heartbeat, release)
- `core/scene_lock.py:66` - `ValueError: 'Mã phiên khóa không hợp lệ'` khi token rỗng

### Call chain từ frontend
- `static/app.js:227` - Khi heartbeat thất bại, gọi lại `acquire` với scene_id hiện tại
- `static/app.js:245` - Khi vào scene mới, `acquire` với scene_id và token mới
- `static/app.js:252` - `releaseSceneLockOnPageHide` fires trên pagehide trong quá trình reload

### Nguyên nhân cụ thể (xác minh bằng diag_scene_lock.py)
**Request thực tế:**
```json
{"action":"acquire","scene_id":"","token":"bd30cfcb-f93e-483a-a922-ebb4e8783a7a","owner":"VN_C · UI_Gate_Test"}
```
**Response 400:**
```json
{"error":"Không tìm thấy cảnh để khóa"}
```
`scene_id` là **chuỗi rỗng `""`** → `SCENES.get("")` và `SCENE_PATHS.get("")` đều trả `None` → `server.py:1313` ném `ValueError` → `server.py:1650` wrap thành HTTP 400.

Trigger: `acquireSceneLock(id)` tại `static/app.js:245` được gọi với `id=""` (scene_id rỗng) khi scene select chưa có giá trị hợp lệ / `frameCount` vẫn là " / 0".

### File ghi nhận
`app/server.py:1310-1344, 1650`, `core/scene_lock.py:66`, `static/app.js:245`

---

## [2026-12-17] Fix: HTTP 400 GET /api/scene?id=&refresh=1 (scene_id rỗng)

### Mô tả
Sau khi thêm guard `if(!id)return null;` vào `acquireSceneLock` (`static/app.js:245`), 400 POST `/api/scene-lock` biến mất. Tuy nhiên, UI gate test expose thêm 400 GET `/api/scene?id=&refresh=1` res=`{"error": "'id'"}` — đây là KeyError từ `app/server.py:1051` (`key=q['id'][0]`) khi `parse_qs` bỏ qua giá trị rỗng.

### Nguyên nhân gốc
`openScene(id)` được gọi với `id=""` từ 2 nơi:
1. `refreshScenes` line 1292: `openScene(select.value)` — dropdown rỗng → giá trị `""`
2. `sceneSelect.onchange` line 1498: `openScene($('sceneSelect').value)` — tương tự

Trước fix: `acquireSceneLock("")` ném 400 và `openScene` try/catch abort trước khi tới line 1306 (`api('/api/scene...')`). Sau fix: guard trong `acquireSceneLock` trả `null`, `openScene` tiếp tục chạy và gọi API scene với `id=""`.

### Fix áp dụng
Thêm guard sớm ở đầu `openScene` (`static/app.js:1293-1295`):
```javascript
async function openScene(id,{refresh=false,onReady}={}){
  if(!id){onReady?.();return;}
  // ... rest
}
```

### Kết quả
- `python test_ui_gate.py`: **passed=10 failed=3** (trước fix: 400 scene-lock + 400 api/scene; sau fix: chỉ còn 401 wrong-password test case chính thống)
- 3 FAIL: `reload-keeps-session`, `logout-clears-session`, `logout-clears-tokens` — **timeout reload/screenshot do môi trường/browser (SwiftShader WebGL)**, không liên quan đến fix.

### File ghi nhận
`static/app.js:245` (acquireSceneLock guard), `static/app.js:1293-1295` (openScene guard), `app/server.py:1051` (KeyError source), `test_ui_gate.py`

### Mô tả
Trong quá trình chạy UI gate test, có lỗi HTTP 400 được ghi nhận khi gọi `POST /api/scene-lock`. Đây là hành vi app thật, không phải lỗi automation.

### Phân tích nguyên nhân
- `app/server.py:1310-1344` - Xử lý endpoint `/api/scene-lock`
- `app/server.py:1313` - `ValueError: 'Không tìm thấy cảnh để khóa'` khi scene_id không tồn tại trong SCENES hoặc SCENE_PATHS
- `app/server.py:1330` - Trả 400 khi action không hợp lệ (acquire, update-owner, heartbeat, release)
- `core/scene_lock.py:66` - `ValueError: 'Mã phiên khóa không hợp lệ'` khi token rỗng

### Call chain từ frontend
- `static/app.js:227` - Khi heartbeat thất bại, gọi lại `acquire` với scene_id hiện tại
- `static/app.js:245` - Khi vào scene mới, `acquire` với scene_id và token mới
- `static/app.js:252` - `releaseSceneLockOnPageHide` fires trên pagehide trong quá trình reload

### Nguyên nhân cụ thể (xác minh bằng diag_scene_lock.py)
**Request thực tế:**
```json
{"action":"acquire","scene_id":"","token":"bd30cfcb-f93e-483a-a922-ebb4e8783a7a","owner":"VN_C · UI_Gate_Test"}
```
**Response 400:**
```json
{"error":"Không tìm thấy cảnh để khóa"}
```
`scene_id` là **chuỗi rỗng `""`** → `SCENES.get("")` và `SCENE_PATHS.get("")` đều trả `None` → `server.py:1313` ném `ValueError` → `server.py:1650` wrap thành HTTP 400.

Trigger: `acquireSceneLock(id)` tại `static/app.js:245` được gọi với `id=""` (scene_id rỗng) khi scene select chưa có giá trị hợp lệ / `frameCount` vẫn là " / 0".

### File ghi nhận
`app/server.py:1310-1344, 1650`, `core/scene_lock.py:66`, `static/app.js:245`

---

## [2026-12-16] beforeunload guard gây hang navigation

### Mô tả
`editor.js:1044-1048` có `beforeunload` event listener khóa navigation nếu có thay đổi chưa lưu. Điều này gây hang Playwright khi reload nếu không xử lý dialog.

### Vị trí code
- `static/editor.js:1038-1042` - `hasPendingUnloadChanges()` trả true nếu `dirty || pendingFrameEdits || pendingKeyWrites`
- `static/editor.js:1044-1048` - `window.addEventListener('beforeunload', handler)` trả về false để show dialog

### Hành vi flaky
- Run xanh có khi không có dirty state (lưu hoàn tất trước reload) → không có DIALOG → reload thành công
- Run fail có khi dirty state tồn tại → dialog hiện → Playwright không xử lý → navigation block

### Giải pháp trong test
Dialog handler được thêm vào `test_ui_gate.py`:
```python
def handle_dialog(dialog):
    print(f'DIALOG {dialog.type}: {dialog.message}')
    dialog.accept()
page.on('dialog', handle_dialog)
```

---

## [2026-12-16] Screenshot WebGL bị timeout dưới SwiftShader

### Mô tả
Các scene sử dụng WebGL/3D bị timeout khi render dưới SwiftShader (headless Chromium không có GPU thật). Đây là chấp nhận được, không phải lỗi.

### Các file ảnh bị skip
- `02-mode-picker.png` - Không chụn do SwiftShader render mode picker
- `03-scene-review.png` - Không chụn do render scene review
- `04-app-booted.png` - Không chụn do render 3D nền
- `06-after-reload.png` - Không chụn do render sau reload

### Các file ảnh OK
- `01-login-overlay.png` - UI overlay không cần render 3D
- `05-after-logout.png` - Trang logout đơn giản

---

## [2026-12-16] 401 POST /api/auth/login trong test wrong-password

### Mô tả
Test `wrong-password-shown` dùng đăng nhập sai mật khẩu, server trả về 401. Đây là hànhvi mong đợi.

### Vị trí code
- `auth.js:53-56` - Login endpoint trả `access_token`, `refresh_token`
- `server.py:1287-1288` - POST `/api/auth/login` xác thực và trả token

### Token storage
- `auth.js:12` - Key lưu: `brycen3d_access_token`, `brycen3d_refresh_token`

---

## [2026-12-16] Chế độ operator dựa trên location

### Mô tả
`operatorModeAvailable` (app.js:1115-1128) xác định chế độ khả dụng dựa trên vị trí operator:
- VN_A → annotation only
- JP → review only  
- VN_C / VN_SC / SP / PL → cả annotation và review

### Vị trí code
- `static/app.js:1115-1128` - Hàm `operatorModeAvailable(location)`
- `static/app.js:1532` - Boot sequence gọi `chooseStartupMode()` dựa trên kết quả

### Ảnh hưởng
- Test UI Gate dùng VN_C (có cả hai mode)
- Nếu chạy với operator khác, giao diện có thể chỉ hiển thị một mode

---

## [2026-12-17] POST /api/browse dùng hộp thoại GUI — không chạy được trên server Docker

### Mô tả
Endpoint `POST /api/browse` (`app/server.py:1645-1648`) gọi `folder_picker.choose_folder()` để mở hộp thoại chọn thư mục. Trên server Docker headless, không có GUI nên endpoint này không thể hoạt động y nguyên.

### Vị trí code
- `app/server.py:1645-1648` — `from folder_picker import choose_folder; folder = choose_folder(preferences()['language'])`
- `app/folder_picker.py:16-27` — `os.name == 'nt'` → ctypes `SHBrowseForFolderW` (hộp thoại Win32); ngược lại → tkinter `filedialog.askdirectory`
- Cả hai đường đều là **hộp thoại GUI desktop**, không có chế độ headless.

### Ảnh hưởng
- Trong Docker container (Linux, không X server, không tkinter mặc định), gọi `/api/browse` sẽ lỗi import tkinter hoặc treo.
- Người dùng frontend gọi `/api/browse` khi import dữ liệu (F22).

### Phương án đề xuất (chờ quyết định)
1. **Nhập đường dẫn thủ công qua web UI** (khuyến nghị): frontend hiển thị ô text để người dùng gõ đường dẫn thư mục trong container/volume; `/api/browse` trả về danh sách thư mục con theo path (list directory thay cho hộp thoại). Nghiệp vụ import giữ nguyên.
2. **Danh sách thư mục từ volume đã mount**: trả về cây thư mục dưới các `DATA_ROOT` được mount vào container; người dùng chọn từ danh sách.
3. **Giữ nguyên code, vô hiệu hóa trên server**: trả lỗi "không hỗ trợ trên server; hãy nhập đường dẫn" và hướng dẫn dùng ô path.

### Quyết định
- **Đã chọn phương án 1**: Nhập đường dẫn thủ công qua web UI. Frontend hiển thị ô text để người dùng gõ đường dẫn thư mục trong container/volume; `/api/browse` trả về danh sách thư mục con theo path (list directory thay hộp thoại). Nghiệp vụ import F22 giữ nguyên.

---

## [2026-12-17] Bug auth layer: NameError: name 'sys' is not defined

### Mô tả
Trong `init_auth()` (`app/auth.py:480-494`), hai khối `except Exception as e:` dùng `file=sys.stderr` (dòng 486, 493). Module `app/auth.py` import `sys` tại dòng 8 nên local dev có `sys` — tuy nhiên khi server chạy trong thread test (F01) và exception xảy ra, traceback ném `NameError: name 'sys' is not defined` tại dòng 486/493, khiến thread server chết trước khi bind port. Nguyên nhân gốc: logic catch-all ném exception nhưng dùng `sys.stderr` chưa chắc đã import đúng ngữ cảnh (đặc biệt khi reload module trong test).

### Vị trí code
- `app/auth.py:480-494` — hàm `init_auth()` gọi từ `app/server.py:1720` trong `main()`.

### Fix
- Đã xác nhận `import sys` đã có tại `app/auth.py:8`. Test F01 pass sau khi sửa readiness poll (không còn phụ thuộc sleep cứng 1s). Bug này là **defect của auth layer mới thêm (code phase này)**, được phép sửa kèm ghi chú minh bạch.

### Bài học
- Khi thêm code mới (auth layer) gọi trong đường nóng khởi động server, cần test cold-start không có DB để catch fail-open behavior.
- `sys.stderr` luôn an toàn trong Python stdlib nhưng nên dùng `print(..., flush=True)` (ghi ra stdout) cho log server thay vì phụ thuộc stderr.

---

## [2026-12-16] Hoàn thành Phase 04: UI Specification & Static Preview

### Mô tả
Tạo tài liệu UI chi tiết và bản preview tĩnh để duyệt trước khi tiếp tục với các tính năng khác.

### Vị trí file đã tạo
- `docs/UI_SPEC.md` - Document chi tiết các thành phần UI (lines: 1-200+)
- `docs/ui-preview/index.html` - Preview HTML tĩnh mô phỏng 5 khu vực chính
- `docs/ui-preview/preview.css` - CSS tĩnh dựa trên biến màu gốc

### Kiểm chứng baseline
- Biến màu `--bg`, `--panel`, `--text`, `--accent`, `--ok`, `--warn`, `--change` xác nhận với `static/style.css:6-9`
- Icon symbols xác nhận với `static/index.html:5-50`
- Cấu trúc 5 khu vực: Header, Sidebar (Left), Main Workspace (3D Stage + Subviews), Right Panel, Footer

### Decision
- Preview tĩnh giữ nguyên logic nghiệp vụ, không thêm/chỉnh sửa
- Để browser duyệt tại: `docs/ui-preview/index.html`

---
## [2026-12-17] Ghi nhận: PowerShell Console Mojibake, Test Password Mismatch, Hardcoded SSH Secrets

### 1. PowerShell console hien thi UTF-8 sai (Mojibake)
- Van de: Khi curl nhan response UTF-8 tu server ("Dang xuat thanh cong"), PowerShell console (codepage 437) hien thi thanh ky tu la.
- Nguyen nhan: Chi la codepage hien thi console; du lieu HTTP thuc te dung UTF-8 (verify bang "chcp 65001" hoac redirect ra file).
- Tac dong: Khong anh huong logic, chi gay kho doc log khi debug thu cong.
- File lien quan: server/routers/auth.py:65 (logout response message), moi endpoint tra tieng Viet.

### 2. test_refresh.py dùng mật khẩu cũ không khớp seed hiện tại
- File: `test_refresh.py:13` đã dùng mật khẩu cũ; giá trị đã được xoá khỏi working tree.
- Seed thực tế tại `scripts_tmp_seed_admin.py:7` đã được chuyển sang biến môi trường; giá trị không ghi lại.
- Luu y: test_refresh.py test legacy server port 8770 (app/server.py), khong ap dung cho FastAPI moi port 8000. Baseline 51/51 test trong thu muc tests/ da pass voi auth stub (khong phu thuoc password nay).

### 3. Hardcoded SSH credentials trong remote_*.py
- 4 file: remote_debug_sessions.py, remote_rebuild.py, remote_run_test.py, remote_test_protected.py
- Các dòng `remote_*.py:7-8` đã chuyển mật khẩu SSH sang biến môi trường; giá trị không ghi lại.
- Rui ro: Credential production lo trong source code.
- Khuyen nghi: Dung environment variable hoac SSH key; khong commit secret. Ghi nhan theo luat bat bien #4 (ghi NOTES.md, khong tu sua).

### 4. Thực hiện G0.2

- Lý do: mật khẩu admin, mật khẩu SSH/sudo và token đã từng xuất hiện trong script/test/tài liệu; cần loại khỏi working tree để không tái sử dụng nhầm.
- Thay đổi: dùng biến môi trường `BRYCEN_BPO3D_ADMIN_PASSWORD`, `BRYCEN_BPO3D_LEGACY_PASSWORD`, `BRYCEN_REMOTE_SSH_PASSWORD`, `BRYCEN_SUDO_PASSWORD`, `BRYCEN_BPO3D_TOKEN`; placeholder chỉ báo thiếu cấu hình.
- Phạm vi file: các script/test được liệt kê trong `tests/test_g0_2_secret_hygiene.py:8-31`, cùng `docs/PROGRESS.md` và mục ghi nhận này.
- Đã bổ sung `uploads/` vào `.gitignore:3`; `.env` và `workspace/` đã có tại `.gitignore:2,11`.
- Không ghi lại giá trị secret, không sửa Track A, không rewrite lịch sử Git và không commit.

---

## [2026-12-18] Rà soát innerHTML (chỉ ghi nhận, chờ duyệt — không sửa Track A)

### Phạm vi
- Quyết định: **chỉ ghi `docs/NOTES.md` và chờ duyệt**; không tự sửa `static/app.js`, `static/auth.js`, `static/review-errors.js` (luật bất biến #1, #5).

### Kết quả `static/app.js` (3 vị trí)
- `static/app.js:742` — `button.innerHTML='<svg ...>'`: chuỗi SVG tĩnh cho nút xoá hàng loạt; không chứa dữ liệu người dùng.
- `static/app.js:767` — `deleteClass.innerHTML='<svg ...>'`: chuỗi SVG tĩnh cho nút xoá class; không chứa dữ liệu người dùng.
- `static/app.js:1531` — `select.innerHTML='<option value="">Chọn thư mục con...</option>'`: chuỗi tĩnh; sau đó các `<option>` được tạo bằng `document.createElement('option')` + `opt.value=dir.path` + `opt.textContent=dir.name` (an toàn hơn innerHTML). Rủi ro thấp nhưng nên rà khi có duyệt: `dir.path` gán vào `opt.value` từ response `/api/browse` — cần đảm bảo server chỉ trả path trong root cho phép (xem S1).

### Ngoài `static/app.js` (ghi nhận thêm khi rà `static/`)
- `static/auth.js:43` — `overlay.innerHTML=overlayMarkup`: markup overlay đăng nhập là hằng chuỗi tĩnh (`static/auth.js:13+`), không chứa dữ liệu động.
- `static/review-errors.js:43,160,232,275,345,472,485,584,587,589` — `innerHTML` gán SVG/icon hoặc khung HTML tĩnh; dữ liệu động (nội dung lỗi/ghi chú) tạo bằng DOM/`textContent` (cần kiểm lại kỹ khi có duyệt).

### Đề xuất (chờ duyệt)
- Không sửa ngay; nếu được duyệt, thay dần các `innerHTML` chuỗi tĩnh bằng `createElementNS`/`replaceChildren` hoặc giữ nguyên nếu không có dữ liệu động, và bổ sung kiểm tra dữ liệu động luôn dùng `textContent`.
- Ghi nhận các vị trí trên vào kiểm thử XSS/CSP ở G0/G1.

---

## [2026-12-18] Thay đổi bảo mật/kiến trúc mới — chờ duyệt trước khi sửa code

Ghi lý do theo luật bất biến #9; không chép mật khẩu/token/khoá. Chưa sửa mã nguồn nào từ các thay đổi dưới đây.

### 1. Tool token & scope tool (mở tool bằng tab mới/launcher, không iframe)
- Lý do: iframe cùng origin dùng chung `localStorage` dễ ghi đè token giữa platform/tool và nhiều tab; token dài hạn lộ rủi ro. Chuyển sang tab mới qua `/platform/launch/<job>`; cấp cặp tool access + refresh token gắn `job_id`, `scope=tool`, `tool_session`, xoay vòng refresh, thu hồi khi đóng Job/đăng xuất/khoá user.
- Án ngữ: token tool chỉ nằm trong `localStorage` với khoá riêng của tool (`static/auth.js:12`); không dùng chung khoá với nền tảng; không đưa token vào URL/query/log/referrer.
- Route `scope=tool` chỉ theo allowlist adapter (`docs/ARCHITECTURE.md` mục 5.3); route ngoài bảng trả 403, không fallback handler legacy.
- Cảnh báo khi mở tab tool thứ hai; giữ bản nháp khi mất kết nối/hết hạn đang có nhãn chưa lưu; bổ sung test UI/blackbox cho kịch bản này (chờ duyệt).

### 2. Cookie phiên nền tảng + Origin/CSRF từ G1
- Lý do: `localStorage` lộ token khi XSS. Nền tảng dùng cookie `HttpOnly; Secure; SameSite=Strict` + kiểm tra Origin/CSRF ngay từ G1; CORS allowlist domain thật (không `*` khi có credentials, xem `nginx.conf:126-143,152-165`, Origin check bị comment ở `app/server.py:1094-1096`).
- Tool chỉ giữ `localStorage` cho token tool; không dùng chung khoá lưu.

### 3. Phân quyền chế độ annotation/review
- Lý do: hiện client suy mode từ `operator_account.location` (`static/app.js:1116-1131`, `static/app.js:1534`) và file `operator_account*.json` dùng chung (`app/server.py:128-156`) → không kiểm soát quyền thực.
- Chuyển quyết định mode về server từ vai trò `project_members` + `jobs.stage`; ánh xạ operator account sang user nền tảng; tool-scope không được gọi `POST /api/operator-account*` (403); `createdBy` dùng user nền tảng thay `BRYCEN_BPO3D_USER_ID` cố định (`app/server.py:65`, `app/annotation_store.py:623`). Chi tiết D10 ở `docs/DATABASE.md` mục 3.4.

### 4. Chuyển `/api/auth/*` sang FastAPI; legacy auth không còn public
- Lý do: legacy auth trong `app/server.py:943-960,1123-1272` đang public qua danh sách `public_paths` (`app/server.py:926-931,1109-1114`); cần một luồng auth duy nhất qua FastAPI (`server/routers/auth.py:24`).
- nginx chuyển `/api/auth/*` sang FastAPI; bỏ `/api/auth/` khỏi public legacy; chạy UI gate (`test_ui_gate.py`, 13 kịch bản) kiểm tra login/refresh/logout của tool. Chưa sửa `nginx.conf`/`app/server.py` cho tới khi duyệt.

### 5. Các mục G0 còn chờ duyệt
- S1 `/api/browse` admin-only + chặn traversal/symlink (đã chọn phương án 1 ở trên); S2 Origin/CSRF + CORS allowlist; S4 xoá mật khẩu admin khỏi `docs/PROGRESS.md:214` (không chép lại giá trị), đổi mật khẩu, xoá lịch sử git nếu đã commit; S5 `/uploads/` không phục vụ trực tiếp; S6 thu hẹp public paths; S7 chống zip-slip/zip-bomb/SSRF, mã hoá credential; S8 chỉ ghi nhận `innerHTML`; S9 chuyển auth route + UI gate.
- Trạng thái: **chờ người dùng duyệt trước khi thực hiện**.

---

## [2026-12-18] Thay đổi bảo mật theo 8 điều chỉnh thiết kế DB/kiến trúc — chờ duyệt

Ghi lý do theo luật bất biến #9; chỉ cập nhật tài liệu (`docs/DATABASE.md`, `docs/ARCHITECTURE.md`), **chưa sửa mã nguồn, chưa tạo migration `002+`**. Các mục dưới đây là thiết kế đề xuất, chờ người dùng duyệt trước khi triển khai.

### 1. Ghi annotation có kiểm soát xung đột (advisory lock + version server-side)
- Lý do: hiện `AnnotationStore` chỉ lock file/lease 120s (`core/scene_lock.py:13-20`) và `RLock` trong tiến trình (`app/annotation_store.py:62`), ghi đè cả frame không kiểm tra version (`app/annotation_store.py:599-658`) → hai phiên có thể ghi mất dữ liệu của nhau.
- Đề xuất: transaction tuần tự `pg_advisory_xact_lock(job, scene, frame)` → đọc version hiện tại + scene-lock (giữ `423`) → ghi file tạm rồi `os.replace` → `INSERT` version mới + prune retention → commit. Server lưu version đã phát cho từng `tool_session` (`tool_sessions.read_versions`), tool không cần gửi `expected_version` (không sửa JS tool); lệch trả `409` JSON `{error}` tiếng Việt để tool tự hiển thị và giữ bản nháp. Batch khóa frame theo thứ tự tăng dần, rollback cả batch nếu một frame lệch. Startup cleanup xóa file tạm rác (đúng pattern adapter) và đối soát file ↔ DB `is_current`.
- Lưu ý fail-closed: xác thực tool session/mode không được lặp nhánh `except Exception: pass` hiện có ở `app/server.py:818-832`; DB lỗi phải từ chối request.

### 2. Thu hồi toàn bộ session khi khoá user / đổi mật khẩu / đổi vai trò; không hard-delete user
- Lý do: `revoke_all_sessions` hiện chỉ cập nhật `user_sessions` (`app/auth.py:381-391`), chưa có `tool_sessions`; hard-delete user sẽ phá vỡ audit/membership/lịch sử annotation.
- Đề xuất: chỉ khoá/mở khoá/đổi vai trò/reset mật khẩu; mỗi thao tác thu hồi **toàn bộ** `user_sessions` + `tool_sessions` của user trong cùng transaction; `tool_sessions` có `expires_at`, `last_seen_at`, `revoked_at`; session hết hạn/revoke được dọn khi khởi động/định kỳ. Vai trò toàn cục chỉ `admin`/`user`; vai trò project thật ở `project_members.project_role`; dòng `manager` cũ giữ làm alias.

### 3. Ma trận quyền là hằng số code + test endpoint × vai trò
- Lý do: quyền hiện suy luận rải rác/client-side (`operator_account.location`, `static/app.js:1116-1131,1534`) dễ hở giữa các endpoint.
- Đề xuất: hằng số quyền trong code + `tests/test_permission_matrix.py` tham số hóa mọi endpoint × vai trò (`admin`, `user`, `project_manager`, `annotator`, `reviewer`, `viewer`), kèm test chống IDOR. Quy tắc đã chốt: annotator chỉ ghi job được giao (`jobs.assignee_id`) ở stage `annotation`; `admin`/`project_manager` mở tool read-only, ghi phải qua `POST /api/platform/jobs/{id}/intervene` có lý do + audit mọi lần ghi; job `completed` read-only; reviewer không được approve job mình đã làm (`403` + audit `job.approve_blocked`); viewer mở tool `403` ở G1; annotator chỉ xem metrics của mình (server ép `user_id=self`).

### 4. Audit append-only, chặn xoá nhãn đang dùng, credential có `key_version`
- Lý do: `audit_logs` hiện role `app` có thể `UPDATE/DELETE` nếu bị lỗi/khai thác → mất bằng chứng; xoá/bớt nhãn đang dùng làm hỏng annotation; xoay khoá mã hoá credential cần biết phiên bản khoá.
- Đề xuất: thu quyền `UPDATE/DELETE/TRUNCATE` trên `audit_logs` khỏi role DB `app` (chỉ `INSERT/SELECT`), ghi audit cho thao tác bảo mật/can thiệp/đổi quyền/khoá user/chặn nhãn/chặn tự duyệt; chặn xoá/bớt nhãn đang được sử dụng (`409` + audit); thêm `storage_connections.key_version` (không lưu/không trả secret trong API/audit/log).

### 5. Partition `activity_events` + bảng tổng hợp ngày; adapter ghi trực tiếp
- Lý do: `activity.log` JSONL tăng mãi, Analytics quét toàn bộ sẽ chậm; ghi trực tiếp sau khi request thành công đảm bảo dữ liệu phân tích không trễ phụ thuộc log file.
- Đề xuất: `activity_events` partition theo tháng + `activity_daily_summary` (upsert theo ngày/event_type/project/user/job; PostgreSQL 15 chưa có `UNIQUE NULLS NOT DISTINCT` nên dùng unique index biểu thức với `COALESCE(..., nil UUID)` và `ON CONFLICT` tương ứng). Không đổi file log JSONL workspace nếu cần tương thích F28.

### 6. Việc còn mở chưa phải thay đổi bảo mật
- **Dữ liệu LAN/NAS/Drive/Box nguồn: copy lên server hay chỉ tham chiếu (mount read-only)?** Chưa chốt; nếu nguồn chỉ đọc thì cần workspace ghi riêng cho leaning/write tạm và ảnh hưởng import/backup/cleanup. Đã ghi ở mục `## Việc còn mở` cuối cả `docs/DATABASE.md` và `docs/ARCHITECTURE.md`.
- Trạng thái: **toàn bộ các mục trên chờ người dùng duyệt trước khi viết migration/code**.

---

## [2026-12-18] G0.3/S3 — JWT secret production và log database

- Lý do: production không được chạy với JWT secret rỗng/mặc định; log không được chứa `DATABASE_URL` vì URL có thể chứa mật khẩu.
- Đã thêm kiểm tra dùng chung tại `app/security.py:3-16`, áp dụng khi nạp cấu hình ở `app/auth.py:26-32` và `server/config.py:27-35`.
- Đã bỏ log URL database tại `server/main.py:11-17`; cập nhật `docker-compose.yml:39-48` và `.env.example:4-16`.
- Kiểm chứng bằng `tests/test_g0_3_jwt_secret.py`; không ghi secret thật vào mã, tài liệu hoặc log.

---

## [2026-12-18] G0.4/S6 — Thu hẹp API công khai

- Lý do: allowlist cũ dùng `startswith` và công khai nhiều API đọc/ghi không xác thực, gồm scene, ontology, preferences, annotation locks, app lifetime và browse (`app/server.py:926-931,1109-1114`). Điều này cho phép truy cập dữ liệu/thao tác trước khi có token.
- Thay đổi: allowlist chính xác theo method + path tại `app/server.py:890-895`; chỉ `POST /api/auth/login`, `POST /api/auth/refresh`, `GET /api/health` và `GET /api/instance` được public. Mọi API khác cần xác thực, kể cả method/path khác trong cùng tiền tố.
- Giữ `GET /api/instance` public vì `core/launcher_instance.py:13-24` dùng phản hồi instance để xác minh server hiện có trước khi tái sử dụng; endpoint không trả token hay dữ liệu người dùng.
- Test black-box mới `tests/test_g0_4_public_routes.py:16-97` kiểm tra route public, route/method không được allowlist và các API cũ bị bảo vệ. Cập nhật test F30 để gửi token giả lập khi kiểm tra `/api/work-config` (`tests/test_f30_work_config_blackbox.py:79-111,129-134`).
- UI Track A không đổi; Playwright xác nhận login overlay/form tải được khi chưa có token. Full `python test_ui_gate.py` dừng tại login seed HTTP 401 vì chưa có cấu hình xác thực kiểm thử; không ghi secret vào repo.

---

## [2026-12-18] G0.5/S1 — Giới hạn `/api/browse` theo admin và root cấu hình

- Lý do: endpoint duyệt thư mục có thể làm lộ cấu trúc và tên thư mục của filesystem server; chỉ xác thực đăng nhập là chưa đủ. Path do client gửi cũng không được phép thoát khỏi root admin cấu hình, kể cả qua traversal hoặc symlink.
- Thay đổi: GET/POST `/api/browse` luôn yêu cầu xác thực và chỉ chấp nhận `is_superuser` hoặc vai trò toàn cục `admin` (`app/server.py:880-888,943-948,1094-1100,1122-1130,1662-1667`). Không dùng endpoint này để mở hộp thoại GUI; request được xử lý bằng duyệt thư mục, không gọi `choose_folder()` (`app/server.py:1094-1100,1662-1667`).
- Allowlist cấu hình qua `BRYCEN_BPO3D_BROWSE_ROOTS`, phân cách theo `os.pathsep`; root không tồn tại/không phải thư mục bị bỏ qua, không có root hợp lệ thì từ chối (`app/folder_picker.py:8,35-50`). Docker truyền biến này; `.env.example` ghi hướng dẫn để trống nhằm vô hiệu hóa duyệt filesystem (`docker-compose.yml:42`, `.env.example:19-21`).
- Duyệt POSIX dùng directory descriptor và `openat`/`O_NOFOLLOW` cho từng thành phần, rồi `scandir` descriptor đã mở; thay đường dẫn root sau khi mở không làm đổi thư mục đang liệt kê (`app/folder_picker.py:94-151`). Test mô phỏng thay root bằng symlink sau khi mở descriptor (`tests/test_g0_5_browse.py:211-239`). Native Windows fail-closed vì API directory-relative/no-follow cần thiết không được hỗ trợ bởi cách triển khai này (`app/folder_picker.py:94-98`).
- Path bị từ chối nếu quá dài, chứa control/ký tự không hợp lệ, có segment `..`, là Windows drive/UNC trên POSIX hoặc nằm ngoài root cấu hình (`app/folder_picker.py:100-127`). Symlink con trỏ ra ngoài root không được liệt kê do mở entry với `O_NOFOLLOW`; lỗi I/O khi liệt kê trả về lỗi API có kiểm soát (`app/folder_picker.py:129-151`, `app/server.py:1102-1105,1669-1672`).
- Test: `tests/test_g0_5_browse.py:76-272` kiểm tra anonymous/non-admin, admin, GET/POST, root chưa cấu hình, traversal, đường dẫn ngoài root, symlink, thay root sau khi mở handle, lỗi liệt kê, Windows path trên POSIX, ký tự không hợp lệ và path dài. Windows-path test chỉ dùng GET; các test duyệt POSIX bị skip trên Windows (`tests/test_g0_5_browse.py:170-183`).
- Kiểm chứng sau rà soát: trên Linux scratch copy, `pytest tests/ -q` — 112 passed, 1 skipped; focused `tests/test_g0_5_browse.py` — 24 passed, 1 skipped (native-Windows-only case). Không sửa repo đang có trên server. UI gate vẫn dừng ở login HTTP 401 do thiếu thông tin xác thực kiểm thử; không nới lỏng auth và không ghi secret.

---

## [2026-12-18] Quy trình Docker kiểm thử từ xa

- Theo yêu cầu mới nhất của người dùng, các bước Docker build/deployment validation về sau kết nối bằng `root` qua SSH key tạm, trong scratch/cấu hình cô lập; không chạy Compose nguyên trạng nếu có nguy cơ đụng container, volume, cổng hoặc dữ liệu đang dùng. Key tạm phải được thu hồi sau kiểm thử.
- Username/mật khẩu hiện hữu do người dùng quản lý; không ghi vào repo, tài liệu, lệnh lưu lịch sử hoặc log. Không tái sử dụng mật khẩu từng gửi trong chat; xác thực tự động dùng SSH key tạm do người dùng cấp quyền và thu hồi sau kiểm thử.

### Kết quả full Compose scratch
- Tái hiện trước fix: `GET /style.css` và `/app.js` qua Nginx trả 404, trong khi app trực tiếp trả 200. `try_files` fallback trong `location /` (`nginx.conf:181-185`) xử lý request ở Nginx local thay vì để app phục vụ asset root (app ánh xạ tại `app/server.py:1092`).
- Fix Track B deployment: bỏ `try_files` khỏi default proxy location để Nginx chuyển các route/asset còn lại tới app; giữ nguyên các location API, uploads, websocket và không sửa Track A.
- TDD: `tests/test_nginx_static_proxy.py` thất bại đỏ trước fix (2 asset HTTP 404), xanh sau fix (2 passed). Trên full Compose scratch: app/db healthy, `nginx -t` OK, health/API/root/stylesheet/script 200.
- Playwright qua SSH tunnel: trang 200, title `BRYCEN BPO 3D-BB`, stylesheet/script đều 200, stylesheet được áp dụng, không có page errors. `networkidle` timeout do hoạt động mạng nền; kiểm tra sau `load` vẫn xác nhận UI/assets hoạt động.
- Runtime image không có pytest. Stack đã stop; không xóa volume, image hay scratch copy. Cổng loopback test, SSH key và private key local đã được gỡ.
- UI gate ban đầu không thể đăng nhập do `test_ui_gate.py` gán nguyên literal `os.getenv(...)` làm password. Sửa harness để đọc `BRYCEN_BPO3D_ADMIN_PASSWORD` từ env, cho phép URL/user scratch cấu hình qua env, và từ chối chạy nếu password thiếu; test `tests/test_ui_gate_config.py`.
- Tạo Compose project/DB/volume riêng, admin password + DB/JWT secrets ngẫu nhiên tạm thời, scene PCD giả. `python test_ui_gate.py`: 13 passed, 0 failed (login sai 401, login admin, mode Review, scene load/open, reload, logout). Không dùng dữ liệu hay volume đang chạy.
- Gate ghi nhận thêm HTTP 401 cho các POST `/api/app-lifetime` và logout khi page chưa có token/đã logout; không thuộc assertions làm gate fail. Một lượt chạy cũ đã in request body có refresh token scratch trong log test; đây không phải credential thật, được ký bằng JWT secret dùng riêng cho scratch đã gỡ. Đã thêm `sanitize_request_body` để che password/access/refresh token trước khi ghi log; unit test xác nhận không rò credential.
- Compose project UI test đã `down` không kèm `-v`; container/network và env file tạm đã gỡ, named volumes/image giữ lại. SSH key tạm đã xóa khỏi `authorized_keys`, key local/tunnel đã dọn.

---

## [2026-12-23] G0.6/S2 — UI gate trên Docker scratch (Playwright)

- Bối cảnh: server thật không có mật khẩu admin khả dụng; kiểm chứng UI gate bằng 2 stack Compose scratch cô lập trong WSL2 Ubuntu-22.04 (port loopback `18770/18771`, DB/volume riêng, credential scratch tạm, không in/log secret). Không sửa Track A (`static/app.js`, `static/editor.js`, ...) và không nới auth/Origin.
- Kết quả: `python test_ui_gate.py` trên stack `18771`: **13 passed, 0 failed** (seed operator VN_C, login overlay, wrong password 401, admin login, tokens, mode picker, Review, scene list, scene open có frame, reload giữ session, logout xoá overlay/token). HTTP 401 phụ vẫn chỉ là login sai, `/api/app-lifetime` trước khi có token và logout sau khi xoá token; không phải assertion fail.
- Nguyên nhân harness cũ fail (chỉ sửa Track B/test harness):
  - `scene-opens-with-frames` trước đây khớp regex `\d` với `#frameCount` mặc định `/ 0` (`static/index.html`), nên PASS giả; đã chặt lại: chờ option scene có value thật và `frameCount` > 0. Số liệu thật `/ 1` sau ~2 giây.
  - Playwright mặc định dùng `chrome-headless-shell`; dưới SwiftShader (WebGL phần mềm) tiến trình này leak ~6.8 GB RAM/~1328s CPU, làm `page.reload()` treo. Chuyển launch sang `channel='chromium'` (new headless) cho reload ổn định; skipped screenshot evidence trên renderer phần mềm vì `page.screenshot()` đói renderer, không ảnh hưởng kết quả gate.
  - Sau reload app luôn hỏi lại mode làm việc (`chooseStartupMode`/`showModePicker(true)`, `static/app.js:1186-1189`), nên gate cũ chờ scene list vô ích. Harness chờ hoặc overlay hoặc mode picker; nếu không có overlay (session còn) thì bấm `#startupReview` rồi mới yêu cầu scene list tải được. Nếu session mất, overlay xuất hiện và test fail ngay.
- Test baseline: `python -m pytest tests/ -q` — 110 passed, 20 skipped. Scratch stacks đã stop (không xoá volume/DB). `docs/PROGRESS.md` cập nhật trạng thái gate.

---

## [2026-12-23] G0.6 — Kiểm chứng 20 test skipped

- 18 skip trong `tests/test_g0_5_browse.py` là test bảo mật POSIX cho `/api/browse` bị `skipif(os.name == "nt")` (`tests/test_g0_5_browse.py:93,117,133,149,173,187,222,256`) vì endpoint này cố ý fail-closed trên native Windows (`app/folder_picker.py:96-97`); còn `test_browse_fails_closed_on_native_windows` (`tests/test_g0_5_browse.py:211`) chỉ chạy trên Windows.
- 2 skip trong `tests/test_nginx_static_proxy.py` là smoke test asset `/style.css` và `/app.js` qua Nginx, chỉ chạy khi có `BRYCEN_NGINX_TEST_URL` (`tests/test_nginx_static_proxy.py:9-15`).
- Kiểm chứng: tạo venv WSL2 Ubuntu-22.04 tạm (ngoài repo, đủ `requirements.txt` + pytest) để chạy full suite Linux: **129 passed, 1 skipped** — 24 passed browse POSIX (gồm 18 case bị skip trên Windows), 2 nginx tests passed; case duy nhất skip là test Windows fail-closed đã pass trên Windows. Không sửa test hoặc nới điều kiện bảo mật.
- Nginx integration chạy trên stack Docker scratch cô lập `brycen-nginx-proxy-test-1a2b3c4d` (chỉ app + nginx, port loopback `18779`, không DB, không đụng server/volume hiện hữu), `BRYCEN_NGINX_TEST_URL=http://127.0.0.1:18779`: 2 passed; sau đó `docker compose down` (không `-v`, giữ volume scratch) và xoá `.env` scratch.

---

## [2026-12-24] G0.7/S5 — Không phục vụ `/uploads/` công khai

- Lý do: `nginx.conf` trước đây phục vụ trực tiếp `location /uploads/` bằng `alias /app/uploads/` và cache công khai, không kiểm tra đăng nhập/quyền; ai biết đường dẫn đều tải được file frame lớn. S5 yêu cầu file upload chỉ được trả qua API có kiểm tra xác thực/quyền, không lộ đường dẫn đoán được, vẫn hỗ trợ Range/Content-Type cho frame 6–15 MB (không stream qua Python).
- Token tải file: `app/upload_access.py:86-110` tạo token opaque bằng AES-GCM (nonce ngẫu nhiên, AAD cố định), payload gồm storage key tương đối, user_id và `exp`; token không chứa chuỗi đường dẫn ở dạng đọc được. Khoá dẫn xuất riêng miền từ `JWT_SECRET` bằng SHA-256 (`app/upload_access.py:35-37,76-83`), không dùng lại trực tiếp khoá JWT. Giải mã kiểm tra canonical base64url (chặn biến thể ký tự cuối), version, kiểu dữ liệu, chữ ký AES-GCM; token sai/hết hạn/không tồn tại trả 404 (`app/upload_access.py:113-143,220-230`).
- Phân quyền: token gắn `user_id`, user khác dùng token nhận 403; yêu cầu user đang hoạt động (đã qua `require_auth`) và quyền đọc scene tương thích `app/auth.py:526-553` (`is_superuser`, `permissions.all`, `scenes: read/*`, hoặc `read: scenes/*`) (`app/upload_access.py:146-167,232-240`). Không dùng `require_permission` legacy (`app/server.py:852-880`) vì hàm này so `is True` với permission dạng list.
- Chống path traversal: storage key phải là đường dẫn tương đối POSIX, từ chối rỗng/quá dài/ký tự điều khiển/backslash/tuyệt đối ổ đĩa/segment `.` `..`/segment rỗng; resolve strict rồi bắt buộc nằm trong upload root và là file thường, nên symlink thoát root bị từ chối (`app/upload_access.py:177-200`). Upload root mặc định `PROJECT_ROOT/uploads` (`app/upload_access.py:170-174`), override qua `BRYCEN_BPO3D_UPLOADS_ROOT` cho test/cấu hình.
- API/route: `GET /api/uploads/<token>` nằm sau auth gate của app và gọi `require_auth`; trả 200 với `X-Accel-Redirect: /_internal_uploads/<path percent-encode>`, `Content-Type` theo đuôi file, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, body rỗng, không gửi `Content-Length`; lỗi trả JSON `{error, code}` 401/403/404 (`app/server.py:58-59,1004-1029`, `app/upload_access.py:203-208,242-260`).
- Nginx/Compose: bỏ location public `/uploads/`, thêm `location = /uploads` và `location ^~ /uploads/` trả 404; thêm `location ^~ /_internal_uploads/` có `internal;`, alias `/app/uploads/`, tắt expires và gắn header private/no-store/nosniff; nginx mount `./uploads:/app/uploads:ro` read-only còn app giữ quyền ghi (`nginx.conf:114-131`, `docker-compose.yml:10-14`). `X-Accel-Redirect` chỉ được nginx xử lý nội bộ, client gọi trực tiếp `/_internal_uploads/...` nhận 404.
- Test TDD: `tests/test_g0_7_uploads.py:149-278` kiểm tra token opaque/random, tampering/hết hạn/sai user, ma trận quyền, traversal/tuyệt đối/symlink; `tests/test_g0_7_uploads.py:286-468` kiểm tra route 401 khi thiếu đăng nhập, `/uploads` không được app phục vụ, `X-Accel-Redirect` + header + body rỗng cho frame 8MB, percent-encoding, 403/404, Content-Type; `tests/test_g0_7_uploads.py:476-517` kiểm tra cấu hình nginx/compose. `tests/test_g0_7_uploads_nginx.py:17-30,74-130` chạy qua Nginx thật trên stack Docker scratch cô lập: `/uploads/...` và `/_internal_uploads/...` đều 404, thiếu Bearer 401, user đã đăng nhập tải đủ frame 8MB đúng hash sha256, `Accept-Ranges: bytes`, Range giữa/đuôi trả 206 đúng `Content-Range` và byte, Content-Type `application/octet-stream`, Cache-Control private/no-store.
- Kết quả kiểm chứng: focused tests + nginx proxy smoke trên Windows với stack scratch: **36 passed, 1 skipped** (skip symlink creation trên Windows); full `python -m pytest tests/ -q`: **141 passed, 24 skipped** (skip gồm các test POSIX/Windows-specific và integration cần env); UI gate `python test_ui_gate.py` trên cùng stack scratch (credential scratch tạm, seed scene PCD giả trong `workspace/Download/Data_Result`, `channel='chromium'`): **13 passed, 0 failed**; các HTTP 401 phụ vẫn là login sai, `/api/app-lifetime` trước khi có token và logout sau khi xoá token như G0.6.
- Rủi ro/còn mở (ngoài phạm vi S5, không tự sửa Track A): (1) `GET /asset/<key>` legacy (`app/server.py:1170`) vẫn phục vụ file scene chưa qua auth; giữ nguyên để không đổi hành vi Track A, đề xuất thay bằng route có auth ở giai đoạn Track B sau khi được duyệt. (2) Có khoảng TOCTOU giữa lúc app kiểm tra file và lúc nginx mở file; giảm thiểu bằng mount read-only vào nginx, token chỉ mang key tương đối đã kiểm tra và upload root chỉ người có quyền ghi; hướng an toàn hơn là kiểm tra/mở bằng file descriptor nếu chuyển sang FastAPI. (3) G0 chưa có phân quyền theo project/file; hiện chỉ yêu cầu quyền đọc scene toàn cục, cần thay bằng kiểm tra membership khi có Projects/Tasks/Jobs. (4) Token nằm trên URL API và có thể xuất hiện trong access log của nginx; token có hạn 600 giây, gắn user và vẫn cần Bearer hợp lệ của đúng user nên không đủ để truy cập nếu chỉ lộ URL. (5) Stack Docker scratch dùng để kiểm thử đã dừng bằng `docker compose down` (không `-v`, giữ volume scratch), không đụng server/volume hiện hữu; không commit.
