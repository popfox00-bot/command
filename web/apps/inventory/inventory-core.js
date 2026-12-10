// Inventory's rules, apart from the screen: rooms and kinds, finding things, what it's all worth (by room and kind),
// warranties (running, ending within 30 days, over), and the list as CSV for insurance.

export const ROOMS = ['Living room', 'Kitchen', 'Bedroom', 'Bathroom', 'Office', 'Dining room', 'Garage', 'Closet', 'Basement', 'Attic', 'Storage unit', 'Car', 'Other'];
export const KINDS = [['electronics', '💻', 'Electronics'], ['appliances', '🔌', 'Appliances'], ['furniture', '🛋️', 'Furniture'], ['jewelry', '💍', 'Jewelry & watches'], ['tools', '🧰', 'Tools'], ['clothing', '👕', 'Clothing'], ['sports', '🚲', 'Sports & outdoors'], ['kitchen', '🍳', 'Kitchenware'], ['art', '🖼️', 'Art & decor'], ['music', '🎸', 'Instruments'], ['books', '📚', 'Books & media'], ['documents', '📄', 'Documents'], ['other', '📦', 'Other']]
  .map(([id, icon, name]) => ({ id, icon, name }));
export const kindOf = (id) => KINDS.find((k) => k.id === id) ?? KINDS.at(-1);
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const round2 = (n) => Math.round(n * 100) / 100;

let n = 0; const uid = () => `i${Date.now().toString(36)}${(n++).toString(36)}`;
export function newItem({ name = 'New item', room = 'Living room', kind = 'other', value = 0, qty = 1, bought = '', warranty = '', brand = '', model = '', serial = '', store = '', note = '' } = {}) {
  return { id: uid(), name, room, kind, value: round2(Math.max(0, Number(value) || 0)), qty: Math.max(1, Math.round(Number(qty) || 1)), bought, warranty, brand, model, serial, store, note, photo: false, receipt: false, added: Date.now(), edited: Date.now() };
}
/** One item's worth (value × how many). */
export const worth = (i) => round2((Number(i.value) || 0) * (Number(i.qty) || 1));
/** Find by any of its words: name, brand, model, serial, room, kind, store, note. */
export function find(items = [], q = '') {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return items;
  return items.filter((i) => { const hay = [i.name, i.brand, i.model, i.serial, i.room, kindOf(i.kind).name, i.store, i.note].join(' ').toLowerCase(); return words.every((w) => hay.includes(w)); });
}
/** What it's all worth: { total, count, byRoom: [[room, worth, count]], byKind: [[kind, worth, count]] } (most first). */
export function totals(items = []) {
  const add = (m, k, i) => { const [w, c] = m.get(k) ?? [0, 0]; m.set(k, [round2(w + worth(i)), c + (i.qty || 1)]); };
  const rooms = new Map(); const kinds = new Map(); for (const i of items) { add(rooms, i.room || 'Other', i); add(kinds, i.kind || 'other', i); }
  const list = (m) => [...m].map(([k, [w, c]]) => [k, w, c]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
  return { total: round2(items.reduce((s, i) => s + worth(i), 0)), count: items.reduce((s, i) => s + (i.qty || 1), 0), byRoom: list(rooms), byKind: list(kinds) };
}
/** A warranty: { kind: 'none'|'on'|'ending'|'over', days, text }. */
export function warrantyOf(i, now = Date.now()) {
  if (!i.warranty) return { kind: 'none', days: 0, text: '' };
  const days = Math.round((new Date(`${i.warranty}T12:00`) - new Date(`${dayKey(now)}T12:00`)) / DAY);
  const when = new Date(`${i.warranty}T12:00`).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
  if (days < 0) return { kind: 'over', days, text: `Warranty ended ${when}` };
  if (days <= 30) return { kind: 'ending', days, text: days === 0 ? 'Warranty ends today' : `Warranty ends in ${days} day${days === 1 ? '' : 's'}` };
  return { kind: 'on', days, text: `Under warranty until ${when}` };
}
/** Warranty end from a purchase date and a number of months ("2026-03-15", 12 → "2027-03-15"). */
export function plusMonths(key, months) {
  const [y, m, d] = String(key).split('-').map(Number); if (!y || !months) return '';
  const last = new Date(y, m - 1 + Number(months) + 1, 0).getDate(); return dayKey(new Date(y, m - 1 + Number(months), Math.min(d, last), 12).getTime());
}
/** The list as CSV (a spreadsheet, or for an insurer). */
export function toCSV(items = []) {
  const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Name', 'Room', 'Kind', 'Brand', 'Model', 'Serial', 'Quantity', 'Value each', 'Total value', 'Bought', 'Store', 'Warranty until', 'Note'];
  return [head, ...items.map((i) => [i.name, i.room, kindOf(i.kind).name, i.brand, i.model, i.serial, i.qty, i.value, worth(i), i.bought, i.store, i.warranty, i.note])].map((r) => r.map(q).join(',')).join('\r\n');
}
/** Reminders (lib/reminders.js): a warranty ending in 30 days, and in a week. */
export function warrantyReminders(data) {
  const out = []; const at9 = (k, back) => { const d = new Date(`${k}T09:00`); d.setDate(d.getDate() - back); return d.getTime(); };
  for (const i of data?.items ?? []) {
    if (!i.warranty) continue;
    for (const back of [30, 7]) out.push({ id: `inventory:${i.id}:${i.warranty}:${back}`, at: at9(i.warranty, back), title: `📦 ${i.name}: warranty ends in ${back === 30 ? 'a month' : 'a week'}`, body: `Ends ${new Date(`${i.warranty}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}${i.store ? ` · from ${i.store}` : ''}. Anything to claim?`, url: '#/inventory' });
  }
  return out;
}
