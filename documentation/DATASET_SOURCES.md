# TerraSense AI — Dataset Sources & Provenance

## 1. Primary Reference Data Source: NASA FIRMS
- **Provider**: NASA Fire Information for Resource Management System (FIRMS)
- **URL**: https://firms.modaps.eosdis.nasa.gov/
- **Sensors**:
  - **VIIRS** (Visible Infrared Imaging Radiometer Suite) aboard **Suomi NPP** and **NOAA-20** (375 m spatial resolution)
  - **MODIS** (Moderate Resolution Imaging Spectroradiometer) aboard **Terra** and **Aqua** (1 km spatial resolution)

## 2. Bundled Offline Sample Dataset
- **File**: `data/sample/sample_nasa_firms_viirs.csv`
- **Records**: 55 representative active fire hotspot observations across 8 macro-regions (`India & South Asia`, `Southeast Asia`, `East Asia`, `Europe`, `North America`, `South America`, `Africa`, `Australia & Oceania`).
- **Provenance Notice**: This bundled dataset is a **curated representative sample formatted to the official NASA FIRMS VIIRS/MODIS CSV schema** (`latitude`, `longitude`, `brightness`, `scan`, `track`, `acq_date`, `acq_time`, `satellite`, `instrument`, `confidence`, `version`, `bright_t31`, `frp`, `daynight`) so TerraSense AI can be demonstrated completely offline without requiring live API access. It is never presented as a live satellite feed.

## 3. Supported User-Uploaded Formats
- **CSV (`.csv`)**: Standard NASA FIRMS exports or custom CSVs containing at least `latitude` (or `lat`), `longitude` (or `lon`/`lng`), and `acq_date` (or `date`).
- **GeoJSON (`.geojson`, `.json`)**: Valid `FeatureCollection` objects with Point `[longitude, latitude]` geometries and observation properties.

## 4. Optional Live NASA FIRMS API Integration
- **Endpoint**: `https://firms.modaps.eosdis.nasa.gov/api/area/csv/{MAP_KEY}/{SOURCE}/{AREA}/{DAY_RANGE}`
- **Configuration**: Register for a free `MAP_KEY` at https://firms.modaps.eosdis.nasa.gov/api/area/ and set `FIRMS_MAP_KEY` in `.env` or via the **Settings** page in the UI.
