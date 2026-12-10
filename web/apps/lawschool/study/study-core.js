// Law School → 1L Study, its rules apart from the screen: your progress (kept under its own key, versioned, apart from
// the tracker and from the content), XP and levels, the daily streak (America/Denver days) with freezes, the Daily
// Docket (three quests a day, the same all day), spaced repetition for the flashcards (Leitner boxes, as Flash Cards
// uses), quiz accuracy, badges, the phase plan and the countdown, and merging two devices' progress.
import { review as leitner } from '../../flashcards/flashcards-core.js';

export const STUDY_KEY = 'cc.lawschool.study';
export const STUDY_SCHEMA = 1;
export const TZ = 'America/Denver';
const DAY = 86400000;

/** XP for each thing done: one place to tune them. */
export const XP = Object.freeze({
  cards: 5,          // a flashcard review session finished
  quizMin: 10,       // a quiz: 10 at 0%…
  quizMax: 20,       // …20 at 100%
  brief: 40,         // a case brief saved (the first save of each)
  drill: 25,         // a writing drill done at or under its target
  checklist: 10,     // a readiness item ticked (the first time)
  chapter: 10,       // a prep book chapter finished (the first time)
  read: 5,           // a module's overview read (once a module)
  docket: 30,        // all three of the day's quests cleared
});
/** Ranks, from the XP each starts at. */
export const LEVELS = [['Pre-Law', 0], ['0L', 150], ['Summer Associate', 500], ['1L', 1200], ['Law Review', 2500], ['Clerk', 4500], ['Partner', 7500]];
export const FREEZE_EVERY = 7; export const FREEZE_MAX = 2;
export const DEFAULT_ORIENTATION = '2027-08-15';

/** A date in Denver as 'YYYY-MM-DD'. */
export const dayIn = (ms = Date.now(), tz = TZ) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
/** The day after (or before, `n` < 0) a 'YYYY-MM-DD' day. */
export const addDays = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Your progress, empty: days ({ 'YYYY-MM-DD': { xp, cards, quizzes, quiz80: [subject], brief, drill, check, chapter,
 * read, docket } }), cards ({ id: Leitner state }), quizzes ({ module: [{ at, s, n }] }), briefs, drills ({ id: { at,
 * words } }), checks ({ id: at }), books ({ id: { chapters: [{ id, title, done, at }], notes, upd } }), read ({ module:
 * at }), badges ({ id: at }), last ({ module, at }), settings ({ orientation, reminder: { on, hour }, upd }), resetAt.
 */
export const blankStudy = (settings = null) => ({ schemaVersion: STUDY_SCHEMA, days: {}, cards: {}, quizzes: {}, briefs: [], drills: {}, checks: {}, books: {}, read: {}, badges: {}, last: null, settings: settings ?? { orientation: DEFAULT_ORIENTATION, reminder: { on: false, hour: 19 }, upd: 0 }, resetAt: 0 });
/** Stored progress, as the current version (nothing kept is dropped; what's missing filled in). */
export function migrateStudy(raw) {
  const b = blankStudy(); if (!raw || typeof raw !== 'object') return b;
  const obj = (v, d) => (v && typeof v === 'object' && !Array.isArray(v) ? v : d);
  return { ...b, ...raw, schemaVersion: STUDY_SCHEMA, days: obj(raw.days, {}), cards: obj(raw.cards, {}), quizzes: obj(raw.quizzes, {}), briefs: Array.isArray(raw.briefs) ? raw.briefs : [], drills: obj(raw.drills, {}), checks: obj(raw.checks, {}), books: obj(raw.books, {}), read: obj(raw.read, {}), badges: obj(raw.badges, {}), settings: { ...b.settings, ...obj(raw.settings, {}), reminder: { ...b.settings.reminder, ...obj(raw.settings?.reminder, {}) } } };
}

// ---- XP, levels ----
const dayRec = (st, day) => (st.days[day] ??= { xp: 0, cards: 0, quizzes: 0, quiz80: [], brief: 0, drill: 0, check: 0, chapter: 0, read: 0, docket: false });
/** Something done today: its counter up and its XP added. → the XP given. */
export function earn(st, kind, { xp = 0, n = 1, subject = null, now = Date.now() } = {}) {
  const d = dayRec(st, dayIn(now));
  if (kind in d && typeof d[kind] === 'number') d[kind] += n;
  if (kind === 'quiz80' && subject && !d.quiz80.includes(subject)) d.quiz80.push(subject);
  d.xp += xp; return xp;
}
/** A quiz's XP for its score (0..1). */
export const quizXp = (score) => Math.round(XP.quizMin + (XP.quizMax - XP.quizMin) * Math.max(0, Math.min(1, score)));
export const totalXp = (st) => Object.values(st.days).reduce((t, d) => t + (d.xp || 0), 0);
/** The rank for an XP total: { name, index, xp, from, to (next rank's XP, or null), pct (0..1 to the next), next }. */
export function levelOf(xp) {
  let i = 0; for (let k = 0; k < LEVELS.length; k++) if (xp >= LEVELS[k][1]) i = k;
  const from = LEVELS[i][1]; const to = LEVELS[i + 1]?.[1] ?? null;
  return { name: LEVELS[i][0], index: i, xp, from, to, next: LEVELS[i + 1]?.[0] ?? null, pct: to == null ? 1 : (xp - from) / (to - from) };
}

// ---- the streak ----
/**
 * The streak, worked out from the days you studied (any XP) up to `today`: { current, best, freezes (banked now),
 * frozen (days a freeze covered) }. A freeze is earned for every 7 days studied in a row (2 banked at most); a missed
 * day uses one, and the streak goes on. Today not studied yet doesn't break it.
 */
export function streakOf(st, today = dayIn()) {
  const active = new Set(Object.entries(st.days).filter(([, d]) => d.xp > 0).map(([k]) => k));
  const sorted = [...active].sort(); if (!sorted.length) return { current: 0, best: 0, freezes: 0, frozen: [] };
  let run = 0; let best = 0; let freezes = 0; let sinceFreeze = 0; const frozen = [];
  for (let day = sorted[0]; day <= today; day = addDays(day, 1)) {
    if (active.has(day)) { run++; sinceFreeze++; if (sinceFreeze >= FREEZE_EVERY) { freezes = Math.min(FREEZE_MAX, freezes + 1); sinceFreeze = 0; } }
    else if (day === today) break; // (not yet today)
    else if (freezes > 0) { freezes--; frozen.push(day); }
    else { run = 0; sinceFreeze = 0; }
    best = Math.max(best, run);
  }
  return { current: run, best, freezes, frozen };
}

// ---- the Daily Docket ----
/** A seeded random number generator (the same numbers for the same seed). */
export function seeded(seed) {
  let h = 2166136261; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// [id, text, how far along (the day's record) → [done, of]]; {subject} filled in from the phase's subjects.
export const QUESTS = [
  ['cards15', 'Review 15 flashcards', (d) => [d.cards, 15]],
  ['cards30', 'Review 30 flashcards', (d) => [d.cards, 30]],
  ['brief1', 'Brief 1 case', (d) => [d.brief, 1]],
  ['quiz80', 'Score 80%+ on the {subject} quiz', (d, q) => [d.quiz80.includes(q.subject) ? 1 : 0, 1]],
  ['quiz2', 'Take 2 quizzes', (d) => [d.quizzes, 2]],
  ['drill1', 'Do 1 writing drill', (d) => [d.drill, 1]],
  ['check2', 'Tick 2 readiness items', (d) => [d.check, 2]],
  ['read1', 'Read a module overview', (d) => [d.read, 1]],
  ['chapter1', 'Finish a prep book chapter', (d) => [d.chapter, 1]],
];
/**
 * The day's three quests, the same all day (seeded by the date), drawn with the phase in mind: `subjects` ([{ id, title
 * }]: the modules to quiz on now). → [{ id, text, subject, done, of, cleared }] with how far along you are.
 */
export function docketFor(st, day, subjects, { phase = null } = {}) {
  const rnd = seeded(`docket:${day}`); const pool = QUESTS.filter(([id]) => !(id === 'check2' && phase !== 'aug' && phase !== 'jun') && !(id === 'drill1' && phase === 'dec'));
  const picked = []; const avail = [...pool];
  // (A quiz quest nearly every day: they teach the most.)
  if (subjects.length) picked.push(avail.splice(avail.findIndex((q) => q[0] === 'quiz80'), 1)[0]);
  while (picked.length < 3 && avail.length) { const [q] = avail.splice(Math.floor(rnd() * avail.length), 1); if (q[0].startsWith('cards') && picked.some((p) => p[0].startsWith('cards'))) continue; if (q[0] === 'quiz80' && !subjects.length) continue; picked.push(q); }
  const d = st.days[day] ?? dayRec({ days: {} }, day); const subject = subjects.length ? subjects[Math.floor(rnd() * subjects.length)] : null;
  return picked.map(([id, text, prog]) => { const q = { subject: subject?.id }; const [done, of] = prog(d, q); return { id, text: text.replace('{subject}', (subject?.title ?? '').replace(/^The /, '')), subject: subject?.id ?? null, done: Math.min(done, of), of, cleared: done >= of }; });
}
/** After anything's done: the docket's bonus given if all three are cleared (once a day). → the bonus XP, or 0. */
export function settleDocket(st, subjects, now = Date.now(), phase = null) {
  const day = dayIn(now); const d = dayRec(st, day); if (d.docket) return 0;
  if (docketFor(st, day, subjects, { phase }).every((q) => q.cleared)) { d.docket = true; d.xp += XP.docket; return XP.docket; }
  return 0;
}

// ---- flashcards (Leitner boxes) ----
const cardState = (st, id) => st.cards[id] ?? { id, box: 0, due: 0, seen: 0, right: 0, wrong: 0 };
/** The cards due now (never seen, or due by now), the most overdue first, then new ones in content order. */
export function dueCards(st, cards, now = Date.now()) {
  const seen = []; const fresh = [];
  for (const c of cards) { const s = st.cards[c.id]; if (!s?.seen) fresh.push(c); else if (s.due <= now) seen.push([c, s.due]); }
  return [...seen.sort((a, b) => a[1] - b[1]).map(([c]) => c), ...fresh];
}
/** A card answered: knew it (later and later) or not (back soon). */
export function reviewCard(st, id, right, now = Date.now()) { const { id: _, ...rest } = leitner(cardState(st, id), right, now); st.cards[id] = { ...rest, last: now }; return st.cards[id]; }
/** Cards learned: in box 3 or higher. */
export const learnedCount = (st, cards) => cards.filter((c) => (st.cards[c.id]?.box ?? 0) >= 3).length;

// ---- quizzes ----
/** A quiz taken: kept (the last 20 a module). → its score (0..1). */
export function recordQuiz(st, module, right, total, now = Date.now()) {
  const list = st.quizzes[module] ?? (st.quizzes[module] = []); list.push({ at: now, s: right, n: total }); if (list.length > 20) list.splice(0, list.length - 20);
  return total ? right / total : 0;
}
/** A module's quiz average (its last 3 attempts) and how many there have been: { avg (0..1 or null), tries }. */
export function quizAverage(st, module) { const l = (st.quizzes[module] ?? []).slice(-3); const s = l.reduce((t, x) => t + x.s, 0); const n = l.reduce((t, x) => t + x.n, 0); return { avg: n ? s / n : null, tries: (st.quizzes[module] ?? []).length }; }
/** Mastered: a 90%+ average over its last 3 quizzes (3 taken at least). */
export const mastered = (st, module) => { const q = quizAverage(st, module); return q.tries >= 3 && q.avg >= 0.9; };
/** Quiz accuracy by subject: [{ module, right, total, pct }] for every module quizzed, all attempts. */
export const accuracy = (st) => Object.entries(st.quizzes).map(([module, l]) => { const right = l.reduce((t, x) => t + x.s, 0); const total = l.reduce((t, x) => t + x.n, 0); return { module, right, total, pct: total ? right / total : 0 }; }).filter((x) => x.total);

// ---- briefs ----
export const BRIEF_FIELDS = [['facts', 'Facts'], ['procedure', 'Procedural History'], ['issue', 'Issue'], ['holding', 'Holding'], ['reasoning', 'Reasoning'], ['rule', 'Rule'], ['notes', 'Notes']];
export const newBrief = (title = '', caseId = null) => ({ id: uid('b'), title: String(title).trim().slice(0, 200), caseId, ...Object.fromEntries(BRIEF_FIELDS.map(([k]) => [k, ''])), at: Date.now(), upd: Date.now() });
/** Briefs matching a search (any of their words, in any field), the latest changed first. */
export function searchBriefs(briefs, q = '') {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  return briefs.filter((b) => !words.length || words.every((w) => [b.title, ...BRIEF_FIELDS.map(([k]) => b[k])].join(' ').toLowerCase().includes(w))).sort((a, b) => b.upd - a.upd);
}
/** Words in a text (for the writing drills). */
export const wordCount = (t) => (String(t).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

// ---- the phase plan, the countdown ----
// [id, months (1-12), title, what to do, recommended module ids]
export const PHASES = [
  ['dec', [12, 1, 2], 'Orientation + LSAT', 'Learn how law school works; keep up LSAT retake prep if you\'re retaking.', ['orientation', 'ip']],
  ['mar', [3, 4, 5], 'Core subjects + case briefing', 'An overview of each 1L subject, and brief a case a week.', ['contracts', 'torts', 'property', 'civpro', 'crimlaw', 'conlaw', 'briefing']],
  ['jun', [6, 7], 'Writing + exam technique', 'Plain-English writing drills, legal writing, and IRAC practice answers.', ['writing', 'lrw', 'orientation']],
  ['aug', [8], 'Readiness + rest', 'Finish the readiness checklist, then rest before orientation.', []],
];
/** The phase for a day: { id, title, what, modules }; before December (and Sep–Nov) the orientation phase. */
export function phaseOf(day = dayIn()) {
  const m = Number(day.slice(5, 7)); const p = PHASES.find((x) => x[1].includes(m)) ?? PHASES[0];
  return { id: p[0], title: p[2], what: p[3], modules: p[4] };
}
/** Days to go until `date` ('YYYY-MM-DD') from `today`: a number (0 on the day, below 0 after). */
export const daysUntil = (date, today = dayIn()) => daysBetween(today, date);

// ---- badges ----
// [id, name, what it's for, earned? (st, facts)]
export const BADGES = [
  ['brief1', 'First Brief', 'Saved your first case brief', (st) => st.briefs.length >= 1],
  ['brief10', 'Ten Briefs', 'Saved 10 case briefs', (st) => st.briefs.length >= 10],
  ['streak7', 'One Week', 'A 7-day streak', (st, f) => f.streak.best >= 7],
  ['streak30', 'One Month', 'A 30-day streak', (st, f) => f.streak.best >= 30],
  ['streak100', 'Hundred Days', 'A 100-day streak', (st, f) => f.streak.best >= 100],
  ['mastered1', 'Module Mastered', 'A 90%+ quiz average in a module (last 3 quizzes)', (st, f) => f.modules.some((m) => mastered(st, m))],
  ['mastered-core', 'Core Ready', 'Mastered all seven 1L subjects', (st) => ['contracts', 'torts', 'property', 'civpro', 'crimlaw', 'conlaw', 'lrw'].every((m) => mastered(st, m))],
  ['books', 'Well Read', 'Finished every chapter of all three prep books', (st, f) => f.books.length > 0 && f.books.every((b) => { const ch = st.books[b]?.chapters ?? []; return ch.length > 0 && ch.every((c) => c.done); })],
  ['docket1', 'Docket Cleared', 'Cleared a Daily Docket', (st) => Object.values(st.days).some((d) => d.docket)],
  ['cards100', 'Card Shark', 'Learned 100 flashcards', (st, f) => f.learned >= 100],
  ['drill5', 'Plain English', 'Did 5 writing drills', (st) => Object.keys(st.drills).length >= 5],
  ['ready', 'Ready for August', 'Ticked every readiness item', (st, f) => f.checklist.length > 0 && f.checklist.every((id) => st.checks[id])],
];
/** Badges newly earned now, kept with when. → [their ids]. `facts`: { streak, modules, books, learned, checklist }. */
export function awardBadges(st, facts, now = Date.now()) {
  const fresh = []; for (const [id, , , test] of BADGES) if (!st.badges[id] && test(st, facts)) { st.badges[id] = now; fresh.push(id); }
  return fresh;
}

// ---- stats ----
/** XP each day for the last `n` days to `today`: [{ day, xp }]. */
export const xpSeries = (st, today = dayIn(), n = 30) => Array.from({ length: n }, (_, i) => { const day = addDays(today, i - n + 1); return { day, xp: st.days[day]?.xp ?? 0 }; });
/** The heatmap: `weeks` weeks to `today`, Sunday-first columns: [[{ day, xp, frozen }]] (null after today). */
export function heatmap(st, today = dayIn(), weeks = 12) {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay(); const start = addDays(today, -(weeks - 1) * 7 - dow); const fz = new Set(streakOf(st, today).frozen);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => { const day = addDays(start, w * 7 + d); return day > today ? null : { day, xp: st.days[day]?.xp ?? 0, frozen: fz.has(day) }; }));
}

// ---- two devices ----
/**
 * Two copies of your progress merged (this device's and another's): a reset on either wins over what came before it;
 * otherwise nothing done on either is lost (each day's counts, the higher; each card, the one reviewed last; briefs,
 * the latest edit of each; ticks, drills, chapters and badges from both; settings, the latest changed).
 */
export function mergeStudy(a, b) {
  const x = migrateStudy(a); const y = migrateStudy(b);
  if ((x.resetAt || 0) !== (y.resetAt || 0)) return (x.resetAt || 0) > (y.resetAt || 0) ? x : y;
  const out = blankStudy(); out.resetAt = x.resetAt;
  for (const day of new Set([...Object.keys(x.days), ...Object.keys(y.days)])) {
    const p = x.days[day] ?? {}; const q = y.days[day] ?? {}; const d = dayRec(out, day);
    for (const k of ['xp', 'cards', 'quizzes', 'brief', 'drill', 'check', 'chapter', 'read']) d[k] = Math.max(p[k] ?? 0, q[k] ?? 0);
    d.quiz80 = [...new Set([...(p.quiz80 ?? []), ...(q.quiz80 ?? [])])]; d.docket = !!(p.docket || q.docket);
  }
  for (const id of new Set([...Object.keys(x.cards), ...Object.keys(y.cards)])) { const p = x.cards[id]; const q = y.cards[id]; out.cards[id] = !p ? q : !q ? p : (q.last ?? 0) > (p.last ?? 0) ? q : p; }
  for (const m of new Set([...Object.keys(x.quizzes), ...Object.keys(y.quizzes)])) { const seen = new Map(); for (const r of [...(x.quizzes[m] ?? []), ...(y.quizzes[m] ?? [])]) seen.set(`${r.at}:${r.s}:${r.n}`, r); out.quizzes[m] = [...seen.values()].sort((p, q) => p.at - q.at).slice(-20); }
  const briefs = new Map(); for (const br of [...x.briefs, ...y.briefs]) { const o = briefs.get(br.id); if (!o || br.upd > o.upd) briefs.set(br.id, br); } out.briefs = [...briefs.values()];
  out.drills = { ...y.drills, ...x.drills }; out.checks = { ...y.checks, ...x.checks }; out.read = { ...y.read, ...x.read }; out.badges = { ...y.badges, ...x.badges };
  for (const k of ['drills', 'checks', 'read', 'badges']) for (const id of Object.keys(out[k])) { const p = x[k][id]; const q = y[k][id]; if (typeof p === 'number' && typeof q === 'number') out[k][id] = Math.min(p, q); }
  for (const id of new Set([...Object.keys(x.books), ...Object.keys(y.books)])) {
    const p = x.books[id] ?? { chapters: [], notes: '', upd: 0 }; const q = y.books[id] ?? { chapters: [], notes: '', upd: 0 };
    const ch = new Map(); for (const c of [...p.chapters, ...q.chapters]) { const o = ch.get(c.id); if (!o || (c.at ?? 0) > (o.at ?? 0)) ch.set(c.id, c); }
    out.books[id] = { chapters: [...ch.values()], notes: (q.upd ?? 0) > (p.upd ?? 0) ? q.notes : p.notes, upd: Math.max(p.upd ?? 0, q.upd ?? 0) };
  }
  out.last = (y.last?.at ?? 0) > (x.last?.at ?? 0) ? y.last : x.last;
  out.settings = (y.settings?.upd ?? 0) > (x.settings?.upd ?? 0) ? y.settings : x.settings;
  return out;
}
/** Progress wiped (settings kept), marked so the reset wins when merged with an older copy from another device. */
export const resetStudy = (st, now = Date.now()) => ({ ...blankStudy(st.settings), resetAt: now });
