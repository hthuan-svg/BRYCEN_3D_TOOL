"""FastAPI application entry point."""
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from server.config import settings
from server.routers import admin, auth, platform


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    print(f"Starting {settings.PROJECT_NAME} in {settings.ENVIRONMENT} mode")
    yield
    # Shutdown
    print(f"Shutting down {settings.PROJECT_NAME}")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="BRYCEN BPO 3D - 3D Annotation & Review Platform",
    lifespan=lifespan,
)

# CORS: same-origin deployment (nginx proxies browser traffic, nginx.conf:137-142
# already answers preflights). No cross-origin permission is emitted unless the
# BRYCEN_BPO3D_ALLOWED_ORIGINS allowlist is set (same env var as the legacy
# origin gate, app/server.py:951-958).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Error bodies follow the legacy contract: {"error": ...}. FastAPI's default is
# {"detail": ...}; the tool client reads result?.error (static/auth.js:55) and
# legacy answers {'error': ...} everywhere (app/server.py:996-993 json() wrapper,
# 894-896 auth-required body).
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    if isinstance(exc.detail, dict):
        body = dict(exc.detail)
    else:
        body = {"error": str(exc.detail)}
    return JSONResponse(status_code=exc.status_code, content=body, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def request_validation_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(status_code=400, content={"error": "Dữ liệu yêu cầu không hợp lệ"})


# Include routers
app.include_router(auth.router)
app.include_router(platform.router)
app.include_router(admin.router)


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": "1.0.0",
        "environment": settings.ENVIRONMENT,
    }


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "service": settings.PROJECT_NAME,
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health",
    }


# Platform UI (Track B, decision A1): static files ship inside the image and are
# served by FastAPI, so nginx needs no extra volume mount.
PLATFORM_STATIC_DIR = Path(__file__).parent / "platform_static"
app.mount(
    "/platform",
    StaticFiles(directory=str(PLATFORM_STATIC_DIR), html=True),
    name="platform",
)
