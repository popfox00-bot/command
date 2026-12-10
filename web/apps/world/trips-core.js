// Travel → 🧳 Trips: a trip's rules, apart from the screen. A trip: a name, its dates, its stops in order (each a
// place on the map, with a day and notes), a packing list to tick off, and notes. Kept with your pins (cc.world).

const DAY = 86400000;
const id = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const at = (d) => (d ? Date.parse(`${d}T12:00:00`) : NaN);

/** A new trip (dates as "YYYY-MM-DD", or empty). */
export const newTrip = ({ name = 'New trip', start = '', end = '' } = {}, now = Date.now()) => ({ id: id(), name, start, end, stops: [], packing: [], notes: '', added: now, edited: now });
/** A stop: a place on the map. */
export const newStop = ({ name = '', lon, lat, date = '' }) => ({ id: id(), name, lon, lat, date, notes: '' });
/** A packing-list item. */
export const newItem = (text) => ({ id: id(), text: String(text).trim().slice(0, 80), done: false });
/** The usual things to pack, to start a list with. */
export const BASICS = ['ID / passport', 'Phone charger', 'Wallet & cards', 'Toothbrush & toothpaste', 'Medications', 'Clothes', 'Pajamas', 'Toiletries', 'Sunglasses', 'Headphones'];
/** Items added to a list, none twice (by their words). → the list. */
export function addItems(list, texts) {
  const have = new Set(list.map((x) => x.text.toLowerCase()));
  return [...list, ...texts.map((t) => String(t).trim()).filter((t) => t && !have.has(t.toLowerCase()) && have.add(t.toLowerCase())).map(newItem)];
}

/** How many days it lasts (both ends counted), or 0 without dates. */
export function tripDays(t) { const a = at(t.start); const b = at(t.end || t.start); return Number.isFinite(a) && Number.isFinite(b) && b >= a ? Math.round((b - a) / DAY) + 1 : 0; }
/**
 * Where a trip is now: { kind: 'upcoming' | 'now' | 'past' | 'undated', text }: "In 12 days", "Tomorrow", "Day 3 of 7",
 * "Ended Mar 4".
 */
export function tripStatus(t, now = Date.now()) {
  const a = at(t.start); if (!Number.isFinite(a)) return { kind: 'undated', text: 'No dates yet' };
  const b = at(t.end || t.start); const today = at(new Date(now).toLocaleDateString('en-CA'));
  if (today < a) { const n = Math.round((a - today) / DAY); return { kind: 'upcoming', text: n === 1 ? 'Tomorrow' : `In ${n} days` }; }
  if (today <= b) return { kind: 'now', text: `Day ${Math.round((today - a) / DAY) + 1} of ${tripDays(t)}` };
  return { kind: 'past', text: `Ended ${new Date(b).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}` };
}
/** Trips in order: going on now, then coming up (soonest first), then undated, then past (latest first). */
export function sortTrips(list, now = Date.now()) {
  const rank = { now: 0, upcoming: 1, undated: 2, past: 3 };
  return [...list].sort((x, y) => { const a = tripStatus(x, now).kind; const b = tripStatus(y, now).kind; if (a !== b) return rank[a] - rank[b];
    const sx = at(x.start) || 0; const sy = at(y.start) || 0; return a === 'past' ? sy - sx : a === 'undated' ? y.added - x.added : sx - sy; });
}
/** Packing: { done, total }. */
export const packed = (t) => ({ done: t.packing.filter((x) => x.done).length, total: t.packing.length });
/** A stop moved by `by` (−1 up, +1 down) in its trip. → the stops. */
export function moveStop(stops, stopId, by) {
  const i = stops.findIndex((s) => s.id === stopId); const j = i + by; if (i < 0 || j < 0 || j >= stops.length) return stops;
  const out = [...stops]; [out[i], out[j]] = [out[j], out[i]]; return out;
}
/** The trip's way on the map: its stops' places in order ([lon, lat] each). */
export const routeOf = (t) => t.stops.filter((s) => Number.isFinite(s.lon) && Number.isFinite(s.lat)).map((s) => [s.lon, s.lat]);
/** Kilometres along its stops, straight from one to the next. */
export function tripKm(t) {
  const r = routeOf(t); let km = 0; const rad = Math.PI / 180;
  for (let i = 1; i < r.length; i++) { const [a, b] = [r[i - 1], r[i]]; const h = Math.sin((b[1] - a[1]) * rad / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2; km += 2 * 6371 * Math.asin(Math.sqrt(h)); }
  return Math.round(km);
}
/** Trips from two devices made one: each trip's newer copy, less any removed on either. */
export function mergeTrips(mine = [], theirs = [], removed = []) {
  const by = new Map();
  for (const t of [...mine, ...theirs]) { const had = by.get(t.id); if (!had || (t.edited ?? 0) > (had.edited ?? 0)) by.set(t.id, t); }
  return [...by.values()].filter((t) => !removed.includes(t.id));
}

// ---- a trip brought into the other apps: Calendar, Checklists, Budget (each kept linked: `t.links`) ----
/** The trip as a Calendar event: all day from its start, each day until its end; its stops in the notes. */
export function tripEvent(t, id) {
  const days = tripDays(t); const stops = t.stops.map((s, i) => `${i + 1}. ${s.name}${s.date ? ` (${s.date})` : ''}`);
  return { id, title: `✈️ ${t.name}`, date: t.start, allDay: true, start: '', end: '', location: t.stops[0]?.name ?? '', notes: [`Trip from Travel${days ? `, ${days} day${days === 1 ? '' : 's'}` : ''}.`, ...stops].join('\n'), repeat: days > 1 ? 'daily' : 'none', until: days > 1 ? t.end : '', trip: t.id };
}
/** The trip's packing list as a checklist (ticks kept by item). */
export function tripChecklist(t, had = null, now = Date.now()) {
  const done = new Map((had?.items ?? []).map((x) => [x.text.toLowerCase(), x.done]));
  return { id: had?.id ?? `l${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, icon: '🧳', name: `Packing: ${t.name}`, items: t.packing.map((x, i) => ({ id: had?.items?.[i]?.id ?? `i${now.toString(36)}${i}`, text: x.text, done: x.done || !!done.get(x.text.toLowerCase()) })), added: had?.added ?? now, edited: now, trip: t.id };
}
/** The trip's Budget category id. */
export const tripCatId = (t) => `trip-${t.id}`;
/** Where to look for events on the trip: its first stop's place, and its dates. */
export const tripEventsQuery = (t) => ({ city: (t.stops[0]?.name ?? '').split(',')[0].trim(), from: t.start, to: t.end || t.start });
