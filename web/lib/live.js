// The Live Activity strip, like the iPhone's Dynamic Island: a small pill at the top while something's running (the
// timer, the stopwatch, a parking meter, your team's game), its time ticking; a tap opens it; more than one, it says
// how many and a tap shows them all. Hidden inside the app it's from. lib/live-core.js has the rules.
import { el, store } from './dom.js';
import { appIcon, icon } from './icon.js';
import { activities } from './live-core.js';

let pill = null; let open = false; let gamesOf = () => [];
function tick() {
  const list = activities((k) => store.json(k, null), Date.now(), gamesOf()).filter((a) => !location.hash.startsWith(a.hash.split('/').slice(0, 2).join('/')));
  if (!list.length) { pill?.remove(); pill = null; open = false; return; }
  if (!pill) { pill = el('div', { class: 'live', role: 'status', 'aria-live': 'off' }); document.body.append(pill); }
  const go = (a) => { if (a.tab) store.set('cc.clock.tab', a.tab); open = false; location.hash = a.hash.slice(1); };
  const row = (a) => el('button', { type: 'button', class: `live-row${a.urgent ? ' urgent' : ''}`, 'aria-label': `${a.label} ${a.value}`, onclick: () => go(a) }, appIcon(a.app, 'live-icon'), el('span', { class: 'live-label', text: a.label }), el('strong', { class: 'live-value', text: a.value }));
  const first = list[0];
  pill.classList.toggle('open', open); pill.classList.toggle('urgent', !!first.urgent);
  pill.replaceChildren(...(open ? [...list.map(row), el('button', { type: 'button', class: 'live-close', 'aria-label': 'Close', onclick: () => { open = false; tick(); } }, icon('chevron-right', { size: 14 }))]
    : [el('button', { type: 'button', class: 'live-row', 'aria-label': `${first.label} ${first.value}${list.length > 1 ? `, and ${list.length - 1} more` : ''}`, onclick: () => { if (list.length > 1) { open = true; tick(); } else go(first); } }, appIcon(first.app, 'live-icon'), el('span', { class: 'live-label', text: first.label }), el('strong', { class: 'live-value', text: first.value }), list.length > 1 ? el('span', { class: 'live-more', text: `+${list.length - 1}` }) : null)]));
}
/** Start it (once): checked every second and when the page changes. `games()`: today's games of your teams. */
export function startLive({ games = () => [] } = {}) {
  gamesOf = games; tick(); setInterval(tick, 1000); addEventListener('hashchange', tick); addEventListener('storage', tick);
}
