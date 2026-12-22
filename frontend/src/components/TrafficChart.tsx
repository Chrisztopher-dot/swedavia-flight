import React, { useMemo, useState } from 'react';
import { FlightItem } from '../types';
import { BarChart3 } from 'lucide-react';

interface TrafficChartProps {
  flights: FlightItem[];
  title: string;
  peakLabel: string;
  onTimeLabel: string;
  delayedLabel: string;
}

export const TrafficChart: React.FC<TrafficChartProps> = ({
  flights,
  title,
  peakLabel,
  onTimeLabel,
  delayedLabel,
}) => {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const hourly = useMemo(() => {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      total: 0,
      delayed: 0,
      cancelled: 0,
    }));

    for (const f of flights) {
      if (!f.time || !f.time.includes(':')) continue;
      const h = parseInt(f.time.split(':')[0], 10);
      if (Number.isNaN(h) || h < 0 || h > 23) continue;
      buckets[h].total += 1;
      const s = f.status.toLowerCase();
      if (s.includes('cancel')) {
        buckets[h].cancelled += 1;
      } else if (
        (typeof f.delay_minutes === 'number' && f.delay_minutes >= 15) ||
        s.includes('delay') ||
        s.includes('estimated') ||
        s.includes('expected')
      ) {
        buckets[h].delayed += 1;
      }
    }

    const maxTotal = Math.max(1, ...buckets.map((b) => b.total));
    const peak = buckets.reduce((best, cur) => (cur.total > best.total ? cur : best), buckets[0]);
    return { buckets, maxTotal, peak };
  }, [flights]);

  const active = hoveredHour !== null ? hourly.buckets[hoveredHour] : null;

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-fids-surface/90 border border-fids-border/90 backdrop-blur-md shadow-xl flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">{title}</h3>
            <p className="text-[11px] font-mono text-slate-400">
              {peakLabel}:{' '}
              <span className="text-amber-300 font-bold">
                {String(hourly.peak.hour).padStart(2, '0')}:00
              </span>{' '}
              ({hourly.peak.total})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
          {active ? (
            <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200">
              {String(active.hour).padStart(2, '0')}:00 —{' '}
              <strong className="text-cyan-300">{active.total}</strong>
              {active.delayed > 0 && (
                <>
                  {' · '}
                  <strong className="text-amber-300">{active.delayed}</strong> {delayedLabel.toLowerCase()}
                </>
              )}
            </span>
          ) : (
            <>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-cyan-400/80" />
                {onTimeLabel}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-amber-400" />
                {delayedLabel}
              </span>
            </>
          )}
        </div>
      </div>

      {/* 24-hour stacked bar chart */}
      <div className="h-44 flex items-end gap-1 pt-2 px-1 border-b border-slate-800/80">
        {hourly.buckets.map((b) => {
          const totalPct = (b.total / hourly.maxTotal) * 100;
          const delayedPct = b.total > 0 ? (b.delayed / b.total) * 100 : 0;
          const isHovered = hoveredHour === b.hour;

          return (
            <div
              key={b.hour}
              onMouseEnter={() => setHoveredHour(b.hour)}
              onMouseLeave={() => setHoveredHour(null)}
              className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
            >
              <div
                style={{ height: `${Math.max(b.total > 0 ? 6 : 0, totalPct)}%` }}
                className={`w-full rounded-t-sm overflow-hidden flex flex-col justify-start transition-all duration-150 ${
                  isHovered ? 'brightness-125 scale-x-110' : 'opacity-90'
                }`}
              >
                {b.delayed > 0 && (
                  <div
                    style={{ height: `${delayedPct}%` }}
                    className="w-full bg-amber-400 min-h-[3px]"
                  />
                )}
                <div className="w-full flex-1 bg-gradient-to-t from-cyan-600/80 to-cyan-400/90" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Hour axis labels */}
      <div className="flex items-center justify-between px-1 mt-1.5 text-[10px] font-mono text-slate-500">
        <span>00</span>
        <span>04</span>
        <span>08</span>
        <span>12</span>
        <span>16</span>
        <span>20</span>
        <span>23</span>
      </div>
    </div>
  );
};
