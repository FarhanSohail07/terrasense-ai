"""Application settings and status endpoints."""

from fastapi import APIRouter

from app.config import settings
from app.database.connection import get_db
from app.schemas.fire import SettingsStatusOut, UpdateSettingsRequest
from app.services.firms_service import get_effective_firms_key, set_firms_key

router = APIRouter(prefix="/api/settings", tags=["Settings"])


def _mask_key(key: str) -> str | None:
    if not key:
        return None
    if len(key) <= 8:
        return "*" * len(key)
    return f"{key[:4]}{'*' * (len(key) - 8)}{key[-4:]}"


@router.get("", response_model=SettingsStatusOut)
def get_settings_status():
    """Return current Phase 1 system status and API configuration."""
    with get_db() as conn:
        obs_count = conn.execute("SELECT COUNT(*) FROM fire_observations").fetchone()[0]
        imp_count = conn.execute("SELECT COUNT(*) FROM dataset_imports").fetchone()[0]

    key = get_effective_firms_key()
    return SettingsStatusOut(
        app_name=settings.app_name,
        app_env=settings.app_env,
        database_path=str(settings.resolved_db_path),
        total_observations=obs_count,
        total_imports=imp_count,
        firms_api_configured=bool(key),
        firms_api_key_masked=_mask_key(key),
        sample_data_available=settings.resolved_sample_path.exists(),
    )


@router.put("", response_model=SettingsStatusOut)
def update_settings(payload: UpdateSettingsRequest):
    """Update runtime settings such as NASA FIRMS API key."""
    if payload.firms_map_key is not None:
        set_firms_key(payload.firms_map_key)
    return get_settings_status()
