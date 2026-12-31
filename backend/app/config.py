"""Application configuration loaded from environment variables and .env file."""

from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve TerraSenseAI root directory (two levels up from backend/app/config.py)
PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Centralized configuration for TerraSense AI backend."""

    app_name: str = "TerraSense AI"
    app_env: str = "development"
    log_level: str = "INFO"

    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    database_path: str = str(PROJECT_ROOT / "data" / "terrasense.db")
    sample_data_path: str = str(PROJECT_ROOT / "data" / "sample" / "sample_nasa_firms_viirs.csv")
    uploads_dir: str = str(PROJECT_ROOT / "data" / "uploads")

    firms_map_key: str = ""

    # Google OAuth Sign-In settings
    google_client_id: str = ""
    require_google_auth: bool = False
    session_ttl_seconds: int = 60 * 60 * 24 * 7  # 7 days

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_db_path(self) -> Path:
        p = Path(self.database_path)
        return p if p.is_absolute() else (PROJECT_ROOT / p).resolve()

    @property
    def resolved_sample_path(self) -> Path:
        p = Path(self.sample_data_path)
        return p if p.is_absolute() else (PROJECT_ROOT / p).resolve()

    @property
    def resolved_uploads_dir(self) -> Path:
        p = Path(self.uploads_dir)
        return p if p.is_absolute() else (PROJECT_ROOT / p).resolve()


settings = Settings()
