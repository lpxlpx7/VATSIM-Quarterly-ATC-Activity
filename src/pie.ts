/* ---------- Pie chart ----------
   One slice per area, largest first, clockwise from 12 o'clock. A slice whose label
   fits inside carries it there; any smaller slice is labelled outside with a leader
   line, and outside labels are stacked per side so they never overlap. */
import type { Area } from "./activity.ts";
import { escapeHtml, minutesText, shareText } from "./format.ts";

/** An area as drawn: its slot in the colour ramp, its Division's total and its share of it. */
export interface PieArea extends Area { total: number; color: number | "other"; share: number }
interface Slice { area: PieArea; index: number; a0: number; a1: number; mid: number; side?: "left" | "right" }
interface InsideLabel { slice: Slice; name: string; pct: string; x: number; y: number }
interface OutsideLabel { slice: Slice; name: string; pct: string; y: number; ex: number; ey: number }

const TAU = Math.PI * 2;
const FULL = TAU - 1e-6;
const measureCtx = document.createElement("canvas").getContext("2d")!;
function textWidth(text: string, size: number, weight = 600) { measureCtx.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`; return measureCtx.measureText(text).width; }
const shortName = (name: string) => name.split(" · ").pop()!;
const polar = (cx: number, cy: number, r: number, angle: number): [number, number] => [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
function slicePath(cx: number, cy: number, r: number, a0: number, a1: number) {
  if (a1 - a0 >= FULL) return `M${cx} ${cy - r}A${r} ${r} 0 1 1 ${cx - .01} ${cy - r}Z`;
  const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1);
  return `M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}Z`;
}
/** True when a w×h box centred on (x, y) lies inside the slice, so the label can sit in it. */
function fitsInside(cx: number, cy: number, r: number, a0: number, a1: number, x: number, y: number, w: number, h: number) {
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([sx, sy]) => {
    const px = x + sx * w / 2 - cx, py = y + sy * h / 2 - cy;
    if (Math.hypot(px, py) > r - 4) return false;
    if (a1 - a0 >= FULL) return true;
    const from = ((Math.atan2(px, -py) - a0) % TAU + TAU) % TAU;
    return from > .02 && from < a1 - a0 - .02;
  });
}
/** Spread outside labels on one side: keep each near its slice, at least `gap` apart, inside [top, bottom]. */
function spreadLabels(labels: OutsideLabel[], gap: number, top: number, bottom: number) {
  labels.sort((a, b) => a.y - b.y);
  labels.forEach((label, i) => { label.y = Math.max(label.y, top, i ? labels[i - 1].y + gap : top); });
  for (let i = labels.length - 1; i >= 0; i--) labels[i].y = Math.min(labels[i].y, i === labels.length - 1 ? bottom : labels[i + 1].y - gap);
}

export function pieChart(divisionName: string, areas: PieArea[], phone: boolean) {
  const W = phone ? 340 : 640, r = phone ? 78 : 112, font = phone ? 11 : 13, gap = font + 6;
  /* Lay the slices out from a start angle and sort each label inside or outside. */
  const layout = (offset: number, cx: number, cy: number) => {
    const outside: Record<"left" | "right", OutsideLabel[]> = { left: [], right: [] }, inside: InsideLabel[] = [];
    let angle = offset;
    const slices: Slice[] = areas.map((area, index) => {
      const a0 = angle, a1 = angle + TAU * area.share / 100; angle = a1;
      return { area, index, a0, a1, mid: (a0 + a1) / 2 };
    });
    slices.forEach(slice => {
      const { area, a0, a1, mid } = slice;
      const name = shortName(area.name), pct = shareText(area.minutes, area.total);
      const w = Math.max(textWidth(name, font), textWidth(pct, font)) + 6, h = font * 2 + 6;
      const spots = a1 - a0 >= FULL ? [[cx, cy]] : [.62, .5, .72, .4].map(k => polar(cx, cy, r * k, mid));
      const spot = spots.find(([x, y]) => fitsInside(cx, cy, r, a0, a1, x, y, w, h));
      if (spot) { inside.push({ slice, name, pct, x: spot[0], y: spot[1] }); return; }
      slice.side = Math.sin(mid) >= 0 ? "right" : "left";
      const [ex, ey] = polar(cx, cy, r + 14, mid);
      outside[slice.side].push({ slice, name, pct, y: ey, ex, ey });
    });
    return { slices, inside, outside };
  };
  /* Areas are sorted largest first, so the slices that need leader lines form the tail.
     Turn the pie so that tail is centred at 3 o'clock, where its labels have the most room. */
  const first = layout(0, 0, 0);
  const isOutside = new Set([...first.outside.left, ...first.outside.right].map(label => label.slice.index));
  let tail = areas.length; while (tail > 0 && isOutside.has(tail - 1)) tail--;
  const tailStart = tail < areas.length ? first.slices[tail].a0 : TAU;
  const offset = Math.PI / 2 - (tailStart + TAU) / 2;
  const H = Math.max(r * 2 + 48, isOutside.size * gap + 24), cy = H / 2;
  /* With every label on the right, a phone shifts the pie left to give the labels the room. */
  let cx = W / 2, result = layout(offset, cx, cy);
  if (phone && result.outside.right.length && !result.outside.left.length) { cx = r + 10; result = layout(offset, cx, cy); }
  const { slices, inside, outside } = result;
  const labelSpace = W - cx - r - 34;
  const fit = (name: string, pct: string) => { let text = name; while (text.length > 3 && textWidth(`${text} ${pct}`, font) > labelSpace) text = text.slice(0, -1); return text === name ? name : `${text.trimEnd()}…`; };
  let labelsSvg = "";
  for (const side of ["left", "right"] as const) {
    spreadLabels(outside[side], gap, font, H - font / 2);
    const dir = side === "right" ? 1 : -1, tx = cx + dir * (r + 30);
    for (const label of outside[side]) {
      const [sx, sy] = polar(cx, cy, r + 2, label.slice.mid);
      labelsSvg += `<polyline class="pie-leader" points="${sx},${sy} ${label.ex},${label.ey} ${tx - dir * 4},${label.y}"/>`
        + `<text class="pie-label" x="${tx}" y="${label.y}" text-anchor="${side === "right" ? "start" : "end"}" dominant-baseline="middle" font-size="${font}">${escapeHtml(fit(label.name, label.pct))} <tspan class="pie-pct">${label.pct}</tspan></text>`;
    }
  }
  for (const label of inside) {
    const ink = `var(--c-${label.slice.area.color}-ink)`;
    labelsSvg += `<text class="pie-label is-inside" x="${label.x}" y="${label.y}" text-anchor="middle" font-size="${font}" style="fill:${ink}"><tspan x="${label.x}" dy="-.15em">${escapeHtml(label.name)}</tspan><tspan class="pie-pct" x="${label.x}" dy="1.25em">${label.pct}</tspan></text>`;
  }
  const paths = slices.map(({ area, index, a0, a1 }) => `<path class="pie-slice" d="${slicePath(cx, cy, r, a0, a1)}" style="fill:var(--c-${area.color})" data-area="${index}" tabindex="0" role="button" aria-label="${escapeHtml(area.name)}, ${shareText(area.minutes, area.total)}, ${minutesText(area.minutes)}"><title>${escapeHtml(area.name)} · ${shareText(area.minutes, area.total)} · ${minutesText(area.minutes)}</title></path>`).join("");
  return `<svg class="pie" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="${escapeHtml(divisionName)} time by area"><g class="pie-slices" style="transform-origin:${cx}px ${cy}px">${paths}</g><g class="pie-labels" aria-hidden="true">${labelsSvg}</g></svg>`;
}
