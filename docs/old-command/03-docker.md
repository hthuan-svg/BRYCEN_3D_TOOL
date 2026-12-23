---
description: Dựng server và Docker
agent: build
---
Thực hiện theo ARCHITECTURE.md đã duyệt.
1. Tách logic nghiệp vụ thành `core/` không phụ thuộc UI; chạy lại baseline.
2. Tạo API và web UI giữ đúng luồng thao tác, nhãn, mặc định của bản cũ.
3. Dockerfile multi-stage, user non-root, healthcheck; docker-compose.yml (proxy, app, db); volume cho dữ liệu; `.env.example`; `.dockerignore`.
4. Chỉ proxy mở cổng ra ngoài. Pin phiên bản image.
Làm từng tính năng theo ID, cập nhật trạng thái. Chưa có auth nên chỉ bind 127.0.0.1.

Ghi chú thêm từ người dùng: $ARGUMENTS
