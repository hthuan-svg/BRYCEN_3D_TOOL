# Bộ kit: chuyển ứng dụng chạy local thành server Docker (OpenCode)

## Chuẩn bị
1. Sao lưu code VÀ dữ liệu local ra nơi khác.
2. `git init` (nếu chưa có), commit, tạo nhánh `refactor/server`.
3. Chép toàn bộ nội dung kit vào thư mục gốc dự án (`.opencode` là thư mục ẩn). Nếu đã có AGENTS.md thì gộp lại.
4. Không để mật khẩu, API key, dữ liệu thật trong thư mục mà AI đọc được.
5. Kit viết cho OpenCode V2 (`opencode --version`). V1 dùng cú pháp quyền khác.

## Thứ tự chạy (mỗi lệnh một phiên mới)
| Lệnh | Việc | Bạn phải duyệt |
|---|---|---|
| /00-discovery | Khảo sát code, lập danh sách tính năng | Danh sách có thiếu gì không |
| /01-baseline | Viết test chốt hành vi hiện tại | Test chạy xanh trên code cũ |
| /02-design | Chọn stack, kiến trúc, DB | **Duyệt trước khi sửa code** |
| /03-docker | Server + web/API + Docker Compose | Tính năng chạy qua trình duyệt |
| /04-database | PostgreSQL + migration | Bảng đúng với dữ liệu |
| /05-auth-admin | Đăng nhập, phân quyền, trang admin | User không xem được dữ liệu của nhau |
| /06-storage-jobs | File lưu trên server, tác vụ nền | Upload/tải/tiến độ |
| /07-migrate-data | Nhập dữ liệu local cũ | Số lượng và checksum khớp |
| /08-hardening | Bảo mật, backup, tài liệu vận hành | Khôi phục thử từ backup |

Sau mỗi giai đoạn: chạy `/verify`, tự thử tay, rồi commit. Chưa đạt thì không sang bước sau.

## Mẹo dùng nhiều AI
- Model mạnh về suy luận: 00, 02, 05, verify.
- Model code nhanh/rẻ: các bước triển khai.
- Cho model KHÁC với model viết code chạy `/verify`.
- Chọn model bằng `/models` trong OpenCode.
# BRYCEN_BPO_3D
# BRYCEN_3D_TOOL
# BRYCEN_3D_TOOL
# BRYCEN_3D_TOOL
