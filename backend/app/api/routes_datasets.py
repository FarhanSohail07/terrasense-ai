"""Dataset preview, upload, NASA FIRMS fetch, and metadata endpoints."""

from typing import List, Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.config import settings
from app.data_processing.ingestion import DatasetValidationError, ingest_file_bytes
from app.schemas.fire import (
    DataSourceMetadataOut,
    DatasetImportOut,
    DatasetPreviewResponse,
    DatasetUploadResult,
    FirmsFetchRequest,
)
from app.services.fire_service import (
    delete_dataset_import,
    list_data_sources,
    list_dataset_imports,
    seed_bundled_sample_if_empty,
    store_ingestion_result,
)
from app.services.firms_service import fetch_firms_csv

router = APIRouter(prefix="/api/datasets", tags=["Datasets"])


@router.get("", response_model=List[DatasetImportOut])
def get_datasets():
    """List all imported datasets with row counts and source metadata."""
    return list_dataset_imports()


@router.get("/sources", response_model=List[DataSourceMetadataOut])
def get_data_sources():
    """List registered data source metadata."""
    return list_data_sources()


@router.post("/preview", response_model=DatasetPreviewResponse)
async def preview_dataset(file: UploadFile = File(...)):
    """Validate and preview a CSV or GeoJSON dataset before importing into SQLite."""
    content = await file.read()
    filename = file.filename or "uploaded_file"
    try:
        result = ingest_file_bytes(
            content=content,
            file_name=filename,
            raw_source=f"Preview ({filename})",
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return DatasetPreviewResponse(
        file_name=result.file_name,
        file_format=result.file_format,
        total_rows=result.total_rows,
        valid_rows=result.valid_rows,
        rejected_rows=result.rejected_rows,
        detected_columns=result.detected_columns,
        mapped_columns=result.mapped_columns,
        missing_optional_columns=result.missing_optional_columns,
        warnings=result.warnings,
        preview_rows=result.records[:10],
    )


@router.post("/upload", response_model=DatasetUploadResult, status_code=201)
async def upload_dataset(
    file: UploadFile = File(...),
    dataset_name: Optional[str] = Form(default=None),
    notes: Optional[str] = Form(default=None),
):
    """Ingest and store a CSV or GeoJSON dataset into SQLite."""
    content = await file.read()
    filename = file.filename or "uploaded_file"
    clean_name = (dataset_name or filename).strip()

    try:
        result = ingest_file_bytes(
            content=content,
            file_name=filename,
            raw_source=clean_name,
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Save uploaded file copy in data/uploads/
    uploads_dir = settings.resolved_uploads_dir
    uploads_dir.mkdir(parents=True, exist_ok=True)
    safe_filename = filename.replace("/", "_").replace("\\", "_")
    (uploads_dir / safe_filename).write_bytes(content)

    source_type = "csv_upload" if result.file_format == "csv" else "geojson_upload"
    import_record = store_ingestion_result(
        result=result,
        dataset_name=clean_name,
        source_type=source_type,
        notes=notes,
    )

    msg = (
        f"Imported {import_record['inserted_rows']} new observation(s) "
        f"({import_record['duplicate_rows']} duplicate(s) skipped, "
        f"{import_record['rejected_rows']} invalid row(s) rejected)."
    )
    return DatasetUploadResult(
        dataset_import=DatasetImportOut(**import_record),
        warnings=result.warnings,
        message=msg,
    )


@router.post("/fetch-firms", response_model=DatasetUploadResult)
def fetch_live_firms(payload: FirmsFetchRequest):
    """Fetch live active fire detections from NASA FIRMS API (requires FIRMS_MAP_KEY)."""
    try:
        result = fetch_firms_csv(
            source=payload.source,
            area=payload.area,
            day_range=payload.day_range,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    import_record = store_ingestion_result(
        result=result,
        dataset_name=f"NASA FIRMS {payload.source} ({payload.area}, {payload.day_range}d)",
        source_type="api_firms",
        notes=f"Fetched via NASA FIRMS Area API for area='{payload.area}', days={payload.day_range}.",
    )
    msg = (
        f"Fetched {import_record['inserted_rows']} new live observation(s) from NASA FIRMS "
        f"({import_record['duplicate_rows']} duplicate(s) skipped)."
    )
    return DatasetUploadResult(
        dataset_import=DatasetImportOut(**import_record),
        warnings=result.warnings,
        message=msg,
    )


@router.post("/reload-sample", response_model=dict)
def reload_sample_dataset():
    """Load the bundled sample dataset if observations are missing or re-insert missing sample rows."""
    sample_path = settings.resolved_sample_path
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Bundled sample dataset file not found.")

    seeded = seed_bundled_sample_if_empty()
    if seeded:
        return {"message": f"Loaded {seeded['inserted_rows']} bundled sample observations.", "import": seeded}

    content = sample_path.read_bytes()
    result = ingest_file_bytes(
        content=content,
        file_name=sample_path.name,
        raw_source="NASA FIRMS Bundled Sample",
    )
    import_record = store_ingestion_result(
        result=result,
        dataset_name="NASA FIRMS Representative Sample (Bundled)",
        source_type="bundled_sample",
        notes="Manual sample dataset reload.",
    )
    return {
        "message": (
            f"Sample check complete: {import_record['inserted_rows']} inserted, "
            f"{import_record['duplicate_rows']} already present."
        ),
        "import": import_record,
    }


@router.delete("/{import_id}", response_model=dict)
def remove_dataset(import_id: int):
    """Delete an imported dataset and its associated fire observations."""
    deleted = delete_dataset_import(import_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Dataset import #{import_id} not found.")
    return {
        "message": (
            f"Deleted '{deleted['dataset_name']}' and {deleted['deleted_observations']} observation(s)."
        ),
        **deleted,
    }
