// Spotlight, like the iPhone's: pull down on the home screen, tap Search, or press "/" on a computer. Type and it finds
// apps, Settings, and what you keep in your apps (notes, events, bills, things, recipes, lists, saved events, plants),
// on this phone, as you type; a sum typed in shows its answer. A result opens where it is. lib/spotlight-core.js has the rules.
import { el, store } from './dom.js';
import { idb } from './idb.js';
import { appIcon, icon } from './icon.js';
import { setIntent } from './intents.js';
import { search, calc } from './spotlight-core.js';

async function gather(apps) {
  const j = (k) => store.json(k, null);
  const [notes, events] = await Promise.all([idb.get('notes.v1').then((v) => v?.notes ?? []).catch(() => []), idb.get('calendar.events').then((v) => v ?? []).catch(() => [])]);
  return { apps, notes, events, bills: j('cc.bills')?.bills ?? [], items: j('cc.inventory')?.items ?? [], recipes: j('cc.recipes')?.recipes ?? [], lists: j('cc.checklists')?.lists ?? [], saved: j('cc.events')?.saved ?? [], plants: j('cc.plants')?.plants ?? [] };
}

/** Open Spotlight over everything. `apps`: what can be found ([{ id, name, note, href }]). */
export function openSpotlight(apps) {
  if (document.querySelector('.spot')) return;
  let data = { apps }; gather(apps).then((d) => { data = d; draw(); });
  // (Typed actions run from here by the assistant: "timer 10 min", "add bill Netflix 15.99 monthly", "focus 25 minutes".)
  let plan = null; import('./assistant-core.js').then((m) => { plan = m.plan; if (input.value.trim()) draw(); }).catch(() => {});
  const doOf = (q) => { if (!plan) return null; try { const p = plan(q, { apps: [] }); const c = p.length === 1 && p[0].sure ? p[0].candidates[0] : null; return c && !['calc', 'open', 'go', 'settings'].includes(c.action.kind) ? c : null; } catch { return null; } };
  const input = el('input', { type: 'search', class: 'spot-in', placeholder: 'Search', 'aria-label': 'Search everything', enterkeyhint: 'go', autocomplete: 'off', spellcheck: false });
  const results = el('div', { class: 'spot-results', role: 'listbox', 'aria-label': 'Results' });
  const box = el('div', { class: 'spot', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Spotlight' },
    el('div', { class: 'spot-bar' }, el('div', { class: 'spot-field' }, icon('search', { size: 18 }), input), el('button', { type: 'button', class: 'spot-cancel', text: 'Cancel', onclick: () => close() })), results);
  const close = () => { box.classList.add('closing'); removeEventListener('keydown', key); setTimeout(() => box.remove(), 150); };
  const go = (r) => { if (r.go.intent) setIntent(r.go.intent.app, r.go.intent.data); close(); if (r.go.hash.startsWith('#')) location.hash = r.go.hash.slice(1); else location.href = r.go.hash; };
  const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && document.activeElement === input) { const first = results.querySelector('.spot-row'); first?.click(); } };
  addEventListener('keydown', key);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  function draw() {
    const q = input.value.trim(); if (!q) { results.replaceChildren(el('p', { class: 'spot-hint', text: 'Apps, settings, notes, events, bills, things you own, recipes, lists… sums (12 × 4), and things to do: "timer 10 min", "add bill Netflix 15.99 monthly", "focus 25 minutes", "plan tacos for dinner".' })); return; }
    const sum = calc(q); const found = search(q, data); const groups = new Map(); for (const r of found) { if (!groups.has(r.kind)) groups.set(r.kind, []); groups.get(r.kind).push(r); }
    const appOf = (id) => apps.find((a) => a.id === id) ?? { id };
    const act = doOf(q);
    results.replaceChildren(...[
      act ? el('button', { type: 'button', class: 'spot-row spot-do', role: 'option', 'aria-label': `Do it: ${act.label}`, onclick: () => { close(); import('./assistant.js').then((m) => m.openAssistant({ listen: false, text: q })); } }, el('span', { class: 'spot-doic', 'aria-hidden': 'true' }, icon('send', { size: 18 })), el('span', { class: 'spot-text' }, el('strong', { text: act.label }), el('span', { class: 'small muted', text: 'Do it · Return' }))) : null,
      sum != null ? el('button', { type: 'button', class: 'spot-sum', 'aria-label': `${q} = ${sum}`, onclick: () => { navigator.clipboard?.writeText(String(sum)).catch(() => {}); } }, el('span', { class: 'small muted', text: q }), el('strong', { text: `= ${sum.toLocaleString('en-US', { maximumFractionDigits: 10 })}` }), el('span', { class: 'small muted', text: 'Tap to copy' })) : null,
      ...[...groups].map(([kind, rows]) => el('section', { class: 'spot-group' }, el('h3', { text: kind }), rows.map((r) => el('button', { type: 'button', class: 'spot-row', role: 'option', onclick: () => go(r) }, appIcon(appOf(r.app), 'spot-icon'), el('span', { class: 'spot-text' }, el('strong', { text: r.title }), r.sub ? el('span', { class: 'small muted', text: r.sub }) : null))))),
      !found.length && sum == null && !act ? el('p', { class: 'spot-hint', text: `Nothing for "${q}".` }) : null].filter(Boolean));
  }
  input.addEventListener('input', draw);
  document.body.append(box); draw(); requestAnimationFrame(() => input.focus());
}

/** Pull down at the top of the home screen (a touch, 70 px or more) opens Spotlight. */
export function pullToSearch(target, open) {
  let y0 = null;
  target.addEventListener('touchstart', (e) => { y0 = scrollY <= 0 && e.touches.length === 1 && !document.querySelector('.home-folder, .spot, dialog[open]') ? e.touches[0].clientY : null; }, { passive: true });
  target.addEventListener('touchmove', (e) => { if (y0 == null) return; if (e.touches[0].clientY - y0 > 70) { y0 = null; open(); } }, { passive: true });
  target.addEventListener('touchend', () => { y0 = null; }, { passive: true });
}
