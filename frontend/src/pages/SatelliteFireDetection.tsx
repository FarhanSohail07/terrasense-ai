import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye } from 'lucide-react';
import { FilterBar } from '../components/FilterBar';
import { ObservationDetailModal } from '../components/ObservationDetailModal';
import { api } from '../services/api';
import {
  DEFAULT_FILTERS,
  type FireObservation,
  type ObservationFilters,
  type PaginatedObservations,
} from '../types/fire';

type SortField =
  | 'id'
  | 'latitude'
  | 'longitude'
  | 'acq_date'
  | 'acq_time'
  | 'confidence'
  | 'satellite'
  | 'brightness'
  | 'frp';

export const SatelliteFireDetection: React.FC = () => {
  const [filters, setFilters] = useState<ObservationFilters>({ ...DEFAULT_FILTERS });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sortBy, setSortBy] = useState<SortField>('acq_date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [data, setData] = useState<PaginatedObservations | null>(null);
  const [satellites, setSatellites] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedObs, setSelectedObs] = useState<FireObservation | null>(null);

  useEffect(() => {
    api
      .getDashboardStats({})
      .then((stats) => {
        setSatellites(stats.available_satellites);
        setRegions(stats.available_regions);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getObservations(filters, page, pageSize, sortBy, sortOrder)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, page, pageSize, sortBy, sortOrder]);

  const handleFilterChange = (next: ObservationFilters) => {
    setFilters(next);
    setPage(1);
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
    setPage(1);
  };

  const SortHeader: React.FC<{ field: SortField; label: string }> = ({ field, label }) => (
    <th
      onClick={() => handleSort(field)}
      className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#3C4A42] cursor-pointer hover:text-[#006C49] select-none"
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {sortBy === field &&
          (sortOrder === 'asc' ? (
            <ArrowUp className="h-3.5 w-3.5 text-[#006C49]" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5 text-[#006C49]" />
          ))}
      </span>
    </th>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-headline text-2xl font-bold tracking-tight text-[#161D19]">
          Satellite Fire Detection Log
        </h2>
        <p className="text-sm text-[#3C4A42]">
          Search, sort, filter, and inspect individual satellite hotspot detections.
        </p>
      </div>

      <FilterBar
        filters={filters}
        onChange={handleFilterChange}
        satellites={satellites}
        regions={regions}
        showSearch={true}
      />

      {error && (
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          Error loading observations: {error}
        </div>
      )}

      <div className="rounded-2xl border border-[#BBCABF]/80 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#EEF6EE] border-b border-[#D7E6DB]">
              <tr>
                <SortHeader field="id" label="ID" />
                <SortHeader field="latitude" label="Latitude" />
                <SortHeader field="longitude" label="Longitude" />
                <SortHeader field="acq_date" label="Acq Date" />
                <SortHeader field="acq_time" label="Time" />
                <SortHeader field="confidence" label="Confidence" />
                <SortHeader field="satellite" label="Satellite" />
                <SortHeader field="brightness" label="Brightness" />
                <SortHeader field="frp" label="FRP (MW)" />
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#3C4A42]">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE3]">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-[#6C7A71]">
                    Loading observations...
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-[#6C7A71]">
                    No fire observations found matching your criteria.
                  </td>
                </tr>
              ) : (
                data.items.map((obs) => (
                  <tr
                    key={obs.id}
                    onClick={() => setSelectedObs(obs)}
                    className="hover:bg-[#F4FBF4] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-[#3C4A42]">#{obs.id}</td>
                    <td className="px-4 py-3 font-mono text-[#161D19]">
                      {obs.latitude.toFixed(4)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#161D19]">
                      {obs.longitude.toFixed(4)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#161D19]">{obs.acq_date}</td>
                    <td className="px-4 py-3 font-mono text-[#6C7A71]">{obs.acq_time ?? '—'}</td>
                    <td className="px-4 py-3">
                      {obs.confidence !== null ? (
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium font-mono border ${
                            obs.confidence >= 80
                              ? 'bg-red-50 text-[#A43A3A] border-red-200'
                              : obs.confidence >= 50
                              ? 'bg-orange-50 text-[#9D4300] border-orange-200'
                              : 'bg-emerald-50 text-[#006C49] border-emerald-200'
                          }`}
                        >
                          {obs.confidence}%
                        </span>
                      ) : (
                        <span className="text-[#6C7A71]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#161D19]">{obs.satellite ?? '—'}</td>
                    <td className="px-4 py-3 font-mono text-[#3C4A42]">
                      {obs.brightness !== null ? `${obs.brightness} K` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#3C4A42]">
                      {obs.frp !== null ? obs.frp : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedObs(obs);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#BBCABF] bg-[#EEF6EE] px-3 py-1 text-xs font-medium text-[#161D19] hover:border-[#006C49] hover:text-[#006C49]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-[#E3EAE3] bg-[#F4FBF4] text-xs text-[#3C4A42]">
            <div>
              Showing{' '}
              <span className="font-mono font-semibold text-[#161D19]">
                {data.total === 0 ? 0 : (data.page - 1) * data.page_size + 1}
              </span>{' '}
              –{' '}
              <span className="font-mono font-semibold text-[#161D19]">
                {Math.min(data.page * data.page_size, data.total)}
              </span>{' '}
              of <span className="font-mono font-semibold text-[#161D19]">{data.total}</span> observations
            </div>

            <div className="flex items-center gap-3">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-full border border-[#BBCABF] bg-white px-3 py-1 text-[#161D19]"
              >
                <option value={15}>15 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-full border border-[#BBCABF] bg-white p-1.5 hover:bg-[#EEF6EE] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 font-mono text-[#161D19]">
                  Page {data.page} / {data.total_pages}
                </span>
                <button
                  type="button"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
                  className="rounded-full border border-[#BBCABF] bg-white p-1.5 hover:bg-[#EEF6EE] disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <ObservationDetailModal
        observation={selectedObs}
        onClose={() => setSelectedObs(null)}
      />
    </div>
  );
};
