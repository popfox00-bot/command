// The GTA app's rules, apart from the screen (so they can be tested): the map data unpacked, which places are buildings
// you can go into and which are things to do or pick up, search, filters, and what you've done in each of Story mode
// and Free roam.

export const KEY = 'cc.gta';
export const MODES = [['story', 'Story mode'], ['free', 'Free roam']];
/** Kinds of place that are buildings you can go into (shops, food, bars and clubs, hotels, safehouses…). */
export const ENTERABLE = new Set(['safehouse', 'shop', 'food', 'hotel', 'civic', 'bank', 'store', 'arcade', 'leisure', 'fence']);
/** Whether a place is one you go into ('enter') or one you do or pick up ('interact'). */
export const accessOf = (kind) => (ENTERABLE.has(kind) ? 'enter' : 'interact');

/** A place from its packed row: { id, kind, x, y, name, type, area, about }. */
export const placeOf = ([id, kind, x, y, name, type, area, about]) => ({ id, kind, x, y, name, type, area, about });

/** A packed ring or line ([x×10, y×10, …]) as points in map units. */
export function unpack(flat) { const out = new Array(flat.length / 2); for (let i = 0; i < flat.length; i += 2) out[i / 2] = [flat[i] / 10, flat[i + 1] / 10]; return out; }

/** What's kept: { mode, kinds (shown; null: all), access ('all' | 'enter' | 'interact'), hideDone, done: { story, free }, mine: { story, free } }. */
export function loadState(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const pins = (v) => (Array.isArray(v) ? v.filter((p) => p && typeof p.id === 'string' && Number.isFinite(p.x) && Number.isFinite(p.y)).map((p) => ({ id: p.id, x: p.x, y: p.y, name: String(p.name ?? 'My marker'), note: String(p.note ?? ''), at: Number(p.at) || 0 })) : []);
  return {
    mode: s.mode === 'free' ? 'free' : 'story',
    kinds: Array.isArray(s.kinds) ? s.kinds.filter((k) => typeof k === 'string') : null,
    access: ['enter', 'interact'].includes(s.access) ? s.access : 'all',
    hideDone: !!s.hideDone,
    done: { story: ids(s.done?.story), free: ids(s.done?.free) },
    mine: { story: pins(s.mine?.story), free: pins(s.mine?.free) },
  };
}

const fold = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Whether a place is shown with these filters (`done`: a Set of the ids done in this mode). */
export function shown(p, st, done) {
  if (st.kinds && !st.kinds.includes(p.kind)) return false;
  if (st.access !== 'all' && accessOf(p.kind) !== st.access) return false;
  if (st.hideDone && done?.has(p.id)) return false;
  return true;
}
/** Places matching a search: every word found in its name, type, area or kind name; the name's matches first. */
export function search(places, q, kindName = (k) => k, limit = 60) {
  const words = fold(q).split(' ').filter(Boolean); if (!words.length) return [];
  const out = [];
  for (const p of places) {
    const name = fold(p.name); const rest = `${fold(p.type)} ${fold(p.area)} ${fold(kindName(p.kind))}`;
    if (!words.every((w) => name.includes(w) || rest.includes(w))) continue;
    const score = (name.startsWith(words[0]) ? 0 : name.includes(words[0]) ? 1 : 2);
    out.push([score, p]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, limit).map((x) => x[1]);
}
/** How many of each kind there are, and how many done in this mode: { kind: [total, done] }. */
export function counts(places, done) { const c = {}; for (const p of places) { const v = (c[p.kind] ??= [0, 0]); v[0]++; if (done?.has(p.id)) v[1]++; } return c; }
