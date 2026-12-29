"""Fire observations query, map points, and detail endpoints."""

from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query

from app.schemas.fire import FireObservationOut, MapPointOut, PaginatedObservationsResponse
from app.services.fire_service import (
    get_map_points,
    get_observation_by_id,
    get_observations,
)

router = APIRouter(prefix="/api/observations", tags=["Observations"])


@router.get("", response_model=PaginatedObservationsResponse)
def list_observations(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    sort_by: str = Query(default="acq_date"),
    sort_order: str = Query(default="desc"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    min_confidence: Optional[float] = Query(default=None, ge=0, le=100),
    satellite: Optional[str] = Query(default=None),
    daynight: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    """Retrieve paginated, filtered, and sorted fire hotspot observations."""
    return get_observations(
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_order=sort_order,
        start_date=start_date,
        end_date=end_date,
        min_confidence=min_confidence,
        satellite=satellite,
        daynight=daynight,
        region=region,
        search=search,
    )


@router.get("/map", response_model=List[MapPointOut])
def map_observations(
    limit: int = Query(default=2000, ge=1, le=10000),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    min_confidence: Optional[float] = Query(default=None, ge=0, le=100),
    satellite: Optional[str] = Query(default=None),
    daynight: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    """Retrieve geographical coordinates and attributes for map rendering."""
    return get_map_points(
        limit=limit,
        start_date=start_date,
        end_date=end_date,
        min_confidence=min_confidence,
        satellite=satellite,
        daynight=daynight,
        region=region,
        search=search,
    )


@router.get("/{obs_id}", response_model=FireObservationOut)
def get_observation(obs_id: int):
    """Retrieve a single fire observation by its ID."""
    obs = get_observation_by_id(obs_id)
    if not obs:
        raise HTTPException(status_code=404, detail=f"Observation {obs_id} not found.")
    return obs
