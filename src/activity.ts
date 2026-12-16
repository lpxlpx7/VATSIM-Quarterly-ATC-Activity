// Fetches a member's ATC history from the VATSIM API (through the same-origin
// /vatsim-api proxy) and aggregates it by Division and area for one UTC quarter.
import { classifyCallsign } from "./classify.ts";
import type { Quarter } from "./quarter.ts";

export interface Seat { name: string; minutes: number }
export interface Area { name: string; minutes: number; seats: Seat[] }
export interface Division { name: string; minutes: number; areas: Area[] }
export interface Summary { totalMinutes: number; recordCount: number; areaCount: number; divisions: Division[] }

interface Connection { callsign?: string; start?: string; end?: string }
interface AtcRecord { connection_id?: Connection }
interface AtcPage { items?: AtcRecord[]; count?: number; detail?: string }

const API_BASE = (import.meta.env.VITE_VATSIM_API_BASE ?? "/vatsim-api").replace(/\/$/, "");
const PAGE_SIZE = 500;

/** VATSIM timestamps are UTC; treat any without an offset as UTC too, never local time. */
function parseUtc(value: string | undefined): number {
  if (!value) return NaN;
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(value) ? value : `${value}Z`);
}

async function fetchPage(cid: string, offset: number, signal: AbortSignal): Promise<AtcPage> {
  const response = await fetch(`${API_BASE}/v2/members/${encodeURIComponent(cid)}/atc?limit=${PAGE_SIZE}&offset=${offset}`, { cache: "no-store", headers: { Accept: "application/json" }, signal });
  const type = response.headers.get("content-type") ?? "";
  const payload: AtcPage | null = type.includes("json") ? await response.json() : null;
  // A JSON body means the answer came from VATSIM; anything else (an HTML error page)
  // came from the proxy in front of it, so a 404 there is a server problem, not a missing member.
  if (!payload) throw new Error(`The VATSIM API proxy returned an error (${response.status}). Check the /vatsim-api server configuration.`);
  if (response.status === 404) throw new Error("No VATSIM member was found for this CID.");
  if (!response.ok) throw new Error(payload.detail || `The VATSIM API returned an error (${response.status}). Try again later.`);
  return payload;
}

/** History is newest first, so stop paging once a page reaches back past the quarter's start. */
async function fetchHistory(cid: string, quarterStart: number, signal: AbortSignal): Promise<AtcRecord[]> {
  const records: AtcRecord[] = [];
  for (;;) {
    const page = await fetchPage(cid, records.length, signal);
    const items = page.items ?? [];
    records.push(...items);
    const oldest = Math.min(...items.map(item => parseUtc(item.connection_id?.start) || Date.now()));
    if (items.length < PAGE_SIZE || records.length >= (page.count ?? 0) || oldest < quarterStart) return records;
  }
}

function sessionMinutes(connection: Connection, quarter: Quarter): number {
  const start = parseUtc(connection.start);
  const end = parseUtc(connection.end);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(0, (Math.min(end, quarter.end.getTime(), Date.now()) - Math.max(start, quarter.start.getTime())) / 60000);
}

const byMinutes = (a: { minutes: number }, b: { minutes: number }) => b.minutes - a.minutes;

export function summarize(records: AtcRecord[], quarter: Quarter): Summary {
  const groups = new Map<string, Map<string, { minutes: number; seats: Map<string, number> }>>();
  let recordCount = 0;
  for (const record of records) {
    const connection = record.connection_id ?? {};
    const minutes = sessionMinutes(connection, quarter);
    if (minutes <= 0) continue;
    recordCount++;
    const seat = String(connection.callsign ?? "UNKNOWN").toUpperCase();
    const [division, area] = classifyCallsign(seat);
    const areas = groups.get(division) ?? groups.set(division, new Map()).get(division)!;
    const bucket = areas.get(area) ?? areas.set(area, { minutes: 0, seats: new Map() }).get(area)!;
    bucket.minutes += minutes;
    bucket.seats.set(seat, (bucket.seats.get(seat) ?? 0) + minutes);
  }
  const divisions: Division[] = [...groups].map(([name, areas]) => {
    const rows: Area[] = [...areas].map(([areaName, area]) => ({ name: areaName, minutes: area.minutes, seats: [...area.seats].map(([seat, minutes]) => ({ name: seat, minutes })).sort(byMinutes) })).sort(byMinutes);
    return { name, minutes: rows.reduce((sum, area) => sum + area.minutes, 0), areas: rows };
  }).sort(byMinutes);
  return {
    totalMinutes: divisions.reduce((sum, division) => sum + division.minutes, 0),
    recordCount,
    areaCount: divisions.reduce((sum, division) => sum + division.areas.length, 0),
    divisions,
  };
}

export async function loadActivity(cid: string, quarter: Quarter, signal: AbortSignal): Promise<Summary> {
  return summarize(await fetchHistory(cid, quarter.start.getTime(), signal), quarter);
}
