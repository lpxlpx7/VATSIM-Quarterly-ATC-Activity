// Remembers the last CID that loaded successfully, in a first-party cookie on this device.
// It holds only the CID. nginx strips the Cookie header before forwarding to VATSIM,
// so the cookie never leaves this site.
const NAME = "vqaa_cid";
const ONE_YEAR = 60 * 60 * 24 * 365;
const isCid = (value: string) => /^\d{3,10}$/.test(value);

function write(value: string, maxAge: number) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${NAME}=${value}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
}

export function savedCid(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${NAME}=([^;]*)`));
  const value = match ? decodeURIComponent(match[1]) : "";
  return isCid(value) ? value : null;
}

export function saveCid(cid: string) { if (isCid(cid)) write(cid, ONE_YEAR); }

export function forgetCid() { write("", 0); }
