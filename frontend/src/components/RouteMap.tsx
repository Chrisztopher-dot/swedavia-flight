import React, { useMemo, useState } from 'react';
import { FlightItem } from '../types';
import { AIRPORT_COORDS } from '../airportCoords';
import { Globe2 } from 'lucide-react';

interface RouteMapProps {
  flights: FlightItem[];
  hubIata: string;
  title: string;
  mappedLabel: string;
  hint: string;
  onSelectDestination: (iata: string) => void;
}

// Simple equirectangular projection focused on Europe & Nordics
const MIN_LON = -24;
const MAX_LON = 38;
const MIN_LAT = 33;
const MAX_LAT = 71;
const WIDTH = 640;
const HEIGHT = 340;

function project(lat: number, lon: number): { x: number; y: number } {
  const clampedLon = Math.max(MIN_LON, Math.min(MAX_LON, lon));
  const clampedLat = Math.max(MIN_LAT, Math.min(MAX_LAT, lat));
  const x = ((clampedLon - MIN_LON) / (MAX_LON - MIN_LON)) * WIDTH;
  const y = HEIGHT - ((clampedLat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * HEIGHT;
  return { x, y };
}

export const RouteMap: React.FC<RouteMapProps> = ({
  flights,
  hubIata,
  title,
  mappedLabel,
  hint,
  onSelectDestination,
}) => {
  const [hovered, setHovered] = useState<string | null>(null);

  const hubCoord = AIRPORT_COORDS[hubIata] || AIRPORT_COORDS.ARN;
  const hubPt = project(hubCoord.lat, hubCoord.lon);

  const routes = useMemo(() => {
    const map = new Map<
      string,
      {
        iata: string;
        city: string;
        count: number;
        delayed: number;
        cancelled: number;
        lat: number;
        lon: number;
        x: number;
        y: number;
      }
    >();

    for (const f of flights) {
      const code = (f.remote_iata || '').toUpperCase();
      if (!code || code === hubIata) continue;
      const coord = AIRPORT_COORDS[code];
      if (!coord) continue;

      const entry = map.get(code) || {
        iata: code,
        city: f.city.replace(code, '').trim() || coord.label || code,
        count: 0,
        delayed: 0,
        cancelled: 0,
        lat: coord.lat,
        lon: coord.lon,
        ...project(coord.lat, coord.lon),
      };

      entry.count += 1;
      const s = f.status.toLowerCase();
      if (s.includes('cancel')) entry.cancelled += 1;
      else if (
        (typeof f.delay_minutes === 'number' && f.delay_minutes >= 15) ||
        s.includes('delay') ||
        s.includes('estimated') ||
        s.includes('expected')
      ) {
        entry.delayed += 1;
      }
      map.set(code, entry);
    }

    return Array.from(map.values()).sort((a, b) => a.count - b.count);
  }, [flights, hubIata]);

  const hoveredRoute = hovered ? routes.find((r) => r.iata === hovered) : null;

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-fids-surface/90 border border-fids-border/90 backdrop-blur-md shadow-xl flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300">
            <Globe2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">{title}</h3>
            <p className="text-[11px] font-mono text-slate-400">
              {routes.length} {mappedLabel} • {hint}
            </p>
          </div>
        </div>

        {hoveredRoute && (
          <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-amber-400/40 text-xs font-mono text-slate-100">
            <strong className="text-amber-300">{hoveredRoute.iata}</strong> {hoveredRoute.city} ·{' '}
            {hoveredRoute.count}
            {hoveredRoute.delayed > 0 && (
              <span className="text-amber-300"> ({hoveredRoute.delayed} Δ)</span>
            )}
          </div>
        )}
      </div>

      <div className="relative rounded-xl overflow-hidden bg-[#060b14] border border-slate-800/80">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full h-56 sm:h-64 block">
          {/* Subtle lat/lon radar grid */}
          {[40, 50, 60].map((lat) => {
            const { y } = project(lat, 0);
            return (
              <line
                key={`lat-${lat}`}
                x1={0}
                y1={y}
                x2={WIDTH}
                y2={y}
                stroke="#1e293b"
                strokeDasharray="3 5"
                strokeWidth={0.8}
              />
            );
          })}
          {[-10, 0, 10, 20, 30].map((lon) => {
            const { x } = project(50, lon);
            return (
              <line
                key={`lon-${lon}`}
                x1={x}
                y1={0}
                x2={x}
                y2={HEIGHT}
                stroke="#1e293b"
                strokeDasharray="3 5"
                strokeWidth={0.8}
              />
            );
          })}

          {/* Flight Arcs */}
          {routes.map((r) => {
            const mx = (hubPt.x + r.x) / 2;
            const my = (hubPt.y + r.y) / 2 - Math.min(48, Math.hypot(r.x - hubPt.x, r.y - hubPt.y) * 0.22);
            const isActive = hovered === r.iata;
            const stroke =
              r.cancelled > 0
                ? '#fb7185'
                : r.delayed > 0
                ? '#fbbf24'
                : '#22d3ee';

            return (
              <path
                key={`arc-${r.iata}`}
                d={`M ${hubPt.x} ${hubPt.y} Q ${mx} ${my} ${r.x} ${r.y}`}
                fill="none"
                stroke={stroke}
                strokeWidth={isActive ? 2.4 : Math.min(1.8, 0.7 + r.count * 0.15)}
                strokeOpacity={isActive ? 0.95 : hovered ? 0.18 : 0.48}
                className="transition-all duration-150"
              />
            );
          })}

          {/* Destination Nodes */}
          {routes.map((r) => {
            const isActive = hovered === r.iata;
            const fill =
              r.cancelled > 0
                ? '#fb7185'
                : r.delayed > 0
                ? '#fbbf24'
                : '#34d399';
            const radius = isActive ? 5.5 : Math.min(4.8, 2.6 + r.count * 0.25);

            return (
              <g
                key={`node-${r.iata}`}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(r.iata)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectDestination(r.iata)}
              >
                <circle cx={r.x} cy={r.y} r={radius + 4} fill="transparent" />
                <circle
                  cx={r.x}
                  cy={r.y}
                  r={radius}
                  fill={fill}
                  fillOpacity={isActive ? 1 : 0.9}
                  stroke="#060b14"
                  strokeWidth={1}
                />
                {(isActive || r.count >= 5) && (
                  <text
                    x={r.x + 6}
                    y={r.y + 3}
                    fill={isActive ? '#fef08a' : '#94a3b8'}
                    fontSize={isActive ? 10 : 8.5}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight={isActive ? 700 : 500}
                    style={{ pointerEvents: 'none' }}
                  >
                    {r.iata}
                  </text>
                )}
              </g>
            );
          })}

          {/* Hub Airport Marker */}
          <g>
            <circle cx={hubPt.x} cy={hubPt.y} r={10} fill="#f59e0b" fillOpacity={0.2} />
            <circle cx={hubPt.x} cy={hubPt.y} r={4.5} fill="#fbbf24" stroke="#060b14" strokeWidth={1.5} />
            <text
              x={hubPt.x + 8}
              y={hubPt.y - 6}
              fill="#fde68a"
              fontSize={10.5}
              fontFamily="JetBrains Mono, monospace"
              fontWeight={800}
            >
              {hubIata}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};
