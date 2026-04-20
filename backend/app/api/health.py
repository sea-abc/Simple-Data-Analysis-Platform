from fastapi import APIRouter

from app.core.config import get_settings
from app.db.sqlite import SQLiteClient


router = APIRouter(tags=["health"])


@router.get("/health")
def healthcheck() -> dict[str, object]:
    settings = get_settings()
    db_client = SQLiteClient(settings.app_sqlite_path)
    return {
        "status": "ok",
        "app": settings.app_name,
        "database": "connected" if db_client.healthcheck() else "disconnected",
        "analytics_database": str(settings.analytics_sqlite_path),
        "model": settings.qwen_model_name,
    }
