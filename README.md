# ✈️ Swedavia FIDS — Flight Information Display System

> **APL-projekt 2026:** Reverse engineering av ett levande flyginformationssystem — från terminalbaserad prototyp till modernt skandinaviskt Web FIDS.

Ett komplett realtidssystem för Swedavias flygplatser som hämtar, bearbetar och visualiserar avgångar och ankomster direkt från Swedavias öppna API:er. Projektet startade som en ren reverse engineering-övning och terminalapplikation i Python (`app.py`), och har därefter utvecklats till en fullstack-webbapplikation med **FastAPI**, **React/TypeScript**, **Tailwind CSS**, in-memory TTL-cache, interaktiv detaljpanel, Watchlist med realtidsnotiser och 1-klicksstart för både macOS och Windows.

---

## 🧭 Från idé till färdigt system — hela arbetsprocessen

### Fas 1: Reverse engineering & första terminalprototypen (`c15abea`)
Projektet började med att kartlägga hur Swedavias öppna REST-API:er fungerar i praktiken. Genom att analysera svarsstrukturer och testa anrop mot API-gatewayen byggdes en första terminalbaserad flight tracker i Python (`app.py`) som kunde visa realtidsavgångar i tabellform.

### Fas 2: Ankomster, bagageband & interaktiv TUI (`43a75d6` → `2c75355`)
När grundflödet fungerade byggdes terminalappen ut i tre snabba iterationer:
* **Dedikerad ankomstvy:** Anpassade kolumner för ankomster med fokus på landningstid och bagageband i stället för gate.
* **Tangentbordsstyrning:** Interaktiva snabbkommandon för att växla mellan flygplatser samt avgångar/ankomster direkt i terminalen.
* **Dynamiska flygplatser & sökfiltrering:** Integration mot `AirportInfo API v2` för att hämta Swedavias flygplatser dynamiskt och filtrera resultat i realtid.
* **Dokumentation & struktur:** Grundläggande `README.md`, `.gitignore` och `requirements.txt` lades till (`de19a37`, `90591da`).

### Fas 3: Modern Scandinavian Web FIDS (`b8415ea`)
För att ta systemet från terminalen till webbläsaren byggdes en fristående fullstack-arkitektur:
* **Backend (`server.py`):** Ett REST-API i FastAPI som agerar proxy, tvättar och normaliserar Swedavias JSON-data samt serverar frontendbygget i produktionsläge.
* **Frontend (`frontend/`):** En mörk, skandinavisk flygplatsskärm byggd med React, TypeScript, Vite och Tailwind CSS — komplett med realtidsklocka (`Europe/Stockholm`), flygplatsväljare, auto-refresh var 30:e sekund, live-sök och färgkodade statusbrickor.

### Fas 4: Tidslinje — separering av pågående och historiska flyg (`80fbff8`)
Under användning märktes det att hela dygnets tabell gjorde det svårt att snabbt hitta aktuella rörelser. Backend och frontend utökades därför med tidsfiltrering (`upcoming`, `past`, `all`) och en tydlig `TimelineSelector` så att aktuella och kommande flyg separeras från tidigare avgångar och ankomster.

### Fas 5: 1-klicksstart för macOS & Windows (`a45e834`, `93ae676`)
För att projektet skulle vara enkelt att köra även utan terminalvana lades plattformsanpassade startskript till:
* **`start.command`** för dubbelklicksstart på macOS.
* **`setup_windows.bat`** och **`start.bat`** för engångsinstallation respektive enkel start på Windows.

### Fas 6: Prestanda, detaljpanel, Watchlist & live-analys
I den senaste fasen förfinades både stabilitet och användarupplevelse till ett produktionslikt FIDS:
* **Asynkron backend & TTL-cache:** `server.py` migrerades från synkrona anrop till `httpx.AsyncClient` med in-memory TTL-cache (25 sek för flygdata, 1 timme för flygplatslistan från `/airportinfo/v2/airports` med fallback). Vid tillfälliga API-fel kan gammal cache serveras som reserv.
* **Förseningsmedveten `is_past`-logik:** Tidigare beräknades `is_past` enbart mot `scheduledUtc`, vilket kunde flytta kraftigt försenade flyg till *Past*. Logiken använder nu `actualUtc → estimatedUtc → scheduledUtc`.
* **Utökade flygfält & datumstöd:** `/api/flights` tar nu en valfri `date`-parameter (`YYYY-MM-DD`) och returnerar schemalagd/beräknad/faktisk tid, förseningsminuter, flygplanstyp/registrering, codeshares, incheckningsdiskar, anmärkningar samt både svensk och engelsk statustext.
* **Flight Detail Drawer (`FlightDetailDrawer.tsx`):** Klick på valfri rad öppnar en sidopanel från höger med ruttvisualisering (`ARN → CDG`), tidsuppdelning, terminal/gate/bagageband/check-in, flygplansinformation, codeshares och anmärkningar. Stängs med `Esc`, klick utanför eller knappen *Close*.
* **Watchlist & ändringsmarkering:** Stjärnmarkera flyg (sparas i `localStorage`). Mellan varje uppdatering jämförs en ögonblicksbild av listan — rader som fått ny gate, nytt bagageband, ny estimerad tid eller ny status blinkar till med en **`UPD`**-markering, och för bevakade flyg visas en toast-notis längst ned till höger.
* **Live-statistik & datumväljare:** Snabbväxling mellan **Yest / Today / Tmrw** samt översiktskort över **Remaining**, **On-Time %**, klickbart filter för **Delayed / Est.** och **Cancelled**.

---

## 🧩 Reverse Engineering-dokumentation

### 1. Look at the Application
Två offentliga REST-API:er från Swedavia (`api.swedavia.se`) analyserades:
1. **FlightInfo API v2 (`/flightinfo/v2`):** Realtidsströmmar för avgångar (`departures`) och ankomster (`arrivals`).
2. **AirportInfo API v2 (`/airportinfo/v2`):** Metadata för flygplatser (`/airports`), destinationer (`/{iata}/destinations`) och flygbolag (`/airlines`).

### 2. Ask Questions
* **Vilken datatyp hanteras?** Tidsstämplade flygrörelser i UTC (`scheduledUtc`, `estimatedUtc`, `actualUtc`), statuskoder (`DEL`, `ARR`, `ACT`, `CAN`, `SCH`), infrastrukturresurser (gater, terminaler, bagageband, incheckningsdiskar), flygplansdata, codeshares och anmärkningar.
* **Hur skapades detta?** Swedavias centrala AODB-system (*Airport Operational Database*) serialiseras till JSON via en Azure API Management (APIM)-gateway.
* **Upptäckta avvikelser:**
  * Dokumentationen antydde kapslade destinationsobjekt, men API:et returnerar platta fält direkt på rotnivå (t.ex. `arrivalAirportSwedish: "London LHR"`).
  * Azure APIM kräver explicit header `Accept: application/json` för att inte returnera HTTP `400`.

### 3. Guess the Inputs
* `airport`: IATA-kod (t.ex. `ARN`, `GOT`, `BMA`), hämtad dynamiskt via `/airports`.
* `mode`: Trafiktyp (`departures` eller `arrivals`).
* `date`: ISO-datum (`YYYY-MM-DD`).
* `Ocp-Apim-Subscription-Key`: Prenumerationsnyckel för autentisering (läses från `SWEDAVIA_API_KEY` i `.env`).
* `Accept: application/json`: Obligatorisk MIME-type-header.

### 4. Guess the Process
1. **Anrop:** Asynkron `HTTP GET` skickas mot Swedavias API Gateway (skyddad av TTL-cache).
2. **Validering:** JSON-svaret mappas och normaliseras mot typdefinierade Pydantic-modeller (`FlightItem`).
3. **Filtrering:** Borttagna rader (`DEL`, `DEL_DEP`, `DEL_ARR`, `Borttagen`) rensas bort.
4. **Tidsomvandling & analys:** UTC-tidsstämplar konverteras till `Europe/Stockholm`. Förseningsminuter och `is_past` beräknas utifrån faktisk/beräknad tid.
5. **Presentation:** Data renderas antingen i terminalen (`app.py` med Rich) eller i det moderna webbgränssnittet (`frontend/`).

### 5. Sketch the Steps (Pseudokod)
```python
async def get_flight_board(airport, mode, date):
    if cached := cache.get((airport, mode, date)):
        return cached

    headers = {"Ocp-Apim-Subscription-Key": KEY, "Accept": "application/json"}
    raw_data = await http_get(f"https://api.swedavia.se/flightinfo/v2/{airport}/{mode}/{date}", headers=headers)

    clean_flights = []
    for flight in raw_data["flights"]:
        if flight["locationAndStatus"]["flightLegStatus"] in ["DEL", "DEL_DEP", "DEL_ARR"]:
            continue
        effective_time = actual_utc or estimated_utc or scheduled_utc
        clean_flights.append({
            "time": to_stockholm_time(scheduled_utc),
            "flight": flight["flightScheduleNumber"],
            "city": extract_city_display(flight, mode),
            "resource": extract_gate_or_belt(flight, mode),
            "status": normalize_status(flight, mode),
            "is_past": is_older_than_threshold(effective_time, mode),
        })
    return cache.set((airport, mode, date), sort_chronologically(clean_flights))
```

---

## 🏗️ Arkitektur

```mermaid
flowchart LR
    API["Swedavia Open API (APIM)"] -->|"HTTPS + Ocp-Apim Key"| BE["FastAPI Backend (server.py)"]
    BE -->|"In-Memory TTL Cache"| CACHE[("25s Flights / 1h Airports")]
    BE -->|"/api/flights & /api/airports"| FE["React + TypeScript FIDS"]
    FE -->|"localStorage"| WL["Watchlist & Alerts"]
    FE -->|"Click Row"| DRAWER["Flight Detail Drawer"]
    API -.->|"Optional CLI"| TUI["Rich Terminal App (app.py)"]
```

### Projektstruktur
```text
swedavia-reverse-engine/
├── server.py                      # FastAPI-backend (async httpx, TTL-cache, utökad FlightItem)
├── app.py                         # Terminalbaserad FIDS-applikation (Rich TUI)
├── requirements.txt               # Python-beroenden
├── .env                           # Miljövariabler (SWEDAVIA_API_KEY) — spåras ej i git
├── start.command                  # 1-klicksstart för macOS
├── start.bat                      # 1-klicksstart för Windows
├── setup_windows.bat              # Engångsinstallation för Windows
└── frontend/
    ├── package.json
    └── src/
        ├── App.tsx                # Huvudvy, Watchlist, toast-notiser, diffing & stats
        ├── types.ts               # TypeScript-gränssnitt
        ├── index.css              # Glow-effekter, row-flash & drawer-animationer
        └── components/
            ├── AirportSelector.tsx
            ├── AutoRefreshIndicator.tsx
            ├── Clock.tsx
            ├── FidsTable.tsx          # Huvudtabell med stjärnmarkering & UPD-badge
            ├── FlightDetailDrawer.tsx # Sidopanel med komplett flyginformation
            ├── ModeSelector.tsx
            ├── SearchBar.tsx
            ├── StatusBadge.tsx
            └── TimelineSelector.tsx
```

---

## ✨ Funktioner i webbappen

* **Realtidskontroll:** Automatisk uppdatering var 30:e sekund med nedräkning och manuell refresh-knapp.
* **Datumväljare:** Byt smidigt mellan **Yest**, **Today** och **Tmrw**.
* **Flygplats- & trafikväljare:** Stöd för hela Swedavias nätverk (`ARN`, `GOT`, `BMA`, `LLA`, `MMX`, `UME`, `OSD`, `VBY`, `RNB`, `KRN` m.fl.) samt **Departures** och **Arrivals & Baggage**.
* **Tidslinjeväljare:** Filtrera mellan **Now & Upcoming**, **Earlier Movements** och **Full 24h Schedule**.
* **Live-statistik:** Kort för *Remaining*, *On-Time %*, klickbart filter för *Delayed / Est.* och *Cancelled*.
* **Flight Detail Drawer:** Klicka på valfri rad för schemalagd/estimerad/faktisk tid, förseningsminuter, terminal, gate/bagageband, incheckningsdiskar, flygplanstyp/reg, codeshares, anmärkningar och tvåspråkig status (`SV` / `EN`).
* **Watchlist & live-notiser:** Bevaka flyg över sidomladdningar (`localStorage`), se gulmarkerade rader och få toast-notiser när gate, bagageband eller status ändras.
* **Ändringsmarkering (`UPD`):** Rader som uppdaterats sedan senaste hämtning blinkar automatiskt till.
* **Kiosk / Fullscreen-läge:** Expandera tavlan för helskärmsvisning.

---

## 🔌 API-endpoints

| Endpoint | Beskrivning |
|---|---|
| `GET /api/health` | Statuskontroll, tidsstämpel, API-nyckelstatus och cache-statistik. |
| `GET /api/airports` | Swedavias flygplatser (hämtas dynamiskt med 1h TTL-cache och lokal fallback). |
| `GET /api/flights` | Flygrörelser. Query-parametrar: `airport` (t.ex. `ARN`), `mode` (`departures`/`arrivals`), `timeframe` (`all`/`upcoming`/`past`), `date` (`YYYY-MM-DD`). |
| `GET /docs` | Interaktiv OpenAPI / Swagger-dokumentation. |

---

## ⚙️ Konfiguration (`.env`)

Skapa en fil med namnet `.env` i projektroten:
```env
SWEDAVIA_API_KEY=din_prenumerationsnyckel_här
```
Prenumerationsnyckel kan skaffas via Swedavias utvecklarportal.

---

## ⚡ Snabbstart (1-klick)

### 🍏 macOS / Linux
Dubbelklicka på **`start.command`** i Finder (eller kör `./start.command` i terminalen).

### 🪟 Windows
Dubbelklicka på **`start.bat`** i Utforskaren.  
*(Första gången på en ny Windows-dator: dubbelklicka först på **`setup_windows.bat`** för att installera miljön).*

---

## 🚀 Manuell körning (Terminal)

### 1. Starta FastAPI-backend (utvecklingsläge)
```bash
# macOS / Linux:
./.venv/bin/uvicorn server:app --host 127.0.0.1 --port 8000 --reload

# Windows:
.venv\Scripts\uvicorn server:app --host 127.0.0.1 --port 8000 --reload
```
API-dokumentationen finns på `http://127.0.0.1:8000/docs`.

### 2. Starta frontend (utvecklingsläge)
```bash
cd frontend
npm run dev
```
Öppna `http://localhost:5173` i webbläsaren.

### 3. Allt-i-ett produktionsläge
```bash
npm run build --prefix frontend
./.venv/bin/uvicorn server:app --host 127.0.0.1 --port 8000
```
Öppna `http://127.0.0.1:8000` i webbläsaren.

### 4. Kör den ursprungliga terminalappen (TUI)
```bash
./.venv/bin/python app.py
```

---

## 🔮 Möjliga nästa steg
* **Server-Sent Events (SSE) / WebSockets:** Låt backend pusha uppdateringar till alla anslutna webbläsare från en enda delad polling-loop.
* **Karta & ruttnät:** Rita ut dagens destinationer med statusfärger på en interaktiv karta.
* **Språkväxling (SV / EN):** Direktväxling i gränssnittet baserat på fälten som redan hämtas från Swedavia.
* **Dockerfile & demo-läge:** Enkel container-deployment och valfri mockdata när `SWEDAVIA_API_KEY` saknas.
