// Fun Facts' rules, apart from the screen: the deck (every card from data/, each with a stable id from its words), the
// categories, the order (as written, or shuffled with a seed so a shuffle stays put until you shuffle again), the
// filter (categories, or favourites) and where you are in it.
import { animals, space, body } from './data/facts-a.js';
import { science, history, food } from './data/facts-b.js';
import { words, earth, ocean, tech } from './data/facts-c.js';
import { sports, music, prehistory, numbers, movies } from './data/facts-d.js';
import { STATES, usa, elements, world, everyday } from './data/facts-e.js';
import { geography } from './data/countries.js';

/** The categories: [id, name, icon (lib/icons.js), colour]. */
export const CATEGORIES = [
  ['animals', 'Animals', 'paw-print', '#ea580c'], ['space', 'Space', 'rocket', '#4338ca'], ['body', 'Human Body', 'heart-pulse', '#e11d48'],
  ['science', 'Science', 'flask-conical', '#0891b2'], ['history', 'History', 'landmark', '#a16207'], ['food', 'Food', 'cookie', '#d97706'],
  ['words', 'Words', 'book-a', '#7c3aed'], ['earth', 'Earth & Nature', 'mountain', '#15803d'], ['ocean', 'Ocean', 'waves', '#0369a1'],
  ['tech', 'Technology', 'cpu', '#475569'], ['sports', 'Sports', 'trophy', '#16a34a'], ['music', 'Music & Art', 'palette', '#db2777'],
  ['prehistory', 'Dinosaurs & Prehistory', 'bone', '#78716c'], ['numbers', 'Numbers', 'sigma', '#0d9488'], ['movies', 'Movies & Books', 'clapperboard', '#9333ea'], ['everyday', 'Everyday Things', 'lightbulb', '#ca8a04'],
  ['countries', 'Countries', 'globe', '#2563eb'], ['usa', 'USA', 'flag', '#b91c1c'], ['elements', 'Elements', 'atom', '#0f766e'],
];
export const catOf = (id) => CATEGORIES.find((c) => c[0] === id);

/** A short stable id from a card's words (FNV-1a, base 36), so favourites survive new cards being added. */
export function cardId(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
const lines = (s) => String(s).split('\n').map((l) => l.trim()).filter(Boolean);
const ord = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** The 50 states' table as cards: each one's nickname, and when it joined. */
export function stateCards(table = STATES) {
  return lines(table).flatMap((l) => {
    const [st, nick, year, n] = l.split('|'); const k = Number(n);
    const the = /^(Old Dominion|Land of Enchantment)$/.test(nick) ? nick : `the ${nick}`;
    return [`${st} is nicknamed ${the}.`, k <= 13 ? `${st} was the ${ord(k)} state to ratify the US Constitution, in ${year}.` : `${st} became the ${ord(k)} US state in ${year}.`];
  });
}

let cache = null;
/** Every card: [{ id, c (category), t (text), flag? }], no two alike. */
export function deck() {
  if (cache) return cache;
  const out = []; const seen = new Set();
  const push = (c, t, extra = {}) => { const key = t.toLowerCase().replace(/[^a-z0-9]+/g, ''); if (seen.has(key)) return; seen.add(key); out.push({ id: cardId(t), c, t, ...extra }); };
  for (const [c, text] of [['animals', animals], ['space', space], ['body', body], ['science', science], ['history', history], ['food', food], ['words', words], ['earth', earth], ['ocean', ocean], ['tech', tech], ['sports', sports], ['music', music], ['prehistory', prehistory], ['numbers', numbers], ['movies', movies], ['usa', usa], ['elements', elements], ['countries', world], ['everyday', everyday]]) for (const t of lines(text)) push(c, t);
  for (const t of stateCards()) push('usa', t);
  for (const g of geography) push('countries', g.t, { flag: g.flag });
  cache = out; return out;
}
/** How many cards in each category: Map(id → n). */
export const counts = (cards = deck()) => cards.reduce((m, x) => m.set(x.c, (m.get(x.c) ?? 0) + 1), new Map());

/** A random-number generator from a seed (mulberry32), for a shuffle that stays the same until you shuffle again. */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** The cards to swipe through: in `cats` (all when empty) or the favourites, as written or shuffled by `seed`. */
export function view(cards, { cats = [], favs = null, shuffle = false, seed = 1 } = {}) {
  let list = favs ? cards.filter((x) => favs.includes(x.id)) : cats.length ? cards.filter((x) => cats.includes(x.c)) : [...cards];
  if (favs && !shuffle) list.sort((a, b) => favs.indexOf(a.id) - favs.indexOf(b.id));
  if (shuffle) { const r = rng(seed); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } }
  return list;
}
/** Where you were in a view (by the card you were on), else the start. */
export const indexOf = (list, id) => Math.max(0, list.findIndex((x) => x.id === id));
/** A favourite added or taken away (newest first). */
export const toggleFav = (favs, id) => (favs.includes(id) ? favs.filter((x) => x !== id) : [id, ...favs]);
/** The state kept, made whole. */
export function loadState(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return { favs: Array.isArray(s.favs) ? s.favs.filter((x) => typeof x === 'string') : [], cats: Array.isArray(s.cats) ? s.cats.filter((c) => catOf(c)) : [], shuffle: s.shuffle !== false, seed: Number(s.seed) || Math.floor(Math.random() * 2 ** 31), at: typeof s.at === 'string' ? s.at : null, mode: s.mode === 'favs' ? 'favs' : 'all', seen: Number(s.seen) || 0 };
}
