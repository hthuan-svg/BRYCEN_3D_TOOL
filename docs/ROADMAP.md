# Lộ trình triển khai

Cập nhật: 2026-12-18.

## Trạng thái hiện tại

- Giai đoạn nền tảng hiện tại: **G0 — xử lý bảo mật và chuẩn bị tài liệu**.
- Đã hoàn thành G0.2 dọn thông tin nhạy cảm, G0.3/S3 kiểm tra JWT secret production và bỏ log URL database, G0.4/S6 thu hẹp API công khai, G0.5/S1 bảo vệ `/api/browse`; chi tiết ở `docs/PROGRESS.md`.
- Các thay đổi bảo mật tiếp theo phải được người dùng duyệt trước khi sửa mã; lý do phải ghi trong `docs/NOTES.md` (`AGENTS.md:17,20`; `docs/ARCHITECTURE.md:417`).
- Phạm vi bất biến Track A: không đổi hành vi, giao diện, thuật toán, định dạng dữ liệu, hệ tọa độ hoặc phím tắt (`AGENTS.md:12-14`).

## Đã hoàn thành

### G0.3/S3 — JWT secret production và log database

- `APP_ENV=production` từ chối thiếu, rỗng hoặc giá trị mặc định `JWT_SECRET` cho cả `app/` và `server/`.
- Startup FastAPI không in `DATABASE_URL`; `docker-compose.yml` truyền `APP_ENV` và `.env.example` đánh dấu cấu hình production rõ ràng.
- Kiểm chứng: `python -m pytest tests/ -q` — 88 passed.
- UI gate `python test_ui_gate.py` chưa qua bước đăng nhập (HTTP 401); cần biến môi trường xác thực hợp lệ để chạy lại. Chi tiết: `docs/PROGRESS.md` và `docs/NOTES.md`.

## Đã hoàn thành

### Bước 0.5 — G0/S1: Bảo vệ `/api/browse`

**Trạng thái:** Hoàn thành; chi tiết và kiểm chứng ở `docs/PROGRESS.md` và `docs/NOTES.md`.

**Phạm vi:**

- Chỉ admin đã xác thực được dùng `/api/browse`.
- Chỉ duyệt thư mục nằm trong danh sách root được cấu hình bằng biến môi trường.
- Chuẩn hóa và resolve đường dẫn thật trước khi truy cập; từ chối traversal (`..`), symlink thoát khỏi root, đường dẫn tuyệt đối ngoài root và ký tự/định dạng không hợp lệ.
- Không mở hộp thoại GUI; endpoint hoạt động trong môi trường server/Docker headless.
- Không thay đổi các tính năng khác hoặc hành vi Track A ngoài yêu cầu bảo mật này.

**Kiểm thử bắt buộc:** traversal `../`, symlink thoát root, đường dẫn ngoài root, Windows path khi chạy trên Linux, và tên đường dẫn rất dài.

**Kiểm chứng:** `pytest tests/ -q` — 106 passed, 3 skipped (symlink creation unavailable on Windows). UI gate chưa qua login HTTP 401 do thiếu thông tin xác thực kiểm thử.

**Cấu hình:** `BRYCEN_BPO3D_BROWSE_ROOTS` là danh sách root phân cách bằng `os.pathsep`; nếu bỏ trống hoặc không có root hợp lệ thì endpoint từ chối yêu cầu duyệt.

Nguồn yêu cầu: `docs/PLATFORM_REQUIREMENTS.md:45-47`; bằng chứng hiện trạng và hướng đề xuất: `docs/ARCHITECTURE.md:417-429,457-467`; ghi chú GUI headless và lựa chọn nhập đường dẫn: `docs/NOTES.md:365-385`.

## Bước tiếp theo

Tiếp tục các mục G0 bên dưới sau khi được người dùng duyệt; không tự gộp vào Bước 0.5.

## Các bước G0 kế tiếp

Thứ tự dưới đây theo danh sách G0 trong `docs/ARCHITECTURE.md:457-467`; các mục chưa triển khai vẫn cần được duyệt theo quy định.

1. **S2/S6/S9:** Origin/CSRF và CORS allowlist; thu public routes legacy về tối thiểu; chuyển `/api/auth/*` sang FastAPI; xác minh UI gate.
2. **S5:** ngăn phục vụ trực tiếp `/uploads/`; chỉ truy cập qua cơ chế có kiểm tra quyền.
3. **S4:** xử lý thông tin mật khẩu đã từng xuất hiện trong tài liệu/lịch sử theo quy trình an toàn; không chép lại secret.
4. **S8:** chỉ ghi nhận kết quả rà soát `innerHTML` trong NOTES; không tự sửa mã Track A.
5. Cập nhật `docs/FEATURES.md` thêm cột Track A/B và rà soát tham chiếu `file:dòng`.
6. Ghi các quyết định kiến trúc/cơ sở dữ liệu đã được duyệt vào tài liệu.
7. Chạy baseline test, UI gate và xác nhận không thay đổi Track A.

S7 (bảo vệ upload/import, SSRF, credential và model endpoint) được triển khai cùng phạm vi chức năng G1/G2 liên quan, không mở rộng vào Bước 0.5 (`docs/ARCHITECTURE.md:427`).

## Các giai đoạn sau G0

- **G1:** khung nền tảng, người dùng/phân quyền, Projects/Tasks/Jobs, mở công cụ 3D BB từ Job, nhập dữ liệu (a) và (b).
- **G2:** nhập qua LAN/Drive/Box (c), export, Models và Analytics.
- **G3:** 3D SS trong không gian 3D chung.
- **G4:** 2D.

Nguồn thứ tự giai đoạn: `docs/PLATFORM_REQUIREMENTS.md:53-58`.

## Quy tắc tiếp tục ở phiên sau

1. Đọc `AGENTS.md`, tài liệu yêu cầu/kiến trúc/DB liên quan, `docs/ROADMAP.md`, `docs/PROGRESS.md` và `docs/NOTES.md`.
2. Chỉ làm bước kế tiếp có trạng thái phù hợp; không tự chuyển sang bước khác.
3. Với Bước 0.5, trước hết trình kế hoạch ngắn gồm file sửa, test, rủi ro và dừng chờ người dùng nói **“đồng ý”**.
4. Nếu yêu cầu hoặc triển khai có điểm chưa rõ, dừng và hỏi; mọi nhận định về mã nguồn phải có `đường_dẫn:dòng`.
5. Không commit, không ghi secret vào file/log, không chạy lệnh phá huỷ.
