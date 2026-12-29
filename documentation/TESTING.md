# TerraSense AI — Testing & Verification Guide

## 1. Automated Backend Tests (pytest)
Run the automated test suite covering database initialization, sample seeding, dynamic dashboard statistics, filtering, pagination, CSV preview/upload, GeoJSON upload, deduplication, and invalid dataset error handling:

```powershell
cd "D:\DL project (Terrasense AI)"
.\TerraSenseAI\venv\Scripts\python.exe -m pytest .\TerraSenseAI\tests\test_phase1.py -v
```

## 2. Frontend Type-Check & Production Build
Verify TypeScript types and Vite bundle compilation:

```powershell
cd "D:\DL project (Terrasense AI)\TerraSenseAI\frontend"
npm run build
```

## 3. Manual End-to-End Verification Checklist
1. Start the FastAPI backend (`uvicorn app.main:app --reload`) and verify `http://127.0.0.1:8000/api/health` returns `"status": "healthy"`.
2. Start the React frontend (`npm run dev`) and open `http://localhost:5173`.
3. **Overview Dashboard**: Confirm KPI cards and all 4 charts populate from SQLite; apply a region or confidence filter and verify metrics update.
4. **Satellite Fire Detection**: Search, sort columns, paginate, and click a row to inspect observation details.
5. **Geospatial Explorer**: Verify OpenStreetMap renders with clustered/color-coded markers; click a marker popup and open full observation details.
6. **Dataset Management**: Upload a `.csv` or `.geojson` file, click **Preview Before Import**, then **Import into Database**, and verify it appears in the import history and increases total observations.
7. **Persistence**: Restart the backend server and confirm uploaded observations remain in `data/terrasense.db`.
