// Focus's rules, apart from the screen: focus sessions and breaks (the Pomodoro way: 25 minutes, a 5-minute break,
// a longer one after every fourth), each session tied to a task of yours (and that task to an app, if you like),
// what you've focused, today, this week, by task, and your day streak. Kept as cc.focus:
// { settings, tasks: [{ id, name, app }], log: [{ at, min, task }], run: { phase, task, end | left, total, round } | null }.

const DAY = 86400000;
export const KEY = 'cc.focus';
export const DEFAULTS = { focus: 25, short: 5, long: 15, every: 4, sound: true };
export const PHASES = { focus: 'Focus', short: 'Short break', long: 'Long break' };
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const uid = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const clampMin = (n, lo, hi, dflt) => { const v = Math.round(Number(n)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt; };

/** What's kept, made whole (older or missing parts filled in). */
export function loadFocus(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const st = { ...DEFAULTS, ...(s.settings ?? {}) };
  return {
    settings: { focus: clampMin(st.focus, 1, 180, 25), short: clampMin(st.short, 1, 60, 5), long: clampMin(st.long, 1, 90, 15), every: clampMin(st.every, 2, 12, 4), sound: st.sound !== false },
    tasks: Array.isArray(s.tasks) ? s.tasks.filter((t) => t && t.id && t.name) : [],
    log: Array.isArray(s.log) ? s.log.filter((x) => x && x.at && x.min > 0) : [],
    run: s.run && PHASES[s.run.phase] ? s.run : null,
    round: Number(s.round) || 0,
    removed: Array.isArray(s.removed) ? s.removed : [],
    lastTask: typeof s.lastTask === 'string' ? s.lastTask : null,
  };
}
/** A task to focus on (and the app it's done in, if any). */
export const newTask = (name, app = '') => ({ id: uid(), name: String(name).trim().slice(0, 60), app: String(app || '') });

/** A phase started now: `phase` ('focus' | 'short' | 'long') for its minutes in the settings. → the state. */
export function start(s, phase = 'focus', { task = s.run?.task ?? null, now = Date.now(), minutes } = {}) {
  const min = minutes ?? s.settings[phase]; const total = Math.round(min * 60000);
  s.run = { phase, task, end: now + total, total, started: now };
  return s;
}
export function pause(s, now = Date.now()) { if (s.run?.end) { s.run = { ...s.run, left: Math.max(0, s.run.end - now) }; delete s.run.end; } return s; }
export function resume(s, now = Date.now()) { if (s.run && !s.run.end && s.run.left > 0) { s.run = { ...s.run, end: now + s.run.left }; delete s.run.left; } return s; }
/** Time left in the phase (ms), 0 when it's over. */
export const leftOf = (run, now = Date.now()) => (!run ? 0 : run.end ? Math.max(0, run.end - now) : Math.max(0, run.left ?? 0));
/** How far through the phase, 0…1. */
export const progressOf = (run, now = Date.now()) => (!run?.total ? 0 : Math.min(1, 1 - leftOf(run, now) / run.total));

/**
 * The phase over (its time up, or ended early with `early`): a focus session counts in the log (as long as it ran,
 * when ended early: at least a minute), and the next phase is chosen: a break after focus (the long one after every
 * `every`th), focus after a break. → { logged: entry | null, next: phase }. The run is cleared; `start` the next.
 */
export function finish(s, now = Date.now(), { early = false } = {}) {
  const run = s.run; if (!run) return { logged: null, next: 'focus' };
  let logged = null;
  if (run.phase === 'focus') {
    const ran = early ? run.total - leftOf(run, now) : run.total; const min = Math.round(ran / 60000);
    if (min >= 1) { logged = { at: now, min, task: run.task ?? null }; s.log.push(logged); s.round = (s.round ?? 0) + 1; }
  }
  const next = run.phase !== 'focus' ? 'focus' : s.round > 0 && s.round % s.settings.every === 0 ? 'long' : 'short';
  s.run = null;
  return { logged, next };
}
/** A phase whose time ran out while the app was closed. → finish()'s answer, or null when it's still going. */
export function catchUp(s, now = Date.now()) { return s.run?.end && s.run.end <= now ? finish(s, s.run.end) : null; }

/** Minutes focused on a day. */
export const minutesOn = (log, day = dayKey()) => log.filter((x) => dayKey(x.at) === day).reduce((t, x) => t + x.min, 0);
/** Sessions on a day. */
export const sessionsOn = (log, day = dayKey()) => log.filter((x) => dayKey(x.at) === day).length;
/** The last 7 days, oldest first: [{ day, label, min }]. */
export function week(log, now = Date.now()) {
  const out = []; for (let i = 6; i >= 0; i--) { const t = now - i * DAY; const day = dayKey(t); out.push({ day, label: new Date(t).toLocaleDateString([], { weekday: 'narrow' }), min: minutesOn(log, day) }); }
  return out;
}
/** Days in a row with a focus session, up to today (today not yet done doesn't break it). */
export function streak(log, now = Date.now()) {
  const days = new Set(log.map((x) => dayKey(x.at))); let n = 0; let t = now;
  if (!days.has(dayKey(t))) t -= DAY;
  while (days.has(dayKey(t))) { n++; t -= DAY; }
  return n;
}
/** Minutes by task over the last `days` days, most first: [{ task (id | null), min }]. */
export function byTask(log, now = Date.now(), days = 7) {
  const cut = now - days * DAY; const m = new Map();
  for (const x of log) if (x.at >= cut) m.set(x.task ?? null, (m.get(x.task ?? null) ?? 0) + x.min);
  return [...m].map(([task, min]) => ({ task, min })).sort((a, b) => b.min - a.min);
}
/** "1 h 25 min", "40 min". */
export const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);
