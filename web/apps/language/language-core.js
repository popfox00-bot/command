// Language's rules, apart from the screen: the languages, which on-device models a translation takes (Spanish ↔
// Romanian goes through English), text split into sentences (each model translates one sentence at a time), answers
// checked forgivingly (case, punctuation, a leading article, and accents: right but "watch the accent"), and the
// spaced review of words (Leitner boxes: right moves a word up a box and further off; wrong sends it back to box 1).

export const LANGS = [['en', 'English', '🇬🇧', 'en-US'], ['es', 'Spanish', '🇪🇸', 'es-ES'], ['ro', 'Romanian', '🇷🇴', 'ro-RO']];
export const langName = (c) => LANGS.find((l) => l[0] === c)?.[1] ?? c;
export const voiceLang = (c) => LANGS.find((l) => l[0] === c)?.[3] ?? c;
/** The on-device models (Opus-MT, converted for the browser), each about 113 MB, downloaded once when first used. */
export const MODELS = { 'en-es': 'Xenova/opus-mt-en-es', 'es-en': 'Xenova/opus-mt-es-en', 'en-ro': 'Xenova/opus-mt-en-ro', 'ro-en': 'Xenova/opus-mt-ROMANCE-en' };
export const MODEL_MB = 113;
/** The steps from one language to another: [[from, to, model]] (one, or two through English). */
export function route(from, to) {
  if (from === to) return [];
  if (MODELS[`${from}-${to}`]) return [[from, to, MODELS[`${from}-${to}`]]];
  return [[from, 'en', MODELS[`${from}-en`]], ['en', to, MODELS[`en-${to}`]]];
}
/** Text in sentences, keeping line breaks: [[sentence…], …] by paragraph. */
export function sentences(text, lang = 'en') {
  return String(text).split(/\n/).map((para) => {
    const t = para.trim(); if (!t) return [];
    try { if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(lang, { granularity: 'sentence' }).segment(t)].map((s) => s.segment.trim()).filter(Boolean); } catch { /* split below */ }
    return t.match(/[^.!?…]+[.!?…]*["')\]]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [t];
  });
}

// ---- answers ----
const ARTICLES = /^(the|a|an|el|la|los|las|un|una|unos|unas|lo|o|un|niște)\s+/i;
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ʼ’]/g, "'");
const tidy = (s) => String(s).toLowerCase().replace(/[¿¡?!.,;:"“”«»()…]/g, ' ').replace(/\s+/g, ' ').trim();
/** Every way an answer may be given: "la casa / el hogar" → each, with and without its article. */
export function accepted(answer) {
  return String(answer).split(/\s*[/;]\s*/).flatMap((a) => { const t = tidy(a.replace(/\([^)]*\)/g, '')); return [t, t.replace(ARTICLES, '')]; }).filter(Boolean);
}
/** An answer checked: 'right', 'accent' (right but for its accents), or 'wrong'. */
export function check(given, answer) {
  const g = tidy(given); if (!g) return 'wrong'; const ok = accepted(answer);
  if (ok.includes(g) || ok.includes(g.replace(ARTICLES, ''))) return 'right';
  const pg = plain(g); if (ok.some((a) => plain(a) === pg || plain(a) === pg.replace(ARTICLES, ''))) return 'accent';
  return 'wrong';
}

// ---- spaced review ----
const DAY = 86400000; export const BOX_DAYS = [0, 1, 2, 4, 8, 16];
/** A word's review after an answer: box up (to 5) and due later if right, back to box 1 (due now) if wrong. */
export function review(card = {}, right, now = Date.now()) {
  const box = right ? Math.min(5, (card.box ?? 0) + 1) : 1;
  return { box, due: now + (right ? BOX_DAYS[box] * DAY : 0), seen: (card.seen ?? 0) + 1, right: (card.right ?? 0) + (right ? 1 : 0), wrong: (card.wrong ?? 0) + (right ? 0 : 1), last: now };
}
/** The words due for review now (seen before, their time come), the most overdue first. */
export const dueCards = (srs = {}, now = Date.now()) => Object.entries(srs).filter(([, c]) => c.due <= now).sort((a, b) => a[1].due - b[1].due).map(([k]) => k);
/** "Learned": seen and in box 3 or higher. */
export const learned = (c) => (c?.box ?? 0) >= 3;
/** Days in a row with any practice, up to today (or yesterday). */
export function streak(days = [], now = Date.now()) {
  const set = new Set(days); const d = new Date(now); d.setHours(12, 0, 0, 0); const key = (t) => new Date(t).toLocaleDateString('en-CA');
  if (!set.has(key(d))) d.setDate(d.getDate() - 1);
  let n = 0; while (set.has(key(d))) { n++; d.setDate(d.getDate() - 1); } return n;
}
/** Some wrong choices for a word: others from its topic (then any), shuffled with it. */
export function choicesFor(right, pool, n = 4, rand = Math.random) {
  const others = [...new Set(pool.filter((x) => x && x !== right))]; for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const out = [right, ...others.slice(0, n - 1)]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// ---- points (XP), levels, the daily goal and tracker, streak freezes, badges ----
/** XP for one answer: a harder kind of question earns more (typing 15, listening 12, choosing 10); a missing
 *  accent costs a little; each answer in a row right adds 2 (up to +10); a day streak multiplies it (3+ days ×1.1,
 *  7+ ×1.25, 30+ ×1.5). Wrong: nothing. */
export const KIND_XP = { type: 15, listen: 12, meaning: 10, word: 10 };
export const streakMult = (days) => (days >= 30 ? 1.5 : days >= 7 ? 1.25 : days >= 3 ? 1.1 : 1);
export function xpFor({ kind, result, combo = 0, streakDays = 0 }) {
  if (result === 'wrong') return 0;
  const base = (KIND_XP[kind] ?? 10) - (result === 'accent' ? 3 : 0);
  return Math.round((base + Math.min(10, 2 * Math.max(0, combo))) * streakMult(streakDays));
}
/** Bonuses at the end of a practice: all right +20, nine in ten or better +10; a review +5. */
export const sessionBonus = ({ right, total, review = false }) => (total && right === total ? 20 : total && right / total >= 0.9 ? 10 : 0) + (review && total ? 5 : 0);
/** Your level from all your XP: level n → n+1 takes 50·n XP more (level 2 at 50, 3 at 150, 4 at 300…). */
export function levelOf(total = 0) {
  let level = 1; let floor = 0; while (total >= floor + 50 * level) { floor += 50 * level; level++; }
  const need = 50 * level; return { level, into: total - floor, need, pct: Math.round(((total - floor) / need) * 100) };
}
export const GOALS = [[20, 'Casual'], [50, 'Regular'], [100, 'Serious'], [200, 'Intense']];
const dayKey = (t) => new Date(t).toLocaleDateString('en-CA');
const back = (now, n) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };
/** Days in a row the daily goal was met (a frozen day keeps it going without counting), up to today or yesterday. */
export function goalStreak(log = {}, goal = 50, frozen = [], now = Date.now()) {
  const met = (k) => (log[k]?.xp ?? 0) >= goal; const fz = new Set(frozen);
  let i = met(dayKey(back(now, 0))) ? 0 : 1; let n = 0;
  for (; ; i++) { const k = dayKey(back(now, i)); if (met(k)) n++; else if (!fz.has(k)) break; if (i > 3650) break; }
  return n;
}
/**
 * Streak freezes: one earned for each 7 days in a row of the goal met (up to 2 held). Missed days since your streak's
 * last day are covered by freezes when there are enough for all of them (else the streak ends and they're kept).
 * → { freezes, frozen, used } (the days now frozen).
 */
export function useFreezes({ log = {}, goal = 50, freezes = 0, frozen = [] }, now = Date.now()) {
  const met = (k) => (log[k]?.xp ?? 0) >= goal; const fz = new Set(frozen); const gap = [];
  for (let i = 1; i < 60; i++) { const k = dayKey(back(now, i)); if (met(k) || fz.has(k)) break; gap.push(k); }
  const anyBefore = Object.keys(log).some((k) => met(k) && k < (gap.at(-1) ?? '0'));
  if (!gap.length || gap.length >= 60 || !anyBefore || gap.length > freezes) return { freezes, frozen, used: [] };
  return { freezes: freezes - gap.length, frozen: [...frozen, ...gap].slice(-60), used: gap };
}
/** The tracker's grid: the last `weeks` weeks, Monday first, each day's key (or null after today). */
export function weeksOf(now = Date.now(), weeks = 5) {
  const d = new Date(now); d.setHours(12, 0, 0, 0); const dow = (d.getDay() + 6) % 7; const start = back(now, dow + 7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => { const t = start + (w * 7 + i) * 86400000 + 3600000; return t > now + 86400000 / 2 ? null : dayKey(t); }));
}
/** Badges: [id, icon, name, what earns it, test(stats)]. stats: { total, best, goalStreak, dayStreak, learned, perfect, days, words }. */
export const BADGES = [
  ['first', '🌱', 'First steps', 'Finish a practice', (s) => s.days >= 1],
  ['perfect', '💯', 'Flawless', 'All right in a practice', (s) => s.perfect >= 1],
  ['perfect10', '🎯', 'Sharpshooter', '10 flawless practices', (s) => s.perfect >= 10],
  ['day100', '⚡', 'Big day', '100 XP in a day', (s) => s.best >= 100],
  ['day300', '🚀', 'Huge day', '300 XP in a day', (s) => s.best >= 300],
  ['goal7', '🔥', 'Week on fire', 'Daily goal 7 days in a row', (s) => s.goalStreak >= 7],
  ['goal30', '🏅', 'Month strong', 'Daily goal 30 days in a row', (s) => s.goalStreak >= 30],
  ['xp1000', '⭐', 'Thousand', '1,000 XP in all', (s) => s.total >= 1000],
  ['xp5000', '🌟', 'Five thousand', '5,000 XP in all', (s) => s.total >= 5000],
  ['learned25', '📗', 'Word collector', '25 words learned', (s) => s.learned >= 25],
  ['learned100', '📚', 'Word hoard', '100 words learned', (s) => s.learned >= 100],
  ['saved10', '💾', 'Collector', '10 of your own words saved', (s) => s.words >= 10],
].map(([id, icon, name, how, test]) => ({ id, icon, name, how, test }));
