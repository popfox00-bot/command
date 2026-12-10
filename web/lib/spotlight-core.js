// Spotlight's rules, apart from the screen: what's searched (apps, Settings' cards, and what you keep in Notes,
// Calendar, Bills, Inventory, Recipes, Checklists, Events, Plants), how a match is ranked, and sums typed in.

/** Settings' cards: [id, title, words] (opened at #/settings/<id>). */
export const SETTINGS = [['home', 'Edit Home Screen', 'apps order hide folders badges'], ['dock', 'Dock', 'favorites'], ['background', 'Background', 'wallpaper picture'], ['storage', 'Storage', 'space'], ['reminders', 'Reminders', 'notifications alerts'], ['voice', 'Voice', 'assistant speech setup'], ['diagnostics', 'Diagnostics', 'problems errors'], ['suggest', 'Suggest Improvements', 'ideas feedback']];

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** How well an item matches: 3 its title starts with the words, 2 a word in its title does, 1 elsewhere, 0 not. */
export function score(q, title, more = '') {
  const words = norm(q).split(/\s+/).filter(Boolean); if (!words.length) return 0;
  const t = norm(title); const all = `${t} ${norm(more)}`;
  if (!words.every((w) => all.includes(w))) return 0;
  if (t.startsWith(words.join(' '))) return 3;
  return words.every((w) => t.split(/[^a-z0-9]+/).some((x) => x.startsWith(w))) ? 2 : 1;
}
/**
 * Everything that matches, best first, at most `per` of each kind: [{ kind, title, sub, app, go: { hash, intent? } }].
 * `data`: { apps: [{ id, name, note, href }], notes, events, bills, items, recipes, lists, saved, plants }.
 */
export function search(q, data, { per = 5 } = {}) {
  const out = [];
  const add = (kind, rows) => { out.push(...rows.filter((r) => r.score).sort((a, b) => b.score - a.score).slice(0, per).map((r) => ({ kind, ...r }))); };
  add('Apps', (data.apps ?? []).map((a) => ({ score: score(q, a.name, a.note) + 1, title: a.name, sub: a.note ?? '', app: a.id, go: { hash: a.href } })).map((r) => ({ ...r, score: r.score > 1 ? r.score : 0 })));
  add('Settings', SETTINGS.map(([id, t, w]) => ({ score: score(q, t, w), title: t, sub: 'Settings', app: 'settings', go: { hash: `#/settings/${id}` } })));
  add('Notes', (data.notes ?? []).map((n) => ({ score: score(q, n.title || firstLine(n.body), `${n.body ?? ''} ${(n.checklist ?? []).map((c) => c.text).join(' ')}`), title: n.title || firstLine(n.body) || 'Untitled note', sub: snippet(n.body, q), app: 'notes', go: { hash: '#/notes', intent: { app: 'notes', data: { action: 'open', id: n.id } } } })));
  add('Calendar', (data.events ?? []).map((e) => ({ score: score(q, e.title, `${e.location ?? ''} ${e.notes ?? ''}`), title: e.title, sub: [e.date, e.allDay ? 'all day' : e.start, e.location].filter(Boolean).join(' · '), app: 'calendar', go: { hash: '#/calendar' } })));
  add('Bills', (data.bills ?? []).map((b) => ({ score: score(q, b.name, b.note), title: b.name, sub: `$${Number(b.amount || 0).toFixed(2)} · due ${b.due}`, app: 'bills', go: { hash: '#/bills', intent: { app: 'bills', data: { action: 'open', id: b.id } } } })));
  add('Inventory', (data.items ?? []).map((i) => ({ score: score(q, i.name, `${i.brand ?? ''} ${i.model ?? ''} ${i.serial ?? ''} ${i.room ?? ''} ${i.note ?? ''}`), title: i.name, sub: [i.room, [i.brand, i.model].filter(Boolean).join(' ')].filter(Boolean).join(' · '), app: 'inventory', go: { hash: '#/inventory', intent: { app: 'inventory', data: { action: 'open', id: i.id } } } })));
  add('Recipes', (data.recipes ?? []).map((r) => ({ score: score(q, r.title, (r.ingredients ?? []).join(' ')), title: r.title, sub: `Serves ${r.servings ?? '?'}`, app: 'recipes', go: { hash: '#/recipes' } })));
  add('Checklists', (data.lists ?? []).map((l) => ({ score: score(q, l.name, (l.items ?? []).map((x) => x.text).join(' ')), title: l.name, sub: `${(l.items ?? []).length} items`, app: 'checklists', go: { hash: '#/checklists' } })));
  add('Events', (data.saved ?? []).map((s) => ({ score: score(q, s.event?.name, `${s.event?.venue ?? ''} ${s.event?.city ?? ''}`), title: s.event?.name ?? '', sub: [s.event?.date, s.event?.venue].filter(Boolean).join(' · '), app: 'events', go: { hash: '#/events', intent: { app: 'events', data: { action: 'saved' } } } })));
  add('Plants', (data.plants ?? []).map((p) => ({ score: score(q, p.name, p.where), title: p.name, sub: p.where ?? '', app: 'plants', go: { hash: '#/plants' } })));
  return out;
}
const firstLine = (s) => String(s ?? '').split('\n').find((l) => l.trim())?.trim().slice(0, 60) ?? '';
/** A few words around the match. */
export function snippet(text, q) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim(); const w = norm(q).split(/\s+/)[0] ?? ''; const i = norm(s).indexOf(w);
  if (i < 0 || !w) return s.slice(0, 70); const a = Math.max(0, i - 25); return `${a ? '…' : ''}${s.slice(a, a + 70)}${a + 70 < s.length ? '…' : ''}`;
}

/** A sum typed in ("12*4 + 3", "15% of 80", "2^10"): its answer, or null. Only numbers and + − × ÷ ^ ( ) % — nothing run. */
export function calc(input) {
  let s = String(input).trim().toLowerCase().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/,/g, '');
  const pct = s.match(/^([\d.]+)\s*%\s*of\s*([\d.]+)$/); if (pct) return round(Number(pct[1]) / 100 * Number(pct[2]));
  if (!/^[\d.\s+\-*/^()%]+$/.test(s) || !/\d/.test(s) || !/[+\-*/^%]/.test(s.replace(/^-/, ''))) return null;
  s = s.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)'); const tokens = s.match(/\d+(?:\.\d+)?|[+\-*/^()]/g); if (!tokens) return null;
  let i = 0; const peek = () => tokens[i]; const next = () => tokens[i++];
  const expr = () => { let v = term(); while (peek() === '+' || peek() === '-') v = next() === '+' ? v + term() : v - term(); return v; };
  const term = () => { let v = power(); while (peek() === '*' || peek() === '/') v = next() === '*' ? v * power() : v / power(); return v; };
  const power = () => { const b = unary(); return peek() === '^' ? (next(), b ** power()) : b; };
  const unary = () => (peek() === '-' ? (next(), -unary()) : peek() === '+' ? (next(), unary()) : atom());
  const atom = () => { const t = next(); if (t === '(') { const v = expr(); if (next() !== ')') throw new Error('('); return v; } const n = Number(t); if (!Number.isFinite(n)) throw new Error('num'); return n; };
  try { const v = expr(); return i === tokens.length && Number.isFinite(v) ? round(v) : null; } catch { return null; }
}
const round = (v) => Math.round(v * 1e10) / 1e10;
