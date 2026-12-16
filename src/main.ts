import "../assets/site.css";
import type { Division, Summary } from "./activity.ts";
import { escapeHtml, minutesText, shareText } from "./format.ts";
import { pieChart, type PieArea } from "./pie.ts";
import { forgetCid, saveCid, savedCid } from "./saved-cid.ts";
import { quarter, quarterKey, quarterName } from "./quarter.ts";

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const els = {
  cid: $<HTMLInputElement>("#cid"), cidHelp: $("#cid-help-text"), forget: $<HTMLButtonElement>("#forget-cid"), connect: $<HTMLButtonElement>("#connect"), demo: $<HTMLButtonElement>("#demo"), message: $("#activity-status"),
  dashboard: $("#activity"), quarter: $("#quarter-name"), quarterOptions: [...document.querySelectorAll<HTMLButtonElement>(".quarter-option")],
  previousQuarterName: $("#previous-quarter-name"), currentQuarterName: $("#current-quarter-name"),
  utcStart: $("#utc-start"), utcEnd: $("#utc-end"), localZone: $("#local-zone"), localStart: $("#local-start"), localEnd: $("#local-end"),
  total: $("#total-time"), sessions: $("#session-count"), regions: $("#region-count"), list: $("#regions"), label: $("#data-label"),
};
const phoneLayout = window.matchMedia("(max-width: 734px)");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const validCid = (value: string) => /^\d{3,10}$/.test(value);

/* ---------- Quarters ---------- */
const dateText = (date: Date, zone: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(date);
const selectedOffset = () => Number(document.querySelector<HTMLElement>(".quarter-option.is-selected")?.dataset.quarterOffset ?? 0);
function setQuarter(offset = selectedOffset()) {
  const q = quarter(offset); const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  els.quarter.textContent = quarterName(q);
  els.utcStart.textContent = dateText(q.start, "UTC"); els.utcEnd.textContent = dateText(q.end, "UTC");
  els.localZone.textContent = zone; els.localStart.textContent = dateText(q.start, zone); els.localEnd.textContent = dateText(q.end, zone);
  els.previousQuarterName.textContent = quarterName(quarter(-1)); els.currentQuarterName.textContent = quarterName(quarter(0));
}
/** Only errors go here; loading is shown with skeletons, never with text. */
const setMessage = (text = "") => { els.message.textContent = text; };

/* ---------- Results ---------- */
const SEGMENT_COLORS = 8;

function divisionTile(group: Division) {
  const areas: PieArea[] = group.areas.map((area, index) => ({ ...area, total: group.minutes, color: index < SEGMENT_COLORS ? index + 1 : "other", share: group.minutes ? area.minutes / group.minutes * 100 : 0 }));
  const rows = areas.map(area => `<details class="area-row"><summary><span class="area-dot" style="--seg:var(--c-${area.color})"></span><span class="area-name">${escapeHtml(area.name)}</span><span class="area-share">${shareText(area.minutes, group.minutes)}</span><span class="area-time">${minutesText(area.minutes)}</span><span class="icon icon-chevron" aria-hidden="true"></span></summary><div class="seat-list">${area.seats.map(seat => `<div class="seat-row"><span>${escapeHtml(seat.name)}</span><strong>${minutesText(seat.minutes)}</strong></div>`).join("")}</div></details>`).join("");
  return `<article class="tile division-tile"><header class="division-head"><div><p class="tile-kicker">Division</p><h3>${escapeHtml(group.name)}</h3></div><strong class="division-time">${minutesText(group.minutes)}</strong></header><div class="pie-wrap">${pieChart(group.name, areas, phoneLayout.matches)}</div><div class="area-list">${rows}</div></article>`;
}

/* Clicking a slice opens its area row below; hovering either one highlights the other. */
function focusArea(tile: Element, index: number | null, open: boolean) {
  tile.querySelectorAll<SVGElement>(".pie-slice").forEach(path => path.classList.toggle("is-dim", index !== null && path.dataset.area !== String(index)));
  const rows = tile.querySelectorAll<HTMLDetailsElement>(".area-row");
  rows.forEach((row, i) => row.classList.toggle("is-active", i === index));
  if (open && index !== null) { const row = rows[index]; row.open = true; row.scrollIntoView({ block: "nearest", behavior: reduceMotion.matches ? "auto" : "smooth" }); }
}
function bindPies() {
  els.list.querySelectorAll(".division-tile").forEach(tile => {
    tile.querySelectorAll<SVGElement>(".pie-slice").forEach(path => {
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

/* Placeholder tiles shaped like the real ones, so nothing that looks like a number ("0h") shows while loading. */
const bone = (className: string) => `<span class="skeleton ${className}"></span>`;
const skeletonRow = () => `<div class="skeleton-row">${bone("sk-dot")}${bone("sk-name")}${bone("sk-share")}${bone("sk-time")}</div>`;
const skeletonTile = (rows: number) => `<article class="tile division-tile skeleton-tile" aria-hidden="true"><header class="division-head"><div>${bone("sk-kicker")}${bone("sk-title")}</div>${bone("sk-division-time")}</header><div class="pie-wrap">${bone("sk-pie")}</div><div class="skeleton-rows">${Array.from({ length: rows }, skeletonRow).join("")}</div></article>`;

let lastRender: [Summary, string] | null = null;
function render(summary: Summary, label: string) {
  lastRender = [summary, label];
  els.total.textContent = minutesText(summary.totalMinutes); els.sessions.textContent = String(summary.recordCount); els.regions.textContent = String(summary.areaCount); els.label.textContent = label;
  els.list.innerHTML = summary.divisions.length ? summary.divisions.map(divisionTile).join("") : `<div class="tile empty-state">No ATC time found in this UTC quarter.</div>`;
  bindPies();
  requestAnimationFrame(() => requestAnimationFrame(() => els.list.querySelectorAll(".pie").forEach(pie => pie.classList.add("is-drawn"))));
}
/* The chart is laid out for phone or desktop width, so redraw it when the layout switches. */
phoneLayout.addEventListener("change", () => { if (lastRender && !activeRequest) render(...lastRender); });

function setLoading(loading: boolean) {
  els.connect.disabled = loading;
  els.dashboard.classList.toggle("is-loading", loading);
  els.dashboard.setAttribute("aria-busy", String(loading));
  if (loading) { lastRender = null; els.list.innerHTML = skeletonTile(4) + skeletonTile(2); }
}

/* Only the latest request may render: switching quarters cancels the one still in flight,
   so a slow answer for the other quarter can never overwrite the selected one. */
let activeRequest: AbortController | null = null;
async function load(cid = els.cid.value.trim(), { scroll = false } = {}) {
  if (!validCid(cid)) { setMessage("Enter a valid VATSIM CID."); return; }
  activeRequest?.abort();
  const request = new AbortController(); activeRequest = request;
  let timedOut = false;
  const timeout = window.setTimeout(() => { timedOut = true; request.abort(); }, 45000);
  const offset = selectedOffset();
  setQuarter(); setMessage(""); setLoading(true); if (scroll) revealResults();
  try {
    // The callsign tables are large, so they load only once someone looks a CID up.
    const { loadActivity } = await import("./activity.ts");
    const summary = await loadActivity(cid, quarter(offset), request.signal);
    if (activeRequest !== request) return;
    setLoading(false); render(summary, `CID ${cid}`); saveCid(cid); showSaved(true);
  } catch (error) {
    if (activeRequest !== request) return;
    setLoading(false);
    for (const stat of [els.total, els.sessions, els.regions]) stat.textContent = "—";
    els.label.textContent = "Waiting for CID";
    els.list.innerHTML = `<div class="tile empty-state">Enter a CID to load ATC time.</div>`;
    setMessage(timedOut ? "The request timed out. Try again." : error instanceof Error && error.name !== "TypeError" ? error.message : "Could not reach the VATSIM API. Try again later.");
  } finally {
    window.clearTimeout(timeout);
    if (activeRequest === request) activeRequest = null;
  }
}

function sample() {
  activeRequest?.abort(); activeRequest = null; setLoading(false);
  const random = () => 30 + Math.floor(Math.random() * 211);
  const [memphis, losAngeles, newYork, toronto] = [random(), random(), random(), random()];
  const usa = memphis + losAngeles + newYork;
  render({ totalMinutes: usa + toronto, recordCount: 4, areaCount: 4, divisions: [
    { name: "VATUSA", minutes: usa, areas: [{ name: "ARTCC · Memphis", minutes: memphis, seats: [{ name: "MEM_22_CTR", minutes: memphis }] }, { name: "ARTCC · Los Angeles", minutes: losAngeles, seats: [{ name: "LAX_25_CTR", minutes: losAngeles }] }, { name: "ARTCC · New York", minutes: newYork, seats: [{ name: "NY_CAM_APP", minutes: newYork }] }].sort((a, b) => b.minutes - a.minutes) },
    { name: "VATCAN", minutes: toronto, areas: [{ name: "FIR · Toronto", minutes: toronto, seats: [{ name: "TOR_CTR", minutes: toronto }] }] },
  ].sort((a, b) => b.minutes - a.minutes) }, "Sample data");
  setMessage(""); revealResults();
}
function revealResults() { if (phoneLayout.matches || window.scrollY < 80) els.dashboard.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth" }); }

/* ---------- Theme (same behaviour as jurina.org) ---------- */
function initTheme() {
  const button = $<HTMLButtonElement>(".theme-button"); const meta = $<HTMLMetaElement>('meta[name="theme-color"]'); const system = window.matchMedia("(prefers-color-scheme: dark)");
  const read = () => { try { return localStorage.getItem("theme") || "system"; } catch { return "system"; } };
  const apply = (preference: string) => { const dark = preference === "dark" || (preference === "system" && system.matches); document.documentElement.dataset.theme = dark ? "dark" : "light"; button.querySelector(".theme-icon")!.innerHTML = `<span class="icon icon-${dark ? "sun" : "moon"}"></span>`; meta.content = dark ? "#000000" : "#f5f5f7"; };
  apply(read());
  button.addEventListener("click", () => { const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; try { localStorage.setItem("theme", next); } catch { /* private mode */ } apply(next); });
  system.addEventListener("change", () => { if (read() === "system") apply("system"); });
}

/* ---------- Phone menu: apple.com globalnav sheet ---------- */
let setMenu: (open: boolean) => void = () => {};
function initMobileMenu() {
  const button = $<HTMLButtonElement>(".menu-button"); const menu = $(".mobile-menu"); let open = false;
  setMenu = next => { if (next === open) return; open = next; document.body.classList.toggle("menu-open", open); button.setAttribute("aria-expanded", String(open)); button.setAttribute("aria-label", open ? "Close menu" : "Menu"); menu.setAttribute("aria-hidden", String(!open)); menu.toggleAttribute("inert", !open); button.querySelectorAll<SVGAnimateElement>(open ? ".menu-anim-open" : ".menu-anim-close").forEach(animation => animation.beginElement()); };
  button.addEventListener("click", () => setMenu(!open));
  menu.querySelectorAll("[data-close-menu]").forEach(link => link.addEventListener("click", () => setMenu(false)));
  phoneLayout.addEventListener("change", () => { if (!phoneLayout.matches) setMenu(false); });
}

/* ---------- Modals ---------- */
function initModals() {
  let opener: HTMLElement | null = null;
  const close = (modal: HTMLElement) => { modal.classList.remove("is-open"); document.body.classList.remove("modal-open"); window.setTimeout(() => { modal.hidden = true; }, reduceMotion.matches ? 0 : 280); opener?.focus(); };
  document.querySelectorAll<HTMLElement>("[data-modal]").forEach(button => button.addEventListener("click", () => { setMenu(false); opener = button; const modal = document.getElementById(button.dataset.modal!)!; modal.hidden = false; document.body.classList.add("modal-open"); requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add("is-open"))); modal.querySelector<HTMLElement>(".modal-close")!.focus(); }));
  document.querySelectorAll("[data-close-modal]").forEach(button => button.addEventListener("click", () => close(button.closest<HTMLElement>(".modal")!)));
  document.addEventListener("keydown", event => { if (event.key !== "Escape") return; setMenu(false); document.querySelectorAll<HTMLElement>(".modal:not([hidden])").forEach(close); });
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
function syncQuarter() { const current = quarterKey(); if (current === displayedCurrentQuarter) return; displayedCurrentQuarter = current; setQuarter(); if (selectedOffset() === 0 && validCid(els.cid.value.trim())) void load(); }

function selectQuarterButton(button: HTMLButtonElement) { els.quarterOptions.forEach(option => { option.classList.toggle("is-selected", option === button); option.setAttribute("aria-pressed", String(option === button)); }); button.parentElement!.dataset.selected = String(els.quarterOptions.indexOf(button)); }

els.connect.addEventListener("click", () => void load(undefined, { scroll: true }));
els.demo.addEventListener("click", sample);
els.quarterOptions.forEach(button => button.addEventListener("click", () => { if (button.classList.contains("is-selected")) return; selectQuarterButton(button); setQuarter(Number(button.dataset.quarterOffset)); if (validCid(els.cid.value.trim())) void load(); }));
/* ---------- Saved CID (cookie) ---------- */
const EMPTY_STATE = `<div class="tile empty-state">Enter a CID to load ATC time.</div>`;
function showSaved(saved: boolean) {
  els.forget.hidden = !saved;
  els.cidHelp.textContent = saved ? "Your CID is saved on this device." : "Enter your CID, or try the sample data.";
}
els.forget.addEventListener("click", () => {
  forgetCid(); showSaved(false);
  activeRequest?.abort(); activeRequest = null; setLoading(false); lastRender = null;
  els.cid.value = ""; setMessage("");
  for (const stat of [els.total, els.sessions, els.regions]) stat.textContent = "—";
  els.label.textContent = "Waiting for CID"; els.list.innerHTML = EMPTY_STATE;
  els.cid.focus();
});

els.cid.addEventListener("keydown", event => { if (event.key === "Enter") void load(undefined, { scroll: true }); });
selectQuarterButton($<HTMLButtonElement>(".quarter-option.is-selected"));
setQuarter(); window.setInterval(syncQuarter, 60000);
initTheme(); initMobileMenu(); initModals(); initReveal();
const remembered = savedCid();
if (remembered) { els.cid.value = remembered; showSaved(true); void load(remembered); }
void document.body.offsetWidth;
document.documentElement.classList.remove("is-booting");
