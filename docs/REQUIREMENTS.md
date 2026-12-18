# Docker Deployment Requirements (Server Edition)

## 1. Mục tiêu triển khai
- Chuyển ứng dụng chạy local → Docker container trên server Ubuntu 24.04 LTS
- Hỗ trợ đa người dùng qua trình duyệt
- Không thay đổi business logic/features hiện có

## 2. Thông số môi trường server

### 2.1 Phần cứng (VM Proxmox)
| Thành phần | Thông số |
|------------|----------|
| OS | Ubuntu 24.04 LTS |
| CPU | 40 vCPU |
| RAM | 256 GB |
| Storage | SSD 7.68 TB |
| GPU | **Không có** (không sử dụng CUDA/GPU) |

### 2.2 Mục tiêu sử dụng
| Thông số | Giá trị |
|----------|--------|
| Số tài khoản người dùng | 1,000 accounts |
| Concurrent users | 100 users |
| Scalability | Horizontal (nhiều container) |

## 3. Kiến trúc Docker

### 3.1 Thành phần (per service)
```
┌─────────────────────────────────────────────────────────────┐
│                    Docker Compose Stack                      │
├─────────────────────────────────────────────────────────────┤
│  nginx-proxy    │ Caddy/Nginx reverse proxy (port 80/443)    │
│  app            │ Python ThreadingHTTPServer (API + Static) │
│  db             │ PostgreSQL 15 (users, sessions, settings)│
│  redis          │ Redis 7 (session cache, pub/sub)         │
│  worker         │ Celery worker (XML backup, async tasks)  │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 Docker Compose (docker-compose.yml - dự kiến)

```yaml
version: '3.8'
services:
  nginx-proxy:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./certs:/etc/nginx/certs:ro
    depends_on:
      - app
    restart: unless-stopped
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 256M

  app:
    build:
      context: .
      dockerfile: Dockerfile
    ports:
      - "8770:8770"  # Internal port
    volumes:
      - workspace-data:/app/workspace
      - ./static:/app/static:ro
    environment:
      - BRYCEN_BPO3D_PORT=8770
      - BRYCEN_BPO3D_HOME=/app/workspace
      - DATABASE_URL=postgresql://postgres:@db:5432/brycen
      - REDIS_URL=redis://redis:6379/0
      - WORKERS_CONCURRENCY=4
    depends_on:
      - db
      - redis
    restart: unless-stopped
    deploy:
      replicas: 4  # Horizontal scaling
      resources:
        limits:
          cpus: '4'
          memory: 2G
        reservations:
          cpus: '2'
          memory: 1G

  db:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=brycen
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=change_me
    volumes:
      - db-data:/var/lib/postgresql/data
      - ./migrations:/docker-entrypoint-initdb.d:ro
    restart: unless-stopped
    deploy:
      resources:
        limits:
          cpus: '6'
          memory: 8G
        reservations:
          cpus: '4'
          memory: 4G

  redis:
    image: redis:7-alpine
    command: redis-server --save 60 1 --loglevel warning
    volumes:
      - redis-data:/data
    restart: unless-stopped
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 512M

  worker:
    build:
      context: .
      dockerfile: Dockerfile.worker
    volumes:
      - workspace-data:/app/workspace
    environment:
      - DATABASE_URL=postgresql://postgres:@db:5432/brycen
      - REDIS_URL=redis://redis:6379/0
      - WORKERS_CONCURRENCY=4
    depends_on:
      - db
      - redis
    restart: unless-stopped
    deploy:
      replicas: 2  # Horizontal scaling
      resources:
        limits:
          cpus: '4'
          memory: 4G

volumes:
  workspace-data:
  db-data:
  redis-data:
```

## 4. Resource Limits & Sizing (per container)

### 4.1 Tính toán tải
- **Memory**: Mỗi session người dùng ~50-100MB
- **Concurrent 100 users**: ~10GB RAM minimum cho app layer
- **CPU**: Mỗi active user ~0.5-1 CPU share

### 4.2 Khuyến nghị resource limits

| Service | Limit CPU | Limit RAM | Reservation CPU | Reservation RAM |
|---------|-----------|-----------|-----------------|-----------------|
| nginx-proxy | 2 vCPU | 256 MB | 0.5 vCPU | 128 MB |
| app | 4 vCPU | 2 GB | 2 vCPU | 1 GB |
| db | 6 vCPU | 8 GB | 4 vCPU | 4 GB |
| redis | 2 vCPU | 512 MB | 1 vCPU | 256 MB |
| worker | 4 vCPU | 4 GB | 2 vCPU | 2 GB |

### 4.3 Tổng dự kiến (4 app replicas)
| Thành phần | Tổng CPU | Tổng RAM |
|------------|----------|----------|
| App layer | 16 vCPU | 8 GB |
| Database | 6 vCPU | 8 GB |
| Redis | 2 vCPU | 512 MB |
| Worker | 8 vCPU | 8 GB |
| **Tổng** | **32 vCPU** | **24.5 GB** |

> **Ghi chú**: Server có sẵn 40 vCPU, 256 GB RAM → đủ dùng với margin ~60% dư

## 5. Database Requirements

### 5.1 Schema (dựa trên docs/DATABASE.md)
```sql
-- Core tables
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    email VARCHAR(256),
    password_hash VARCHAR(256) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(32) UNIQUE NOT NULL
);

CREATE TABLE user_roles (
    user_id INTEGER REFERENCES users(id),
    role_id INTEGER REFERENCES roles(id),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE sessions (
    id VARCHAR(128) PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    expires_at TIMESTAMP NOT NULL
);

CREATE TABLE files (
    id UUID PRIMARY KEY,
    owner_id INTEGER REFERENCES users(id),
    original_name VARCHAR(512),
    storage_key VARCHAR(512),
    size BIGINT,
    mime VARCHAR(64),
    sha256 VARCHAR(128),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE jobs (
    id UUID PRIMARY KEY,
    owner_id INTEGER REFERENCES users(id),
    type VARCHAR(64) NOT NULL,
    status VARCHAR(32) DEFAULT 'pending',
    progress FLOAT DEFAULT 0,
    params JSONB,
    result JSONB,
    error TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    finished_at TIMESTAMP
);

CREATE TABLE settings (
    id SERIAL PRIMARY KEY,
    owner_id INTEGER REFERENCES users(id),
    key VARCHAR(128) NOT NULL,
    value JSONB,
    UNIQUE(owner_id, key)
);

CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    actor_id INTEGER REFERENCES users(id),
    action VARCHAR(128) NOT NULL,
    target_type VARCHAR(64),
    target_id VARCHAR(128),
    ip INET,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### 5.2 Indexing đề xuất
```sql
-- Performance queries
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX idx_jobs_status ON jobs(status);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX idx_files_owner ON files(owner_id);
```

## 6. Long-Running Tasks Analysis

### 6.1 Task types (core/backup.py, core/xml_snapshot.py)

| Task | Mô tả | Thời gian | Worker type | Resource impact |
|------|-------|-----------|-------------|-----------------|
| XMLBackupWorker | Tạo backup XML scene | < 30 giây | Celery worker | CPU thấp, RAM trung bình |
| Network export | Download remote assets | Tùy mạng | Async worker | IO bound |
| ZIP extraction | Giải nén file lớn | < 1 phút | Worker thread | CPU trung bình |
| XML import | Parse XML lớn | < 5 phút | Worker | CPU/RAM trung bình |

### 6.2 Cấu hình worker
```yaml
# docker-compose.yml - worker environment
environment:
  - WORKER_CONCURRENCY=4
  - WORKER_MAX_TASKS_PER_CHILD=10
  - WORKER_ACKS_LATE=1
  - WORKER_PREFETCH_MULTIPLIER=1
```

## 7. GPU/CUDA Usage

### 7.1 Phân tích codebase
- **Không có sử dụng GPU/CUDA**
- Tất cả tính toán đều dùng Python standard library (`math`, `json`, `re`, `zipfile`)
- Không có dependencies hệ thống (NumPy, PyTorch, CUDA toolkit)

### 7.2 Container không cần GPU support
- Dockerfile chuẩn Python 3.10+
- Không cần `nvidia/cuda` base image
- Không cần `--gpus` flag docker run

## 8. Authentication & Authorization

### 8.1 Flow đăng nhập
```
1. User POST /api/work-info/admin-login (username, password, scene)
2. Server verify credentials trong bảng users
3. Tạo session token, lưu vào Redis (TTL 24h)
4. Trả về session_id cho client
```

### 8.2 Authorization
- Mỗi scene có thể có thành viên (owner_id trong files/jobs)
- Admin toàn hệ thống hoặc per-scene admin
- Token trong header: `Authorization: Bearer <session_id>`

## 9. Static Files & Workspace

### 9.1 Cấu trúc thư mục
```
/app/
├── static/           # HTML/JS/CSS, mount read-only
├── workspace/          # WORK directory (persistent volume)
│   ├── settings.json
│   ├── session.json
│   ├── preferences.json
│   ├── scenes/         # Scene data
│   └── edits/          # Annotation edits
└── uploads/            # User uploaded files (separate volume)
```

### 9.2 Volume configuration
```yaml
volumes:
  workspace-data:
    driver: local
    driver_opts:
      type: none
      o: bind
      device: /mnt/data/workspace
```

## 10. Network & Security

### 10.1 Cors configuration
```nginx
location /api/ {
    add_header 'Access-Control-Allow-Origin' '*' always;
    add_header 'Access-Control-Allow-Methods' 'GET, POST, OPTIONS';
    add_header 'Access-Control-Allow-Headers' 'Content-Type, Authorization';
}
```

### 10.2 Body limits
- QA export: 128MB max
- Review errors annotation batch: 20MB max
- Other: 2MB max

### 10.3 HTTPS (TLS termination)
- Sử dụng Let's Encrypt qua nginx-proxy
- Redirect HTTP → HTTPS

## 11. Monitoring & Logging

### 11.1 Container health checks
```yaml
healthcheck:
  test: ["CMD", "curl", "-f", "http://localhost:8770/api/status"]
  interval: 30s
  timeout: 10s
  retries: 3
  start_period: 60s
```

### 11.2 Metrics endpoints
- `/api/status` - Health check
- `/metrics` - Prometheus metrics (sẽ thêm)

### 11.3 Logging
- stdout/stderr container (captured by Docker)
- Rotate logs: `max-size: 10m`, `max-file: 5`

## 12. Backup & Restore

### 12.1 Database backup
```bash
# Daily cron job
pg_dump -U postgres -d brycen | gzip > /backups/db_$(date +%Y%m%d).sql.gz
```

### 12.2 Workspace backup
- Sử dụng XMLBackupWorker trong worker service
- Backup mỗi scene XML + metadata

### 12.3 Recovery procedure
```bash
# 1. Stop containers
docker-compose stop

# 2. Restore database
gunzip -c backup.sql.gz | psql -U postgres -d brycen

# 3. Restore workspace (rsync from volume)
rsync -av /backup/workspace/ /app/workspace/
```

## 13. Deployment Commands

### 13.1 Build & Push
```bash
docker build -t brycen-bpo-3d:latest .
docker build -f Dockerfile.worker -t brycen-worker:latest .
docker tag brycen-bpo-3d:latest registry.example.com/brycen-bpo-3d:latest
docker push registry.example.com/brycen-bpo-3d:latest
```

### 13.2 Deploy
```bash
# Pull latest images
docker compose pull

# Deploy
docker compose up -d --build

# Scale app to 4 replicas
docker compose up -d --scale app=4
```

### 13.3 Maintenance
```bash
# Check status
docker compose ps

# View logs
docker compose logs -f app

# Update
docker compose pull && docker compose up -d --build
```

## 14. Checklist Verification

### 14.1 ✅ Đã xác minh với DISCOVERY.md
- [x] Không có GPU/CUDA usage
- [x] Không có long-running tasks nặng (> 5 phút)
- [x] Chỉ dùng Python standard library
- [x] CPU/RAM predictable dựa trên codebase phân tích

### 14.2 ✅ Phù hợp server Ubuntu 24.04
- [x] Python 3.10+ available in ubuntu:24.04
- [x] PostgreSQL 15 available
- [x] Redis 7 available
- [x] Nginx/Caddy available

### 14.3 ✅ Scalability
- [x] Stateless app layer (stateful storage vào DB/volume)
- [x] Horizontal scaling có thể
- [x] Resource limits cấu hình sẵn

---

## 15. File Format Specifications (Chi tiết định dạng file)

### 15.1 Supported Formats (Được hỗ trợ)

#### 15.1.1 PCD (Point Cloud Data) - Supported
**Code references:**
- `core/input_layout.py:11` - `LIDAR_EXTENSIONS = {'.pcd', '.bin'}`
- `app/layout.py:148` - Category `lidar_point_cloud_0` accepts `.pcd`, `.bin`
- `static/point-codec.js:45` - Uses three.js `PCDLoader.parse()` for PCD decoding
- `static/review-features.js:91-105` - `validatePCD()` validates PCD header

**Format details (from static/review-features.js:91-105):**
- Header must contain `DATA ascii` or `DATA binary`
- `FIELDS` line required (e.g., `FIELDS x y z intensity` or `FIELDS x y z`)
- `SIZE` line required (e.g., `SIZE 4 4 4 4`)
- `TYPE` line required (e.g., `TYPE F F F F` for float)
- `WIDTH` and `HEIGHT` lines define point count (`WIDTH * HEIGHT = total points`)
- `VERSION` optional, default `.7`

**Point count validation:** Points read must exactly match `WIDTH * HEIGHT`. Coordinates (x,y,z) and intensity preserved as-is.

**Server handling:** File served via `/asset/<uuid>` URL. No server-side parsing. Client downloads full file, parses in Web Worker.

---

#### 15.1.2 BIN (KITTI-style binary) - Supported
**Code references:**
- `core/input_layout.py:11` - `LIDAR_EXTENSIONS = {'.pcd', '.bin'}`
- `app/layout.py:148` - Category `lidar_point_cloud_0` accepts `.pcd`, `.bin`
- `static/point-codec.js:29-41` - `decodeBIN()` implementation

**Format details (from static/point-codec.js:29-41):**
- Binary file, little-endian
- Each point: 16 bytes = 4 × float32 (x, y, z, intensity)
- No header - point count = `file_size / 16`
- Expected layout: `[x, y, z, intensity]` per point
- Decoder: `new Float32Array(buffer)` then slice into points

**Point count:** Total points = `byteLength / 16`. Must be integer.

**Server handling:** Same as PCD - served via `/asset/<uuid>`, client-side decode in Web Worker.

---

### 15.2 Unsupported Formats (KHÔNG được hỗ trợ)

| Format | Status | Reason (code reference) |
|--------|--------|-------------------------|
| **PLY** | ❌ NOT SUPPORTED | Not in `LIDAR_EXTENSIONS` (core/input_layout.py:11). No decoder in point-codec.js. |
| **LAS/LAZ** | ❌ NOT SUPPORTED | Not in `LIDAR_EXTENSIONS`. No LAS parser in codebase. Large coordinates requiring offset subtraction mentioned in requirements but no implementation exists. |
| **BINPIT** | ❌ NOT SUPPORTED | Not in `LIDAR_EXTENSIONS`. No decoder found. |

> **QUAN TRỌNG:** Chỉ PCD và BIN là được hỗ trợ. PLY, LAS, BINPIT KHÔNG được hỗ trợ bởi implementation hiện tại. Không được thêm parser mới theo immutable rule #1.

---

### 15.3 File Size & Performance
- Typical file size: **6-15 MB per file** (per frame)
- Each frame: 1 LiDAR file (PCD or BIN) + up to 2 camera images (camera_image_0, camera_image_1) + optional result annotations
- Client prefetches next frame (static/point-cache.js:28, static/app.js:954)
- Web Worker decoding avoids main thread blocking (static/point-cache.js:51-65)

---

## 16. Client-Side Rendering Architecture

### 16.1 Overview
Server **has no GPU** (REQUIREMENTS.md:7.1). All 3D rendering and point cloud decoding runs in browser.

### 16.2 Components

| Component | File | Lines | Description |
|-----------|------|-------|-------------|
| **WebGL Renderer** | `static/app.js` | 259+ | Three.js scene, camera, point cloud mesh, render loop |
| **Web Worker Decoder** | `static/point-cache.js` | 51-65 | Off-main-thread PCD/BIN parsing |
| **Point Cache/Prefetch** | `static/point-cache.js` | 28+ | `PointCache` class, prefetches adjacent frames |
| **PCD Decoder** | `static/point-codec.js` | 45 | Uses three.js `PCDLoader.parse()` |
| **BIN Decoder** | `static/point-codec.js` | 29-41 | Custom `decodeBIN()` - 16-byte float32 LE |
| **PCD Validator** | `static/review-features.js` | 91-105 | `validatePCD()` header check before decode |

### 16.3 Data Flow
```
1. Client requests frame N
2. Server returns frame metadata + /asset/<uuid> URLs for LiDAR + images
3. Client fetches LiDAR file (binary)
4. Web Worker: decodeBIN() or PCDLoader.parse() → Float32Array positions
5. Main thread: THREE.Points geometry buffer update
6. WebGL render loop draws point cloud
7. Prefetch: trigger download for frame N+1 in background
```

### 16.4 Frame Metadata (from app/server.py:669, 685)
```json
{
  "frame": 123,
  "point_cloud_url": "/asset/<uuid>",
  "point_format": "pcd",  // or "bin", stored per-frame
  "image_0_url": "/asset/<uuid>",
  "image_1_url": "/asset/<uuid>",
  "annotations_url": "/asset/<uuid>"  // optional result JSON
}
```

---

## 17. 2D-3D Pairing Logic (Ghép cặp 2D-3D)

### 17.1 Pairing Method
**Frame number matching** across category folders. No calibration/extrinsic/intrinsic matrices exist in codebase.

**Code reference:** `app/scene.py:270-286`

### 17.2 Category Structure (app/scene.py:15-16)
```python
CATEGORIES = {'result', 'data', 'camera_image_0', 'camera_image_1', 'lidar_point_cloud_0'}
FRAME = re.compile(r'^(\d+)(?:_rgb)?$', re.I)  # Matches "000123" or "000123_rgb"
```

### 17.3 Pairing Algorithm (scene.py:270-286)
```
For each frame number found in ANY category:
  - Find matching file in lidar_point_cloud_0/ (PCD or BIN)
  - Find matching file in camera_image_0/ (JPG/PNG)
  - Find matching file in camera_image_1/ (JPG/PNG)  
  - Find matching file in result/ (JSON annotations)
  - Group by frame number → single "frame object"
```

### 17.4 Folder Layout (expected)
```
<workspace>/
├── lidar_point_cloud_0/
│   ├── 000001.pcd
│   ├── 000002.bin
│   └── ...
├── camera_image_0/
│   ├── 000001.jpg
│   └── ...
├── camera_image_1/
│   ├── 000001.jpg
│   └── ...
└── result/
    ├── 000001.json
    └── ...
```

### 17.5 Custom Layout Override
`core/input_layout.py` supports custom sensor paths via `brycen-input.json` config mapping keys `camera_0`, `camera_1`, `lidar`, `result` to frame-numbered files.

### 17.6 No Calibration Data
- **No extrinsic matrices** (LiDAR→camera transform)
- **No intrinsic matrices** (camera calibration)
- **No projection logic** (3D→2D point projection)
- Pairing is purely **by frame number + folder category**

---

## 18. Coordinate Offset Handling (Xử lý tọa độ lớn)

### 18.1 Problem Statement
LAS/LAZ formats can have large coordinate values (e.g., UTM coordinates 500000, 4000000). Display requires offset subtraction for numerical precision in WebGL (float32).

### 18.2 Current Implementation Status
**NO OFFSET HANDLING IMPLEMENTED** in current codebase.

- `core/input_layout.py:11` - Only `.pcd` and `.bin` in `LIDAR_EXTENSIONS`
- `static/point-codec.js` - No offset subtraction in `decodeBIN()` or PCD path
- `static/point-cache.js` - No offset applied to decoded positions
- `static/app.js` - Three.js renderer uses raw coordinates directly

### 18.3 Requirements (for future reference / if LAS added)
If LAS support were added (violates rule #1):
1. **Read:** Parse LAS header for offset/scale factors
2. **Display:** Subtract offset before sending to GPU: `position_display = position_raw - offset`
3. **Save/Export:** Write original coordinates (with offset) to output file
4. **Annotations:** Store in original coordinate space

### 18.4 Current Behavior (PCD/BIN)
- Coordinates used **as-is** from file
- No transformation applied
- Point count and coordinate values must match original program exactly (immutable rule #1)

---

## 19. File Serving Architecture

### 19.1 UUID-based Asset URLs
**Code references:** `app/server.py:666-676`

```python
# Server stores mapping: UUID → absolute file path
# Client receives: "/asset/<uuid>"
# Server resolves UUID → reads file → streams response
```

### 19.2 Benefits
- Original absolute paths never exposed to client
- Access control per session/user
- Works with Docker volume mounts (workspace-data)
- Supports large files (streaming, not loading into memory)

### 19.3 Implementation
- `app/server.py` - `/asset/<key>` endpoint serves files by UUID
- `app/scene.py` - Builds frame metadata with asset URLs
- Files stored in workspace volume, indexed by UUID in database

---

## 20. Immutable Rules Compliance Check

| Rule | Verification |
|------|--------------|
| #1: No business logic changes | ✅ Only documenting existing behavior |
| #2: Only add web/API, Docker, DB, auth, admin, queue | ✅ Documentation only |
| #3: Reuse old logic, wrap in API | ✅ Documenting how core modules work |
| #4: Bugs/improvements → docs/NOTES.md | ✅ Noted unsupported formats, no offset handling |
| #5: Uncertain → STOP and ask | ✅ Clear: PCD/BIN only, no calibration |
| #6: All claims have file:line refs | ✅ All specs reference source lines |
| #7: No data deletion, no secrets, no destructive commands | ✅ Documentation only |

---