# Khảo sát codebase (DISCOVERY)

## 1. Ngôn ngữ & framework
- Ngôn ngữ: Python 3.10.11 (xác minh: `app/server.py` docstring dòng 1 "Python 3.10+, standard library", `START_BRYCEN_BPO_3D.bat`).
- Framework web: `http.server.ThreadingHTTPServer` + `http.server.BaseHTTPRequestHandler` (app/server.py:1396-1397). Không dùng Flask/Django.
- Thư viện: chỉ standard library. Không có `requirements.txt` (khảo sát). Có runtime Python bundle Windows trong `runtime/`.

## 2. Điểm vào (entry point)
- `START_BRYCEN_BPO_3D.bat:1-15` → spawn `runtime\python.exe app\portable_start.py --hidden`.
- `app/portable_start.py` → khởi server.
- `app/server.py:1392` `main()`: port từ env, bind `127.0.0.1`, gọi `server.serve_forever()` (dòng 1413), mở trình duyệt nếu không có `--no-browser` (dòng 1412).

## 3. Biến môi trường
- `BRYCEN_BPO3D_PORT` (mặc định 8770) — app/server.py:1395
- `BRYCEN_BPO3D_HOME` (mặc định `<HERE>/workspace`) — app/server.py:51, `core/branding.py` env_value (dòng 16-21) hỗ trợ alias legacy.
- `BRYCEN_BPO3D_USER_ID` (mặc định 0) — app/server.py:57
- `BRYCEN_BPO3D_MANAGED_LIFETIME` ('1' bật) — app/server.py:59
- `BRYCEN_BPO3D_LAUNCH_ROOT` — START_BRYCEN_BPO_3D.bat
- `TEST_DATA` — dữ liệu test
- `APPDATA` (Windows) — `core/backup.py:311` (đường dẫn tuyệt đối Windows)

## 4. Cấu hình
- `settings.json`, `preferences.json`, `session.json`, `work_config` trong WORK.
- `core/work_config.py` — external work-day boundary.
- `core/branding.py` — canonical names + migration alias.

## 5. Sơ đồ module (mermaid)
```mermaid
flowchart TB
  BAT[START_BRYCEN_BPO_3D.bat] --> PS[app/portable_start.py]
  PS --> S[app/server.py main]
  S --> H[Handler do_GET/do_POST]
  S --> C[core/* logic]
  C --> IL[input_layout]
  C --> WI[work_info / work_info_admin / work_info_edit]
  C --> AL[activity_log, work_time_log, action_history]
  C --> AN[annotation_summary/tracks/geometry]
  S --> ST[static/* web assets]
  S --> W[WORK dir: JSON files]
  S --> B[backup.py APPDATA]
```

## 6. Loại ứng dụng
- Web app local (loopback-only), giao diện HTML/JS trong `static/`, API JSON. Người dùng mở trình duyệt tại `http://127.0.0.1:<port>`.

## 7. Lưu trữ
- WORK (mặc định `workspace/`): `settings.json`, `review_checked.json`, `ontology.json`, `session.json`, `preferences.json`, `qa_review.json`, `activity.log`, `work_time_state.json`, `work_time.txt`, `operator_accounts.json`, `edits/<hash>/source-write-state/*.json`, `tool_instance.json` (app/server.py:53-78).
- `core/backup.py` lưu state dưới `APPDATA` (đường dẫn Windows tuyệt đối, non-portable).
- `core/xml_snapshot.py` ghi XML bên cạnh lock file scene.
- Không có DB; JSON/JSONL/TSV/XML. File lock (`core/scene_lock.py`) và atomic write (`backup.atomic_json`).

## 8. Rào cản server
- Bind `127.0.0.1` (app/server.py:1397) — chỉ loopback, cần đổi host cho multi-user.
- CORS/Origin check loopback (app/server.py:937-939).
- `core/backup.py:311` dùng `APPDATA` (Windows) — không portable.
- `runtime/python.exe` bundle Windows — cần image Python chuẩn.
- `webbrowser.open` (dòng 1412) — desktop only.
- `APP_LIFETIME` theo browser pages (app/server.py:1407-1411) — không phù hợp server đa người.
- Đường dẫn scene/source local từ user (upload/browse) — cần lưu server-side.
- `core/launcher_instance.py` reuse-one-server-per-workspace — single instance assumption.
- Không có auth/multi-user hiện tại (admin token scene-level).

## 9. HTTP endpoints (tóm tắt)
- GET: `/api/instance`, `/api/work-config`, `/api/annotation-locks`, `/api/operator-accounts`, `/api/operator-account`, `/api/annotation-summary`, `/api/work-info`, `/api/work-time`, `/api/review-errors`, `/api/qa/export`, `/api/qa/source`, `/api/qa/report`, `/api/review`, `/api/preferences`, `/api/session`, `/api/settings`, `/api/ontology`, `/api/annotation*`, `/api/status`, `/api/catalog`, `/api/scenes`, `/api/scene`, `/api/frame`, `/api/warning-index`, `/asset/*`, static.
- POST: `/api/work-info/admin-login`, `/api/work-info/admin/table`, `/api/work-info/admin`, `/api/operator-account`, `/api/review-errors`, `/api/ontology`, `/api/annotation`, `/api/annotation/batch`, `/api/annotation/track-attributes`, `/api/annotation/align-center`, `/api/annotation-rotation-lock`, `/api/annotation-keys`, `/api/track`, `/api/annotation/bulk-delete`, `/api/track/rename`, `/api/export`, `/api/qa/import`, `/api/review/tag-percent`, `/api/review`, `/api/preferences`, `/api/session`, `/api/settings`, `/api/download`, `/api/import`, `/api/browse`, `/api/pause|resume|stop`, `/api/app-lifetime`, `/api/scene-lock`.
- Body limits: 128MB qa, 20MB review-errors/annotation batch, 2MB khác (app/server.py:941-945).

## 10. Câu hỏi mở cho người dùng
1. Số lượng người dùng đồng thời dự kiến? (để sizing DB/worker)
2. Cấu hình máy chủ (CPU/RAM/disk, OS)?
3. Có GPU không? (LiDAR/3D rendering phía client hay server?)
4. LAN nội bộ hay Internet công khai? (ảnh hưởng TLS/reverse proxy/auth)
5. Khối lượng dữ liệu scene/PCD dự kiến (GB)?
6. Cần giữ dữ liệu local cũ (migration) không?
7. Quyền admin: một admin toàn hệ thống hay per-scene như hiện tại?
