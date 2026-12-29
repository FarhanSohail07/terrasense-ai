"""Dashboard statistics endpoint."""

from typing import Optional
from fastapi import APIRouter, Query

from app.schemas.fire import DashboardStatsResponse
from app.services.fire_service import get_dashboard_stats

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
def dashboard_stats(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    min_confidence: Optional[float] = Query(default=None, ge=0, le=100),
    satellite: Optional[str] = Query(default=None),
    daynight: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
):
    """Calculate dynamic dashboard statistics and chart series from stored observations."""
    return get_dashboard_stats(
        start_date=start_date,
        end_date=end_date,
        min_confidence=min_confidence,
        satellite=satellite,
        daynight=daynight,
        region=region,
    )
