// Checklists' rules, apart from the screen: lists you use again and again (a gym bag, leaving the house, a travel
// day), each item ticked off and all unticked to start over; a few ready-made ones to start from.

const id = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const TEMPLATES = [
  ['🏋️', 'Gym bag', ['Water bottle', 'Towel', 'Headphones', 'Shoes', 'Change of clothes', 'Lock', 'Deodorant']],
  ['🚪', 'Leaving the house', ['Keys', 'Wallet', 'Phone', 'Stove off', 'Lights off', 'Windows shut', 'Door locked']],
  ['✈️', 'Travel day', ['ID / passport', 'Boarding pass', 'Charger', 'Headphones', 'Snacks', 'Meds', 'Water bottle (empty)']],
  ['🌙', 'Before bed', ['Phone charging', 'Alarm set', 'Doors locked', 'Tomorrow\'s clothes out', 'Water by the bed']],
];
/** A new list (optionally from a template's items). */
export const newList = ({ icon = '📋', name = 'New list', items = [] } = {}, now = Date.now()) => ({ id: id('l'), icon, name, items: items.map((t) => ({ id: id('i'), text: t, done: false })), added: now, edited: now });
/** An item added (none twice, by its words). → the items. */
export function addItem(items, text) { const t = String(text).trim().slice(0, 80); return !t || items.some((x) => x.text.toLowerCase() === t.toLowerCase()) ? items : [...items, { id: id('i'), text: t, done: false }]; }
/** { done, total }. */
export const progress = (l) => ({ done: l.items.filter((x) => x.done).length, total: l.items.length });
/** Every item unticked. */
export const resetList = (l) => ({ ...l, items: l.items.map((x) => ({ ...x, done: false })) });
/** An item moved by `by` (−1 up, +1 down). */
export function moveItem(items, itemId, by) { const i = items.findIndex((x) => x.id === itemId); const j = i + by; if (i < 0 || j < 0 || j >= items.length) return items; const out = [...items]; [out[i], out[j]] = [out[j], out[i]]; return out; }
