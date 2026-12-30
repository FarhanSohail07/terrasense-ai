"""Core database query, filtering, statistics, and dataset import services."""

import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.config import settings
from app.data_processing.ingestion import IngestionResult, ingest_file_bytes
from app.database.connection import get_db
from app.utils.geo import get_region_bounds

ALLOWED_SORT_COLUMNS = {
    "id": "id",
    "latitude": "latitude",
    "longitude": "longitude",
    "acq_date": "acq_date",
    "acq_time": "acq_time",
    "confidence": "confidence",
    "satellite": "satellite",
    "brightness": "brightness",
    "frp": "frp",
    "daynight": "daynight",
    "region": "region",
}


def _build_filter_clause(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_confidence: Optional[float] = None,
    satellite: Optional[str] = None,
    daynight: Optional[str] = None,
    region: Optional[str] = None,
    search: Optional[str] = None,
    bbox: Optional[Tuple[float, float, float, float]] = None,
) -> Tuple[str, List[Any]]:
    """Build SQL WHERE clause and parameter list for observation queries."""
    conditions: List[str] = []
    params: List[Any] = []

    if start_date:
        conditions.append("acq_date >= ?")
        params.append(start_date)
    if end_date:
        conditions.append("acq_date <= ?")
        params.append(end_date)
    if min_confidence is not None:
        conditions.append("confidence IS NOT NULL AND confidence >= ?")
        params.append(min_confidence)
    if satellite and satellite.lower() != "all":
        conditions.append("UPPER(satellite) = UPPER(?)")
        params.append(satellite)
    if daynight and daynight.upper() in {"D", "N"}:
        conditions.append("UPPER(daynight) = UPPER(?)")
        params.append(daynight.upper())
    if region and region.lower() != "all":
        bounds = get_region_bounds(region)
        if bounds:
            min_lat, max_lat, min_lon, max_lon = bounds
            conditions.append(
                "(region = ? OR (latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?))"
            )
            params.extend([region, min_lat, max_lat, min_lon, max_lon])
        else:
            conditions.append("region = ?")
            params.append(region)
    if bbox:
        min_lat, max_lat, min_lon, max_lon = bbox
        conditions.append("latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?")
        params.extend([min_lat, max_lat, min_lon, max_lon])
    if search and search.strip():
        q = f"%{search.strip()}%"
        conditions.append(
            "(CAST(id AS TEXT) LIKE ? OR satellite LIKE ? OR instrument LIKE ? OR region LIKE ? OR acq_date LIKE ?)"
        )
        params.extend([q, q, q, q, q])

    where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    return where_sql, params


def store_ingestion_result(
    result: IngestionResult,
    dataset_name: str,
    source_type: str,
    notes: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Persist an IngestionResult into dataset_imports and fire_observations without overwriting existing records."""
    with get_db(db_path) as conn:
        source_row = conn.execute(
            "SELECT id, source_name, provider FROM data_source_metadata WHERE source_type = ?",
            (source_type,),
        ).fetchone()
        source_id = source_row["id"] if source_row else None

        cur = conn.execute(
            """
            INSERT INTO dataset_imports
                (dataset_name, file_name, file_format, source_id, total_rows, valid_rows,
                 inserted_rows, duplicate_rows, rejected_rows, notes)
            VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
            """,
            (
                dataset_name,
                result.file_name,
                result.file_format,
                source_id,
                result.total_rows,
                result.valid_rows,
                result.rejected_rows,
                notes,
            ),
        )
        import_id = cur.lastrowid

        inserted_rows = 0
        duplicate_rows = 0

        for rec in result.records:
            insert_cur = conn.execute(
                """
                INSERT OR IGNORE INTO fire_observations
                    (observation_hash, dataset_import_id, latitude, longitude, acq_date, acq_time,
                     satellite, instrument, confidence, confidence_label, brightness, bright_t31,
                     frp, daynight, region, raw_source)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rec["observation_hash"],
                    import_id,
                    rec["latitude"],
                    rec["longitude"],
                    rec["acq_date"],
                    rec["acq_time"],
                    rec["satellite"],
                    rec["instrument"],
                    rec["confidence"],
                    rec["confidence_label"],
                    rec["brightness"],
                    rec["bright_t31"],
                    rec["frp"],
                    rec["daynight"],
                    rec["region"],
                    rec["raw_source"],
                ),
            )
            if insert_cur.rowcount > 0:
                inserted_rows += 1
            else:
                duplicate_rows += 1

        conn.execute(
            """
            UPDATE dataset_imports
            SET inserted_rows = ?, duplicate_rows = ?
            WHERE id = ?
            """,
            (inserted_rows, duplicate_rows, import_id),
        )

        import_row = conn.execute(
            """
            SELECT di.*, dsm.source_name, dsm.provider
            FROM dataset_imports di
            LEFT JOIN data_source_metadata dsm ON di.source_id = dsm.id
            WHERE di.id = ?
            """,
            (import_id,),
        ).fetchone()
        return dict(import_row)


def seed_bundled_sample_if_empty(db_path: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    """Load the bundled NASA FIRMS sample dataset if fire_observations is currently empty."""
    with get_db(db_path) as conn:
        count = conn.execute("SELECT COUNT(*) FROM fire_observations").fetchone()[0]
        if count > 0:
            return None

    sample_path = settings.resolved_sample_path
    if not sample_path.exists():
        return None

    content = sample_path.read_bytes()
    result = ingest_file_bytes(
        content=content,
        file_name=sample_path.name,
        raw_source="NASA FIRMS Bundled Sample",
    )
    return store_ingestion_result(
        result=result,
        dataset_name="NASA FIRMS Representative Sample (Bundled)",
        source_type="bundled_sample",
        notes="Automatically loaded representative sample dataset for offline demonstration.",
        db_path=db_path,
    )


def get_observations(
    page: int = 1,
    page_size: int = 25,
    sort_by: str = "acq_date",
    sort_order: str = "desc",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_confidence: Optional[float] = None,
    satellite: Optional[str] = None,
    daynight: Optional[str] = None,
    region: Optional[str] = None,
    search: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Return paginated, sorted, and filtered fire observations."""
    where_sql, params = _build_filter_clause(
        start_date=start_date,
        end_date=end_date,
        min_confidence=min_confidence,
        satellite=satellite,
        daynight=daynight,
        region=region,
        search=search,
    )

    sort_col = ALLOWED_SORT_COLUMNS.get(sort_by, "acq_date")
    order_dir = "ASC" if sort_order.lower() == "asc" else "DESC"
    offset = (page - 1) * page_size

    with get_db(db_path) as conn:
        total = conn.execute(
            f"SELECT COUNT(*) FROM fire_observations {where_sql}",
            params,
        ).fetchone()[0]

        rows = conn.execute(
            f"""
            SELECT * FROM fire_observations
            {where_sql}
            ORDER BY {sort_col} {order_dir}, id DESC
            LIMIT ? OFFSET ?
            """,
            [*params, page_size, offset],
        ).fetchall()

    total_pages = max(1, (total + page_size - 1) // page_size)
    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_map_points(
    limit: int = 2000,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_confidence: Optional[float] = None,
    satellite: Optional[str] = None,
    daynight: Optional[str] = None,
    region: Optional[str] = None,
    search: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> List[Dict[str, Any]]:
    """Return lightweight observation coordinates and attributes for map rendering."""
    where_sql, params = _build_filter_clause(
        start_date=start_date,
        end_date=end_date,
        min_confidence=min_confidence,
        satellite=satellite,
        daynight=daynight,
        region=region,
        search=search,
    )
    with get_db(db_path) as conn:
        rows = conn.execute(
            f"""
            SELECT id, latitude, longitude, acq_date, acq_time, satellite, instrument,
                   confidence, confidence_label, brightness, frp, daynight, region
            FROM fire_observations
            {where_sql}
            ORDER BY acq_date DESC, id DESC
            LIMIT ?
            """,
            [*params, limit],
        ).fetchall()
    return [dict(r) for r in rows]


def get_observation_by_id(obs_id: int, db_path: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    """Fetch a single fire observation by ID."""
    with get_db(db_path) as conn:
        row = conn.execute("SELECT * FROM fire_observations WHERE id = ?", (obs_id,)).fetchone()
    return dict(row) if row else None


def get_dashboard_stats(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_confidence: Optional[float] = None,
    satellite: Optional[str] = None,
    daynight: Optional[str] = None,
    region: Optional[str] = None,
    db_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Calculate all dashboard metrics and chart series dynamically from SQLite."""
    where_sql, params = _build_filter_clause(
        start_date=start_date,
        end_date=end_date,
        min_confidence=min_confidence,
        satellite=satellite,
        daynight=daynight,
        region=region,
    )

    with get_db(db_path) as conn:
        summary = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_observations,
                SUM(CASE WHEN confidence >= 80 THEN 1 ELSE 0 END) AS high_confidence_observations,
                COUNT(DISTINCT CASE WHEN satellite IS NOT NULL AND satellite != '' THEN satellite END) AS unique_satellites,
                COUNT(DISTINCT CASE WHEN region IS NOT NULL AND region != '' THEN region END) AS unique_regions,
                AVG(confidence) AS avg_confidence,
                AVG(frp) AS avg_frp,
                MAX(frp) AS max_frp,
                AVG(brightness) AS avg_brightness,
                MIN(acq_date) AS date_range_start,
                MAX(acq_date) AS date_range_end
            FROM fire_observations
            {where_sql}
            """,
            params,
        ).fetchone()

        avail_sats = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT satellite FROM fire_observations WHERE satellite IS NOT NULL AND satellite != '' ORDER BY satellite"
            ).fetchall()
        ]
        avail_regions = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT region FROM fire_observations WHERE region IS NOT NULL AND region != '' ORDER BY region"
            ).fetchall()
        ]

        trend_rows = conn.execute(
            f"""
            SELECT
                acq_date AS date,
                COUNT(*) AS count,
                SUM(CASE WHEN confidence >= 80 THEN 1 ELSE 0 END) AS high_confidence_count,
                AVG(frp) AS avg_frp
            FROM fire_observations
            {where_sql}
            GROUP BY acq_date
            ORDER BY acq_date ASC
            """,
            params,
        ).fetchall()

        conf_rows = conn.execute(
            f"""
            SELECT
                CASE
                    WHEN confidence IS NULL THEN 'Unknown'
                    WHEN confidence >= 80 THEN 'High (80-100%)'
                    WHEN confidence >= 50 THEN 'Nominal (50-79%)'
                    ELSE 'Low (<50%)'
                END AS label,
                COUNT(*) AS count
            FROM fire_observations
            {where_sql}
            GROUP BY label
            ORDER BY count DESC
            """,
            params,
        ).fetchall()

        sat_rows = conn.execute(
            f"""
            SELECT COALESCE(NULLIF(satellite, ''), 'Unknown') AS satellite, COUNT(*) AS count
            FROM fire_observations
            {where_sql}
            GROUP BY satellite
            ORDER BY count DESC
            """,
            params,
        ).fetchall()

        region_rows = conn.execute(
            f"""
            SELECT
                COALESCE(NULLIF(region, ''), 'Other / Global') AS region,
                COUNT(*) AS count,
                AVG(confidence) AS avg_confidence,
                AVG(frp) AS avg_frp
            FROM fire_observations
            {where_sql}
            GROUP BY region
            ORDER BY count DESC
            """,
            params,
        ).fetchall()

    def _r(val: Any, digits: int = 2) -> Optional[float]:
        return round(float(val), digits) if val is not None else None

    return {
        "total_observations": summary["total_observations"] or 0,
        "high_confidence_observations": summary["high_confidence_observations"] or 0,
        "unique_satellites": summary["unique_satellites"] or 0,
        "unique_regions": summary["unique_regions"] or 0,
        "avg_confidence": _r(summary["avg_confidence"]),
        "avg_frp": _r(summary["avg_frp"]),
        "max_frp": _r(summary["max_frp"]),
        "avg_brightness": _r(summary["avg_brightness"]),
        "date_range_start": summary["date_range_start"],
        "date_range_end": summary["date_range_end"],
        "available_satellites": avail_sats,
        "available_regions": avail_regions,
        "trends_over_time": [
            {
                "date": r["date"],
                "count": r["count"],
                "high_confidence_count": r["high_confidence_count"] or 0,
                "avg_frp": _r(r["avg_frp"]),
            }
            for r in trend_rows
        ],
        "confidence_distribution": [{"label": r["label"], "count": r["count"]} for r in conf_rows],
        "satellite_breakdown": [{"satellite": r["satellite"], "count": r["count"]} for r in sat_rows],
        "region_breakdown": [
            {
                "region": r["region"],
                "count": r["count"],
                "avg_confidence": _r(r["avg_confidence"]),
                "avg_frp": _r(r["avg_frp"]),
            }
            for r in region_rows
        ],
    }


def list_dataset_imports(db_path: Optional[Path] = None) -> List[Dict[str, Any]]:
    """Return all recorded dataset imports ordered by most recent."""
    with get_db(db_path) as conn:
        rows = conn.execute(
            """
            SELECT di.*, dsm.source_name, dsm.provider
            FROM dataset_imports di
            LEFT JOIN data_source_metadata dsm ON di.source_id = dsm.id
            ORDER BY di.imported_at DESC, di.id DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


def list_data_sources(db_path: Optional[Path] = None) -> List[Dict[str, Any]]:
    """Return registered data source metadata."""
    with get_db(db_path) as conn:
        rows = conn.execute("SELECT * FROM data_source_metadata ORDER BY id ASC").fetchall()
    return [dict(r) for r in rows]


def delete_dataset_import(import_id: int, db_path: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    """Delete a dataset import record and all fire observations belonging to it."""
    with get_db(db_path) as conn:
        existing = conn.execute(
            "SELECT id, dataset_name FROM dataset_imports WHERE id = ?",
            (import_id,),
        ).fetchone()
        if not existing:
            return None

        obs_cur = conn.execute(
            "DELETE FROM fire_observations WHERE dataset_import_id = ?",
            (import_id,),
        )
        conn.execute("DELETE FROM dataset_imports WHERE id = ?", (import_id,))
        return {
            "deleted_import_id": import_id,
            "dataset_name": existing["dataset_name"],
            "deleted_observations": obs_cur.rowcount,
        }
