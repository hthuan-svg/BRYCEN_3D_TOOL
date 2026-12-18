# API Endpoints Mapping

## F1 - Khởi server local & mở trình duyệt

| Method | Path | Input | Output | File:dòng |
|---|---|---|---|---|
| Startup | CLI | env vars: `BRYCEN_BPO3D_PORT` (default: 8770) | Console output: `BRYCEN BPO 3D - Review + Annotation - Update YYYYMMDD.HH · http://127.0.0.1:{port}` | app/server.py:1392-1423 |

> **Ghi chú**: F1 dùng chạy file .bat hoặc `python -m app.server`. Endpoint trả về URL loopback được in ra console, không phải hàm nào export từ server.py.

## F2 - Quét catalog scene

| Method | Path | Input | Output | File:dòng |
|---|---|---|---|---|
| GET | /api/catalog | query: `refresh` (0/1), optional settings | JSON array of scene summaries with: id, name, frame_order, tracks, warnings, date, task, since, metadata_root, raw_external, root, point_urls, point_formats | app/server.py:883-897 |

## F3 - Mở scene (Get Scene)

| Method | Path | Input | Output | File:dòng |
|---|---|---|---|---|
| GET | /api/scene | query: `id` (scene id), `refresh` (0/1) | Scene summary JSON with: id, name, frame_order, tracks, warnings, date, task, since, metadata_root, raw_external, root, point_urls, point_formats, frames metadata | app/server.py:898-917 |

## F4 - Xem frame (Get Frame)

| Method | Path | Input | Output | File:dòng |
|---|---|---|---|---|
| GET | /api/frame | query: `id` (scene id), `frame` (frame number) | Frame metadata JSON (excludes 'pcd', 'cameras'): frame, pcd_url, point_format, objects (array), errors | app/server.py:918-920 |

---

## Các endpoint phụ trợ khác (F2-F4 cần thiết)

| Method | Path | Input | Output | Ghi chú |
|---|---|---|---|---|
| GET | /api/sessions | - | Danh sách scene_id đã đăng ký | Cần thiết để lấy danh sách scenes khi không có scene nào được khởi tạo |
| GET | /api/ontology | - | Định nghĩa lớp annotation | Cần thiết để parse và hiển thị dữ liệu frame |
| GET | /api/preferences | - | Cài đặt người dùng | Cần thiết cho cấu hình giao diện |

## Assets (để truy xuất file PCD)

| Method | Path | Input | Output |
|---|---|---|---|
| GET | /asset/{file_id} | - | File nhị phân PCD hoặc kết quả annotation |
| GET | / | - | HTML giao diện gốc (index.html) |
| GET | /app.js, /editor.js, ... | - | File tĩnh JS |
| GET | /style.css | - | File tĩnh CSS |