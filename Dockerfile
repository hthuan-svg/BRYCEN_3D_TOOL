# Dockerfile for BRYCEN BPO 3D App
# Multi-stage build for smaller image

FROM python:3.10-slim-bookworm AS builder

# Install system dependencies for building (if needed)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Install Python dependencies in builder stage
COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# Production stage
# Bookworm (Debian 12) pinned: its main repo ships postgresql-client-15, the
# version matching the db service (postgres:15); trixie only has client 17.
FROM python:3.10-slim-bookworm

# Install runtime dependencies; postgresql-client-15 (pg_dump) comes from the
# bookworm main repo — no external pgdg repo needed.
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    curl \
    ca-certificates \
    postgresql-client-15 \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -r appuser && useradd -r -g appuser appuser

# Set working directory
WORKDIR /app

# Copy Python dependencies from builder
COPY --from=builder /install /usr/local

# Copy application code
COPY core/ ./core/
COPY app/ ./app/
COPY tests/ ./tests/
COPY docs/ ./docs/
COPY migrations/ ./migrations/
COPY deploy/ ./deploy/
COPY server/ ./server/
COPY ontology*.json ./
COPY README.md ./
COPY THIRD_PARTY_LICENSES.txt ./

# Create runtime directories, install entrypoint, and fix ownership
RUN mkdir -p /app/workspace /app/uploads /app/backups /app/static && \
    chmod +x /app/deploy/entrypoint.sh /app/deploy/backup.sh /app/deploy/restore.sh && \
    cp /app/deploy/entrypoint.sh /usr/local/bin/brycen-entrypoint && \
    chmod +x /usr/local/bin/brycen-entrypoint && \
    chown -R appuser:appuser /app

# Switch to non-root user
USER appuser

# Environment variables
ENV BRYCEN_BPO3D_PORT=8770
ENV BRYCEN_BPO3D_HOME=/app/workspace
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONPATH=/app:/app/app

# Expose port
EXPOSE 8770

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8770/api/health || exit 1

# Entry point - apply migrations, then run the server
ENTRYPOINT ["brycen-entrypoint"]