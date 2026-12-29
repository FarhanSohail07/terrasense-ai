"""Health check endpoint."""

from fastapi import APIRouter

from app.config import settings
from app.database.connection import get_db

router = APIRouter(prefix="/api/health", tags=["Health"])


@router.get("")
def health_check():
    """Verify API and SQLite database connectivity."""
    try:
        with get_db() as conn:
            obs_count = conn.execute("SELECT COUNT(*) FROM fire_observations").fetchone()[0]
        return {
            "status": "healthy",
            "app_name": settings.app_name,
            "database": "connected",
            "observations_count": obs_count,
        }
    except Exception as exc:
        return {
            "status": "degraded",
            "app_name": settings.app_name,
            "database": f"error: {exc}",
        }
