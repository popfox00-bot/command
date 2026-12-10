// Links between notes, and from a note to things in the other apps, apart from the screen. A note links another by
// its title in double brackets ([[Packing ideas]]); it mentions a bill, a trip, something you own, a recipe, a
// checklist, a plant, a vehicle or a Focus task by its name (whole words, any case), and those show under the note
// to open in a tap. Notes that link to a note show as "linked from". Everything read from what's on this phone.

/** Things in the other apps a note can mention: [{ kind, app, name, intent? }], from each app's stored data. */
export function linkables(get) {
  const out = []; const add = (kind, app, name, intent = null) => { if (name && String(name).trim().length >= 3) out.push({ kind, app, name: String(name).trim(), intent }); };
  for (const b of get('cc.bills')?.bills ?? []) add('Bill', 'bills', b.name, { app: 'bills', data: { action: 'open', id: b.id } });
  for (const t of get('cc.world')?.trips ?? []) add('Trip', 'world', t.name);
  for (const i of get('cc.inventory')?.items ?? []) add('Thing you own', 'inventory', i.name, { app: 'inventory', data: { action: 'open', id: i.id } });
  for (const r of get('cc.recipes')?.recipes ?? []) add('Recipe', 'recipes', r.title, { app: 'recipes', data: { action: 'open', id: r.id } });
  for (const l of get('cc.checklists')?.lists ?? []) add('Checklist', 'checklists', l.name);
  for (const p of get('cc.plants')?.plants ?? []) add('Plant', 'plants', p.name);
  for (const v of get('cc.garage')?.vehicles ?? []) { add('Vehicle', 'garage', [v.make, v.model].filter(Boolean).join(' ')); }
  for (const t of get('cc.focus')?.tasks ?? []) add('Focus task', 'focus', t.name);
  return out;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Titles in [[double brackets]] in a text, in order, each once. */
export function bracketed(text) { const out = []; for (const m of String(text ?? '').matchAll(/\[\[([^\]\n]{1,120})\]\]/g)) { const t = m[1].trim(); if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t); } return out; }
/** The notes a note links to (by bracketed title), and titles that match no note. → { notes, missing }. */
export function noteLinks(note, notes) {
  const titles = bracketed(`${note.title ?? ''}\n${note.body ?? ''}\n${(note.checklist ?? []).map((c) => c.text).join('\n')}`); const found = []; const missing = [];
  for (const t of titles) { const n = notes.find((x) => x !== note && x.id !== note.id && (x.title ?? '').trim().toLowerCase() === t.toLowerCase()); if (n) found.push(n); else missing.push(t); }
  return { notes: found, missing };
}
/** Notes that link to this one. */
export function backlinks(note, notes) {
  const t = (note.title ?? '').trim().toLowerCase(); if (!t) return [];
  return notes.filter((x) => x.id !== note.id && bracketed(`${x.title ?? ''}\n${x.body ?? ''}\n${(x.checklist ?? []).map((c) => c.text).join('\n')}`).some((b) => b.toLowerCase() === t));
}
/** The app things a note's text mentions by name (whole words), longest names first so "Netflix Premium" beats "Netflix". */
export function mentions(note, items) {
  const text = `${note.title ?? ''}\n${note.body ?? ''}\n${(note.checklist ?? []).map((c) => c.text).join('\n')}`.replace(/\[\[[^\]]*\]\]/g, ' ');
  const out = []; let rest = text;
  for (const it of [...items].sort((a, b) => b.name.length - a.name.length)) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${esc(it.name)}(?=$|[^\\p{L}\\p{N}])`, 'iu');
    if (re.test(rest)) { out.push(it); rest = rest.replace(new RegExp(esc(it.name), 'giu'), ' '); }
  }
  return out;
}
