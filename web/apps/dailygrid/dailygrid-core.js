// Daily Grid's rules, apart from the screen: a picture hidden in a grid, the same for everyone each day (seeded by
// the date and size), told by number clues: each row's and column's runs of filled squares, in order. Solved when
// every row and column matches its clues (any picture that does counts).

/** A seeded random number maker (mulberry32): the same seed, the same numbers. */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** A seed from words ("2027-03-10:8"). */
export const seedOf = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
/** The day's key in your own time zone: "2027-03-10". */
export const today = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA');
/** A puzzle's picture: size × size, about 55% filled, no row or column left empty. → [[bool]]. */
export function picture(size, seed) {
  const r = rng(seed); const g = Array.from({ length: size }, () => Array.from({ length: size }, () => r() < 0.56));
  for (let i = 0; i < size; i++) { if (!g[i].some(Boolean)) g[i][Math.floor(r() * size)] = true; if (!g.some((row) => row[i])) g[Math.floor(r() * size)][i] = true; }
  return g;
}
/** A line's clue: its runs of filled squares ([0] when none). */
export function clueOf(line) { const out = []; let n = 0; for (const c of line) { if (c) n++; else if (n) { out.push(n); n = 0; } } if (n) out.push(n); return out.length ? out : [0]; }
/** A grid's clues: { rows: [[n]], cols: [[n]] }. */
export function cluesOf(g) { return { rows: g.map(clueOf), cols: g[0].map((_, c) => clueOf(g.map((row) => row[c]))) }; }
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** Which lines match: { rows: [bool], cols: [bool] } for `marks` (1 filled, 2 crossed out, 0 empty). */
export function matching(marks, clues) {
  const f = marks.map((row) => row.map((v) => v === 1));
  return { rows: f.map((row, i) => same(clueOf(row), clues.rows[i])), cols: f[0].map((_, c) => same(clueOf(f.map((row) => row[c])), clues.cols[c])) };
}
/** Solved: every row and column matches. */
export const solved = (marks, clues) => { const m = matching(marks, clues); return m.rows.every(Boolean) && m.cols.every(Boolean); };
/** The day's puzzle of a size: { size, key, clues, picture }. */
export function daily(size, day = today()) { const g = picture(size, seedOf(`${day}:${size}`)); return { size, key: `${day}:${size}`, clues: cluesOf(g), picture: g }; }
/** Days in a row solved up to today (or yesterday, if today's isn't solved yet), from the days solved. */
export function streak(days, now = Date.now()) {
  const set = new Set(days); let n = 0; const d = new Date(now); d.setHours(12, 0, 0, 0);
  if (!set.has(today(d.getTime()))) d.setDate(d.getDate() - 1);
  while (set.has(today(d.getTime()))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
