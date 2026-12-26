<div align="center">

# ✈️ Swedavia Live Terminal

### Real-Time Scandinavian Flight Information, Analytics & Route Network

A modern, security-hardened flight information display platform for Sweden's Swedavia airports, built with **React 18**, **TypeScript**, **FastAPI**, and async **httpx** — evolving from a reverse-engineered Python terminal tracker (`app.py`) into a responsive web app for mobile, tablet, and desktop.

<p>
  <img alt="React 18" src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=0f172a" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Async-009688?style=flat-square&logo=fastapi&logoColor=white" />
  <img alt="Python" src="https://img.shields.io/badge/Python-3.12+-3776AB?style=flat-square&logo=python&logoColor=white" />
  <img alt="Docker" src="https://img.shields.io/badge/Deploy-Docker_%2F_Caddy-2496ED?style=flat-square&logo=docker&logoColor=white" />
  <img alt="Tests" src="https://img.shields.io/badge/Tests-7%2F7_passing-10b981?style=flat-square" />
  <a href="https://github.com/Chrisztopher-dot/swedavia-flight/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Chrisztopher-dot/swedavia-flight/actions/workflows/ci.yml/badge.svg?style=flat-square" /></a>
</p>

<p>
  <a href="#-preview">Preview</a> •
  <a href="#-overview">Overview</a> •
  <a href="#-capabilities">Capabilities</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-reverse-engineering-journey">Journey</a> •
  <a href="#-security--hardening">Security</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-project-structure">Structure</a>
</p>

</div>

---

## 🖥️ Preview

<p align="center">
  <img src="docs/preview.png" alt="Swedavia Live Terminal — flight board, hourly traffic chart, and interactive route map" width="100%" />
</p>

---

## ✨ Overview

| Area | Details |
| :--- | :--- |
| **APL Project 2026** | Reverse engineering of Swedavia's live open APIs (`api.swedavia.se`), evolved from a **Rich TUI** into a full-stack Scandinavian FIDS board |
| **Network Coverage** | All Swedavia airports — **2-line hub cards** (`ARN`, `GOT`, `BMA`, `LLA`, `MMX`) plus regional dropdown (`UME`, `OSD`, `VBY`, `RNB`, `KRN`) |
| **Languages** | **100% Bilingual (SV / EN)** — instant toggle persisted in `localStorage` across controls, headers, charts, tooltips, and empty states |
| **Responsive UI** | Verified zero horizontal overflow on **Mobile (`390×844`)**, **Tablet (`768×1024`)**, and **Desktop (`1440×900`)** |
| **Cross-OS Ready** | 1-click launchers for **macOS** (`start.command`) & **Windows** (`start.bat`), `tzdata` included for Windows/Docker, and multi-stage **Dockerfile** + **Caddyfile** |

---

## 🧩 Capabilities

| Module | What It Does |
| :--- | :--- |
| **🛫 Live Flight Board** | Real-time **Departures** & **Arrivals & Baggage** with sticky headers (`max-h-[65vh]`), dynamic `CET`/`CEST` clock, `UPD` change flashes, and 30s auto-refresh. |
| **🧭 Airport & Date Switcher** | Styled 2-line hub selector (`Arlanda`, `Landvetter`, `Bromma`, `Luleå`, `Malmö`) plus **Yesterday / Today / Tomorrow** ISO date browsing. |
| **📊 KPI Strip & Smart Filters** | Compact metrics (**Remaining**, **On-Time Rate**, clickable **Delayed / Est.**, **Cancelled**) plus **Domestic / Schengen / International** and **Terminal** chips. |
| **🗺️ Interactive Route Map** | Pure SVG route network drawing status-colored flight arcs from the selected airport to today's destinations; major hubs layer on top and clicking any dot filters the board. |
| **📈 Hourly Traffic & Delay Chart** | 24-hour stacked SVG bar chart highlighting **peak hour**, on-time vs. delayed volume, and interactive hover readouts. |
| **📋 Flight Detail Drawer** | Slide-over panel showing ICAO/IATA route, Scheduled/Estimated/Actual breakdown, delay badge, check-in desks, **Callsign**, category, codeshares, remarks, session **Update History**, and a **Flightradar24** live-tracking link. |
| **⭐ Watchlist & Alerts** | Star flights (`localStorage`-persisted) for live toast highlights and optional native browser **Notification API** desktop alerts on gate, belt, or status changes. |
| **🔗 Deep Links & Kiosk Mode** | URL-synced `?airport=&mode=&day=&q=&flight=` (restores open drawers on reload), fullscreen mode, and 20s **Kiosk Auto-Rotation** between Departures and Arrivals. |
| **💻 Terminal TUI (`app.py`)** | Original Rich-powered terminal display with keyboard controls for airport and mode switching. |

---

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Upstream["Swedavia Open API (Azure APIM)"]
    FI["/flightinfo/v2\nDepartures & Arrivals"]
    AI["/airportinfo/v2\nAirports Metadata"]
  end

  subgraph Backend["FastAPI Backend (:8000)"]
    RL["Per-IP Rate Limiter\n& Security Headers"]
    VAL["IATA & Date Validation\n+ Strict CORS"]
    CACHE[("Bounded TTL Cache\n25s Flights / 1h Airports")]
  end

  subgraph Frontend["React 18 + TypeScript + Vite"]
    UI["Scandinavian Board\n& Sticky Table"]
    VIZ["SVG RouteMap &\n24h TrafficChart"]
    WL["Watchlist, Toast &\nNotification API"]
    DL["URL Deep Links &\nSV/EN i18n"]
  end

  Upstream -->|"HTTPS + Ocp-Apim Key"| Backend
  Backend -->|"/api/flights & /api/airports"| Frontend
  Upstream -.->|"CLI"| TUI["Rich Terminal App (app.py)"]
```

---

## 🔬 Reverse Engineering Journey

| Phase | Commit | Milestone |
| :--- | :--- | :--- |
| **1. API Discovery & TUI** | `c15abea` | Analyzed Swedavia's APIM gateway and built the initial Python terminal tracker. |
| **2. Arrivals & Dynamic Metadata** | `43a75d6` → `2c75355` | Added dedicated baggage belt layout, keyboard controls, search, and dynamic `/airports` loading. |
| **3. Modern Web FIDS** | `b8415ea` | Built the FastAPI proxy + React/TypeScript/Tailwind Scandinavian web display. |
| **4. Timeline Navigation** | `80fbff8` | Separated active/upcoming flights from earlier movements (`upcoming` / `past` / `all`). |
| **5. 1-Click Launchers** | `a45e834`, `93ae676` | Added `start.command` (macOS), `setup_windows.bat`, and `start.bat` (Windows). |
| **6. Full Platform & Security** | `f14dddb` → `684f6e0` | Async TTL cache, delay-aware `is_past`, Detail Drawer, Watchlist + Notifications, Route Map, Traffic Chart, full SV/EN i18n, deep links, Kiosk rotation, security hardening, `Dockerfile`, `Caddyfile`, and tests. |

### Key API Findings
- **Flat response schema:** Docs implied nested destination objects, but `/flightinfo/v2` returns flat fields at the root level (e.g., `arrivalAirportSwedish`).
- **Required MIME header:** Azure APIM returns HTTP `400` unless `Accept: application/json` is explicitly sent.
- **Actual metadata exposed:** Public `flightinfo/v2` omits `aircraft` type/registration, but provides `flightLegIdentifier.callsign`, ICAO codes (`ESSA`/`EHAM`), `diIndicator` (`D`/`S`/`I`), and `viaDestinations`.

---

## 🔒 Security & Hardening

| Layer | Protection |
| :--- | :--- |
| **API Key Isolation** | `SWEDAVIA_API_KEY` stays strictly server-side in `.env` (`chmod 600`), excluded via `.gitignore` and `.dockerignore`, and never shipped to `frontend/dist`. |
| **Rate Limiting & Cache Bounds** | Built-in sliding-window per-IP rate limiter (`60 req / 60s` → `429 Retry-After`) and capped cache (max `64` entries) to protect API quota and memory. |
| **Input & Path Protection** | `airport` strictly validated against `^[A-Za-z]{3}$` + allowlist; `date` validated with `datetime.strptime`; impossible dates and traversal attempts return `422`. |
| **HTTP Security Headers** | `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/*`, and optional `HSTS`. |
| **CORS & Info Minimization** | Explicit origin allowlist (`GET` only, `allow_credentials=False`), sanitized error messages, minimal `/api/health`, and `DISABLE_DOCS=1` enabled. |
| **GitHub Protection** | Local `.git/hooks/pre-commit` secret guard plus **GitHub Secret Scanning** and **Push Protection** enabled on the repository. |
| **Default Local Binding** | Binds to `127.0.0.1:8000` by default; ready for public HTTPS/TLS via the included [`Caddyfile`](Caddyfile). |

---

## 🚀 Quick Start

### 1-Click Launch
- **macOS / Linux:** Double-click **`start.command`** in Finder (or run `./start.command`).
- **Windows:** Double-click **`start.bat`** *(first time only: run **`setup_windows.bat`** first)*.

### Manual Setup

```bash
# 1. Configure environment variables
cp .env.example .env
chmod 600 .env   # macOS / Linux

# 2. Install Python dependencies & build frontend
python -m pip install -r requirements.txt
npm install --prefix frontend && npm run build --prefix frontend

# 3. Run all-in-one production server
uvicorn server:app --host 127.0.0.1 --port 8000
```

Open **`http://127.0.0.1:8000`** in your browser.

### Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `SWEDAVIA_API_KEY` | *(required unless `DEMO_MODE=1`)* | Subscription key from the Swedavia Open API portal. |
| `DEMO_MODE` | `0` | Set `1` to serve realistic sample flights without an API key (ideal for live portfolio previews). |
| `DISABLE_DOCS` | `1` (in `.env.example`) | Set `1` to disable `/docs` publicly. |
| `RATE_LIMIT_REQUESTS` | `60` | Max `/api/*` requests per IP per window. |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Sliding rate-limit window duration in seconds. |
| `TRUST_PROXY_HEADERS` | `0` | Set `1` when running behind Caddy/Nginx (`X-Forwarded-For`). |
| `ENABLE_HSTS` | `0` | Set `1` when serving over HTTPS/TLS. |
| `ALLOWED_ORIGINS` | `localhost / 127.0.0.1` | Comma-separated CORS allowlist. |

---

## 🔌 API Endpoints

| Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Minimal health check returning `status` and Stockholm `timestamp`. |
| `GET /api/airports` | Dynamic Swedavia airport list (1h TTL cache with local fallback). |
| `GET /api/flights` | Flight movements with `airport`, `mode` (`departures`/`arrivals`), `timeframe` (`all`/`upcoming`/`past`), and optional `date` (`YYYY-MM-DD`). |

---

## 🛠️ Commands & Deployment

| Command | Description |
| :--- | :--- |
| `uvicorn server:app --host 127.0.0.1 --port 8000 --reload` | Start FastAPI backend in dev mode |
| `npm run dev --prefix frontend` | Start Vite frontend dev server (`:5173`) |
| `npm run build --prefix frontend` | Type-check (`tsc`) and build optimized bundle into `frontend/dist` |
| `python app.py` | Run the original Rich terminal FIDS app |
| `docker build -t swedavia-fids .` | Build multi-stage non-root production container |
| `caddy run --config Caddyfile` | Serve publicly with automatic HTTPS/TLS |

### Run Backend Tests
```bash
python -c "import sys; sys.path.insert(0,'.'); from tests import test_server; [v() for k,v in vars(test_server).items() if k.startswith('test_')]; print('7/7 tests passed')"
```

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `/` | Focus instant flight/city/airline search |
| `Esc` | Close Flight Detail Drawer or clear focused search |

---

## 📂 Project Structure

```text
swedavia-reverse-engine/
├── server.py                        # FastAPI backend (async httpx, TTL cache, rate limiter, headers)
├── app.py                           # Original Rich terminal FIDS app
├── requirements.txt                 # Python dependencies (incl. tzdata for Windows/Docker)
├── .env.example                     # Safe configuration template
├── .dockerignore                    # Excludes secrets & dev artifacts from images
├── Dockerfile                       # Multi-stage Node -> Python non-root build
├── Caddyfile                        # Production HTTPS/TLS reverse proxy config
├── start.command                    # 1-click macOS launcher
├── start.bat                        # 1-click Windows launcher
├── setup_windows.bat                # Windows initial environment setup
├── tests/
│   └── test_server.py               # Automated backend & security tests (7/7 passing)
└── frontend/
    ├── index.html                   # Mobile / PWA meta tags & typography
    └── src/
        ├── App.tsx                  # App shell, deep links, Watchlist, alerts & filters
        ├── i18n.ts                  # Complete Swedish / English dictionary
        ├── airportCoords.ts         # IATA coordinates for SVG route projection
        ├── types.ts                 # Shared TypeScript interfaces
        ├── index.css                # Glow effects, row flash & drawer animations
        └── components/
            ├── AirportSelector.tsx      # 2-line hub cards & regional dropdown
            ├── AutoRefreshIndicator.tsx # 30s live countdown & manual refresh
            ├── Clock.tsx                # Dynamic CET / CEST Stockholm clock
            ├── FidsTable.tsx            # Sticky board, UPD badge & localized empty state
            ├── FlightDetailDrawer.tsx   # Slide-over panel, update log & Flightradar24 link
            ├── ModeSelector.tsx         # Departures / Arrivals toggle
            ├── RouteMap.tsx             # Interactive SVG route network
            ├── SearchBar.tsx            # Instant search with exact IATA support
            ├── StatusBadge.tsx          # Color-coded status pills
            ├── TimelineSelector.tsx     # Upcoming / Earlier / 24h tabs
            └── TrafficChart.tsx         # 24h hourly traffic & delay chart
```

---

<div align="center">

<sub>Built for <strong>APL-project 2026</strong> using Swedavia's Open Flight & Airport APIs • All times in <code>Europe/Stockholm</code> (CET / CEST).</sub>

</div>
