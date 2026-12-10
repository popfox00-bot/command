// Sports: your teams' games on a calendar, with the line, live scores and stats, plus college football
// near your ZIP (the code is shared with Weather: web/apps/updates/updates.js). Or, chosen at the top, 📰 Feed:
// every NBA, NFL, MLB, NHL and college football game as a card in the teams' colors, live and final, with
// the stat leaders (web/apps/updates/sports-feed.js). The choice is remembered.
import { el, store } from '../../lib/dom.js';
import { mount as mountUpdates } from '../updates/updates.js';
import { sportsFeed } from '../updates/sports-feed.js';

export const VIEW_KEY = 'cc.sports.view';
const VIEWS = [['teams', '📅 Your teams'], ['feed', '📰 Feed']];

export function mount(host) {
  let view = store.get(VIEW_KEY) === 'feed' ? 'feed' : 'teams';
  let stop = null;
  const bar = el('div', { class: 'segmented sports-view', role: 'tablist', 'aria-label': 'Show Sports as' });
  const body = el('div', { class: 'sports-body' });
  host.append(bar, body);
  function show() {
    if (typeof stop === 'function') stop(); stop = null;
    body.replaceChildren();
    bar.replaceChildren(...VIEWS.map(([id, label]) => el('button', {
      type: 'button', role: 'tab', class: `seg${view === id ? ' active' : ''}`, 'aria-selected': String(view === id), text: label,
      onclick: () => { if (view === id) return; view = id; store.set(VIEW_KEY, id); show(); },
    })));
    stop = view === 'feed' ? sportsFeed(body) : mountUpdates(body, { only: 'sports' });
  }
  show();
  return () => { if (typeof stop === 'function') stop(); };
}
