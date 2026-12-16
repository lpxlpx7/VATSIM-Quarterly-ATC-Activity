// ---------------------------------------------------------------------------
// Callsign classification
//
// Every ATC callsign is resolved to [VATSIM division, area]. Resolution order:
//   1. Special callsigns (NAT, ZAK, Australian/UK TMA names that are not ICAO).
//   2. VATUSA vNAS facilities/positions (MEM, BNA, HSV, SCT, N90, LAS, HNL, GUM ...).
//   3. Airport identifier: exact ICAO (ZSPD, KLAS, RJTT), FAA LID via K + code
//      (FYV -> KFYV), then IATA (HNL -> PHNL, YYZ -> CYYZ).
//   4. VATSpy FIR / sector callsign prefix (EDGG, ZSHA, LON_S, TOR, BN-ARA, MNL_CE).
//      CTR/FSS callsigns try this before step 3, local positions try it after.
//   5. ICAO nationality letters (any unlisted airfield such as ZSXX or LEXX).
// Only airspace without a VATSIM division (NAT shared oceanic, Mongolia,
// North Korea, Antarctica) or a callsign that matches nothing ends up in
// "Other divisions".
// ---------------------------------------------------------------------------
import raw from "./data/callsign-data.json";

export type Classification = [division: string, area: string];
type Code = [division: string, area: string];

export const OTHER_DIVISIONS = "Other divisions";

/** Maps, not plain objects: a callsign such as CONSTRUCTOR_TWR must never hit Object.prototype. */
const table = <T>(entries: Record<string, T>) => new Map(Object.entries(entries));
const data = {
  airports: table(raw.airports),
  iata: table(raw.iata),
  firPrefixes: table(raw.firPrefixes),
  firFirstSegment: table(raw.firFirstSegment),
  us: table(raw.us),
};

const DIVISION_NAMES = table({
  USA: "VATUSA", CAN: "VATCAN", CAR: "VATCAR", CA: "VATCA", MEX: "VATMEX",
  BRZ: "VATBRZ", SUR: "VATSUR", EUD: "VATEUD", UK: "VATUK", IL: "VATIL",
  MENA: "VATMENA", RUS: "VATRUS", SSA: "VATSSA", WA: "VATWA", SEA: "VATSEA",
  PRC: "VATPRC", ROC: "VATROC", JPN: "VATJPN", KOR: "VATKOR", NZ: "VATNZ",
  PAC: "VATPAC", OTHER: OTHER_DIVISIONS,
});

const ARTCC_NAMES = table({
  ZAB: "Albuquerque", ZAN: "Anchorage", ZAU: "Chicago", ZBW: "Boston", ZDC: "Washington", ZDV: "Denver", ZFW: "Fort Worth",
  ZHN: "Honolulu", ZHU: "Houston", ZID: "Indianapolis", ZJX: "Jacksonville", ZKC: "Kansas City", ZLA: "Los Angeles", ZLC: "Salt Lake",
  ZMA: "Miami", ZME: "Memphis", ZMP: "Minneapolis", ZNY: "New York", ZOA: "Oakland", ZOB: "Cleveland", ZSE: "Seattle",
  ZTL: "Atlanta", ZUA: "Guam",
});

// ICAO nationality letters -> [division code, area]. Longer keys win over shorter ones.
const e = (vacc: string): Code => ["EUD", `vACC · ${vacc}`];
const ICAO_COUNTRY = table<Code>({
  // Americas
  K: ["USA", ""], C: ["CAN", "Canada"], MM: ["MEX", "Mexico"],
  MG: ["CA", "Guatemala"], MH: ["CA", "Honduras"], MN: ["CA", "Nicaragua"], MP: ["CA", "Panama"],
  MR: ["CA", "Costa Rica"], MS: ["CA", "El Salvador"], MZ: ["CA", "Belize"],
  MB: ["CAR", "Turks and Caicos"], MD: ["CAR", "Santo Domingo"], MK: ["CAR", "Kingston"], MT: ["CAR", "Port-au-Prince"],
  MU: ["CAR", "Havana"], MW: ["CAR", "Cayman Islands"], MY: ["CAR", "Nassau"],
  TA: ["CAR", "Piarco"], TB: ["CAR", "Piarco"], TD: ["CAR", "Piarco"], TF: ["CAR", "Piarco"], TG: ["CAR", "Piarco"],
  TK: ["CAR", "Piarco"], TL: ["CAR", "Piarco"], TQ: ["CAR", "San Juan"], TR: ["CAR", "Piarco"], TT: ["CAR", "Piarco"],
  TV: ["CAR", "Piarco"], TU: ["CAR", "San Juan"], TI: ["CAR", "San Juan"], TJ: ["CAR", "San Juan"], TN: ["CAR", "Curaçao"],
  TX: ["USA", "ZNY"],
  SB: ["BRZ", "Brazil"], SD: ["BRZ", "Brazil"], SI: ["BRZ", "Brazil"], SJ: ["BRZ", "Brazil"], SN: ["BRZ", "Brazil"],
  SS: ["BRZ", "Brazil"], SW: ["BRZ", "Brazil"],
  SA: ["SUR", "Argentina"], SC: ["SUR", "Chile"], SE: ["SUR", "Ecuador"], SG: ["SUR", "Paraguay"], SK: ["SUR", "Colombia"],
  SL: ["SUR", "Bolivia"], SM: ["SUR", "Guyanas"], SO: ["SUR", "Guyanas"], SY: ["SUR", "Guyanas"], SP: ["SUR", "Peru"],
  SU: ["SUR", "Uruguay"], SV: ["SUR", "Venezuela"], SF: ["OTHER", "Falkland Islands"],
  // Europe
  EG: ["UK", "United Kingdom"], ED: e("Germany"), ET: e("Germany"), EB: e("Belux"), EL: e("Belux"),
  EH: e("Dutch"), EI: e("Ireland"), EK: e("Scandinavia"), EN: e("Scandinavia"), ES: e("Scandinavia"),
  BG: e("Scandinavia"), EF: e("Finland"), BI: e("Iceland"), EE: e("Estonia"), EV: e("Latvia"),
  EY: e("Lithuania"), EP: e("Poland"), EU: e("Eurocontrol"),
  LF: e("France"), LN: e("France"), LI: e("Italy"), LE: e("Spain"), GC: e("Spain"), GE: e("Spain"),
  LX: e("Spain"), LP: e("Portugal"), LS: e("Switzerland"), LO: e("Austria"), LK: e("Czech Republic"),
  LZ: e("Slovak Republic"), LH: e("Hungary"), LR: e("Romania"), LB: e("Bulgaria"), LG: e("Hellenic"),
  LC: e("Cyprus"), LM: e("Malta"), LT: e("Turkey"), LU: e("Moldova"), LA: e("Albania"),
  LD: e("Adria"), LJ: e("Adria"), LQ: e("Adria"), LW: e("Adria"), LY: e("Adria"), BK: e("Adria"),
  UK: e("Ukraine"), UG: e("Georgia"),
  LL: ["IL", "Israel"], LV: ["IL", "Israel"],
  // Russia and Central Asia
  U: ["RUS", "Russia"], X: ["RUS", "Russia"], UM: ["RUS", "Belarus"], UMK: ["RUS", "Russia"],
  UA: ["RUS", "Kazakhstan"], UB: ["RUS", "Azerbaijan"], UC: ["RUS", "Kyrgyzstan"], UD: ["RUS", "Armenia"],
  UT: ["RUS", "Central Asia"],
  // Middle East and North Africa
  DA: ["MENA", "Algeria"], DT: ["MENA", "Tunisia"], GM: ["MENA", "Morocco"], GS: ["MENA", "Morocco"],
  HE: ["MENA", "Egypt"], HL: ["MENA", "Libya"], HS: ["MENA", "North East Africa"],
  OB: ["MENA", "Khaleej"], OE: ["MENA", "Saudi Arabia"], OI: ["MENA", "Iran"], OJ: ["MENA", "Jordan"],
  OK: ["MENA", "Kuwait"], OL: ["MENA", "Lebanon"], OM: ["MENA", "Khaleej"], OO: ["MENA", "Khaleej"],
  OR: ["MENA", "Iraq"], OS: ["MENA", "Syria"], OT: ["MENA", "Khaleej"], OY: ["MENA", "Yemen"],
  // Sub-Saharan Africa
  D: ["SSA", "Africa"], F: ["SSA", "Africa"], G: ["SSA", "Africa"], H: ["SSA", "Africa"],
  FA: ["SSA", "South Africa"], HK: ["SSA", "Kenya"], DN: ["SSA", "Nigeria"], DG: ["SSA", "Ghana"], HA: ["SSA", "Ethiopia"],
  // West Asia
  OA: ["WA", "Afghanistan"], OP: ["WA", "Pakistan"], VA: ["WA", "India"], VE: ["WA", "India"], VI: ["WA", "India"],
  VO: ["WA", "India"], VC: ["WA", "Sri Lanka"], VG: ["WA", "Bangladesh"], VN: ["WA", "Nepal"], VQ: ["WA", "Bhutan"],
  VR: ["WA", "Maldives"],
  // Southeast Asia
  VH: ["SEA", "Hong Kong"], VM: ["SEA", "Hong Kong"], VD: ["SEA", "Vietnam Cambodia Laos"], VL: ["SEA", "Vietnam Cambodia Laos"],
  VV: ["SEA", "Vietnam Cambodia Laos"], VT: ["SEA", "Thailand"], VY: ["SEA", "Myanmar"], RP: ["SEA", "Philippines"],
  W: ["SEA", "Indonesia"], WS: ["SEA", "Singapore"], WM: ["SEA", "Malaysia"], WB: ["SEA", "Malaysia"], WP: ["SEA", "Timor-Leste"],
  // East Asia
  Z: ["PRC", "China"], ZB: ["PRC", "FIR · Beijing"], ZS: ["PRC", "FIR · Shanghai"], ZG: ["PRC", "FIR · Guangzhou"],
  ZH: ["PRC", "FIR · Wuhan"], ZJ: ["PRC", "FIR · Sanya"], ZL: ["PRC", "FIR · Lanzhou"], ZP: ["PRC", "FIR · Kunming"],
  ZU: ["PRC", "FIR · Chengdu"], ZW: ["PRC", "FIR · Urumqi"], ZY: ["PRC", "FIR · Shenyang"],
  ZK: ["OTHER", "North Korea (no division)"], ZM: ["OTHER", "Mongolia (no division)"],
  RC: ["ROC", "Taiwan"], RJ: ["JPN", "Japan"], RO: ["JPN", "Japan"], RK: ["KOR", "Korea"],
  // Pacific
  Y: ["PAC", "Australia"], A: ["PAC", "Pacific"], AY: ["PAC", "Papua New Guinea"], AG: ["PAC", "Solomon Islands"],
  N: ["PAC", "Pacific"], NF: ["PAC", "Fiji"], NV: ["PAC", "Vanuatu"], NW: ["PAC", "New Caledonia"], NT: ["PAC", "French Polynesia"],
  NG: ["PAC", "Kiribati"], NL: ["PAC", "Wallis and Futuna"], PC: ["PAC", "Kiribati"], PL: ["PAC", "Kiribati"],
  PK: ["PAC", "Marshall Islands"], PT: ["PAC", "Micronesia"],
  NZ: ["NZ", "New Zealand"], NC: ["NZ", "Cook Islands"], NI: ["NZ", "Niue"], NS: ["NZ", "Samoa"], NFT: ["NZ", "Tonga"], LFV: ["CAN", "FIR · Moncton/Gander"],
  P: ["USA", "ZOA"], PA: ["USA", "ZAN"], PF: ["USA", "ZAN"], PO: ["USA", "ZAN"], PP: ["USA", "ZAN"],
  PH: ["USA", "ZHN"], PG: ["USA", "ZUA"],
  // No VATSIM division
  AT: ["OTHER", "Antarctica"],
});

function icaoCountry(code: string): Code | undefined {
  for (let length = Math.min(3, code.length); length >= 1; length--) {
    const hit = ICAO_COUNTRY.get(code.slice(0, length));
    if (hit) return hit;
  }
  return undefined;
}

/** Turns [division code, area] into the display pair, expanding US ARTCC codes. */
function divisionResult(division: string, area: string, fallbackArtcc = ""): Classification {
  const name = DIVISION_NAMES.get(division) ?? OTHER_DIVISIONS;
  if (division === "USA") {
    const artcc = ARTCC_NAMES.has(area) ? area : fallbackArtcc;
    return [name, artcc ? `ARTCC · ${ARTCC_NAMES.get(artcc) ?? artcc}` : "ARTCC · Unknown"];
  }
  return [name, area || name];
}

/** vNAS facility -> display pair. San Juan CERAP (ZSU) runs on vNAS but belongs to VATCAR. */
const vnasResult = (artcc: string) => (artcc === "ZSU" ? divisionResult("CAR", "San Juan") : divisionResult("USA", artcc));

const US_FIR_SPECIAL = table({ KZAK: "ZOA", KZA1: "ZOA", PHZH: "ZHN", PGZU: "ZUA" });
function usArtccForFir(fir: string): string {
  const special = US_FIR_SPECIAL.get(fir);
  if (special) return special;
  if (fir.startsWith("PAZA")) return "ZAN";
  if (fir.startsWith("KZ")) return fir.slice(1, 4);
  return "";
}

const CANADA_FIRS = table({ CZYZ: "Toronto", CZUL: "Montreal", CZZV: "Montreal", CZVR: "Vancouver", CZEG: "Edmonton", CZWG: "Winnipeg", CZQM: "Moncton/Gander", CZQX: "Moncton/Gander", CZQO: "Gander Oceanic" });
function canadaAreaForFir(fir: string): string {
  const name = CANADA_FIRS.get(fir.slice(0, 4));
  return name ? `FIR · ${name}` : "Canada";
}

const FIR_SPECIAL = table<Code>({
  NAT: ["OTHER", "North Atlantic (NAT)"], ADR: ["EUD", "vACC · Adria"], UKR: ["EUD", "vACC · Ukraine"],
  BAIRES: ["SUR", "Argentina"], GYA: ["SUR", "Guyanas"], TEH: ["MENA", "Iran"], XVCL: ["SEA", "Vietnam Cambodia Laos"],
  EGYP: ["OTHER", "Falkland Islands"], SPI1: ["SUR", "Peru"], SPI2: ["SUR", "Peru"], SPI3: ["SUR", "Peru"],
  TJZS: ["CAR", "San Juan"], NZZO: ["NZ", "New Zealand"], NZCM: ["OTHER", "Antarctica"],
});
const UK_FIRS = table({ EGPX: "FIR · Scottish", EGGX: "Shanwick Oceanic" });

/** Division of an airspace (FIR/sector) code from VATSpy. */
function classifyFir(code: string): Classification | null {
  const fir = code.toUpperCase();
  const base = fir.split(/[-_]/)[0];
  const special = FIR_SPECIAL.get(base);
  if (special) return divisionResult(...special);
  if (fir.startsWith("EG")) return divisionResult("UK", UK_FIRS.get(base) ?? "FIR · London");
  const artcc = usArtccForFir(fir);
  if (artcc) return divisionResult("USA", artcc);
  if (fir[0] === "C") return divisionResult("CAN", canadaAreaForFir(fir));
  const country = icaoCountry(base);
  return country ? divisionResult(...country) : null;
}

const usArtccFor = (icao: string) => data.us.get(icao.slice(1)) ?? data.us.get(icao);

/** Division of a 4-letter ICAO airport (known to VATSpy or not). */
function classifyAirport(icao: string): Classification | null {
  const fir = data.airports.get(icao) ?? "";
  if (icao === "PKWA" || icao === "TXKF") return classifyFir(fir); // VATUSA exceptions (Kwajalein, Bermuda)
  // Non-ICAO identifiers (Russian internal X***/digit codes, GUAM ...) and Antarctic
  // stations are classified by the airspace they sit in.
  if (fir && (fir === "NZCM" || icao[0] === "X" || /\d/.test(icao) || !icaoCountry(icao) || icao === "GUAM")) return classifyFir(fir);
  if (icao[0] === "K" || fir.startsWith("PAZA")) return vnasResult(usArtccFor(icao) ?? usArtccForFir(fir));
  const country = icaoCountry(icao);
  if (!country) return fir ? classifyFir(fir) : null;
  if (country[0] === "USA") return vnasResult(usArtccFor(icao) ?? (usArtccForFir(fir) || country[1]));
  if (country[0] === "CAN") return divisionResult("CAN", canadaAreaForFir(fir));
  if (country[0] === "UK" && fir) return classifyFir(fir) ?? divisionResult(...country);
  return divisionResult(...country);
}

/** Airport from the first callsign segment: ICAO, FAA LID (K + code) or IATA. */
function airportForIdentifier(id: string): string | null {
  if (id.length === 4 && data.airports.has(id)) return id;
  if (id.length === 3) {
    if (data.airports.has(`K${id}`)) return `K${id}`;
    const iata = data.iata.get(id);
    if (iata) return iata;
  }
  return null;
}

/** Longest VATSpy FIR/sector prefix that matches whole callsign segments. */
function firForSegments(parts: string[]): string | null {
  for (let n = parts.length; n >= 1; n--) {
    const fir = data.firPrefixes.get(parts.slice(0, n).join("_"));
    if (fir) return fir;
  }
  // Sector variants such as SCO_X_CTR (prefix SCO_E) or BN-XYZ_CTR (prefix BN-ARA).
  const first = data.firFirstSegment.get(parts[0]);
  if (first) return first;
  const base = parts[0].split("-")[0];
  if (base !== parts[0]) return data.firFirstSegment.get(`${base}-`) ?? null;
  return null;
}

const SPECIAL_CALLSIGNS = table<Code>({
  NAT: ["OTHER", "North Atlantic (NAT)"], ZAK: ["USA", "ZOA"], ZAN: ["USA", "ZAN"], HCF: ["USA", "ZHN"],
  // VATUK TMA / approach callsigns
  ESSEX: ["UK", "FIR · London"], THAMES: ["UK", "FIR · London"], SOLENT: ["UK", "FIR · London"],
  // VATPAC TCU callsigns (SY_APP, BN-D_APP ...)
  ...Object.fromEntries(["SY", "BN", "ML", "AD", "PH", "CS", "DN", "CB", "TL", "RK", "HB", "LT", "OK", "NW", "WLM", "AMB", "TN", "ES"].map(id => [id, ["PAC", "Australia"] as Code])),
});

export function classifyCallsign(input: string): Classification {
  const callsign = input.trim().toUpperCase();
  const parts = callsign.split("_").filter(Boolean);
  if (!parts.length) return [OTHER_DIVISIONS, "Unrecognized"];
  const [first] = parts;
  const suffix = parts.length > 1 ? parts[parts.length - 1] : "";
  const enroute = suffix === "CTR" || suffix === "FSS";

  // 1. Special callsigns that are neither airports nor VATSpy prefixes.
  if (enroute && first === "STC") return divisionResult("UK", "FIR · Scottish"); // Scottish TC; STC_TWR is St. Cloud (ZMP)
  const firstBase = first.split("-")[0];
  const special = SPECIAL_CALLSIGNS.get(first) ?? (firstBase !== first && firstBase.length <= 3 ? SPECIAL_CALLSIGNS.get(firstBase) : undefined);
  if (special) return divisionResult(...special);

  // 2. VATUSA vNAS facilities and position prefixes. CTR/FSS callsigns check
  // VATSpy first so that, for example, MCN_CTR stays Moncton (VATCAN).
  const usArtcc = data.us.get(first);
  const fir = firForSegments(parts);
  if (enroute) {
    const result = fir ? classifyFir(fir) : null;
    if (result) return result;
    if (usArtcc !== undefined) return vnasResult(usArtcc);
  } else if (usArtcc !== undefined) {
    return vnasResult(usArtcc);
  }

  // 3. Airport identifier.
  const airport = airportForIdentifier(first);
  const airportResult = airport ? classifyAirport(airport) : null;
  if (airportResult) return airportResult;

  // 4. FIR / sector prefix for local positions.
  const firResult = fir ? classifyFir(fir) : null;
  if (firResult) return firResult;

  // 5. ICAO nationality letters for airfields VATSpy does not list.
  const lettersResult = /^[A-Z][A-Z0-9]{3}$/.test(first) ? classifyAirport(first) : null;
  if (lettersResult) return lettersResult;

  return [OTHER_DIVISIONS, "Unrecognized"];
}
