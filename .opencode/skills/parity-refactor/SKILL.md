---
name: parity-refactor
description: Dùng khi tách, di chuyển hoặc bọc lại code cũ mà phải giữ nguyên hành vi
---
1. Tìm Feature ID liên quan trong docs/FEATURES.md; chưa có test thì viết trước.
2. Mỗi bước chỉ làm một loại thay đổi: di chuyển HOẶC đổi giao tiếp, không cả hai.
3. Giữ nguyên thuật toán, mặc định, thứ tự xử lý, làm tròn, encoding, tên file xuất.
4. So output mới với output chuẩn. Lệch thì dừng, không sửa test cho khớp.
5. Soát biến global và file tạm dùng chung vì sẽ lỗi khi nhiều người dùng.
