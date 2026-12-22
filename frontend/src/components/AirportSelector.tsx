import React from 'react';
import { AirportOption } from '../types';
import { ChevronDown, MapPin } from 'lucide-react';

interface AirportSelectorProps {
  airports: AirportOption[];
  selectedAirport: string;
  onSelectAirport: (iata: string) => void;
}

function getHubLabel(hub: AirportOption): string {
  if (hub.iata === 'ARN') return 'Arlanda';
  if (hub.iata === 'BMA') return 'Bromma';
  if (hub.iata === 'GOT') return 'Landvetter';
  return hub.city;
}

export const AirportSelector: React.FC<AirportSelectorProps> = ({
  airports,
  selectedAirport,
  onSelectAirport,
}) => {
  const hubs = airports.filter((a) => a.isHub);
  const others = airports.filter((a) => !a.isHub);
  const isOtherSelected = others.some((o) => o.iata === selectedAirport);
  const currentOther = isOtherSelected
    ? others.find((o) => o.iata === selectedAirport)
    : undefined;

  return (
    <div className="w-full lg:w-auto">
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 bg-fids-surface/90 border border-fids-border/90 rounded-2xl backdrop-blur-md shadow-lg">
        {/* Uniform Hub Airport Tiles */}
        {hubs.map((hub) => {
          const isSelected = hub.iata === selectedAirport;
          return (
            <button
              key={hub.iata}
              type="button"
              onClick={() => onSelectAirport(hub.iata)}
              aria-pressed={isSelected}
              className={`group relative h-[50px] sm:min-w-[96px] px-3 rounded-xl flex flex-col items-center justify-center transition-all duration-200 ${
                isSelected
                  ? 'bg-gradient-to-b from-amber-500/20 to-amber-500/10 text-amber-200 ring-1 ring-amber-400/60 shadow-[0_4px_16px_rgba(245,158,11,0.18)]'
                  : 'bg-slate-900/40 text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <span
                className={`font-mono text-sm font-black tracking-wider leading-none ${
                  isSelected ? 'text-amber-300' : 'text-slate-100 group-hover:text-white'
                }`}
              >
                {hub.iata}
              </span>
              <span
                className={`text-[10px] font-medium tracking-wide mt-1 leading-none truncate max-w-full ${
                  isSelected ? 'text-amber-200/85' : 'text-slate-400 group-hover:text-slate-300'
                }`}
              >
                {getHubLabel(hub)}
              </span>
              {isSelected && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-5 h-[2px] rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)]" />
              )}
            </button>
          );
        })}

        {/* Matching Uniform Regional Airport Tile */}
        {others.length > 0 && (
          <div
            className={`relative h-[50px] sm:min-w-[96px] rounded-xl flex flex-col items-center justify-center transition-all duration-200 ${
              isOtherSelected
                ? 'bg-gradient-to-b from-amber-500/20 to-amber-500/10 text-amber-200 ring-1 ring-amber-400/60 shadow-[0_4px_16px_rgba(245,158,11,0.18)]'
                : 'bg-slate-900/40 text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <div className="flex flex-col items-center justify-center px-3 pointer-events-none">
              <span
                className={`font-mono text-sm font-black tracking-wider leading-none flex items-center gap-1 ${
                  isOtherSelected ? 'text-amber-300' : 'text-slate-100'
                }`}
              >
                {isOtherSelected ? (
                  currentOther?.iata
                ) : (
                  <>
                    <MapPin className="w-3 h-3 text-slate-400" />
                    <span className="font-sans text-xs font-bold tracking-wide">More</span>
                  </>
                )}
              </span>
              <span
                className={`text-[10px] font-medium tracking-wide mt-1 leading-none flex items-center gap-0.5 ${
                  isOtherSelected ? 'text-amber-200/85' : 'text-slate-400'
                }`}
              >
                <span className="truncate max-w-[68px]">
                  {isOtherSelected ? currentOther?.city : `${others.length} more`}
                </span>
                <ChevronDown className="w-2.5 h-2.5 shrink-0" />
              </span>
            </div>

            {isOtherSelected && (
              <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-5 h-[2px] rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)]" />
            )}

            <select
              aria-label="Select regional airport"
              value={isOtherSelected ? selectedAirport : ''}
              onChange={(e) => {
                if (e.target.value) {
                  onSelectAirport(e.target.value);
                }
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            >
              <option value="" disabled className="bg-slate-900 text-slate-400">
                Choose regional airport…
              </option>
              {others.map((a) => (
                <option key={a.iata} value={a.iata} className="bg-slate-900 text-white">
                  {a.iata} — {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
};
