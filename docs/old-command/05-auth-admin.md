---
description: Đăng nhập, phân quyền, trang admin
agent: build
---
1. Dùng thư viện auth chuẩn của framework, không tự viết mã hoá. Mật khẩu băm Argon2 hoặc bcrypt; session cookie HttpOnly/Secure/SameSite; CSRF; giới hạn đăng nhập sai.
2. Vai trò: admin, user. Không có đăng ký công khai.
3. Admin tạo đầu tiên bằng lệnh CLI trong container.
4. Trang admin: tạo/sửa/khoá user, reset mật khẩu, gán vai trò, xem audit log. Không cho khoá admin cuối cùng.
5. Mọi dữ liệu và file có owner_id; kiểm tra quyền ở backend trên mọi endpoint.
6. Viết test: user A không đọc/sửa/xoá được dữ liệu của user B.

Ghi chú thêm từ người dùng: $ARGUMENTS
