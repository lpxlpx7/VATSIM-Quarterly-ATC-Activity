export interface Quarter { year: number; number: number; start: Date; end: Date }

/** UTC calendar quarter relative to the current one (0 = current, -1 = previous). */
export function quarter(offset = 0): Quarter {
  const now = new Date();
  let index = Math.floor(now.getUTCMonth() / 3) + offset;
  const year = now.getUTCFullYear() + Math.floor(index / 4);
  index = ((index % 4) + 4) % 4;
  return { year, number: index + 1, start: new Date(Date.UTC(year, index * 3, 1)), end: new Date(Date.UTC(year, index * 3 + 3, 1)) };
}

export const quarterKey = (offset = 0) => { const q = quarter(offset); return `${q.year}-Q${q.number}`; };
export const quarterName = (q: Quarter) => `Q${q.number} ${q.year}`;
