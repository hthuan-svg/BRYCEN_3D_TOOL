---
description: Khảo sát codebase
agent: analyst
---
Khảo sát TOÀN BỘ codebase. Không sửa code. Tạo:
1. `docs/DISCOVERY.md`: ngôn ngữ, framework, dependency, entry point, sơ đồ module (mermaid), loại ứng dụng (CLI/desktop/web local/script), cấu hình, biến môi trường.
2. `docs/FEATURES.md`: bảng `ID | Tính năng | Cách dùng hiện tại | Input | Output | File:dòng | Cách kiểm chứng | Trạng thái`.
3. Trong DISCOVERY.md, mục "Lưu trữ": mọi nơi đọc/ghi file, JSON, CSV, SQLite, cache, registry; cấu trúc từng loại; kích thước dự kiến.
4. Mục "Rào cản lên server": phụ thuộc GUI, phần cứng, hệ điều hành, biến global/trạng thái dùng chung (lỗi khi nhiều người dùng), tác vụ chạy lâu, secret hardcode.
Cuối cùng đặt cho tôi các câu hỏi còn thiếu (số người dùng, cấu hình máy chủ, GPU, LAN hay Internet, dung lượng dữ liệu).

Ghi chú thêm từ người dùng: $ARGUMENTS
