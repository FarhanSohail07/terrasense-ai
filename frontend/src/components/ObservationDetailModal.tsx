import React from 'react';
import { X } from 'lucide-react';
import type { FireObservation } from '../types/fire';

interface ObservationDetailModalProps {
  observation: FireObservation | null;
  onClose: () => void;
}

export const ObservationDetailModal: React.FC<ObservationDetailModalProps> = ({
  observation,
  onClose,
}) => {
  if (!observation) return null;

  const fields: Array<{ label: string; value: string }> = [
    { label: 'Observation ID', value: `#${observation.id}` },
    { label: 'Latitude', value: observation.latitude.toFixed(5) },
    { label: 'Longitude', value: observation.longitude.toFixed(5) },
    { label: 'Acquisition Date', value: observation.acq_date },
    { label: 'Acquisition Time (UTC)', value: observation.acq_time ?? 'Not available' },
    { label: 'Satellite', value: observation.satellite ?? 'Not available' },
    { label: 'Instrument', value: observation.instrument ?? 'Not available' },
    {
      label: 'Confidence',
      value:
        observation.confidence !== null
          ? `${observation.confidence}% (${observation.confidence_label ?? 'n/a'})`
          : 'Not available',
    },
    {
      label: 'Brightness (K)',
      value: observation.brightness !== null ? `${observation.brightness} K` : 'Not available',
    },
    {
      label: 'Brightness T31 (K)',
      value: observation.bright_t31 !== null ? `${observation.bright_t31} K` : 'Not available',
    },
    {
      label: 'Fire Radiative Power (FRP)',
      value: observation.frp !== null ? `${observation.frp} MW` : 'Not available',
    },
    {
      label: 'Day / Night',
      value:
        observation.daynight === 'D'
          ? 'Daytime'
          : observation.daynight === 'N'
          ? 'Nighttime'
          : 'Not available',
    },
    { label: 'Geographical Region', value: observation.region ?? 'Other / Global' },
    { label: 'Data Source', value: observation.raw_source ?? 'Not available' },
  ];

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-[#161D19]/35 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#BBCABF] bg-white shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E3EAE3] bg-[#F4FBF4] shrink-0">
          <div>
            <h3 className="font-headline text-base font-semibold text-[#161D19]">
              Fire Hotspot Observation #{observation.id}
            </h3>
            <p className="text-xs text-[#3C4A42]">
              {observation.region ?? 'Global'} · {observation.acq_date}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close observation details"
            className="rounded-full p-1.5 text-[#3C4A42] hover:text-[#161D19] hover:bg-[#E3EAE3] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto flex-1">
          {fields.map((f) => (
            <div key={f.label} className="rounded-xl border border-[#D7E6DB] bg-[#F4FBF4] p-3">
              <div className="text-[11px] uppercase tracking-wider text-[#6C7A71]">{f.label}</div>
              <div className="mt-1 text-sm font-medium text-[#161D19] font-mono break-words">{f.value}</div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-[#E3EAE3] bg-[#F4FBF4] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-[#6C7A71] font-mono truncate max-w-xs">
            Hash: {(observation.observation_hash ?? '').slice(0, 20)}...
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#006C49] hover:bg-[#005538] px-5 py-1.5 text-sm font-medium text-white transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
