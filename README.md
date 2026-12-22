# ✈️ Swedavia FIDS — Flight Information Display System

> **APL-projekt 2026:** Reverse engineering av ett levande flyginformationssystem — från terminalbaserad prototyp till en komplett, responsiv och säkerhetsförstärkt realtidsplattform för mobil, surfplatta och dator.

Ett komplett realtidssystem för Swedavias flygplatser som hämtar, bearbetar, analyserar och visualiserar avgångar och ankomster direkt från Swedavias öppna API:er. Projektet startade som en reverse engineering-övning och terminalapplikation i Python (`app.py`), och har utvecklats hela vägen till en modern fullstack-webbapplikation med **FastAPI**, **React/TypeScript**, **Tailwind CSS**, interaktiv **ruttkarta**, **trafik- & förseningsgraf**, fullständig **SV/EN-stöd**, **Watchlist med skrivbordsnotiser**, **säkerhetskontroller i produktionsklass** och färdig **Docker/Caddy-deployment**.

---

## 🧭 Från idé till färdig plattform — hela utvecklingsresan

### Fas 1: Reverse engineering & första terminalprototypen (`c15abea`)
Projektet började med att kartlägga Swedavias öppna REST-API:er i praktiken. Genom att analysera faktiska JSON-svar och API-gatewayens beteende byggdes en första terminalbaserad flight tracker i Python (`app.py`).

### Fas 2: Ankomster, bagageband & interaktiv TUI (`43a75d6` → `2c75355`)
* **Dedikerad ankomstvy:** Anpassade kolumner med fokus på landningstid och bagageband i stället för gate.
* **Tangentbordsstyrning:** Snabbkommandon för att växla mellan flygplatser samt avgångar/ankomster direkt i terminalen.
* **Dynamiska flygplatser & sökfiltrering:** Integration mot `AirportInfo API v2` för att hämta flygplatser dynamiskt och filtrera resultat.
* **Grundläggande dokumentation & repo-struktur:** `README.md`, `.gitignore` och `requirements.txt` (`de19a37`, `90591da`).

### Fas 3: Modern Scandinavian Web FIDS (`b8415ea`)
Systemet tog klivet från terminalen till webbläsaren med en fristående fullstack-arkitektur:
* **Backend (`server.py`):** FastAPI-proxy som normaliserar Swedavias JSON-data och serverar produktionsbygget av frontenden.
* **Frontend (`frontend/`):** En mörk, skandinavisk flygplatsskärm i React, TypeScript, Vite och Tailwind CSS med realtidsklocka (`Europe/Stockholm`), flygplatsväljare, auto-refresh var 30:e sekund, live-sök och färgkodade statusbrickor.

### Fas 4: Tidslinjeseparering (`80fbff8`)
Backend och frontend utökades med tidsfiltrering (`upcoming`, `past`, `all`) och en tydlig `TimelineSelector` så att aktuella och kommande flyg separeras från tidigare avgångar och ankomster.

### Fas 5: 1-klicksstart för macOS & Windows (`a45e834`, `93ae676`)
* **`start.command`** för dubbelklicksstart på macOS.
* **`setup_windows.bat`** och **`start.bat`** för engångsinstallation respektive enkel start på Windows.

### Fas 6: Prestanda, detaljpanel, Watchlist, karta, analys & säkerhet (`f14dddb`)
Den största uppgraderingsfasen förvandlade webbappen till en komplett, härdad och plattformsoberoende realtidsplattform:
* **Asynkron backend & begränsad TTL-cache:** `server.py` migrerades till `httpx.AsyncClient` med in-memory TTL-cache (25 sek för flygdata, max 64 poster; 1 timme för flygplatslistan från `/airportinfo/v2/airports` med lokal fallback).
* **Förseningsmedveten `is_past`-logik & datumstöd:** Använder `actualUtc → estimatedUtc → scheduledUtc` så att kraftigt försenade flyg stannar kvar under *Nu & Kommande*. Valfri `date`-parameter (`YYYY-MM-DD`) driver snabbväxlingen **Igår / Idag / Imorgon**.
* **Riktiga Swedavia-metadata & Flight Detail Drawer:** Klick på valfri rad öppnar sidopanelen med rutt (`ARN → AMS`, `ESSA → EHAM`), tidsuppdelning (schemalagd/beräknad/faktisk + förseningsminuter), terminal, gate/bagageband, incheckningsdiskar, **Callsign**, kategori (`Domestic` / `Schengen` / `International`), `via_destinations`, codeshares, anmärkningar, sessionslogg (*Live Update History*) och direktlänk till **Flightradar24**.
* **Watchlist, `UPD`-markeringar & skrivbordsnotiser:** Stjärnmarkerade flyg sparas i `localStorage`. Ändringar mellan pollingar blinkar till (`UPD`), loggas i detaljpanelen, visar toast-notis och kan skicka riktiga **Notification API**-skrivbordsnotiser.
* **Omdesignad layout & 2-raders flygplatsväljare:** `LIVE TERMINAL`-header (utan `"FIDS"`), kompakt KPI-rad med `tabular-nums`, samlad 2-rads Command Bar, sticky tabellheader (`max-h-[65vh] overflow-auto`) och stilrena 2-raderskort (`ARN / Arlanda`, `GOT / Landvetter`, `BMA / Bromma`, `LLA / Luleå`, `MMX / Malmö` + `More`).
* **Språkväxling (SV / EN) & snabbfilter:** Fullständig växling mellan svenska och engelska i hela gränssnittet (header, lägen, tidslinje, sökfält, tabellrubriker, sidfötter, tomvy och tooltips) samt chips för **Inrikes / Schengen / Utrikes** och **Terminaler**.
* **Timvis trafik- & förseningsgraf (`TrafficChart.tsx`):** 24-timmars stapelgraf i ren SVG som markerar rusningstid och skiljer *i tid* från *försenade*.
* **Interaktiv ruttkarta (`RouteMap.tsx`):** Krökta flygbågar från vald flygplats till dagens destinationer (färgkodade efter status), med större hubbar ritade överst och klickbara punkter som filtrerar tavlan exakt på IATA-kod.
* **Delbara URL:er & Kiosk-autorotation:** Synkar `airport`, `mode`, `day`, `q` och `flight` i URL:en så att även öppen detaljpanel återställs vid omladdning. Kiosk-knappen växlar automatiskt mellan avgångar och ankomster var 20:e sekund.
* **Säkerhetshärdning & deployment:** Strikt CORS-allowlist, säkerhetsheaders (`CSP`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`), strikt IATA-/datumvalidering, inbyggd per-IP rate limiter (`429`), `DISABLE_DOCS=1`, lokal `127.0.0.1`-bindning, `chmod 600` på `.env`, `.env.example`, `Caddyfile` (HTTPS/TLS + HSTS) och flerstegs-`Dockerfile`.
* **Kompatibilitet & tester:** `tzdata>=2024.1` för Windows/Docker, mobilvänliga PWA-meta-taggar, verifierad layout utan horisontell overflow på mobil (`390×844`), surfplatta (`768×1024`) och dator (`1440×900`) samt automatiska backend-tester (`tests/test_server.py`, **7/7 PASS**).

---

## 🧩 Reverse Engineering-dokumentation

### 1. Look at the Application
Två offentliga REST-API:er från Swedavia (`api.swedavia.se`) analyserades:
1. **FlightInfo API v2 (`/flightinfo/v2`):** Realtidsströmmar för avgångar (`departures`) och ankomster (`arrivals`).
2. **AirportInfo API v2 (`/airportinfo/v2`):** Metadata för flygplatser (`/airports`), destinationer (`/{iata}/destinations`) och flygbolag (`/airlines`).

### 2. Ask Questions
* **Vilken datatyp hanteras?** Tidsstämplade flygrörelser i UTC (`scheduledUtc`, `estimatedUtc`, `actualUtc`), statuskoder (`DEL`, `ARR`, `ACT`, `CAN`, `SCH`), infrastrukturresurser (gater, terminaler, bagageband, incheckningsdiskar), `callsign`, ICAO-koder, `diIndicator`, `viaDestinations`, codeshares och anmärkningar.
* **Hur skapades detta?** Swedavias centrala AODB-system (*Airport Operational Database*) serialiseras till JSON via en Azure API Management (APIM)-gateway.
* **Upptäckta avvikelser:**
  * Dokumentationen antydde kapslade destinationsobjekt, men API:et returnerar platta fält direkt på rotnivå (t.ex. `arrivalAirportSwedish: "London LHR"`).
  * Azure APIM kräver explicit header `Accept: application/json` för att inte returnera HTTP `400`.
  * Det publika `flightinfo/v2`-flödet inkluderar inte flygplanstyp/registrering (`aircraft`), men exponerar däremot `flightLegIdentifier.callsign`, ICAO-flygplatskoder och `diIndicator`.

### 3. Guess the Inputs
* `airport`: 3-bokstavs IATA-kod (valideras mot regex och allowlist över kända Swedavia-flygplatser).
* `mode`: Trafiktyp (`departures` eller `arrivals`).
* `date`: Riktigt ISO-datum (`YYYY-MM-DD`).
* `Ocp-Apim-Subscription-Key`: Prenumerationsnyckel (läses säkert från `SWEDAVIA_API_KEY` i `.env`).
* `Accept: application/json`: Obligatorisk MIME-type-header.

### 4. Guess the Process
1. **Anrop:** Asynkron `HTTP GET` via `httpx.AsyncClient` mot Swedavias API Gateway (skyddad av rate limiter och TTL-cache).
2. **Validering:** JSON-svaret mappas och normaliseras mot Pydantic-modeller (`FlightItem`).
3. **Filtrering:** Borttagna rader (`DEL`, `DEL_DEP`, `DEL_ARR`, `Borttagen`) rensas bort.
4. **Tidsomvandling & analys:** UTC-tidsstämplar konverteras till `Europe/Stockholm` (`CET`/`CEST` med `tzdata`). Förseningsminuter och `is_past` beräknas utifrån faktisk/beräknad tid.
5. **Presentation:** Data visas antingen i terminalen (`app.py` med Rich) eller i den responsiva webbappen (`frontend/`).

---

## 🏗️ Arkitektur

```mermaid
flowchart LR
    API["Swedavia Open API (APIM)"] -->|"HTTPS + Ocp-Apim Key"| BE["FastAPI Backend (server.py)"]
    BE -->|"TTL Cache + Rate Limiter"| CACHE[("25s Flights / 1h Airports")]
    BE -->|"/api/flights & /api/airports"| FE["React + TypeScript FIDS"]
    FE -->|"SVG"| VIZ["RouteMap & TrafficChart"]
    FE -->|"localStorage + Notifications"| WL["Watchlist & Alerts"]
    FE -->|"Deep Link ?flight="| DRAWER["Flight Detail Drawer"]
    FE -->|"SV / EN"| I18N["Full i18n"]
    API -.->|"Optional CLI"| TUI["Rich Terminal App (app.py)"]
```

### Projektstruktur
```text
swedavia-reverse-engine/
├── server.py                      # FastAPI-backend (async httpx, TTL-cache, rate limiter, säkerhetsheaders)
├── app.py                         # Ursprunglig terminalbaserad FIDS-app (Rich TUI)
├── requirements.txt               # Python-beroenden (inkl. tzdata för Windows/Docker)
├── .env.example                   # Exempelkonfiguration (utan riktiga nycklar)
├── Dockerfile                     # Flerstegs produktionsbygge (Node + Python non-root)
├── Caddyfile                      # Färdig HTTPS/TLS reverse proxy-konfiguration
├── start.command                  # 1-klicksstart för macOS
├── start.bat                      # 1-klicksstart för Windows
├── setup_windows.bat              # Engångsinstallation för Windows
├── tests/
│   └── test_server.py             # Automatiska backend- & säkerhetstester (7/7 PASS)
└── frontend/
    ├── index.html                 # Mobil-/PWA-meta-taggar & typsnitt
    └── src/
        ├── App.tsx                # Huvudvy, URL deep links, Watchlist, notiser, kiosk-rotation & filter
        ├── i18n.ts                # Svenska / engelska översättningar
        ├── airportCoords.ts       # IATA-koordinater för ruttkartan
        ├── types.ts               # TypeScript-gränssnitt
        ├── index.css              # Glow-effekter, row-flash & drawer-animationer
        └── components/
            ├── AirportSelector.tsx    # 2-raders hubbkort & regional dropdown
            ├── AutoRefreshIndicator.tsx
            ├── Clock.tsx              # Dynamisk CET / CEST-klocka
            ├── FidsTable.tsx          # Sticky header, UPD-markering & översatt tomvy
            ├── FlightDetailDrawer.tsx # Detaljpanel, ändringshistorik & Flightradar24-länk
            ├── ModeSelector.tsx
            ├── RouteMap.tsx           # Interaktiv SVG-ruttkarta
            ├── SearchBar.tsx          # Instant search (/) med exakt IATA-stöd
            ├── StatusBadge.tsx
            ├── TimelineSelector.tsx
            └── TrafficChart.tsx       # 24h trafik- & förseningsgraf
```

---

## 🔌 API-endpoints

| Endpoint | Beskrivning |
|---|---|
| `GET /api/health` | Minimerad hälsokontroll (`status` & `timestamp`). |
| `GET /api/airports` | Swedavias flygplatser (dynamiskt med 1h TTL-cache och lokal fallback). |
| `GET /api/flights` | Flygrörelser. Query-parametrar: `airport` (strikt allowlist), `mode` (`departures`/`arrivals`), `timeframe` (`all`/`upcoming`/`past`), `date` (`YYYY-MM-DD`). |
| `GET /docs` | OpenAPI-dokumentation (avstängd när `DISABLE_DOCS=1`). |

---

## 🔒 Säkerhet & produktionsdrift

* **Miljövariabler (`.env`):** Se [.env.example](.env.example). Din riktiga `.env` spåras aldrig i git och bör ha rättigheter `chmod 600`.
* **Inbyggt skydd:** Per-IP rate limiting (`60 req / 60s` → `429`), strikt CORS-allowlist, `CSP`, `X-Frame-Options: DENY`, `nosniff`, `Cache-Control: no-store` på `/api/*`, `DISABLE_DOCS=1`, och strikt validering mot path traversal och ogiltiga datum.
* **Lokal bindning som standard:** Server och startskript binder till `127.0.0.1:8000` så att API-nyckelkvoten inte exponeras på lokalt nätverk.
* **Publik HTTPS/TLS:** Färdig `Caddyfile` följer med — sätt `DOMAIN=din-domän.se`, `TRUST_PROXY_HEADERS=1`, `ENABLE_HSTS=1` och `DISABLE_DOCS=1` och kör `caddy run --config Caddyfile`.

---

## ⚡ Snabbstart (1-klick)

### 🍏 macOS / Linux
Dubbelklicka på **`start.command`** i Finder (eller kör `./start.command` i terminalen).

### 🪟 Windows
Dubbelklicka på **`start.bat`** i Utforskaren.  
*(Första gången på en ny Windows-dator: dubbelklicka först på **`setup_windows.bat`** för att installera miljön).*

---

## 🚀 Manuell körning & tester

### 1. Starta allt-i-ett (produktionsläge)
```bash
npm run build --prefix frontend
./.venv/bin/uvicorn server:app --host 127.0.0.1 --port 8000
```
Öppna `http://127.0.0.1:8000` i webbläsaren.

### 2. Utvecklingsläge
```bash
# Terminal 1 (Backend):
./.venv/bin/uvicorn server:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 (Frontend):
cd frontend && npm run dev
```

### 3. Docker
```bash
docker build -t swedavia-fids .
docker run -p 127.0.0.1:8000:8000 --env-file .env swedavia-fids
```

### 4. Kör backend-tester
```bash
./.venv/bin/python -c "import sys; sys.path.insert(0,'.'); from tests import test_server; [v() for k,v in vars(test_server).items() if k.startswith('test_')]; print('Alla tester godkända!')"
```

### 5. Kör den ursprungliga terminalappen (TUI)
```bash
./.venv/bin/python app.py
```
