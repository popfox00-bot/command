// Parking (Productivity): parking near a place you pick (an address or a business: a restaurant, a stadium, a
// theatre) or near you. The five nearest open to the public, each with its kind, its walk to the place, and its
// advertised rate when the map has one; links for live rates and booking (SpotHero, ParkWhiz, Google Maps) and
// directions. 🚗 Where I parked (parking-spot.js) keeps the car's spot, a note, a photo and a meter reminder. Searches go to OpenStreetMap (free, no account); recent places and the last results stay on this device.
import { css, el, fill, store } from '../../lib/dom.js';
import { spotCard } from './parking-spot.js';
import { placeUrl, placesOf, photonUrl, photonPlaces, queryVariants, rankPlaces, parkingQuery, parkingOf, OVERPASS, spotLinks, rateLinks } from './parking-core.js';

css(new URL('./parking.css', import.meta.url));
const RECENT = 'cc.parking.recent'; const LAST = 'cc.parking.last';

/**
 * The places that match what was typed: Photon for each way of putting it (as typed, the name without its extra words,
 * its first word; one after another), Nominatim if Photon can't be reached; the best first.
 */
async function search(q, near, signal) {
  const lists = []; let reached = false;
  for (const v of queryVariants(q)) {
    try { const r = await fetch(photonUrl(v, near), { signal }); if (!r.ok) throw new Error(`search ${r.status}`); lists.push(photonPlaces(await r.json())); reached = true; } catch (e) { if (signal?.aborted) throw e; }
  }
  if (!reached) {
    for (const v of queryVariants(q)) {
      try { const r = await fetch(placeUrl(v, near), { signal, headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error(`search ${r.status}`); lists.push(placesOf(await r.json())); reached = true; } catch (e) { if (signal?.aborted) throw e; }
      if (lists.at(-1)?.length) break;
    }
  }
  if (!reached) throw new Error('search');
  return rankPlaces(lists, q, near);
}

/** The map's parking near `at`: widened once if fewer than five are close. */
async function lookUp(at, signal) {
  let lastErr = null;
  for (const radius of [800, 1600]) {
    let json = null;
    for (const url of OVERPASS) {
      try { const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: parkingQuery(at.lat, at.lon, radius) }), signal }); if (!r.ok) throw new Error(`map ${r.status}`); json = await r.json(); break; } catch (e) { if (signal?.aborted) throw e; lastErr = e; }
    }
    if (!json) throw lastErr ?? new Error('map');
    const spots = parkingOf(json, at); if (spots.length >= 5 || radius === 1600) return spots;
  }
  return [];
}

export function mount(host) {
  const recent = () => store.json(RECENT, []) ?? [];
  const weatherPlace = () => { const p = store.json('cc.updates.place', null); return p && Number.isFinite(Number(p.lat)) ? { lat: Number(p.lat), lon: Number(p.lon), name: p.name || '' } : null; };
  let ctl = null;
  const input = el('input', { class: 'park-q', type: 'search', enterkeyhint: 'search', 'aria-label': 'A place or business', placeholder: 'A place or business (Coors Field, 1701 Wynkoop St, a restaurant…)' });
  const status = el('p', { class: 'small muted park-where', 'aria-live': 'polite' });
  const picks = el('div', { class: 'park-picks' });
  const results = el('div', { class: 'park-results', 'aria-live': 'polite' });
  const recentBox = el('div', { class: 'park-recent' });
  const linkRow = (links) => el('div', { class: 'park-links' }, links.map((l) => el('a', { class: 'btn small-btn', href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label })));
  const say = (t, warn = false) => { status.textContent = t; status.classList.toggle('warn-text', warn); };

  async function find() {
    const q = input.value.trim(); if (!q) return;
    if (navigator.onLine === false) { say('Offline: searching needs a connection.', true); return; }
    ctl?.abort(); ctl = new AbortController(); const { signal } = ctl; fill(picks); fill(results); say('Looking it up…');
    try {
      const found = await search(q, weatherPlace(), signal);
      if (!found.length) { say(`Nothing found for "${q}". Try fewer words, or add the street or city (Hapa - Pearl St, Boulder).`, true); return; }
      if (found.length === 1) { near(found[0]); return; }
      say('Which one?');
      fill(picks, found.map((p) => el('button', { type: 'button', class: 'park-pick', onclick: () => near(p) }, el('strong', { text: p.name }), el('span', { text: p.detail }))));
    } catch (e) { if (!signal.aborted) say('Couldn\'t reach the place search. Check the connection and try again.', true); }
  }
  function here() {
    if (!navigator.geolocation) { say('Location isn\'t available here.', true); return; }
    say('Finding where you are…');
    navigator.geolocation.getCurrentPosition((pos) => near({ name: 'you', detail: '', lat: Math.round(pos.coords.latitude * 1e4) / 1e4, lon: Math.round(pos.coords.longitude * 1e4) / 1e4, mine: true }),
      () => say('Location wasn\'t allowed.', true), { timeout: 15000, maximumAge: 300000 });
  }
  async function near(place) {
    ctl?.abort(); ctl = new AbortController(); const { signal } = ctl; fill(picks);
    if (!place.mine) { store.set(RECENT, JSON.stringify([place, ...recent().filter((x) => x.name !== place.name || x.detail !== place.detail)].slice(0, 10))); drawRecent(); }
    say(`Finding parking near ${place.name}…`); fill(results);
    try {
      const spots = await lookUp(place, signal);
      store.set(LAST, JSON.stringify({ place, spots, at: Date.now() })); say(''); draw(place, spots);
    } catch (e) { if (signal.aborted) return; say('Couldn\'t reach the parking map. The rate sites below still work.', true); draw(place, null); }
  }
  function draw(place, spots, at = null) {
    const where = place.mine ? 'you' : place.name;
    fill(results,
      el('section', { class: 'card park-card', 'aria-label': 'Parking options' },
        el('h3', { text: `🅿️ Parking near ${where}` }),
        place.detail ? el('p', { class: 'small muted', text: place.detail }) : null,
        at ? el('p', { class: 'small muted', text: `Saved from ${new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.` }) : null,
        spots == null ? null : spots.length ? el('ol', { class: 'park-list' }, spots.map((p) => el('li', { class: 'park-spot' },
          el('div', { class: 'park-spot-top' }, el('strong', { text: p.name }), el('span', { class: `park-rate${p.rate.known ? ' known' : ''}`, text: p.rate.text })),
          el('div', { class: 'park-meta', text: [p.kind !== p.name ? p.kind : null, p.walk, p.access || null, p.hours || null, p.spaces ? `${p.spaces} spaces` : null, p.operator || null].filter(Boolean).join(' · ') }),
          linkRow(spotLinks(p)))))
          : el('p', { class: 'small muted', text: 'No public parking is mapped close by. Try the rate sites below.' }),
        spots?.length ? el('p', { class: 'small muted', text: 'Rates are what\'s posted on OpenStreetMap, when someone has added them. Check the sign or a rate site before you park.' }) : null),
      el('section', { class: 'card park-card', 'aria-label': 'Live rates' },
        el('h3', { text: '💲 Live rates and booking' }), el('p', { class: 'small muted', text: `Today's prices near ${where}, and spots you can reserve.` }), linkRow(rateLinks({ ...place, name: place.mine ? 'me' : place.name }))));
  }
  function drawRecent() {
    const list = recent();
    fill(recentBox, list.length ? [el('h3', { class: 'small', text: 'Recent places' }), el('div', { class: 'chips' }, list.map((p) => el('button', { type: 'button', class: 'chip', text: p.name, title: p.detail, onclick: () => { input.value = p.name; near(p); } }))),
      el('button', { type: 'button', class: 'linkish small', text: 'Clear recent', onclick: () => { store.set(RECENT, '[]'); try { localStorage.removeItem(LAST); } catch { /* fine */ } drawRecent(); } })] : []);
  }
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
  const spot = spotCard();
  host.append(el('div', { class: 'park' }, spot.node,
    el('section', { class: 'card park-search' }, input,
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn primary', text: '🔎 Find parking', onclick: find }), el('button', { type: 'button', class: 'btn', text: '📍 Near me', onclick: here })),
      status, picks),
    results, recentBox));
  drawRecent();
  // (The last search, still there offline.)
  const last = store.json(LAST, null); if (last?.place && Array.isArray(last.spots)) draw(last.place, last.spots, last.at);
  return () => { ctl?.abort(); spot.stop(); };
}
