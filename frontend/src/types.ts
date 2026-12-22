export interface FlightItem {
  time: string;
  flight: string;
  city: string;
  airline: string;
  terminal: string;
  resource: string;
  status: string;
  is_past?: boolean;
  // Extended detail fields
  scheduled_time?: string | null;
  estimated_time?: string | null;
  actual_time?: string | null;
  delay_minutes?: number | null;
  callsign?: string | null;
  flight_category?: string | null;
  via_destinations?: string[];
  codeshares?: string[];
  check_in_desk?: string | null;
  gate?: string | null;
  belt?: string | null;
  remarks?: string[];
  status_swedish?: string | null;
  status_english?: string | null;
  status_code?: string | null;
  date?: string | null;
  airport_iata?: string | null;
  remote_iata?: string | null;
  airport_icao?: string | null;
  remote_icao?: string | null;
}

export type FlightMode = 'departures' | 'arrivals';

export type TimeFrame = 'upcoming' | 'past' | 'all';

export interface AirportOption {
  iata: string;
  name: string;
  city: string;
  isHub: boolean;
}

export interface WatchlistToast {
  id: string;
  flight: string;
  message: string;
  timestamp: number;
}
