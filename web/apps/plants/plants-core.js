// Plants' rules, apart from the screen: when each is next due for water (its last watering + every N days), how
// that's said ("Water today", "2 days overdue", "In 3 days"), the order (most overdue first), and its reminders.

const DAY = 86400000;
const startOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** A new plant. */
export const newPlant = ({ name = 'New plant', where = '', every = 7 } = {}, now = Date.now()) => ({ id: `p${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, where, every, last: now, log: [{ at: now, what: 'water' }], notes: '', added: now, edited: now });
/** When it's next due (the start of that day). */
export const dueAt = (p) => startOf(p.last + Math.max(1, p.every) * DAY);
/** Days until it's due (0 today, negative overdue). */
export const daysLeft = (p, now = Date.now()) => Math.round((dueAt(p) - startOf(now)) / DAY);
/** How it's said: { text, kind: 'over' | 'today' | 'soon' | 'ok' }. */
export function dueText(p, now = Date.now()) {
  const n = daysLeft(p, now);
  if (n < 0) return { text: `${-n} day${n === -1 ? '' : 's'} overdue`, kind: 'over' };
  if (n === 0) return { text: 'Water today', kind: 'today' };
  if (n === 1) return { text: 'Tomorrow', kind: 'soon' };
  return { text: `In ${n} days`, kind: 'ok' };
}
/** Most in need first, then by name. */
export const byNeed = (list, now = Date.now()) => [...list].sort((a, b) => daysLeft(a, now) - daysLeft(b, now) || a.name.localeCompare(b.name));
/** Watered (or fed, repotted…) now: its log, and its last watering. */
export function careFor(p, what = 'water', now = Date.now()) { p.log = [{ at: now, what }, ...(p.log ?? [])].slice(0, 200); if (what === 'water') p.last = now; p.edited = now; return p; }
/** What each care button says. */
export const ACTIONS = { water: '💧 Water', feed: '🧪 Feed', repot: '🪴 Repot', prune: '✂️ Prune', mist: '🌫 Mist' };
export const CARE = { water: '💧 Watered', feed: '🧪 Fed', repot: '🪴 Repotted', prune: '✂️ Pruned', mist: '🌫 Misted' };
/** Reminders for lib/reminders.js: one a plant, at 9 in the morning of the day it's due. */
export const plantReminders = (data) => (data?.plants ?? []).map((p) => { const d = new Date(dueAt(p)); d.setHours(9, 0, 0, 0); return { id: `plants:${p.id}:${dueAt(p)}`, at: d.getTime(), title: `🪴 Water ${p.name}`, body: `${p.where ? `${p.where} · ` : ''}every ${p.every} day${p.every === 1 ? '' : 's'}`, url: '#/plants' }; });
