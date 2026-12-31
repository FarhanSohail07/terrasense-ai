"""SQLite schema initialization for TerraSense AI Phase 1."""

import sqlite3
from pathlib import Path

from app.database.connection import get_db

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS data_source_metadata (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_name TEXT NOT NULL UNIQUE,
    source_type TEXT NOT NULL,
    provider TEXT NOT NULL,
    description TEXT,
    documentation_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dataset_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dataset_name TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_format TEXT NOT NULL,
    source_id INTEGER REFERENCES data_source_metadata(id) ON DELETE SET NULL,
    total_rows INTEGER NOT NULL DEFAULT 0,
    valid_rows INTEGER NOT NULL DEFAULT 0,
    inserted_rows INTEGER NOT NULL DEFAULT 0,
    duplicate_rows INTEGER NOT NULL DEFAULT 0,
    rejected_rows INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    imported_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fire_observations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    observation_hash TEXT NOT NULL UNIQUE,
    dataset_import_id INTEGER REFERENCES dataset_imports(id) ON DELETE SET NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    acq_date TEXT NOT NULL,
    acq_time TEXT,
    satellite TEXT,
    instrument TEXT,
    confidence REAL,
    confidence_label TEXT,
    brightness REAL,
    bright_t31 REAL,
    frp REAL,
    daynight TEXT,
    region TEXT,
    raw_source TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_fire_acq_date ON fire_observations(acq_date);
CREATE INDEX IF NOT EXISTS idx_fire_confidence ON fire_observations(confidence);
CREATE INDEX IF NOT EXISTS idx_fire_satellite ON fire_observations(satellite);
CREATE INDEX IF NOT EXISTS idx_fire_daynight ON fire_observations(daynight);
CREATE INDEX IF NOT EXISTS idx_fire_region ON fire_observations(region);
CREATE INDEX IF NOT EXISTS idx_fire_lat_lon ON fire_observations(latitude, longitude);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    google_sub TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    picture TEXT,
    last_login_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""


def init_database(db_path: Path | None = None) -> None:
    """Create all Phase 1 tables and seed default data source metadata."""
    with get_db(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        _seed_data_sources(conn)


def _seed_data_sources(conn: sqlite3.Connection) -> None:
    sources = [
        (
            "NASA FIRMS Bundled Sample",
            "bundled_sample",
            "NASA FIRMS (Curated Representative Sample)",
            "Offline representative sample formatted to NASA FIRMS VIIRS/MODIS active fire schema for demonstration.",
            "https://firms.modaps.eosdis.nasa.gov/",
        ),
        (
            "User CSV Upload",
            "csv_upload",
            "User Uploaded Dataset",
            "Satellite fire hotspot observations imported from a user-provided CSV file.",
            None,
        ),
        (
            "User GeoJSON Upload",
            "geojson_upload",
            "User Uploaded Dataset",
            "Satellite fire hotspot observations imported from a user-provided GeoJSON FeatureCollection.",
            None,
        ),
        (
            "NASA FIRMS Live API",
            "api_firms",
            "NASA FIRMS",
            "Live active fire detections retrieved via NASA FIRMS Area API.",
            "https://firms.modaps.eosdis.nasa.gov/api/area/",
        ),
    ]
    conn.executemany(
        """
        INSERT OR IGNORE INTO data_source_metadata
            (source_name, source_type, provider, description, documentation_url)
        VALUES (?, ?, ?, ?, ?)
        """,
        sources,
    )
