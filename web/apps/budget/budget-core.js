// Budget's rules, apart from the screen: months, what's been spent in each category against its limit, the months
// before (for the chart), and Garage's costs (fill-ups and expenses) counted under Transport when that's on.

export const DEFAULT_CATS = [['groceries', 'Groceries', '🛒', 500], ['eating', 'Eating out', '🍔', 200], ['transport', 'Transport', '🚗', 250], ['bills', 'Bills', '💡', 600], ['fun', 'Fun', '🎉', 150], ['shopping', 'Shopping', '🛍️', 150], ['health', 'Health', '💊', 100], ['other', 'Other', '📦', 100]]
  .map(([id, name, icon, limit]) => ({ id, name, icon, limit }));
export const emptyBudget = () => ({ cats: DEFAULT_CATS.map((c) => ({ ...c })), entries: [], garage: true, edited: 0 });

/** "2027-03" for a time. */
export const monthOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
/** The month `by` months from `key` ("2027-01", −1 → "2026-12"). */
export function shiftMonth(key, by) { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + by, 1); return monthOf(d.getTime()); }
/** "March 2027". */
export const monthName = (key) => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 15).toLocaleDateString([], { month: 'long', year: 'numeric' }); };
/** Money: "$1,234.50" ("$12" when whole). */
export const money = (n) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Math.round(Math.abs(n) * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Garage's costs as entries (read-only): its fill-ups and expenses, under Transport. */
export function garageEntries(garage) {
  const out = [];
  for (const v of garage?.vehicles ?? []) {
    const name = [v.year, v.make, v.model].filter(Boolean).join(' ') || 'Vehicle';
    for (const f of v.fuel ?? []) if (f.cost) out.push({ id: `g:${f.id}`, at: f.at, amount: f.cost, cat: 'transport', note: `⛽ Fuel · ${name}`, garage: true });
    for (const e of v.expenses ?? []) if (e.amount) out.push({ id: `g:${e.id}`, at: e.at, amount: e.amount, cat: 'transport', note: `🔧 ${e.kind}${e.note ? `: ${e.note}` : ''} · ${name}`, garage: true });
  }
  return out;
}
/** Every entry to count: yours, and Garage's when that's on. */
/** Bills' payments as entries (read-only), under each bill's category. */
export const billsEntries = (bills) => (bills?.bills ?? []).flatMap((x) => (x.paid ?? []).filter((p) => p.amount > 0).map((p) => ({ id: `b:${x.id}:${p.at}`, at: p.at, amount: p.amount, cat: x.cat || 'bills', note: `${x.icon} ${x.name}${p.auto ? ' (autopay)' : ''}`, bills: true })));
/** Every entry to count: yours, Garage's when that's on, and Bills' payments when that's on. */
export const allEntries = (b, garage = null, bills = null) => [...b.entries, ...(b.garage ? garageEntries(garage) : []), ...(b.bills !== false ? billsEntries(bills) : [])];

/**
 * A month: { spent, limit, left, byCat: [{ ...cat, spent, left, over, pct }], entries (newest first) }.
 * Entries in a category that's gone count under Other.
 */
export function monthSummary(b, key, garage = null, bills = null) {
  const list = allEntries(b, garage, bills).filter((e) => monthOf(e.at) === key).sort((x, y) => y.at - x.at);
  const known = new Set(b.cats.map((c) => c.id)); const sums = new Map();
  for (const e of list) { const c = known.has(e.cat) ? e.cat : 'other'; sums.set(c, (sums.get(c) ?? 0) + e.amount); }
  const byCat = b.cats.map((c) => { const spent = round(sums.get(c.id) ?? 0); return { ...c, spent, left: round(c.limit - spent), over: spent > c.limit && c.limit > 0, pct: c.limit ? Math.min(100, Math.round((spent / c.limit) * 100)) : spent ? 100 : 0 }; });
  const spent = round(byCat.reduce((s, c) => s + c.spent, 0)); const limit = round(b.cats.reduce((s, c) => s + (Number(c.limit) || 0), 0));
  return { spent, limit, left: round(limit - spent), byCat, entries: list };
}
/** The last `n` months up to `key`: [{ key, label, spent }], oldest first. */
export function monthsBack(b, key, n = 6, garage = null, bills = null) {
  const all = allEntries(b, garage, bills); const out = [];
  for (let i = n - 1; i >= 0; i--) { const k = shiftMonth(key, -i); out.push({ key: k, label: monthName(k).slice(0, 3), spent: round(all.filter((e) => monthOf(e.at) === k).reduce((s, e) => s + e.amount, 0)) }); }
  return out;
}
const round = (n) => Math.round(n * 100) / 100;
/** An entry from what was typed: amount (dollars, "12.50" or "$12"), a category, a note, a day. → entry or null. */
export function newEntry({ amount, cat, note = '', day = '' }, now = Date.now()) {
  const a = Number(String(amount).replace(/[$,\s]/g, '')); if (!(a > 0) || a > 1e7) return null;
  const at = day ? Date.parse(`${day}T12:00:00`) : now;
  return { id: `b${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Number.isFinite(at) ? at : now, amount: round(a), cat, note: String(note).trim().slice(0, 80) };
}
