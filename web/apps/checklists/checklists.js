// Checklists (Productivity): lists you use again and again: tick things off, then ↺ Start over unticks them all.
// Start one from scratch or from a ready-made one (Gym bag, Leaving the house, Travel day, Before bed). Items can be
// added, moved and removed; a list renamed or deleted. Kept on this phone. checklists-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { TEMPLATES, newList, addItem, progress, resetList, moveItem } from './checklists-core.js';

css(new URL('./checklists.css', import.meta.url));
export const KEY = 'cc.checklists';

export function mount(host) {
  const data = { lists: [], ...(store.json(KEY, null) ?? {}) };
  const save = (l) => { if (l) l.edited = Date.now(); store.set(KEY, JSON.stringify(data)); };
  let openId = null; let editing = false;
  const root = el('div', { class: 'cl' }); host.append(root);
  const replace = (l, next) => { const i = data.lists.indexOf(l); data.lists[i] = next; return next; };

  function home() {
    const name = el('input', { type: 'text', maxlength: '40', 'aria-label': 'New list name', placeholder: 'A new list…' });
    const add = () => { const l = newList({ name: name.value.trim() || 'New list' }); data.lists.push(l); save(l); openId = l.id; editing = true; draw(); };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    const have = new Set(data.lists.map((l) => l.name));
    fill(root,
      el('section', { class: 'card', 'aria-label': 'Your lists' }, el('h2', { text: 'Your lists' }),
        data.lists.length ? el('ul', { class: 'cl-lists' }, data.lists.map((l) => { const p = progress(l); return el('li', {}, el('button', { type: 'button', class: 'cl-listrow', 'aria-label': `${l.name}: ${p.done} of ${p.total} done`, onclick: () => { openId = l.id; editing = false; draw(); } },
          el('span', { class: 'cl-icon', 'aria-hidden': 'true', text: l.icon }), el('strong', { text: l.name }), el('span', { class: `small ${p.total && p.done === p.total ? 'cl-alldone' : 'muted'}`, text: p.total ? (p.done === p.total ? '✓ All done' : `${p.done}/${p.total}`) : 'Empty' }))); }))
          : el('p', { class: 'small muted', text: 'No lists yet: start one, or pick a ready-made one below.' }),
        el('div', { class: 'cl-new' }, name, el('button', { type: 'button', class: 'btn primary', text: '＋ New list', onclick: add }))),
      el('section', { class: 'card', 'aria-label': 'Ready-made' }, el('h2', { text: 'Ready-made' }),
        el('div', { class: 'chips cl-templates' }, TEMPLATES.map(([icon, n, items]) => el('button', { type: 'button', class: 'chip', disabled: have.has(n), text: `${icon} ${n}${have.has(n) ? ' ✓' : ''}`, onclick: () => { const l = newList({ icon, name: n, items }); data.lists.push(l); save(l); openId = l.id; editing = false; draw(); } })))));
  }

  function listPage(l) {
    const p = progress(l); const item = el('input', { type: 'text', maxlength: '80', 'aria-label': 'Add an item', placeholder: 'Add an item…' });
    const add = () => { const n = addItem(l.items, item.value); if (n === l.items) { item.select(); return; } l.items = n; save(l); draw(); root.querySelector('[aria-label="Add an item"]')?.focus(); };
    item.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    fill(root, el('section', { class: 'card cl-page', 'aria-label': 'Checklist' },
      el('div', { class: 'card-head' }, el('button', { type: 'button', class: 'linkish', text: '‹ Lists', onclick: () => { openId = null; draw(); } }),
        el('button', { type: 'button', class: 'btn small-btn ghost', 'aria-pressed': String(editing), text: editing ? 'Done editing' : 'Edit', onclick: () => { editing = !editing; draw(); } })),
      editing ? el('div', { class: 'cl-titleedit' }, el('input', { type: 'text', class: 'cl-iconin', value: l.icon, maxlength: '4', 'aria-label': 'List icon', onchange: (e) => { l.icon = e.target.value.trim() || '📋'; save(l); } }),
        el('input', { type: 'text', value: l.name, maxlength: '40', 'aria-label': 'List name', onchange: (e) => { l.name = e.target.value.trim() || l.name; save(l); } }))
        : el('h2', { class: 'cl-title', text: `${l.icon} ${l.name}` }),
      p.total ? el('div', { class: 'cl-bar', role: 'progressbar', 'aria-label': 'Done', 'aria-valuemin': '0', 'aria-valuemax': String(p.total), 'aria-valuenow': String(p.done) }, el('span', { style: { width: `${Math.round((p.done / p.total) * 100)}%` } })) : null,
      p.total && p.done === p.total ? el('p', { class: 'cl-alldone', role: 'status', text: '✓ All done' }) : null,
      el('ul', { class: 'cl-items' }, l.items.map((x, i) => el('li', { class: x.done ? 'done' : '' },
        el('label', {}, el('input', { type: 'checkbox', checked: x.done, onchange: (e) => { const was = progress(l); x.done = e.target.checked; if (x.done) { record('checklists:item'); const p2 = progress(l); if (p2.total && p2.done === p2.total && was.done < was.total) record('checklists:done'); } save(l); draw(); } }), el('span', { text: x.text })),
        editing ? el('span', { class: 'cl-acts' },
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${x.text} up`, text: '↑', disabled: i === 0, onclick: () => { l.items = moveItem(l.items, x.id, -1); save(l); draw(); } }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${x.text} down`, text: '↓', disabled: i === l.items.length - 1, onclick: () => { l.items = moveItem(l.items, x.id, 1); save(l); draw(); } }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${x.text}`, text: '✕', onclick: () => { l.items = l.items.filter((y) => y !== x); save(l); draw(); } })) : null))),
      el('div', { class: 'cl-new' }, item, el('button', { type: 'button', class: 'btn', text: 'Add', onclick: add })),
      el('div', { class: 'row wrap' },
        p.done ? el('button', { type: 'button', class: 'btn primary', text: '↺ Start over', onclick: () => { save(replace(l, resetList(l))); draw(); } }) : null,
        editing ? el('button', { type: 'button', class: 'btn ghost cl-danger', text: 'Delete list', onclick: () => { if (!confirm(`Delete ${l.name}?`)) return; data.lists = data.lists.filter((y) => y !== l); save(); openId = null; editing = false; draw(); } }) : null)));
  }
  function draw() { const l = data.lists.find((x) => x.id === openId); if (l) listPage(l); else home(); }
  const onLayout = () => { const f = store.json(KEY, null); if (f?.lists) { data.lists = f.lists; draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => window.removeEventListener('cc-layout', onLayout);
}
