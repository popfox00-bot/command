// Storage (Productivity): the pure parts. A pie chart's slices and plain names for what's kept on the phone.

/**
 * A pie's slices from parts [{ name, bytes }] (the biggest first; slices under `min` of the whole put
 * together as "Other"): [{ name, bytes, share, start, end }] with start/end as fractions of the circle.
 */
export function slices(parts, { min = 0.015 } = {}) {
  const live = parts.filter((p) => p.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  const total = live.reduce((a, p) => a + p.bytes, 0); if (!total) return [];
  const big = live.filter((p) => p.bytes / total >= min); const small = live.filter((p) => p.bytes / total < min);
  const list = small.length > 1 ? [...big, { name: 'Other', bytes: small.reduce((a, p) => a + p.bytes, 0), others: small.map((p) => p.name) }] : live;
  let at = 0;
  return list.map((p) => { const share = p.bytes / total; const out = { ...p, share, start: at, end: at + share }; at += share; return out; });
}

/** A share as people read it: "42%", "0.4%", "<0.1%". */
export function pct(share) {
  const v = share * 100;
  if (v > 0 && v < 0.1) return '<0.1%';
  if (v >= 99.5 && v < 100) return `${v.toFixed(1)}%`;
  return `${v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)}%`;
}

/** A plain name for something kept on the phone, from its key. */
export function itemName(key) {
  const k = String(key);
  if (k.startsWith('draw.')) return `Drawing (${k.slice(5)})`;
  if (k.startsWith('notes.')) return `Notes: ${k.slice(6)}`;
  if (k.startsWith('grocery.')) return 'Grocery list';
  if (k.startsWith('calendar.')) return `Calendar: ${k.slice(9)}`;
  if (/\.session$/.test(k)) return `Unsaved work: ${k.replace(/\.session$/, '')}`;
  return k;
}
