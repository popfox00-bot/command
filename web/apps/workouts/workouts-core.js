// Workouts' rules, apart from the screen: sets (an exercise, reps, a weight), each set's estimated one-rep max
// (Epley: weight × (1 + reps / 30)), your bests (heaviest, most reps, best estimate), whether a set beats them, and
// each exercise's best estimate session by session (for its chart).

export const STARTERS = ['Bench press', 'Squat', 'Deadlift', 'Overhead press', 'Barbell row', 'Pull-up', 'Push-up', 'Lunge', 'Bicep curl', 'Plank (seconds)'];
export const emptyLog = () => ({ exercises: [...STARTERS], sessions: [], unit: 'lb', edited: 0 });

/** One-rep max, estimated (Epley); a set without weight counts its reps. */
export const e1rm = (s) => (s.w > 0 ? Math.round(s.w * (1 + s.reps / 30) * 10) / 10 : s.reps);
/** A set from what was typed. → { ex, reps, w } or null. */
export function newSet(ex, reps, w) {
  const r = Math.round(Number(reps)); const kg = Math.round((Number(w) || 0) * 10) / 10; const name = String(ex ?? '').trim();
  return name && r > 0 && r < 1000 && kg >= 0 && kg < 2000 ? { ex: name, reps: r, w: kg } : null;
}
/** An exercise's bests over `sessions` (before `skip`, a session left out: the one going on): { heaviest, reps, best } or null. */
export function bestsFor(sessions, ex, skip = null) {
  let out = null;
  for (const s of sessions) { if (s === skip) continue; for (const x of s.sets) if (x.ex === ex) { out ??= { heaviest: 0, reps: 0, best: 0 }; out.heaviest = Math.max(out.heaviest, x.w); out.reps = Math.max(out.reps, x.reps); out.best = Math.max(out.best, e1rm(x)); } }
  return out;
}
/** What a set beats, of the bests before it: [] or 'heaviest' and/or 'best' (estimated max; for a set without weight, its reps). A first time counts as none. */
export function newBests(set, before) {
  if (!before) return [];
  const out = []; if (set.w > before.heaviest) out.push('heaviest'); if (e1rm(set) > before.best) out.push('best');
  return out;
}
/** An exercise's progress: [{ at, best }] per session it was in, oldest first. */
export const progressOf = (sessions, ex) => sessions.filter((s) => s.sets.some((x) => x.ex === ex)).sort((a, b) => a.at - b.at).map((s) => ({ at: s.at, best: Math.max(...s.sets.filter((x) => x.ex === ex).map(e1rm)) }));
/** A session's volume: weight × reps, summed. */
export const volumeOf = (s) => Math.round(s.sets.reduce((t, x) => t + x.w * x.reps, 0));
/** The exercises used, the most used first, then the rest as they are. */
export function exerciseOrder(log) {
  const n = new Map(); for (const s of log.sessions) for (const x of s.sets) n.set(x.ex, (n.get(x.ex) ?? 0) + 1);
  return [...new Set([...[...n].sort((a, b) => b[1] - a[1]).map(([e]) => e), ...log.exercises])];
}
/** "1:30". */
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
