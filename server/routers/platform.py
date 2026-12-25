"""Platform management API (Track B).

Bước 1.2 chỉ cung cấp shell định tuyến (health probe) để kiểm chứng nginx tách
route sang platform-api. Các endpoint quản trị thật (Projects, Tasks, Jobs,
Models, Analytics) thuộc các bước sau theo docs/ARCHITECTURE.md §6.3.
"""
from fastapi import APIRouter

router = APIRouter(prefix="/api/platform", tags=["platform"])


@router.get("/health")
async def platform_health():
    """Health probe used to verify the nginx routing split (G1.2)."""
    return {"status": "ok", "service": "platform-api"}
