import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  FlightItem,
  FlightMode,
  TimeFrame,
  AirportOption,
  WatchlistToast,
} from './types';
import { LiveClock } from './components/Clock';
import { AirportSelector } from './components/AirportSelector';
import { ModeSelector } from './components/ModeSelector';
import { TimelineSelector } from './components/TimelineSelector';
import { SearchBar } from './components/SearchBar';
import { AutoRefreshIndicator } from './components/AutoRefreshIndicator';
import { FidsTable } from './components/FidsTable';
import { FlightDetailDrawer } from './components/FlightDetailDrawer';
import { TrafficChart } from './components/TrafficChart';
import { RouteMap } from './components/RouteMap';
import { Language, translations } from './i18n';
import {
  Maximize2,
  Minimize2,
  AlertCircle,
  Plane,
  Star,
  Calendar,
  Bell,
  X,
  CheckCircle2,
  Clock,
  Ban,
  Globe,
  BarChart3,
  Building2,
  Repeat,
  BellRing,
} from 'lucide-react';

const DEFAULT_AIRPORTS: AirportOption[] = [
  { iata: 'ARN', name: 'Stockholm Arlanda', city: 'Stockholm', isHub: true },
  { iata: 'GOT', name: 'Göteborg Landvetter', city: 'Göteborg', isHub: true },
  { iata: 'BMA', name: 'Stockholm Bromma', city: 'Stockholm', isHub: true },
  { iata: 'LLA', name: 'Luleå Airport', city: 'Luleå', isHub: true },
  { iata: 'MMX', name: 'Malmö Airport', city: 'Malmö', isHub: true },
  { iata: 'UME', name: 'Umeå Airport', city: 'Umeå', isHub: false },
  { iata: 'OSD', name: 'Åre Östersund', city: 'Östersund', isHub: false },
  { iata: 'VBY', name: 'Visby Airport', city: 'Visby', isHub: false },
  { iata: 'RNB', name: 'Ronneby Airport', city: 'Ronneby', isHub: false },
  { iata: 'KRN', name: 'Kiruna Airport', city: 'Kiruna', isHub: false },
];

const REFRESH_INTERVAL = 30;
const WATCHLIST_STORAGE_KEY = 'swedavia_fids_watchlist';
const LANGUAGE_STORAGE_KEY = 'swedavia_fids_lang';

function getStockholmDateOffset(offsetDays: number): string {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Stockholm',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

type QuickFilter = 'all' | 'starred' | 'delayed';

export function App() {
  const [airports, setAirports] = useState<AirportOption[]>(DEFAULT_AIRPORTS);
  const [selectedAirport, setSelectedAirport] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const ap = (params.get('airport') || '').toUpperCase().trim();
    return /^[A-Z]{3}$/.test(ap) ? ap : 'ARN';
  });
  const [mode, setMode] = useState<FlightMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'arrivals' ? 'arrivals' : 'departures';
  });
  const [timeframe, setTimeframe] = useState<TimeFrame>('upcoming');
  const [dateOffset, setDateOffset] = useState<number>(() => {
    const params = new URLSearchParams(window.location.search);
    const d = Number(params.get('day'));
    return d === -1 || d === 1 ? d : 0;
  }); // -1 yesterday, 0 today, 1 tomorrow
  const [searchQuery, setSearchQuery] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('q') || '';
  });
  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );
  const [changeHistory, setChangeHistory] = useState<
    Record<string, { timestamp: string; summary: string }[]>
  >({});
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [terminalFilter, setTerminalFilter] = useState<string>('all');
  const [showAnalytics, setShowAnalytics] = useState<boolean>(true);
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved === 'sv' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });
  const t = translations[lang];

  // Detail Drawer state & deep-link restoration ref
  const [selectedFlight, setSelectedFlight] = useState<FlightItem | null>(null);
  const pendingFlightParamRef = useRef<string | null>(
    new URLSearchParams(window.location.search).get('flight')?.toUpperCase().trim() || null
  );

  // Sync shareable URL query params (deep links)
  useEffect(() => {
    const params = new URLSearchParams();
    params.set('airport', selectedAirport);
    params.set('mode', mode);
    if (dateOffset !== 0) params.set('day', String(dateOffset));
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedFlight) {
      params.set('flight', selectedFlight.flight);
    } else if (pendingFlightParamRef.current) {
      params.set('flight', pendingFlightParamRef.current);
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState({}, '', nextUrl);
  }, [selectedAirport, mode, dateOffset, searchQuery, selectedFlight]);

  // Kiosk auto-rotation (switches Departures <-> Arrivals every 20s)
  useEffect(() => {
    if (!isRotating) return;
    const id = window.setInterval(() => {
      setMode((prev) => (prev === 'departures' ? 'arrivals' : 'departures'));
    }, 20000);
    return () => window.clearInterval(id);
  }, [isRotating]);

  const toggleNotifications = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') {
      setNotificationsEnabled((prev) => !prev);
      return;
    }
    const perm = await Notification.requestPermission();
    setNotificationsEnabled(perm === 'granted');
  }, []);

  // Persist language
  useEffect(() => {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const [allFlights, setAllFlights] = useState<FlightItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [countdown, setCountdown] = useState<number>(REFRESH_INTERVAL);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Watchlist persisted in localStorage
  const [starredFlights, setStarredFlights] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch {
      // ignore storage errors
    }
    return new Set();
  });

  // Live change highlighting & toasts
  const starredFlightsRef = useRef<Set<string>>(starredFlights);
  useEffect(() => {
    starredFlightsRef.current = starredFlights;
  }, [starredFlights]);

  const notificationsEnabledRef = useRef<boolean>(notificationsEnabled);
  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  const abortControllerRef = useRef<AbortController | null>(null);

  const prevSnapshotRef = useRef<{
    contextKey: string;
    flights: Map<string, { resource: string; status: string; estimated_time?: string | null }>;
  } | null>(null);
  const [changedFlights, setChangedFlights] = useState<Map<string, string[]>>(new Map());
  const [toasts, setToasts] = useState<WatchlistToast[]>([]);

  const targetDate = useMemo(() => getStockholmDateOffset(dateOffset), [dateOffset]);

  // Persist watchlist
  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(Array.from(starredFlights)));
    } catch {
      // ignore
    }
  }, [starredFlights]);

  const toggleStar = useCallback((flightNumber: string) => {
    setStarredFlights((prev) => {
      const next = new Set(prev);
      if (next.has(flightNumber)) {
        next.delete(flightNumber);
      } else {
        next.add(flightNumber);
      }
      return next;
    });
  }, []);

  const pushToast = useCallback((flight: string, message: string) => {
    const id = `${flight}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, flight, message, timestamp: Date.now() }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 9000);
  }, []);

  // Fetch airports on initial mount
  useEffect(() => {
    fetch('/api/airports')
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error('Failed to fetch airports');
      })
      .then((data: AirportOption[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setAirports(data);
        }
      })
      .catch(() => {
        // Fallback to default airports
      });
  }, []);

  // Fetch all flights for current airport, mode & date
  const fetchFlights = useCallback(
    async (isBackground = false) => {
      if (!isBackground) {
        setIsLoading(true);
        setAllFlights([]);
      } else {
        setIsRefreshing(true);
      }
      setError(null);

      const contextKey = `${selectedAirport}|${mode}|${targetDate}`;

      // Abort any previous in-flight request to prevent stale race overwrites
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await fetch(
          `/api/flights?airport=${selectedAirport}&mode=${mode}&timeframe=all&date=${targetDate}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || `HTTP Error ${response.status}`);
        }

        const data: FlightItem[] = await response.json();

        // Snapshot diff detection for live change highlighting & watchlist alerts
        const newMap = new Map<
          string,
          { resource: string; status: string; estimated_time?: string | null }
        >();
        const diffs = new Map<string, string[]>();

        for (const f of data) {
          newMap.set(f.flight, {
            resource: f.resource,
            status: f.status,
            estimated_time: f.estimated_time,
          });
        }

        const prev = prevSnapshotRef.current;
        if (prev && prev.contextKey === contextKey) {
          for (const f of data) {
            const old = prev.flights.get(f.flight);
            if (!old) continue;
            const changes: string[] = [];
            if (old.resource !== f.resource) {
              changes.push(`${old.resource} → ${f.resource}`);
            }
            if (old.status !== f.status) {
              changes.push(`${old.status} → ${f.status}`);
            } else if ((old.estimated_time || '') !== (f.estimated_time || '') && f.estimated_time) {
              changes.push(`Est ${f.estimated_time}`);
            }
            if (changes.length > 0) {
              const summary = changes.join(' • ');
              diffs.set(f.flight, changes);
              const ts = new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Europe/Stockholm',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date());
              setChangeHistory((prevHist) => ({
                ...prevHist,
                [f.flight]: [{ timestamp: ts, summary }, ...(prevHist[f.flight] || []).slice(0, 9)],
              }));
              if (starredFlightsRef.current.has(f.flight)) {
                pushToast(f.flight, summary);
                if (
                  notificationsEnabledRef.current &&
                  typeof Notification !== 'undefined' &&
                  Notification.permission === 'granted'
                ) {
                  try {
                    new Notification(`${f.flight} updated`, { body: summary });
                  } catch {
                    // ignore notification errors
                  }
                }
              }
            }
          }
        }

        prevSnapshotRef.current = { contextKey, flights: newMap };

        if (diffs.size > 0) {
          setChangedFlights(diffs);
          window.setTimeout(() => setChangedFlights(new Map()), 5000);
        }

        setAllFlights(data);
        if (pendingFlightParamRef.current) {
          const targetFlight = pendingFlightParamRef.current;
          const match = data.find((f) => f.flight.toUpperCase() === targetFlight);
          if (match) {
            setSelectedFlight(match);
          }
          pendingFlightParamRef.current = null;
        } else {
          setSelectedFlight((current) =>
            current ? data.find((f) => f.flight === current.flight && f.time === current.time) || current : null
          );
        }
        setLastUpdated(new Date());
        setCountdown(REFRESH_INTERVAL);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [selectedAirport, mode, targetDate, pushToast]
  );

  // Re-fetch when airport, mode, or date changes
  useEffect(() => {
    fetchFlights(false);
  }, [fetchFlights]);

  // Switch timeframe sensibly when picking Yesterday/Tomorrow
  useEffect(() => {
    if (dateOffset !== 0) {
      setTimeframe('all');
    } else {
      setTimeframe('upcoming');
    }
  }, [dateOffset]);

  // Polling countdown interval (30 seconds)
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchFlights(true);
          return REFRESH_INTERVAL;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [fetchFlights]);

  // Summary stats
  const stats = useMemo(() => {
    const total = allFlights.length;
    const upcoming = allFlights.filter((f) => !f.is_past).length;
    const cancelled = allFlights.filter((f) => f.status.toLowerCase().includes('cancel')).length;
    const delayed = allFlights.filter((f) => {
      const s = f.status.toLowerCase();
      return (
        (typeof f.delay_minutes === 'number' && f.delay_minutes >= 15) ||
        s.includes('delay') ||
        s.includes('estimated') ||
        s.includes('expected')
      );
    }).length;
    const onTimePct =
      total > 0 ? Math.max(0, Math.round(((total - delayed - cancelled) / total) * 100)) : 100;
    const starredHere = allFlights.filter((f) => starredFlights.has(f.flight)).length;
    return { total, upcoming, cancelled, delayed, onTimePct, starredHere };
  }, [allFlights, starredFlights]);

  // Split into upcoming and past
  const upcomingFlights = useMemo(
    () => allFlights.filter((f) => !f.is_past),
    [allFlights]
  );

  const pastFlights = useMemo(
    () => allFlights.filter((f) => Boolean(f.is_past)),
    [allFlights]
  );

  // Active list based on chosen timeframe
  const activeFlightsList = useMemo(() => {
    if (timeframe === 'upcoming') return upcomingFlights;
    if (timeframe === 'past') return pastFlights;
    return allFlights;
  }, [timeframe, upcomingFlights, pastFlights, allFlights]);

  // Available terminals for quick filter chips
  const availableTerminals = useMemo(() => {
    const set = new Set<string>();
    for (const f of allFlights) {
      if (f.terminal && f.terminal !== '-') {
        set.add(f.terminal);
      }
    }
    return Array.from(set).sort();
  }, [allFlights]);

  // Filtered flights based on quick filter + category + terminal + live search
  const filteredFlights = useMemo(() => {
    let base = activeFlightsList;

    if (quickFilter === 'starred') {
      base = allFlights.filter((f) => starredFlights.has(f.flight));
    } else if (quickFilter === 'delayed') {
      base = base.filter((f) => {
        const s = f.status.toLowerCase();
        return (
          (typeof f.delay_minutes === 'number' && f.delay_minutes >= 15) ||
          s.includes('delay') ||
          s.includes('estimated') ||
          s.includes('expected')
        );
      });
    }

    if (categoryFilter !== 'all') {
      base = base.filter(
        (f) => (f.flight_category || '').toLowerCase() === categoryFilter.toLowerCase()
      );
    }

    if (terminalFilter !== 'all') {
      base = base.filter((f) => f.terminal === terminalFilter);
    }

    if (!searchQuery.trim()) return base;
    const raw = searchQuery.trim();
    const q = raw.toLowerCase();
    // Exact 3-letter uppercase IATA code (e.g. from clicking route map) matches remote_iata or flight city code precisely
    if (/^[A-Z]{3}$/.test(raw)) {
      const exactIataMatches = base.filter((f) => (f.remote_iata || '').toUpperCase() === raw);
      if (exactIataMatches.length > 0) return exactIataMatches;
    }
    return base.filter(
      (f) =>
        f.flight.toLowerCase().includes(q) ||
        f.city.toLowerCase().includes(q) ||
        f.airline.toLowerCase().includes(q) ||
        f.resource.toLowerCase().includes(q) ||
        f.status.toLowerCase().includes(q) ||
        (f.remote_iata || '').toLowerCase().includes(q)
    );
  }, [
    activeFlightsList,
    allFlights,
    quickFilter,
    starredFlights,
    categoryFilter,
    terminalFilter,
    searchQuery,
  ]);

  // Toggle fullscreen mode
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const currentAirportInfo = airports.find((a) => a.iata === selectedAirport);

  return (
    <div className="min-h-screen bg-fids-bg text-slate-100 flex flex-col selection:bg-amber-500 selection:text-slate-950">
      {/* Top Ambience Glow */}
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-32 bg-gradient-to-b from-cyan-500/10 via-amber-500/5 to-transparent blur-3xl pointer-events-none"></div>

      {/* Main App Container */}
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 flex flex-col space-y-5 relative z-10">
        {/* Header Bar */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-fids-border/70">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.3)] shrink-0">
              <Plane className="w-5 h-5 transform -rotate-45" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-black tracking-tight text-white">SWEDAVIA</h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-950/70 text-cyan-300 border border-cyan-800/60 uppercase tracking-wider whitespace-nowrap shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  {t.liveTerminal}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {currentAirportInfo?.name}{' '}
                <span className="font-mono text-slate-500">({currentAirportInfo?.iata})</span>
                <span className="mx-1.5 text-slate-600">•</span>
                <span>{targetDate}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
            {/* Bilingual SV / EN Toggle */}
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'sv' : 'en'))}
              title="Switch language (Svenska / English)"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-fids-surface/90 border border-fids-border hover:border-cyan-500/50 text-xs font-mono font-bold text-slate-200 hover:text-white transition-all backdrop-blur-md shadow-sm"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <span className={lang === 'sv' ? 'text-amber-300' : 'text-slate-500'}>SV</span>
              <span className="text-slate-600">/</span>
              <span className={lang === 'en' ? 'text-amber-300' : 'text-slate-500'}>EN</span>
            </button>

            <AutoRefreshIndicator
              countdown={countdown}
              totalInterval={REFRESH_INTERVAL}
              isRefreshing={isRefreshing}
              onRefresh={() => fetchFlights(true)}
              lastUpdated={lastUpdated}
            />
            <LiveClock />
            <button
              type="button"
              onClick={toggleNotifications}
              title={
                notificationsEnabled
                  ? 'Desktop alerts enabled for watched flights'
                  : 'Enable desktop alerts for watched flights'
              }
              className={`p-2.5 rounded-xl border transition-all backdrop-blur-md shadow-sm ${
                notificationsEnabled
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                  : 'bg-fids-surface/90 border-fids-border hover:border-slate-500 text-slate-400 hover:text-white'
              }`}
            >
              <BellRing className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsRotating((r) => !r)}
              title={
                isRotating
                  ? 'Stop Kiosk auto-rotation (20s)'
                  : 'Start Kiosk auto-rotation (Departures ↔ Arrivals every 20s)'
              }
              className={`p-2.5 rounded-xl border transition-all backdrop-blur-md shadow-sm ${
                isRotating
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 animate-pulse'
                  : 'bg-fids-surface/90 border-fids-border hover:border-slate-500 text-slate-400 hover:text-white'
              }`}
            >
              <Repeat className="w-4 h-4" />
            </button>
            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Kiosk Fullscreen'}
              className="p-2.5 rounded-xl bg-fids-surface/90 border border-fids-border hover:border-slate-500 text-slate-400 hover:text-white transition-all backdrop-blur-md shadow-sm"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Primary Controls Row: Airport Selector (left) + Date Switcher (right) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <AirportSelector
            airports={airports}
            selectedAirport={selectedAirport}
            onSelectAirport={(code) => {
              setSelectedAirport(code);
              setQuickFilter('all');
              setCategoryFilter('all');
              setTerminalFilter('all');
            }}
          />

          <div className="inline-flex items-center p-1 bg-fids-surface/90 border border-fids-border rounded-xl text-xs font-mono self-start lg:self-auto shrink-0">
            <Calendar className="w-3.5 h-3.5 text-slate-400 ml-2 mr-1.5" />
            {[
              { label: t.yesterday, short: 'Yest', offset: -1 },
              { label: t.today, short: 'Today', offset: 0 },
              { label: t.tomorrow, short: 'Tmrw', offset: 1 },
            ].map((opt) => (
              <button
                key={opt.offset}
                onClick={() => setDateOffset(opt.offset)}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  dateOffset === opt.offset
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-[0_0_12px_rgba(6,182,212,0.15)]'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <span className="hidden sm:inline">{opt.label}</span>
                <span className="sm:hidden">{opt.short}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Compact KPI Summary Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="px-4 py-3 rounded-xl bg-fids-surface/75 border border-fids-border/80 border-l-2 border-l-cyan-400/80 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                {t.remaining}
              </div>
              <div className="text-xl font-mono font-black text-white tabular-nums leading-tight mt-0.5">
                {stats.upcoming}
              </div>
            </div>
            <Plane className="w-4 h-4 text-cyan-400/70" />
          </div>

          <div className="px-4 py-3 rounded-xl bg-fids-surface/75 border border-fids-border/80 border-l-2 border-l-emerald-400/80 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                {t.onTimeRate}
              </div>
              <div className="text-xl font-mono font-black text-emerald-300 tabular-nums leading-tight mt-0.5">
                {stats.onTimePct}%
              </div>
            </div>
            <CheckCircle2 className="w-4 h-4 text-emerald-400/70" />
          </div>

          <button
            onClick={() => setQuickFilter((qf) => (qf === 'delayed' ? 'all' : 'delayed'))}
            className={`px-4 py-3 rounded-xl border border-l-2 flex items-center justify-between text-left transition-all ${
              quickFilter === 'delayed'
                ? 'bg-amber-950/50 border-amber-400/60 border-l-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
                : 'bg-fids-surface/75 border-fids-border/80 border-l-amber-400/80 hover:border-amber-500/40'
            }`}
          >
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                {t.delayedEst}
              </div>
              <div className="text-xl font-mono font-black text-amber-300 tabular-nums leading-tight mt-0.5">
                {stats.delayed}
              </div>
            </div>
            <Clock className="w-4 h-4 text-amber-400/70" />
          </button>

          <div className="px-4 py-3 rounded-xl bg-fids-surface/75 border border-fids-border/80 border-l-2 border-l-rose-400/80 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                {t.cancelled}
              </div>
              <div className="text-xl font-mono font-black text-rose-300 tabular-nums leading-tight mt-0.5">
                {stats.cancelled}
              </div>
            </div>
            <Ban className="w-4 h-4 text-rose-400/70" />
          </div>
        </div>

        {/* Unified Command Bar: Row 1 (Mode + Search) | Row 2 (Timeline + Watchlist / Active Filter) */}
        <div className="bg-slate-950/50 border border-fids-border/80 rounded-2xl overflow-hidden backdrop-blur-md">
          <div className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <ModeSelector
              mode={mode}
              onSelectMode={(m) => setMode(m)}
              departuresCount={mode === 'departures' ? allFlights.length : undefined}
              arrivalsCount={mode === 'arrivals' ? allFlights.length : undefined}
              departuresLabel={t.departures}
              arrivalsLabel={t.arrivals}
            />

            <SearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              resultCount={filteredFlights.length}
              totalCount={activeFlightsList.length}
              placeholder={t.searchPlaceholder}
            />
          </div>

          <div className="px-3 py-2.5 bg-slate-950/60 border-t border-fids-border/60 flex flex-wrap items-center justify-between gap-2.5">
            <TimelineSelector
              timeframe={timeframe}
              onSelectTimeframe={(tf) => {
                setQuickFilter('all');
                setTimeframe(tf);
              }}
              mode={mode}
              upcomingCount={upcomingFlights.length}
              pastCount={pastFlights.length}
              allCount={allFlights.length}
              labels={{
                nowUpcoming: t.nowUpcoming,
                nowInbound: t.nowInbound,
                earlierDepartures: t.earlierDepartures,
                earlierArrivals: t.earlierArrivals,
                allDay: t.allDay,
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              {quickFilter !== 'all' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-950/70 border border-amber-500/40 text-amber-200 font-mono text-[11px]">
                  <span>
                    {quickFilter === 'starred'
                      ? `${t.watchlist} (${t.allDay})`
                      : `${t.delayedLabel} (${timeframe})`}
                    : <strong>{filteredFlights.length}</strong>
                  </span>
                  <button
                    onClick={() => setQuickFilter('all')}
                    className="p-0.5 rounded hover:bg-amber-500/20 text-amber-300"
                    title={t.clearFilter}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              <button
                onClick={() => setShowAnalytics((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${
                  showAnalytics
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                    : 'bg-fids-surface/90 text-slate-300 border-fids-border hover:border-cyan-500/40 hover:text-cyan-200'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{t.analyticsView}</span>
              </button>

              <button
                onClick={() => setQuickFilter((qf) => (qf === 'starred' ? 'all' : 'starred'))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${
                  quickFilter === 'starred'
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/60 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                    : 'bg-fids-surface/90 text-slate-300 border-fids-border hover:border-amber-500/40 hover:text-amber-200'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    quickFilter === 'starred' || stats.starredHere > 0
                      ? 'fill-amber-400 text-amber-400'
                      : ''
                  }`}
                />
                <span>{t.watchlist}</span>
                <span className="px-1.5 py-0.2 rounded bg-slate-950/70 font-mono text-[10px]">
                  {stats.starredHere}
                </span>
              </button>
            </div>
          </div>

          {/* Row 3: Quick Filter Chips (Category & Terminal) */}
          <div className="px-3 py-2 bg-slate-950/40 border-t border-fids-border/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all', label: t.allCategories },
                { key: 'Domestic', label: t.domestic },
                { key: 'Schengen', label: t.schengen },
                { key: 'International', label: t.international },
              ].map((cat) => (
                <button
                  key={cat.key}
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-all border ${
                    categoryFilter === cat.key
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                      : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {availableTerminals.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-500 mr-0.5" />
                <button
                  onClick={() => setTerminalFilter('all')}
                  className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold transition-all border ${
                    terminalFilter === 'all'
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                      : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                >
                  {t.allCategories}
                </button>
                {availableTerminals.map((term) => (
                  <button
                    key={term}
                    onClick={() => setTerminalFilter(term)}
                    className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold transition-all border ${
                      terminalFilter === term
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                        : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {term}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Analytics & Interactive Route Map */}
        {showAnalytics && allFlights.length > 0 && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <TrafficChart
              flights={allFlights}
              title={t.hourlyTraffic}
              peakLabel={t.peakHour}
              onTimeLabel={t.onTimeLabel}
              delayedLabel={t.delayedLabel}
            />
            <RouteMap
              flights={allFlights}
              hubIata={selectedAirport}
              title={t.routeMapTitle}
              mappedLabel={t.mappedRoutes}
              hint={t.activeRoutesHint}
              onSelectDestination={(iata) => {
                setSearchQuery(iata);
                setTimeframe('all');
              }}
            />
          </div>
        )}

        {/* Error Banner if any */}
        {error && (
          <div className="flex items-center gap-3 p-4 bg-rose-950/60 border border-rose-500/50 rounded-xl text-rose-200 text-sm shadow-lg">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            <div className="flex-1">
              <strong>Connection Error:</strong> {error}
            </div>
            <button
              onClick={() => fetchFlights(false)}
              className="px-3 py-1 bg-rose-900/80 hover:bg-rose-800 text-white rounded-lg text-xs font-bold uppercase tracking-wider"
            >
              Retry
            </button>
          </div>
        )}

        {/* FIDS Flight Board Table */}
        <main className="flex-1">
          <FidsTable
            flights={filteredFlights}
            mode={mode}
            timeframe={timeframe}
            isLoading={isLoading}
            searchQuery={searchQuery}
            quickFilter={quickFilter}
            onClearSearch={() => setSearchQuery('')}
            onClearQuickFilter={() => setQuickFilter('all')}
            onSwitchTimeframe={(tf) => {
              setQuickFilter('all');
              setTimeframe(tf);
            }}
            starredFlights={starredFlights}
            onToggleStar={toggleStar}
            onSelectFlight={(flight) => setSelectedFlight(flight)}
            changedFlights={changedFlights}
            labels={{
              time: t.time,
              flight: t.flight,
              destination: t.destination,
              origin: t.origin,
              airline: t.airline,
              term: t.term,
              gate: t.gate,
              baggageBelt: t.baggageBelt,
              status: t.status,
              clickRowHint: t.clickRowHint,
              noFlightsTitle: t.noFlightsTitle,
              clearSearch: t.clearSearch,
              clearWatchlist: t.clearWatchlist,
              clearDelay: t.clearDelay,
              showingAll: t.showingAll,
              showing: t.showing,
              departuresWord: t.departuresWord,
              arrivalsWord: t.arrivalsWord,
              activeBoarding: t.activeBoarding,
              inboundLanded: t.inboundLanded,
              estimatedDelayed: t.estimatedDelayed,
              cancelledLegend: t.cancelledLegend,
            }}
          />
        </main>

        {/* Footer */}
        <footer className="pt-4 pb-2 border-t border-fids-border/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            Powered by Swedavia Airport & Flight Open API • Europe/Stockholm Time
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            FastAPI TTL Cache + React Modern FIDS
          </div>
        </footer>
      </div>

      {/* Flight Detail Drawer */}
      <FlightDetailDrawer
        flight={selectedFlight}
        mode={mode}
        isStarred={selectedFlight ? starredFlights.has(selectedFlight.flight) : false}
        changeHistory={selectedFlight ? changeHistory[selectedFlight.flight] || [] : []}
        onToggleStar={toggleStar}
        onClose={() => setSelectedFlight(null)}
      />

      {/* Live Watchlist Change Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto animate-toast-in p-3.5 rounded-2xl bg-[#0b1120]/95 border border-amber-400/50 shadow-[0_12px_32px_rgba(0,0,0,0.6)] backdrop-blur-md flex items-start gap-3"
            >
              <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-300 shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-mono font-bold text-yellow-200">
                  {toast.flight} UPDATED
                </div>
                <div className="text-xs text-slate-200 mt-0.5 break-words">{toast.message}</div>
              </div>
              <button
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="text-slate-500 hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
