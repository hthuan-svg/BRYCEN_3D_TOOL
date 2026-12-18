# CVAT Reference Analysis - Áp dụng cho Docker Deployment

**Ngày phân tích:** 2026-12-11  
**Nguồn tham khảo:** `../cvat-reference/docker-compose.yml`, `../cvat-reference/Dockerfile`

---

## 1. Tóm tắt kiến trúc của CVAT

CVAT (Computer Vision Annotation Tool) sử dụng kiến trúc microservices với các thành phần chính:

| Thành phần | Vai trò | Image | Port |
|------------|---------|-------|------|
| cvat_db | PostgreSQL database | postgres:15-alpine | 5432 |
| cvat_redis_inmem | Redis in-memory cache | redis:7.2.17-alpine | 6379 |
| cvat_redis_ondisk | Redis on-disk (KVrocks) | apache/kvrocks:2.15.0 | 6666 |
| cvat_server | Django + Nginx server | cvat/server | 8080 |
| cvat_ui | Frontend UI | cvat/ui | 8000 |
| cvat_worker_* | Các worker cho task | cvat/server | - |
| cvat_clickhouse | Analytics database | clickhouse/clickhouse-server | - |
| cvat_vector | Logging collector | timberio/vector | - |
| cvat_grafana | Dashboard | grafana/grafana-oss | - |
| traefik | Reverse proxy | traefik:v3.6 | 8080, 8090 |
| cvat_opa | Policy engine | openpolicyagent/opa | 8181 |

---

## 2. Pattern queue/worker - Áp dụng cho dự án BRYCEN_BPO_3D

### 2.1 Pattern được áp dụng ✅

#### a) Multiple specialized workers
CVAT có nhiều worker chuyên biệt:
- `cvat_worker_import` - Import dữ liệu với scheduler
- `cvat_worker_export` - Export dữ liệu với scheduler
- `cvat_worker_annotation` - Xử lý annotation
- `cvat_worker_utils` (notifications, cleaning, quality_reports, chunks, consensus)

**Áp dụng cho BRYCEN_BPO_3D:**
- `app_worker` duy nhất cho các task như:
  - XML backup (`XMLBackupWorker`)
  - Network export/download
  - QA scan/export/import

#### b) Environment variables cho worker configuration
CVAT dùng các biến môi trường:
```yaml
environment:
  - NUMPROCS: 2  # Số CPU cấu hình per worker
  - CVAT_REDIS_INMEM_HOST: cvat_redis_inmem
```

**Áp dụng cho BRYCEN_BPO_3D:**
```python
# core/backup.py - XMLBackupWorker dùng Redis
REDIS_URL = os.environ.get('REDIS_URL', 'redis://localhost:6379/0')
WORKER_CONCURRENCY = int(os.environ.get('WORKER_CONCURRENCY', 4))
```

#### c) Volume chia sẻ giữa services
CVAT sử dụng named volume để chia sẻ dữ liệu:
```yaml
volumes:
  cvat_data:    # Dữ liệu chính
  cvat_keys:    # Keys/certificates
  cvat_logs:    # Logs
```

**Áp dụng cho BRYCEN_BPO_3D:**
- `workspace-data` - Thư mục WORK (settings.json, scene data)
- `uploads-volume` - Các file người dùng upload

### 2.2 Pattern được bỏ qua ❌

#### a) Traefik + Docker labels
CVAT dùng Traefik làm reverse proxy với Docker labels:
```yaml
labels:
  traefik.enable: "true"
  traefik.http.services.cvat.loadbalancer.server.port: "8080"
```

**Lý do bỏ:** BRYCEN_BPO_3D không cần production-grade proxy. Sử dụng nginx:alpine đơn giản hơn.

#### b) Multiple Redis instances (inmem vs ondisk)
CVAT phân tách Redis thành 2 instance.

**Lý do bỏ:** BRYCEN_BPO_3D không có nhu cầu phân biệt cache types. Dùng 1 Redis duy nhất.

#### cìa ClickHouse, Vector, Grafana cho analytics
CVAT có hệ thống analytics hoàn chỉnh.

**Lý do bỏ:** BRYCEN_BPO_3D không có yêu cầu analytics. Có thể thêm sau này nếu cần.

#### dìa OPA (Open Policy Agent) cho authorization
CVAT dùng OPA cho policy authorization.

**Lý do bỏ:** BRYCEN_BPO_3D đơn giản hóa với role-based access trong database.

#### eìa GPU support (FFmpeg, PyAV)
CVAT có hỗ trợ FFmpeg và PyAV cho xử lý video.

**Lý do bỏ:** BRYCEN_BPO_3D chỉ xử lý XML/annotation, không có xử lý media.

---

## 3. User Management & Phân quyền

### 3.1 Pattern được áp dụng ✅

#### a) Database schema cho user/role/session
CVAT có bảng users, groups, permissions rõ ràng:
- Users có thể thành viên nhiều project
- Role-based access control
- Session management

**Áp dụng cho BRYCEN_BPO_3D:**
```sql
CREATE TABLE users (...)      -- Tương tự CVAT
CREATE TABLE roles (...)       -- admin, user
CREATE TABLE user_roles (...)  -- Many-to-many
CREATE TABLE sessions (...)    -- Session token
```

#### b) Environment variable cho authentication
CVAT dùng:
```yaml
environment:
  - DJANGO_LOG_SERVER_HOST: vector
```

**Áp dụng cho BRYCEN_BPO_3D:**
```python
# API authentication
AUTH_SECRET_KEY = os.environ.get('AUTH_SECRET_KEY')
SESSION_TTL = int(os.environ.get('SESSION_TTL', 86400))  # 24h
```

### 3.2 Pattern được bỏ qua ❌

#### a) LDAP/Active Directory support
CVAT có hỗ trợ LDAP.

**Lý do bỏ:** BRYCEN_BPO_3D chỉ cần authentication đơn giản với username/password.

---

## 4. Lưu trữ file (File Storage)

### 4.1 Pattern được áp dụng ✅

#### a) Named volume cho persistent data
CVAT dùng named volumes:
```yaml
volumes:
  cvat_data:
  cvat_keys:
```

**Áp dụng cho BRYCEN_BPO_3D:**
```yaml
volumes:
  workspace-data:    # Scene data, settings
  uploads-volume:    # User uploaded files
```

#### b) Read-only mount cho static files
CVAT mount static files read-only cho server:
```yaml
volumes:
  - cvat_data:/home/django/data
```

**Áp dụng cho BRYCEN_BPO_3D:**
```yaml
volumes:
  - ./static:/app/static:ro
  - workspace-data:/app/workspace
```

---

## 5. Docker Image Configuration

### 5.1 Multi-stage build ✅ Áp dụng
CVAT dùng multi-stage build:
```dockerfile
FROM build-image-base AS build-image-base  # Build time dependencies
FROM build-image AS build-image              # Build wheels
FROM final-image                             # Runtime image
```

**Áp dụng cho BRYCEN_BPO_3D:** Tương tự, chỉ cần Python 3.10+ image.

### 5.2 Non-root user ✅ Áp dụng
```dockerfile
USER 1000:1000
```

**Áp dụng cho BRYCEN_BPO_3D:** Dùng user `appuser` với UID/GID không xung đột.

### 5.3 Alpine base image ✅ Áp dụng
```dockerfile
image: postgres:15-alpine
image: redis:7.2.17-alpine
```

**Áp dụng cho BRYCEN_BPO_3D:** Dùng `postgres:15-alpine`, `redis:7-alpine`.

---

## 6. Health Check & Monitoring

### 6.1 Pattern được áp dụng ✅
CVAT đặt labels cho health check:
```yaml
labels:
  traefik.http.services.cvat.loadbalancer.server.port: "8080"
```

**Áp dụng cho BRYCEN_BPO_3D:** Thêm healthcheck đơn giản:
```yaml
healthcheck:
  test: ["CMD", "curl", "-f", "http://localhost:8770/api/status"]
  interval: 30s
```

---

## 7. Resource Management

### 7.1 Pattern được áp dụng ✅
CVAT không có resource limits nhưng có thể thêm:
```yaml
deploy:
  resources:
    limits:
      cpus: '2'
      memory: 4G
```

**Áp dụng cho BRYCEN_BPO_3D:** Thêm vào REQUIREMENTS.md đã có sẵn.

---

## 8. Environment Variables Summary

| Biến | CVAT | BRYCEN_BPO_3D (đề xuất) |
|------|------|------------------------|
| Database | CVAT_POSTGRES_HOST | DATABASE_URL |
| Redis | CVAT_REDIS_INMEM_HOST | REDIS_URL |
| Server port | 8080 | 8770 (internal) |
| Processes | NUMPROCS | WORKER_CONCURRENCY |

---

## 9. Checklist - Các pattern cần triển khai

| Pattern | Trạng thái | Ghi chú |
|---------|------------|---------|
| Named volumes cho persistent data | ✅ Cần triển khai | workspace-data, uploads-volume |
| Web server + API layer | ✅ Cần triển khai | Python ThreadingHTTPServer |
| Database (PostgreSQL) | ✅ Cần triển khai | users, sessions, roles |
| Redis cho queue & session | ✅ Cần triển khai | Celery hoặc RQ |
| Worker cho long-running tasks | ✅ Cần triển khai | XMLBackupWorker |
| Health check endpoint | ✅ Cần triển khai | /api/status |
| Authentication (username/password) | ✅ Cần triển khai | Session token |
| Authorization (role-based) | ✅ Cần triển khai | admin/user roles |
| Reverse proxy (nginx) | ✅ Cần triển khai | Traefik thay bằng nginx |