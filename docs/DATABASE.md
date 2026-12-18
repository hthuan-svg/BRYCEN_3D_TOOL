# Cơ sở dữ liệu (thiết kế §7)

Cập nhật: 2026-12-18. Trạng thái: **bản thiết kế chờ duyệt**, chưa tạo migration mới và chưa sửa mã nguồn.

Quy ước:
- **[xác minh]**: đọc trực tiếp từ mã nguồn/migration hiện có, kèm `đường_dẫn:dòng`.
- **[đề xuất]**: thiết kế mới, chưa có trong mã nguồn, cần người duyệt quyết định.
- Không có mã, logo hay tên CVAT trong thiết kế này.

---

## 1. Schema hiện có (đã áp dụng) [xác minh]

Nguồn: `migrations/001_initial_schema.sql` (đã áp dụng; migration đã áp dụng không được sửa, chỉ tạo migration mới — `.opencode/skills/db-design/SKILL.md`).

### 1.1 Sơ đồ quan hệ

```mermaid
erDiagram
  roles ||--o{ users : "role_id (SET NULL)"
  users ||--o{ user_sessions : "user_id (CASCADE)"
  users ||--o{ audit_logs : "user_id (SET NULL)"

  roles {
    uuid id PK
    varchar name UK
    text description
    jsonb permissions
    timestamptz created_at
    timestamptz updated_at
  }
  users {
    uuid id PK
    varchar username UK
    varchar email UK
    varchar password_hash
    varchar full_name
    uuid role_id FK
    boolean is_active
    boolean is_superuser
    timestamptz last_login
    integer failed_login_attempts
    timestamptz locked_until
    timestamptz created_at
    timestamptz updated_at
  }
  user_sessions {
    uuid id PK
    uuid user_id FK
    varchar refresh_token_hash
    varchar access_token_hash
    text user_agent
    inet ip_address
    timestamptz expires_at
    timestamptz created_at
    timestamptz revoked_at
  }
  audit_logs {
    uuid id PK
    uuid user_id FK
    varchar action
    varchar resource_type
    uuid resource_id
    jsonb details
    inet ip_address
    text user_agent
    timestamptz created_at
  }
```

### 1.2 Bảng và ràng buộc

| Bảng | Cột chính | Ràng buộc / chỉ mục | Bằng chứng |
|---|---|---|---|
| `roles` | `id UUID PK DEFAULT uuid_generate_v4()`, `name VARCHAR(50) UNIQUE NOT NULL`, `description`, `permissions JSONB NOT NULL DEFAULT '{}'`, timestamps | Unique `name`; trigger `updated_at` | `migrations/001_initial_schema.sql:9-16,98-99` |
| `users` | `id UUID PK`, `username VARCHAR(100) UNIQUE NOT NULL`, `email VARCHAR(255) UNIQUE NOT NULL`, `password_hash`, `full_name`, `role_id`, `is_active`, `is_superuser`, `last_login`, `failed_login_attempts`, `locked_until`, timestamps | `role_id` FK → `roles(id)` `ON DELETE SET NULL`; indexes `username`, `email`, `role_id`, `is_active`; trigger `updated_at` | `migrations/001_initial_schema.sql:19-33,62-65,101-102` |
| `user_sessions` | `id UUID PK`, `user_id`, `refresh_token_hash`, `access_token_hash`, `user_agent`, `ip_address INET`, `expires_at`, `created_at`, `revoked_at` | `user_id` FK → `users(id)` `ON DELETE CASCADE`; indexes `user_id`, `refresh_token_hash`, `expires_at` | `migrations/001_initial_schema.sql:36-46,66-68` |
| `audit_logs` | `id UUID PK`, `user_id`, `action VARCHAR(100) NOT NULL`, `resource_type VARCHAR(50)`, `resource_id UUID`, `details JSONB`, `ip_address`, `user_agent`, `created_at` | `user_id` FK → `users(id)` `ON DELETE SET NULL`; indexes `user_id`, `created_at`, `action` | `migrations/001_initial_schema.sql:49-59,69-71` |

- Extension: `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"` (`migrations/001_initial_schema.sql:6`).
- Vai trò mặc định được seed: `admin` (`{"all": true}`), `manager`, `annotator`, `reviewer`, `viewer` (`migrations/001_initial_schema.sql:73-80`).
- Không seed sẵn tài khoản admin trong migration; phần tạo admin bị comment (`migrations/001_initial_schema.sql:82-86`), hiện do `init_default_admin` trong `app/auth.py` đảm nhiệm (import tại `app/server.py:51-55`).
- Hàm `update_updated_at_column()` cập nhật `NEW.updated_at = CURRENT_TIMESTAMP` và gắn trigger cho `roles`, `users` (`migrations/001_initial_schema.sql:88-102`).
- Truy cập DB hiện tại dùng `psycopg2` đồng bộ với `RealDictCursor` (`app/auth.py:70-72`); chưa có ORM/pool (xem quyết định D6 ở `docs/ARCHITECTURE.md`).

### 1.3 Lưu ý về tài liệu cũ

`docs/REQUIREMENTS.md:180-230` mô tả schema mẫu với `SERIAL`, `user_roles`, `sessions`, `files` kiểu cũ. Schema **thực tế đã áp dụng** là `migrations/001_initial_schema.sql` (UUID, `role_id` trên `users`, `user_sessions`, `audit_logs`). Khi làm G0/G1 cần cập nhật `docs/REQUIREMENTS.md` hoặc ghi rõ phần đó chỉ là tham khảo để tránh viết migration trùng/lệch.

---

## 2. Nguyên tắc thiết kế Track B [đề xuất]

1. **Định danh & kiểu dữ liệu:** UUID (`uuid_generate_v4()`) cho khóa chính; `TIMESTAMPTZ` (UTC); `JSONB` chỉ cho dữ liệu có cấu trúc thay đổi (labels, params, payload, document annotation); `CHECK` và `UNIQUE` đặt ở DB.
2. **Khóa ngoại & xóa:** mặc định `ON DELETE RESTRICT` cho dữ liệu nghiệp vụ (project/task/job), `ON DELETE CASCADE` chỉ cho bảng liên kết phụ thuộc chặt (members, project_models, tool_sessions) hoặc `SET NULL` cho tham chiếu lịch sử (assignee, audit user). **Không hard-delete user:** khoá/mở khoá qua `users.is_active`/`locked_until`; khoá, đổi mật khẩu hoặc đổi vai trò phải thu hồi **toàn bộ** `user_sessions` và `tool_sessions` của user, kể cả tab tool đang mở [đề xuất]. **Không xoá nhãn đang được sử dụng** trong `projects.labels` [đề xuất].
3. **Index theo truy vấn thật:** mọi bảng danh sách có cột lọc/phân trang (`project_id`, `task_id`, `job_id`, `assignee_id`, `status`, `created_at`); index `user_id`/`owner_id` cho dữ liệu phân quyền; index thời gian cho analytics.
4. **Không ghi đè annotation:** `annotations` có `version`; mỗi lần lưu tạo phiên bản mới sau khi giữ advisory lock theo `(job, scene, frame)`, đối chiếu phiên bản server đã phát cho `tool_session` và xác thực scene-lock; giữ **20 phiên bản gần nhất mỗi frame + phiên bản ghim khi chuyển stage + phiên bản `completed`**. Giữ scene-lock Track A (`core/scene_lock.py:13-20`) làm lớp khóa làm việc [đề xuất].
5. **Không lưu bí mật dạng plaintext:** token/mật khẩu/khóa Drive/Box/model không lưu thẳng vào DB hoặc trả qua API; trường bí mật của `storage_connections` mã hóa ở lớp ứng dụng theo `key_version`, khóa quản lý ngoài DB.
6. **Tái sử dụng Track A:** schema annotation trong DB giữ nguyên document Track A (`app/annotation_store.py:3-8,27-42`); engine Track A vẫn đọc/ghi file workspace để không đổi hành vi (luật bất biến #1, #3).
7. **Migration:** `001` là bất biến; Track B dùng `002_...sql` trở đi. Vì `./migrations` chỉ mount vào `/docker-entrypoint-initdb.d:ro` và chỉ chạy trên volume mới (`docker-compose.yml:74-76`), cần migration runner (quyết định M1/M2 ở mục 6).
8. **Audit append-only:** `audit_logs` chỉ được `INSERT`; role DB của ứng dụng (`app`) không có quyền `UPDATE`/`DELETE`/`TRUNCATE` trên bảng này; mọi thao tác can thiệp/đổi quyền/khoá user ghi audit [đề xuất].
9. **Sự kiện hoạt động:** `activity_events` chia partition theo tháng; bảng tổng hợp ngày `activity_daily_summary`; adapter ghi sự kiện trực tiếp khi request thành công (không chờ đọc file log) [đề xuất].
10. **Vai trò:** vai trò toàn cục chỉ gồm `admin`/`user`; vai trò công việc thật (`project_manager`, `annotator`, `reviewer`, `viewer`) nằm ở `project_members.project_role`; ma trận quyền là hằng số trong code, có test endpoint × vai trò [đề xuất].

---

## 3. Schema đề xuất Track B [đề xuất — chưa tạo migration]

> Toàn bộ mục này là **đề xuất**, cần duyệt trước khi viết `migrations/002...`. Không có bảng nào dưới đây tồn tại trong DB hiện tại.

### 3.1 Sơ đồ quan hệ

```mermaid
erDiagram
  users ||--o{ projects : "created_by"
  projects ||--o{ project_members : "project_id"
  users ||--o{ project_members : "user_id"
  projects ||--o{ tasks : "project_id"
  tasks ||--o{ jobs : "task_id"
  users ||--o{ jobs : "assignee_id"
  projects ||--o{ job_files : "project_id"
  jobs ||--o{ job_files : "job_id"
  files ||--o{ job_files : "file_id"
  jobs ||--o{ annotations : "job_id"
  projects ||--o{ models : "project_models"
  projects ||--o{ project_models : "project_id"
  models ||--o{ project_models : "model_id"
  projects ||--o{ import_jobs : "project_id"
  projects ||--o{ export_jobs : "project_id"
  jobs ||--o{ export_jobs : "job_id"
  users ||--o{ storage_connections : "created_by"
  users ||--o{ activity_events : "user_id"
  projects ||--o{ activity_events : "project_id"
  jobs ||--o{ activity_events : "job_id"
  users ||--o{ activity_daily_summary : "user_id"
  projects ||--o{ activity_daily_summary : "project_id"
  jobs ||--o{ activity_daily_summary : "job_id"
  user_sessions ||--o| tool_sessions : "session_id"
  jobs ||--o{ tool_sessions : "job_id"
  users ||--o| user_preferences : "user_id"
  tool_sessions {
    uuid session_id PK
    uuid job_id FK
    varchar scope
    varchar access_mode
    jsonb read_versions
    timestamptz expires_at
    timestamptz last_seen_at
    timestamptz revoked_at
  }
  activity_daily_summary {
    bigint id PK
    date day
    uuid project_id FK
    uuid user_id FK
    uuid job_id FK
    varchar event_type
    bigint event_count
    bigint duration_seconds
  }
```

### 3.2 Định nghĩa bảng

#### `projects`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK, default `uuid_generate_v4()` |
| `name` | VARCHAR(255) | NOT NULL |
| `description` | TEXT | |
| `dimension` | VARCHAR(16) | NOT NULL, CHECK `IN ('2d','3d')` |
| `annotation_type` | VARCHAR(16) | CHECK `IN ('bb','ss')`; dự kiến bắt buộc khi `dimension='3d'` (ràng buộc chi tiết chờ duyệt) |
| `labels` | JSONB | NOT NULL DEFAULT `'[]'`; giữ cấu trúc ontology/class của Track A để adapter trả `/api/ontology` |
| `created_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `created_at` / `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |

Index đề xuất: `(created_by)`, `(dimension, annotation_type)`; GIN trên `labels` nếu cần tìm theo nhãn (chưa bắt buộc ở G1).

**Quy tắc nhãn đang dùng [đề xuất]:** API không cho xoá/bớt (hoặc đổi tên làm mất) nhãn trong `projects.labels` nếu nhãn còn xuất hiện trong annotation hiện hành (`annotations.document` với `is_current=true`) hoặc track/scene của bất kỳ job thuộc project; khi đó trả `409` kèm `error` tiếng Việt, không thay đổi dữ liệu và ghi `audit_logs` (`action='project.label.delete_blocked'`). Xoá cưỡng bức (nếu cần) phải qua migration/quy trình admin được duyệt riêng.

#### `project_members`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `project_id` | UUID | FK → `projects(id)` ON DELETE CASCADE |
| `user_id` | UUID | FK → `users(id)` ON DELETE CASCADE |
| `project_role` | VARCHAR(32) | NOT NULL, CHECK `IN ('project_manager','annotator','reviewer','viewer')` — vai trò project thật (mục 3.4); `manager` chỉ là alias lịch sử trong `roles`, không dùng ở đây |
| `permissions` | JSONB | NULL; ghi đè quyền theo project nếu cần |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` |

PK `(project_id, user_id)`; index `(user_id)` để lọc project theo user. Đây là nơi gắn quyền theo từng project (thay cho `user_roles` kiểu cũ trong `docs/REQUIREMENTS.md`). Quyền toàn cục chỉ lấy từ `users.role_id` với hai giá trị chuẩn `admin`/`user` (mục 3.4).

#### `tasks`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `project_id` | UUID | FK → `projects(id)` ON DELETE RESTRICT, NOT NULL |
| `name` | VARCHAR(255) | NOT NULL |
| `description` | TEXT | |
| `created_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `created_at` / `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |

Index: `(project_id, created_at)`.

#### `jobs`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `task_id` | UUID | FK → `tasks(id)` ON DELETE RESTRICT, NOT NULL |
| `name` | VARCHAR(255) | NOT NULL |
| `scene_key` | VARCHAR(255) | NOT NULL; G1: **1 job = 1 scene**, khớp `annotations.scene_key`, `job_files.scene_key` và `review_key`/scene id qua adapter [đề xuất] |
| `assignee_id` | UUID | FK → `users(id)` ON DELETE SET NULL, NULL; G1 là người duy nhất được ghi annotation khi stage=`annotation` (mục 3.4) |
| `stage` | VARCHAR(32) | NOT NULL DEFAULT `'annotation'`, CHECK `IN ('annotation','review','completed')` |
| `state` | VARCHAR(32) | NOT NULL DEFAULT `'new'`, CHECK `IN ('new','in_progress','blocked','completed')` |
| `created_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `created_at` / `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |

Index: `(task_id)`, `(task_id, scene_key)`, `(assignee_id, state)`, `(stage, state)`, `(created_at)`. Một job là đơn vị mở công cụ 3D và giữ workspace riêng (đề xuất `/app/workspace/jobs/<job_id>/`). G1 chỉ cho một scene/job; nếu sau này cần nhiều scene thì đổi khóa/unique bằng migration mới (không sửa migration đã áp dụng).

#### `files`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `project_id` | UUID | FK → `projects(id)` ON DELETE SET NULL, NULL |
| `uploaded_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `original_name` | VARCHAR(512) | NOT NULL |
| `storage_key` | VARCHAR(512) | NOT NULL UNIQUE |
| `size` | BIGINT | NOT NULL, CHECK `size >= 0` |
| `mime` | VARCHAR(128) | |
| `sha256` | CHAR(64) | CHECK `sha256 ~ '^[0-9a-f]{64}$'` (định dạng hex) |
| `kind` | VARCHAR(32) | CHECK `IN ('pcd','bin','image','annotation','zip','other')` |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` |

Index: `(project_id)`, `(uploaded_by)`, `(sha256)`, `(kind)`. `storage_key` là đường dẫn tương đối trong volume được kiểm soát (không lưu token, không cho path traversal).

#### `job_files` (bảng liên kết đề xuất thêm)

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `job_id` | UUID | FK → `jobs(id)` ON DELETE CASCADE |
| `file_id` | UUID | FK → `files(id)` ON DELETE CASCADE |
| `role` | VARCHAR(32) | NOT NULL, CHECK `IN ('point_cloud','image','annotation','review','other')` |
| `scene_key` | VARCHAR(255) | NOT NULL; G1 phải trùng `jobs.scene_key` [đề xuất] |
| `frame_no` | INTEGER | NULL, CHECK `frame_no IS NULL OR frame_no >= 0`; số frame (0-based/1-based theo dữ liệu nguồn Track A, khớp key `result/<frame>.json`) [đề xuất] |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` |

PK `(job_id, file_id, role)`; index `(file_id)`, `(job_id, scene_key, frame_no, role)`. Cần bảng này để một job có nhiều frame PCD/BIN/ảnh và để adapter kiểm tra asset thuộc đúng job.

**Ghép ảnh 2D với frame 3D [xác minh nguồn + đề xuất đích]:** Track A gom asset theo số frame trích từ tên file: `FRAME = re.compile(r'^(\d+)(?:_rgb)?$', re.I)` (`app/scene.py:14`); mỗi nhóm scene đọc các sensor `result`, `lidar_point_cloud_0`, `camera_image_0`, `camera_image_1`, lấy `number = int(match[1])` rồi gom vào `group['assets'][number][sensor]` (`app/scene.py:247-261`); khi dựng frame, nó kiểm tra đủ 4 category và gán `pcd` + `cameras['0'|'1']` theo cùng số frame (`app/scene.py:270-286`). Với layout tùy chỉnh, `brycen-input.json` ánh xạ `camera_0`/`camera_1`/`lidar`/`result` qua template `{frame}` (`core/input_layout.py:9-17,169-217`). Vì vậy đề xuất dùng chung khóa `(job_id, scene_key, frame_no)` để ghép: dòng `job_files` của ảnh (`role='image'`) và point cloud (`role='point_cloud'`) cùng `frame_no` thuộc cùng một frame; job/project 2D dùng ảnh của frame đó, job 3D dùng point cloud + ảnh tham chiếu cùng frame. Không cần bảng pair riêng ở G1; nhiều ảnh cùng frame là các dòng `file_id` khác nhau (phân biệt camera bằng `files.original_name`/thứ tự, nếu cần cột `sensor_slot` thì thêm bằng migration mới sau khi duyệt).

#### `annotations`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `job_id` | UUID | FK → `jobs(id)` ON DELETE CASCADE, NOT NULL |
| `scene_key` | VARCHAR(255) | NOT NULL (định danh scene trong job, khớp `review_key`/scene id qua adapter) |
| `frame_no` | INTEGER | NOT NULL, CHECK `frame_no >= 0` |
| `version` | INTEGER | NOT NULL, CHECK `version >= 1` |
| `document` | JSONB | NOT NULL; giữ **nguyên schema Track A**: `{version,dataId,sourceId,sourceType,sourceName,validity,classifications,instances,segments,entities,relations}` (`app/annotation_store.py:3-8,27-42`) |
| `is_current` | BOOLEAN | NOT NULL DEFAULT TRUE |
| `pinned_reason` | VARCHAR(32) | NULL, CHECK `pinned_reason IS NULL OR pinned_reason IN ('stage_transition','completed')`; phiên bản được ghim retention [đề xuất] |
| `created_by` | UUID | FK → `users(id)` ON DELETE SET NULL; dùng thay cho `BRYCEN_BPO3D_USER_ID` cố định (`app/server.py:65`, `app/annotation_store.py:623`) ở lớp adapter [đề xuất] |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` |

Ràng buộc/index:
- UNIQUE `(job_id, scene_key, frame_no, version)`.
- UNIQUE một phần `ON annotations (job_id, scene_key, frame_no) WHERE is_current` để đảm bảo chỉ một phiên bản hiện hành.
- Index `(job_id, scene_key, frame_no, version DESC)`, `(job_id, created_by)` (kiểm tra reviewer đã làm việc trên job chưa), `(pinned_reason)` một phần `WHERE pinned_reason IS NOT NULL` nếu cần.
- Khi lưu: theo luồng mục 5.1 — advisory lock `(job, scene, frame)`, đối chiếu phiên bản server đã ghi nhớ cho `tool_session` + scene-lock, ghi file tạm + rename, đặt `is_current=false` cho bản cũ, chèn bản mới `is_current=true`, commit; lệch phiên bản trả `409` kèm `error` tiếng Việt.
- **Retention đề xuất:** giữ 20 phiên bản gần nhất theo `version` cho mỗi `(job_id, scene_key, frame_no)`; **không bao giờ xoá** phiên bản `is_current` hoặc có `pinned_reason IS NOT NULL`. Khi job chuyển stage (ví dụ `annotation` → `review`), adapter ghim phiên bản hiện hành mỗi frame với `pinned_reason='stage_transition'` nếu chưa ghim; khi job `completed`, ghim với `pinned_reason='completed'`. Việc prune chạy sau mỗi lần lưu thành công (trong cùng transaction hoặc maintenance job ngay sau commit): xoá các bản `is_current=false AND pinned_reason IS NULL` không nằm trong top 20 `version` mới nhất của frame đó. Bản ghim được giữ vô thời hạn cho tới khi có chính sách retention khác được duyệt (DB11).
- `document` không đổi cấu trúc của Track A; lớp adapter/engine vẫn materialize file JSON trong workspace job để `AnnotationStore` đọc/ghi như cũ.

#### `models`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `name` | VARCHAR(255) | NOT NULL |
| `model_type` | VARCHAR(64) | NOT NULL (ví dụ 3D detection; giá trị tự do hoặc CHECK chờ duyệt) |
| `version` | VARCHAR(64) | NOT NULL |
| `framework` | VARCHAR(64) | |
| `endpoint_url` | VARCHAR(1024) | NOT NULL; chỉ URL do admin đăng ký |
| `supported_labels` | JSONB | NOT NULL DEFAULT `'[]'` |
| `params` | JSONB | NOT NULL DEFAULT `'{}'`; không chứa bí mật plaintext |
| `is_enabled` | BOOLEAN | NOT NULL DEFAULT TRUE |
| `created_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `created_at` / `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |

UNIQUE `(name, version)`; index `(is_enabled)`. Không upload/chạy code model (theo `docs/PLATFORM_REQUIREMENTS.md:21`).

#### `project_models`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `project_id` | UUID | FK → `projects(id)` ON DELETE CASCADE |
| `model_id` | UUID | FK → `models(id)` ON DELETE CASCADE |
| `config` | JSONB | NOT NULL DEFAULT `'{}'` (tham số ghi đè theo project nếu có) |
| `is_enabled` | BOOLEAN | NOT NULL DEFAULT TRUE |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` |

PK `(project_id, model_id)`; index `(model_id)`.

#### `import_jobs`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `project_id` | UUID | FK → `projects(id)` ON DELETE RESTRICT, NOT NULL |
| `created_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `source_type` | VARCHAR(32) | NOT NULL, CHECK `IN ('upload','zip','lan','drive','box')` |
| `status` | VARCHAR(32) | NOT NULL DEFAULT `'pending'`, CHECK `IN ('pending','running','completed','failed','cancelled')` |
| `progress` | NUMERIC(5,2) | NOT NULL DEFAULT 0, CHECK `0 <= progress <= 100` |
| `params` | JSONB | NOT NULL DEFAULT `'{}'`; lưu đường dẫn/relative key, chunk state; **không** lưu secret plaintext |
| `error` | TEXT | |
| `created_at` / `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |
| `started_at` / `finished_at` | TIMESTAMPTZ | NULL |

Index: `(project_id, created_at)`, `(status)`, `(created_by)`. Dùng cho upload file/thư mục, upload ZIP theo chunk và quét LAN/Drive/Box (`docs/PLATFORM_REQUIREMENTS.md:24-26`).

#### `export_jobs`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `project_id` | UUID | FK → `projects(id)` ON DELETE RESTRICT, NOT NULL |
| `job_id` | UUID | FK → `jobs(id)` ON DELETE SET NULL, NULL |
| `requested_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `format` | VARCHAR(64) | NOT NULL |
| `status` | VARCHAR(32) | NOT NULL DEFAULT `'pending'`, CHECK `IN ('pending','running','completed','failed','cancelled')` |
| `progress` | NUMERIC(5,2) | NOT NULL DEFAULT 0, CHECK `0 <= progress <= 100` |
| `params` | JSONB | NOT NULL DEFAULT `'{}'` |
| `result_file_id` | UUID | FK → `files(id)` ON DELETE SET NULL, NULL |
| `error` | TEXT | |
| `created_at` / `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |
| `finished_at` | TIMESTAMPTZ | NULL |

Index: `(project_id, created_at)`, `(job_id)`, `(status)`, `(requested_by)`.

#### `storage_connections`

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | PK |
| `name` | VARCHAR(255) | NOT NULL, UNIQUE |
| `provider` | VARCHAR(32) | NOT NULL, CHECK `IN ('lan','google_drive','box')` |
| `config` | JSONB | NOT NULL DEFAULT `'{}'`; đường dẫn gốc LAN/root id, không chứa bí mật |
| `secret_ciphertext` | BYTEA | NULL; credential/mật khẩu/token đã mã hóa ở ứng dụng |
| `key_version` | INTEGER | NOT NULL DEFAULT 1, CHECK `key_version >= 1`; phiên bản khóa dùng để mã hoá/giải mã `secret_ciphertext`, phục vụ xoay khóa [đề xuất] |
| `is_enabled` | BOOLEAN | NOT NULL DEFAULT TRUE |
| `created_by` | UUID | FK → `users(id)` ON DELETE SET NULL |
| `created_at` / `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |

Chỉ admin đọc/ghi; API không trả `secret_ciphertext`; không ghi log giá trị bí mật (`docs/PLATFORM_REQUIREMENTS.md:50`). Khi đọc, ứng dụng chọn khóa theo `key_version`; khi xoay khóa, giải mã bằng khóa cũ, mã hóa lại bằng khóa mới và tăng `key_version` trong cùng transaction (giữ bản cũ theo quy trình rollback). Khóa giải mã quản lý ngoài DB (env/secret mount/KMS — còn chờ chốt phương án quản lý khoá ở DB8).

#### `activity_events` (partition theo tháng) [đề xuất]

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | UUID | NOT NULL DEFAULT `uuid_generate_v4()` |
| `occurred_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` — khóa partition |
| `user_id` | UUID | FK → `users(id)` ON DELETE SET NULL, NULL |
| `project_id` | UUID | FK → `projects(id)` ON DELETE SET NULL, NULL |
| `task_id` | UUID | FK → `tasks(id)` ON DELETE SET NULL, NULL |
| `job_id` | UUID | FK → `jobs(id)` ON DELETE SET NULL, NULL |
| `event_type` | VARCHAR(64) | NOT NULL (ví dụ `annotation.saved`, `annotation.intervene.save`, `review.updated`, `work_time.session`, `work_time.tag_counts`, `download`, `qa.mark`) |
| `scene_key` | VARCHAR(255) | NULL |
| `frame_no` | INTEGER | NULL |
| `duration_seconds` | INTEGER | NULL, CHECK `duration_seconds IS NULL OR duration_seconds >= 0` |
| `payload` | JSONB | NOT NULL DEFAULT `'{}'`; giữ các trường chi tiết của log cũ + dấu can thiệp nếu có |
| `source` | VARCHAR(16) | NOT NULL DEFAULT `'tool'`, CHECK `IN ('tool','platform','worker')` |

Thiết kế partition:
- Bảng cha `activity_events ... PARTITION BY RANGE (occurred_at)`; PK `(id, occurred_at)` và mọi UNIQUE phải chứa `occurred_at` (quy tắc PostgreSQL cho bảng partition). Các partition con `activity_events_YYYY_MM` có `FOR VALUES FROM ('YYYY-MM-01') TO ('YYYY-MM+1-01')`.
- Migration runner/worker tạo trước 1–2 partition tháng kế tiếp; có `DEFAULT` partition để không mất sự kiện trễ, định kỳ tách/thay bằng partition tháng (chưa bật tự động xoá partition; retention partition chờ duyệt ở DB11).
- Index khai báo trên bảng cha (PostgreSQL tự tạo trên từng partition): `(occurred_at)`, `(user_id, occurred_at)`, `(project_id, occurred_at)`, `(job_id, occurred_at)`, `(event_type, occurred_at)`. FK tới `users/projects/tasks/jobs` giữ ở bảng cha (kiểm chứng hành vi trên PostgreSQL 15, `docker-compose.yml:68`).
- **Adapter ghi trực tiếp:** khi request nghiệp vụ thành công (lưu annotation, review/QA, work-time, tag counts, download…), adapter `INSERT` vào `activity_events` ngay (cùng transaction với thay đổi nghiệp vụ nếu API đó có DB transaction; tối thiểu best-effort có log lỗi không chứa bí mật) kèm upsert `activity_daily_summary`, thay vì chờ đọc/đồng bộ `activity.log`; file JSONL Track A vẫn được giữ như bản sao nếu F28 cần.

#### `activity_daily_summary` (tổng hợp ngày) [đề xuất]

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `id` | BIGSERIAL | PK (khóa kỹ thuật cho upsert; không dùng làm khóa nghiệp vụ) |
| `day` | DATE | NOT NULL (UTC, theo `occurred_at` đổi ngày UTC) |
| `project_id` | UUID | FK → `projects(id)` ON DELETE SET NULL, NULL |
| `user_id` | UUID | FK → `users(id)` ON DELETE SET NULL, NULL |
| `job_id` | UUID | FK → `jobs(id)` ON DELETE SET NULL, NULL |
| `event_type` | VARCHAR(64) | NOT NULL |
| `event_count` | BIGINT | NOT NULL DEFAULT 0, CHECK `event_count >= 0` |
| `duration_seconds` | BIGINT | NOT NULL DEFAULT 0, CHECK `duration_seconds >= 0` |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` |

Ràng buộc duy nhất [đề xuất — tránh cú pháp PostgreSQL 16]: ảnh DB là `postgres:15-alpine` (`docker-compose.yml:68`), **không có** `UNIQUE NULLS NOT DISTINCT` (thêm từ PostgreSQL 16). Vì vậy dùng unique index biểu thức với nil-UUID sentinel cho các cột nullable:

```sql
CREATE UNIQUE INDEX ux_activity_daily_summary_key ON activity_daily_summary (
  day, event_type,
  COALESCE(project_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(job_id, '00000000-0000-0000-0000-000000000000'::uuid)
);
```

Index `(project_id, day)`, `(user_id, day)`, `(job_id, day)`. Adapter upsert khớp đúng biểu thức index (`INSERT ... ON CONFLICT (day, event_type, COALESCE(project_id, ...), COALESCE(user_id, ...), COALESCE(job_id, ...)) DO UPDATE SET event_count = event_count + EXCLUDED.event_count, duration_seconds = duration_seconds + EXCLUDED.duration_seconds, updated_at = NOW()`) trong cùng transaction với `activity_events`; có thể tính lại từ partition khi cần đối soát. Analytics đọc bảng này cho biểu đồ/tổng hợp ngày và chỉ truy vấn partition `activity_events` khi cần chi tiết; annotator chỉ thấy metrics của chính mình (mục 3.4).

#### `user_preferences` (đề xuất thêm)

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `user_id` | UUID | PK, FK → `users(id)` ON DELETE CASCADE |
| `data` | JSONB | NOT NULL DEFAULT `'{}'`; chứa preference Track A và `operator_account` nếu duyệt |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; trigger `updated_at` |

Dùng để thay `preferences.json` toàn cục (`app/server.py:76,439-451`) bằng preference theo user; adapter `/api/preferences` đọc/ghi bảng này hoặc materialize file workspace nếu cần tương thích.

#### `tool_sessions` (đề xuất thêm cho luồng mở Job)

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `session_id` | UUID | PK, FK → `user_sessions(id)` ON DELETE CASCADE |
| `job_id` | UUID | FK → `jobs(id)` ON DELETE CASCADE, NOT NULL |
| `scope` | VARCHAR(32) | NOT NULL DEFAULT `'tool'` |
| `access_mode` | VARCHAR(16) | NOT NULL DEFAULT `'read_only'`, CHECK `IN ('read_only','annotate','review','intervene')`; mode server quyết định (mục 3.4) |
| `read_versions` | JSONB | NOT NULL DEFAULT `'{}'`; map `"<scene_key>:<frame_no>" -> version` server đã phát cho tool, dùng kiểm tra xung đột ở mục 5.1 mà **không cần sửa JS tool** [đề xuất] |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP` |
| `expires_at` | TIMESTAMPTZ | NOT NULL; không muộn hơn `user_sessions.expires_at` [đề xuất] |
| `last_seen_at` | TIMESTAMPTZ | NOT NULL DEFAULT `CURRENT_TIMESTAMP`; adapter cập nhật khi có request tool (giới hạn tần suất ghi) |
| `revoked_at` | TIMESTAMPTZ | NULL |

Index `(job_id)`, `(revoked_at)`, `(expires_at)`. Token tool vẫn có một dòng trong `user_sessions` để tương thích `require_auth` của legacy (`app/server.py:802-846`), kèm một dòng `tool_sessions` ràng buộc `job_id`; adapter kiểm tra scope/job/thời hạn/mode trước khi gọi engine. **Bắt buộc** route toàn bộ request tool-scope qua adapter hoặc cập nhật `require_auth` (thay đổi bảo mật phải duyệt). Khi đóng Job/đăng xuất/khoá user/đổi mật khẩu/đổi vai trò, revoke cả `user_sessions` và `tool_sessions` (mục “Quy tắc user/session” bên dưới). Dọn session hết hạn/đã thu hồi khi khởi động và định kỳ (mục 5.1).

#### `audit_logs` (append-only)

Giữ nguyên bảng hiện có (`migrations/001_initial_schema.sql:49-59`) cho sự kiện bảo mật/quản trị: đăng nhập, tạo/khoá/reset user, thay đổi quyền, tạo/sửa project/task/job, cấu hình storage/model, can thiệp ghi annotation, chặn xoá nhãn đang dùng. Ghi chú: `resource_id` hiện là `UUID`, phù hợp nếu mọi resource Track B dùng UUID; nếu cần log resource khác UUID thì mở rộng bằng migration mới (chưa đề xuất).

**Append-only [đề xuất]:** `audit_logs` chỉ được `INSERT` (và `SELECT` cho API admin); không sửa/xoá dòng cũ. Migration `002+` tạo/chỉnh role DB `app` (role runtime của ứng dụng, không phải owner schema/migration) theo nguyên tắc tối thiểu quyền:

```sql
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM app;
GRANT INSERT, SELECT ON audit_logs TO app;
```

Có thể thêm trigger `BEFORE UPDATE OR DELETE` raise exception làm lớp phòng thủ thứ hai; test bằng tài khoản `app` phải nhận lỗi permission denied khi `UPDATE`/`DELETE`. Ghi đính chính bằng dòng mới (liên kết qua `details`), không sửa dòng cũ. Lý do thay đổi bảo mật được ghi trong `docs/NOTES.md` và chờ duyệt.

#### Quy tắc xoá / vòng đời user & session [đề xuất]

- **Không hard-delete user:** không có `DELETE FROM users` trong ứng dụng; vô hiệu hoá bằng `is_active=false` (khoá) hoặc `locked_until`, giữ dòng để bảo toàn `audit_logs`, `annotations.created_by`, `activity_events`, lịch sử phân công. Hiện `app/auth.py` có `update_user` (`app/auth.py:294-309`), `change_password` (`app/auth.py:312-328`), `revoke_all_sessions` (`app/auth.py:381-391`), `cleanup_expired_sessions` (`app/auth.py:394-400`) và không có hàm xoá user cứng [xác minh].
- **Thu hồi toàn bộ session:** khi admin khoá user, user đổi mật khẩu hoặc admin reset mật khẩu, hoặc đổi vai trò (`users.role_id`) → trong cùng transaction gọi mở rộng `revoke_all_sessions(user_id)` cập nhật `user_sessions.revoked_at=NOW()` cho mọi session chưa thu hồi **và** `tool_sessions.revoked_at=NOW()` cho mọi tool session của user đó; ghi `audit_logs`. Hiện `revoke_all_sessions` chỉ cập nhật `user_sessions` (`app/auth.py:381-391`) nên phần `tool_sessions` là bổ sung của adapter/migration [xác minh + đề xuất]. Access token/tool token còn hiệu lực bị từ chối ở request kế tiếp (`require_auth` đã kiểm tra `revoked_at`, `app/server.py:818-832`) và tool giữ bản nháp theo `docs/ARCHITECTURE.md` mục 5.2.

### 3.4 Mô hình phân quyền & chế độ [đề xuất — đã chốt theo yêu cầu, chờ duyệt tổng thể, chưa tạo migration]

#### Hiện trạng cần đối chiếu [xác minh]

- Migration `001` seed `roles`: `admin` (`{"all": true}`), `manager`, `annotator`, `reviewer`, `viewer` (`migrations/001_initial_schema.sql:73-80`); `app/auth.py:460-478` lặp lại danh sách này khi khởi động (`ON CONFLICT DO NOTHING`).
- `users.role_id` chỉ một vai trò toàn cục (`migrations/001_initial_schema.sql:25`), thêm cờ `is_superuser` (`:27`). `app/auth.py:166-190` nạp `roles.permissions` vào user; `require_permission` (`app/server.py:849-876`) kiểm tra `is_superuser`, `permissions.all`, `permissions[resource]`, rồi `read/write/delete` dạng boolean. `app/auth.py:521-548` kiểm tra tương tự nhưng có nhánh list.
- **Lệch format**: seed `manager`/`annotator`/... dùng `{"read": ["projects", ...], "write": [...]}` (`migrations/001_initial_schema.sql:76-79`) trong khi `require_permission` tìm khoá theo tên resource và action (`app/server.py:865-876`); cần chuẩn hoá trước khi dùng cho phân quyền thật.
- `project_members.project_role` trước đây đề xuất `IN ('manager','annotator','reviewer','viewer')` (mục 3.2); theo thiết kế dưới đổi thành `project_manager`. Không sửa `roles`/migration `001`; nếu duyệt sẽ xử lý bằng migration `002+`.
- `app/auth.py:294-309` (`update_user`), `:312-328` (`change_password`), `:381-391` (`revoke_all_sessions`) và `:394-400` (`cleanup_expired_sessions`); `revoke_all_sessions` hiện chỉ cập nhật `user_sessions`, chưa có `tool_sessions`; không có hàm xoá user cứng [xác minh].

#### Vai trò toàn cục (bảng `roles` / `users.role_id`)

Chỉ còn **hai vai trò toàn cục chuẩn**:

| Vai trò | Phạm vi | Cấp qua | Mô tả quyền chính |
|---|---|---|---|
| `admin` | Toàn cục | `users.role_id` trỏ role `admin` (hoặc `is_superuser=true` để tương thích cũ) | Toàn quyền: user/role, khoá/reset mật khẩu, audit log, storage connections, models, mọi project/task/job; bỏ qua membership. Không cần dòng `project_members`. |
| `user` | Toàn cục | `users.role_id` trỏ role `user` | Tài khoản đăng nhập chuẩn; không tự có quyền project nào nếu không có `project_members`; quyền công việc lấy hoàn toàn từ `project_members.project_role`. |

- **`manager` là alias lịch sử:** giữ nguyên dòng `manager` trong `roles` (không xoá, không sửa migration `001`); code coi user còn gắn role `manager` là alias của `user` toàn cục + `project_manager` theo membership khi migrate. Các dòng `annotator`/`reviewer`/`viewer` cũ cũng giữ lại (không xoá) nhưng không dùng cho tài khoản mới.
- Migration `002` (sau khi duyệt) thêm role `user`, map user đang dùng `manager`/`annotator`/`reviewer`/`viewer` sang role `user` và tạo `project_members` tương ứng từ phân công hiện có; không hard-delete role/user.
- `roles.permissions` không còn là nguồn phân quyền thật cho Track B; ma trận quyền nằm trong hằng số code (mục dưới). Admin vẫn tương thích `{"all": true}`/`is_superuser` khi đọc bằng code legacy (`app/server.py:849-876`).

#### Vai trò project (thật) — `project_members.project_role`

| Vai trò | Phạm vi | Cấp qua | Mô tả quyền chính |
|---|---|---|---|
| `project_manager` | Theo project | `project_members.project_role='project_manager'` | Trong project được gán: tạo/sửa task, job, gán người, đổi stage/close/approve job, quản lý members/labels, import/export, xem analytics project. Mở tool mặc định **read-only**; muốn ghi phải bật "can thiệp" (có audit). Không quản trị user/role/storage/models toàn cục. |
| `annotator` | Theo project | `project_members.project_role='annotator'` | Đọc project/labels/scene của project; ghi annotation **chỉ** job được giao (`jobs.assignee_id = user.id`) khi job stage `annotation`; xem analytics **chỉ metrics của chính mình**; không export/admin/review. |
| `reviewer` | Theo project | `project_members.project_role='reviewer'` | Đọc annotation/error/review của project; ghi review/QA (error, tag percent, trạng thái review) khi job stage `review`; **không được duyệt/approve job mà mình đã làm việc trên đó** (đã tạo annotation hoặc có hoạt động review/annotation trên job); không sửa annotation gốc nếu không được cấp; không admin/export. |
| `viewer` | Theo project | `project_members.project_role='viewer'` | Chỉ đọc project/task/job/scene/annotation/report trong project qua nền tảng; không ghi; **mở tool bị 403 hoàn toàn ở G1** (không cấp tool token/tool session). |

#### Ma trận quyền là hằng số trong code + test endpoint × vai trò [đề xuất]

- Ma trận quyền được định nghĩa **tập trung trong một hằng số code** (đề xuất module `server/permissions.py`, ví dụ `ROLE_PERMISSIONS` cho hành động và `ENDPOINT_POLICY = {(method, route_template): {vai trò được phép}}`), router/dependency đọc hằng số này thay vì rải `if role == ...` khắp nơi; kiểm tra phạm vi project/membership (chống IDOR) là lớp thứ hai bên cạnh ma trận endpoint × vai trò.
- Bắt buộc test `tests/test_permission_matrix.py`: sinh tham số cho **mọi endpoint × vai trò** (`admin`, `user` không membership, `project_manager`, `annotator`, `reviewer`, `viewer`) và assert đúng kết quả `200/201` hoặc `403/404` theo hằng số; khi thêm/sửa endpoint phải cập nhật hằng số + test. Có test riêng cho quy tắc mode/intervention/self-approve/metrics ở dưới.

| Hành động / resource | admin | project_manager | annotator | reviewer | viewer |
|---|---|---|---|---|---|
| Quản lý user/role, lock/reset mật khẩu, audit log | ✔ | – | – | – | – |
| Cấu hình storage connections / models toàn cục | ✔ | – | – | – | – |
| Đọc project, task, job, labels, annotation/report (API nền tảng) | ✔ | ✔ | ✔ | ✔ | ✔ (chỉ đọc) |
| Tạo/sửa project, members, labels | ✔ | ✔ (project mình) | – | – | – |
| Xoá/bớt nhãn đang được sử dụng | – (409) | – (409) | – | – | – |
| Tạo/sửa task, job; gán người; đổi stage/close job | ✔ | ✔ | – | – | – |
| Duyệt job / chuyển `completed` | ✔ | ✔ | – | ✔ nếu **không** phải người đã làm việc trên job, ngược lại 403 | – |
| Import / export | ✔ | ✔ | – | – | – |
| Xem analytics/report | ✔ (toàn bộ) | ✔ (project mình) | ✔ **chỉ metrics của chính mình** (server ép `user_id=self`) | ✔ (review metrics project) | ✔ (read-only project) |
| Mở tool read-only | ✔ | ✔ | ✔ | ✔ | – (403 ở G1) |
| Ghi annotation (job stage `annotation`) | Chỉ khi bật "can thiệp" (`intervene`) + audit | Chỉ khi bật "can thiệp" (`intervene`) + audit | ✔ **chỉ khi job được gán cho mình** (`jobs.assignee_id = user.id`) | – | – (403 mở tool) |
| Ghi review/QA (job stage `review`) | Chỉ khi bật "can thiệp" (`intervene`) + audit | Chỉ khi bật "can thiệp" (`intervene`) + audit | – (read-only) | ✔ | – (403 mở tool) |
| Bật "can thiệp" (`intervene`) để ghi trong tool | ✔ | ✔ (project mình) | – | – | – |

Quy ước: `✔` = được phép (trong phạm vi project/membership nếu là vai trò project); `–` = 403; tool token `scope=tool` chỉ mang quyền suy ra từ user + project + job + `tool_sessions.access_mode`, không nâng quyền và bị chặn route ngoài allowlist adapter. Mọi lần ghi ở chế độ `intervene` ghi `audit_logs` (`action='annotation.intervene.save'` hoặc tương ứng) và `activity_events` (`payload.intervention=true`).

#### Server quyết định chế độ annotation/review [đề xuất]

- Chế độ được suy ra ở **server** từ `project_members.project_role` (hoặc `admin`) + `jobs.stage` (`jobs.stage CHECK IN ('annotation','review','completed')`, mục 3.2 `jobs`) + `jobs.assignee_id`/membership; client/tool không tự chọn mode. Kết quả lưu ở `tool_sessions.access_mode` (`read_only`,`annotate`,`review`,`intervene`), server trả cho adapter/tool.
- Bảng quyết định:

| `jobs.stage` | `annotator` | `reviewer` | `admin` / `project_manager` | `viewer` |
|---|---|---|---|---|
| `annotation` | Được gán → `annotate`; không được gán → `read_only` (không ghi) | `read_only` | `read_only` mặc định; gọi endpoint can thiệp → `intervene` + audit mới được ghi | 403 mở tool (G1) |
| `review` | `read_only` | `review` (ghi review/QA; duyệt job nếu không làm việc trên job) | `read_only` mặc định; can thiệp → `intervene` + audit mới được ghi | 403 mở tool (G1) |
| `completed` | `read_only`; mọi ghi bị từ chối (403) | `read_only`; mọi ghi bị từ chối (403) | `read_only`; mọi ghi bị từ chối (403), kể cả can thiệp | 403 mở tool (G1) |

- **Can thiệp ("can thiệp") [đề xuất]:** admin/project_manager mở tool ở chế độ read-only; khi cần sửa, gọi endpoint nền tảng `POST /api/platform/jobs/{id}/intervene` (bắt buộc lý do), server kiểm tra quyền + job chưa `completed`, cấp/đổi `tool_sessions.access_mode='intervene'` cho tool session của chính user đó, ghi `audit_logs` (`action='job.intervene'`) và trả mode mới. Mọi request ghi sau đó đều kiểm tra `access_mode='intervene'` + ghi audit/activity; kết thúc phiên/đóng job/hết hạn thì thu hồi và quay lại read-only. Track A không bị sửa JS: adapter quyết định quyền ghi theo mode.
- **Reviewer không tự duyệt job mình đã làm:** endpoint approve/duyệt job kiểm tra user hiện tại có bản ghi `annotations.created_by = user.id` trên job hoặc có `activity_events` (annotation/review) của user trên job; nếu có → trả 403 kèm `error`, ghi `audit_logs` (`action='job.approve_blocked'`), không đổi stage.
- **Completed read-only:** mọi request ghi (annotation, review, QA, label…) bị 403/409; chỉ đọc/export theo quyền; phiên bản annotation `completed` được ghim retention (mục 3.2 `annotations`).
- **Viewer:** launcher/open tool trả 403 ở G1, không tạo `tool_sessions`; viewer chỉ dùng API đọc của nền tảng.
- Adapter/tool-session trả mode đã quyết định; `POST /api/operator-account*` bị 403 trong tool-scope.

#### Ánh xạ operator account sang user nền tảng [đề xuất]

- Hiện `operator_account.json`/`operator_accounts.json` là file dùng chung trong `WORK` (`app/server.py:128-156`) và `static/app.js:1116-1131` dùng `location` để chọn mode. Theo quyết định mới, đây **không** là nguồn sự thật về quyền/mode.
- Lưu profile mặc định theo user trong `user_preferences.data.operator_account` (`{location, name}` — chỉ để hiển thị/work-info, không quyết định mode); admin có thể cấu hình danh sách (`operator_accounts`) theo user/project nếu cần.
- Khi mở Job, adapter tổng hợp profile operator từ user đăng nhập + membership/project + job stage và **không đọc/ghi file chung**; nếu UI Track A cần `location`, adapter map theo user và mode do server trả. Ghi annotation dùng `createdBy` = user nền tảng (`users.id`) thay cho `BRYCEN_BPO3D_USER_ID` cố định (`app/server.py:65`, `app/annotation_store.py:623`).

#### Việc cần duyệt trước khi làm

1. Duyệt tổng thể thiết kế/8 điều chỉnh (tài liệu này + `docs/ARCHITECTURE.md`) trước khi tạo migration `002+` và sửa code.
2. Chốt chi tiết triển khai: vị trí/format hằng số quyền (đề xuất `server/permissions.py` + `ENDPOINT_POLICY`), tên action audit, endpoint `POST /api/platform/jobs/{id}/intervene` (tham số `reason`, thời hạn intervention: hết tool session/đóng job/timeout).
3. Chốt mapping dữ liệu role cũ trong migration `002` (`manager` giữ alias; `annotator`/`reviewer`/`viewer` cũ → `user` + `project_members` tương ứng); không sửa `migrations/001_initial_schema.sql`.
4. Chốt test endpoint × vai trò (`tests/test_permission_matrix.py`) và test riêng cho intervention, self-approve, completed read-only, viewer 403, annotator chỉ thấy metrics của mình.

---

## 4. Ánh xạ kho dữ liệu cũ → đích [xác minh nguồn + đề xuất đích]

Quy tắc chung [đề xuất]:
- Dữ liệu phục vụ engine Track A (annotation, review, QA, lock, backup, work-info) **giữ nguyên file trong workspace của job** để không đổi hành vi/schema (luật #1, #3).
- Dữ liệu cần truy vấn toàn nền tảng (projects/tasks/jobs, quyền, annotation version, import/export, models, analytics) đưa vào PostgreSQL.
- Bí mật không migrate nguyên văn sang DB hoặc tài liệu; cần quyết định mã hóa/xoay vòng.

| Nguồn hiện tại | Trường / nội dung [xác minh] | Đích đề xuất | Ghi chú |
|---|---|---|---|
| `settings.json` (`app/server.py:61,376-391`) | `url`, `token`, `user`, `password`, `destination`, `verify_tls`, `reuse_raw`, `cache_roots`, `local_raw`, `raw_directory`, `tasks` (`:378`) | Phần bí mật (`token`, `user`, `password`): `storage_connections.secret_ciphertext` hoặc secret ngoài DB; phần cấu hình đường dẫn/tùy chọn: `import_jobs.params` hoặc cấu hình workspace job | **Không migrate plaintext**. Đây là cấu hình server nguồn/VN-MM; cần duyệt xem có thuộc phạm vi nền tảng hay giữ cấu hình admin legacy. |
| `review_checked.json` (`app/server.py:62`) | Trạng thái review theo scene/frame (ReviewStore) | Giữ file trong workspace job (cho Track A); sự kiện tóm tắt → `activity_events` | Không tạo bảng riêng ở G1; nếu multi-replica cần DB hóa (xem mục 6). |
| `ontology.json` (`app/server.py:63-64`) | Ontology/class dùng cho annotation | `projects.labels` JSONB (giữ nguyên cấu trúc); `/api/ontology` adapter trả theo project | File gốc repo chỉ còn là fallback cho chế độ local/legacy. |
| `session.json` (`app/server.py:75,423-430`) | `roots`, `scene_id`, trạng thái UI session | File session trong workspace job; tùy chọn `user_preferences.data.session` | Cần map `scene_id` → job/scene của nền tảng; tránh dùng chung session giữa các user. |
| `preferences.json` (`app/server.py:76,439-451`) | Language, QA flags, màu, subview, range, locked classes… | `user_preferences.data` JSONB | Adapter `/api/preferences` phục vụ theo user; materialize file nếu engine cần. |
| `qa_review.json` (`app/server.py:80`) | Báo cáo QA, warning, checked/mark | Giữ file QAStore trong workspace job; tóm tắt → `activity_events` nếu cần analytics | Không ghi đè annotation nguồn (nguyên tắc hiện có `app/qa_store.py:1`). |
| `activity.log` JSONL (`app/server.py:85,99-104`, `core/activity_log.py:1-16,36-45`) | Bản ghi hoạt động + `timestamp`, xoay tuần | Adapter ghi trực tiếp `activity_events` (partition tháng) + upsert `activity_daily_summary` ngay khi request thành công; giữ file JSONL workspace như bản sao tương thích F28 | `ACTIVITY_PATHS` (`app/server.py:90-96`) xác định sự kiện nào được log; cần map từng loại vào `event_type`. Có thể nhập lịch sử một lần từ JSONL với idempotency key (mục 5.2). |
| `work_time_state.json` (`app/server.py:107-112`, `core/work_time_log.py:12,95-129`) | `session_id` → `{date, first_date, folder, root, account, mode, seconds, revision}` | Adapter ghi trực tiếp `activity_events` với `event_type='work_time.session'`, `occurred_at`/`user_id`/`duration_seconds`, `payload` giữ đủ trường + upsert `activity_daily_summary` | `work_time.txt` chỉ là báo cáo dẫn xuất (`core/work_time_log.py:14`), không lưu DB. |
| `work_time_tag_counts.json` (`core/work_time_log.py:13,152-185`) | Key `[date, root, account, mode]` → `{date, root, folder, account, mode, add, edit, delete}` | Adapter ghi trực tiếp `activity_events` với `event_type='work_time.tag_counts'`, `payload` giữ các trường + upsert `activity_daily_summary` | Cùng ghi chú như trên (vector `add/edit/delete` giữ trong payload; tổng hợp ngày dùng `event_count`/`duration_seconds`). |
| `work_time.txt` (`core/work_time_log.py:14`) | Báo cáo text tab-separated | Không lưu DB; sinh lại từ state/events | Giữ trong workspace nếu Track A cần hiển thị/tải. |
| `00.Data/bpo3d_work_info.json/.txt` (và đường dẫn legacy `Data/`, root; `core/work_info.py:22-28`) | Work ledger theo scene/frame/object/tag | Giữ trong thư mục scene nguồn / workspace job (dữ liệu đầu vào Track A); không đổi schema | Nếu nguồn LAN read-only thì ghi workspace job, không sửa nguồn (cần quyết định chính sách copy). |
| `operator_account.json` (`app/server.py:128-142`) | `location` ∈ `VN_A,VN_C,VN_SC,SP,JP,PL`, `name` | `user_preferences.data.operator_account` (đề xuất) hoặc map sang user đăng nhập | Tool-scope lấy từ user đăng nhập + membership/stage (mục 3.4); giữ file chỉ để tương thích hiển thị Track A nếu cần, không dùng quyết định mode. |
| `operator_accounts.json` (`app/server.py:145-156`) | Danh sách `{location, name}` đã chọn | `user_preferences` theo user hoặc cấu hình admin (chờ duyệt) | Không chứa mật khẩu nhưng là danh bạ; dedupe theo `(location,name)` như hiện tại. |
| `tool_instance.json` (`app/server.py:1732`) | `instance`, `url` của tiến trình | Không migrate; trạng thái runtime từng process | Chỉ dùng cho cơ chế single-instance/app lifetime; không phải dữ liệu bền. |
| `download_history.jsonl` (`app/server.py:432-437`) | `{time, server, folder, ...report}` append-only | `activity_events` (`event_type='download'`, `payload`) | Có thể giữ file trong workspace job để đối chiếu; không ghi log token. |
| `state/` (`app/server.py:456-465`) | Backup state đường dẫn nguồn | Giữ trong workspace; không đưa vào DB | Dữ liệu hỗ trợ khôi phục nguồn. |
| `edits/<review_key>/result/<frame>.json` (hoặc ghi đè nguồn chọn local; `app/annotation_store.py:3-8,80-84`) | Document annotation Track A: `version,dataId,...,instances,segments,entities,relations` (`:27-42`) | `annotations.document` (versioned) + materialize file trong workspace job cho `AnnotationStore` | `createdBy` hiện lấy từ `BRYCEN_BPO3D_USER_ID` (`app/server.py:65`, `app/annotation_store.py:623`); đề xuất adapter truyền user id thật. |
| `edits/<review_key>/source-backups/` và legacy edit path (`app/annotation_store.py:86-100`) | Bản backup annotation nguồn/frame | Giữ file trong workspace job (backup); không đưa blob vào DB | Phục vụ khôi phục của Track A. |
| `edits/<review_key>/annotation_keys.json`, `annotation_fixed_tracks.json`, `annotation_rotation_lock.json` (`app/annotation_store.py:297-306`) | Khóa UI, track fixed, rotation lock | Giữ file trong workspace job | Trạng thái UI của Track A; có thể đưa vào backup định kỳ. |
| `annotation_backups/<folder>/<YYYYMMDD_HH>.zip` (`app/server.py:1663-1700`) | Snapshot annotation định kỳ | Giữ file backup trong workspace job; không DB | Có thể ghi metadata vào `files`/audit nếu duyệt sau. |
| `bpo3d_annotation.lock` (và legacy `.basicai_annotation.lock`) (`core/scene_lock.py:14-32`) | Lease khóa scene 120 giây, `token`, `owner` | Giữ nguyên cơ chế Track A; bổ sung kiểm tra version trong `annotations` + `tool_sessions.read_versions` (mục 5.1) | Không thay scene-lock bằng DB ở G1; nguồn read-only thì cần thư mục ghi workspace (xem `## Việc còn mở`). |
| XML snapshot cạnh lock và `Backup/` của scene (`core/xml_snapshot.py:1-19`, `app/review_errors.py:434-451`, `app/server.py:305-307`) | Working Error XML, snapshot ngày | Giữ file trong workspace/scene `Backup/` (theo Track A) | Không đổi định dạng; nếu nguồn read-only thì cần thư mục backup ghi được (quyết định lưu trữ). |
| `review_errors/<hash>.json` (`app/review_errors.py:73-85`) | `{version, identity, revision, issues[]}` | Giữ file trong workspace job; sự kiện tóm tắt → `activity_events` nếu cần | Có `revision` chống ghi đè nội bộ (`app/review_errors.py:112-116`). |
| `exports/` (`app/server.py:1521-1523`) | File ZIP/export sinh ra | `export_jobs` + file kết quả trong kho file; giữ artifact workspace theo chính sách | Cần dọn file tạm/retention (chưa đề xuất xóa tự động). |
| Thư mục LAN/NAS/Drive/Box nguồn | Scene/point cloud/annotation nguồn | `storage_connections` + `import_jobs` + `files`/`job_files` metadata; nguồn LAN mount chỉ đọc | Không copy toàn bộ nếu chế độ chỉ đọc; cần quyết định mount/chính sách lưu trữ (xem `docs/ARCHITECTURE.md` mục 10.3). |

---

## 5. Luồng ghi dữ liệu đề xuất [đề xuất]

### 5.1 Lưu annotation qua adapter [đề xuất — đã chốt luồng, chờ duyệt triển khai]

#### Hợp đồng hiện tại của tool (chỉ đọc, không sửa JS) [xác minh]

- Khi lưu nhiều frame, tool gọi `POST /api/annotation/batch` với body `{scene_id, changes:[{frame, instances}], include_tracks:false, include_objects:false}` và yêu cầu kết quả có `result.frames` chứa đủ số frame đã gửi (`static/editor.js:1166-1178`).
- Khi lưu một frame, tool gọi `POST /api/annotation` với body `{scene_id, frame, instances}` và dùng `result.objects` để hoàn tất frame (`static/editor.js:1184-1190`). Body **không gửi** version/expected_version; API hiện tại trả `{ok: true, objects: [...]}` (`app/server.py:1399-1415`) và batch trả kết quả của `apply_annotation_batch` (`app/server.py:1416-1435`, `app/annotation_store.py:679+`).
- Các request ghi cảnh gắn `_scene_lock_token` (`static/app.js:130`); server legacy kiểm tra scene-lock trước khi vào các path ghi và trả HTTP 423 `{error: ...}` nếu không giữ khóa (`app/server.py:1336-1352`; lease 120 giây `core/scene_lock.py:13-20`).
- Tool hiển thị lỗi bằng chính `error` server trả: `api()` ném `Error(d?.error || 'HTTP '+r.status)` khi `!r.ok` (`static/app.js:136-138`); `flush()` bắt lỗi theo nhóm scene và hiển thị `status('Lỗi lưu ...', true)` màu đỏ (`static/editor.js:1194-1195,1232-1233`, hàm `status` `:242`); lưu bằng phím tắt phát `annotation-save-notice` và toast lỗi (`static/editor.js:1243-1255`, `static/app.js:1489-1497`). Edits chỉ bị xóa khỏi hàng đợi khi frame lưu thành công (`finalizeFrameSave` gọi sau khi API trả OK: `static/editor.js:1180,1190`), nên khi lỗi bản nháp còn nguyên và `beforeunload` vẫn cảnh báo (`static/editor.js:1038-1048,1257`). Vì vậy **không cần sửa JS tool**: trả HTTP 409 kèm `error` tiếng Việt là tool tự hiển thị ở panel + toast và giữ bản nháp.
- Riêng 401 `AUTH_REQUIRED` được `api()` tự thử refresh token một lần (`static/app.js:137`); 409/423/403 không retry tự động mà hiện lỗi.

#### Luồng lưu đề xuất

```mermaid
sequenceDiagram
  participant T as Tool 3D (Track A)
  participant A as Adapter/FastAPI
  participant DB as PostgreSQL
  participant FS as Workspace job (files)
  T->>A: POST /api/annotation hoặc /api/annotation/batch (Bearer tool token, _scene_lock_token)
  A->>A: xác thực user_sessions + tool_sessions (chưa revoke, chưa hết hạn, đúng job/scope), cập nhật last_seen_at
  A->>A: kiểm tra mode ghi (annotator được giao / reviewer / intervene + audit / completed 403)
  A->>A: xác thực _scene_lock_token qua core/scene_lock (giữ nguyên 423 nếu thiếu khóa)
  A->>DB: BEGIN; pg_advisory_xact_lock theo hash(job_id, scene_key, frame_no) (batch: khóa theo frame tăng dần)
  A->>DB: đọc annotations hiện hành (FOR UPDATE) + read_versions[scene_key:frame_no] của tool_session
  alt phiên bản lệch / chưa từng đọc frame đã tồn tại
    A-->>T: ROLLBACK; HTTP 409 {"error": "Xung đột phiên bản ... hãy tải lại frame"} (không ghi file)
  else khớp
    A->>FS: ghi file tạm cùng thư mục result + fsync + os.replace (pattern _atomic_bytes)
    A->>DB: UPDATE bản cũ is_current=false; INSERT version mới is_current=true; cập nhật read_versions; prune quá 20 bản không ghim; ghi activity_events
    DB-->>A: COMMIT OK
    A-->>T: response tương thích Track A ({ok, objects} / kết quả batch có frames)
  end
```

Các bước bắt buộc khi triển khai:

1. **Xác thực & mode:** mọi request tool-scope đi qua adapter: token hợp lệ trong `user_sessions` (không revoked, chưa hết hạn), có dòng `tool_sessions` tương ứng đúng `job_id`, chưa revoked, `expires_at > NOW()`, ghi `last_seen_at` (giới hạn tần suất ghi, ví dụ tối đa mỗi 30 giây/lần). Lỗi DB khi xác thực phải **fail closed** (từ chối), không bỏ qua như nhánh `except Exception: pass` hiện tại của `require_auth` (`app/server.py:818-832`). Kiểm tra mode theo bảng ở mục 3.4: chỉ user được giao ghi được ở stage `annotation`; `reviewer` ghi review/QA ở stage `review`; `admin`/`project_manager` mặc định `read_only`, chỉ ghi khi `tool_sessions.access_mode='intervene'` và mỗi lần ghi ghi audit; stage `completed` từ chối mọi ghi (403/409); `viewer` không có tool session (403 khi mở tool).
2. **Scene-lock:** gọi kiểm tra `SCENE_LOCKS.require(root, token)` tương đương legacy (`app/server.py:1351-1352`) trước khi ghi; giữ nguyên mã 423 và thông điệp lỗi để Track A không đổi hành vi. Scene-lock vẫn là lớp khóa làm việc của Track A; advisory lock là lớp tuần tự hóa giao dịch DB.
3. **Advisory lock:** trong một transaction, với mỗi frame lấy `pg_advisory_xact_lock` trên khóa suy ra từ `(job_id, scene_key, frame_no)` (ví dụ `hashtextextended(job_id::text || ':' || scene_key || ':' || frame_no, 0)`). Batch khóa theo thứ tự `frame_no` tăng dần để tránh deadlock giữa các batch chồng nhau. Lock tự nhả khi COMMIT/ROLLBACK.
4. **Đối chiếu phiên bản phía server (không cần tool gửi version):** adapter ghi nhớ phiên bản đã phát cho từng `tool_session` trong `tool_sessions.read_versions` (`"<scene_key>:<frame_no>" -> version`) mỗi khi trả dữ liệu annotation cho tool: GET `/api/annotation` trả `AnnotationStore.load` (`app/server.py:1021-1023`) → ghi version tương ứng (frame chưa có bản ghi = `0`); khi mở scene/manifest có trả `objects` của frame thì ghi tương tự [đề xuất]. Khi lưu, trong transaction sau advisory lock:
   - Đọc `version` hiện hành của `(job_id, scene_key, frame_no)` (không có dòng = `0`) với `FOR UPDATE`.
   - Lấy `expected = read_versions[key]`. Nếu `expected` khác `version` hiện hành → `409` (xung đột). Nếu frame đã có bản ghi trong DB (`version > 0`) mà `read_versions` không có key (tool chưa đọc qua adapter) → `409` yêu cầu tải lại (không cho ghi đè mù). Frame mới hoàn toàn (`version = 0`, chưa có key) được coi là bắt đầu từ 0 và ghi `version = 1`.
   - Với batch: kiểm tra tất cả frame trước khi ghi file; chỉ cần một frame lệch → rollback cả batch và trả 409 (tool giữ nguyên cả nhóm frame chờ lưu vì `finalizeFrameSave` chỉ chạy sau khi cả chunk thành công, `static/editor.js:1169-1190`).
5. **Ghi file tạm + rename:** ghi document Track A ra file tạm cùng thư mục đích, flush/fsync rồi `os.replace` đè file kết quả (theo pattern `_atomic_bytes` của Track A, `app/annotation_store.py:139-143`; `AnnotationStore.save` hiện dùng RLock + replace, `:599-658`). Schema document giữ nguyên (`app/annotation_store.py:3-8,27-42`), không đổi đường dẫn/định dạng file. Trước khi replace, giữ bản sao tạm của file cũ trong bộ nhớ/backup tạm để khôi phục nếu COMMIT lỗi.
6. **Ghi DB & commit:** `UPDATE annotations SET is_current=false WHERE ... AND is_current`; `INSERT` phiên bản mới `version = current + 1`, `is_current=true`, `created_by` = user nền tảng (không dùng `BRYCEN_BPO3D_USER_ID` cố định `app/server.py:65`, `app/annotation_store.py:623`), `pinned_reason=NULL`; cập nhật `tool_sessions.read_versions[key] = version mới`; chạy prune retention (giữ 20 bản gần nhất + bản ghim) trong cùng transaction; `INSERT activity_events` (`annotation.saved`, hoặc `annotation.intervene.save` khi can thiệp; payload có `scene_key`, `frame_no`, `version`, `job_id`, `intervention`) + upsert `activity_daily_summary`. Nếu bất kỳ bước DB nào lỗi → ROLLBACK, khôi phục file kết quả từ bản sao và trả lỗi 5xx (không commit nửa vời). Nếu COMMIT thành công nhưng response bị mất, lần sau tool đọc lại sẽ nhận version mới và frame hiện hành.
7. **Response tương thích Track A:** single trả `{ok:true, objects:[...]}` như legacy (`app/server.py:1415`); batch trả object có `frames` (và các trường hiện có của `apply_annotation_batch` như `include_tracks`/`include_objects=false`), giữ nguyên shape mà tool đang đọc (`static/editor.js:1175-1178`).
8. **Các path ghi khác trong `scene_write_paths`:** `/api/annotation-keys`, `/api/annotation-fixed`, `/api/track`, `/api/review`, `/api/review/tag-percent`, `/api/review-errors`, `/api/qa/*`… (`app/server.py:1336-1342`) vẫn qua adapter, kiểm tra mode + scene-lock + ghi `audit_logs`/`activity_events` khi cần; không đổi schema file/track/QA của Track A. Nếu cần version conflict cho các path ngoài annotation thì áp dụng cùng cơ chế `read_versions` ở giai đoạn sau [đề xuất].

#### Dọn dẹp khi khởi động (startup cleanup) [đề xuất]

- **File tạm:** quét workspace job xóa các file tạm do adapter tạo (đúng pattern tên tạm, ví dụ `*.tmp.*` cạnh file kết quả, chỉ xóa khi tuổi file > ngưỡng an toàn như 1 giờ và không có transaction đang chạy); không xóa bất kỳ file nguồn/annotation/backup thật nào của Track A (`edits/<review_key>/...`, `source-backups/`, `Backup/`).
- **Đối soát file ↔ DB:** với frame đã có `annotations` trong DB, nếu file kết quả trong workspace khác snapshot `document` của bản `is_current` (dấu vết crash sau bước rename nhưng trước COMMIT, hoặc module DB lỗi), **materialize lại file JSON từ bản DB `is_current`** bằng ghi tạm + `os.replace`; nếu chưa có bản DB nào thì giữ nguyên file workspace và để lần lưu đầu tiên tạo version 1. Chỉ áp dụng cho job của nền tảng, không sửa dữ liệu nguồn LAN.
- **Session:** gọi/xếp lịch `cleanup_expired_sessions` hiện có (`app/auth.py:394-400`) mở rộng dọn `tool_sessions` hết hạn/đã thu hồi (revoked quá thời gian lưu giữ hoặc hết `expires_at`); đồng thời revoke `tool_sessions` liên quan khi session cha bị revoke. Khởi động không được tạo session mới thay cho session đã bị thu hồi.
- **Scene-lock:** không can thiệp/xóa lease của Track A (`core/scene_lock.py:13-20`); Track A tự xử lý lease hết hạn.

#### Khi nào một lưu bị coi là xung đột và tool thấy gì

- **409 version conflict:** hai user/tab cùng sửa một frame: người sau có `expected` cũ → 409 với `error` tiếng Việt (ví dụ `"Xung đột phiên bản ở frame 12 (bạn đọc bản 3, hiện tại là 4). Hãy tải lại frame để lấy bản mới nhất."`). Tool hiển thị `Lỗi lưu 1 frame của scene <id>: Xung đột ...` ở dòng trạng thái màu đỏ của bảng Annotation (`static/editor.js:1195,1232-1233`) và toast `"Không lưu được..."` khi lưu phím tắt (`static/editor.js:1250-1255`, `static/app.js:1489-1497`); bản nháp chưa lưu vẫn được giữ.
- **423 scene-lock:** giữ nguyên hành vi Track A hiện tại (`app/server.py:1351-1352`); thông điệp `error` hiển thị qua cùng đường `api()` → `status()` như trên.
- **403/409 completed/không đủ quyền:** trả `error` tiếng Việt rõ lý do (ví dụ job đã `completed`, chỉ đọc; cần bật can thiệp; không phải người được giao), tool hiển thị tương tự; không ghi file/DB.

### 5.1.1 Hoạt động & audit ghi trực tiếp [đề xuất]

- Mỗi request thành công ở adapter (lưu annotation, review/QA, work-time, tag counts, download) ghi `activity_events` **trực tiếp trong service/adapter** (cùng transaction nếu request có DB write; nếu không, best-effort sau khi thao tác thành công và log lỗi không chứa bí mật) và upsert `activity_daily_summary`; không chờ job đọc `activity.log` JSONL. File JSONL Track A (`app/server.py:85-104`, `core/activity_log.py:1-16,36-45`) vẫn có thể giữ để tương thích F28 nhưng không còn là nguồn sự thật của Analytics.
- Các thao tác quản trị/bảo mật (khoá/mở user, reset/đổi mật khẩu, đổi vai trò, thu hồi session, can thiệp annotation, chặn xoá nhãn, chặn self-approve) ghi `audit_logs` append-only trong cùng transaction với thay đổi chính (nếu có) để không mất dấu vết.

### 5.2 Đồng bộ dữ liệu cũ vào DB (nếu duyệt migrate)

- `activity.log` → đọc JSONL, map `timestamp` → `activity_events.occurred_at`, các trường còn lại vào `payload`; cần idempotency key (ví dụ hash dòng + file) nếu chạy lại.
- `work_time_state.json` / `work_time_tag_counts.json` → chuyển từng record thành event; giữ file gốc trong workspace.
- `settings.json` / `operator_account*.json` → **không tự động migrate**; admin nhập lại qua UI/secret store sau khi duyệt (tránh đưa secret plaintext vào DB/log).
- Annotation cũ trong `edits/`: nếu cần analytics lịch sử, có thể import thành version 1 vào `annotations`; nhưng G1 ưu tiên giữ workspace cũ và chỉ version hóa dữ liệu mới (chờ duyệt).

---

## 6. Điểm cần duyệt và câu hỏi mở

| # | Vấn đề | Phương án / khuyến nghị |
|---|---|---|
| DB1 | Migration runner | **M1 (khuyến nghị):** giữ psycopg2 + SQL thuần, thêm runner ghi bảng `schema_migrations`, dùng advisory lock khi chạy migration 002+ trên DB đã có volume. **M2:** thêm SQLAlchemy 2 + Alembic (trộn 2 lớp truy cập vì auth đang psycopg2). `./migrations` chỉ chạy initdb trên volume mới (`docker-compose.yml:74-76`), nên không thể dựa vào initdb cho nâng cấp. |
| DB2 | Nguồn sự thật annotation | **Đã chốt theo luồng mục 5.1:** file workspace job là bản làm việc cho Track A (`AnnotationStore` đọc/ghi như cũ), DB lưu snapshot `annotations` theo version; ghi file tạm + `os.replace` trước, `INSERT` version + COMMIT DB là ranh giới xác nhận, startup cleanup đối soát file ↔ bản `is_current`. S2 (DB là chính) để sau nếu cần multi-replica. |
| DB3 | Xử lý xung đột ghi | **Đã chốt:** advisory lock `(job, scene, frame)` + server ghi nhớ version đã phát trong `tool_sessions.read_versions`; lệch trả HTTP `409` kèm `error` tiếng Việt (tool hiển thị sẵn qua `api()`/`status()`/toast, không sửa JS); giữ scene-lock Track A (`423`). Không cần tool gửi `expected_version`. |
| DB4 | Bảng làm việc cũ (review/QA/session/work-info) | G1 giữ file trong workspace job, chỉ đẩy sự kiện tóm tắt vào `activity_events`; nếu cần multi-replica thì DB hóa `review_checked`/`qa_review`/`session` ở giai đoạn sau. |
| DB5 | Work time/tag counts vào DB | Dùng `activity_events` (payload JSONB) như đề xuất; nếu Analytics cần truy vấn/tổng hợp phức tạp, thêm bảng chuẩn hóa `work_time_entries` trong migration sau. |
| DB6 | Lưu `operator_account` / `operator_accounts` | Map vào `user_preferences` theo user (khuyến nghị) hoặc bảng danh bạ riêng/admin config; cần chốt vì hiện là file dùng chung trong `WORK` (`app/server.py:128-156`). |
| DB7 | Lưu token tool | **Đã chốt:** bảng `tool_sessions` liên kết `user_sessions`, thêm `scope`, `access_mode`, `read_versions`, `expires_at`, `last_seen_at`, `revoked_at`; thu hồi lan sang `tool_sessions` khi khoá user/đổi mật khẩu/đổi vai trò/đóng job; request tool-scope bị chặn ngoài allowlist adapter. |
| DB8 | Mã hóa `storage_connections` | Đã có `key_version` để xoay khóa; **còn mở** cơ chế quản lý khóa thật (env secret, file key mount, KMS ngoài) — không lưu khóa/mật khẩu trong repo/log/tài liệu. |
| DB9 | Nhãn project | **Đã chốt G1:** dùng `projects.labels JSONB` giữ nguyên ontology Track A; chặn xoá nhãn đang được sử dụng (`409`, ghi audit); chuẩn hóa bảng `labels` để sau nếu cần thống kê đa project. |
| DB10 | Audit log mở rộng | **Đã chốt append-only:** `audit_logs` chỉ `INSERT/SELECT`, role DB `app` không có `UPDATE/DELETE/TRUNCATE` (mục 3.2); giữ schema hiện có, thêm cột/index nếu cần bằng migration mới (không sửa `001`). |
| DB11 | Chính sách lưu trữ/xóa | **Đã chốt cho `annotations`:** giữ 20 phiên bản gần nhất mỗi frame + ghim bản khi chuyển stage và bản `completed` (mục 3.2). **Còn mở:** retention cho `annotation_backups`, `exports`, `activity.log`, partition `activity_events` cũ, `review_errors`, `download_history`; chưa xóa dữ liệu nguồn/backup, mọi thao tác xóa phải có duyệt riêng. |
| DB12 | Dữ liệu mật trong `settings.json` | Không migrate plaintext; admin nhập lại qua `storage_connections`/secret store và xoay token/mật khẩu cũ nếu đã từng nằm trong file. |
| DB13 | Vai trò D10 & đồng bộ migration `001` | **Đã chốt (mục 3.4):** toàn cục chỉ `admin`/`user` (giữ dòng `manager` cũ làm alias); vai trò thật ở `project_members.project_role` (`project_manager`,`annotator`,`reviewer`,`viewer`); ma trận quyền là hằng số code + test endpoint × vai trò; chế độ do server quyết định (`annotator` chỉ ghi job được giao, `admin`/`project_manager` read-only trừ khi can thiệp có audit, reviewer không tự duyệt job mình làm, `completed` read-only, `viewer` 403 mở tool G1, annotator chỉ thấy metrics của mình). Chi tiết triển khai (tên module/endpoint/audit action) chờ duyệt khi viết code; migration `002` không sửa `001`. |

---

## 7. Kiểm chứng sau khi được duyệt triển khai [đề xuất]

- Viết migration `002+` mới (không sửa `001`); test chạy trên DB mới và DB đã có volume (bằng migration runner).
- Test ràng buộc: unique `(job_id, scene_key, frame_no, version)`, unique một phần `is_current`, FK, CHECK; test xung đột version trả lỗi đúng.
- Test lưu annotation đồng thời (advisory lock + version): hai request cùng `(job, scene, frame)` với cùng `expected` → một request commit version mới, request kia nhận `409` có `error`; file kết quả/DB không lệch; batch nhiều frame khóa theo thứ tự tăng dần không deadlock; test tool hiển thị lỗi 409/423 qua `api()`/`status()`/toast mà **không sửa JS** (kiểm tra bằng Playwright trên dữ liệu giả).
- Test retention: sau 25 lần lưu liên tiếp một frame chỉ còn 20 phiên bản gần nhất; phiên bản ghim `stage_transition`/`completed` không bị prune; bản `is_current` luôn được giữ.
- Test partition & tổng hợp: ghi `activity_events` vào partition tháng hiện tại/tương lai/default partition; upsert `activity_daily_summary` không nhân đôi khi ghi lặp cùng ngày/project/user/job/event_type (kể cả cột NULL); đối soát tổng summary với partition.
- Test ma trận quyền: `tests/test_permission_matrix.py` tham số hóa **mọi endpoint × vai trò** (`admin`, `user` không membership, `project_manager`, `annotator`, `reviewer`, `viewer`) theo hằng số code; test riêng:
  - annotator chỉ ghi được job được giao (`jobs.assignee_id = self`) ở stage `annotation`; không ghi được job người khác (403/409) và không ghi được ngoài stage.
  - admin/project_manager mở tool read-only, request ghi bị từ chối khi chưa `intervene`; sau `POST /api/platform/jobs/{id}/intervene` (có lý do) ghi được và có bản ghi `audit_logs` + `activity_events` đánh dấu can thiệp; job `completed` vẫn từ chối ghi kể cả khi intervene.
  - reviewer không được approve job mà mình đã tạo annotation/có hoạt động annotation/review (403, có audit `job.approve_blocked`); reviewer khác approve được.
  - viewer mở tool nhận 403 và không có `tool_sessions` được tạo.
  - annotator gọi endpoint analytics chỉ nhận metrics `user_id = self` dù truyền query user/project khác.
  - completed read-only: mọi request ghi annotation/review/QA bị từ chối.
- Test thu hồi session: khoá user, đổi mật khẩu/reset mật khẩu, đổi vai trò → tất cả `user_sessions` và `tool_sessions` của user bị revoke trong cùng transaction; request tool kế tiếp bị từ chối (kể cả khi DB lỗi phải fail closed).
- Test append-only audit: role DB `app` `UPDATE`/`DELETE`/`TRUNCATE` trên `audit_logs` bị permission denied; app vẫn `INSERT`/`SELECT` được.
- Test chặn xoá nhãn đang dùng: project có annotation hiện hành/track dùng nhãn X → xoá/bớt X trả `409`, dữ liệu không đổi, có `audit_logs`; nhãn không dùng xoá được theo quyền.
- Test `storage_connections.key_version`: lưu/đọc với `key_version`, cập nhật `key_version` trong transaction; API/audit không lộ `secret_ciphertext`/khóa.
- Test startup cleanup: file tạm rác bị xóa (chỉ đúng pattern adapter), file lệch DB được materialize lại từ bản `is_current`, session hết hạn/đã revoke được dọn; không xóa file nguồn/backup Track A.
- Chạy lại baseline `python -m pytest tests/ -q` (hiện 51 passed, `docs/PROGRESS.md:265-268`) và UI Gate trước/sau khi triển khai; xác nhận Track A không đổi hành vi/định dạng file.
- Chưa có mã nguồn/migration nào được tạo trong bước thiết kế này.

---

## Việc còn mở

- **Dữ liệu LAN/NAS/Drive/Box nguồn: copy lên server hay chỉ tham chiếu (mount read-only)?** Chưa chốt. Ảnh hưởng đến: dung lượng lưu trữ/workspace job, `storage_connections`/`import_jobs`, chính sách ghi đè `00.Data`/`work_info`/Error XML/`Backup/` khi nguồn read-only, backup/khôi phục và startup cleanup (quét workspace job). Cần người quyết định trước khi làm G1 import và trước khi chốt `## Việc còn mở` tương ứng trong `docs/ARCHITECTURE.md`.
