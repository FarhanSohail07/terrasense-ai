import React, { useEffect, useMemo, useState } from 'react';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { MapPoint } from '../types/fire';

interface FireMapProps {
  points: MapPoint[];
  selectedId?: number | null;
  flyTrigger?: { id: number; seq: number } | null;
  fitRegionKey?: string;
  onSelectObservation?: (id: number) => void;
  onInspectObservation?: (id: number) => void;
  enableClustering?: boolean;
  heightClass?: string;
  showLegend?: boolean;
  showZoomButtons?: boolean;
  zoomLayout?: 'mobile-corner' | 'desktop-top-center';
}

function getMarkerColor(confidence: number | null): string {
  if (confidence === null) return '#6C7A71';
  if (confidence >= 80) return '#DC2626';
  if (confidence >= 50) return '#EC6A06';
  return '#10B981';
}

function getMarkerRadius(frp: number | null, isSelected = false): number {
  const base = frp === null || frp <= 0 ? 6 : Math.min(13, Math.max(6, 5 + Math.sqrt(frp) * 0.6));
  return isSelected ? base + 3 : base;
}

interface ClusterBucket {
  key: string;
  lat: number;
  lon: number;
  count: number;
  points: MapPoint[];
}

function buildGridClusters(points: MapPoint[], zoom: number): ClusterBucket[] {
  const cellSize = zoom <= 2 ? 18 : zoom === 3 ? 10 : zoom === 4 ? 5 : 2.5;
  const buckets = new Map<string, MapPoint[]>();

  for (const pt of points) {
    const gx = Math.floor(pt.latitude / cellSize);
    const gy = Math.floor(pt.longitude / cellSize);
    const key = `${gx}:${gy}`;
    const list = buckets.get(key);
    if (list) list.push(pt);
    else buckets.set(key, [pt]);
  }

  const result: ClusterBucket[] = [];
  buckets.forEach((pts, key) => {
    const avgLat = pts.reduce((s, p) => s + p.latitude, 0) / pts.length;
    const avgLon = pts.reduce((s, p) => s + p.longitude, 0) / pts.length;
    result.push({
      key,
      lat: avgLat,
      lon: avgLon,
      count: pts.length,
      points: pts,
    });
  });
  return result;
}

function createClusterIcon(count: number): L.DivIcon {
  const size = count >= 20 ? 42 : count >= 5 ? 36 : 30;
  return L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:rgba(255,255,255,0.94);border:2px solid #006C49;color:#006C49;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;box-shadow:0 4px 12px rgba(22,29,25,0.18);">${count}</div>`,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

/** Keeps Leaflet tiles properly sized on mobile rotation, resize, and initial mount */
const MapResizer: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 150);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      observer.observe(container);
    }

    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [map]);
  return null;
};

/** Flies only when user explicitly triggers selection from feed or changes region filter */
const MapCameraController: React.FC<{
  points: MapPoint[];
  flyTrigger?: { id: number; seq: number } | null;
  fitRegionKey?: string;
}> = ({ points, flyTrigger, fitRegionKey }) => {
  const map = useMap();

  useEffect(() => {
    if (!flyTrigger) return;
    const target = points.find((p) => p.id === flyTrigger.id);
    if (target) {
      map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 6), {
        duration: 0.65,
      });
    }
  }, [flyTrigger, points, map]);

  useEffect(() => {
    if (!fitRegionKey || fitRegionKey === 'all') return;
    if (points.length === 0) return;
    const bounds = L.latLngBounds(points.map((p) => [p.latitude, p.longitude] as [number, number]));
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 7 });
    }
  }, [fitRegionKey, points, map]);

  return null;
};

const FloatingZoomControls: React.FC<{
  layout: 'mobile-corner' | 'desktop-top-center';
}> = ({ layout }) => {
  const map = useMap();
  const wrapperClass =
    layout === 'desktop-top-center'
      ? 'absolute top-[78px] left-1/2 -translate-x-1/2 z-[500] flex flex-row gap-1.5 rounded-full bg-white/90 backdrop-blur-md border border-[#BBCABF] p-1 shadow-sm'
      : 'absolute top-3 right-3 z-[500] flex flex-col gap-1.5';

  return (
    <div
      className={wrapperClass}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => map.zoomIn()}
        aria-label="Zoom in"
        title="Zoom in"
        className="w-8 h-8 rounded-full bg-white/95 border border-[#BBCABF]/70 text-[#161D19] hover:bg-[#EEF6EE] shadow-xs flex items-center justify-center cursor-pointer"
      >
        <Plus className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => map.zoomOut()}
        aria-label="Zoom out"
        title="Zoom out"
        className="w-8 h-8 rounded-full bg-white/95 border border-[#BBCABF]/70 text-[#161D19] hover:bg-[#EEF6EE] shadow-xs flex items-center justify-center cursor-pointer"
      >
        <Minus className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => map.setView([20, 35], 2)}
        aria-label="Reset map view"
        title="Reset global view"
        className="w-8 h-8 rounded-full bg-white/95 border border-[#BBCABF]/70 text-[#006C49] hover:bg-[#EEF6EE] shadow-xs flex items-center justify-center cursor-pointer"
      >
        <LocateFixed className="w-4 h-4" />
      </button>
    </div>
  );
};

const MapContent: React.FC<{
  points: MapPoint[];
  selectedId?: number | null;
  enableClustering: boolean;
  onSelectObservation?: (id: number) => void;
  onInspectObservation?: (id: number) => void;
}> = ({ points, selectedId, enableClustering, onSelectObservation, onInspectObservation }) => {
  const map = useMap();
  const [zoom, setZoom] = useState<number>(() => map.getZoom());

  useMapEvents({
    zoomend: () => {
      setZoom(map.getZoom());
    },
  });

  const shouldCluster = enableClustering && zoom < 6 && points.length > 12;

  const clusters = useMemo(() => {
    if (!shouldCluster) return [];
    return buildGridClusters(points, zoom);
  }, [points, zoom, shouldCluster]);

  if (shouldCluster) {
    return (
      <>
        {clusters.map((cluster) =>
          cluster.count === 1 ? (
            <CircleMarker
              key={cluster.points[0].id}
              center={[cluster.points[0].latitude, cluster.points[0].longitude]}
              radius={getMarkerRadius(cluster.points[0].frp, cluster.points[0].id === selectedId)}
              pathOptions={{
                color:
                  cluster.points[0].id === selectedId
                    ? '#161D19'
                    : getMarkerColor(cluster.points[0].confidence),
                fillColor: getMarkerColor(cluster.points[0].confidence),
                fillOpacity: 0.85,
                weight: cluster.points[0].id === selectedId ? 2.5 : 1.5,
              }}
              eventHandlers={{
                click: () => onSelectObservation?.(cluster.points[0].id),
              }}
            >
              <Popup>
                <ObservationPopup
                  pt={cluster.points[0]}
                  onInspectObservation={onInspectObservation ?? onSelectObservation}
                />
              </Popup>
            </CircleMarker>
          ) : (
            <Marker
              key={cluster.key}
              position={[cluster.lat, cluster.lon]}
              icon={createClusterIcon(cluster.count)}
              eventHandlers={{
                click: () => {
                  map.setView([cluster.lat, cluster.lon], Math.min(zoom + 2, 8));
                },
              }}
            />
          )
        )}
      </>
    );
  }

  return (
    <>
      {points.map((pt) => (
        <CircleMarker
          key={pt.id}
          center={[pt.latitude, pt.longitude]}
          radius={getMarkerRadius(pt.frp, pt.id === selectedId)}
          pathOptions={{
            color: pt.id === selectedId ? '#161D19' : getMarkerColor(pt.confidence),
            fillColor: getMarkerColor(pt.confidence),
            fillOpacity: 0.85,
            weight: pt.id === selectedId ? 2.5 : 1.5,
          }}
          eventHandlers={{
            click: () => onSelectObservation?.(pt.id),
          }}
        >
          <Popup>
            <ObservationPopup
              pt={pt}
              onInspectObservation={onInspectObservation ?? onSelectObservation}
            />
          </Popup>
        </CircleMarker>
      ))}
    </>
  );
};

const ObservationPopup: React.FC<{
  pt: MapPoint;
  onInspectObservation?: (id: number) => void;
}> = ({ pt, onInspectObservation }) => (
  <div className="min-w-[200px] max-w-[240px] space-y-1.5 text-xs text-[#161D19]">
    <div className="flex items-center justify-between gap-2 border-b border-[#E3EAE3] pb-1">
      <span className="font-semibold">Hotspot #{pt.id}</span>
      <span className="rounded-full bg-[#EEF6EE] border border-[#BBCABF] px-2 py-0.5 font-mono text-[10px] text-[#006C49] truncate">
        {pt.satellite ?? 'Unknown'}
      </span>
    </div>
    <div className="grid grid-cols-2 gap-x-2 gap-y-1">
      <span className="text-[#6C7A71]">Coords:</span>
      <span className="font-mono">
        {pt.latitude.toFixed(3)}, {pt.longitude.toFixed(3)}
      </span>
      <span className="text-[#6C7A71]">Date:</span>
      <span className="font-mono">
        {pt.acq_date} {pt.acq_time ?? ''}
      </span>
      <span className="text-[#6C7A71]">Confidence:</span>
      <span className="font-mono">
        {pt.confidence !== null ? `${pt.confidence}% (${pt.confidence_label ?? ''})` : 'N/A'}
      </span>
      <span className="text-[#6C7A71]">FRP:</span>
      <span className="font-mono">{pt.frp !== null ? `${pt.frp} MW` : 'N/A'}</span>
      <span className="text-[#6C7A71]">Brightness:</span>
      <span className="font-mono">{pt.brightness !== null ? `${pt.brightness} K` : 'N/A'}</span>
    </div>
    {onInspectObservation && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInspectObservation(pt.id);
        }}
        className="mt-1.5 w-full rounded-full bg-[#006C49] hover:bg-[#005538] py-1.5 text-center font-medium text-white transition-colors cursor-pointer"
      >
        Inspect Full Details
      </button>
    )}
  </div>
);

export const FireMap: React.FC<FireMapProps> = ({
  points,
  selectedId,
  flyTrigger,
  fitRegionKey,
  onSelectObservation,
  onInspectObservation,
  enableClustering = true,
  heightClass = 'h-full',
  showLegend = true,
  showZoomButtons = true,
  zoomLayout = 'mobile-corner',
}) => {
  return (
    <div className={`relative w-full ${heightClass} overflow-hidden`}>
      <MapContainer
        center={[20, 35]}
        zoom={2}
        minZoom={2}
        scrollWheelZoom={true}
        zoomControl={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapResizer />
        <MapCameraController
          points={points}
          flyTrigger={flyTrigger}
          fitRegionKey={fitRegionKey}
        />
        <MapContent
          points={points}
          selectedId={selectedId}
          enableClustering={enableClustering}
          onSelectObservation={onSelectObservation}
          onInspectObservation={onInspectObservation}
        />
        {showZoomButtons && <FloatingZoomControls layout={zoomLayout} />}
      </MapContainer>

      {showLegend && (
        <div className="absolute bottom-3 left-3 z-[500] rounded-xl border border-[#BBCABF] bg-white/92 backdrop-blur-md px-3 py-1.5 text-[10px] sm:text-[11px] text-[#161D19] shadow-sm">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#DC2626]" /> High
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#EC6A06]" /> Nominal
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Low
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
