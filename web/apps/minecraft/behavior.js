// Minecraft → Behavior Packs: a text box for what a behavior pack should do or change, each request saved on this
// phone (offline too); Copy all puts the list on the clipboard as text, ready for the next time the app is worked on. behavior-core.js has the list.
import { css, el } from '../../lib/dom.js';
import { icon } from '../../lib/icon.js';
import { requests as R } from './behavior-core.js';

css(new URL('./behavior.css', import.meta.url));

export function mount(host) {
  const box = el('textarea', { class: 'bp-text', rows: '5', maxlength: '4000', placeholder: 'e.g. Creepers drop gunpowder and a firework star · /home sets a spawn point · zombies don\'t burn in daylight', 'aria-label': 'Behavior pack request' });
  const list = el('ul', { class: 'bp-list', 'aria-label': 'Saved requests' });
  const note = el('p', { class: 'small muted bp-note', 'aria-live': 'polite' });
  const count = el('h3', { class: 'bp-count' });
  const save = el('button', { type: 'button', class: 'btn primary', onclick: () => { if (!box.value.trim()) { box.focus(); return; } R.add(box.value); box.value = ''; drawList(); } }, icon('check', { size: 16 }), ' Save request');
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save.click(); });

  async function copyAll() {
    try { await navigator.clipboard.writeText(R.toMarkdown()); note.textContent = 'Copied: all of them, as text.'; } catch { note.textContent = 'Couldn\'t copy here.'; }
  }
  function drawList() {
    const items = R.list(); count.textContent = items.length ? `Saved requests (${items.length})` : 'Saved requests';
    list.replaceChildren(...(items.length ? [...items].reverse().map((q) => el('li', { class: 'bp-row' },
      el('span', { class: 'bp-body' }, el('span', { text: q.text }), el('span', { class: 'small muted', text: `${new Date(q.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}` })),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete request: ${q.text.slice(0, 40)}`, text: '✕', onclick: () => { R.remove(q.id); drawList(); } })))
      : [el('li', { class: 'small muted', text: 'None yet.' })]));
  }
  host.append(el('div', { class: 'bp' },
    el('section', { class: 'card bp-new', 'aria-label': 'New request' },
      el('h3', { text: 'What should your behavior pack do?' }),
      el('p', { class: 'small muted', text: 'New mobs, items, recipes, commands or game rules, or changes to how something works. Each one is saved on this phone (works offline); Copy all puts the list on the clipboard, so it can be built into a behavior pack in a later update.' }),
      box, el('div', { class: 'row' }, save, el('button', { type: 'button', class: 'btn', text: '📋 Copy all', onclick: copyAll })), note),
    el('section', { class: 'card' }, count, list)));
  drawList();
}
