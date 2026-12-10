// Law School, its sums (no page, so it can be tested): the map projection (Albers USA, as the state shapes in
// us-states.js are drawn: lower 48, Alaska and Hawaii insets, scale 1300 in a 975 × 610 view), the schools you add
// with their status, and what Wikipedia says about a school (its summary, picture, place on the map and website).

export const KEY = 'cc.lawschool';
export const BACKUP_KEY = 'cc.lawschool.v1-backup'; // (the data as it was before the first upgrade, kept untouched)
export const SCHEMA = 2;
// [id, label, colour (white text on it at 4.5:1 or more), glyph (so a status never rests on colour alone)]
export const STATUSES = [
  ['not-submitted', 'Not Submitted', '#57534e', '○'], ['submitted', 'Submitted', '#4b5563', '↗'], ['complete', 'Complete', '#0e7490', '✓'],
  ['review', 'Under Review', '#1d4ed8', '…'], ['interview', 'Interview', '#6d28d9', '☎'], ['waitlist', 'Waitlisted', '#b45309', '⏸'],
  ['admitted', 'Admitted', '#15803d', '★'], ['denied', 'Denied', '#b91c1c', '✕'], ['withdrawn', 'Withdrawn', '#44403c', '⊘'],
];
export const statusOf = (id) => STATUSES.find((s) => s[0] === id) ?? STATUSES[1];
// (The first version's four: what each is now. Applied on every load, so data from a device still on the old version,
// synced over, comes in right too.)
const OLD_STATUS = { pending: 'submitted', accepted: 'admitted', waitlist: 'waitlist', denied: 'denied' };
/** Decisions in (a result), still out (applied, waiting), or neither (not sent, withdrawn). */
export const DECIDED = ['admitted', 'waitlist', 'denied'];
export const WAITING = ['submitted', 'complete', 'review', 'interview'];

// ---- Albers USA (d3-geo's geoAlbersUsa, scale 1300, translate [487.5, 305]) ----
const RAD = Math.PI / 180;
function conic(rotate, center, parallels, k, tx, ty) {
  const s0 = Math.sin(parallels[0] * RAD); const n = (s0 + Math.sin(parallels[1] * RAD)) / 2; const c = 1 + s0 * (2 * n - s0); const r0 = Math.sqrt(c) / n;
  const raw = (l, p) => { const r = Math.sqrt(c - 2 * n * Math.sin(p)) / n; return [r * Math.sin(l * n), r0 - r * Math.cos(l * n)]; };
  const wrap = (l) => { let x = l; while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return x; };
  const [cx, cy] = raw(center[0] * RAD, center[1] * RAD);
  return (lon, lat) => { const [x, y] = raw(wrap((lon + rotate) * RAD), lat * RAD); return [tx + k * (x - cx), ty - k * (y - cy)]; };
}
const K = 1300; const TX = 487.5; const TY = 305;
const lower48 = conic(96, [-0.6, 38.7], [29.5, 45.5], K, TX, TY);
const alaska = conic(154, [-2, 58.5], [55, 65], K * 0.35, TX - 0.307 * K, TY + 0.201 * K);
const hawaii = conic(157, [-3, 19.9], [8, 18], K, TX - 0.205 * K, TY + 0.212 * K);
/** A place (longitude, latitude) on the map: [x, y] in the 975 × 610 view. */
export function project(lon, lat) {
  if (lat > 50 && lon < -129) return alaska(lon, lat);
  if (lat < 24 && lon < -150) return hawaii(lon, lat);
  return lower48(lon, lat);
}

// ---- schools ----
/** A school you add: { id, name, state, lon, lat, status, notes, wiki, website, image, stats }. */
export function newSchool({ name, state }, id = `s${Date.now().toString(36)}`) {
  return { id, name: String(name).trim(), state, lon: null, lat: null, status: 'submitted', notes: '', wiki: null, website: '', image: '', stats: { accept: '', lsat25: '', lsat50: '', lsat75: '', gpa25: '', gpa50: '', gpa75: '' }, deadlines: [], ...SCHOOL_FIELDS };
}
// (Added in schema 2: the decision's date, the scholarship (a year), what it would cost you, IP and tech programs.)
const SCHOOL_FIELDS = { decisionDate: '', scholarship: '', netCost: '', programNotes: '' };
// (Dates for the dashboard that aren't one school's: FAFSA, an LSAT retake once you log one.)
// VERIFY: March 1 is a common school priority date for financial aid, not the federal FAFSA deadline: check each school.
export const DEFAULT_KEY_DATES = [{ id: 'fafsa', label: 'FAFSA (typical school priority date: check each school)', date: '2027-03-01' }];

/**
 * The tracker's data, whatever version it was saved in, as the current one: { schemaVersion, schools, keyDates }.
 * Nothing is dropped: every field a school had is kept; old statuses are renamed; new fields start empty. Safe to run
 * on data that's already current (it changes nothing then).
 */
export function migrate(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const schools = (Array.isArray(src.schools) ? src.schools : []).filter((x) => x && typeof x === 'object').map((x) => {
    const sc = { ...SCHOOL_FIELDS, ...x };
    sc.status = OLD_STATUS[x.status] ?? (STATUSES.some((t) => t[0] === x.status) ? x.status : 'submitted');
    sc.deadlines = Array.isArray(x.deadlines) ? x.deadlines : [];
    return sc;
  });
  const keyDates = Array.isArray(src.keyDates) ? src.keyDates : (src.schemaVersion >= 2 ? [] : DEFAULT_KEY_DATES.map((d) => ({ ...d })));
  return { ...src, schemaVersion: SCHEMA, schools, keyDates };
}
/** Whether stored data needs upgrading (and its first-version copy keeping). */
export const needsMigration = (raw) => !!raw && typeof raw === 'object' && (raw.schemaVersion ?? 1) < SCHEMA;
export const loadSchools = (raw) => migrate(raw);
/**
 * The tracker's data from `store` (lib/dom.js's), upgraded if it was saved by an older version: the old copy kept once,
 * under BACKUP_KEY, before the upgrade is written back.
 */
export function loadTracker(store) {
  const raw = store.json(KEY, null);
  if (needsMigration(raw)) { if (store.get(BACKUP_KEY) == null) store.set(BACKUP_KEY, JSON.stringify(raw)); store.set(KEY, JSON.stringify(migrate(raw))); }
  return migrate(raw);
}
/** A count of each status: { 'not-submitted': n, submitted: n, … }. */
export const tally = (schools) => Object.fromEntries(STATUSES.map(([id]) => [id, schools.filter((s) => statusOf(s.status)[0] === id).length]));

// ---- the dashboard ----
/** Decisions received (admitted, waitlisted, denied) and still pending (applied, no decision yet). */
export function decisions(schools) {
  return { received: schools.filter((s) => DECIDED.includes(s.status)).length, pending: schools.filter((s) => WAITING.includes(s.status)).length };
}
/** A school's seat deposit deadline (its earliest "Seat deposit" deadline), or ''. */
export const depositOf = (sc) => [...(sc.deadlines ?? [])].filter((d) => /deposit/i.test(d.label)).sort((a, b) => a.date.localeCompare(b.date))[0]?.date ?? '';
/** Set (or clear, with '') a school's seat deposit deadline: its "Seat deposit" deadline changed, added or removed. */
export function setDeposit(sc, date) {
  const list = sc.deadlines ?? (sc.deadlines = []); const i = list.findIndex((d) => d.label === 'Seat deposit');
  if (!date) { if (i >= 0) list.splice(i, 1); return sc; }
  if (i >= 0) list[i] = { ...list[i], date }; else list.push({ id: `d${Date.now().toString(36)}`, label: 'Seat deposit', date });
  return sc;
}
/**
 * What's coming up, soonest first, from `today` ('YYYY-MM-DD') on: each school's deadlines (not a withdrawn or denied
 * school's) and the key dates. → [{ date, label, school (its name, or '') , id }].
 */
export function upcoming(data, today) {
  const out = [];
  for (const sc of data.schools ?? []) { if (['withdrawn', 'denied'].includes(sc.status)) continue; for (const d of sc.deadlines ?? []) if (d.date >= today) out.push({ id: `${sc.id}:${d.id}`, date: d.date, label: d.label, school: sc.name }); }
  for (const d of data.keyDates ?? []) if (d.date && d.date >= today) out.push({ id: `key:${d.id}`, date: d.date, label: d.label, school: '' });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
}
const num = (v) => { const n = Number(String(v ?? '').replace(/[$,\s]/g, '')); return String(v ?? '').trim() && Number.isFinite(n) ? n : null; };
/**
 * The admitted schools side by side: [{ school, scholarship, netCost, tuition, place, programNotes }], the biggest
 * scholarship first. Tuition from its ABA 509 numbers (`abaFor(school)`), the rest as you entered it.
 */
export function compare(schools, abaFor = () => null) {
  return schools.filter((s) => s.status === 'admitted').map((s) => { const a = abaFor(s); return { school: s, scholarship: num(s.scholarship), netCost: num(s.netCost), tuition: a ? { in: a.tuition, out: a.tuitionOut } : null, place: a ? `${a.city}, ${s.state}` : s.state, programNotes: s.programNotes ?? '' }; })
    .sort((x, y) => (y.scholarship ?? -1) - (x.scholarship ?? -1) || x.school.name.localeCompare(y.school.name));
}
/** Where to look up a school's official numbers (its ABA Standard 509 disclosure). */
export const disclosureSearch = (name) => `https://www.google.com/search?q=${encodeURIComponent(`${name} ABA 509 required disclosure`)}`;

// ---- Wikipedia and Wikidata (free, no key, CORS with origin=*) ----
export const wikiUrls = {
  search: (q) => `https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=5&format=json&origin=*&srsearch=${encodeURIComponent(q)}`,
  summary: (title) => `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  entity: (qid) => `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(qid)}.json`,
};
/** The best article title from a search: one naming a law school first. */
export function bestTitle(json) {
  const hits = json?.query?.search ?? []; return (hits.find((h) => /law|school of law|college of law/i.test(h.title)) ?? hits[0])?.title ?? null;
}
/** What a summary gives: { title, extract, url, lon, lat, image (a thumbnail's address), qid }. */
export function fromSummary(j) {
  return { title: j?.title ?? '', extract: j?.extract ?? '', url: j?.content_urls?.desktop?.page ?? '', lon: j?.coordinates?.lon ?? null, lat: j?.coordinates?.lat ?? null, image: j?.thumbnail?.source ?? j?.originalimage?.source ?? '', qid: j?.wikibase_item ?? '' };
}
/** A Wikidata entity's official website (P856) and coordinates (P625), if it has them. */
export function fromEntity(j, qid) {
  const e = j?.entities?.[qid]; const site = e?.claims?.P856?.[0]?.mainsnak?.datavalue?.value ?? ''; const c = e?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
  return { website: typeof site === 'string' ? site : '', lon: c?.longitude ?? null, lat: c?.latitude ?? null };
}

// ---- a school's ABA 509 numbers: which of the 196 ABA-approved schools it is ----
const STOP = new Set(['law', 'school', 'college', 'of', 'the', 'university', 'center', 'and', 'at', 'in', 'univ', 'u', 'sch', 'colleges']);
// (What people call them: the ABA school's id.)
const NICK = { ucla: 'california-los-angeles', usc: 'southern-california', nyu: 'new-york-university', uva: 'virginia', upenn: 'pennsylvania', penn: 'pennsylvania', gw: 'george-washington-university', gwu: 'george-washington-university', bu: 'boston-university', bc: 'boston-college', byu: 'brigham-young-university', lsu: 'louisiana-state-university', smu: 'southern-methodist-university', unc: 'north-carolina', unlv: 'nevada-las-vegas', asu: 'arizona-state-university', fsu: 'florida-state-university', fiu: 'florida-international-university', uga: 'georgia', uf: 'florida', ut: 'texas', uw: 'washington', uiuc: 'illinois', cuny: 'city-new-york', 'w&m': 'william-mary', wm: 'william-mary', wustl: 'washington-university-st-louis', washu: 'washington-university-st-louis', osu: 'the-ohio-state-university', ou: 'oklahoma', uci: 'california-irvine', ucd: 'california-davis', 'uc davis': 'california-davis', 'uc irvine': 'california-irvine', 'uc berkeley': 'california-berkeley', berkeley: 'california-berkeley', 'uc law sf': 'california-san-francisco', hastings: 'california-san-francisco', cardozo: 'cardozo-yeshiva-university', 'chicago-kent': 'chicago-kent-illinois-institute-of-technology', 'case western': 'case-western-reserve-university', 'w&l': 'washington-and-lee-university', wlu: 'washington-and-lee-university', 'notre dame': 'notre-dame', umich: 'michigan', umn: 'minnesota', uconn: 'connecticut', umd: 'maryland', pitt: 'pittsburgh', uh: 'houston', ku: 'kansas', uk: 'kentucky', cu: 'colorado', du: 'denver' };
const words = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
/**
 * The ABA school a school you added is (`schools`: aba509.js's list): in its state, the one whose name shares the most
 * words with what you typed, its Wikipedia title and summary's first lines, or whose initials you typed ("CU", "DU").
 * The one school of its state when there's only one. → the school, or null when it can't tell.
 */
export function abaMatch(sc, schools) {
  if (sc.aba === 'none') return null;
  if (sc.aba) return schools.find((s) => s.id === sc.aba) ?? null;
  const here = schools.filter((s) => s.state === sc.state); if (!here.length) return null;
  const lower = String(sc.name).toLowerCase();
  for (const [nick, id] of Object.entries(NICK)) if (new RegExp(`(^|[^a-z&])${nick.replace(/[&-]/g, '\\$&')}($|[^a-z&])`).test(lower)) { const hit = here.find((s) => s.id === id); if (hit) return hit; }
  const typed = words(sc.name); const told = new Set([...typed, ...words(sc.wiki?.title), ...words(String(sc.wiki?.extract ?? '').slice(0, 160))]);
  let best = null; let bestScore = 0; let tie = false;
  for (const s of here) {
    const sig = words(`${s.name} ${s.city}`).filter((w) => !STOP.has(w));
    // (Each of its words you gave: more; each you didn't: less (Michigan, not Michigan State).)
    let score = sig.filter((w) => told.has(w)).length * 2 + sig.filter((w) => typed.includes(w)).length - sig.filter((w) => !told.has(w) && w !== words(s.city).join(' ')).length * 0.5;
    // ("CU" for the University of Colorado, "DU" for Denver: the initials typed, in any order, with U for University)
    const initials = new Set([...sig.map((w) => w[0]), ...(/university/i.test(s.name) ? ['u'] : [])]);
    for (const t of String(sc.name).split(/\s+/)) if (/^[A-Z]{2,4}$/.test(t) && [...t.toLowerCase()].every((c) => initials.has(c)) && sig.some((w) => t.toLowerCase().includes(w[0]))) score += 3;
    if (score > bestScore) { best = s; bestScore = score; tie = false; } else if (score === bestScore && score > 0) tie = true;
  }
  if (best && !tie) return best;
  return here.length === 1 ? here[0] : null;
}
/** The numbers shown for a school: what you entered, else its ABA 509 figure. */
export function statsFor(sc, aba) {
  const st = sc.stats ?? {}; const pick = (k, v) => (st[k] != null && st[k] !== '' ? st[k] : v == null ? '' : String(v));
  return { accept: pick('accept', aba?.accept), lsat25: pick('lsat25', aba?.lsat[0]), lsat50: pick('lsat50', aba?.lsat[1]), lsat75: pick('lsat75', aba?.lsat[2]), gpa25: pick('gpa25', aba?.gpa[0]), gpa50: pick('gpa50', aba?.gpa[1]), gpa75: pick('gpa75', aba?.gpa[2]) };
}
