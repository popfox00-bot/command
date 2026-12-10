// Bills' rules, apart from the screen: how often each repeats, when it's due next (months keep their day: the 31st
// falls on the 30th or 28th in shorter months, then back), what it costs a month and a year, what's coming up,
// paying (and autopay catching up by itself), and reminders. (Budget counts the payments: budget-core.js's billsEntries.)

export const FREQS = [['week', 'Weekly', 52], ['2weeks', 'Every 2 weeks', 26], ['month', 'Monthly', 12], ['quarter', 'Every 3 months', 4], ['half', 'Every 6 months', 2], ['year', 'Yearly', 1], ['once', 'Once', 0]];
export const freqName = (f) => FREQS.find((x) => x[0] === f)?.[1] ?? f;
const PER_YEAR = Object.fromEntries(FREQS.map(([id, , n]) => [id, n]));
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parse = (k) => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const round2 = (n) => Math.round(n * 100) / 100;

// Ready-made names to start from (amounts are yours to fill in).
export const STARTERS = [
  ['🏠', 'Rent', 'bill', 'month'], ['🏦', 'Mortgage', 'bill', 'month'], ['💡', 'Electric', 'bill', 'month'], ['🔥', 'Gas', 'bill', 'month'], ['🚰', 'Water', 'bill', 'month'],
  ['🌐', 'Internet', 'bill', 'month'], ['📱', 'Phone', 'bill', 'month'], ['🚗', 'Car insurance', 'bill', 'half'], ['🚙', 'Car payment', 'bill', 'month'], ['🩺', 'Health insurance', 'bill', 'month'],
  ['🎓', 'Student loan', 'bill', 'month'], ['💳', 'Credit card', 'bill', 'month'], ['🎬', 'Netflix', 'sub', 'month'], ['🎵', 'Spotify', 'sub', 'month'], ['☁️', 'iCloud', 'sub', 'month'],
  ['📺', 'YouTube Premium', 'sub', 'month'], ['🏰', 'Disney+', 'sub', 'month'], ['🍿', 'Hulu', 'sub', 'month'], ['📦', 'Amazon Prime', 'sub', 'year'], ['🎮', 'Game Pass', 'sub', 'month'],
  ['🏋️', 'Gym', 'sub', 'month'], ['📰', 'News', 'sub', 'month'], ['🤖', 'AI assistant', 'sub', 'month'],
].map(([icon, name, kind, freq]) => ({ icon, name, kind, freq }));

let n = 0; const uid = () => `b${Date.now().toString(36)}${(n++).toString(36)}`;
/** A new bill: due today unless given. kind 'bill' or 'sub' (subscription). */
export function newBill({ name = 'New bill', icon = '🧾', kind = 'bill', amount = 0, freq = 'month', due = dayKey(), cat = 'bills', autopay = false, remind = 3, note = '', trial = '' } = {}) {
  return { id: uid(), name, icon, kind, amount: round2(Math.max(0, Number(amount) || 0)), freq, due, day: parse(due).getDate(), cat, autopay, remind, note, trial, active: true, paid: [], edited: Date.now() };
}
/** The due date after `due` for how often it repeats; months keep their day (`day`, else due's own). */
export function nextDue(due, freq, day = parse(due).getDate()) {
  const d = parse(due);
  if (freq === 'week' || freq === '2weeks') { d.setDate(d.getDate() + (freq === 'week' ? 7 : 14)); return dayKey(d.getTime()); }
  const months = { month: 1, quarter: 3, half: 6, year: 12 }[freq]; if (!months) return null;
  const y = d.getFullYear(); const m = d.getMonth() + months; const last = new Date(y, m + 1, 0).getDate();
  return dayKey(new Date(y, m, Math.min(day, last), 12).getTime());
}
/** What it comes to a month and a year (a one-off: nothing). */
export const perYear = (b) => round2((Number(b.amount) || 0) * (PER_YEAR[b.freq] ?? 0));
export const perMonth = (b) => round2(perYear(b) / 12);
/** Totals of the active ones: { month, year, subsMonth, billsMonth, byCat: Map(cat → month) }. */
export function totals(bills = []) {
  const on = bills.filter((b) => b.active); const byCat = new Map();
  for (const b of on) byCat.set(b.cat, round2((byCat.get(b.cat) ?? 0) + perMonth(b)));
  const sum = (l) => round2(l.reduce((s, b) => s + perMonth(b), 0));
  return { month: sum(on), year: round2(on.reduce((s, b) => s + perYear(b), 0)), subsMonth: sum(on.filter((b) => b.kind === 'sub')), billsMonth: sum(on.filter((b) => b.kind !== 'sub')), byCat };
}
/** Days from today to a date (negative: past). */
export const daysUntil = (key, now = Date.now()) => Math.round((parse(key) - parse(dayKey(now))) / DAY);
/** Where a bill stands: { kind: 'late'|'today'|'soon'|'later'|'off', days, text }. */
export function status(b, now = Date.now()) {
  if (!b.active) return { kind: 'off', days: 0, text: b.freq === 'once' && b.paid.length ? 'Paid' : 'Stopped' };
  const d = daysUntil(b.due, now);
  if (d < 0) return { kind: 'late', days: d, text: `${-d} day${d === -1 ? '' : 's'} late` };
  if (d === 0) return { kind: 'today', days: 0, text: b.autopay ? 'Autopay today' : 'Due today' };
  if (d === 1) return { kind: 'soon', days: 1, text: b.autopay ? 'Autopay tomorrow' : 'Due tomorrow' };
  return { kind: d <= 7 ? 'soon' : 'later', days: d, text: `${b.autopay ? 'Autopay' : 'Due'} in ${d} days` };
}
/** Paid: kept in its history, and its due date moved on (a one-off stops). Mutates and returns it. */
export function pay(b, { at = Date.now(), amount = b.amount, auto = false } = {}) {
  b.paid = [{ at, amount: round2(Number(amount) || 0), due: b.due, ...(auto ? { auto: true } : {}) }, ...b.paid].slice(0, 120);
  const nx = nextDue(b.due, b.freq, b.day); if (nx) b.due = nx; else b.active = false; b.edited = Date.now(); return b;
}
/** Autopay: each one whose day has come is paid (on its due date), as many times as it's fallen due. → how many. */
export function catchUp(bills = [], now = Date.now()) {
  let count = 0; const today = dayKey(now);
  for (const b of bills) { let guard = 0; while (b.active && b.autopay && b.due <= today && guard++ < 60) { pay(b, { at: parse(b.due).getTime(), auto: true }); count++; } }
  return count;
}
/** Everything due in the next `days` days (repeats included), soonest first: [{ bill, due, amount }]; and late ones first. */
export function upcoming(bills = [], now = Date.now(), days = 30) {
  const end = dayKey(now + days * DAY); const out = [];
  for (const b of bills.filter((x) => x.active)) { let due = b.due; let guard = 0; while (due && due <= end && guard++ < 60) { out.push({ bill: b, due, amount: b.amount }); if (b.freq === 'once') break; due = nextDue(due, b.freq, b.day); } }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.bill.name.localeCompare(b.bill.name));
}
/** Reminders (lib/reminders.js): `remind` days ahead at 9, and on the day (not for autopay); a free trial ending, 2 days ahead. */
export function billReminders(data) {
  const out = []; const at9 = (k, back = 0) => { const d = parse(k); d.setDate(d.getDate() - back); d.setHours(9, 0, 0, 0); return d.getTime(); };
  for (const b of (data?.bills ?? []).filter((x) => x.active)) {
    const money = `$${Number(b.amount).toFixed(2).replace(/\.00$/, '')}`;
    if (b.remind > 0) out.push({ id: `bills:${b.id}:${b.due}:ahead`, at: at9(b.due, b.remind), title: `🧾 ${b.name} ${b.autopay ? 'autopays' : 'is due'} in ${b.remind} day${b.remind === 1 ? '' : 's'}`, body: `${money} on ${parse(b.due).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`, url: '#/bills' });
    if (!b.autopay) out.push({ id: `bills:${b.id}:${b.due}:day`, at: at9(b.due), title: `🧾 ${b.name} is due today`, body: `${money} · tap ✓ Paid in Bills once it's done`, url: '#/bills' });
    if (b.trial && b.trial >= dayKey(Date.now() - 7 * DAY)) out.push({ id: `bills:${b.id}:trial:${b.trial}`, at: at9(b.trial, 2), title: `🧾 ${b.name}'s free trial ends in 2 days`, body: `Cancel by ${parse(b.trial).toLocaleDateString([], { month: 'short', day: 'numeric' })} if you don't want to pay ${money}.`, url: '#/bills' });
  }
  return out;
}
