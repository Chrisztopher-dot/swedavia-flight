from datetime import datetime
import logging
import os
import re
import time
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
import httpx
from pydantic import BaseModel, Field

# Load environment variables
load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("swedavia-fids")

API_KEY = os.getenv("SWEDAVIA_API_KEY", "").strip()
DEMO_MODE = os.getenv("DEMO_MODE", "").lower() in {"1", "true", "yes"}
FLIGHT_URL = "https://api.swedavia.se/flightinfo/v2"
AIRPORT_URL = "https://api.swedavia.se/airportinfo/v2"

# Stockholm timezone
TZ_STOCKHOLM = ZoneInfo("Europe/Stockholm")

# Cache settings (bounded to prevent memory exhaustion)
FLIGHTS_CACHE_TTL_SECONDS = 25.0
FLIGHTS_CACHE_MAX_ENTRIES = 64
AIRPORTS_CACHE_TTL_SECONDS = 3600.0

# Per-IP rate limiting (sliding window, zero external dependencies)
RATE_LIMIT_REQUESTS = max(1, int(os.getenv("RATE_LIMIT_REQUESTS", "60")))
RATE_LIMIT_WINDOW_SECONDS = max(1, int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "60")))
RATE_LIMIT_MAX_CLIENTS = 2048
TRUST_PROXY_HEADERS = os.getenv("TRUST_PROXY_HEADERS", "").lower() in {"1", "true", "yes"}
ENABLE_HSTS = os.getenv("ENABLE_HSTS", "").lower() in {"1", "true", "yes"}

# In-memory TTL caches & rate-limit tracker
_flights_cache: Dict[Tuple[str, str, str], Tuple[float, List[Dict[str, Any]]]] = {}
_airports_cache: Optional[Tuple[float, List[Dict[str, Any]]]] = None
_rate_limit_buckets: Dict[str, List[float]] = {}

# Available airports in Swedavia network (fallback)
SWEDAVIA_AIRPORTS = [
    {"iata": "ARN", "name": "Stockholm Arlanda", "city": "Stockholm", "isHub": True},
    {"iata": "GOT", "name": "Göteborg Landvetter", "city": "Göteborg", "isHub": True},
    {"iata": "BMA", "name": "Stockholm Bromma", "city": "Stockholm", "isHub": True},
    {"iata": "LLA", "name": "Luleå Airport", "city": "Luleå", "isHub": True},
    {"iata": "MMX", "name": "Malmö Airport", "city": "Malmö", "isHub": True},
    {"iata": "UME", "name": "Umeå Airport", "city": "Umeå", "isHub": False},
    {"iata": "OSD", "name": "Åre Östersund", "city": "Östersund", "isHub": False},
    {"iata": "VBY", "name": "Visby Airport", "city": "Visby", "isHub": False},
    {"iata": "RNB", "name": "Ronneby Airport", "city": "Ronneby", "isHub": False},
    {"iata": "KRN", "name": "Kiruna Airport", "city": "Kiruna", "isHub": False},
]

HUB_IATAS = {"ARN", "GOT", "BMA", "LLA", "MMX"}
FALLBACK_AIRPORT_CODES = {a["iata"] for a in SWEDAVIA_AIRPORTS}
IATA_PATTERN = re.compile(r"^[A-Z]{3}$")

# Strict CORS allowlist (configurable via ALLOWED_ORIGINS env var)
_default_origins = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000"
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", _default_origins).split(",")
    if origin.strip()
]

# Disable interactive docs only if explicitly requested in production
DOCS_URL = None if os.getenv("DISABLE_DOCS", "").lower() in {"1", "true", "yes"} else "/docs"

app = FastAPI(
    title="Swedavia FIDS API",
    description="Flight Information Display System API for Swedavia Airports",
    version="2.0.0",
    docs_url=DOCS_URL,
    redoc_url=None,
)

# Restrict CORS to known origins and read-only GET requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Accept"],
)


def _get_client_ip(request: Request) -> str:
    """Resolve client IP; only trust X-Forwarded-For behind a configured reverse proxy."""
    if TRUST_PROXY_HEADERS:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _check_rate_limit(client_ip: str) -> Optional[int]:
    """Return Retry-After seconds if rate limit exceeded, otherwise None."""
    now = time.monotonic()
    cutoff = now - RATE_LIMIT_WINDOW_SECONDS

    # Periodic cleanup to keep memory bounded
    if len(_rate_limit_buckets) >= RATE_LIMIT_MAX_CLIENTS:
        stale_ips = [
            ip for ip, timestamps in _rate_limit_buckets.items()
            if not timestamps or timestamps[-1] < cutoff
        ]
        for ip in stale_ips:
            _rate_limit_buckets.pop(ip, None)
        while len(_rate_limit_buckets) >= RATE_LIMIT_MAX_CLIENTS:
            oldest_ip = min(_rate_limit_buckets, key=lambda ip: _rate_limit_buckets[ip][-1] if _rate_limit_buckets[ip] else 0)
            _rate_limit_buckets.pop(oldest_ip, None)

    bucket = [ts for ts in _rate_limit_buckets.get(client_ip, []) if ts >= cutoff]
    if len(bucket) >= RATE_LIMIT_REQUESTS:
        retry_after = max(1, int(RATE_LIMIT_WINDOW_SECONDS - (now - bucket[0])) + 1)
        _rate_limit_buckets[client_ip] = bucket
        return retry_after

    bucket.append(now)
    _rate_limit_buckets[client_ip] = bucket
    return None


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Apply per-IP rate limiting on /api/* and attach standard security headers."""
    from fastapi.responses import JSONResponse

    if request.url.path.startswith("/api/"):
        retry_after = _check_rate_limit(_get_client_ip(request))
        if retry_after is not None:
            response = JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please slow down."},
                headers={"Retry-After": str(retry_after)},
            )
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["Cache-Control"] = "no-store"
            return response

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "img-src 'self' data:; "
        "connect-src 'self'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "object-src 'none'"
    )
    if ENABLE_HSTS:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


class FlightItem(BaseModel):
    time: str
    flight: str
    city: str
    airline: str
    terminal: str
    resource: str
    status: str
    is_past: bool = False
    # Extended detail fields for drawer & analytics
    scheduled_time: Optional[str] = None
    estimated_time: Optional[str] = None
    actual_time: Optional[str] = None
    delay_minutes: Optional[int] = None
    callsign: Optional[str] = None
    flight_category: Optional[str] = None
    via_destinations: List[str] = Field(default_factory=list)
    codeshares: List[str] = Field(default_factory=list)
    check_in_desk: Optional[str] = None
    gate: Optional[str] = None
    belt: Optional[str] = None
    remarks: List[str] = Field(default_factory=list)
    status_swedish: Optional[str] = None
    status_english: Optional[str] = None
    status_code: Optional[str] = None
    date: Optional[str] = None
    airport_iata: Optional[str] = None
    remote_iata: Optional[str] = None
    airport_icao: Optional[str] = None
    remote_icao: Optional[str] = None


def _prune_flights_cache(now_mono: float) -> None:
    """Evict expired entries and enforce a maximum cache size."""
    expired = [
        k for k, (ts, _) in _flights_cache.items()
        if (now_mono - ts) >= FLIGHTS_CACHE_TTL_SECONDS
    ]
    for k in expired:
        _flights_cache.pop(k, None)

    while len(_flights_cache) >= FLIGHTS_CACHE_MAX_ENTRIES:
        oldest_key = min(_flights_cache, key=lambda k: _flights_cache[k][0])
        _flights_cache.pop(oldest_key, None)


def _get_allowed_airport_codes() -> set:
    if _airports_cache and _airports_cache[1]:
        return {a["iata"] for a in _airports_cache[1] if a.get("iata")}
    return FALLBACK_AIRPORT_CODES


def parse_utc(utc_iso: Optional[str]) -> Optional[datetime]:
    """Parse UTC ISO timestamp to timezone-aware Stockholm datetime."""
    if not utc_iso:
        return None
    try:
        dt = datetime.fromisoformat(utc_iso.replace("Z", "+00:00"))
        return dt.astimezone(TZ_STOCKHOLM)
    except Exception:
        return None


def format_time_hhmm(utc_iso: Optional[str]) -> Optional[str]:
    """Convert UTC ISO timestamp to Europe/Stockholm HH:MM."""
    dt = parse_utc(utc_iso)
    return dt.strftime("%H:%M") if dt else None


def extract_city_display(flight_data: Dict[str, Any], mode: str) -> Tuple[str, str]:
    """Extract clean destination/origin city with IATA code, plus raw remote IATA."""
    ident = flight_data.get("flightLegIdentifier") or {}

    if mode == "departures":
        city = (
            flight_data.get("arrivalAirportEnglish")
            or flight_data.get("arrivalAirportSwedish")
            or ""
        )
        iata = (ident.get("arrivalAirportIata") or "").strip().upper()
    else:
        city = (
            flight_data.get("departureAirportEnglish")
            or flight_data.get("departureAirportSwedish")
            or ""
        )
        iata = (ident.get("departureAirportIata") or "").strip().upper()

    city = city.strip()
    if not city and iata:
        return iata, iata
    if not city:
        return "--", ""

    if iata and iata not in city.upper():
        return f"{city} {iata}", iata

    return city, iata


def extract_resource(flight_data: Dict[str, Any], mode: str) -> Tuple[str, Optional[str], Optional[str]]:
    """Format Gate for departures, or Baggage Belt for arrivals. Returns (display, raw_gate, raw_belt)."""
    loc = flight_data.get("locationAndStatus") or {}
    bag = flight_data.get("baggage") or {}

    raw_gate_val = loc.get("gate")
    gate_str = str(raw_gate_val).strip() if raw_gate_val and str(raw_gate_val).strip() else None

    raw_belt_val = (
        loc.get("baggageClaimUnit")
        or bag.get("belt")
        or bag.get("baggageClaimUnit")
    )
    belt_str = str(raw_belt_val).strip() if raw_belt_val and str(raw_belt_val).strip() else None

    if mode == "departures":
        if gate_str:
            display = gate_str if gate_str.lower().startswith("gate") else f"Gate {gate_str}"
            return display, gate_str, belt_str
        return "Gate TBD", None, belt_str
    else:
        if belt_str:
            display = (
                belt_str
                if belt_str.lower().startswith("baggage belt") or belt_str.lower().startswith("belt")
                else f"Baggage Belt {belt_str}"
            )
            return display, gate_str, belt_str
        return "Awaiting Belt", gate_str, None


def extract_codeshares(flight_data: Dict[str, Any], primary_flight: str) -> List[str]:
    """Extract unique codeshare flight numbers from Swedavia flight object."""
    codes: List[str] = []
    seen = {primary_flight.replace(" ", "").upper()}

    def add_code(val: Any) -> None:
        if not val:
            return
        if isinstance(val, str):
            cleaned = val.strip()
            key = cleaned.replace(" ", "").upper()
            if cleaned and key not in seen:
                seen.add(key)
                codes.append(cleaned)
        elif isinstance(val, dict):
            for k in ("flightId", "flightScheduleNumber", "code", "number"):
                if val.get(k):
                    add_code(val.get(k))
                    break

    raw_codeshares = flight_data.get("codeShareData") or flight_data.get("codeshares") or []
    if isinstance(raw_codeshares, list):
        for item in raw_codeshares:
            add_code(item)

    alt = flight_data.get("flightId")
    if alt:
        add_code(alt)

    return codes[:8]


def extract_remarks(flight_data: Dict[str, Any]) -> List[str]:
    """Extract English/Swedish remarks list."""
    remarks: List[str] = []
    raw_remarks = flight_data.get("remarksEnglish") or []
    if isinstance(raw_remarks, list):
        for r in raw_remarks:
            text = r.get("text") if isinstance(r, dict) else str(r)
            if text and text.strip():
                remarks.append(text.strip())

    if not remarks:
        raw_swe = flight_data.get("remarksSwedish") or []
        if isinstance(raw_swe, list):
            for r in raw_swe:
                text = r.get("text") if isinstance(r, dict) else str(r)
                if text and text.strip():
                    remarks.append(text.strip())

    return remarks


def extract_checkin(flight_data: Dict[str, Any]) -> Optional[str]:
    """Extract check-in desk range/value if present."""
    check_in = flight_data.get("checkIn") or {}
    if isinstance(check_in, dict):
        desk_from = check_in.get("checkInDeskFrom")
        desk_to = check_in.get("checkInDeskTo")
        if desk_from and desk_to and str(desk_from) != str(desk_to):
            return f"{desk_from}–{desk_to}"
        if desk_from:
            return str(desk_from)
        desk = check_in.get("desk") or check_in.get("checkInDesk")
        if desk:
            return str(desk)
    return None


def extract_status(flight_data: Dict[str, Any], mode: str) -> str:
    """Determine normalized status description."""
    loc = flight_data.get("locationAndStatus") or {}
    status_code = (loc.get("flightLegStatus") or "").upper()
    status_en = loc.get("flightLegStatusEnglish") or ""
    status_swe = loc.get("flightLegStatusSwedish") or ""

    time_obj = (
        flight_data.get("departureTime")
        if mode == "departures"
        else flight_data.get("arrivalTime")
    ) or {}

    sched_hhmm = format_time_hhmm(time_obj.get("scheduledUtc"))
    est_hhmm = format_time_hhmm(time_obj.get("estimatedUtc"))
    act_hhmm = format_time_hhmm(time_obj.get("actualUtc"))

    # Cancelled
    if (
        status_code in ["CAN", "CNL"]
        or "cancelled" in status_en.lower()
        or "inställd" in status_swe.lower()
    ):
        return "Cancelled"

    # Departures specific statuses
    if mode == "departures":
        if act_hhmm or status_code in ["ACT", "DEP"] or "startat" in status_swe.lower() or "departed" in status_en.lower():
            return f"Departed {act_hhmm}" if act_hhmm else "Departed"

        if "boarding" in status_en.lower() or "boarding" in status_swe.lower():
            return "Boarding"
        if "gate open" in status_en.lower() or "öppen" in status_swe.lower():
            return "Gate Open"
        if "go to gate" in status_en.lower() or "gå till gate" in status_swe.lower():
            return "Go to Gate"
        if "gate closing" in status_en.lower() or "stänger" in status_swe.lower():
            return "Gate Closing"

        if est_hhmm and est_hhmm != sched_hhmm:
            return f"Estimated {est_hhmm}"

        if status_code in ["SCH", "PLN"] or "planerad" in status_swe.lower():
            return "On Time"

        if status_en:
            return status_en
        return "On Time"

    # Arrivals specific statuses
    else:
        if act_hhmm or status_code in ["LAN", "ARR"] or "landat" in status_swe.lower() or "landed" in status_en.lower():
            return f"Landed {act_hhmm}" if act_hhmm else "Landed"

        if est_hhmm and est_hhmm != sched_hhmm:
            return f"Expected {est_hhmm}"

        if status_code in ["SCH", "PLN"] or "planerad" in status_swe.lower():
            return "On Time"

        if status_en:
            return status_en
        return "On Time"


async def fetch_raw_flights(airport_code: str, mode_val: str, date_str: str) -> List[Dict[str, Any]]:
    """Fetch flights from Swedavia API with async httpx and bounded in-memory TTL cache."""
    cache_key = (airport_code, mode_val, date_str)
    now_mono = time.monotonic()

    cached = _flights_cache.get(cache_key)
    if cached and (now_mono - cached[0]) < FLIGHTS_CACHE_TTL_SECONDS:
        return cached[1]

    url = f"{FLIGHT_URL}/{airport_code}/{mode_val}/{date_str}"
    headers = {
        "Accept": "application/json",
        "Ocp-Apim-Subscription-Key": API_KEY,
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers=headers)
        if resp.status_code == 404:
            _prune_flights_cache(now_mono)
            _flights_cache[cache_key] = (now_mono, [])
            return []
        if resp.status_code != 200:
            logger.warning("Swedavia API error status=%s airport=%s mode=%s date=%s", resp.status_code, airport_code, mode_val, date_str)
            if cached:
                return cached[1]
            raise HTTPException(
                status_code=502,
                detail="Upstream flight service returned an error.",
            )
        data = resp.json()
    except httpx.RequestError as exc:
        logger.warning("Swedavia API connection error: %s", type(exc).__name__)
        if cached:
            return cached[1]
        raise HTTPException(
            status_code=503,
            detail="Unable to reach the flight data service right now.",
        )

    raw_flights = data.get("flights", []) if isinstance(data, dict) else []
    _prune_flights_cache(now_mono)
    _flights_cache[cache_key] = (now_mono, raw_flights)
    return raw_flights


@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "timestamp": datetime.now(TZ_STOCKHOLM).isoformat(),
    }


@app.get("/api/airports")
async def get_airports():
    global _airports_cache
    now_mono = time.monotonic()

    if _airports_cache and (now_mono - _airports_cache[0]) < AIRPORTS_CACHE_TTL_SECONDS:
        return _airports_cache[1]

    if not API_KEY:
        return SWEDAVIA_AIRPORTS

    headers = {
        "Accept": "application/json",
        "Ocp-Apim-Subscription-Key": API_KEY,
    }

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(f"{AIRPORT_URL}/airports", headers=headers)
        if resp.status_code == 200:
            raw = resp.json()
            airports_raw = raw.get("airports", raw) if isinstance(raw, dict) else raw
            if isinstance(airports_raw, list) and len(airports_raw) > 0:
                parsed: List[Dict[str, Any]] = []
                for a in airports_raw:
                    iata = (a.get("iata") or "").strip().upper()
                    if not IATA_PATTERN.match(iata):
                        continue
                    name = (
                        a.get("nameEnglish")
                        or a.get("nameSwedish")
                        or a.get("name")
                        or iata
                    )
                    city = (
                        a.get("cityEnglish")
                        or a.get("citySwedish")
                        or a.get("city")
                        or name
                    )
                    parsed.append(
                        {
                            "iata": iata,
                            "name": name,
                            "city": city,
                            "isHub": iata in HUB_IATAS,
                        }
                    )
                if parsed:
                    parsed.sort(key=lambda x: (not x["isHub"], x["iata"]))
                    _airports_cache = (now_mono, parsed)
                    return parsed
    except Exception as exc:
        logger.warning("Failed to refresh airports list: %s", type(exc).__name__)

    return SWEDAVIA_AIRPORTS


def _generate_demo_flights(airport_code: str, mode_val: str, target_date_str: str, now_local: datetime) -> List[FlightItem]:
    """Generate realistic demo flight items when DEMO_MODE=1 (for portfolio previews without an API key)."""
    base_hour = now_local.hour
    templates = [
        (-2, 15, "SK525", "London LHR", "LHR", "EGLL", "SAS Scandinavian Airlines", "T5", "F33", "2", "International", "SAS525", ["AC6241", "LH6301"], 0, "Departed", "Startat"),
        (-1, 5, "LH803", "Frankfurt FRA", "FRA", "EDDF", "Lufthansa", "T5", "E8", "4", "Schengen", "DLH803", ["SK3601"], 12, "Departed", "Startat"),
        (0, 10, "KL1224", "Amsterdam AMS", "AMS", "EHAM", "KLM Royal Dutch Airlines", "T5", "F35", "6", "Schengen", "KLM94R", ["AF8422", "DL9581"], 20, "Boarding", "Boarding"),
        (0, 35, "SK158", "Göteborg GOT", "GOT", "ESGG", "SAS Scandinavian Airlines", "T4", "C31", "1", "Domestic", "SAS158", [], 0, "Gate Open", "Gate öppen"),
        (0, 50, "BA781", "London LHR", "LHR", "EGLL", "British Airways", "T2", "62", "5", "International", "BAW781C", ["AY5901", "IB7453"], 15, "Estimated", "Beräknad"),
        (1, 15, "AY810", "Helsinki HEL", "HEL", "EFHK", "Finnair", "T2", "64", "3", "Schengen", "FIN810", ["BA6018"], 0, "On Time", "Planerad"),
        (1, 40, "DY4115", "Oslo OSL", "OSL", "ENGM", "Norwegian Air Shuttle", "T5", "D14", "2", "Schengen", "NOZ4115", [], 0, "On Time", "Planerad"),
        (2, 5, "AF1063", "Paris CDG", "CDG", "LFPG", "Air France", "T2", "65", "7", "Schengen", "AFR1063", ["KL2184"], 25, "Estimated", "Beräknad"),
        (2, 30, "SK034", "Luleå LLA", "LLA", "ESPA", "SAS Scandinavian Airlines", "T4", "C34", "1", "Domestic", "SAS034", [], 0, "On Time", "Planerad"),
        (3, 10, "LX1251", "Zurich ZRH", "ZRH", "LSZH", "SWISS", "T5", "F29", "4", "Schengen", "SWR1251", ["LH5722"], 0, "On Time", "Planerad"),
        (3, 45, "FR4688", "Barcelona BCN", "BCN", "LEBL", "Ryanair", "T4", "C39", "8", "Schengen", "RYR4688", [], 0, "Cancelled", "Inställd"),
        (4, 15, "D84043", "Malmö MMX", "MMX", "ESMS", "Norwegian", "T5", "D11", "3", "Domestic", "NSZ4043", [], 0, "On Time", "Planerad"),
    ]
    items: List[FlightItem] = []
    for dh, mm, fno, city, riata, ricao, airline, term, gate, belt, cat, cs, cshares, delay, en_st, swe_st in templates:
        if riata == airport_code:
            continue
        hh = (base_hour + dh) % 24
        sched_str = f"{hh:02d}:{mm:02d}"
        est_hh = (hh + (mm + delay) // 60) % 24
        est_mm = (mm + delay) % 60
        est_str = f"{est_hh:02d}:{est_mm:02d}" if delay > 0 else None
        is_past = dh < 0
        if mode_val == "departures":
            res = f"Gate {gate}"
            status = f"Departed {est_str or sched_str}" if en_st == "Departed" else (f"Estimated {est_str}" if en_st == "Estimated" and est_str else en_st)
        else:
            res = f"Baggage Belt {belt}"
            status = f"Landed {est_str or sched_str}" if en_st == "Departed" else (f"Expected {est_str}" if en_st == "Estimated" and est_str else ("On Time" if en_st in ("Boarding", "Gate Open") else en_st))
        items.append(
            FlightItem(
                time=sched_str,
                flight=fno,
                city=city,
                airline=airline,
                terminal=term,
                resource=res,
                status=status,
                is_past=is_past,
                scheduled_time=sched_str,
                estimated_time=est_str,
                actual_time=est_str or sched_str if is_past else None,
                delay_minutes=delay if delay >= 5 else None,
                callsign=cs,
                flight_category=cat,
                via_destinations=[],
                codeshares=cshares,
                check_in_desk="22–28" if mode_val == "departures" else None,
                gate=gate if mode_val == "departures" else None,
                belt=belt if mode_val == "arrivals" else None,
                remarks=["Demo dataset — configure SWEDAVIA_API_KEY for live AODB feed"],
                status_swedish=swe_st,
                status_english=en_st,
                status_code="CAN" if en_st == "Cancelled" else ("ACT" if is_past else "SCH"),
                date=target_date_str,
                airport_iata=airport_code,
                remote_iata=riata,
                airport_icao="ESSA" if airport_code == "ARN" else "ESGG",
                remote_icao=ricao,
            )
        )
    items.sort(key=lambda x: x.time)
    return items


@app.get("/api/flights", response_model=List[FlightItem])
async def get_flights(
    airport: str = Query(
        default="ARN",
        pattern=r"^[A-Za-z]{3}$",
        description="Airport IATA code (e.g. ARN, GOT, BMA)",
    ),
    mode: str = Query(
        default="departures",
        pattern="^(departures|arrivals)$",
        description="Mode: departures or arrivals",
    ),
    timeframe: str = Query(
        default="all",
        pattern="^(all|upcoming|past)$",
        description="Timeframe: upcoming, past, or all",
    ),
    date: Optional[str] = Query(
        default=None,
        pattern=r"^\d{4}-\d{2}-\d{2}$",
        description="Optional ISO date YYYY-MM-DD",
    ),
):
    airport_code = airport.upper().strip()
    mode_val = mode.lower().strip()
    timeframe_val = timeframe.lower().strip()

    # Validate against known Swedavia airport codes to prevent arbitrary path calls
    if airport_code not in _get_allowed_airport_codes():
        raise HTTPException(
            status_code=400,
            detail="Unsupported airport IATA code.",
        )

    if DEMO_MODE:
        now_local = datetime.now(TZ_STOCKHOLM)
        target_date_str = date or now_local.strftime("%Y-%m-%d")
        demo_items = _generate_demo_flights(airport_code, mode_val, target_date_str, now_local)
        if timeframe_val == "upcoming":
            return [f for f in demo_items if not f.is_past]
        elif timeframe_val == "past":
            return [f for f in demo_items if f.is_past]
        return demo_items

    if not API_KEY:
        logger.error("API key is not configured in server environment.")
        raise HTTPException(
            status_code=503,
            detail="Flight data service is temporarily unavailable.",
        )

    now_local = datetime.now(TZ_STOCKHOLM)
    today_str = now_local.strftime("%Y-%m-%d")

    if date is not None:
        try:
            datetime.strptime(date, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail="Invalid calendar date. Use YYYY-MM-DD.",
            )
        target_date_str = date
    else:
        target_date_str = today_str

    raw_flights = await fetch_raw_flights(airport_code, mode_val, target_date_str)
    result: List[FlightItem] = []

    for f in raw_flights:
        loc = f.get("locationAndStatus") or {}
        status_code = (loc.get("flightLegStatus") or "").upper()
        status_en = loc.get("flightLegStatusEnglish") or ""
        status_swe = loc.get("flightLegStatusSwedish") or ""

        # Filter out deleted flights
        if status_code in ["DEL", "DEL_DEP", "DEL_ARR"] or status_swe.lower() == "borttagen":
            continue

        time_obj = (
            f.get("departureTime") if mode_val == "departures" else f.get("arrivalTime")
        ) or {}
        sched_iso = time_obj.get("scheduledUtc")
        est_iso = time_obj.get("estimatedUtc")
        act_iso = time_obj.get("actualUtc")

        sched_dt = parse_utc(sched_iso)
        est_dt = parse_utc(est_iso)
        act_dt = parse_utc(act_iso)

        formatted_time = sched_dt.strftime("%H:%M") if sched_dt else "--:--"
        est_hhmm = est_dt.strftime("%H:%M") if est_dt else None
        act_hhmm = act_dt.strftime("%H:%M") if act_dt else None

        flight_no = (
            f.get("flightScheduleNumber")
            or f.get("flightId")
            or (f.get("flightLegIdentifier") or {}).get("flightId")
            or "--"
        )

        airline_data = f.get("airlineOperator") or {}
        airline_name = airline_data.get("name") or airline_data.get("iata") or "Unknown Airline"

        terminal = loc.get("terminal") or "-"
        city, remote_iata = extract_city_display(f, mode_val)
        resource, raw_gate, raw_belt = extract_resource(f, mode_val)
        status = extract_status(f, mode_val)

        # Calculate delay minutes relative to scheduled time
        delay_minutes: Optional[int] = None
        comparison_dt = act_dt or est_dt
        if sched_dt and comparison_dt:
            diff_min = round((comparison_dt - sched_dt).total_seconds() / 60)
            if diff_min >= 5 or diff_min <= -5:
                delay_minutes = diff_min
        elif sched_dt and (status.lower().startswith("estimated ") or status.lower().startswith("expected ")):
            # Fallback if Swedavia only put revised HH:MM in status text
            time_match = re.search(r"(\d{2}):(\d{2})", status)
            if time_match:
                hh, mm = int(time_match.group(1)), int(time_match.group(2))
                revised_dt = sched_dt.replace(hour=hh, minute=mm, second=0, microsecond=0)
                diff_min = round((revised_dt - sched_dt).total_seconds() / 60)
                if diff_min >= 5 or diff_min <= -5:
                    delay_minutes = diff_min

        # Real Swedavia metadata from flightLegIdentifier / diIndicator / viaDestinations
        ident = f.get("flightLegIdentifier") or {}
        callsign = (ident.get("callsign") or "").strip() or None
        if mode_val == "departures":
            airport_icao = (ident.get("departureAirportIcao") or "").strip() or None
            remote_icao = (ident.get("arrivalAirportIcao") or "").strip() or None
        else:
            airport_icao = (ident.get("arrivalAirportIcao") or "").strip() or None
            remote_icao = (ident.get("departureAirportIcao") or "").strip() or None

        di_raw = (f.get("diIndicator") or "").strip().upper()
        di_map = {"D": "Domestic", "I": "International", "S": "Schengen"}
        flight_category = di_map.get(di_raw) or (di_raw if di_raw else None)

        raw_via = f.get("viaDestinations") or []
        via_destinations: List[str] = []
        if isinstance(raw_via, list):
            for v in raw_via:
                if isinstance(v, dict):
                    label = v.get("nameEnglish") or v.get("nameSwedish") or v.get("iata")
                    if label:
                        via_destinations.append(str(label).strip())
                elif isinstance(v, str) and v.strip():
                    via_destinations.append(v.strip())

        codeshares = extract_codeshares(f, flight_no)
        remarks = extract_remarks(f)
        check_in_desk = extract_checkin(f)

        # Calculate whether the flight already occurred (past) or is now/upcoming
        # Uses actualUtc -> estimatedUtc -> scheduledUtc so heavily delayed flights stay in Upcoming!
        is_past = False
        if target_date_str < today_str:
            is_past = True
        elif target_date_str > today_str:
            is_past = False
        else:
            effective_dt = act_dt or est_dt or sched_dt
            if effective_dt:
                diff_seconds = (now_local - effective_dt).total_seconds()
                threshold_seconds = 2400 if mode_val == "arrivals" else 1200
                if diff_seconds > threshold_seconds:
                    is_past = True
                elif mode_val == "departures" and "departed" in status.lower() and diff_seconds > 600:
                    is_past = True
                elif mode_val == "arrivals" and "landed" in status.lower() and diff_seconds > 1800:
                    is_past = True

        result.append(
            FlightItem(
                time=formatted_time,
                flight=flight_no,
                city=city,
                airline=airline_name,
                terminal=terminal,
                resource=resource,
                status=status,
                is_past=is_past,
                scheduled_time=formatted_time if formatted_time != "--:--" else None,
                estimated_time=est_hhmm,
                actual_time=act_hhmm,
                delay_minutes=delay_minutes,
                callsign=callsign,
                flight_category=flight_category,
                via_destinations=via_destinations,
                codeshares=codeshares,
                check_in_desk=check_in_desk,
                gate=raw_gate,
                belt=raw_belt,
                remarks=remarks,
                status_swedish=status_swe or None,
                status_english=status_en or None,
                status_code=status_code or None,
                date=target_date_str,
                airport_iata=airport_code,
                remote_iata=remote_iata or None,
                airport_icao=airport_icao,
                remote_icao=remote_icao,
            )
        )

    # Sort flights chronologically by scheduled time
    result.sort(key=lambda x: x.time if x.time != "--:--" else "99:99")

    if timeframe_val == "upcoming":
        return [f for f in result if not f.is_past]
    elif timeframe_val == "past":
        return [f for f in result if f.is_past]

    return result


# Mount static frontend build if available
frontend_dist = os.path.join(os.path.dirname(__file__), "frontend", "dist")
if os.path.exists(frontend_dist):
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="static")


if __name__ == "__main__":
    import uvicorn
    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "8000"))
    reload_enabled = os.getenv("DEBUG", "").lower() in {"1", "true", "yes"}
    uvicorn.run("server:app", host=host, port=port, reload=reload_enabled)
