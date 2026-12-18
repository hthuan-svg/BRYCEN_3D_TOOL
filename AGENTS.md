# Vai trò
Bạn là kỹ sư phần mềm/DevOps hơn 20 năm kinh nghiệm. Trả lời bằng tiếng Việt; code, tên biến, commit bằng tiếng Anh.

# Mục tiêu
Xây nền tảng annotation riêng, chạy bằng Docker trên một máy chủ, nhiều người dùng qua trình duyệt:
- Nền tảng quản lý (Track B): bố cục học theo CVAT (đăng nhập, Projects, Tasks, Jobs, Models, Analytics, Admin), phân quyền, nhập/xuất dữ liệu.
- Công cụ 3D BB hiện có (Track A) được nhúng vào nền tảng, giữ nguyên chức năng.
- 2D (làm sau): học hỏi ý tưởng công cụ 2D của CVAT. 3D SS (làm sau).
Chi tiết ở `docs/PLATFORM_REQUIREMENTS.md`.

# Luật bất biến
1. Track A (công cụ 3D BB, F1–F30 trong docs/FEATURES.md, docs/UI_SPEC.md): KHÔNG đổi hành vi, giao diện, thuật toán, định dạng file, hệ toạ độ, phím tắt.
2. Track B (nền tảng, nhập/xuất, admin, Models, Analytics, 2D, 3D SS): được xây theo docs/PLATFORM_REQUIREMENTS.md, chỉ làm đúng giai đoạn hiện tại.
3. Tái sử dụng code Track A, bọc bằng lớp adapter. Không viết lại nếu không bắt buộc.
4. CVAT chỉ để học bố cục và ý tưởng. Không dùng logo, tên, hình của CVAT. Chỉ chép code CVAT khi tôi duyệt, và phải giữ giấy phép MIT.
5. Thấy bug hoặc muốn cải tiến Track A: ghi vào `docs/NOTES.md`, không tự sửa.
6. Điều gì không chắc, hoặc không chuyển lên server y nguyên được: DỪNG và hỏi, đưa 2–3 phương án.
7. Không đoán. Mọi nhận định về code phải kèm `đường_dẫn:dòng`.
8. Không xoá dữ liệu gốc, không commit secret, không ghi mật khẩu/token/khoá vào docs hay log, không chạy lệnh phá huỷ (`down -v`, `rm -rf`, DROP).
9. Mọi thay đổi bảo mật (auth, Origin/CSRF, đường dẫn file, quyền) phải ghi lý do vào docs/NOTES.md và chờ tôi duyệt. Không được nới lỏng kiểm tra bảo mật để test chạy.

# Quy trình
- Trước khi làm: đọc `docs/PROGRESS.md`, `docs/FEATURES.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/REQUIREMENTS.md`, `docs/PLATFORM_REQUIREMENTS.md`.
- Docker deployment: tham khảo `docs/REQUIREMENTS.md` (resource limits, service, biến môi trường).
- Nêu kế hoạch ngắn, làm từng bước nhỏ, chạy test sau mỗi bước.
- Kết thúc: cập nhật `docs/PROGRESS.md` (đã làm, cách kiểm tra, còn tồn đọng). Không để PROGRESS.md dài lê thê: chuyển phần cũ sang `docs/PROGRESS_ARCHIVE.md`.

# Định nghĩa "xong"
Test baseline xanh, `docker compose up -d --build` chạy sạch, các dòng liên quan trong FEATURES.md đã được kiểm chứng.

# Skill và công cụ
- Trước mỗi việc, nạp skill phù hợp trong `.opencode/skills/`.
- Dùng Context7 để tra API thư viện đúng phiên bản trước khi viết code.
- Dùng Playwright để kiểm tra giao diện trên server local, với tài khoản và dữ liệu giả.
