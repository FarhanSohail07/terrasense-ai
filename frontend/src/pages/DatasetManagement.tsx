import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  FileSpreadsheet,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import type { DatasetImport, DatasetPreview } from '../types/fire';

export const DatasetManagement: React.FC = () => {
  const [datasets, setDatasets] = useState<DatasetImport[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [notes, setNotes] = useState('');

  const [preview, setPreview] = useState<DatasetPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [firmsSource, setFirmsSource] = useState('VIIRS_SNPP_NRT');
  const [firmsArea, setFirmsArea] = useState('world');
  const [firmsDays, setFirmsDays] = useState(1);
  const [fetchingFirms, setFetchingFirms] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadDatasets = () => {
    setLoadingList(true);
    api
      .listDatasets()
      .then((res) => setDatasets(res))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoadingList(false));
  };

  useEffect(() => {
    loadDatasets();
  }, []);

  const handleDeleteDataset = async (d: DatasetImport) => {
    setDeletingId(d.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.deleteDataset(d.id);
      setSuccessMsg(res.message);
      loadDatasets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete dataset');
    } finally {
      setDeletingId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPreview(null);
    setError(null);
    setSuccessMsg(null);
    if (file && !datasetName) {
      setDatasetName(file.name.replace(/\.(csv|geojson|json)$/i, ''));
    }
  };

  const handlePreview = async () => {
    if (!selectedFile) return;
    setPreviewing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.previewDataset(selectedFile);
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewing(false);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.uploadDataset(
        selectedFile,
        datasetName.trim() || undefined,
        notes.trim() || undefined
      );
      setSuccessMsg(res.message);
      setPreview(null);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setDatasetName('');
      setNotes('');
      loadDatasets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleFetchFirms = async () => {
    setFetchingFirms(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.fetchFirmsLive(firmsSource, firmsArea, firmsDays);
      setSuccessMsg(res.message);
      loadDatasets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'NASA FIRMS fetch failed');
    } finally {
      setFetchingFirms(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-headline text-2xl font-bold tracking-tight text-[#161D19]">
          Dataset Management
        </h2>
        <p className="text-sm text-[#3C4A42]">
          Import CSV or GeoJSON satellite fire datasets with schema validation, preview, and deduplication.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-[#006C49]">
          <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload Card */}
        <div className="lg:col-span-2 rounded-2xl border border-[#BBCABF]/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#006C49]" />
            <h3 className="text-base font-semibold text-[#161D19]">Upload CSV or GeoJSON Dataset</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3C4A42] mb-1">
                Dataset File (.csv, .geojson, .json)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.geojson,.json"
                onChange={handleFileChange}
                className="block w-full text-sm text-[#3C4A42] file:mr-3 file:rounded-full file:border file:border-[#BBCABF] file:bg-[#EEF6EE] file:px-4 file:py-2 file:text-xs file:font-medium file:text-[#161D19] hover:file:bg-[#E3EAE3]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3C4A42] mb-1">
                Dataset Label (Optional)
              </label>
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder="e.g. India VIIRS Dec 2026"
                className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] focus:border-[#006C49] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3C4A42] mb-1">
              Notes / Provenance (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Source notes or region description..."
              className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] focus:border-[#006C49] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={!selectedFile || previewing}
              onClick={handlePreview}
              className="inline-flex items-center gap-2 rounded-full border border-[#BBCABF] bg-[#EEF6EE] hover:bg-[#E3EAE3] px-4 py-2 text-sm font-medium text-[#161D19] disabled:opacity-40 transition-colors cursor-pointer"
            >
              {previewing ? 'Validating...' : 'Preview Before Import'}
            </button>

            <button
              type="button"
              disabled={!selectedFile || uploading}
              onClick={handleUpload}
              className="inline-flex items-center gap-2 rounded-full bg-[#006C49] hover:bg-[#005538] px-5 py-2 text-sm font-medium text-white disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              {uploading ? 'Importing...' : 'Import into Database'}
            </button>
          </div>
        </div>

        {/* Optional NASA FIRMS Live Fetch */}
        <div className="rounded-2xl border border-[#BBCABF]/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <CloudDownload className="h-5 w-5 text-[#0284C7]" />
            <h3 className="text-base font-semibold text-[#161D19]">NASA FIRMS Live API</h3>
          </div>
          <p className="text-xs text-[#3C4A42]">
            Optional live retrieval when <code className="text-[#006C49] font-semibold">FIRMS_MAP_KEY</code> is
            configured in Settings or <code className="text-[#006C49] font-semibold">.env</code>.
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#3C4A42] mb-1">Product</label>
              <select
                value={firmsSource}
                onChange={(e) => setFirmsSource(e.target.value)}
                className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19]"
              >
                <option value="VIIRS_SNPP_NRT">VIIRS Suomi NPP (NRT)</option>
                <option value="VIIRS_NOAA20_NRT">VIIRS NOAA-20 (NRT)</option>
                <option value="MODIS_NRT">MODIS (NRT)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#3C4A42] mb-1">Area / BBox</label>
                <input
                  type="text"
                  value={firmsArea}
                  onChange={(e) => setFirmsArea(e.target.value)}
                  className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4A42] mb-1">Days (1-5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={firmsDays}
                  onChange={(e) => setFirmsDays(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] font-mono"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={fetchingFirms}
              onClick={handleFetchFirms}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-sky-300 bg-sky-50 hover:bg-sky-100 px-4 py-2 text-sm font-medium text-sky-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${fetchingFirms ? 'animate-spin' : ''}`} />
              {fetchingFirms ? 'Fetching...' : 'Fetch Live FIRMS Data'}
            </button>
          </div>
        </div>
      </div>

      {/* Preview Panel */}
      {preview && (
        <div className="rounded-2xl border border-[#006C49]/40 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#161D19]">
                Pre-Import Validation Preview: {preview.file_name}
              </h3>
              <p className="text-xs text-[#3C4A42]">
                Format: <span className="uppercase font-mono">{preview.file_format}</span> ·
                Total Rows: <span className="font-mono font-semibold">{preview.total_rows}</span> ·
                Valid: <span className="font-mono font-semibold text-[#006C49]">{preview.valid_rows}</span> ·
                Rejected: <span className="font-mono font-semibold text-[#9D4300]">{preview.rejected_rows}</span>
              </p>
            </div>
          </div>

          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              {preview.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#D7E6DB]">
            <table className="w-full text-xs">
              <thead className="bg-[#EEF6EE] text-[#3C4A42]">
                <tr>
                  <th className="px-3 py-2 text-left">Latitude</th>
                  <th className="px-3 py-2 text-left">Longitude</th>
                  <th className="px-3 py-2 text-left">Acq Date</th>
                  <th className="px-3 py-2 text-left">Time</th>
                  <th className="px-3 py-2 text-left">Satellite</th>
                  <th className="px-3 py-2 text-left">Confidence</th>
                  <th className="px-3 py-2 text-left">FRP</th>
                  <th className="px-3 py-2 text-left">Region</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAE3] font-mono">
                {preview.preview_rows.map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">{String(row.latitude ?? '')}</td>
                    <td className="px-3 py-2">{String(row.longitude ?? '')}</td>
                    <td className="px-3 py-2">{String(row.acq_date ?? '')}</td>
                    <td className="px-3 py-2">{String(row.acq_time ?? '—')}</td>
                    <td className="px-3 py-2">{String(row.satellite ?? '—')}</td>
                    <td className="px-3 py-2">
                      {row.confidence !== null && row.confidence !== undefined
                        ? `${row.confidence}%`
                        : '—'}
                    </td>
                    <td className="px-3 py-2">{String(row.frp ?? '—')}</td>
                    <td className="px-3 py-2 font-sans">{String(row.region ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import History Table */}
      <div className="rounded-2xl border border-[#BBCABF]/80 bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E3EAE3] bg-[#F4FBF4]">
          <h3 className="text-base font-semibold text-[#161D19]">Imported Datasets &amp; Provenance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#EEF6EE] text-xs uppercase text-[#3C4A42]">
              <tr>
                <th className="px-4 py-3 text-left">Dataset Name</th>
                <th className="px-4 py-3 text-left">Format</th>
                <th className="px-4 py-3 text-left">Source</th>
                <th className="px-4 py-3 text-right">Inserted</th>
                <th className="px-4 py-3 text-right">Duplicates</th>
                <th className="px-4 py-3 text-right">Rejected</th>
                <th className="px-4 py-3 text-left">Imported At (UTC)</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE3]">
              {loadingList ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#6C7A71]">
                    Loading dataset history...
                  </td>
                </tr>
              ) : datasets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#6C7A71]">
                    No datasets imported yet.
                  </td>
                </tr>
              ) : (
                datasets.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F4FBF4]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#161D19]">{d.dataset_name}</div>
                      <div className="text-xs text-[#6C7A71] font-mono">{d.file_name}</div>
                    </td>
                    <td className="px-4 py-3 uppercase font-mono text-xs text-[#3C4A42]">
                      {d.file_format}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#3C4A42]">
                      {d.source_name ?? 'Unknown'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#006C49]">
                      {d.inserted_rows}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#6C7A71]">
                      {d.duplicate_rows}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#9D4300]">
                      {d.rejected_rows}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#6C7A71]">{d.imported_at}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={deletingId === d.id}
                        onClick={() => handleDeleteDataset(d)}
                        className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1 text-xs font-medium text-[#A43A3A] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingId === d.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
