// Shopping (Creativity): type a meal, or things to buy: food or anything else (paper towels, superglue…). A meal: where to
// eat it nearby (Google Maps, Apple Maps, a web search, Yelp). Things to buy: which store section each is usually in
// (worked out here, offline), and where to buy each nearby (a grocery store, a hardware store, any store that has it). "Nearby" is your Weather place, or where you are (if you allow it; kept on this device). Nothing is
// sent anywhere until you tap a search, which opens in a new tab. Recent searches are kept on this device.
import { css, el, fill, store } from '../../lib/dom.js';
import { takeIntent } from '../../lib/intents.js';
import { itemsOf, kindOf, mealLinks, itemLinks, storesLink, byAisle } from './shopping-core.js';

css(new URL('./shopping.css', import.meta.url));
const RECENT = 'cc.shopping.recent'; const HERE = 'cc.shopping.here';

export function mount(host) {
  const recent = () => store.json(RECENT, []) ?? [];
  const weatherPlace = () => { const p = store.json('cc.updates.place', null); return p && Number.isFinite(Number(p.lat)) ? { lat: Number(p.lat), lon: Number(p.lon), name: p.name || '' } : null; };
  let place = store.json(HERE, null) ?? weatherPlace();
  let mode = 'auto';
  const input = el('textarea', { class: 'shop-q', rows: 2, 'aria-label': 'Things to buy, or a meal', placeholder: 'Things to buy (eggs, paper towels, superglue) or a meal (pad thai, tacos…)' });
  const modes = el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Looking for' });
  const where = el('p', { class: 'small muted shop-where' });
  const results = el('div', { class: 'shop-results', 'aria-live': 'polite' });
  const recentBox = el('div', { class: 'shop-recent' });
  const offline = el('p', { class: 'small warn-text', hidden: true, text: 'Offline: the store sections still work; the searches open once you\'re online.' });

  const drawModes = () => fill(modes, [['auto', 'Either'], ['ingredients', '🛒 Buy'], ['meal', '🍽️ Eat out']].map(([id, t]) => el('button', { type: 'button', role: 'radio', class: `seg${mode === id ? ' active' : ''}`, 'aria-checked': String(mode === id), text: t, onclick: () => { mode = id; drawModes(); run(false); } })));
  const drawWhere = () => {
    fill(where, place?.name ? `Near ${place.name}. ` : place ? `Near ${place.lat.toFixed(3)}, ${place.lon.toFixed(3)}. ` : 'Near you. ',
      el('button', { type: 'button', class: 'linkish', text: '📍 Use where I am', onclick: locate }),
      store.get(HERE) ? el('span', {}, ' · ', el('button', { type: 'button', class: 'linkish', text: 'Use my Weather place', onclick: () => { try { localStorage.removeItem(HERE); } catch { /* fine */ } place = weatherPlace(); drawWhere(); run(false); } })) : null);
  };
  function locate() {
    if (!navigator.geolocation) { where.append(el('span', { class: 'small warn-text', text: ' (Location isn\'t available here.)' })); return; }
    navigator.geolocation.getCurrentPosition((pos) => { place = { lat: Math.round(pos.coords.latitude * 1000) / 1000, lon: Math.round(pos.coords.longitude * 1000) / 1000, name: '' }; store.set(HERE, JSON.stringify(place)); drawWhere(); run(false); },
      () => where.append(el('span', { class: 'small warn-text', text: ' (Location wasn\'t allowed.)' })), { timeout: 15000, maximumAge: 600000 });
  }
  const linkRow = (links) => el('div', { class: 'shop-links' }, links.map((l) => el('a', { class: 'btn small-btn', href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label })));

  function run(save = true) {
    const q = input.value.trim(); offline.hidden = navigator.onLine !== false;
    if (!q) { fill(results); drawRecent(); return; }
    const kind = mode === 'auto' ? kindOf(q) : mode; const items = itemsOf(q);
    const meal = el('section', { class: 'card shop-card', 'aria-label': 'Eat out' },
      el('h3', { text: `🍽️ ${q} nearby` }), el('p', { class: 'small muted', text: 'Restaurants that serve it, near you.' }), linkRow(mealLinks(q, place)));
    const shop = el('section', { class: 'card shop-card', 'aria-label': 'Where to buy' },
      el('h3', { text: `🛒 Where to find ${items.length === 1 ? items[0] : `${items.length} things`}` }),
      el('p', { class: 'small muted', text: 'Which part of the store each is usually in, and where to buy it nearby.' }),
      ...byAisle(items).map(([aisle, list]) => el('div', { class: 'shop-aisle' }, el('h4', { text: aisle === 'Other' ? 'Ask in store' : aisle }),
        list.map((it) => el('div', { class: 'shop-item' }, el('strong', { text: it }), linkRow(itemLinks(it, place)))))),
      items.length > 1 ? el('a', { class: 'btn primary small-btn shop-all', href: storesLink(place, items), target: '_blank', rel: 'noopener noreferrer', text: '🗺️ Stores near me for all of it' }) : null);
    // (Things to buy: where to buy them; a meal: where to eat it, then where to buy it to cook.)
    fill(results, ...(kind === 'ingredients' ? [shop] : [meal, shop]));
    if (save) { store.set(RECENT, JSON.stringify([q, ...recent().filter((x) => x !== q)].slice(0, 12))); drawRecent(); }
  }
  function drawRecent() {
    const list = recent();
    fill(recentBox, list.length ? [el('h3', { class: 'small', text: 'Recent' }), el('div', { class: 'chips' }, list.map((q) => el('button', { type: 'button', class: 'chip', text: q, onclick: () => { input.value = q; run(); } }))),
      el('button', { type: 'button', class: 'linkish small', text: 'Clear recent', onclick: () => { store.set(RECENT, '[]'); drawRecent(); } })] : []);
  }
  const go = el('button', { type: 'button', class: 'btn primary', text: '🔎 Find', onclick: () => run() });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  host.append(el('div', { class: 'shop' },
    el('section', { class: 'card shop-search' }, input, modes, el('div', { class: 'row' }, go), where, offline),
    results, recentBox));
  drawModes(); drawWhere(); drawRecent();
  // (From Recipes: its ingredients, filled in and looked up.)
  const intent = takeIntent('shopping'); if (intent?.q) { input.value = intent.q; if (intent.mode) mode = intent.mode; drawModes(); run(); }
  const on = () => { offline.hidden = navigator.onLine !== false; }; addEventListener('online', on); addEventListener('offline', on);
  return () => { removeEventListener('online', on); removeEventListener('offline', on); };
}
