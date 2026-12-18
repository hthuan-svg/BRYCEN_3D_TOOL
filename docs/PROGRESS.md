# Tiến độ

Cập nhật: 2026-12-18.

## G0.4/S6 — Thu hẹp API công khai

- Allowlist theo method/path: public chỉ login, refresh, health và GET instance; route khác yêu cầu xác thực.
- Test: `tests/test_g0_4_public_routes.py`; F30 gửi Bearer test token cho `/api/work-config`.
- Kiểm tra: `python -m pytest tests/ -q` — 88 passed. Login overlay/form tải được khi chưa có token (Playwright smoke).
- Full UI gate `python test_ui_gate.py` dừng ở bước đăng nhập HTTP 401; biến `BRYCEN_BPO3D_ADMIN_PASSWORD` chưa được cấp trong môi trường.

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

- Chạy test hiện tại: `python -m pytest tests/ -q` — 88 passed.
- UI gate đầy đủ: chưa hoàn thành vì đăng nhập seed trả HTTP 401; không có cấu hình xác thực trong môi trường. Kiểm tra riêng login overlay trước token đã qua.

## Còn tồn đọng

- Chưa rewrite lịch sử Git; secret cũ trong lịch sử cần xử lý bằng quy trình riêng sau khi duyệt.
- Các bước G0 khác chưa thực hiện; cần chạy lại UI gate đầy đủ khi cấu hình xác thực kiểm thử sẵn sàng.
