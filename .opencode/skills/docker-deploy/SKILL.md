---
name: docker-deploy
description: Dùng khi viết Dockerfile, compose, proxy, backup
---
- Multi-stage, image pin phiên bản, user non-root, .dockerignore, không secret trong image.
- healthcheck + depends_on condition service_healthy; restart unless-stopped.
- Chỉ proxy publish cổng; DB/Redis nằm mạng nội bộ. Không mount docker.sock vào app.
- Dữ liệu trong named volume. Backup phải đi kèm restore đã thử.
- Kiểm tra bằng `docker compose config` và build sạch.
