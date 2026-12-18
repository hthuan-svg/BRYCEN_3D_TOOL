---
description: Nhập dữ liệu local cũ
agent: build
---
Viết script import từ dữ liệu local (đường dẫn do tôi truyền vào, chỉ đọc) sang DB và storage:
- Có `--dry-run`, `--owner <username>`, chạy lại không tạo bản trùng.
- Báo cáo số bản ghi nguồn/đích, checksum file, dòng lỗi. Không âm thầm bỏ qua lỗi.
- Thử trên bản sao trước.

Ghi chú thêm từ người dùng: $ARGUMENTS
