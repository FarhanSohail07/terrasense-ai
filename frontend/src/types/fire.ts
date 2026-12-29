export interface FireObservation {
  id: number;
  observation_hash: string;
  dataset_import_id: number | null;
  latitude: number;
  longitude: number;
  acq_date: string;
  acq_time: string | null;
  satellite: string | null;
  instrument: string | null;
  confidence: number | null;
  confidence_label: string | null;
  brightness: number | null;
  bright_t31: number | null;
  frp: number | null;
  daynight: string | null;
  region: string | null;
  raw_source: string | null;
  created_at: string;
}

export interface PaginatedObservations {
  items: FireObservation[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface MapPoint {
  id: number;
  latitude: number;
  longitude: number;
  acq_date: string;
  acq_time: string | null;
  satellite: string | null;
  instrument: string | null;
  confidence: number | null;
  confidence_label: string | null;
  brightness: number | null;
  frp: number | null;
  daynight: string | null;
  region: string | null;
}

export interface TrendPoint {
  date: string;
  count: number;
  high_confidence_count: number;
  avg_frp: number | null;
}

export interface ConfidenceBucket {
  label: string;
  count: number;
}

export interface SatelliteBreakdown {
  satellite: string;
  count: number;
}

export interface RegionBreakdown {
  region: string;
  count: number;
  avg_confidence: number | null;
  avg_frp: number | null;
}

export interface DashboardStats {
  total_observations: number;
  high_confidence_observations: number;
  unique_satellites: number;
  unique_regions: number;
  avg_confidence: number | null;
  avg_frp: number | null;
  max_frp: number | null;
  avg_brightness: number | null;
  date_range_start: string | null;
  date_range_end: string | null;
  available_satellites: string[];
  available_regions: string[];
  trends_over_time: TrendPoint[];
  confidence_distribution: ConfidenceBucket[];
  satellite_breakdown: SatelliteBreakdown[];
  region_breakdown: RegionBreakdown[];
}

export interface ObservationFilters {
  start_date: string;
  end_date: string;
  min_confidence: string;
  satellite: string;
  daynight: string;
  region: string;
  search: string;
}

export const DEFAULT_FILTERS: ObservationFilters = {
  start_date: '',
  end_date: '',
  min_confidence: '',
  satellite: 'all',
  daynight: 'all',
  region: 'all',
  search: '',
};

export interface DatasetPreview {
  file_name: string;
  file_format: string;
  total_rows: number;
  valid_rows: number;
  rejected_rows: number;
  detected_columns: string[];
  mapped_columns: Record<string, string>;
  missing_optional_columns: string[];
  warnings: string[];
  preview_rows: Record<string, unknown>[];
}

export interface DatasetImport {
  id: number;
  dataset_name: string;
  file_name: string;
  file_format: string;
  source_id: number | null;
  source_name: string | null;
  provider: string | null;
  total_rows: number;
  valid_rows: number;
  inserted_rows: number;
  duplicate_rows: number;
  rejected_rows: number;
  notes: string | null;
  imported_at: string;
}

export interface DatasetUploadResult {
  dataset_import: DatasetImport;
  warnings: string[];
  message: string;
}

export interface SettingsStatus {
  app_name: string;
  app_env: string;
  database_path: string;
  total_observations: number;
  total_imports: number;
  firms_api_configured: boolean;
  firms_api_key_masked: string | null;
  sample_data_available: boolean;
}
