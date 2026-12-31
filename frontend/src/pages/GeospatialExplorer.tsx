import React, { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Layers, RotateCcw } from 'lucide-react';
import { FireMap } from '../components/FireMap';
import { ObservationDetailModal } from '../components/ObservationDetailModal';
import { api } from '../services/api';
import {
  DEFAULT_FILTERS,
  type DashboardStats,
  type FireObservation,
  type MapPoint,
  type ObservationFilters,
} from '../types/fire';

type QuickChip = 'all' | 'VIIRS' | 'MODIS' | 'high';

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return isDesktop;
}

export const GeospatialExplorer: React.FC = () => {
  const isDesktop = useIsDesktop();
  const [filters, setFilters] = useState<ObservationFilters>({ ...DEFAULT_FILTERS });
  const [quickChip, setQuickChip] = useState<QuickChip>('all');
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [feedItems, setFeedItems] = useState<FireObservation[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [selectedObs, setSelectedObs] = useState<FireObservation | null>(null);
  const [flyTrigger, setFlyTrigger] = useState<{ id: number; seq: number } | null>(null);
  const [modalObs, setModalObs] = useState<FireObservation | null>(null);
  const [enableClustering, setEnableClustering] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      api.getMapPoints(filters, 2000),
      api.getDashboardStats(filters),
      api.getObservations(filters, 1, 20, 'frp', 'desc'),
    ])
      .then(([mapPts, dashStats, obsPage]) => {
        if (!active) return;
        setPoints(mapPts);
        setStats(dashStats);
        setFeedItems(obsPage.items);
        if (obsPage.items.length > 0) {
          setSelectedObs((prev) =>
            prev && obsPage.items.some((i) => i.id === prev.id) ? prev : obsPage.items[0]
          );
        } else {
          setSelectedObs(null);
        }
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

  const filteredFeed = useMemo(() => {
    return feedItems
      .filter((item) => {
        if (quickChip === 'VIIRS') return (item.instrument ?? '').toUpperCase().includes('VIIRS');
        if (quickChip === 'MODIS') return (item.instrument ?? '').toUpperCase().includes('MODIS');
        if (quickChip === 'high') return (item.confidence ?? 0) >= 80;
        return true;
      })
      .slice(0, 4);
  }, [feedItems, quickChip]);

  const visiblePoints = useMemo(() => {
    if (quickChip === 'all') return points;
    return points.filter((p) => {
      if (quickChip === 'VIIRS') return (p.instrument ?? '').toUpperCase().includes('VIIRS');
      if (quickChip === 'MODIS') return (p.instrument ?? '').toUpperCase().includes('MODIS');
      if (quickChip === 'high') return (p.confidence ?? 0) >= 80;
      return true;
    });
  }, [points, quickChip]);

  const resolveObservation = async (id: number): Promise<FireObservation | null> => {
    const existing = feedItems.find((i) => i.id === id);
    if (existing) return existing;
    try {
      return await api.getObservationById(id);
    } catch {
      return null;
    }
  };

  const handleSelectMapObservation = async (id: number) => {
    const obs = await resolveObservation(id);
    if (obs) setSelectedObs(obs);
  };

  const handleInspectMapObservation = async (id: number) => {
    const obs = await resolveObservation(id);
    if (obs) {
      setSelectedObs(obs);
      setModalObs(obs);
    }
  };

  const confidenceBreakdown = useMemo(() => {
    const total = stats?.total_observations || 0;
    if (!total || !stats) return { high: 0, nominal: 0, low: 0 };
    const getCount = (prefix: string) =>
      stats.confidence_distribution.find((b) => b.label.startsWith(prefix))?.count ?? 0;
    return {
      high: Math.round((getCount('High') / total) * 100),
      nominal: Math.round((getCount('Nominal') / total) * 100),
      low: Math.round((getCount('Low') / total) * 100),
    };
  }, [stats]);

  const intensityPct = selectedObs?.confidence ?? 0;

  return (
    <div className="relative w-full min-h-[calc(100dvh-56px)] lg:min-h-[100dvh] flex flex-col justify-between pt-2 lg:pt-20 pb-4 px-3 sm:px-6 gap-3">
      {/* Mount EXACTLY ONE Leaflet map instance based on viewport */}
      {isDesktop ? (
        <div className="fixed inset-0 z-0">
          <FireMap
            points={visiblePoints}
            selectedId={selectedObs?.id ?? null}
            flyTrigger={flyTrigger}
            fitRegionKey={filters.region}
            onSelectObservation={handleSelectMapObservation}
            onInspectObservation={handleInspectMapObservation}
            enableClustering={enableClustering}
            heightClass="h-full"
            showLegend={false}
            showZoomButtons={true}
            zoomLayout="desktop-top-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#F4FBF4]/50 via-transparent to-[#F4FBF4]/65" />
        </div>
      ) : (
        <div className="relative z-10 rounded-2xl overflow-hidden border border-[#BBCABF] shadow-sm bg-white">
          <FireMap
            points={visiblePoints}
            selectedId={selectedObs?.id ?? null}
            flyTrigger={flyTrigger}
            fitRegionKey={filters.region}
            onSelectObservation={handleSelectMapObservation}
            onInspectObservation={handleInspectMapObservation}
            enableClustering={enableClustering}
            heightClass="h-[300px] sm:h-[380px]"
            showLegend={true}
            showZoomButtons={true}
            zoomLayout="mobile-corner"
          />
        </div>
      )}

      {/* Main HUD Workspace */}
      <div className="relative z-10 max-w-[1600px] w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start lg:pointer-events-none">
        {/* Left Rail: Thermal Telemetry & Detected Anomalies */}
        <aside className="lg:col-span-3 flex flex-col gap-3 lg:pointer-events-auto min-w-0">
          {/* Thermal Telemetry Card */}
          <article className="rounded-2xl bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 p-4 shadow-sm flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="font-headline text-base sm:text-lg font-semibold text-[#161D19] truncate">
                  Thermal Telemetry
                </h1>
                <p className="text-xs text-[#3C4A42] truncate">
                  {filters.region === 'all' ? 'Global Active Hotspots' : filters.region}
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-[#10B981]/15 text-[#006C49] border border-[#10B981]/30 px-2.5 py-0.5 font-mono text-[11px] font-medium shrink-0">
                LIVE
              </span>
            </header>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#EEF6EE]/90 border border-[#D7E6DB] p-3">
                <p className="text-[11px] font-medium text-[#3C4A42]">Active Hotspots</p>
                <p className="mt-1 font-headline text-xl sm:text-2xl font-semibold text-[#161D19] tabular-nums">
                  {loading ? '...' : stats?.total_observations ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-[#EEF6EE]/90 border border-[#D7E6DB] p-3">
                <p className="text-[11px] font-medium text-[#3C4A42]">Peak FRP</p>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-headline text-xl sm:text-2xl font-semibold text-[#A43A3A] tabular-nums">
                    {loading ? '...' : stats?.max_frp ?? '—'}
                  </span>
                  <span className="font-mono text-[11px] text-[#6C7A71]">MW</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#EEF6EE]/90 border border-[#D7E6DB] p-3">
                <p className="text-[11px] font-medium text-[#3C4A42]">Avg Brightness</p>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono text-sm font-semibold text-[#161D19] tabular-nums">
                    {loading ? '...' : stats?.avg_brightness ?? '—'}
                  </span>
                  <span className="font-mono text-[11px] text-[#6C7A71]">K</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#EEF6EE]/90 border border-[#D7E6DB] p-3">
                <p className="text-[11px] font-medium text-[#3C4A42]">High Conf.</p>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono text-sm font-semibold text-[#006C49] tabular-nums">
                    {loading ? '...' : stats?.high_confidence_observations ?? 0}
                  </span>
                  <span className="font-mono text-[11px] text-[#6C7A71]">obs</span>
                </div>
              </div>
            </div>
          </article>

          {/* Detected Anomalies Feed */}
          <section className="rounded-2xl bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#161D19]">Detected Anomalies</h2>
              <span className="font-mono text-xs text-[#6C7A71]">{filteredFeed.length} shown</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'VIIRS', label: 'VIIRS' },
                  { id: 'MODIS', label: 'MODIS' },
                  { id: 'high', label: 'High Conf.' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setQuickChip(chip.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    quickChip === chip.id
                      ? 'bg-[#006C49] text-white'
                      : 'bg-[#EEF6EE] text-[#3C4A42] border border-[#D7E6DB] hover:bg-[#E3EAE3]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              {filteredFeed.length === 0 ? (
                <p className="text-xs text-[#6C7A71] py-4 text-center">
                  No hotspots match this filter.
                </p>
              ) : (
                filteredFeed.map((item) => {
                  const isSelected = selectedObs?.id === item.id;
                  const confLabel = (item.confidence_label ?? 'unknown').toUpperCase();
                  const confColor =
                    (item.confidence ?? 0) >= 80
                      ? 'text-[#A43A3A]'
                      : (item.confidence ?? 0) >= 50
                      ? 'text-[#9D4300]'
                      : 'text-[#006C49]';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedObs(item);
                        setFlyTrigger({ id: item.id, seq: Date.now() });
                      }}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer w-full ${
                        isSelected
                          ? 'bg-[#EEF6EE] border-[#006C49] shadow-xs'
                          : 'bg-white/90 border-[#D7E6DB] hover:bg-[#F4FBF4]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#161D19] truncate">
                          {item.region ?? 'Global'} · #{item.id}
                        </span>
                        <span className={`font-mono text-xs font-medium shrink-0 ${confColor}`}>
                          {item.frp !== null ? `${item.frp} MW` : '—'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="text-xs text-[#3C4A42] truncate">
                          {item.instrument ?? 'Sat'} {item.satellite ?? ''} · {item.acq_time ?? item.acq_date}
                        </span>
                        <span className={`font-mono text-[11px] font-semibold shrink-0 ${confColor}`}>
                          {confLabel}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </aside>

        {/* Center Open Map Controls */}
        <div className="lg:col-span-6 lg:min-h-[600px] flex flex-col justify-end lg:pointer-events-none min-w-0">
          {error && (
            <div className="pointer-events-auto mb-3 rounded-xl border border-red-300 bg-red-50/95 p-3 text-xs text-red-800">
              {error}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 lg:pointer-events-auto">
            <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 px-3.5 py-2 shadow-sm min-w-0 flex-1 sm:flex-initial">
              <div className="text-[11px] font-medium text-[#6C7A71]">Selected Coordinates</div>
              <div className="font-mono text-xs text-[#161D19] truncate">
                {selectedObs
                  ? `${selectedObs.latitude.toFixed(4)}°, ${selectedObs.longitude.toFixed(4)}° · ${visiblePoints.length} mapped`
                  : `${visiblePoints.length} hotspot(s) mapped`}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setEnableClustering((c) => !c)}
              className={`inline-flex items-center gap-2 rounded-full backdrop-blur-md border px-4 py-2 text-xs font-medium shadow-sm transition-colors cursor-pointer shrink-0 ${
                enableClustering
                  ? 'bg-white/95 border-[#006C49] text-[#006C49]'
                  : 'bg-white/90 border-[#BBCABF] text-[#3C4A42]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Clusters: {enableClustering ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>

        {/* Right Rail: Observation Inspector & Detection Trend */}
        <aside className="lg:col-span-3 flex flex-col gap-3 lg:pointer-events-auto min-w-0">
          {/* Observation Inspector */}
          <article className="rounded-2xl bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 p-4 shadow-sm flex flex-col gap-3">
            <header className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-headline text-base sm:text-lg font-semibold text-[#161D19]">
                  {selectedObs ? `Obs. #${selectedObs.id}` : 'No Selection'}
                </h2>
                <p className="font-mono text-xs text-[#3C4A42] truncate">
                  {selectedObs
                    ? `${selectedObs.latitude.toFixed(4)}°, ${selectedObs.longitude.toFixed(4)}°`
                    : 'Click a hotspot marker'}
                </p>
              </div>
              {selectedObs && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium border shrink-0 ${
                    (selectedObs.confidence ?? 0) >= 80
                      ? 'bg-red-50 text-[#A43A3A] border-red-200'
                      : (selectedObs.confidence ?? 0) >= 50
                      ? 'bg-orange-50 text-[#9D4300] border-orange-200'
                      : 'bg-emerald-50 text-[#006C49] border-emerald-200'
                  }`}
                >
                  {selectedObs.confidence !== null ? `${selectedObs.confidence}% Conf.` : 'N/A'}
                </span>
              )}
            </header>

            {selectedObs ? (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#3C4A42] font-medium">Confidence Score</span>
                    <span className="font-mono font-semibold text-[#161D19]">{intensityPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E8F0E9] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#006C49] transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, intensityPct))}%` }}
                    />
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 pt-2 border-t border-[#E3EAE3] text-xs">
                  <div>
                    <dt className="text-[#6C7A71]">Brightness (TI4)</dt>
                    <dd className="font-mono font-medium text-[#161D19]">
                      {selectedObs.brightness !== null ? `${selectedObs.brightness} K` : 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7A71]">Radiative Power</dt>
                    <dd className="font-mono font-medium text-[#161D19]">
                      {selectedObs.frp !== null ? `${selectedObs.frp} MW` : 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7A71]">Satellite</dt>
                    <dd className="font-mono font-medium text-[#161D19] truncate">
                      {selectedObs.satellite ?? 'Unknown'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6C7A71]">Acquisition</dt>
                    <dd className="font-mono font-medium text-[#161D19]">
                      {selectedObs.acq_date} {selectedObs.acq_time ?? ''}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => setModalObs(selectedObs)}
                  className="w-full rounded-full bg-[#006C49] hover:bg-[#005538] text-white py-2 text-xs font-medium transition-colors cursor-pointer"
                >
                  Full Record
                </button>
              </>
            ) : (
              <p className="text-xs text-[#6C7A71] py-4">
                Select a hotspot from the map or feed to inspect telemetry.
              </p>
            )}
          </article>

          {/* Detection Trend Mini-Chart */}
          <article className="rounded-2xl bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-[#161D19]">Detection Trend</h3>
                <p className="text-xs text-[#6C7A71]">Daily hotspot count</p>
              </div>
              <span className="font-mono text-[11px] text-[#006C49] shrink-0">
                {stats?.date_range_start ?? ''}
              </span>
            </div>

            <div className="h-28 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={stats?.trends_over_time ?? []}>
                  <defs>
                    <linearGradient id="hudTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#BBCABF',
                      borderRadius: '10px',
                      fontSize: '11px',
                      color: '#161D19',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#006C49"
                    strokeWidth={2}
                    fill="url(#hudTrendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#3C4A42]">
                <span>High {confidenceBreakdown.high}%</span>
                <span>Nominal {confidenceBreakdown.nominal}%</span>
                <span>Low {confidenceBreakdown.low}%</span>
              </div>
              <div className="flex h-2 w-full rounded-full overflow-hidden bg-[#E8F0E9]">
                <div className="bg-[#DC2626]" style={{ width: `${confidenceBreakdown.high}%` }} />
                <div className="bg-[#EC6A06]" style={{ width: `${confidenceBreakdown.nominal}%` }} />
                <div className="bg-[#10B981]" style={{ width: `${confidenceBreakdown.low}%` }} />
              </div>
            </div>
          </article>
        </aside>
      </div>

      {/* Bottom Floating Timeline / Filter Bar */}
      <div className="relative z-10 max-w-[1600px] w-full mx-auto">
        <div className="rounded-2xl bg-white/95 backdrop-blur-md border border-[#BBCABF]/80 px-3.5 sm:px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#161D19]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#006C49] shrink-0" />
            <span>Observation Window &amp; Region Filter</span>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <input
              type="date"
              value={filters.start_date}
              onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
              className="rounded-full border border-[#BBCABF] bg-[#F4FBF4] px-3 py-1.5 text-xs text-[#161D19] focus:border-[#006C49] focus:outline-none w-full sm:w-auto min-w-0"
            />
            <input
              type="date"
              value={filters.end_date}
              onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
              className="rounded-full border border-[#BBCABF] bg-[#F4FBF4] px-3 py-1.5 text-xs text-[#161D19] focus:border-[#006C49] focus:outline-none w-full sm:w-auto min-w-0"
            />
            <select
              value={filters.region}
              onChange={(e) => setFilters({ ...filters, region: e.target.value })}
              className="rounded-full border border-[#BBCABF] bg-[#F4FBF4] px-3 py-1.5 text-xs text-[#161D19] focus:border-[#006C49] focus:outline-none w-full sm:w-auto min-w-0"
            >
              <option value="all">All Regions</option>
              {(stats?.available_regions ?? []).map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setFilters({ ...DEFAULT_FILTERS });
                setQuickChip('all');
              }}
              className="inline-flex items-center justify-center gap-1 rounded-full bg-[#EEF6EE] hover:bg-[#E3EAE3] border border-[#BBCABF] px-3 py-1.5 text-xs font-medium text-[#161D19] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3 text-[#006C49]" />
              Reset
            </button>
          </div>
        </div>
      </div>

      <ObservationDetailModal observation={modalObs} onClose={() => setModalObs(null)} />
    </div>
  );
};
