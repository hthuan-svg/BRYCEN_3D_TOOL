# Yêu cầu nền tảng v2 (đã chốt)

## 0. Quyết định đã chốt
- **Hệ thống riêng, không fork CVAT.** Mở rộng `server/` (FastAPI) hiện có. CVAT chỉ để học bố cục và ý tưởng.
- Công cụ 3D hiện có được nhúng vào nền tảng; 2D học theo công cụ 2D của CVAT (làm sau).
- PLY, LAS, BINPIT: **bỏ qua**, chừa chỗ để thêm decoder sau. Hiện hỗ trợ PCD và BIN.
- Google Drive/Box: **admin cấu hình** kết nối.
- Models và Analytics: có chức năng thật; chưa có model nên chỉ làm phần đăng ký và thiết lập.

## 1. Track A và Track B
- **Track A (giữ nguyên):** công cụ 3D BB, F1–F30, UI_SPEC.md, định dạng nhãn, hệ toạ độ, phím tắt.
- **Track B (mới):** nền tảng quản lý. Thêm cột Track (A/B) vào docs/FEATURES.md.
- Giao diện nền tảng học theo bố cục CVAT, dùng màu, font, logo của dự án.

## 2. Yêu cầu chức năng
1. **Đăng nhập, người dùng, phân quyền:** vai trò (admin, quản lý project, annotator, reviewer, xem), cấp quyền vào từng trang và từng project. Admin tạo, sửa, khoá user, reset mật khẩu, xem audit log.
2. **Projects:** khi tạo chọn 2D hoặc 3D. Với 3D có loại chú thích **3D BB** (đang có) và **3D SS** (chừa chỗ). Có nhãn (labels) cho project. Huy hiệu 2D/3D ở mọi danh sách.
3. **Tasks và Jobs:** task thuộc project, job gán cho người làm, có trạng thái và giai đoạn (annotation, review, hoàn thành).
4. **Mở công cụ:** bấm vào Job mới mở màn hình công cụ 3D (không đổi chức năng). Nền tảng truyền job_id và token qua adapter; công cụ tải scene và lưu nhãn qua API của nền tảng. Một không gian 3D chung, chuyển chế độ BB/SS.
5. **Export:** theo loại project. 3D BB xuất đúng định dạng hiện có; 2D xuất theo các định dạng phổ biến (làm sau).
6. **Models (thật):** đăng ký model (tên, loại, phiên bản, framework, endpoint HTTP, nhãn hỗ trợ, tham số), sửa, xoá, bật/tắt, gắn vào project, kiểm tra kết nối. Chưa có model nào cài sẵn. Không cho tải code lên chạy trên server; model chạy ở dịch vụ riêng do admin vận hành, nền tảng chỉ gọi qua endpoint.
7. **Analytics (thật):** theo người dùng, project, task, khoảng ngày: số frame hoàn thành, số object, thời gian làm việc, tỉ lệ duyệt đạt, tiến độ. Lấy dữ liệu từ DB và activity log (F28), **chỉ đọc**, không sửa công cụ. Xuất CSV.
8. **Nhập dữ liệu:**
   - a) Từ máy người dùng: chọn file/thư mục ở trình duyệt, tải lên server.
   - b) Zip: tải lên theo từng phần (tiếp tục được khi đứt), giải nén nền, nhận diện cấu trúc, báo cáo lỗi từng file.
   - c) Đường dẫn LAN (thư mục admin cho phép, mount chỉ đọc) hoặc kết nối Drive/Box do admin cấu hình: quét thư mục mẹ, tự nhận các thư mục con theo định dạng, tạo task.
   - Chỉ nhận PCD, BIN và ảnh 2D đi kèm. Chừa interface decoder để thêm PLY, LAS, BINPIT sau.

## 3. Mô hình dữ liệu (nháp)
users, roles/permissions, memberships, projects(dimension, annotation_type, labels), tasks, jobs(assignee, stage, state), files(sha256, storage_key), annotations(job_id, version, JSON giữ nguyên schema Track A), models, project_models, import_jobs, export_jobs, storage_connections(admin, mã hoá), activity_events, audit_logs.
Khoá job khi đang sửa (scene-lock của Track A giữ lại). Lưu nhãn có số phiên bản để tránh ghi đè.

## 4. Cấu trúc thư mục
    platform/        giao diện nền tảng (đăng nhập, projects, tasks, models, analytics, admin)
    services/api/    API, auth, phân quyền, models, analytics
    services/worker/ giải nén, quét thư mục, xuất file
    annotation/
      3d/common/     viewer, loader PCD/BIN, camera, ghép ảnh 2D (+ nơi gắn decoder mới)
      3d/bb/         công cụ hiện có
      3d/ss/         chừa chỗ
      2d/            chừa chỗ
    importers/ exporters/ shared/ deploy/ tests/ docs/
Chuyển từng module, chạy test baseline sau mỗi lần, mỗi commit nhỏ.

## 5. Bảo mật: sửa trước khi làm tiếp
1. `/api/browse`: bắt buộc đăng nhập, chỉ trong thư mục gốc cho phép, chặn `..` và symlink.
2. Khôi phục kiểm tra Origin hoặc CSRF token (đã bị xoá ở server.py:946-948).
3. `JWT_SECRET` không có giá trị mặc định ở production; thiếu thì từ chối khởi động.
4. Đổi mật khẩu admin; xoá mật khẩu khỏi docs/PROGRESS.md và lịch sử git nếu đã commit.
5. Nhập dữ liệu: chống zip-slip, zip bomb (giới hạn dung lượng giải nén, số file, độ sâu), chỉ nhận đuôi file cho phép, chặn SSRF, thông tin Drive/Box mã hoá và không ghi log.
6. Gọi endpoint model: chỉ tới địa chỉ admin đã đăng ký, có timeout và giới hạn kích thước.

## 6. Giai đoạn
- G0: sửa mục 5, cập nhật FEATURES.md, ghi quyết định (đã chốt mục 0) vào ARCHITECTURE.md.
- G1: khung nền tảng, người dùng/quyền, Projects/Tasks/Jobs, mở công cụ 3D BB từ Job, nhập (a) và (b).
- G2: nhập (c), export, Models, Analytics.
- G3: 3D SS vào không gian 3D chung.
- G4: 2D.

## 7. Việc /02-design phải làm
- Chọn framework giao diện nền tảng (đề xuất React + TypeScript), giải thích cách nhúng công cụ 3D hiện có mà không đổi hành vi.
- Vẽ sơ đồ kiến trúc, DATABASE.md, danh sách endpoint, sơ đồ đăng nhập và token cho công cụ.
- Đánh giá tải: ghi nhãn mỗi lần lưu, tải frame 6–15 MB, nhiều người cùng làm.
- Dừng chờ tôi duyệt trước khi viết code.
