"""Automated Phase 1 backend test suite for TerraSense AI."""

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Add backend/ to Python path
BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import settings
from app.database.init_db import init_database
from app.main import app
from app.services.fire_service import seed_bundled_sample_if_empty


@pytest.fixture(autouse=True)
def isolated_db(tmp_path, monkeypatch):
    """Use a fresh temporary SQLite database for every test."""
    db_file = tmp_path / "test_terrasense.db"
    uploads_dir = tmp_path / "uploads"
    monkeypatch.setattr(settings, "database_path", str(db_file))
    monkeypatch.setattr(settings, "uploads_dir", str(uploads_dir))
    init_database(db_file)
    seed_bundled_sample_if_empty(db_file)
    return db_file


def test_health_and_sample_seed():
    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "healthy"
        assert body["database"] == "connected"
        assert body["observations_count"] >= 50


def test_dashboard_stats_and_filters():
    with TestClient(app) as client:
        all_stats = client.get("/api/dashboard/stats").json()
        assert all_stats["total_observations"] >= 50
        assert all_stats["high_confidence_observations"] > 0
        assert all_stats["unique_satellites"] >= 3
        assert len(all_stats["trends_over_time"]) > 0

        # Filter by high confidence >= 80
        high_stats = client.get("/api/dashboard/stats?min_confidence=80").json()
        assert high_stats["total_observations"] == all_stats["high_confidence_observations"]
        assert high_stats["total_observations"] < all_stats["total_observations"]


def test_observations_pagination_and_detail():
    with TestClient(app) as client:
        page1 = client.get("/api/observations?page=1&page_size=10").json()
        assert len(page1["items"]) == 10
        assert page1["page"] == 1
        assert page1["total_pages"] >= 5

        first_id = page1["items"][0]["id"]
        detail = client.get(f"/api/observations/{first_id}")
        assert detail.status_code == 200
        assert detail.json()["id"] == first_id

        missing = client.get("/api/observations/999999")
        assert missing.status_code == 404


def test_csv_preview_upload_and_dedup():
    csv_data = (
        "lat,lon,date,time,satellite,confidence,frp,daynight\n"
        "28.6139,77.2090,2026-12-28,0915,NOAA-20,high,42.5,D\n"
        "999.0,77.2090,2026-12-28,0915,NOAA-20,high,42.5,D\n"
    ).encode("utf-8")

    with TestClient(app) as client:
        prev = client.post(
            "/api/datasets/preview",
            files={"file": ("test_fires.csv", csv_data, "text/csv")},
        )
        assert prev.status_code == 200
        p_body = prev.json()
        assert p_body["total_rows"] == 2
        assert p_body["valid_rows"] == 1
        assert p_body["rejected_rows"] == 1

        up1 = client.post(
            "/api/datasets/upload",
            files={"file": ("test_fires.csv", csv_data, "text/csv")},
            data={"dataset_name": "Test CSV Upload"},
        )
        assert up1.status_code == 201
        assert up1.json()["dataset_import"]["inserted_rows"] == 1

        # Re-uploading same CSV should skip duplicate
        up2 = client.post(
            "/api/datasets/upload",
            files={"file": ("test_fires.csv", csv_data, "text/csv")},
        )
        assert up2.status_code == 201
        assert up2.json()["dataset_import"]["inserted_rows"] == 0
        assert up2.json()["dataset_import"]["duplicate_rows"] == 1


def test_geojson_upload():
    geojson_payload = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [72.8777, 19.0760]},
                "properties": {
                    "acq_date": "2026-12-28",
                    "acq_time": "14:20",
                    "satellite": "Suomi NPP",
                    "confidence": 88,
                    "frp": 51.2,
                },
            }
        ],
    }
    raw = json.dumps(geojson_payload).encode("utf-8")
    with TestClient(app) as client:
        res = client.post(
            "/api/datasets/upload",
            files={"file": ("sample.geojson", raw, "application/geo+json")},
        )
        assert res.status_code == 201
        assert res.json()["dataset_import"]["inserted_rows"] == 1
        assert res.json()["dataset_import"]["file_format"] == "geojson"


def test_invalid_dataset_returns_400():
    bad_csv = b"col_a,col_b\n1,2\n"
    with TestClient(app) as client:
        res = client.post(
            "/api/datasets/upload",
            files={"file": ("invalid.csv", bad_csv, "text/csv")},
        )
        assert res.status_code == 400
        assert "Missing required column" in res.json()["detail"]


def test_delete_dataset_import():
    with TestClient(app) as client:
        datasets = client.get("/api/datasets").json()
        assert len(datasets) >= 1
        target_id = datasets[0]["id"]

        del_res = client.delete(f"/api/datasets/{target_id}")
        assert del_res.status_code == 200
        assert del_res.json()["deleted_observations"] >= 50

        remaining = client.get("/api/datasets").json()
        assert all(d["id"] != target_id for d in remaining)


def test_google_auth_gate_and_session(monkeypatch):
    from app.services import auth_service

    monkeypatch.setattr(settings, "require_google_auth", True)
    monkeypatch.setattr(settings, "google_client_id", "test-client-id.apps.googleusercontent.com")

    # Mock Google tokeninfo verification so tests run offline
    monkeypatch.setattr(
        auth_service,
        "verify_google_id_token",
        lambda credential, expected_client_id=None: {
            "google_sub": "google-sub-12345",
            "email": "student@example.edu",
            "name": "Test Student",
            "picture": None,
        },
    )

    with TestClient(app) as client:
        # Unauthenticated request must be blocked with 401
        blocked = client.get("/api/dashboard/stats")
        assert blocked.status_code == 401

        # Sign in with Google credential
        login_res = client.post(
            "/api/auth/google",
            json={"credential": "mock-google-jwt-credential-token"},
        )
        assert login_res.status_code == 200
        body = login_res.json()
        assert body["user"]["email"] == "student@example.edu"
        token = body["token"]

        # Authenticated request succeeds
        headers = {"Authorization": f"Bearer {token}"}
        ok_res = client.get("/api/dashboard/stats", headers=headers)
        assert ok_res.status_code == 200

        me_res = client.get("/api/auth/me", headers=headers)
        assert me_res.status_code == 200
        assert me_res.json()["user"]["name"] == "Test Student"

        # Logout invalidates session
        client.post("/api/auth/logout", headers=headers)
        after_logout = client.get("/api/dashboard/stats", headers=headers)
        assert after_logout.status_code == 401
