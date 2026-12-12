# VATSIM Quarterly ATC Activity

PHP version for `https://vqaa.jurina.org`.

## Files

```text
project/
├─ index.html
├─ api.php
├─ lib.php
├─ callsign-data.php
├─ assets/
│  ├─ app.js
│  ├─ site.css
│  ├─ fonts/
│  └─ img/icons/
├─ tools/
│  ├─ build-callsign-data.php
│  ├─ vatsim.sqlite
│  └─ vnas_facilities.json
├─ .htaccess
├─ .gitignore
├─ LICENSE
└─ README.md
```

The whole project directory is the web root.

## Callsign data

Callsign lookup data lives in `callsign-data.php`, a plain PHP array, so `pdo_sqlite` is not required at runtime. The file is generated from `tools/vatsim.sqlite` (17,809 airports and 1,235 FIR records from the VATSpy data project) and `tools/vnas_facilities.json` (the VATUSA vNAS facility tree: every ARTCC, TRACON, tower and position prefix). After updating either source, rebuild it locally with:

```bash
php tools/build-callsign-data.php
```

`lib.php` holds the VATSIM API calls and classification logic; `api.php` loads it with `require_once`. `.htaccess` blocks direct access to `lib.php`, `callsign-data.php`, `tools/` and dotfiles.

## SSL certificates

If Windows PHP reports `unable to get local issuer certificate`, download `https://curl.se/ca/cacert.pem` and save it beside `lib.php` (it is git-ignored and blocked by `.htaccess`). PHP's own `extras/ssl/cacert.pem` is also picked up. SSL certificate verification remains enabled.

## Endpoints

```text
GET /api.php?cid=1749073
```

The server fetches ATC history from the VATSIM API, classifies it, and aggregates it by quarter. The browser receives only the summary.

Each callsign is grouped by VATSIM Division (VATUSA, VATPRC, VATEUD, VATUK, VATCAN, VATJPN, VATSEA, VATRUS, VATMENA …) and an area (ARTCC for VATUSA, FIR for VATCAN/VATPRC/VATUK, vACC for VATEUD, country for the rest). Resolution order in `classify_callsign()`:

1. Special callsigns (`NAT`, `ZAK`, VATUK/VATPAC TMA names such as `ESSEX_APP`, `SY_APP`).
2. VATUSA vNAS facilities and positions (`MEM_22_CTR`, `HSV_E_APP`, `L30_APP`, `HNL_02_CTR`, `GUM_R5_CTR`).
3. Airport identifier: ICAO (`ZSPD_TWR`, `KLAS_TWR`), FAA LID (`LAS_TWR` → KLAS, `FYV_GND` → KFYV), IATA (`YYZ_TWR` → CYYZ).
4. VATSpy FIR/sector prefix matched on whole callsign segments (`EDGG_CTR`, `ZSHA_CTR`, `LON_S_CTR`, `TOR_CTR`, `BN-TSN_FSS`). `_CTR`/`_FSS` callsigns try this before step 3, so `MCN_CTR` is Moncton while `MCN_TWR` is Macon.
5. ICAO nationality letters for airfields VATSpy does not list (`ZSXX_TWR` → VATPRC).

Only airspace without a Division (shared NAT oceanic, Mongolia, North Korea, Antarctica, Falklands) or a callsign matching nothing is shown under *Other divisions*.

Results are estimates and may be incomplete. They are not an official VATSIM compliance decision.

