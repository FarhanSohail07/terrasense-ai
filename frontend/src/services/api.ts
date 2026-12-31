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
import { staticFallback } from './staticFallback';
import { getStoredAuthToken } from '../contexts/AuthContext';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
const IS_GITHUB_PAGES =
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

function buildFilterParams(
  filters: Partial<ObservationFilters>,
  extra?: Record<string, string | number>
): string {
  const params = new URLSearchParams();
  if (filters.start_date) params.set('start_date', filters.start_date);
  if (filters.end_date) params.set('end_date', filters.end_date);
  if (filters.min_confidence !== undefined && filters.min_confidence !== '') {
    params.set('min_confidence', String(filters.min_confidence));
  }
  if (filters.satellite && filters.satellite !== 'all') {
    params.set('satellite', filters.satellite);
  }
  if (filters.daynight && filters.daynight !== 'all') {
    params.set('daynight', filters.daynight);
  }
  if (filters.region && filters.region !== 'all') {
    params.set('region', filters.region);
  }
  if (filters.search && filters.search.trim()) {
    params.set('search', filters.search.trim());
  }
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredAuthToken();
  const headers = new Headers(options?.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${url}`, { ...options, headers });
  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent('terrasense:auth-expired'));
  }
  if (!res.ok) {
    let detail = `Request failed with status ${res.status}`;
    try {
      const body = await res.json();
      if (body && typeof body.detail === 'string') {
        detail = body.detail;
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

async function withFallback<T>(remoteCall: () => Promise<T>, fallbackCall: () => Promise<T>): Promise<T> {
  if (IS_GITHUB_PAGES && !API_BASE) {
    return fallbackCall();
  }
  try {
    return await remoteCall();
  } catch (err) {
    // Only fall back on network/static-host errors, not explicit 400 validation errors from FastAPI
    if (err instanceof TypeError || (err instanceof Error && err.message.includes('status 404'))) {
      return fallbackCall();
    }
    throw err;
  }
}

export const api = {
  getHealth: () =>
    withFallback(
      () =>
        requestJson<{
          status: string;
          app_name: string;
          database: string;
          observations_count: number;
        }>('/api/health'),
      () => staticFallback.getHealth()
    ),

  getDashboardStats: (filters: Partial<ObservationFilters>) =>
    withFallback(
      () => requestJson<DashboardStats>(`/api/dashboard/stats${buildFilterParams(filters)}`),
      () => staticFallback.getDashboardStats(filters)
    ),

  getObservations: (
    filters: Partial<ObservationFilters>,
    page = 1,
    pageSize = 25,
    sortBy = 'acq_date',
    sortOrder: 'asc' | 'desc' = 'desc'
  ) =>
    withFallback(
      () =>
        requestJson<PaginatedObservations>(
          `/api/observations${buildFilterParams(filters, {
            page,
            page_size: pageSize,
            sort_by: sortBy,
            sort_order: sortOrder,
          })}`
        ),
      () => staticFallback.getObservations(filters, page, pageSize, sortBy, sortOrder)
    ),

  getMapPoints: (filters: Partial<ObservationFilters>, limit = 2000) =>
    withFallback(
      () =>
        requestJson<MapPoint[]>(
          `/api/observations/map${buildFilterParams(filters, { limit })}`
        ),
      () => staticFallback.getMapPoints(filters, limit)
    ),

  getObservationById: (id: number) =>
    withFallback(
      () => requestJson<FireObservation>(`/api/observations/${id}`),
      () => staticFallback.getObservationById(id)
    ),

  listDatasets: () =>
    withFallback(
      () => requestJson<DatasetImport[]>('/api/datasets'),
      () => staticFallback.listDatasets()
    ),

  previewDataset: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return withFallback(
      () =>
        requestJson<DatasetPreview>('/api/datasets/preview', {
          method: 'POST',
          body: form,
        }),
      () => staticFallback.previewDataset(file)
    );
  },

  uploadDataset: (file: File, datasetName?: string, notes?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (datasetName) form.append('dataset_name', datasetName);
    if (notes) form.append('notes', notes);
    return withFallback(
      () =>
        requestJson<DatasetUploadResult>('/api/datasets/upload', {
          method: 'POST',
          body: form,
        }),
      () => staticFallback.uploadDataset(file, datasetName, notes)
    );
  },

  fetchFirmsLive: (source: string, area: string, dayRange: number) => {
    if (IS_GITHUB_PAGES && !API_BASE) {
      return Promise.reject(
        new Error('Live NASA FIRMS API proxy requires the local FastAPI backend.')
      );
    }
    return requestJson<DatasetUploadResult>('/api/datasets/fetch-firms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, area, day_range: dayRange }),
    });
  },

  reloadSampleDataset: () =>
    withFallback(
      () =>
        requestJson<{ message: string }>('/api/datasets/reload-sample', {
          method: 'POST',
        }),
      () => staticFallback.reloadSampleDataset()
    ),

  deleteDataset: (importId: number) =>
    withFallback(
      () =>
        requestJson<{ message: string; deleted_observations: number }>(
          `/api/datasets/${importId}`,
          { method: 'DELETE' }
        ),
      () => staticFallback.deleteDataset(importId)
    ),

  getSettings: () =>
    withFallback(
      () => requestJson<SettingsStatus>('/api/settings'),
      () => staticFallback.getSettings()
    ),

  updateSettings: (firmsMapKey: string) => {
    if (IS_GITHUB_PAGES && !API_BASE) {
      return Promise.reject(
        new Error('API key persistence is available when running with the local FastAPI backend.')
      );
    }
    return requestJson<SettingsStatus>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firms_map_key: firmsMapKey }),
    });
  },
};
