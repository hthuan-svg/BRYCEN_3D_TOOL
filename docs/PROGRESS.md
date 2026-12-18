# Tiến độ

Cập nhật: 2026-12-18.

## G0.5/S1 — Bảo vệ `/api/browse`

- `/api/browse`: chỉ admin; POSIX directory handles/no-follow, Windows fail-closed. Test: `tests/test_g0_5_browse.py`.
- Chỉ admin đã xác thực được duyệt root cấu hình `BRYCEN_BPO3D_BROWSE_ROOTS`; POSIX neo bằng directory handles/no-follow, Windows native fail-closed. Test browse: `tests/test_g0_5_browse.py`.
- Regression asset: 2 passed trên Docker scratch; Nginx health/API/root/assets 200. UI gate Docker scratch: **13 passed, 0 failed** (wrong/right password, mode Review, fake scene, reload, logout).
- Full tests Windows: 97 passed, 20 skipped; browse test Linux trước đó: 24 passed, 1 skipped. `docs/NOTES.md` ghi chi tiết 401 phụ do app-lifetime/logout; gate chính đều qua. Compose scratch riêng đã dừng/gỡ container, không xóa volume/image/scratch gốc; key và env bí mật tạm thu hồi/gỡ.

## G0.4/S6 — Thu hẹp API công khai

- Allowlist theo method/path: public chỉ login, refresh, health và GET instance; route khác yêu cầu xác thực.
- Test: `tests/test_g0_4_public_routes.py`; F30 gửi Bearer test token cho `/api/work-config`.
- Kiểm tra: `python -m pytest tests/ -q` — 88 passed. Login overlay/form tải được khi chưa có token (Playwright smoke).
- Lượt UI gate lịch sử ở G0.4 dừng HTTP 401; G0.5 đã chạy lại thành công trên scratch với credential env tạm.

## G0.3/S3 — JWT secret production và log database

- Production (`APP_ENV=production`) từ chối `JWT_SECRET` thiếu, rỗng hoặc mặc định ở cả `app/` và `server/`.
- Đã bỏ log `DATABASE_URL`; cập nhật Docker Compose và `.env.example`.
- Test mới: `tests/test_g0_3_jwt_secret.py`.

## G0.2 — Dọn thông tin nhạy cảm

- Đã chuyển nội dung tiến độ cũ sang [`PROGRESS_ARCHIVE.md`](PROGRESS_ARCHIVE.md).
- Đã thay mật khẩu, token và khoá hardcode trong script/test/tài liệu bằng biến môi trường hoặc placeholder.
- Đã bổ sung `uploads/` vào `.gitignore`; `.env` và `workspace/` tiếp tục được loại trừ.
- Test mới: `tests/test_g0_2_secret_hygiene.py`.

## Kiểm tra

- Windows full tests: 98 passed, 20 skipped; Linux full 112 passed/1 skipped.
- Docker/Playwright: xem kết quả G0.5 ở trên; runtime image không có pytest.

## Còn tồn đọng

- Chưa rewrite lịch sử Git (cần duyệt).
- Các mục G0 tiếp theo trong `docs/ROADMAP.md` chưa triển khai; cần người dùng duyệt từng bước.
