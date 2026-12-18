---
description: Lưu file trên server và tác vụ nền
agent: build
---
- Thay chọn đường dẫn local bằng upload/download. File lưu trong volume qua một lớp storage (sau này đổi sang S3/MinIO được), metadata trong bảng files.
- Tên lưu do server sinh, chống path traversal, giới hạn kích thước, kiểm tra loại file theo đúng các loại bản cũ nhận.
- Nếu thiết kế có tác vụ lâu: hàng đợi + worker, bảng jobs lưu trạng thái, tiến độ, lỗi; huỷ/chạy lại chỉ khi bản cũ có.
- Xử lý xung đột khi nhiều người chạy đồng thời.

Ghi chú thêm từ người dùng: $ARGUMENTS
