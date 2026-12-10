// How much you use each app, kept on this phone only, to put the ones you use most first on the home screen (and the
// computer desk's monitors). An app counts as opened once you've used it for 5 seconds (a quick look in and out
// counts for nothing, its seconds included), and its time counts only while it's on screen and you're using it: the page visible, and a touch, click,
// key or scroll in the last 90 seconds (time spent idle, or with the app in the background, doesn't count). Apps
// with a page of their own (Fox Games, Laundry Timer, Game of Life…) count their opens; their time can't be seen.
// Settings → Edit Home Screen: Most used first or your own order; what's been counted; Reset.

import { store } from './dom.js';
import { record } from './activity-mod.js';

export const KEY = 'cc.usage'; // { apps: { id: { opens, ms, last } } }
export const SORT_KEY = 'cc.home.sort'; // 'used' (the default) or 'mine'
export const IDLE_MS = 90_000; export const OPEN_MS = 5_000;
const TICK = 1000; const SAVE_EVERY = 15_000;

export const readUsage = () => { const v = store.json(KEY, null); return v && typeof v.apps === 'object' ? v : { apps: {} }; };
export const sortByUse = () => store.get(SORT_KEY) !== 'mine';
export const setSortByUse = (on) => store.set(SORT_KEY, on ? 'used' : 'mine');
export const resetUsage = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } pending = 0; if (cur) cur.counted = cur.active >= OPEN_MS; };

/**
 * Each app's score: its opens against the most-opened app's, plus its time against the longest-used app's (each
 * 0–1, so opens and time count the same). → Map(id → score).
 */
export function scores(data) {
  const list = Object.entries(data?.apps ?? {}); const maxO = Math.max(1, ...list.map(([, a]) => a.opens || 0)); const maxT = Math.max(1, ...list.map(([, a]) => a.ms || 0));
  return new Map(list.map(([id, a]) => [id, (a.opens || 0) / maxO + (a.ms || 0) / maxT]));
}
/** Apps with the most used first; the ones not used yet after them, in the order they were. */
export function byUse(apps, data = readUsage()) {
  const s = scores(data); const at = new Map(apps.map((a, i) => [a.id, i]));
  return [...apps].sort((a, b) => (s.get(b.id) ?? 0) - (s.get(a.id) ?? 0) || at.get(a.id) - at.get(b.id));
}
/** What's been counted, the most used first: [{ id, opens, ms }]. */
export const usageList = (data = readUsage()) => Object.entries(data.apps).map(([id, a]) => ({ id, opens: a.opens || 0, ms: a.ms || 0 })).filter((a) => a.opens || a.ms).sort((x, y) => (scores(data).get(y.id) ?? 0) - (scores(data).get(x.id) ?? 0));
/** "2 h 5 min", "12 min", "40 s". */
export const timeText = (ms) => { const s = Math.round(ms / 1000); if (s < 60) return `${s} s`; const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };

// ---- counting ----
let cur = null; // { id, active (ms used this time), counted (its open counted) }
let pending = 0; let lastInput = Date.now(); let lastTick = Date.now(); let started = false; let saveTimer = 0;
/** Whether time counts right now: the page on screen and you've done something lately. */
export const counting = (now = Date.now(), visible = globalThis.document?.visibilityState !== 'hidden', last = lastInput) => visible && now - last < IDLE_MS;
function add(id, { opens = 0, ms = 0 } = {}) {
  if (!opens && !ms) return; const d = readUsage(); const a = d.apps[id] ?? { opens: 0, ms: 0, last: 0 };
  a.opens += opens; a.ms = Math.round(a.ms + ms); a.last = Date.now(); d.apps[id] = a; store.set(KEY, JSON.stringify(d));
  // (Day by day too, for Game of Life habits linked to an app: "Open Notes", "Spend 20 minutes in Notes".)
  if (opens) record(`open:${id}`, opens); if (ms) record(`ms:${id}`, Math.round(ms));
}
// (A visit's time is kept only once it's counted as an open: a quick look in and out counts for nothing.)
function flush() { if (cur?.counted && pending > 0) { add(cur.id, { ms: pending }); pending = 0; } else if (!cur) pending = 0; }
function tick() {
  const now = Date.now(); const dt = Math.min(now - lastTick, 2 * TICK); lastTick = now; // (a long gap, as when the phone slept: not counted)
  if (!cur || !counting(now)) return;
  cur.active += dt; pending += dt;
  if (!cur.counted && cur.active >= OPEN_MS) { cur.counted = true; add(cur.id, { opens: 1 }); }
}
/** Start counting (once): your taps, clicks, keys and scrolls; the page being hidden or shown. */
export function startUsage() {
  if (started || typeof document === 'undefined') return; started = true;
  const seen = () => { lastInput = Date.now(); };
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) addEventListener(ev, seen, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { tick(); flush(); } else { lastTick = Date.now(); seen(); } });
  addEventListener('pagehide', () => { tick(); flush(); });
  setInterval(tick, TICK); saveTimer = setInterval(flush, SAVE_EVERY);
}
/** An app opened in the app (`id`), or none (Home, Jobs): what was open before gets its time. */
export function enterApp(id) {
  if (cur?.id === id) return;
  tick(); flush(); pending = 0; lastInput = Date.now(); lastTick = Date.now();
  cur = id ? { id, active: 0, counted: false } : null;
}
/** An app with a page of its own, opened from Home: its open counted (its time can't be seen from here). */
export const notePageOpen = (id) => add(id, { opens: 1 });
/** For tests: the counting state, and a way to move time along. */
export const _usage = { get cur() { return cur; }, tick, flush, setLastInput: (t) => { lastInput = t; }, setLastTick: (t) => { lastTick = t; }, stop: () => clearInterval(saveTimer) };
