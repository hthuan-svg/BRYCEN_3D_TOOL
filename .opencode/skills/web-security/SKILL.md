---
name: web-security
description: Dùng khi làm đăng nhập, phân quyền, upload hoặc endpoint API
---
- Mặc định từ chối; kiểm tra quyền sở hữu ở server cho từng object (chống IDOR).
- Dùng auth của framework; CSRF, cookie an toàn, rate limit đăng nhập.
- Validate input, giới hạn kích thước, chống path traversal, không ghép chuỗi SQL/lệnh shell.
- Không log mật khẩu, token. Lỗi trả về không lộ stack trace.
