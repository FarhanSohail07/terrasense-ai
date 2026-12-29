"""Pydantic schemas for TerraSense AI Phase 1 API."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class FireObservationOut(BaseModel):
    id: int
    observation_hash: str
    dataset_import_id: Optional[int] = None
    latitude: float
    longitude: float
    acq_date: str
    acq_time: Optional[str] = None
    satellite: Optional[str] = None
    instrument: Optional[str] = None
    confidence: Optional[float] = None
    confidence_label: Optional[str] = None
    brightness: Optional[float] = None
    bright_t31: Optional[float] = None
    frp: Optional[float] = None
    daynight: Optional[str] = None
    region: Optional[str] = None
    raw_source: Optional[str] = None
    created_at: str


class PaginatedObservationsResponse(BaseModel):
    items: List[FireObservationOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class MapPointOut(BaseModel):
    id: int
    latitude: float
    longitude: float
    acq_date: str
    acq_time: Optional[str] = None
    satellite: Optional[str] = None
    instrument: Optional[str] = None
    confidence: Optional[float] = None
    confidence_label: Optional[str] = None
    brightness: Optional[float] = None
    frp: Optional[float] = None
    daynight: Optional[str] = None
    region: Optional[str] = None


class TrendPoint(BaseModel):
    date: str
    count: int
    high_confidence_count: int
    avg_frp: Optional[float] = None


class ConfidenceBucket(BaseModel):
    label: str
    count: int


class SatelliteBreakdown(BaseModel):
    satellite: str
    count: int


class RegionBreakdown(BaseModel):
    region: str
    count: int
    avg_confidence: Optional[float] = None
    avg_frp: Optional[float] = None


class DashboardStatsResponse(BaseModel):
    total_observations: int
    high_confidence_observations: int
    unique_satellites: int
    unique_regions: int
    avg_confidence: Optional[float] = None
    avg_frp: Optional[float] = None
    max_frp: Optional[float] = None
    avg_brightness: Optional[float] = None
    date_range_start: Optional[str] = None
    date_range_end: Optional[str] = None
    available_satellites: List[str]
    available_regions: List[str]
    trends_over_time: List[TrendPoint]
    confidence_distribution: List[ConfidenceBucket]
    satellite_breakdown: List[SatelliteBreakdown]
    region_breakdown: List[RegionBreakdown]


class DatasetPreviewResponse(BaseModel):
    file_name: str
    file_format: str
    total_rows: int
    valid_rows: int
    rejected_rows: int
    detected_columns: List[str]
    mapped_columns: Dict[str, str]
    missing_optional_columns: List[str]
    warnings: List[str]
    preview_rows: List[Dict[str, Any]]


class DatasetImportOut(BaseModel):
    id: int
    dataset_name: str
    file_name: str
    file_format: str
    source_id: Optional[int] = None
    source_name: Optional[str] = None
    provider: Optional[str] = None
    total_rows: int
    valid_rows: int
    inserted_rows: int
    duplicate_rows: int
    rejected_rows: int
    notes: Optional[str] = None
    imported_at: str


class DatasetUploadResult(BaseModel):
    dataset_import: DatasetImportOut
    warnings: List[str] = Field(default_factory=list)
    message: str


class DataSourceMetadataOut(BaseModel):
    id: int
    source_name: str
    source_type: str
    provider: str
    description: Optional[str] = None
    documentation_url: Optional[str] = None
    created_at: str


class FirmsFetchRequest(BaseModel):
    source: str = Field(default="VIIRS_SNPP_NRT", description="NASA FIRMS satellite product")
    area: str = Field(default="world", description="Area bounding box W,S,E,N or 'world'")
    day_range: int = Field(default=1, ge=1, le=5, description="Number of days (1-5)")


class SettingsStatusOut(BaseModel):
    app_name: str
    app_env: str
    database_path: str
    total_observations: int
    total_imports: int
    firms_api_configured: bool
    firms_api_key_masked: Optional[str] = None
    sample_data_available: bool


class UpdateSettingsRequest(BaseModel):
    firms_map_key: Optional[str] = None
