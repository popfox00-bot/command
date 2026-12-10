// Inventory (Productivity): what you own and where it is: each thing's room, kind, value (and how many), brand,
// model and serial number, where and when you bought it, its warranty, a photo and the receipt's photo. 📷 Scan the
// receipt and its price, date and store are read on this phone to fill in. Find anything by any word; see what it's
// all worth by room and kind; warranties ending soon (reminders in Settings → 🔔); a report to print or a CSV for your
// insurer. The list is kept on this phone; photos stay on this phone.
import { takeIntent } from '../../lib/intents.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { remindersChanged } from '../../lib/reminders.js';
import { record } from '../../lib/activity-mod.js';
import { money } from '../budget/budget-core.js';
import { ROOMS, KINDS, kindOf, newItem, worth, find, totals, warrantyOf, plusMonths, toCSV, dayKey } from './inventory-core.js';

css(new URL('./inventory.css', import.meta.url));
export const KEY = 'cc.inventory';
const pkey = (what, id) => `cc.inventory.${what}.${id}`;

/** A picked photo made small (longest side `max`) → { buf, type }. */
async function shrink(file, max) {
  let blob = file;
  try { const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); blob = await new Promise((r) => c.toBlob((b) => r(b ?? file), 'image/jpeg', 0.85)); } catch { /* keep it as it is */ }
  return { buf: await blob.arrayBuffer(), type: blob.type || 'image/jpeg' };
}

export function mount(host) {
  const data = { items: [], removed: [], ...(store.json(KEY, null) ?? {}) };
  const save = (i) => { if (i) i.edited = Date.now(); store.set(KEY, JSON.stringify(data)); remindersChanged(); };
  let view = { name: 'home' }; let q = ''; let room = ''; let msg = ''; let reading = '';
  { const it = takeIntent('inventory'); if (it?.action === 'add') view = { name: 'new', item: newItem() }; else if (it?.action === 'open' && data.items.some((i) => i.id === it.id)) view = { name: 'item', id: it.id }; }
  const urls = new Map(); const root = el('div', { class: 'inv' }); host.append(root);
  const go = (v) => { view = v; msg = ''; reading = ''; draw(); window.scrollTo?.(0, 0); };
  const photoUrl = async (what, id) => { const k = pkey(what, id); if (urls.has(k)) return urls.get(k); const v = await idb.get(k).catch(() => null); const u = v?.buf ? URL.createObjectURL(new Blob([v.buf], { type: v.type })) : ''; urls.set(k, u); return u; };
  const forget = (what, id) => { const k = pkey(what, id); const u = urls.get(k); if (u) URL.revokeObjectURL(u); urls.delete(k); };
  const thumb = (i, cls = '') => { const n = el('span', { class: `inv-thumb ${cls}`, 'aria-hidden': 'true', text: kindOf(i.kind).icon }); if (i.photo) photoUrl('photo', i.id).then((u) => { if (u) { n.textContent = ''; n.style.backgroundImage = `url("${u}")`; } }); return n; };
  const rooms = () => [...new Set([...ROOMS, ...data.items.map((i) => i.room).filter(Boolean)])];

  function homeView() {
    const t = totals(data.items); const list = find(data.items, q).filter((i) => !room || i.room === room);
    // (Vehicles with a value set in Garage count with what you own.)
    const cars = (store.json('cc.garage', null)?.vehicles ?? []).filter((v) => v.value > 0); const carsWorth = cars.reduce((s, v) => s + v.value, 0);
    const ending = data.items.filter((i) => warrantyOf(i).kind === 'ending');
    const groups = new Map(); for (const i of [...list].sort((a, b) => a.name.localeCompare(b.name))) { const k = i.room || 'Other'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
    const search = el('input', { type: 'search', value: q, placeholder: 'Find anything (name, brand, serial, room…)', 'aria-label': 'Find', class: 'inv-search' });
    search.addEventListener('input', () => { q = search.value; const pos = search.selectionStart; draw(); const s = root.querySelector('.inv-search'); s?.focus(); s?.setSelectionRange(pos, pos); });
    return [
      el('section', { class: 'card inv-sum', 'aria-label': 'What it\'s worth' },
        el('div', { class: 'inv-tiles' },
          el('div', { class: 'inv-tile' }, el('span', { class: 'small muted', text: 'Worth in all' }), el('strong', { text: money(t.total + carsWorth) }), carsWorth ? el('span', { class: 'small muted', text: `with ${money(carsWorth)} in vehicles` }) : null),
          el('div', { class: 'inv-tile' }, el('span', { class: 'small muted', text: 'Things' }), el('strong', { text: String(t.count) })),
          el('div', { class: 'inv-tile' }, el('span', { class: 'small muted', text: 'Under warranty' }), el('strong', { text: String(data.items.filter((i) => ['on', 'ending'].includes(warrantyOf(i).kind)).length) }))),
        msg ? el('p', { class: 'small inv-msg', role: 'status', text: msg }) : null,
        el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: '＋ Add', onclick: () => go({ name: 'new', item: newItem({ room: room || 'Living room' }) }) }),
          data.items.length ? el('button', { type: 'button', class: 'btn', text: '📄 Report', onclick: () => go({ name: 'report' }) }) : null,
          data.items.length ? el('button', { type: 'button', class: 'btn', text: '⬇ CSV', onclick: () => { const a = el('a', { href: URL.createObjectURL(new Blob([toCSV(data.items)], { type: 'text/csv' })), download: `Home inventory ${dayKey()}.csv` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }) : null)),
      ending.length ? el('p', { class: 'inv-alert', role: 'alert', text: `⏳ Warranty ending soon: ${ending.map((i) => `${i.name} (${warrantyOf(i).days} days)`).join(', ')}` }) : null,
      data.items.length ? el('section', { class: 'card', 'aria-label': 'Things' },
        search,
        el('div', { class: 'inv-chips', role: 'group', 'aria-label': 'Room' }, el('button', { type: 'button', class: `inv-chip${room ? '' : ' on'}`, 'aria-pressed': String(!room), text: 'All rooms', onclick: () => { room = ''; draw(); } }),
          t.byRoom.map(([r, , c]) => el('button', { type: 'button', class: `inv-chip${room === r ? ' on' : ''}`, 'aria-pressed': String(room === r), text: `${r} · ${c}`, onclick: () => { room = room === r ? '' : r; draw(); } }))),
        list.length ? [...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([r, items]) => el('div', { class: 'inv-group' }, el('h3', {}, el('span', { text: r }), el('span', { class: 'small muted', text: money(items.reduce((s, i) => s + worth(i), 0)) })),
          el('ul', { class: 'inv-list' }, items.map((i) => { const w = warrantyOf(i); return el('li', {}, el('button', { type: 'button', class: 'inv-open', 'aria-label': `${i.name}: its page`, onclick: () => go({ name: 'item', id: i.id }) }, thumb(i),
            el('span', { class: 'inv-text' }, el('strong', { text: i.qty > 1 ? `${i.name} ×${i.qty}` : i.name }), el('span', { class: 'small muted', text: [i.brand, i.model].filter(Boolean).join(' ') || kindOf(i.kind).name }), w.kind === 'ending' || w.kind === 'on' ? el('span', { class: `small inv-w ${w.kind}`, text: w.kind === 'ending' ? `⏳ ${w.text}` : '🛡️ Warranty' }) : null),
            el('span', { class: 'inv-val', text: worth(i) ? money(worth(i)) : '' }))); })))) : el('p', { class: 'small muted', text: 'Nothing matches.' })) : el('section', { class: 'card' }, el('p', { class: 'muted', text: 'List what you own, room by room: for insurance, warranties, and "where did I put…". Start with the things worth the most.' })),
      cars.length ? el('section', { class: 'card', 'aria-label': 'Vehicles' }, el('h3', {}, el('span', { text: '🚗 Vehicles (from Garage)' }), el('span', { class: 'small muted', text: money(carsWorth) })),
        el('ul', { class: 'inv-list' }, cars.map((v) => el('li', {}, el('a', { class: 'inv-open', href: '#/garage', 'aria-label': `${[v.year, v.make, v.model].join(' ')}: in Garage` }, el('span', { class: 'inv-text' }, el('strong', { text: [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ') }), el('span', { class: 'small muted', text: v.vin ? `VIN ${v.vin}` : 'Its value is set in Garage → Costs' })), el('span', { class: 'inv-val', text: money(v.value) })))))) : null,
      t.byKind.length > 1 ? el('section', { class: 'card', 'aria-label': 'By kind' }, el('h3', { text: 'Worth by kind' }),
        el('ul', { class: 'inv-kinds' }, t.byKind.filter(([, w]) => w > 0).map(([k, w, c]) => el('li', {}, el('span', { text: `${kindOf(k).icon} ${kindOf(k).name} (${c})` }), el('span', { class: 'inv-bar' }, el('span', { style: { width: `${Math.round((w / (t.total || 1)) * 100)}%` } })), el('strong', { text: money(w) }))))) : null,
    ];
  }

  async function scan(file, apply) {
    reading = 'Reading the receipt… (on this phone)'; draw();
    try {
      const { textFromImage } = await import('../rap/rap-import.js'); const { readReceipt } = await import('../garage/garage-core.js');
      const text = await textFromImage(file, (p) => { const s = root.querySelector('.inv-reading'); if (s) s.textContent = `Reading the receipt… ${Math.round(p * 100)}%`; });
      const r = readReceipt(text); apply(r);
      reading = text ? `Read: ${[r.vendor, r.amount != null ? money(r.amount) : null, r.date].filter(Boolean).join(' · ') || 'nothing clear'}. Check it below.` : 'Couldn\'t read any words on it.';
    } catch (e) { reading = `Couldn't read it: ${e.message}`; }
  }

  function form(i, fresh) {
    const d = { ...i, ...(view.draft ?? {}) }; const pend = view.pend ?? (view.pend = {});
    const field = (label, input, cls = '') => el('label', { class: `field ${cls}` }, el('span', { text: label }), input);
    const inp = (k, attrs = {}) => { const n = el('input', { type: 'text', value: d[k] ?? '', 'aria-label': attrs['aria-label'] ?? k, ...attrs }); n.addEventListener('input', () => { (view.draft ??= {})[k] = n.value; }); return n; };
    const roomIn = inp('room', { list: 'inv-rooms', maxlength: '30', 'aria-label': 'Room' });
    const kind = el('select', { 'aria-label': 'Kind', onchange: (e) => { (view.draft ??= {}).kind = e.target.value; } }, KINDS.map((k) => el('option', { value: k.id, selected: d.kind === k.id }, `${k.icon} ${k.name}`)));
    const bought = inp('bought', { type: 'date', 'aria-label': 'Bought' }); const warranty = inp('warranty', { type: 'date', 'aria-label': 'Warranty until' });
    const months = (m) => el('button', { type: 'button', class: 'btn small-btn ghost', text: m === 12 ? '1 year' : `${m / 12} years`, onclick: () => { const from = bought.value || dayKey(); warranty.value = plusMonths(from, m); (view.draft ??= {}).warranty = warranty.value; } });
    const pick = (what, label) => { const f = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': label, onchange: async () => { const file = f.files?.[0]; f.value = ''; if (!file) return; pend[what] = await shrink(file, what === 'receipt' ? 1600 : 1000);
      if (what === 'receipt') { await scan(file, (r) => { const dr = (view.draft ??= {}); if (r.amount != null && !Number(d.value)) dr.value = String(r.amount); if (r.date && !d.bought) dr.bought = r.date; if (r.vendor && !d.store) dr.store = r.vendor; }); } draw(); } });
      return [f, el('button', { type: 'button', class: 'btn small-btn', text: label, onclick: () => f.click() })]; };
    const keep = async () => {
      const dr = view.draft ?? {}; const nm = String(dr.name ?? i.name).trim(); if (!nm) return;
      Object.assign(i, { ...dr, name: nm, room: String(dr.room ?? i.room).trim() || 'Other', value: Math.round(Math.max(0, Number(dr.value ?? i.value) || 0) * 100) / 100, qty: Math.max(1, Math.round(Number(dr.qty ?? i.qty) || 1)) });
      for (const what of ['photo', 'receipt']) if (pend[what]) { await idb.set(pkey(what, i.id), pend[what]); forget(what, i.id); i[what] = true; }
      if (fresh) { data.items.push(i); record('inventory:add'); } save(i); go(fresh ? { name: 'home' } : { name: 'item', id: i.id }); msg = fresh ? `Added ${i.name}.` : 'Saved.'; draw();
    };
    return el('section', { class: 'card inv-form', 'aria-label': fresh ? 'New item' : 'Edit item' },
      el('datalist', { id: 'inv-rooms' }, rooms().map((r) => el('option', { value: r }))),
      field('What it is', inp('name', { maxlength: '60', 'aria-label': 'Name', placeholder: 'TV, sofa, bike…' })),
      el('div', { class: 'inv-two' }, field('Room', roomIn), field('Kind', kind)),
      el('div', { class: 'inv-two' }, field('Value each ($)', inp('value', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', 'aria-label': 'Value each' })), field('How many', inp('qty', { type: 'number', min: '1', step: '1', inputmode: 'numeric', 'aria-label': 'How many' }))),
      el('div', { class: 'inv-two' }, field('Brand', inp('brand', { maxlength: '40', 'aria-label': 'Brand' })), field('Model', inp('model', { maxlength: '40', 'aria-label': 'Model' }))),
      field('Serial number', inp('serial', { maxlength: '60', 'aria-label': 'Serial number', autocapitalize: 'characters' })),
      el('div', { class: 'inv-two' }, field('Bought', bought), field('Store', inp('store', { maxlength: '40', 'aria-label': 'Store' }))),
      field('Warranty until', warranty), el('div', { class: 'row wrap inv-months' }, el('span', { class: 'small muted', text: 'From when bought:' }), months(12), months(24), months(36)),
      field('Note', (() => { const n = el('textarea', { rows: 2, maxlength: '400', 'aria-label': 'Note', placeholder: 'Where exactly, condition, what it came with…' }, d.note ?? ''); n.addEventListener('input', () => { (view.draft ??= {}).note = n.value; }); return n; })()),
      el('div', { class: 'row wrap' }, ...pick('photo', pend.photo || i.photo ? '📷 New photo' : '📷 Photo'), ...pick('receipt', pend.receipt || i.receipt ? '🧾 New receipt' : '🧾 Scan receipt'),
        pend.photo ? el('span', { class: 'small inv-ok', text: '✓ Photo' }) : null, pend.receipt ? el('span', { class: 'small inv-ok', text: '✓ Receipt' }) : null),
      reading ? el('p', { class: 'small inv-reading', role: 'status', text: reading }) : null,
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: fresh ? 'Add' : 'Save', onclick: keep }), el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: () => go(fresh ? { name: 'home' } : { name: 'item', id: i.id }) })));
  }

  function itemView(i) {
    const w = warrantyOf(i); const row = (k, v) => (v ? el('div', { class: 'inv-kv' }, el('span', { class: 'small muted', text: k }), el('span', { text: v })) : null);
    const big = el('div', { class: 'inv-photo', 'aria-hidden': 'true', text: kindOf(i.kind).icon }); if (i.photo) photoUrl('photo', i.id).then((u) => { if (u) { big.textContent = ''; big.style.backgroundImage = `url("${u}")`; } });
    return [el('section', { class: 'card inv-page', 'aria-label': 'Item' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Inventory', onclick: () => go({ name: 'home' }) }),
      big, el('h2', { text: i.qty > 1 ? `${i.name} ×${i.qty}` : i.name }),
      el('p', { class: 'small muted', text: `${kindOf(i.kind).icon} ${kindOf(i.kind).name} · 📍 ${i.room}` }),
      msg ? el('p', { class: 'small inv-msg', role: 'status', text: msg }) : null,
      w.kind !== 'none' ? el('p', { class: `inv-w ${w.kind}`, text: `${w.kind === 'over' ? '' : '🛡️ '}${w.text}` }) : null,
      el('div', { class: 'inv-kvs' }, row('Value', worth(i) ? (i.qty > 1 ? `${money(i.value)} each · ${money(worth(i))}` : money(i.value)) : ''), row('Brand', i.brand), row('Model', i.model), row('Serial', i.serial),
        row('Bought', i.bought ? new Date(`${i.bought}T12:00`).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : ''), row('Store', i.store)),
      i.note ? el('p', { class: 'inv-note', text: i.note }) : null,
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn', text: '✎ Edit', onclick: () => go({ name: 'edit', id: i.id }) }),
        i.receipt ? el('button', { type: 'button', class: 'btn', text: '🧾 Receipt', onclick: async () => { const u = await photoUrl('receipt', i.id); if (u) window.open(u, '_blank', 'noopener'); } }) : null,
        el('button', { type: 'button', class: 'btn ghost inv-danger', text: 'Remove', onclick: async () => { if (!confirm(`Remove ${i.name}?`)) return; data.items = data.items.filter((x) => x !== i); data.removed = [...(data.removed ?? []), i.id].slice(-300); for (const w2 of ['photo', 'receipt']) { await idb.del(pkey(w2, i.id)).catch(() => {}); forget(w2, i.id); } save(); go({ name: 'home' }); } })))];
  }

  function reportView() {
    const t = totals(data.items); const byRoom = new Map(); for (const i of data.items) { const k = i.room || 'Other'; if (!byRoom.has(k)) byRoom.set(k, []); byRoom.get(k).push(i); }
    return [el('section', { class: 'card inv-report', 'aria-label': 'Report' },
      el('div', { class: 'row wrap inv-noprint' }, el('button', { type: 'button', class: 'linkish', text: '‹ Inventory', onclick: () => go({ name: 'home' }) }), el('button', { type: 'button', class: 'btn primary small-btn', text: '🖨 Print or save as PDF', onclick: () => window.print() })),
      el('h2', { text: 'Home inventory' }), el('p', { class: 'small', text: `${new Date().toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' })} · ${t.count} things · ${money(t.total)}` }),
      [...byRoom].sort((a, b) => b[1].reduce((x, i) => x + worth(i), 0) - a[1].reduce((x, i) => x + worth(i), 0)).map(([r, items]) => el('div', { class: 'inv-rgroup' }, el('h3', { text: `${r} · ${money(items.reduce((s, i) => s + worth(i), 0))}` }),
        el('table', { class: 'inv-table' }, el('thead', {}, el('tr', {}, ['Item', 'Brand / model', 'Serial', 'Bought', 'Value'].map((h) => el('th', { text: h })))),
          el('tbody', {}, items.map((i) => el('tr', {}, el('td', { text: i.qty > 1 ? `${i.name} ×${i.qty}` : i.name }), el('td', { text: [i.brand, i.model].filter(Boolean).join(' ') }), el('td', { text: i.serial || '' }), el('td', { text: i.bought || '' }), el('td', { text: worth(i) ? money(worth(i)) : '' }))))))))];
  }

  function draw() {
    const i = view.id ? data.items.find((x) => x.id === view.id) : null;
    fill(root, ...(view.name === 'new' ? [form(view.item, true)] : view.name === 'edit' && i ? [form(i, false)] : view.name === 'item' && i ? itemView(i) : view.name === 'report' ? reportView() : homeView()));
  }
  const onLayout = () => { const f = store.json(KEY, null); if (f?.items) { data.items = f.items; data.removed = f.removed ?? []; draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => { window.removeEventListener('cc-layout', onLayout); for (const u of urls.values()) if (u) URL.revokeObjectURL(u); };
}
