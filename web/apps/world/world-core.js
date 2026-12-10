// World, its sums (no page, so it can be tested): answers matched to countries and capitals (any case, any accents,
// "St"/"Saint", "&"/"and", "The …", "Rep of …", and every other name a country goes by: UK, UAE, Ivory Coast…), the
// Trivia games (Countries, US state capitals, each continent's capitals), the timer and high scores, and your pins
// (a place, notes, photos, and its date: when it was added, or a date you give it).
import { COUNTRIES, US_CAPITALS } from './world-data.js';

export const KEY = 'cc.world';
export const SCORES_KEY = 'cc.world.scores';
export const GAME_MS = 15 * 60 * 1000;
export const CONTINENTS = ['Europe', 'Asia', 'Africa', 'North America', 'South America', 'Oceania'];

/** An answer made comparable: lower case, no accents or punctuation, "saint" for "st", "and" for "&", no "the". */
export function norm(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['\u2018\u2019`\u00b4\u02bb\u02bd.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte').replace(/\brep\b/g, 'republic').replace(/\bdem\b/g, 'democratic').replace(/\bis\b/g, 'islands')
    .replace(/^the /, '').replace(/\s+/g, ' ');
}
/** The names an answer can be: each normalized, and the same without "republic of the"/"of", etc. */
function variants(name) {
  const n = norm(name); const out = new Set([n]);
  out.add(n.replace(/\bof the\b/g, '').replace(/\s+/g, ' ').trim()); out.add(n.replace(/\bof\b/g, '').replace(/\s+/g, ' ').trim()); out.add(n.replace(/\band\b/g, '').replace(/\s+/g, ' ').trim());
  return [...out].filter(Boolean);
}
/** A matcher over `items` ([{ key, names: [] }]): answer → the key it names, or null. Exact names only (no guesses). */
export function matcher(items) {
  const map = new Map();
  for (const it of items) for (const nm of it.names) for (const v of variants(nm)) if (!map.has(v)) map.set(v, it.key);
  return (answer) => { for (const v of variants(answer)) { const k = map.get(v); if (k) return k; } return null; };
}

// ---- the games ----
/** A Trivia game: { id, name, kind: 'countries' | 'capitals', region ('world' | 'us' | a continent), items: [{ key, label, names, at?, id? }] }. */
export const US_STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
/** A country's flag, as the emoji the phone draws (two regional-indicator letters). */
export const flagOf = (iso2) => String.fromCodePoint(...[...iso2.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
/** Famous places for Landmarks: [name, lon, lat, iso2, emoji]. */
export const LANDMARKS = [
  ['Eiffel Tower', 2.2945, 48.8584, 'FR', '🗼'], ['Statue of Liberty', -74.0445, 40.6892, 'US', '🗽'], ['Great Wall of China (Badaling)', 116.0167, 40.3598, 'CN', '🧱'], ['Taj Mahal', 78.0421, 27.1751, 'IN', '🕌'],
  ['Colosseum', 12.4922, 41.8902, 'IT', '🏟️'], ['Machu Picchu', -72.545, -13.1631, 'PE', '⛰️'], ['Christ the Redeemer', -43.2105, -22.9519, 'BR', '✝️'], ['Petra', 35.4444, 30.3285, 'JO', '🏛️'],
  ['Chichén Itzá', -88.5678, 20.6843, 'MX', '🛕'], ['Sydney Opera House', 151.2153, -33.8568, 'AU', '🎭'], ['Pyramids of Giza', 31.1342, 29.9792, 'EG', '🔺'], ['Stonehenge', -1.8262, 51.1789, 'GB', '🪨'],
  ['Big Ben', -0.1246, 51.5007, 'GB', '🕰️'], ['Sagrada Família', 2.1744, 41.4036, 'ES', '⛪'], ['Acropolis of Athens', 23.7257, 37.9715, 'GR', '🏛️'], ['Angkor Wat', 103.867, 13.4125, 'KH', '🛕'],
  ['Mount Fuji', 138.7274, 35.3606, 'JP', '🗻'], ['Burj Khalifa', 55.2744, 25.1972, 'AE', '🏙️'], ['Leaning Tower of Pisa', 10.3966, 43.723, 'IT', '🗼'], ['Neuschwanstein Castle', 10.7498, 47.5576, 'DE', '🏰'],
  ['Brandenburg Gate', 13.3777, 52.5163, 'DE', '🚪'], ['Golden Gate Bridge', -122.4783, 37.8199, 'US', '🌉'], ['Grand Canyon', -112.1129, 36.1069, 'US', '🏜️'], ['Niagara Falls', -79.0742, 43.0799, 'CA', '💧'],
  ['CN Tower', -79.3871, 43.6426, 'CA', '🗼'], ['Kremlin and Red Square', 37.6208, 55.7539, 'RU', '🏰'], ["St. Basil's Cathedral", 37.6231, 55.7525, 'RU', '⛪'], ['Hagia Sophia', 28.98, 41.0086, 'TR', '🕌'],
  ['Cappadocia', 34.8286, 38.6431, 'TR', '🎈'], ['Alhambra', -3.5881, 37.1761, 'ES', '🏰'], ['Mont-Saint-Michel', -1.5115, 48.636, 'FR', '🏰'], ['Louvre', 2.3376, 48.8606, 'FR', '🖼️'],
  ['Victoria Falls', 25.8572, -17.9243, 'ZW', '💦'], ['Mount Kilimanjaro', 37.3556, -3.0674, 'TZ', '🏔️'], ['Table Mountain', 18.4039, -33.9628, 'ZA', '⛰️'], ['Sphinx of Giza', 31.1376, 29.9753, 'EG', '🦁'],
  ['Moai of Easter Island', -109.3497, -27.1127, 'CL', '🗿'], ['Iguazu Falls', -54.4367, -25.6953, 'AR', '💦'], ['Uluru', 131.0369, -25.3444, 'AU', '🪨'], ['Milford Sound', 167.926, -44.6414, 'NZ', '🏞️'],
  ['Forbidden City', 116.3972, 39.9169, 'CN', '🏯'], ['Terracotta Army', 109.2785, 34.3841, 'CN', '🗿'], ['Borobudur', 110.2038, -7.6079, 'ID', '🛕'], ['Marina Bay Sands', 103.8607, 1.2834, 'SG', '🏨'],
  ['Petronas Towers', 101.7117, 3.1579, 'MY', '🏙️'], ['Ha Long Bay', 107.0431, 20.9101, 'VN', '⛵'], ['Shwedagon Pagoda', 96.1495, 16.7984, 'MM', '🛕'], ['Mount Everest', 86.925, 27.9881, 'NP', '🏔️'],
  ['Sigiriya', 80.7597, 7.957, 'LK', '🪨'], ['Golden Temple', 74.8765, 31.62, 'IN', '🛕'], ['Gyeongbokgung Palace', 126.977, 37.5796, 'KR', '🏯'], ['Tokyo Tower', 139.7454, 35.6586, 'JP', '🗼'],
  ['Sheikh Zayed Grand Mosque', 54.4743, 24.4128, 'AE', '🕌'], ['Western Wall', 35.2342, 31.7767, 'IL', '🧱'], ['Persepolis', 52.8916, 29.9355, 'IR', '🏛️'], ['Atomium', 4.3416, 50.8949, 'BE', '⚛️'],
  ['Matterhorn', 7.6586, 45.9763, 'CH', '🏔️'], ['Charles Bridge', 14.4114, 50.0865, 'CZ', '🌉'], ['Hallgrímskirkja', -21.9266, 64.1417, 'IS', '⛪'], ['Cliffs of Moher', -9.4309, 52.9715, 'IE', '🌊'],
  ['Edinburgh Castle', -3.2008, 55.9486, 'GB', '🏰'], ['Little Mermaid', 12.5993, 55.6929, 'DK', '🧜'], ['Rijksmuseum', 4.8852, 52.36, 'NL', '🖼️'], ['Schönbrunn Palace', 16.3122, 48.1845, 'AT', '🏰'],
  ['Parliament of Budapest', 19.0457, 47.507, 'HU', '🏛️'], ['Belém Tower', -9.2159, 38.6916, 'PT', '🗼'], ['Dubrovnik Old Town', 18.1107, 42.6414, 'HR', '🏘️'], ['Santorini (Oia)', 25.3753, 36.4618, 'GR', '🏝️'],
  ['Mount Rushmore', -103.4591, 43.8791, 'US', '🗿'], ['Teotihuacan', -98.8441, 19.6925, 'MX', '🔺'], ['Panama Canal', -79.9188, 9.0801, 'PA', '🚢'], ['Galápagos Islands', -90.9656, -0.9538, 'EC', '🐢'],
  ['Salar de Uyuni', -67.4891, -20.1338, 'BO', '🧂'], ['Angel Falls', -62.5356, 5.9701, 'VE', '💧'], ['Hassan II Mosque', -7.6328, 33.6084, 'MA', '🕌'], ['Great Mosque of Djenné', -4.5555, 13.9053, 'ML', '🕌'],
];
export function game(id) {
  if (id === 'us-states') return { id, name: 'US states', kind: 'states', region: 'us', items: Object.entries(US_STATES).map(([code, name]) => ({ key: code, label: name, names: [name, ...(code === 'DC' ? [] : [])], state: code })) };
  if (id === 'flags') { const g = game('countries'); return { ...g, id, name: 'Flags of the world', kind: 'flags' }; }
  if (id === 'find') { const g = game('countries'); return { ...g, id, name: 'Find the country', kind: 'find', tap: true }; }
  if (id === 'landmarks') return { id, name: 'Landmarks', kind: 'landmarks', region: 'world', tap: true, items: LANDMARKS.map(([name, lon, lat, iso2, emoji]) => ({ key: name, label: name, names: [name], at: [lon, lat], iso2, emoji })) };
  if (id === 'countries') return { id, name: 'Countries of the world', kind: 'countries', region: 'world', items: COUNTRIES.filter((c) => c.id || c.iso2 === 'XK').map((c) => ({ key: c.iso2, label: c.name, names: c.names, id: c.id, iso2: c.iso2 })) };
  if (id === 'us-capitals') return { id, name: 'US state capitals', kind: 'capitals', region: 'us', items: US_CAPITALS.map((c) => ({ key: c.code, label: c.capital, names: capitalNames(c.capital), at: c.cap, state: c.code })) };
  const cont = CONTINENTS.find((c) => slug(c) === id.replace(/-capitals$/, ''));
  if (cont) return { id, name: `${cont} capitals`, kind: 'capitals', region: cont, items: COUNTRIES.filter((c) => c.continent === cont && c.capital && c.cap).map((c) => ({ key: c.iso2, label: c.capital, names: capitalNames(c.capital), at: c.cap, country: c.name, iso2: c.iso2 })) };
  return null;
}
export const slug = (s) => norm(s).replace(/ /g, '-');
export const GAMES = ['countries', 'flags', 'find', 'us-states', 'us-capitals', ...CONTINENTS.map((c) => `${slug(c)}-capitals`), 'landmarks'];
/** Other ways capitals are written. */
const CAPITAL_EXTRA = { 'Saint Paul': ['st paul'], 'Washington, D.C.': ['washington', 'washington dc', 'dc'], 'Kyiv': ['kiev'], 'New Delhi': ['delhi'], 'Mexico City': ['ciudad de mexico', 'cdmx'], 'City of Victoria': ['victoria'], 'Brasília': ['brasilia'], 'Bogotá': ['bogota'], 'Sanaʽa': ['sanaa', 'sana a'], "Sana'a": ['sanaa'], 'Nur-Sultan': ['astana'], 'Astana': ['nur sultan'], 'Naypyidaw': ['nay pyi taw', 'naypyitaw'], 'Yaoundé': ['yaounde'], 'Lomé': ['lome'], 'Asunción': ['asuncion'], 'Reykjavik': ['reykjavik'], 'Chișinău': ['chisinau'], 'Malé': ['male'], 'Nukuʻalofa': ['nukualofa', 'nuku alofa'], 'Andorra la Vella': ['andorra'], 'Vatican City': ['vatican'], 'Kuwait City': ['kuwait'], 'Panama City': ['panama'], 'Guatemala City': ['guatemala'], 'San Marino': ['san marino'], 'Luxembourg': ['luxembourg city'], 'Singapore': ['singapore'], 'Monaco': ['monaco'] };
export function capitalNames(cap) { return [cap, ...(CAPITAL_EXTRA[cap] ?? [])]; }

/** A game in play: answers checked, found counted; done when all are found or time's up. */
export function play(g, now = Date.now()) {
  const match = matcher(g.items); const found = new Set(); let ended = 0;
  return {
    game: g, startedAt: now, found,
    /** An answer: → { item } for a new one found, { again: item } if found already, or null. */
    answer(text) { const key = match(text); if (!key) return null; const item = g.items.find((i) => i.key === key); if (found.has(key)) return { again: item }; found.add(key); return { item }; },
    left(t = Date.now()) { return Math.max(0, GAME_MS - (t - now)); },
    get done() { return !!ended || found.size === g.items.length; },
    end(t = Date.now()) { ended ||= t; return { score: found.size, total: g.items.length, ms: Math.min(GAME_MS, ended - now), at: ended }; },
  };
}
/**
 * A game played by tapping the map (Find the country, Landmarks): one asked at a time, in a shuffled order. A tap on
 * the right country finds it; three wrong and it's shown (missed) and the next is asked. `rand`: for tests.
 */
export function tapPlay(g, now = Date.now(), rand = Math.random) {
  const order = g.items.map((i) => i).sort(() => rand() - 0.5); const found = new Set(); const missed = new Set(); let at = 0; let tries = 0; let ended = 0;
  return {
    game: g, startedAt: now, found, missed,
    get current() { return order[at] ?? null; }, get tries() { return tries; }, get index() { return at; },
    /** A tap on a country (its iso2): → { right, item } | { wrong, tries, item, revealed } (revealed: three wrong, the next asked). */
    guess(iso2) {
      const item = order[at]; if (!item || ended) return null;
      if (iso2 && iso2 === item.iso2) { found.add(item.key); at++; tries = 0; return { right: true, item }; }
      tries++; if (tries < 3) return { wrong: true, tries, item };
      missed.add(item.key); at++; tries = 0; return { wrong: true, tries: 3, item, revealed: true };
    },
    /** Skip this one (counted missed). */
    skip() { const item = order[at]; if (item) { missed.add(item.key); at++; tries = 0; } return item; },
    left(t = Date.now()) { return Math.max(0, GAME_MS - (t - now)); },
    get done() { return !!ended || at >= order.length; },
    end(t = Date.now()) { ended ||= t; return { score: found.size, total: g.items.length, ms: Math.min(GAME_MS, ended - now), at: ended }; },
  };
}
/** Minutes and seconds: "14:05". */
export const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** A result kept, best first (more found, then faster); the ten best of each game. → { scores, best, isBest }. */
export function record(all, gameId, result) {
  const list = [...(all?.[gameId] ?? []), result].sort((a, b) => b.score - a.score || a.ms - b.ms).slice(0, 10);
  return { scores: { ...(all ?? {}), [gameId]: list }, best: list[0], isBest: list[0] === result };
}

// ---- pins ----
/** A pin: { id, name, lon, lat, notes, photos: [photo ids], addedAt, date (a day you give it, or null) }. */
export function newPin({ name = '', lon, lat }, now = Date.now()) {
  return { id: `p${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: String(name).trim() || 'Pinned place', lon, lat, notes: '', photos: [], addedAt: now, date: null };
}
/** A pin's date: the one you gave it, else when it (or its first photo) was added. → ms. */
export const pinDate = (p) => (p.date ? Date.parse(`${p.date}T12:00:00`) : p.addedAt);
export const loadWorld = (raw) => (raw && Array.isArray(raw.pins) ? raw : { pins: [] });

// ---- Wikipedia (free, no key, CORS with origin=*) ----
export const wiki = {
  search: (q) => `https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=3&format=json&origin=*&srsearch=${encodeURIComponent(q)}`,
  summary: (title) => `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(String(title).replace(/ /g, '_'))}`,
};
