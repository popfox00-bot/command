// Plants (Productivity): your plants, each with how often it needs water, a photo of it, notes, and its care log
// (watered, fed, repotted, pruned, misted). The list shows the ones that need water first; 💧 in one tap. With
// reminders on (Settings → 🔔 Reminders), you're told the morning one's due. Kept on this phone (and your other
// devices, with your layout; photos stay on this phone). plants-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { remindersChanged } from '../../lib/reminders.js';
import { newPlant, dueText, byNeed, careFor, CARE, ACTIONS } from './plants-core.js';

css(new URL('./plants.css', import.meta.url));
export const KEY = 'cc.plants';
const photoKey = (id) => `cc.plants.photo.${id}`;

export function mount(host) {
  const data = { plants: [], ...(store.json(KEY, null) ?? {}) };
  const save = (p) => { if (p) p.edited = Date.now(); store.set(KEY, JSON.stringify(data)); remindersChanged(); };
  let view = { name: 'list' }; const urls = new Map(); let msg = '';
  const root = el('div', { class: 'pl' }); host.append(root);
  const go = (v) => { view = v; msg = ''; draw(); window.scrollTo?.(0, 0); };
  const photo = async (id) => { if (urls.has(id)) return urls.get(id); const v = await idb.get(photoKey(id)).catch(() => null); const u = v?.buf ? URL.createObjectURL(new Blob([v.buf], { type: v.type })) : ''; urls.set(id, u); return u; };
  const thumb = (p, cls) => { const n = el('span', { class: `pl-thumb ${cls ?? ''}`, 'aria-hidden': 'true', text: '🪴' }); photo(p.id).then((u) => { if (u) { n.textContent = ''; n.style.backgroundImage = `url("${u}")`; } }); return n; };

  function listView() {
    const list = byNeed(data.plants);
    const name = el('input', { type: 'text', maxlength: '40', 'aria-label': 'Plant name', placeholder: 'A plant (Monstera, Basil…)' });
    const every = el('input', { type: 'number', min: '1', max: '60', value: '7', inputmode: 'numeric', 'aria-label': 'Water every (days)' });
    const add = () => { const n = name.value.trim(); if (!n) { name.focus(); return; } const p = newPlant({ name: n, every: Math.max(1, Math.min(60, Math.round(Number(every.value)) || 7)) }); data.plants.push(p); save(p); msg = `Added ${n}: watered today, next in ${p.every} day${p.every === 1 ? '' : 's'}.`; draw(); };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    const due = list.filter((p) => ['over', 'today'].includes(dueText(p).kind)).length;
    fill(root,
      el('section', { class: 'card pl-sum' }, el('h2', { text: due ? `💧 ${due} to water today` : data.plants.length ? '✓ All watered' : 'Your plants' }), msg ? el('p', { class: 'small', role: 'status', text: msg }) : null),
      el('section', { class: 'card', 'aria-label': 'Plants' },
        list.length ? el('ul', { class: 'pl-list' }, list.map((p) => { const d = dueText(p); return el('li', { class: `pl-row ${d.kind}` },
          el('button', { type: 'button', class: 'pl-open', 'aria-label': `${p.name}: its page`, onclick: () => go({ name: 'plant', id: p.id }) }, thumb(p), el('span', { class: 'pl-text' }, el('strong', { text: p.name }), el('span', { class: `small pl-due ${d.kind}`, text: `${d.text}${p.where ? ` · ${p.where}` : ''}` }))),
          el('button', { type: 'button', class: `btn small-btn${['over', 'today'].includes(d.kind) ? ' primary' : ''}`, 'aria-label': `Watered ${p.name}`, text: '💧', onclick: () => { careFor(p, 'water'); save(p); record('plants:water'); msg = `Watered ${p.name}: next in ${p.every} day${p.every === 1 ? '' : 's'}.`; draw(); } })); }))
          : el('p', { class: 'small muted', text: 'Add a plant and how often it needs water.' }),
        el('div', { class: 'pl-add' }, name, el('label', { class: 'pl-every' }, 'every ', every, ' days'), el('button', { type: 'button', class: 'btn primary', text: 'Add', onclick: add }))));
  }

  function plantView(p) {
    const d = dueText(p); const file = el('input', { type: 'file', accept: 'image/*', class: 'pl-file', 'aria-label': `A photo of ${p.name}` });
    file.addEventListener('change', async () => {
      const f = file.files?.[0]; file.value = ''; if (!f) return;
      let blob = f; try { const bmp = await createImageBitmap(f); const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); blob = await new Promise((ok) => c.toBlob((b) => ok(b ?? f), 'image/jpeg', 0.85)); } catch { /* as it is */ }
      await idb.set(photoKey(p.id), { buf: await blob.arrayBuffer(), type: blob.type || 'image/jpeg' }); const old = urls.get(p.id); if (old) URL.revokeObjectURL(old); urls.delete(p.id); draw();
    });
    const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
    fill(root, el('section', { class: 'card pl-page', 'aria-label': 'Plant' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Plants', onclick: () => go({ name: 'list' }) }),
      el('div', { class: 'pl-head' }, thumb(p, 'big'), el('div', {}, el('h2', { text: p.name }), el('p', { class: `pl-due ${d.kind}`, text: d.text }), el('label', { class: 'btn small-btn pl-photo-btn' }, '📷 Photo', file))),
      el('div', { class: 'row wrap' }, Object.entries(CARE).map(([k, t]) => el('button', { type: 'button', class: `btn small-btn${k === 'water' ? ' primary' : ''}`, text: ACTIONS[k], 'aria-label': `${ACTIONS[k].split(' ').slice(1).join(' ')} ${p.name}`, onclick: () => { careFor(p, k); save(p); record(k === 'water' ? 'plants:water' : 'plants:care'); msg = `${t}.`; draw(); } }))),
      msg ? el('p', { class: 'small', role: 'status', text: msg }) : null,
      field('Name', el('input', { type: 'text', value: p.name, maxlength: '40', 'aria-label': 'Name', onchange: (e) => { p.name = e.target.value.trim() || p.name; save(p); draw(); } })),
      field('Where', el('input', { type: 'text', value: p.where, maxlength: '40', 'aria-label': 'Where it is', placeholder: 'Living room window', onchange: (e) => { p.where = e.target.value.trim(); save(p); } })),
      field('Water every (days)', el('input', { type: 'number', min: '1', max: '60', inputmode: 'numeric', value: String(p.every), 'aria-label': 'Water every', onchange: (e) => { p.every = Math.max(1, Math.min(60, Math.round(Number(e.target.value)) || p.every)); save(p); draw(); } })),
      field('Notes', el('textarea', { rows: 3, 'aria-label': 'Notes', placeholder: 'Bright, indirect light…', onchange: (e) => { p.notes = e.target.value; save(p); } }, p.notes)),
      el('h3', { text: 'Care log' }),
      el('ul', { class: 'pl-log' }, (p.log ?? []).slice(0, 20).map((x) => el('li', {}, el('span', { text: CARE[x.what] ?? x.what }), el('span', { class: 'small muted', text: new Date(x.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) })))),
      el('button', { type: 'button', class: 'btn ghost small-btn pl-remove', text: 'Remove plant', onclick: async () => { if (!confirm(`Remove ${p.name}?`)) return; data.plants = data.plants.filter((x) => x !== p); await idb.del(photoKey(p.id)).catch(() => {}); save(); go({ name: 'list' }); } })));
  }
  function draw() { const p = view.id ? data.plants.find((x) => x.id === view.id) : null; if (view.name === 'plant' && p) plantView(p); else listView(); }
  const onLayout = () => { const f = store.json(KEY, null); if (f?.plants) { data.plants = f.plants; draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => { window.removeEventListener('cc-layout', onLayout); for (const u of urls.values()) if (u) URL.revokeObjectURL(u); };
}
