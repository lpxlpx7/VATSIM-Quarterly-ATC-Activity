export const escapeHtml = (value: unknown) => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function minutesText(value: number) { const total = Math.round(value); const hours = Math.floor(total / 60); const minutes = total % 60; return hours ? `${hours}h ${minutes}m` : `${minutes}m`; }

/** Share of the area within its own Division only, never of the overall total. */
export function shareText(part: number, whole: number) { if (!whole) return "0%"; const value = part / whole * 100; return value >= 99.95 ? "100%" : value < 0.1 ? "<0.1%" : `${value.toFixed(1)}%`; }
