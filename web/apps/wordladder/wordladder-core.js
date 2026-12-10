// Word Ladder's rules, apart from the screen: from one four-letter word to another, a letter at a time, each step a
// real word. The day's puzzle is the same for everyone (seeded by the date): two common words 4 or 5 steps apart.
// Hints come from the shortest way left.

import { rng, seedOf } from '../dailygrid/dailygrid-core.js';

/** The word list file read: { common: [word], all: Set(word) }. */
export function readWords(text) { const lines = String(text).split('\n').filter((l) => l && !l.startsWith('#')); const common = lines[0].split(' '); return { common, all: new Set([...common, ...(lines[1] ?? '').split(' ')]) }; }
/** Whether two words are a letter apart. */
export function oneApart(a, b) { if (a.length !== b.length || a === b) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false; return d === 1; }
/** The words a letter away from `w`. */
export function neighbours(w, all) { const out = []; for (let i = 0; i < w.length; i++) for (let c = 97; c <= 122; c++) { const ch = String.fromCharCode(c); if (ch === w[i]) continue; const x = w.slice(0, i) + ch + w.slice(i + 1); if (all.has(x)) out.push(x); } return out; }
/** A shortest way from `a` to `b` ([a, …, b]), or null. */
export function shortestPath(a, b, all) {
  if (a === b) return [a]; const prev = new Map([[a, null]]); let q = [a];
  while (q.length) { const next = []; for (const w of q) for (const n of neighbours(w, all)) { if (prev.has(n)) continue; prev.set(n, w); if (n === b) { const path = [b]; let p = w; while (p) { path.unshift(p); p = prev.get(p); } return path; } next.push(n); } q = next; }
  return null;
}
/** A puzzle: two common words `min`–`max` steps apart, from a seed. → { start, end, best (steps), path }. */
export function makePuzzle(words, seed, min = 4, max = 5) {
  const r = rng(seed); const { common, all } = words; const cset = new Set(common);
  for (let tries = 0; tries < 400; tries++) {
    const start = common[Math.floor(r() * common.length)];
    // (Every word within `max` steps, and how far; a common one at `min`–`max` picked.)
    const dist = new Map([[start, 0]]); let q = [start];
    for (let d = 1; d <= max && q.length; d++) { const next = []; for (const w of q) for (const n of neighbours(w, all)) if (!dist.has(n)) { dist.set(n, d); next.push(n); } q = next; }
    const ends = [...dist].filter(([w, d]) => d >= min && cset.has(w)).map(([w]) => w);
    if (!ends.length) continue;
    const end = ends[Math.floor(r() * ends.length)]; const path = shortestPath(start, end, all);
    return { start, end, best: path.length - 1, path };
  }
  return null;
}
/** The day's puzzle. */
export const dailyPuzzle = (words, day) => makePuzzle(words, seedOf(`ladder:${day}`));
/** Whether `w` can come next after `last`: '' if so, else why not. */
export function stepProblem(w, last, all) {
  if (!/^[a-z]{4}$/.test(w)) return 'Four letters, please.';
  if (!oneApart(w, last)) return `Change just one letter of ${last.toUpperCase()}.`;
  if (!all.has(w)) return `${w.toUpperCase()} isn't in the word list.`;
  return '';
}
