"""FastAPI application entry point for TerraSense AI."""

from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    routes_auth,
    routes_dashboard,
    routes_datasets,
    routes_health,
    routes_observations,
    routes_settings,
)
from app.config import settings
from app.database.init_db import init_database
from app.services.auth_service import require_authenticated_user
from app.services.fire_service import seed_bundled_sample_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize SQLite schema and load bundled sample data if database is empty."""
    init_database()
    seed_bundled_sample_if_empty()
    yield


app = FastAPI(
    title="TerraSense AI API",
    description=(
        "Satellite Data Intelligence and Fire Monitoring Platform. "
        "Provides ingestion, validation, storage, filtering, and analytics for satellite fire hotspots."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(routes_health.router)
app.include_router(routes_auth.router)

protected = [Depends(require_authenticated_user)]
app.include_router(routes_dashboard.router, dependencies=protected)
app.include_router(routes_observations.router, dependencies=protected)
app.include_router(routes_datasets.router, dependencies=protected)
app.include_router(routes_settings.router, dependencies=protected)


@app.get("/", tags=["Root"])
def root():
    return {
        "name": settings.app_name,
        "description": "Satellite Data Intelligence & Fire Monitoring",
        "docs": "/docs",
        "health": "/api/health",
    }
