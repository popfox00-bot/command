// Quick Tap's rules, apart from the screen: how long to wait before it turns green (1.2 to 3.6 seconds, never the
// same twice in a row), a round's result, five rounds' average, and the best kept.

export const ROUNDS = 5;
/** How long to wait (ms) before green: random, 1200–3600. */
export const waitMs = (r = Math.random) => Math.round(1200 + r() * 2400);
/** A reaction said simply, with how it rates: { text, rating }. */
export function rate(ms) { const rating = ms < 200 ? 'Lightning' : ms < 250 ? 'Sharp' : ms < 320 ? 'Quick' : ms < 420 ? 'Steady' : 'Warming up'; return { text: `${Math.round(ms)} ms`, rating }; }
/** Five rounds done: their average (ms), rounded. */
export const average = (times) => (times.length ? Math.round(times.reduce((s, t) => s + t, 0) / times.length) : 0);
/** Kept results with a new one: { best (lowest average), history (the last 10 averages, newest first) }. */
export function keepResult(kept, avg, now = Date.now()) { const history = [{ avg, at: now }, ...(kept?.history ?? [])].slice(0, 10); return { best: kept?.best ? Math.min(kept.best, avg) : avg, history }; }
