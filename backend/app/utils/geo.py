"""Geographical utilities and regional bounding boxes."""

from typing import Dict, Optional, Tuple

# Broad macro-regions for Phase 1 geographical filtering and classification
REGION_BOUNDS: Dict[str, Tuple[float, float, float, float]] = {
    # name: (min_lat, max_lat, min_lon, max_lon)
    "India & South Asia": (5.0, 38.0, 66.0, 98.0),
    "Southeast Asia": (-11.0, 28.0, 92.0, 141.0),
    "East Asia": (20.0, 54.0, 98.0, 146.0),
    "Europe": (35.0, 71.0, -11.0, 40.0),
    "North America": (15.0, 72.0, -168.0, -52.0),
    "South America": (-56.0, 13.0, -82.0, -34.0),
    "Africa": (-35.0, 37.5, -18.0, 52.0),
    "Australia & Oceania": (-48.0, -10.0, 112.0, 179.0),
}


def classify_region(lat: float, lon: float) -> str:
    """Assign a macro-region name based on latitude and longitude."""
    for region_name, (min_lat, max_lat, min_lon, max_lon) in REGION_BOUNDS.items():
        if min_lat <= lat <= max_lat and min_lon <= lon <= max_lon:
            return region_name
    return "Other / Global"


def get_region_bounds(region: str) -> Optional[Tuple[float, float, float, float]]:
    """Return (min_lat, max_lat, min_lon, max_lon) for a known region."""
    return REGION_BOUNDS.get(region)
