# Tiến độ

Cập nhật: 2026-12-24.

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
- `/asset/<key>` legacy chưa xác thực (giữ nguyên Track A, ghi `docs/NOTES.md`); S4/S8 và các mục G0 khác chưa làm.
