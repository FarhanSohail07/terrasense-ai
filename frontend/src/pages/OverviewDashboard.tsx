import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Flame, Satellite, ShieldAlert } from 'lucide-react';
import { FilterBar } from '../components/FilterBar';
import { api } from '../services/api';
import {
  DEFAULT_FILTERS,
  type DashboardStats,
  type ObservationFilters,
} from '../types/fire';

const CHART_COLORS = ['#006C49', '#10B981', '#EC6A06', '#DC2626', '#0284C7', '#6C7A71'];

export const OverviewDashboard: React.FC = () => {
  const [filters, setFilters] = useState<ObservationFilters>({ ...DEFAULT_FILTERS });
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getDashboardStats(filters)
      .then((data) => {
        if (active) setStats(data);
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
  }, [filters]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-[#161D19]">
            Environmental Intelligence Analytics
          </h2>
          <p className="text-sm text-[#3C4A42]">
            Real-time telemetry and statistical summaries computed from stored satellite fire hotspot observations.
          </p>
        </div>
        {stats?.date_range_start && stats?.date_range_end && (
          <div className="rounded-full border border-[#BBCABF] bg-white px-4 py-1.5 text-xs text-[#3C4A42] font-mono shadow-xs">
            Window: {stats.date_range_start} &rarr; {stats.date_range_end}
          </div>
        )}
      </div>

      <FilterBar
        filters={filters}
        onChange={setFilters}
        satellites={stats?.available_satellites ?? []}
        regions={stats?.available_regions ?? []}
      />

      {error && (
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          Failed to load dashboard statistics: {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Total Hotspot Observations"
          value={loading ? '...' : String(stats?.total_observations ?? 0)}
          subtitle={
            stats?.unique_regions ? `Across ${stats.unique_regions} region(s)` : 'No records'
          }
          icon={<Flame className="h-5 w-5 text-[#006C49]" />}
        />
        <KpiCard
          title="High-Confidence Detections"
          value={loading ? '...' : String(stats?.high_confidence_observations ?? 0)}
          subtitle={
            stats && stats.total_observations > 0
              ? `${Math.round(
                  (stats.high_confidence_observations / stats.total_observations) * 100
                )}% of filtered observations (≥80%)`
              : 'Confidence ≥80%'
          }
          icon={<ShieldAlert className="h-5 w-5 text-[#DC2626]" />}
        />
        <KpiCard
          title="Unique Satellite Sources"
          value={loading ? '...' : String(stats?.unique_satellites ?? 0)}
          subtitle={
            stats?.available_satellites.length
              ? stats.available_satellites.join(', ')
              : 'No satellite metadata'
          }
          icon={<Satellite className="h-5 w-5 text-[#0284C7]" />}
        />
        <KpiCard
          title="Fire Radiative Power (FRP)"
          value={
            loading
              ? '...'
              : stats?.avg_frp !== null && stats?.avg_frp !== undefined
              ? `${stats.avg_frp} MW`
              : 'N/A'
          }
          subtitle={
            stats?.max_frp !== null && stats?.max_frp !== undefined
              ? `Peak FRP: ${stats.max_frp} MW · Avg Brightness: ${stats.avg_brightness ?? 'N/A'} K`
              : 'FRP field unavailable'
          }
          icon={<Activity className="h-5 w-5 text-[#EC6A06]" />}
        />
      </div>

      {/* Charts */}
      {!loading && stats && stats.total_observations === 0 ? (
        <div className="rounded-2xl border border-[#BBCABF] bg-white p-12 text-center shadow-xs">
          <p className="text-[#161D19] font-medium">
            No observations match the selected filters.
          </p>
          <p className="text-sm text-[#6C7A71] mt-1">
            Adjust or reset your filters, or upload a new dataset in Datasets.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Detection Trends Over Time */}
          <div className="rounded-2xl border border-[#BBCABF]/80 bg-white p-4 sm:p-5 shadow-xs min-w-0">
            <h3 className="text-sm font-semibold text-[#161D19] mb-1">Detection Trends Over Time</h3>
            <p className="text-xs text-[#6C7A71] mb-4">
              Daily hotspot count vs. high-confidence detections
            </p>
            <div className="h-64 sm:h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={stats?.trends_over_time ?? []}>
                  <defs>
                    <linearGradient id="totalGradLight" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3EAE3" />
                  <XAxis dataKey="date" stroke="#6C7A71" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#6C7A71" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#BBCABF',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#161D19',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    name="Total Detections"
                    stroke="#006C49"
                    strokeWidth={2}
                    fill="url(#totalGradLight)"
                  />
                  <Area
                    type="monotone"
                    dataKey="high_confidence_count"
                    name="High Confidence"
                    stroke="#DC2626"
                    strokeWidth={2}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Confidence Distribution */}
          <div className="rounded-2xl border border-[#BBCABF]/80 bg-white p-4 sm:p-5 shadow-xs min-w-0">
            <h3 className="text-sm font-semibold text-[#161D19] mb-1">Confidence Distribution</h3>
            <p className="text-xs text-[#6C7A71] mb-4">
              Normalized observation confidence tiers
            </p>
            <div className="h-64 sm:h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={stats?.confidence_distribution ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3EAE3" />
                  <XAxis dataKey="label" stroke="#6C7A71" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#6C7A71" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#BBCABF',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#161D19',
                    }}
                  />
                  <Bar dataKey="count" name="Observations" radius={[6, 6, 0, 0]}>
                    {(stats?.confidence_distribution ?? []).map((entry, idx) => {
                      const color = entry.label.startsWith('High')
                        ? '#DC2626'
                        : entry.label.startsWith('Nominal')
                        ? '#EC6A06'
                        : entry.label.startsWith('Low')
                        ? '#10B981'
                        : '#6C7A71';
                      return <Cell key={idx} fill={color} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Geographical Distribution */}
          <div className="rounded-2xl border border-[#BBCABF]/80 bg-white p-4 sm:p-5 shadow-xs min-w-0">
            <h3 className="text-sm font-semibold text-[#161D19] mb-1">Geographical Distribution</h3>
            <p className="text-xs text-[#6C7A71] mb-4">Hotspot counts by macro-region</p>
            <div className="h-64 sm:h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={stats?.region_breakdown ?? []}
                  layout="vertical"
                  margin={{ left: 4, right: 12 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3EAE3" />
                  <XAxis type="number" stroke="#6C7A71" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="region"
                    stroke="#3C4A42"
                    width={108}
                    tick={{ fontSize: 10 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#BBCABF',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#161D19',
                    }}
                  />
                  <Bar dataKey="count" name="Hotspots" fill="#006C49" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Satellite Source Breakdown */}
          <div className="rounded-2xl border border-[#BBCABF]/80 bg-white p-4 sm:p-5 shadow-xs min-w-0">
            <h3 className="text-sm font-semibold text-[#161D19] mb-1">Satellite Source Breakdown</h3>
            <p className="text-xs text-[#6C7A71] mb-3">Observations per satellite platform</p>
            <div className="h-52 sm:h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={stats?.satellite_breakdown ?? []}
                    dataKey="count"
                    nameKey="satellite"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {(stats?.satellite_breakdown ?? []).map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#BBCABF',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#161D19',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[#3C4A42]">
              {(stats?.satellite_breakdown ?? []).map((entry, idx) => (
                <span key={entry.satellite} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="font-medium text-[#161D19]">{entry.satellite}</span>
                  <span className="font-mono text-[#6C7A71]">({entry.count})</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const KpiCard: React.FC<{
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}> = ({ title, value, subtitle, icon }) => (
  <div className="rounded-2xl border border-[#BBCABF]/80 bg-white p-5 shadow-xs flex flex-col justify-between">
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium uppercase tracking-wider text-[#3C4A42]">{title}</span>
      <div className="rounded-xl bg-[#EEF6EE] border border-[#D7E6DB] p-2">{icon}</div>
    </div>
    <div className="mt-3 text-3xl font-bold text-[#161D19] font-mono">{value}</div>
    <div className="mt-1.5 text-xs text-[#6C7A71] truncate" title={subtitle}>
      {subtitle}
    </div>
  </div>
);
