"""Satellite fire dataset ingestion, validation, normalization, and deduplication."""

import hashlib
import io
import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from app.utils.geo import classify_region

# Canonical internal column names -> accepted aliases (lowercase)
COLUMN_ALIASES: Dict[str, List[str]] = {
    "latitude": ["latitude", "lat", "y", "coord_lat"],
    "longitude": ["longitude", "lon", "lng", "long", "x", "coord_lon"],
    "acq_date": ["acq_date", "date", "acquisition_date", "obs_date", "timestamp"],
    "acq_time": ["acq_time", "time", "acquisition_time", "obs_time"],
    "satellite": ["satellite", "sat", "platform"],
    "instrument": ["instrument", "sensor"],
    "confidence": ["confidence", "conf", "confidence_pct"],
    "brightness": ["brightness", "bright_ti4", "bright_t21", "temp_k"],
    "bright_t31": ["bright_t31", "bright_ti5"],
    "frp": ["frp", "fire_radiative_power", "power"],
    "daynight": ["daynight", "day_night", "dn"],
    "region": ["region", "area", "country"],
}

REQUIRED_COLUMNS = ["latitude", "longitude", "acq_date"]
OPTIONAL_COLUMNS = [
    "acq_time",
    "satellite",
    "instrument",
    "confidence",
    "brightness",
    "bright_t31",
    "frp",
    "daynight",
]


class DatasetValidationError(ValueError):
    """Raised when an uploaded CSV or GeoJSON fails structural validation."""


@dataclass
class IngestionResult:
    file_name: str
    file_format: str
    total_rows: int
    valid_rows: int
    rejected_rows: int
    detected_columns: List[str]
    mapped_columns: Dict[str, str]
    missing_optional_columns: List[str]
    warnings: List[str] = field(default_factory=list)
    records: List[Dict[str, Any]] = field(default_factory=list)


def _standardize_columns(df: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, str]]:
    """Map raw column names to canonical TerraSense AI column names."""
    lower_to_orig = {str(col).strip().lower(): str(col) for col in df.columns}
    rename_map: Dict[str, str] = {}
    mapped_report: Dict[str, str] = {}

    for canonical, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in lower_to_orig:
                orig = lower_to_orig[alias]
                if orig not in rename_map:
                    rename_map[orig] = canonical
                    mapped_report[orig] = canonical
                break

    df_std = df.rename(columns=rename_map).copy()
    return df_std, mapped_report


def _normalize_date(val: Any) -> Optional[str]:
    """Normalize date strings into YYYY-MM-DD."""
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    s = str(val).strip()
    if not s or s.lower() in {"nan", "nat", "none", "null"}:
        return None
    # Handle ISO datetime strings by taking date portion if parseable
    parsed = pd.to_datetime(s, errors="coerce")
    if pd.isna(parsed):
        return None
    return parsed.strftime("%Y-%m-%d")


def _normalize_time(val: Any) -> Optional[str]:
    """Normalize acquisition time (e.g., 830, '0830', '08:30:00') into HH:MM."""
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    s = str(val).strip()
    if not s or s.lower() in {"nan", "none", "null"}:
        return None
    # Pure digits like 830 or 0830 or 1425
    if re.fullmatch(r"\d{1,4}(\.0)?", s):
        digits = s.split(".")[0].zfill(4)
        hh, mm = int(digits[:2]), int(digits[2:4])
        if 0 <= hh <= 23 and 0 <= mm <= 59:
            return f"{hh:02d}:{mm:02d}"
        return None
    # HH:MM or HH:MM:SS
    m = re.match(r"^(\d{1,2}):(\d{2})", s)
    if m:
        hh, mm = int(m.group(1)), int(m.group(2))
        if 0 <= hh <= 23 and 0 <= mm <= 59:
            return f"{hh:02d}:{mm:02d}"
    return None


def _normalize_confidence(val: Any) -> Tuple[Optional[float], Optional[str]]:
    """Normalize numeric (0-100) or categorical (l/n/h, low/nominal/high) confidence."""
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None, None
    s = str(val).strip().lower()
    if not s or s in {"nan", "none", "null"}:
        return None, None

    label_map = {
        "h": (90.0, "high"),
        "high": (90.0, "high"),
        "n": (65.0, "nominal"),
        "nominal": (65.0, "nominal"),
        "m": (65.0, "nominal"),
        "medium": (65.0, "nominal"),
        "l": (30.0, "low"),
        "low": (30.0, "low"),
    }
    if s in label_map:
        return label_map[s]

    try:
        num = float(s)
        if np.isnan(num):
            return None, None
        num = max(0.0, min(100.0, num))
        if num >= 80.0:
            lbl = "high"
        elif num >= 50.0:
            lbl = "nominal"
        else:
            lbl = "low"
        return round(num, 2), lbl
    except ValueError:
        return None, None


def _normalize_daynight(val: Any) -> Optional[str]:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    s = str(val).strip().upper()
    if s in {"D", "DAY"}:
        return "D"
    if s in {"N", "NIGHT"}:
        return "N"
    return None


def _safe_float(val: Any) -> Optional[float]:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    try:
        num = float(val)
        return None if np.isnan(num) or np.isinf(num) else round(num, 4)
    except (ValueError, TypeError):
        return None


def _safe_str(val: Any) -> Optional[str]:
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return None
    s = str(val).strip()
    return s if s and s.lower() not in {"nan", "none", "null"} else None


def compute_observation_hash(
    lat: float,
    lon: float,
    acq_date: str,
    acq_time: Optional[str],
    satellite: Optional[str],
) -> str:
    """Create a deterministic SHA-256 hash to identify duplicate fire observations."""
    key = f"{round(lat, 5)}|{round(lon, 5)}|{acq_date}|{acq_time or ''}|{(satellite or '').upper()}"
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def parse_csv_bytes(content: bytes) -> pd.DataFrame:
    """Parse CSV bytes into a DataFrame with clear validation errors."""
    if not content or not content.strip():
        raise DatasetValidationError("The uploaded CSV file is empty.")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("latin-1")
        except UnicodeDecodeError as exc:
            raise DatasetValidationError("Unable to decode CSV file. Use UTF-8 encoding.") from exc
    try:
        df = pd.read_csv(io.StringIO(text))
    except Exception as exc:
        raise DatasetValidationError(f"Invalid CSV format: {exc}") from exc

    if df.empty:
        raise DatasetValidationError("CSV file contains headers but no data rows.")
    return df


def parse_geojson_bytes(content: bytes) -> pd.DataFrame:
    """Parse GeoJSON FeatureCollection bytes into a DataFrame."""
    if not content or not content.strip():
        raise DatasetValidationError("The uploaded GeoJSON file is empty.")
    try:
        payload = json.loads(content.decode("utf-8-sig"))
    except Exception as exc:
        raise DatasetValidationError(f"Invalid JSON/GeoJSON syntax: {exc}") from exc

    if not isinstance(payload, dict) or payload.get("type") != "FeatureCollection":
        raise DatasetValidationError("GeoJSON must be a valid FeatureCollection object.")

    features = payload.get("features")
    if not isinstance(features, list) or len(features) == 0:
        raise DatasetValidationError("GeoJSON FeatureCollection contains no features.")

    rows: List[Dict[str, Any]] = []
    for feat in features:
        if not isinstance(feat, dict):
            continue
        props = dict(feat.get("properties") or {})
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") if isinstance(geom, dict) else None
        if isinstance(coords, list) and len(coords) >= 2:
            # GeoJSON standard is [longitude, latitude]
            props.setdefault("longitude", coords[0])
            props.setdefault("latitude", coords[1])
        rows.append(props)

    if not rows:
        raise DatasetValidationError("No valid features found in GeoJSON.")
    return pd.DataFrame(rows)


def process_dataframe(
    df: pd.DataFrame,
    file_name: str,
    file_format: str,
    raw_source: str,
) -> IngestionResult:
    """Validate, clean, and normalize a satellite observation DataFrame."""
    detected_columns = [str(c) for c in df.columns]
    df_std, mapped_columns = _standardize_columns(df)

    missing_required = [col for col in REQUIRED_COLUMNS if col not in df_std.columns]
    if missing_required:
        raise DatasetValidationError(
            f"Missing required column(s): {', '.join(missing_required)}. "
            f"Detected columns: {', '.join(detected_columns)}"
        )

    missing_optional = [col for col in OPTIONAL_COLUMNS if col not in df_std.columns]
    warnings: List[str] = []
    if missing_optional:
        warnings.append(
            f"Optional attributes not present in source: {', '.join(missing_optional)}."
        )

    total_rows = len(df_std)
    records: List[Dict[str, Any]] = []
    rejected_coords = 0
    rejected_dates = 0

    for _, row in df_std.iterrows():
        lat = _safe_float(row.get("latitude"))
        lon = _safe_float(row.get("longitude"))
        if lat is None or lon is None or not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
            rejected_coords += 1
            continue

        acq_date = _normalize_date(row.get("acq_date"))
        if acq_date is None:
            rejected_dates += 1
            continue

        acq_time = _normalize_time(row.get("acq_time")) if "acq_time" in df_std.columns else None
        satellite = _safe_str(row.get("satellite")) if "satellite" in df_std.columns else None
        instrument = _safe_str(row.get("instrument")) if "instrument" in df_std.columns else None
        conf_num, conf_lbl = (
            _normalize_confidence(row.get("confidence"))
            if "confidence" in df_std.columns
            else (None, None)
        )
        brightness = _safe_float(row.get("brightness")) if "brightness" in df_std.columns else None
        bright_t31 = _safe_float(row.get("bright_t31")) if "bright_t31" in df_std.columns else None
        frp = _safe_float(row.get("frp")) if "frp" in df_std.columns else None
        if frp is not None and frp < 0:
            frp = None
        daynight = _normalize_daynight(row.get("daynight")) if "daynight" in df_std.columns else None
        region = (
            _safe_str(row.get("region"))
            if "region" in df_std.columns and _safe_str(row.get("region"))
            else classify_region(lat, lon)
        )

        obs_hash = compute_observation_hash(lat, lon, acq_date, acq_time, satellite)
        records.append(
            {
                "observation_hash": obs_hash,
                "latitude": round(lat, 5),
                "longitude": round(lon, 5),
                "acq_date": acq_date,
                "acq_time": acq_time,
                "satellite": satellite,
                "instrument": instrument,
                "confidence": conf_num,
                "confidence_label": conf_lbl,
                "brightness": brightness,
                "bright_t31": bright_t31,
                "frp": frp,
                "daynight": daynight,
                "region": region,
                "raw_source": raw_source,
            }
        )

    rejected_rows = rejected_coords + rejected_dates
    if rejected_coords > 0:
        warnings.append(f"Removed {rejected_coords} row(s) with invalid or missing coordinates.")
    if rejected_dates > 0:
        warnings.append(f"Removed {rejected_dates} row(s) with invalid or missing acquisition dates.")

    if not records:
        raise DatasetValidationError(
            "No valid observations remained after validating coordinates and acquisition dates."
        )

    return IngestionResult(
        file_name=file_name,
        file_format=file_format,
        total_rows=total_rows,
        valid_rows=len(records),
        rejected_rows=rejected_rows,
        detected_columns=detected_columns,
        mapped_columns=mapped_columns,
        missing_optional_columns=missing_optional,
        warnings=warnings,
        records=records,
    )


def ingest_file_bytes(content: bytes, file_name: str, raw_source: str) -> IngestionResult:
    """Detect file format by extension and run full ingestion pipeline."""
    lower_name = file_name.lower()
    if lower_name.endswith(".csv"):
        df = parse_csv_bytes(content)
        return process_dataframe(df, file_name=file_name, file_format="csv", raw_source=raw_source)
    if lower_name.endswith(".geojson") or lower_name.endswith(".json"):
        df = parse_geojson_bytes(content)
        return process_dataframe(df, file_name=file_name, file_format="geojson", raw_source=raw_source)
    raise DatasetValidationError(
        f"Unsupported file format for '{file_name}'. Supported formats: .csv, .geojson, .json"
    )
