const $ = selector => document.querySelector(selector);
const els = {
  cid: $("#cid"), connect: $("#connect"), demo: $("#demo"), message: $("#activity-status"),
  quarter: $("#quarter-name"), quarterOptions: [...document.querySelectorAll(".quarter-option")],
  previousQuarterName: $("#previous-quarter-name"), currentQuarterName: $("#current-quarter-name"),
  utcStart: $("#utc-start"), utcEnd: $("#utc-end"), localZone: $("#local-zone"), localStart: $("#local-start"), localEnd: $("#local-end"),
  total: $("#total-time"), sessions: $("#session-count"), regions: $("#region-count"), list: $("#regions"), label: $("#data-label")
};
const phoneLayout = window.matchMedia("(max-width: 734px)");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- Quarters ---------- */
function quarter(offset = 0) { const now = new Date(); let index = Math.floor(now.getUTCMonth() / 3) + offset; const year = now.getUTCFullYear() + Math.floor(index / 4); index = (index % 4 + 4) % 4; return { year, number: index + 1, start: new Date(Date.UTC(year, index * 3, 1)), end: new Date(Date.UTC(year, index * 3 + 3, 1)) }; }
function quarterKey(offset = 0) { const q = quarter(offset); return `${q.year}-Q${q.number}`; }
function dateText(date, zone) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(date); }
function minutesText(value) { const total = Math.round(value); const hours = Math.floor(total / 60); const minutes = total % 60; return hours ? `${hours}h ${minutes}m` : `${minutes}m`; }
function selectedOffset() { return Number(document.querySelector(".quarter-option.is-selected")?.dataset.quarterOffset || 0); }
function setQuarter(offset = selectedOffset()) {
  const q = quarter(offset); const previous = quarter(-1); const current = quarter(0); const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  els.quarter.textContent = `Q${q.number} ${q.year}`;
  els.utcStart.textContent = dateText(q.start, "UTC"); els.utcEnd.textContent = dateText(q.end, "UTC");
  els.localZone.textContent = zone; els.localStart.textContent = dateText(q.start, zone); els.localEnd.textContent = dateText(q.end, zone);
  els.previousQuarterName.textContent = `Q${previous.number} ${previous.year}`; els.currentQuarterName.textContent = `Q${current.number} ${current.year}`;
}
function setMessage(text = "") { els.message.textContent = text; }

/* ---------- Results ---------- */
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
/** Share of the area within its own Division only, never of the overall total. */
function shareText(part, whole) { if (!whole) return "0%"; const value = part / whole * 100; return value >= 99.95 ? "100%" : value < 0.1 ? "<0.1%" : `${value.toFixed(1)}%`; }
const SEGMENT_COLORS = 8;

/* ---------- Pie chart ----------
   One slice per area, largest first, clockwise from 12 o'clock. A slice whose label
   fits inside carries it there; any smaller slice is labelled outside with a leader
   line, and outside labels are stacked per side so they never overlap. */
const measureCtx = document.createElement("canvas").getContext("2d");
function textWidth(text, size, weight = 600) { measureCtx.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`; return measureCtx.measureText(text).width; }
const shortName = name => String(name).split(" · ").pop();
function polar(cx, cy, r, angle) { return [cx + r * Math.sin(angle), cy - r * Math.cos(angle)]; }
function slicePath(cx, cy, r, a0, a1) {
  if (a1 - a0 >= Math.PI * 2 - 1e-6) return `M${cx} ${cy - r}A${r} ${r} 0 1 1 ${cx - .01} ${cy - r}Z`;
  const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1);
  return `M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}Z`;
}
/** True when a w×h box centred on (x, y) lies inside the slice, so the label can sit in it. */
function fitsInside(cx, cy, r, a0, a1, x, y, w, h) {
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([sx, sy]) => {
    const px = x + sx * w / 2 - cx, py = y + sy * h / 2 - cy;
    if (Math.hypot(px, py) > r - 4) return false;
    if (a1 - a0 >= Math.PI * 2 - 1e-6) return true;
    const TAU = Math.PI * 2, from = ((Math.atan2(px, -py) - a0) % TAU + TAU) % TAU;
    return from > .02 && from < a1 - a0 - .02;
  });
}
/** Spread outside labels on one side: keep each near its slice, at least `gap` apart, inside [top, bottom]. */
function spreadLabels(labels, gap, top, bottom) {
  labels.sort((a, b) => a.y - b.y);
  labels.forEach((label, i) => { label.y = Math.max(label.y, top, i ? labels[i - 1].y + gap : top); });
  for (let i = labels.length - 1; i >= 0; i--) labels[i].y = Math.min(labels[i].y, i === labels.length - 1 ? bottom : labels[i + 1].y - gap);
}
function pieChart(group, areas) {
  const phone = phoneLayout.matches;
  const W = phone ? 340 : 640, r = phone ? 78 : 112, font = phone ? 11 : 13, gap = font + 6;
  /* Lay the slices out from a start angle and sort each label inside or outside. */
  const layout = (offset, cx, cy) => {
    const outside = { left: [], right: [] }, inside = [];
    let angle = offset;
    const slices = areas.map((area, index) => {
      const a0 = angle, a1 = angle + Math.PI * 2 * area.share / 100; angle = a1;
      return { area, index, a0, a1, mid: (a0 + a1) / 2 };
    });
    slices.forEach(slice => {
      const { area, a0, a1, mid } = slice;
      const name = shortName(area.name), pct = shareText(area.minutes, area.total);
      const w = Math.max(textWidth(name, font), textWidth(pct, font)) + 6, h = font * 2 + 6;
      const spots = a1 - a0 >= Math.PI * 2 - 1e-6 ? [[cx, cy]] : [.62, .5, .72, .4].map(k => polar(cx, cy, r * k, mid));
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
  const isOutside = new Set(first.outside.left.concat(first.outside.right).map(label => label.slice.index));
  let tail = areas.length; while (tail > 0 && isOutside.has(tail - 1)) tail--;
  const tailStart = tail < areas.length ? first.slices[tail].a0 : Math.PI * 2;
  const offset = Math.PI / 2 - (tailStart + Math.PI * 2) / 2;
  const H = Math.max(r * 2 + 48, isOutside.size * gap + 24), cy = H / 2;
  /* With every label on the right, a phone shifts the pie left to give the labels the room. */
  let cx = W / 2, result = layout(offset, cx, cy);
  if (phone && result.outside.right.length && !result.outside.left.length) { cx = r + 10; result = layout(offset, cx, cy); }
  const { slices, inside, outside } = result;
  const labelSpace = W - cx - r - 34;
  const fit = (name, pct) => { let text = name; while (text.length > 3 && textWidth(`${text} ${pct}`, font) > labelSpace) text = text.slice(0, -1); return text === name ? name : `${text.trimEnd()}…`; };
  let labelsSvg = "";
  for (const side of ["left", "right"]) {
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
  return `<svg class="pie" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="${escapeHtml(group.name)} time by area"><g class="pie-slices" style="transform-origin:${cx}px ${cy}px">${paths}</g><g class="pie-labels" aria-hidden="true">${labelsSvg}</g></svg>`;
}

function divisionTile(group) {
  const areas = group.areas.map((area, index) => ({ ...area, total: group.minutes, color: index < SEGMENT_COLORS ? index + 1 : "other", share: group.minutes ? area.minutes / group.minutes * 100 : 0 }));
  const rows = areas.map(area => `<details class="area-row"><summary><span class="area-dot" style="--seg:var(--c-${area.color})"></span><span class="area-name">${escapeHtml(area.name)}</span><span class="area-share">${shareText(area.minutes, group.minutes)}</span><span class="area-time">${minutesText(area.minutes)}</span><span class="icon icon-chevron" aria-hidden="true"></span></summary><div class="seat-list">${area.seats.map(seat => `<div class="seat-row"><span>${escapeHtml(seat.name)}</span><strong>${minutesText(seat.minutes)}</strong></div>`).join("")}</div></details>`).join("");
  return `<article class="tile division-tile"><header class="division-head"><div><p class="tile-kicker">Division</p><h3>${escapeHtml(group.name)}</h3></div><strong class="division-time">${minutesText(group.minutes)}</strong></header><div class="pie-wrap">${pieChart(group, areas)}</div><div class="area-list">${rows}</div></article>`;
}

/* Clicking a slice opens its area row below; hovering either one highlights the other. */
function focusArea(tile, index, open) {
  tile.querySelectorAll(".pie-slice").forEach(path => path.classList.toggle("is-dim", index !== null && path.dataset.area !== String(index)));
  tile.querySelectorAll(".area-row").forEach((row, i) => row.classList.toggle("is-active", i === index));
  if (open && index !== null) { const row = tile.querySelectorAll(".area-row")[index]; row.open = true; row.scrollIntoView({ block: "nearest", behavior: reduceMotion.matches ? "auto" : "smooth" }); }
}
function bindPies() {
  els.list.querySelectorAll(".division-tile").forEach(tile => {
    tile.querySelectorAll(".pie-slice").forEach(path => {
      const index = Number(path.dataset.area);
      path.addEventListener("click", () => focusArea(tile, index, true));
      path.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); focusArea(tile, index, true); } });
      path.addEventListener("pointerenter", () => focusArea(tile, index, false));
      path.addEventListener("pointerleave", () => focusArea(tile, null, false));
    });
    tile.querySelectorAll(".area-row summary").forEach((summary, index) => {
      summary.addEventListener("pointerenter", () => focusArea(tile, index, false));
      summary.addEventListener("pointerleave", () => focusArea(tile, null, false));
    });
  });
}

let lastRender = null;
function render(summary, label) {
  lastRender = [summary, label];
  els.total.textContent = minutesText(summary.totalMinutes); els.sessions.textContent = summary.recordCount; els.regions.textContent = summary.areaCount; els.label.textContent = label;
  els.list.innerHTML = summary.divisions.length ? summary.divisions.map(divisionTile).join("") : `<div class="tile empty-state">No ATC time found in this UTC quarter.</div>`;
  bindPies();
  requestAnimationFrame(() => requestAnimationFrame(() => els.list.querySelectorAll(".pie").forEach(pie => pie.classList.add("is-drawn"))));
}
/* The chart is laid out for phone or desktop width, so redraw it when the layout switches. */
phoneLayout.addEventListener("change", () => { if (lastRender) render(...lastRender); });
async function fetchSummary(cid, quarterParam, signal) { const response = await fetch(`/api.php?cid=${encodeURIComponent(cid)}&quarter=${quarterParam}`, { cache: "no-store", signal }); const type = response.headers.get("content-type") || ""; if (!type.includes("application/json")) throw new Error(`The activity service returned an error (${response.status}). Try again later.`); const payload = await response.json(); if (!response.ok) throw new Error(payload.error || payload.detail || `Activity service returned ${response.status}.`); return payload; }
/* Only the latest request may render: switching quarters cancels the one still in flight,
   so a slow answer for the other quarter can never overwrite the selected one. */
let activeRequest = null;
function setLoading(loading) { els.connect.disabled = loading; els.list.classList.toggle("is-loading", loading); els.list.setAttribute("aria-busy", String(loading)); }
async function load(cid = els.cid.value.trim(), { scroll = false } = {}) {
  if (!/^\d{3,10}$/.test(cid)) { setMessage("Enter a valid VATSIM CID."); return; }
  activeRequest?.abort();
  const request = new AbortController(); activeRequest = request;
  const timeout = window.setTimeout(() => request.abort("timeout"), 30000);
  setQuarter(); setMessage("Loading activity…"); setLoading(true);
  try {
    const summary = await fetchSummary(cid, quarterKey(selectedOffset()), request.signal);
    if (activeRequest !== request) return;
    render(summary, `CID ${cid}`); setMessage(""); if (scroll) revealResults();
  } catch (error) {
    if (activeRequest !== request) return;
    setMessage(request.signal.aborted ? "The request timed out. Try again." : error.message || "Could not load activity. Try again later.");
  } finally {
    window.clearTimeout(timeout);
    if (activeRequest === request) { activeRequest = null; setLoading(false); }
  }
}
function sample() {
  const random = () => 30 + Math.floor(Math.random() * 211);
  const [memphis, losAngeles, newYork, toronto] = [random(), random(), random(), random()];
  const usa = memphis + losAngeles + newYork;
  render({ totalMinutes: usa + toronto, recordCount: 4, areaCount: 4, divisions: [
    { name: "VATUSA", minutes: usa, areas: [{ name: "ARTCC · Memphis", minutes: memphis, seats: [{ name: "MEM_22_CTR", minutes: memphis }] }, { name: "ARTCC · Los Angeles", minutes: losAngeles, seats: [{ name: "LAX_25_CTR", minutes: losAngeles }] }, { name: "ARTCC · New York", minutes: newYork, seats: [{ name: "NY_CAM_APP", minutes: newYork }] }].sort((a, b) => b.minutes - a.minutes) },
    { name: "VATCAN", minutes: toronto, areas: [{ name: "FIR · Toronto", minutes: toronto, seats: [{ name: "TOR_CTR", minutes: toronto }] }] }
  ].sort((a, b) => b.minutes - a.minutes) }, "Sample data");
  activeRequest?.abort(); activeRequest = null; setLoading(false);
  setMessage(""); revealResults();
}
function revealResults() { if (phoneLayout.matches || window.scrollY < 80) $("#activity").scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth" }); }

/* ---------- Theme (same behaviour as jurina.org) ---------- */
function initTheme() {
  const button = $(".theme-button"); const meta = $('meta[name="theme-color"]'); const system = window.matchMedia("(prefers-color-scheme: dark)");
  const read = () => { try { return localStorage.getItem("theme") || "system"; } catch { return "system"; } };
  const apply = preference => { const dark = preference === "dark" || (preference === "system" && system.matches); document.documentElement.dataset.theme = dark ? "dark" : "light"; button.querySelector(".theme-icon").innerHTML = `<span class="icon icon-${dark ? "sun" : "moon"}"></span>`; meta.content = dark ? "#000000" : "#f5f5f7"; };
  apply(read());
  button.addEventListener("click", () => { const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; try { localStorage.setItem("theme", next); } catch {} apply(next); });
  system.addEventListener("change", () => { if (read() === "system") apply("system"); });
}

/* ---------- Phone menu: apple.com globalnav sheet ---------- */
let setMenu = () => {};
function initMobileMenu() {
  const button = $(".menu-button"); const menu = $(".mobile-menu"); let open = false;
  setMenu = next => { if (next === open) return; open = next; document.body.classList.toggle("menu-open", open); button.setAttribute("aria-expanded", String(open)); button.setAttribute("aria-label", open ? "Close menu" : "Menu"); menu.setAttribute("aria-hidden", String(!open)); menu.toggleAttribute("inert", !open); button.querySelectorAll(open ? ".menu-anim-open" : ".menu-anim-close").forEach(animation => animation.beginElement()); };
  button.addEventListener("click", () => setMenu(!open));
  menu.querySelectorAll("[data-close-menu]").forEach(link => link.addEventListener("click", () => setMenu(false)));
  phoneLayout.addEventListener("change", () => { if (!phoneLayout.matches) setMenu(false); });
}

/* ---------- Modals ---------- */
function initModals() {
  let opener = null;
  const close = modal => { modal.classList.remove("is-open"); document.body.classList.remove("modal-open"); window.setTimeout(() => { modal.hidden = true; }, reduceMotion.matches ? 0 : 280); opener?.focus(); };
  document.querySelectorAll("[data-modal]").forEach(button => button.addEventListener("click", () => { setMenu(false); opener = button; const modal = document.getElementById(button.dataset.modal); modal.hidden = false; document.body.classList.add("modal-open"); requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add("is-open"))); modal.querySelector(".modal-close").focus(); }));
  document.querySelectorAll("[data-close-modal]").forEach(button => button.addEventListener("click", () => close(button.closest(".modal"))));
  document.addEventListener("keydown", event => { if (event.key !== "Escape") return; setMenu(false); document.querySelectorAll(".modal:not([hidden])").forEach(close); });
}

/* ---------- Fade-up on scroll ---------- */
function initReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window) || reduceMotion.matches) return;
  document.documentElement.classList.add("reveal-ready");
  const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); } }), { rootMargin: "0px 0px -8% 0px" });
  items.forEach(item => observer.observe(item));
}

let displayedCurrentQuarter = quarterKey();
function syncQuarter() { const current = quarterKey(); if (current === displayedCurrentQuarter) return; displayedCurrentQuarter = current; setQuarter(); if (selectedOffset() === 0 && /^\d{3,10}$/.test(els.cid.value.trim())) load(); }

els.connect.addEventListener("click", () => load(undefined, { scroll: true }));
els.demo.addEventListener("click", sample);
function selectQuarterButton(button) { els.quarterOptions.forEach(option => { option.classList.toggle("is-selected", option === button); option.setAttribute("aria-pressed", String(option === button)); }); button.parentElement.dataset.selected = String(els.quarterOptions.indexOf(button)); }
els.quarterOptions.forEach(button => button.addEventListener("click", () => { if (button.classList.contains("is-selected")) return; selectQuarterButton(button); setQuarter(Number(button.dataset.quarterOffset)); if (/^\d{3,10}$/.test(els.cid.value.trim())) load(); }));
els.cid.addEventListener("keydown", event => { if (event.key === "Enter") load(undefined, { scroll: true }); });
selectQuarterButton(document.querySelector(".quarter-option.is-selected"));
setQuarter(); window.setInterval(syncQuarter, 60000);
initTheme(); initMobileMenu(); initModals(); initReveal();
void document.body.offsetWidth;
document.documentElement.classList.remove("is-booting");
