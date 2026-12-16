# VATSIM Quarterly ATC Activity

TypeScript + Vite static site for `https://vqaa.jurina.org`. There is no backend: the browser fetches the ATC history from the VATSIM API, classifies each session and aggregates it by quarter itself.

## Files

```text
project/
├─ index.html
├─ src/
│  ├─ main.ts               page UI, loading skeletons
│  ├─ pie.ts                per-Division pie chart with leader-line labels
│  ├─ activity.ts           VATSIM API paging and quarterly aggregation
│  ├─ classify.ts           callsign → Division / area
│  ├─ quarter.ts, format.ts
│  └─ data/callsign-data.json   generated, do not edit
├─ assets/
│  ├─ site.css
│  ├─ fonts/
│  └─ img/icons/
├─ tools/
│  ├─ build-callsign-data.ts
│  ├─ vatsim.sqlite
│  └─ vnas_facilities.json
├─ deploy/nginx.conf        production static hosting + /vatsim-api proxy
├─ vite.config.ts           dev/preview proxy for /vatsim-api
├─ package.json, tsconfig.json
├─ LICENSE
└─ README.md
```

## Development

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-check, then write the site to dist/
npm run preview   # serve dist/ locally
```

Deploy by copying `dist/` to the web root; `deploy/nginx.conf` is a complete server block.

## Why a proxy

`api.vatsim.net` sends no `Access-Control-Allow-Origin` header, so a browser cannot call it from another origin. The page calls `/vatsim-api/v2/members/<cid>/atc` on its own origin instead. In development Vite forwards that path (`vite.config.ts`); in production nginx does (`deploy/nginx.conf`). Both drop the visitor's `Origin`, `Referer` and `Cookie` headers, and the nginx config forwards only that one read-only endpoint. To use a different proxy, set `VITE_VATSIM_API_BASE` at build time.

## Callsign data

`src/data/callsign-data.json` is generated from `tools/vatsim.sqlite` (17,809 airports and 1,235 FIR records from the VATSpy data project) and `tools/vnas_facilities.json` (the VATUSA vNAS facility tree: every ARTCC, TRACON, tower and position prefix). After updating either source, rebuild it with:

```bash
npm run build:data   # Node 22.13+ (built-in node:sqlite)
```

The page loads this data only when someone looks up a CID (about 100 kB gzipped).

## Classification

Each callsign is grouped by VATSIM Division (VATUSA, VATPRC, VATEUD, VATUK, VATCAN, VATJPN, VATSEA, VATRUS, VATMENA …) and an area (ARTCC for VATUSA, FIR for VATCAN/VATPRC/VATUK, vACC for VATEUD, country for the rest). Resolution order in `classifyCallsign()` (`src/classify.ts`):

1. Special callsigns (`NAT`, `ZAK`, VATUK/VATPAC TMA names such as `ESSEX_APP`, `SY_APP`).
2. VATUSA vNAS facilities and positions (`MEM_22_CTR`, `HSV_E_APP`, `L30_APP`, `HNL_02_CTR`, `GUM_R5_CTR`).
3. Airport identifier: ICAO (`ZSPD_TWR`, `KLAS_TWR`), FAA LID (`LAS_TWR` → KLAS, `FYV_GND` → KFYV), IATA (`YYZ_TWR` → CYYZ).
4. VATSpy FIR/sector prefix matched on whole callsign segments (`EDGG_CTR`, `ZSHA_CTR`, `LON_S_CTR`, `TOR_CTR`, `BN-TSN_FSS`). `_CTR`/`_FSS` callsigns try this before step 3, so `MCN_CTR` is Moncton while `MCN_TWR` is Macon.
5. ICAO nationality letters for airfields VATSpy does not list (`ZSXX_TWR` → VATPRC).

Only airspace without a Division (shared NAT oceanic, Mongolia, North Korea, Antarctica, Falklands) or a callsign matching nothing is shown under *Other divisions*.

Results are estimates and may be incomplete. They are not an official VATSIM compliance decision.

