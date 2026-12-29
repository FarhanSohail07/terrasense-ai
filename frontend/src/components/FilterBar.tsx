import React from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { DEFAULT_FILTERS, type ObservationFilters } from '../types/fire';

interface FilterBarProps {
  filters: ObservationFilters;
  onChange: (next: ObservationFilters) => void;
  satellites: string[];
  regions: string[];
  showSearch?: boolean;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  onChange,
  satellites,
  regions,
  showSearch = false,
}) => {
  const update = (key: keyof ObservationFilters, value: string) => {
    onChange({ ...filters, [key]: value });
  };

  const hasActiveFilters =
    filters.start_date !== '' ||
    filters.end_date !== '' ||
    filters.min_confidence !== '' ||
    filters.satellite !== 'all' ||
    filters.daynight !== 'all' ||
    filters.region !== 'all' ||
    filters.search !== '';

  return (
    <div className="rounded-2xl border border-[#BBCABF]/80 bg-white/95 backdrop-blur-md p-3.5 sm:p-4 shadow-xs">
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 sm:gap-3 items-end">
        {showSearch && (
          <div className="col-span-2">
            <label className="block text-xs font-medium text-[#3C4A42] mb-1">
              Search ID / Satellite / Region
            </label>
            <div className="relative">
              <Search className="h-4 w-4 text-[#6C7A71] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => update('search', e.target.value)}
                placeholder="Search observations..."
                className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] pl-9 pr-3 py-2 text-sm text-[#161D19] placeholder-[#6C7A71] focus:border-[#006C49] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#3C4A42] mb-1">Start Date</label>
          <input
            type="date"
            value={filters.start_date}
            onChange={(e) => update('start_date', e.target.value)}
            className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] focus:border-[#006C49] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3C4A42] mb-1">End Date</label>
          <input
            type="date"
            value={filters.end_date}
            onChange={(e) => update('end_date', e.target.value)}
            className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] focus:border-[#006C49] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3C4A42] mb-1">Min Confidence (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            placeholder="e.g. 50"
            value={filters.min_confidence}
            onChange={(e) => update('min_confidence', e.target.value)}
            className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] placeholder-[#6C7A71] focus:border-[#006C49] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3C4A42] mb-1">Satellite</label>
          <select
            value={filters.satellite}
            onChange={(e) => update('satellite', e.target.value)}
            className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] focus:border-[#006C49] focus:outline-none"
          >
            <option value="all">All Satellites</option>
            {satellites.map((sat) => (
              <option key={sat} value={sat}>
                {sat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3C4A42] mb-1">Day / Night</label>
          <select
            value={filters.daynight}
            onChange={(e) => update('daynight', e.target.value)}
            className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] focus:border-[#006C49] focus:outline-none"
          >
            <option value="all">Day &amp; Night</option>
            <option value="D">Day (D)</option>
            <option value="N">Night (N)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3C4A42] mb-1">Region</label>
          <select
            value={filters.region}
            onChange={(e) => update('region', e.target.value)}
            className="w-full rounded-xl border border-[#BBCABF] bg-[#F4FBF4] px-3 py-2 text-sm text-[#161D19] focus:border-[#006C49] focus:outline-none"
          >
            <option value="all">All Regions</option>
            {regions.map((reg) => (
              <option key={reg} value={reg}>
                {reg}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end col-span-2 sm:col-span-1">
          <button
            type="button"
            disabled={!hasActiveFilters}
            onClick={() => onChange({ ...DEFAULT_FILTERS })}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#BBCABF] bg-[#EEF6EE] px-3 py-2 text-sm font-medium text-[#161D19] hover:bg-[#E3EAE3] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <RotateCcw className="h-4 w-4 text-[#006C49]" />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
};
