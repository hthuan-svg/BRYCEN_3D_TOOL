# Tiến độ

Cập nhật: 2026-12-25.

## G1.4 — API admin: user + audit log (chưa commit)
- `server/routers/admin.py` (mới): `GET/POST /api/platform/users`, `PATCH /api/platform/users/{id}`
  (full_name/email/role/is_active), `POST /api/platform/users/{id}/reset-password`,
  `GET /api/platform/audit-logs` (lọc `user_id` = resource_id, `action`; phân trang).
  **Không có DELETE user** (không xoá cứng).
- `server/permissions.py`: 5 route mới trong `ENDPOINT_POLICY`, chỉ `admin` (fail-closed).
- Mỗi thao tác ghi = 1 transaction: UPDATE users + revoke toàn bộ `user_sessions` + 1 dòng
  `audit_logs` (`user.create|update|lock|unlock|reset_password`). Khoá/đổi vai trò/reset mật khẩu
  đều thu hồi phiên — token tool cũng là dòng `user_sessions` (bị chặn theo `revoked_at`).
- Chặn khoá/hạ vai trò admin cuối cùng → 409. `server/routers/auth.py`: login user bị khoá giờ
  trả 403 sạch thay vì 500 (bắt `AuthError`) — xem `docs/NOTES.md` G1.4, chờ duyệt luật #9.

### Kiểm chứng
- `python -m pytest tests/test_step_1_4_admin_users.py -q` → **18 passed** (Part A không DB +
  Part B scratch PG `brycen-pg13-scratch:55432` qua `BRYCEN_TEST_PG_URL`).
- Full suite: **232 passed, 33 skipped, 2 fail có từ trước** (chi tiết + phương án: `docs/NOTES.md` G1.4).
- Scratch stack `brycen-g13-scratch` (đã rebuild platform-api): smoke qua nginx — users/audit-logs
  200 (admin), POST thiếu Origin 403, không token 401. `test_ui_gate.py`: **13 passed, 0 failed**.

## Bước trước
- G1.3 (ma trận phân quyền + guard), G1.2 (platform-api + nginx), G1.1 (DB + migration runner),
  G0.8 và các bước G0.x trước đó: chi tiết chuyển sang [`PROGRESS_ARCHIVE.md`](PROGRESS_ARCHIVE.md).

## Còn tồn đọng
- Chưa rewrite lịch sử Git (cần duyệt).
- `/asset/<key>` legacy chưa xác thực (giữ nguyên Track A, ghi `docs/NOTES.md`).
- Bảng `tool_sessions` (DB7, bước mở Job): khi tạo phải bổ sung thu hồi tại
  `server/routers/admin.py` (shortcut đã ghi trong code + NOTES).
- 2 test fail có sẵn: `test_runner_baselines...` (env scratch có mật khẩu — NOTES G1.4) và
  `test_progress_is_archived...` (đã xử lý trong bước này, sẽ xanh ở lần chạy sau).
- Track A bug/cải tiến: xem `docs/NOTES.md`.
