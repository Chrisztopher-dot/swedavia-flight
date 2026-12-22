import React, { useEffect } from 'react';
import { FlightItem, FlightMode } from '../types';
import { StatusBadge } from './StatusBadge';
import {
  X,
  Star,
  Plane,
  PlaneTakeoff,
  PlaneLanding,
  Clock,
  Building2,
  Luggage,
  AlertTriangle,
  Info,
  Hash,
  ArrowRight,
  ArrowLeft,
  Calendar,
  Radio,
  ExternalLink,
  History,
} from 'lucide-react';

interface ChangeLogEntry {
  timestamp: string;
  summary: string;
}

interface FlightDetailDrawerProps {
  flight: FlightItem | null;
  mode: FlightMode;
  isStarred: boolean;
  changeHistory?: ChangeLogEntry[];
  onToggleStar: (flightNumber: string) => void;
  onClose: () => void;
}

export const FlightDetailDrawer: React.FC<FlightDetailDrawerProps> = ({
  flight,
  mode,
  isStarred,
  changeHistory = [],
  onToggleStar,
  onClose,
}) => {
  useEffect(() => {
    if (!flight) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [flight, onClose]);

  if (!flight) return null;

  const isDepartures = mode === 'departures';
  const originIata = isDepartures ? flight.airport_iata || '---' : flight.remote_iata || '---';
  const destIata = isDepartures ? flight.remote_iata || '---' : flight.airport_iata || '---';
  const hasDelay = typeof flight.delay_minutes === 'number' && flight.delay_minutes >= 5;
  const isEarly = typeof flight.delay_minutes === 'number' && flight.delay_minutes <= -5;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative w-full max-w-md h-full bg-[#0b1120] border-l border-fids-border shadow-2xl flex flex-col animate-drawer-in overflow-hidden">
        {/* Top Accent Strip */}
        <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-cyan-400 to-emerald-400" />

        {/* Header */}
        <div className="px-6 py-5 border-b border-fids-border/80 flex items-start justify-between gap-4 bg-slate-950/60">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-2xl font-black text-yellow-200 tracking-wider">
                {flight.flight}
              </span>
              {flight.status_code && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700/70 uppercase">
                  {flight.status_code}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-300 font-medium mt-0.5">{flight.airline}</p>
            {flight.date && (
              <p className="text-[11px] font-mono text-slate-500 mt-1 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {flight.date} • Europe/Stockholm
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onToggleStar(flight.flight)}
              title={isStarred ? 'Remove from Watchlist' : 'Add to Watchlist'}
              className={`p-2 rounded-xl border transition-all ${
                isStarred
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                  : 'bg-slate-900/80 border-slate-700/60 text-slate-400 hover:text-amber-300 hover:border-amber-500/40'
              }`}
            >
              <Star className={`w-4 h-4 ${isStarred ? 'fill-amber-400' : ''}`} />
            </button>
            <button
              onClick={onClose}
              title="Close (Esc)"
              className="p-2 rounded-xl bg-slate-900/80 border border-slate-700/60 text-slate-400 hover:text-white hover:border-slate-500 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Route Card */}
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-fids-border/80">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  Origin
                </div>
                <div className="text-2xl font-mono font-black text-white">{originIata}</div>
                {(isDepartures ? flight.airport_icao : flight.remote_icao) && (
                  <div className="text-[10px] font-mono text-slate-500">
                    {isDepartures ? flight.airport_icao : flight.remote_icao}
                  </div>
                )}
              </div>

              <div className="flex-1 flex flex-col items-center px-2">
                <div className="w-full flex items-center gap-1.5 text-cyan-400">
                  <div className="h-[1px] flex-1 bg-gradient-to-r from-slate-700 to-cyan-500/70" />
                  {isDepartures ? (
                    <PlaneTakeoff className="w-4 h-4 shrink-0" />
                  ) : (
                    <PlaneLanding className="w-4 h-4 shrink-0" />
                  )}
                  <div className="h-[1px] flex-1 bg-gradient-to-r from-cyan-500/70 to-slate-700" />
                </div>
                <span className="text-[10px] font-mono uppercase text-slate-500 mt-1">
                  {flight.flight_category || (isDepartures ? 'Departure' : 'Arrival')}
                </span>
              </div>

              <div className="text-right">
                <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  Destination
                </div>
                <div className="text-2xl font-mono font-black text-white">{destIata}</div>
                {(isDepartures ? flight.remote_icao : flight.airport_icao) && (
                  <div className="text-[10px] font-mono text-slate-500">
                    {isDepartures ? flight.remote_icao : flight.airport_icao}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-800/70 flex items-center justify-between gap-2">
              <span className="text-sm text-slate-200 font-semibold flex items-center gap-1.5">
                {isDepartures ? (
                  <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <ArrowLeft className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                )}
                <span>
                  {isDepartures ? '' : 'From '}
                  {flight.city}
                </span>
              </span>
              <StatusBadge status={flight.status} />
            </div>

            {flight.via_destinations && flight.via_destinations.length > 0 && (
              <div className="mt-2 text-[11px] font-mono text-purple-300">
                Via: {flight.via_destinations.join(', ')}
              </div>
            )}

            {flight.status_swedish && (
              <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between font-mono gap-2">
                <span>SV: {flight.status_swedish}</span>
                {flight.status_english && <span>EN: {flight.status_english}</span>}
              </div>
            )}
            {flight.estimated_time &&
              flight.status_english &&
              /\d{2}:\d{2}/.test(flight.status_english) &&
              !flight.status_english.includes(flight.estimated_time) && (
                <div className="mt-1 text-[10px] text-slate-500 font-mono">
                  Note: Time breakdown uses Swedavia&apos;s UTC timestamp feed.
                </div>
              )}
          </div>

          {/* Timing Breakdown */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                Time Breakdown
              </h3>
              {hasDelay && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-950/80 text-amber-300 border border-amber-500/40">
                  +{flight.delay_minutes} min delay
                </span>
              )}
              {isEarly && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40">
                  {flight.delay_minutes} min early
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
                <div className="text-[10px] font-mono uppercase text-slate-500">Scheduled</div>
                <div className="text-lg font-mono font-bold text-slate-100 mt-1">
                  {flight.scheduled_time || flight.time || '--:--'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
                <div className="text-[10px] font-mono uppercase text-slate-500">Estimated</div>
                <div
                  className={`text-lg font-mono font-bold mt-1 ${
                    flight.estimated_time && flight.estimated_time !== flight.scheduled_time
                      ? 'text-amber-300'
                      : 'text-slate-300'
                  }`}
                >
                  {flight.estimated_time || '--:--'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
                <div className="text-[10px] font-mono uppercase text-slate-500">Actual</div>
                <div
                  className={`text-lg font-mono font-bold mt-1 ${
                    flight.actual_time ? 'text-cyan-300' : 'text-slate-500'
                  }`}
                >
                  {flight.actual_time || '--:--'}
                </div>
              </div>
            </div>
          </div>

          {/* Terminal & Infrastructure Grid */}
          <div>
            <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-cyan-400" />
              Airport Infrastructure
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/70">
                <div className="text-[10px] font-mono uppercase text-slate-500">Terminal</div>
                <div className="text-base font-mono font-bold text-white mt-0.5">
                  {flight.terminal && flight.terminal !== '-' ? flight.terminal : 'TBD'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/70">
                <div className="text-[10px] font-mono uppercase text-slate-500 flex items-center gap-1">
                  {isDepartures ? (
                    <>
                      <Plane className="w-3 h-3 text-emerald-400" /> Gate
                    </>
                  ) : (
                    <>
                      <Luggage className="w-3 h-3 text-amber-400" /> Baggage Belt
                    </>
                  )}
                </div>
                <div
                  className={`text-base font-mono font-bold mt-0.5 ${
                    isDepartures ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {isDepartures
                    ? flight.gate || 'TBD'
                    : flight.belt || 'Awaiting'}
                </div>
              </div>

              {isDepartures && (
                <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/70 col-span-2">
                  <div className="text-[10px] font-mono uppercase text-slate-500">Check-in Desks</div>
                  <div className="text-sm font-mono font-bold text-slate-200 mt-0.5">
                    {flight.check_in_desk || 'Not assigned / Check airport screens'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Operational Info (Callsign / Category) */}
          {(flight.callsign || flight.flight_category) && (
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-400" />
                Flight Operations
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/70">
                  <div className="text-[10px] font-mono uppercase text-slate-500">Callsign</div>
                  <div className="text-sm font-mono font-bold text-cyan-300 mt-0.5">
                    {flight.callsign || '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/70">
                  <div className="text-[10px] font-mono uppercase text-slate-500">Category</div>
                  <div className="text-sm font-mono font-bold text-slate-100 mt-0.5">
                    {flight.flight_category || '—'}
                  </div>
                </div>
              </div>
              {flight.callsign && (
                <a
                  href={`https://www.flightradar24.com/${encodeURIComponent(flight.callsign)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 w-full py-2 px-3 rounded-xl bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/40 text-cyan-200 font-mono text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Track Live on Flightradar24 ({flight.callsign})
                </a>
              )}
            </div>
          )}

          {/* Session Change History */}
          {changeHistory.length > 0 && (
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-400 mb-2.5 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-amber-400" />
                Live Update History
              </h3>
              <ul className="space-y-1.5">
                {changeHistory.map((entry, idx) => (
                  <li
                    key={idx}
                    className="px-3 py-2 rounded-lg bg-slate-900/60 border border-slate-800/70 text-xs flex items-start gap-2.5"
                  >
                    <span className="font-mono text-amber-300 shrink-0">{entry.timestamp}</span>
                    <span className="text-slate-200">{entry.summary}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Codeshares */}
          {flight.codeshares && flight.codeshares.length > 0 && (
            <div>
              <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-slate-400 mb-2.5 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-purple-400" />
                Codeshares & Alternate IDs
              </h3>
              <div className="flex flex-wrap gap-2">
                {flight.codeshares.map((code) => (
                  <span
                    key={code}
                    className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700/70 font-mono text-xs font-bold text-slate-200"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Remarks */}
          {flight.remarks && flight.remarks.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40">
              <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-amber-300 mb-2 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Remarks
              </h3>
              <ul className="space-y-1 text-sm text-amber-100">
                {flight.remarks.map((remark, idx) => (
                  <li key={idx} className="leading-snug">
                    • {remark}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Subtle hint if minimal metadata */}
          {!flight.callsign && (!flight.codeshares || flight.codeshares.length === 0) && (!flight.remarks || flight.remarks.length === 0) && (
            <div className="p-3.5 rounded-xl bg-slate-900/40 border border-slate-800/60 flex items-start gap-2.5 text-xs text-slate-400">
              <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>
                Star this flight to receive live toast alerts whenever its gate, baggage belt, estimated time, or status changes.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-fids-border/80 bg-slate-950/80 flex items-center justify-between gap-3">
          <button
            onClick={() => onToggleStar(flight.flight)}
            className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all border ${
              isStarred
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/50 hover:bg-amber-500/30'
                : 'bg-slate-800/80 text-white border-slate-700 hover:bg-slate-700'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-amber-400 text-amber-400' : ''}`} />
            {isStarred ? 'Watching Flight' : 'Watch This Flight'}
          </button>
          <button
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl bg-slate-900 border border-slate-700/80 hover:border-slate-500 text-slate-300 hover:text-white font-bold text-xs uppercase tracking-wider transition-colors"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
};
