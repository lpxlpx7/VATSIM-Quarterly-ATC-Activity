// Rebuilds src/data/callsign-data.json from vatsim.sqlite (VATSpy airports/FIRs)
// and tools/vnas_facilities.json (VATUSA vNAS facility tree, one entry per ARTCC).
//
//   npm run build:data
//
// Needs Node 22.13+ (built-in node:sqlite and TypeScript type stripping).
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const db = new DatabaseSync(join(root, "tools", "vatsim.sqlite"), { readOnly: true });
const clean = (value: unknown) => String(value ?? "").trim().toUpperCase();

const airports: Record<string, string> = {};
const iataCandidates = new Map<string, string[]>();
for (const row of db.prepare("SELECT icao, iata, fir FROM airports ORDER BY icao").all()) {
  const icao = clean(row.icao);
  if (!icao) continue;
  airports[icao] = clean(row.fir);
  const iata = clean(row.iata);
  if (/^[A-Z0-9]{3}$/.test(iata)) iataCandidates.set(iata, [...(iataCandidates.get(iata) ?? []), icao]);
}

// IATA / FAA identifiers: used for callsigns such as HNL_TWR, ANC_GND, YYZ_TWR.
// When an identifier is shared, prefer US (K/P), then Canada, then the first.
const rank = (icao: string) => ({ K: 0, P: 1, C: 2 })[icao[0] as "K" | "P" | "C"] ?? 3;
const iata: Record<string, string> = {};
for (const [code, icaos] of iataCandidates) iata[code] = [...icaos].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))[0];

// Insertion order matters below (first prefix wins), so build it in a Map.
const firPrefixes = new Map<string, string>();
const setOnce = (map: Map<string, string>, key: string, value: string) => { if (!map.has(key)) map.set(key, value); };
for (const row of db.prepare("SELECT code, prefix FROM firs ORDER BY code").all()) {
  const code = clean(row.code);
  const prefix = clean(row.prefix);
  // Blank prefix = the FIR's callsigns use the FIR code itself.
  setOnce(firPrefixes, prefix || code, code);
  setOnce(firPrefixes, code, code);
}
// FIR codes that only exist on airports (e.g. ZSHA, ZBPE) are valid FIR callsign prefixes too.
for (const code of new Set(Object.values(airports))) if (code) setOnce(firPrefixes, code, code);

// Sector variants such as SCO_X_CTR (prefix SCO_E) or BN-XYZ_CTR (prefix BN-ARA):
// the first FIR seen for each leading segment, and for its part before "-".
const firFirstSegment = new Map<string, string>();
for (const [prefix, fir] of firPrefixes) {
  const segment = prefix.split("_")[0];
  setOnce(firFirstSegment, segment, fir);
  const base = segment.split("-")[0];
  if (base !== segment && base.length >= 2) setOnce(firFirstSegment, `${base}-`, fir);
}

// vNAS: every facility id (ARTCC/TRACON/ATCT) and every position callsign prefix -> ARTCC.
const vnas: Record<string, { f: string; p: string }> = JSON.parse(readFileSync(join(root, "tools", "vnas_facilities.json"), "utf8"));
const us = new Map<string, string>();
for (const [artcc, entry] of Object.entries(vnas)) for (const token of entry.f.trim().split(/\s+/)) us.set(token.split(":")[0], artcc);
for (const [artcc, entry] of Object.entries(vnas)) {
  for (const prefix of entry.p.trim().split(/\s+/)) {
    if (prefix in vnas && prefix !== artcc) continue; // neighbour ARTCC reference
    setOnce(us, prefix, artcc);
  }
}

const data = { airports, iata, firPrefixes: Object.fromEntries(firPrefixes), firFirstSegment: Object.fromEntries(firFirstSegment), us: Object.fromEntries([...us].sort()) };
writeFileSync(join(root, "src", "data", "callsign-data.json"), JSON.stringify(data) + "\n");
console.log(`airports=${Object.keys(airports).length} iata=${Object.keys(iata).length} firPrefixes=${firPrefixes.size} us=${us.size}`);
