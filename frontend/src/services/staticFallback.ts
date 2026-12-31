import { BUNDLED_SAMPLE_OBSERVATIONS } from '../data/sampleObservations';
import type {
  DashboardStats,
  DatasetImport,
  DatasetPreview,
  DatasetUploadResult,
  FireObservation,
  MapPoint,
  ObservationFilters,
  PaginatedObservations,
  SettingsStatus,
} from '../types/fire';

const STORAGE_OBS_KEY = 'terrasense_static_observations_v1';
const STORAGE_IMPORTS_KEY = 'terrasense_static_imports_v1';

function loadObservations(): FireObservation[] {
  try {
    const raw = localStorage.getItem(STORAGE_OBS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as FireObservation[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [...BUNDLED_SAMPLE_OBSERVATIONS];
}

function loadImports(): DatasetImport[] {
  try {
    const raw = localStorage.getItem(STORAGE_IMPORTS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as DatasetImport[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [
    {
      id: 1,
      dataset_name: 'NASA FIRMS Representative Sample (Bundled)',
      file_name: 'sample_nasa_firms_viirs.csv',
      file_format: 'csv',
      source_id: 1,
      source_name: 'NASA FIRMS Bundled Sample',
      provider: 'NASA FIRMS (Curated Representative Sample)',
      total_rows: BUNDLED_SAMPLE_OBSERVATIONS.length,
      valid_rows: BUNDLED_SAMPLE_OBSERVATIONS.length,
      inserted_rows: BUNDLED_SAMPLE_OBSERVATIONS.length,
      duplicate_rows: 0,
      rejected_rows: 0,
      notes: 'Bundled representative sample for static/offline demonstration.',
      imported_at: '2026-12-24 00:00:00',
    },
  ];
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function applyFilters(items: FireObservation[], filters: Partial<ObservationFilters>): FireObservation[] {
  return items.filter((o) => {
    if (filters.start_date && o.acq_date < filters.start_date) return false;
    if (filters.end_date && o.acq_date > filters.end_date) return false;
    if (filters.min_confidence !== undefined && filters.min_confidence !== '') {
      const minC = Number(filters.min_confidence);
      if (!Number.isNaN(minC) && (o.confidence === null || o.confidence < minC)) return false;
    }
    if (filters.satellite && filters.satellite !== 'all') {
      if ((o.satellite ?? '').toLowerCase() !== filters.satellite.toLowerCase()) return false;
    }
    if (filters.daynight && filters.daynight !== 'all') {
      if ((o.daynight ?? '').toUpperCase() !== filters.daynight.toUpperCase()) return false;
    }
    if (filters.region && filters.region !== 'all') {
      if ((o.region ?? '') !== filters.region) return false;
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      const hay = `${o.id} ${o.satellite ?? ''} ${o.instrument ?? ''} ${o.region ?? ''} ${o.acq_date}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function classifyRegion(lat: number, lon: number): string {
  if (lat >= 5 && lat <= 38 && lon >= 66 && lon <= 98) return 'India & South Asia';
  if (lat >= -11 && lat <= 28 && lon >= 92 && lon <= 141) return 'Southeast Asia';
  if (lat >= 20 && lat <= 54 && lon >= 98 && lon <= 146) return 'East Asia';
  if (lat >= 35 && lat <= 71 && lon >= -11 && lon <= 40) return 'Europe';
  if (lat >= 15 && lat <= 72 && lon >= -168 && lon <= -52) return 'North America';
  if (lat >= -56 && lat <= 13 && lon >= -82 && lon <= -34) return 'South America';
  if (lat >= -35 && lat <= 37.5 && lon >= -18 && lon <= 52) return 'Africa';
  if (lat >= -48 && lat <= -10 && lon >= 112 && lon <= 179) return 'Australia & Oceania';
  return 'Other / Global';
}

function parseConfidence(val: unknown): { num: number | null; label: string | null } {
  if (val === null || val === undefined || val === '') return { num: null, label: null };
  const s = String(val).trim().toLowerCase();
  if (s === 'h' || s === 'high') return { num: 90, label: 'high' };
  if (s === 'n' || s === 'nominal' || s === 'm' || s === 'medium') return { num: 65, label: 'nominal' };
  if (s === 'l' || s === 'low') return { num: 30, label: 'low' };
  const n = Number(s);
  if (Number.isNaN(n)) return { num: null, label: null };
  const clamped = Math.max(0, Math.min(100, n));
  return { num: clamped, label: clamped >= 80 ? 'high' : clamped >= 50 ? 'nominal' : 'low' };
}

async function parseFileClientSide(file: File): Promise<{
  format: 'csv' | 'geojson';
  total: number;
  rejected: number;
  columns: string[];
  rows: FireObservation[];
}> {
  const text = await file.text();
  const lower = file.name.toLowerCase();
  let rawRows: Record<string, unknown>[] = [];
  let format: 'csv' | 'geojson' = 'csv';

  if (lower.endsWith('.geojson') || lower.endsWith('.json')) {
    format = 'geojson';
    const json = JSON.parse(text);
    if (json?.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
      throw new Error('GeoJSON must be a valid FeatureCollection.');
    }
    rawRows = json.features.map((f: { properties?: Record<string, unknown>; geometry?: { coordinates?: number[] } }) => ({
      ...(f.properties || {}),
      longitude: f.geometry?.coordinates?.[0] ?? f.properties?.longitude,
      latitude: f.geometry?.coordinates?.[1] ?? f.properties?.latitude,
    }));
  } else if (lower.endsWith('.csv')) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new Error('CSV file must include headers and at least one row.');
    const headers = parseCsvLine(lines[0]);
    rawRows = lines.slice(1).map((line) => {
      const vals = parseCsvLine(line);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = vals[idx];
      });
      return obj;
    });
  } else {
    throw new Error('Unsupported file format. Use .csv, .geojson, or .json.');
  }

  const columns = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
  const valid: FireObservation[] = [];
  let rejected = 0;

  rawRows.forEach((r, idx) => {
    const lowerObj: Record<string, unknown> = {};
    Object.entries(r).forEach(([k, v]) => {
      lowerObj[k.toLowerCase()] = v;
    });
    const lat = Number(lowerObj.latitude ?? lowerObj.lat ?? lowerObj.y);
    const lon = Number(lowerObj.longitude ?? lowerObj.lon ?? lowerObj.lng ?? lowerObj.x);
    const dateRaw = String(lowerObj.acq_date ?? lowerObj.date ?? lowerObj.acquisition_date ?? '').trim();
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180 || !dateRaw) {
      rejected += 1;
      return;
    }
    const conf = parseConfidence(lowerObj.confidence ?? lowerObj.conf);
    const frpVal = lowerObj.frp !== undefined && lowerObj.frp !== '' ? Number(lowerObj.frp) : null;
    const brightVal =
      (lowerObj.brightness ?? lowerObj.bright_ti4) !== undefined &&
      (lowerObj.brightness ?? lowerObj.bright_ti4) !== ''
        ? Number(lowerObj.brightness ?? lowerObj.bright_ti4)
        : null;

    valid.push({
      id: Date.now() + idx,
      observation_hash: `${lat.toFixed(5)}|${lon.toFixed(5)}|${dateRaw}|${String(lowerObj.satellite ?? '')}`,
      dataset_import_id: null,
      latitude: Number(lat.toFixed(5)),
      longitude: Number(lon.toFixed(5)),
      acq_date: dateRaw.slice(0, 10),
      acq_time: lowerObj.acq_time ? String(lowerObj.acq_time) : null,
      satellite: lowerObj.satellite ? String(lowerObj.satellite) : null,
      instrument: lowerObj.instrument ? String(lowerObj.instrument) : null,
      confidence: conf.num,
      confidence_label: conf.label,
      brightness: brightVal !== null && !Number.isNaN(brightVal) ? brightVal : null,
      bright_t31: null,
      frp: frpVal !== null && !Number.isNaN(frpVal) ? frpVal : null,
      daynight: lowerObj.daynight ? String(lowerObj.daynight).toUpperCase() : null,
      region: classifyRegion(lat, lon),
      raw_source: file.name,
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    });
  });

  if (valid.length === 0) {
    throw new Error('No valid observations remained after validating coordinates and dates.');
  }

  return { format, total: rawRows.length, rejected, columns, rows: valid };
}

export const staticFallback = {
  getHealth: async () => {
    const obs = loadObservations();
    return {
      status: 'healthy',
      app_name: 'TerraSense AI',
      database: 'browser-demo',
      observations_count: obs.length,
    };
  },

  getDashboardStats: async (filters: Partial<ObservationFilters>): Promise<DashboardStats> => {
    const allObs = loadObservations();
    const filtered = applyFilters(allObs, filters);
    const highConf = filtered.filter((o) => (o.confidence ?? 0) >= 80).length;

    const availSats = Array.from(new Set(allObs.map((o) => o.satellite).filter(Boolean) as string[])).sort();
    const availRegions = Array.from(new Set(allObs.map((o) => o.region).filter(Boolean) as string[])).sort();

    const confNums = filtered.map((o) => o.confidence).filter((v): v is number => v !== null);
    const frpNums = filtered.map((o) => o.frp).filter((v): v is number => v !== null);
    const brightNums = filtered.map((o) => o.brightness).filter((v): v is number => v !== null);

    const avg = (arr: number[]) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null);

    const trendMap = new Map<string, { count: number; high: number; frps: number[] }>();
    filtered.forEach((o) => {
      const cur = trendMap.get(o.acq_date) ?? { count: 0, high: 0, frps: [] };
      cur.count += 1;
      if ((o.confidence ?? 0) >= 80) cur.high += 1;
      if (o.frp !== null) cur.frps.push(o.frp);
      trendMap.set(o.acq_date, cur);
    });

    const trends_over_time = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date,
        count: v.count,
        high_confidence_count: v.high,
        avg_frp: avg(v.frps),
      }));

    const confBuckets = new Map<string, number>();
    filtered.forEach((o) => {
      const lbl =
        o.confidence === null
          ? 'Unknown'
          : o.confidence >= 80
          ? 'High (80-100%)'
          : o.confidence >= 50
          ? 'Nominal (50-79%)'
          : 'Low (<50%)';
      confBuckets.set(lbl, (confBuckets.get(lbl) ?? 0) + 1);
    });

    const satMap = new Map<string, number>();
    filtered.forEach((o) => {
      const s = o.satellite || 'Unknown';
      satMap.set(s, (satMap.get(s) ?? 0) + 1);
    });

    const regMap = new Map<string, { count: number; confs: number[]; frps: number[] }>();
    filtered.forEach((o) => {
      const r = o.region || 'Other / Global';
      const cur = regMap.get(r) ?? { count: 0, confs: [], frps: [] };
      cur.count += 1;
      if (o.confidence !== null) cur.confs.push(o.confidence);
      if (o.frp !== null) cur.frps.push(o.frp);
      regMap.set(r, cur);
    });

    const dates = filtered.map((o) => o.acq_date).sort();

    return {
      total_observations: filtered.length,
      high_confidence_observations: highConf,
      unique_satellites: new Set(filtered.map((o) => o.satellite).filter(Boolean)).size,
      unique_regions: new Set(filtered.map((o) => o.region).filter(Boolean)).size,
      avg_confidence: avg(confNums),
      avg_frp: avg(frpNums),
      max_frp: frpNums.length ? Math.max(...frpNums) : null,
      avg_brightness: avg(brightNums),
      date_range_start: dates[0] ?? null,
      date_range_end: dates[dates.length - 1] ?? null,
      available_satellites: availSats,
      available_regions: availRegions,
      trends_over_time,
      confidence_distribution: Array.from(confBuckets.entries()).map(([label, count]) => ({ label, count })),
      satellite_breakdown: Array.from(satMap.entries()).map(([satellite, count]) => ({ satellite, count })),
      region_breakdown: Array.from(regMap.entries())
        .map(([region, v]) => ({
          region,
          count: v.count,
          avg_confidence: avg(v.confs),
          avg_frp: avg(v.frps),
        }))
        .sort((a, b) => b.count - a.count),
    };
  },

  getObservations: async (
    filters: Partial<ObservationFilters>,
    page = 1,
    pageSize = 25,
    sortBy = 'acq_date',
    sortOrder: 'asc' | 'desc' = 'desc'
  ): Promise<PaginatedObservations> => {
    const filtered = applyFilters(loadObservations(), filters);
    filtered.sort((a, b) => {
      const av = (a as unknown as Record<string, unknown>)[sortBy];
      const bv = (b as unknown as Record<string, unknown>)[sortBy];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const cmp = av < bv ? -1 : 1;
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    const total = filtered.length;
    const total_pages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total,
      page,
      page_size: pageSize,
      total_pages,
    };
  },

  getMapPoints: async (filters: Partial<ObservationFilters>, limit = 2000): Promise<MapPoint[]> => {
    return applyFilters(loadObservations(), filters)
      .slice(0, limit)
      .map((o) => ({
        id: o.id,
        latitude: o.latitude,
        longitude: o.longitude,
        acq_date: o.acq_date,
        acq_time: o.acq_time,
        satellite: o.satellite,
        instrument: o.instrument,
        confidence: o.confidence,
        confidence_label: o.confidence_label,
        brightness: o.brightness,
        frp: o.frp,
        daynight: o.daynight,
        region: o.region,
      }));
  },

  getObservationById: async (id: number): Promise<FireObservation> => {
    const found = loadObservations().find((o) => o.id === id);
    if (!found) throw new Error(`Observation #${id} not found.`);
    return found;
  },

  listDatasets: async (): Promise<DatasetImport[]> => loadImports(),

  previewDataset: async (file: File): Promise<DatasetPreview> => {
    const parsed = await parseFileClientSide(file);
    return {
      file_name: file.name,
      file_format: parsed.format,
      total_rows: parsed.total,
      valid_rows: parsed.rows.length,
      rejected_rows: parsed.rejected,
      detected_columns: parsed.columns,
      mapped_columns: {},
      missing_optional_columns: [],
      warnings: parsed.rejected > 0 ? [`Removed ${parsed.rejected} invalid row(s).`] : [],
      preview_rows: parsed.rows.slice(0, 10) as unknown as Record<string, unknown>[],
    };
  },

  uploadDataset: async (file: File, datasetName?: string, notes?: string): Promise<DatasetUploadResult> => {
    const parsed = await parseFileClientSide(file);
    const current = loadObservations();
    const imports = loadImports();
    const newImportId = imports.reduce((m, i) => Math.max(m, i.id), 0) + 1;
    const hashes = new Set(current.map((o) => o.observation_hash));
    let nextId = current.reduce((m, o) => Math.max(m, o.id), 0) + 1;
    let inserted = 0;
    let duplicates = 0;

    for (const row of parsed.rows) {
      if (hashes.has(row.observation_hash)) {
        duplicates += 1;
      } else {
        hashes.add(row.observation_hash);
        current.push({ ...row, id: nextId++, dataset_import_id: newImportId });
        inserted += 1;
      }
    }

    localStorage.setItem(STORAGE_OBS_KEY, JSON.stringify(current));
    const newImport: DatasetImport = {
      id: newImportId,
      dataset_name: datasetName || file.name,
      file_name: file.name,
      file_format: parsed.format,
      source_id: parsed.format === 'csv' ? 2 : 3,
      source_name: parsed.format === 'csv' ? 'User CSV Upload' : 'User GeoJSON Upload',
      provider: 'Browser Session Upload',
      total_rows: parsed.total,
      valid_rows: parsed.rows.length,
      inserted_rows: inserted,
      duplicate_rows: duplicates,
      rejected_rows: parsed.rejected,
      notes: notes ?? null,
      imported_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    };
    imports.unshift(newImport);
    localStorage.setItem(STORAGE_IMPORTS_KEY, JSON.stringify(imports));

    return {
      dataset_import: newImport,
      warnings: [],
      message: `Imported ${inserted} new observation(s) (${duplicates} duplicate(s) skipped).`,
    };
  },

  getSettings: async (): Promise<SettingsStatus> => ({
    app_name: 'TerraSense AI',
    app_env: 'static-web',
    database_path: 'Browser LocalStorage (Demo Mode)',
    total_observations: loadObservations().length,
    total_imports: loadImports().length,
    firms_api_configured: false,
    firms_api_key_masked: null,
    sample_data_available: true,
  }),

  reloadSampleDataset: async () => {
    localStorage.removeItem(STORAGE_OBS_KEY);
    localStorage.removeItem(STORAGE_IMPORTS_KEY);
    return { message: `Restored ${BUNDLED_SAMPLE_OBSERVATIONS.length} bundled sample observations.` };
  },

  deleteDataset: async (importId: number) => {
    const currentObs = loadObservations();
    const remainingObs = currentObs.filter((o) => o.dataset_import_id !== importId);
    const deletedCount = currentObs.length - remainingObs.length;
    localStorage.setItem(STORAGE_OBS_KEY, JSON.stringify(remainingObs));

    const imports = loadImports();
    const target = imports.find((i) => i.id === importId);
    const remainingImports = imports.filter((i) => i.id !== importId);
    localStorage.setItem(STORAGE_IMPORTS_KEY, JSON.stringify(remainingImports));

    return {
      message: `Deleted '${target?.dataset_name ?? `Dataset #${importId}`}' and ${deletedCount} observation(s).`,
      deleted_observations: deletedCount,
    };
  },
};
