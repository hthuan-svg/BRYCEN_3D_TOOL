---
description: Thiết kế kiến trúc và database
agent: analyst
---
Đọc DISCOVERY.md, FEATURES.md và bản tham chiếu ARCHITECTURE.md, DATABASE.md. Không sửa code.
1. Chọn stack phù hợp ngôn ngữ hiện có, ưu tiên ít viết lại nhất. Nêu 2 phương án, ưu/nhược, đề xuất 1. (Nếu là Python, so sánh Django + DRF với FastAPI.)
2. Cập nhật ARCHITECTURE.md theo dự án thật: service, API endpoint, ánh xạ từng Feature ID -> màn hình/endpoint.
3. Cập nhật DATABASE.md: ERD mermaid, bảng, khoá, index. Chỉ giữ bảng thực sự cần; mỗi trường dữ liệu local phải có chỗ đến.
4. Chỉ thêm Redis/worker nếu có tác vụ chạy lâu.
5. Liệt kê rủi ro và quyết định cần tôi chốt. Dừng chờ duyệt.

Ghi chú thêm từ người dùng: $ARGUMENTS
