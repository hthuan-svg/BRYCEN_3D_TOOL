---
name: db-design
description: Dùng khi thiết kế bảng, viết migration hoặc truy vấn PostgreSQL
---
- Mỗi trường dữ liệu cũ có chỗ đến, ghi bảng ánh xạ.
- Khoá ngoại, NOT NULL, UNIQUE đặt ở DB; jsonb chỉ cho dữ liệu cấu trúc thay đổi.
- Index theo truy vấn thật, gồm owner_id và khoá ngoại. Danh sách phải phân trang.
- timestamptz (UTC). Migration đã áp dụng thì không sửa, tạo cái mới.
- Truy vấn tham số hoá, tránh N+1, ghi nhiều bảng dùng transaction.
