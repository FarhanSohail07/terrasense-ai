"""Optional NASA FIRMS live API integration with offline fallback."""

import httpx

from app.config import settings
from app.data_processing.ingestion import IngestionResult, ingest_file_bytes
from app.database.connection import get_db

FIRMS_AREA_URL = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"


def get_effective_firms_key() -> str:
    """Return FIRMS API key from database app_settings override or .env configuration."""
    try:
        with get_db() as conn:
            row = conn.execute(
                "SELECT value FROM app_settings WHERE key = 'firms_map_key'"
            ).fetchone()
            if row and row["value"].strip():
                return row["value"].strip()
    except Exception:
        pass
    return (settings.firms_map_key or "").strip()


def set_firms_key(new_key: str) -> None:
    """Persist FIRMS API key in SQLite app_settings."""
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO app_settings (key, value, updated_at)
            VALUES ('firms_map_key', ?, datetime('now'))
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
            """,
            (new_key.strip(),),
        )


def fetch_firms_csv(source: str = "VIIRS_SNPP_NRT", area: str = "world", day_range: int = 1) -> IngestionResult:
    """Fetch active fire CSV from NASA FIRMS Area API and run ingestion."""
    api_key = get_effective_firms_key()
    if not api_key:
        raise ValueError(
            "NASA FIRMS API key is not configured. Add FIRMS_MAP_KEY in .env or Settings, "
            "or use the bundled sample dataset / CSV & GeoJSON upload."
        )

    url = f"{FIRMS_AREA_URL}/{api_key}/{source}/{area}/{day_range}"
    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.get(url)
            resp.raise_for_status()
    except httpx.HTTPError as exc:
        raise RuntimeError(f"Failed to reach NASA FIRMS API: {exc}") from exc

    text = resp.text.strip()
    if text.lower().startswith("invalid"):
        raise ValueError(f"NASA FIRMS API rejected request: {text}")

    return ingest_file_bytes(
        content=resp.content,
        file_name=f"firms_{source}_{area}_{day_range}d.csv",
        raw_source=f"NASA FIRMS Live API ({source})",
    )
