# TerraSense AI — Satellite Data Intelligence & Fire Monitoring

TerraSense AI is an end-to-end environmental intelligence platform for monitoring satellite-detected active fire hotspots, analyzing geospatial distributions, and managing satellite observation datasets.

> **Overview**: Satellite Data Ingestion, SQLite Storage, Interactive OpenStreetMap Explorer, Dynamic Analytics Dashboard, and Dataset Management.

---

## Key Features
- **Modular Satellite Data Ingestion**: Import `.csv` and `.geojson` datasets with automatic column standardization, date/time normalization, confidence normalization (numeric & VIIRS `low/nominal/high`), coordinate validation, pre-import preview, and SHA-256 deduplication.
- **Local SQLite Persistence**: Stores `fire_observations`, `dataset_imports`, `data_source_metadata`, and `app_settings` locally in `data/terrasense.db` (auto-seeded with a bundled representative NASA FIRMS sample dataset on first launch).
- **Interactive Geospatial Explorer**: React Leaflet + OpenStreetMap visualization with zoom-responsive marker clustering, confidence color-coding, and observation detail popups.
- **Dynamic Environmental Dashboard**: Real-time KPIs and Recharts visualizations (detection trends over time, confidence distribution, regional breakdown, satellite breakdown) synchronized with functional filters.
- **Searchable, Sortable Detection Table**: Full pagination, multi-column sorting, search, and detail modal inspection.
- **Optional NASA FIRMS Live API**: Works 100% offline with bundled/uploaded data; optionally fetches live NASA FIRMS observations when a free `FIRMS_MAP_KEY` is configured.

---

## Project Structure
```text
TerraSenseAI/
├── backend/app/
│   ├── api/              # FastAPI route modules (health, dashboard, observations, datasets, settings)
│   ├── data_processing/  # CSV/GeoJSON parsing, validation, normalization, deduplication
│   ├── database/         # SQLite connection and schema initialization
│   ├── schemas/          # Pydantic request/response models
│   ├── services/         # Query, statistics, import, and optional NASA FIRMS services
│   ├── utils/            # Macro-region classification and geospatial helpers
│   ├── config.py         # Environment & path configuration
│   └── main.py           # FastAPI entry point
├── frontend/src/
│   ├── components/       # FilterBar, FireMap, ObservationDetailModal
│   ├── layouts/          # DashboardLayout (dark navy + green theme)
│   ├── pages/            # 5 Phase 1 pages
│   ├── services/         # Typed API client
│   └── types/            # TypeScript interfaces
├── data/
│   ├── sample/           # Bundled representative NASA FIRMS CSV
│   └── uploads/          # Stored user-uploaded datasets
├── models/               # Reserved for Phase 2+ Deep Learning models
├── documentation/        # Dataset provenance & testing guides
├── tests/                # Automated pytest suite
├── requirements.txt
└── .env.example
```

---

## Windows Setup & Run Commands

### 1. Create & Activate Python Virtual Environment + Install Backend Dependencies
```powershell
cd "D:\DL project (Terrasense AI)\TerraSenseAI"
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

### 2. Install Frontend Dependencies
```powershell
cd "D:\DL project (Terrasense AI)\TerraSenseAI\frontend"
npm install
```

### 3. Start the FastAPI Backend (Terminal 1)
The SQLite database (`data/terrasense.db`) and bundled sample dataset initialize automatically on startup:
```powershell
cd "D:\DL project (Terrasense AI)\TerraSenseAI\backend"
..\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Backend API docs: `http://127.0.0.1:8000/docs`

### 4. Start the React Frontend (Terminal 2)
```powershell
cd "D:\DL project (Terrasense AI)\TerraSenseAI\frontend"
npm run dev
```
Open in browser: `http://localhost:5173`

### 5. Run Automated Tests
```powershell
cd "D:\DL project (Terrasense AI)\TerraSenseAI"
.\venv\Scripts\python.exe -m pytest tests\test_phase1.py -v
```
