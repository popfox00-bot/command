// Travel (was World): the whole world on a map you scroll round and zoom (far out, a globe; in on a country, its states
// or provinces). Pin places of your own, each with notes and photos, dated the day you added it unless you give it a
// date; tap a big city or a country for its picture and a short bio (from Wikipedia, kept here after the first look).
// 🧳 Trips: plan one with its dates, its stops in order (tapped on the map, or from your places: drawn on the map as a
// route), a packing list to tick off and notes (trips-core.js); kept with your pins.
// (Trivia is its own app now, in Games: trivia.js.)
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { COUNTRIES, TOP50, CITIES } from './world-data.js';
import { KEY, newPin, pinDate, loadWorld, wiki, norm } from './world-core.js';
import { worldMap } from './world-map.js';
import { newTrip, newStop, addItems, BASICS, tripDays, tripStatus, sortTrips, packed, moveStop, routeOf, tripKm, tripEvent, tripChecklist, tripCatId, tripEventsQuery } from './trips-core.js';
import { takeIntent, setIntent } from '../../lib/intents.js';
import { emptyBudget } from '../budget/budget-core.js';

css(new URL('./world.css', import.meta.url));

const byId = new Map(COUNTRIES.map((c) => [c.id, c])); const byIso = new Map(COUNTRIES.map((c) => [c.iso2, c]));
const countryOf = (f) => (f ? byId.get(f.id) ?? COUNTRIES.find((c) => norm(c.name) === norm(f.properties?.name)) ?? null : null);
const CITY_LIST = Object.entries(CITIES).flatMap(([iso2, list]) => list.map(([name, lon, lat, pop]) => ({ name, lon, lat, pop, iso2 })));
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const isoDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function mount(host) {
  const data = loadWorld(store.json(KEY, null)); data.trips ??= [];
  // (Kept on this device; a pin changed is stamped with when.)
  const save = (pin) => { if (pin) pin.edited = Date.now(); store.set(KEY, JSON.stringify(data)); };
  let tripId = null; let addingStop = false;
  const saveTrip = (t) => { t.edited = Date.now(); save(); };
  let adding = false; let mapStage = null; let place = null; let pinId = null; let map = null;
  const urls = new Map(); const msg = el('p', { class: 'small', role: 'status' });
  const root = el('div', { class: 'world' }); host.append(root);
  // (The map stays put while the cards around it change: a tap, then another, lands on the same map.)
  const headSlot = el('div', { class: 'world-slot' }); const stageSlot = el('div', { class: 'world-slot' }); const cardsSlot = el('div', { class: 'world-slot' }); root.append(headSlot, stageSlot, cardsSlot, msg);

  // ---- photos: kept on this device (IndexedDB), shown from there ----
  const photoUrl = async (id) => { if (urls.has(id)) return urls.get(id); const b = await idb.get(`world.photo.${id}`); if (!b) return null; const u = URL.createObjectURL(b); urls.set(id, u); return u; };
  async function addPhotos(pin, files) {
    let n = 0;
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      let blob = f;
      try { const bmp = await createImageBitmap(f); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)) ?? f; } catch { /* kept as it is */ }
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; await idb.set(`world.photo.${id}`, blob); pin.photos.push({ id, at: Date.now() }); n++;
    }
    save(pin); msg.textContent = n ? `Added ${n} photo${n > 1 ? 's' : ''} to ${pin.name}.` : 'No photos added (pick pictures).'; render();
  }

  // ---- a place's picture and bio: Wikipedia once, then kept here ----
  async function bio(title, hint) {
    const k = `world.wiki.${title}`; const kept = await idb.get(k); if (kept) return kept;
    const get = async (u) => { const r = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`${r.status}`); return r.json(); };
    let s = null; try { s = await get(wiki.summary(title)); } catch { /* try a search */ }
    if (!s || s.type === 'disambiguation' || !s.extract) { const q = await get(wiki.search(`${title} ${hint ?? ''}`.trim())); const t = q?.query?.search?.[0]?.title; if (t) s = await get(wiki.summary(t)); }
    if (!s?.extract) throw new Error('none');
    const out = { title: s.title, extract: s.extract, url: s.content_urls?.desktop?.page ?? null, image: null };
    const src = s.thumbnail?.source ?? s.originalimage?.source;
    if (src) { try { const b = await (await fetch(src, { credentials: 'omit' })).blob(); const bmp = await createImageBitmap(b); const r = Math.min(1, 640 / bmp.width); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); out.image = c.toDataURL('image/jpeg', 0.8); } catch { /* no picture */ } }
    await idb.set(k, out); return out;
  }
  function openPlace(p) { place = { ...p, info: null, failed: false }; pinId = null; render(); const me = place; bio(p.title, p.hint).then((i) => { if (place === me) { me.info = i; render(); } }).catch(() => { if (place === me) { me.failed = true; render(); } }); }

  // ---- the Map tab ----
  function mapPane() {
    // (One map, kept while you're on this tab: re-drawn, not re-made, when the cards below change.)
    if (map) { map.draw(); return mapStage; }
    const canvas = el('canvas', { class: 'world-map', role: 'img', 'aria-label': 'World map: drag to move, pinch or scroll to zoom' });
    map = worldMap(canvas, {
      isoOf: (f) => countryOf(f)?.iso2,
      pins: () => data.pins.map((p) => ({ ...p, label: p.name, color: p.id === pinId ? '#0b74de' : '#e5484d' })),
      // (The open trip: its stops numbered, joined by its route.)
      routes: () => { const t = data.trips.find((x) => x.id === tripId); return t ? [{ coords: routeOf(t), color: '#7048e8' }] : []; },
      dots: () => { const t = data.trips.find((x) => x.id === tripId); return t ? t.stops.filter((st) => Number.isFinite(st.lon)).map((st, i) => ({ at: [st.lon, st.lat], r: 6, color: '#7048e8', label: `${i + 1}. ${st.name}` })) : []; },
      cities: () => CITY_LIST,
      fill: (f, k) => { const c = countryOf(f); return c && place?.iso2 === c.iso2 && !place.city && !place.region ? k.mix(k.colors.primary, 0.25) : null; },
      onTap: (h) => {
        if (addingStop) {
          const t = data.trips.find((x) => x.id === tripId); addingStop = false; if (!t) { render(); return; }
          const c = countryOf(h.country); const reg = h.region ?? (c?.iso2 === 'US' && h.state ? h.state : null);
          const name = h.city?.name ?? (reg && map.view[2] >= 3.5 ? reg.properties?.name : null) ?? c?.name ?? 'Stop';
          t.stops.push(newStop({ name, lon: h.lon, lat: h.lat })); saveTrip(t); msg.textContent = `Added ${name} as stop ${t.stops.length} of ${t.name}.`; render(); return;
        }
        if (adding) { const c = countryOf(h.country); const p = newPin({ name: h.city?.name ?? c?.name ?? '', lon: h.lon, lat: h.lat }); data.pins.push(p); record('travel:pin'); adding = false; pinId = p.id; place = null; save(); msg.textContent = `Pinned ${p.name}. Add notes or photos below.`; render(); return; }
        if (h.pin) { pinId = h.pin.id; place = null; render(); return; }
        if (h.city) { const c = byIso.get(h.city.iso2); openPlace({ title: h.city.name, hint: c?.name, city: h.city, iso2: h.city.iso2 }); return; }
        const c = countryOf(h.country);
        // (Zoomed in: the state or province tapped (a US state, or another country's region), with its country.)
        const reg = h.region ?? (c?.iso2 === 'US' && h.state ? h.state : null);
        if (c && reg && map.view[2] >= 3.5) { const rn = reg.properties?.name ?? ''; openPlace({ title: rn, hint: c.name, iso2: c.iso2, at: [h.lon, h.lat], region: { name: rn, type: reg.properties?.type || (c.iso2 === 'US' ? 'State' : 'Region') } }); return; }
        if (c) openPlace({ title: c.name, hint: 'country', iso2: c.iso2 });
      },
    });
    const addBtn = el('button', { type: 'button', class: 'btn small-btn', 'aria-pressed': 'false', text: '📍 Add pin', onclick: () => { adding = !adding; render(); } });
    mapStage = el('div', { class: 'card world-stage' }, canvas,
      el('div', { class: 'world-tools' },
        addBtn,
        el('button', { type: 'button', class: 'btn small-btn ghost', text: '⤢', 'aria-label': 'Reset zoom', title: 'Whole map', onclick: () => map.reset() }),
        el('span', { class: 'grow' }),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom out', text: '−', onclick: () => map.zoomBy(1 / 1.8) }),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom in', text: '+', onclick: () => map.zoomBy(1.8) })));
    mapStage.addBtn = addBtn; return mapStage;
  }
  function pinCard(p) {
    const photos = el('div', { class: 'world-photos' });
    Promise.all(p.photos.map(async (ph) => ({ ph, u: await photoUrl(ph.id) }))).then((list) => fill(photos, list.filter((x) => x.u).map(({ ph, u }) => el('figure', { class: 'world-photo' }, el('img', { src: u, alt: `Photo at ${p.name}` }), el('figcaption', { class: 'small muted' }, day(ph.at), el('button', { type: 'button', class: 'linkish', 'aria-label': 'Remove photo', text: '✕', onclick: async () => { if (!confirm('Remove this photo?')) return; p.photos = p.photos.filter((x) => x !== ph); (data.removedPhotos ??= []).push(ph.id); await idb.del(`world.photo.${ph.id}`); save(p); render(); } }))))));
    const file = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-label': 'Photos to add', onchange: () => { addPhotos(p, [...file.files]); } });
    return el('section', { class: 'card world-pin', 'aria-label': 'Pinned place' },
      el('div', { class: 'card-head' }, el('h2', { text: p.name }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: () => { pinId = null; render(); } })),
      el('p', { class: 'small muted', text: `${day(pinDate(p))}${p.date ? '' : ' (the day it was added)'} · ${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}` }),
      el('label', { class: 'field' }, el('span', { text: 'Name' }), el('input', { type: 'text', value: p.name, 'aria-label': 'Pin name', onchange: (e) => { p.name = e.target.value.trim() || p.name; save(p); render(); } })),
      el('label', { class: 'field' }, el('span', { text: 'Date (leave empty for the day it was added)' }), el('input', { type: 'date', value: p.date ?? '', placeholder: isoDay(p.addedAt), 'aria-label': 'Custom date', onchange: (e) => { p.date = e.target.value || null; save(p); render(); } })),
      el('label', { class: 'field' }, el('span', { text: 'Notes' }), el('textarea', { rows: 3, 'aria-label': 'Notes', placeholder: 'What happened here…', onchange: (e) => { p.notes = e.target.value; save(p); msg.textContent = 'Notes saved.'; } }, p.notes)),
      photos,
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn small-btn primary', text: '📷 Add photos', onclick: () => file.click() }), file,
        el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Show on map', onclick: () => map.flyTo(p.lon, p.lat, Math.max(4, map.view[2])) }),
        el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Remove pin', onclick: async () => { if (!confirm(`Remove ${p.name} and its photos?`)) return; for (const ph of p.photos) await idb.del(`world.photo.${ph.id}`); (data.removed ??= []).push(p.id); data.pins = data.pins.filter((x) => x !== p); pinId = null; save(); render(); } })));
  }
  function placeCard(pl) {
    const c = byIso.get(pl.iso2); const rank = TOP50.indexOf(pl.iso2); const cities = !pl.city && !pl.region && CITIES[pl.iso2];
    return el('section', { class: 'card world-place', 'aria-label': 'Place' },
      el('div', { class: 'card-head' }, el('div', {}, el('h2', { text: pl.city ? pl.city.name : pl.region ? pl.region.name : c?.name ?? pl.title }),
        el('p', { class: 'small muted', text: pl.region ? `${pl.region.type} · ${c?.name ?? ''}` : pl.city ? `${c?.name ?? ''} · about ${(pl.city.pop / 1e6).toFixed(1)} million people` : [c?.continent, c?.capital ? `capital ${c.capital}` : '', rank >= 0 ? `#${rank + 1} by population` : ''].filter(Boolean).join(' · ') })),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: () => { place = null; render(); } })),
      pl.info?.image ? el('img', { class: 'world-img', src: pl.info.image, alt: pl.info.title }) : null,
      pl.info ? el('p', { class: 'world-bio', text: pl.info.extract }) : el('p', { class: 'small muted', text: pl.failed ? 'Couldn\'t load its bio (offline?). Try again later.' : 'Loading its picture and bio…' }),
      cities ? el('div', { class: 'world-cities' }, el('span', { class: 'small muted', text: 'Biggest cities' }), el('div', { class: 'chips' }, cities.map(([name, lon, lat, pop]) => el('button', { type: 'button', class: 'chip', text: name, onclick: () => { map.flyTo(lon, lat, Math.max(5, map.view[2])); openPlace({ title: name, hint: c?.name, city: { name, lon, lat, pop, iso2: pl.iso2 }, iso2: pl.iso2 }); } })))) : null,
      el('div', { class: 'row wrap' },
        pl.info?.url ? el('a', { class: 'btn small-btn ghost', href: pl.info.url, target: '_blank', rel: 'noopener noreferrer', text: 'Wikipedia' }) : null,
        el('button', { type: 'button', class: 'btn small-btn ghost', text: '📍 Pin here', onclick: () => { const at = pl.at ? pl.at : pl.city ? [pl.city.lon, pl.city.lat] : c?.latlng ? [c.latlng[1], c.latlng[0]] : null; if (!at) return; const p = newPin({ name: pl.city?.name ?? pl.region?.name ?? c.name, lon: at[0], lat: at[1] }); data.pins.push(p); record('travel:pin'); pinId = p.id; place = null; save(); render(); } })));
  }
  function pinsList() {
    const list = [...data.pins].sort((a, b) => pinDate(b) - pinDate(a));
    return el('section', { class: 'card' }, el('h2', { text: 'Your places' }),
      list.length ? el('ul', { class: 'law-list' }, list.map((p) => el('li', {}, el('button', { type: 'button', class: 'law-row', 'aria-label': p.name, onclick: () => { pinId = p.id; place = null; render(); map?.flyTo(p.lon, p.lat, Math.max(4, map.view[2])); } },
        el('span', { text: '📍' }), el('span', { class: 'law-row-name', text: p.name }), el('span', { class: 'small muted', text: `${day(pinDate(p))}${p.photos.length ? ` · ${p.photos.length} 📷` : ''}` })))))
        : el('p', { class: 'small muted', text: 'Tap 📍 Add pin, then the map, to keep a place with notes and photos.' }));
  }


  // ---- 🧳 Trips ----
  function tripsList() {
    const list = sortTrips(data.trips);
    return el('section', { class: 'card', 'aria-label': 'Trips' },
      el('div', { class: 'card-head' }, el('h2', { text: '🧳 Trips' }), el('button', { type: 'button', class: 'btn small-btn primary', text: '＋ New trip', onclick: () => { const t = newTrip(); data.trips.push(t); tripId = t.id; pinId = null; place = null; saveTrip(t); render(); requestAnimationFrame(() => cardsSlot.querySelector('.world-trip input')?.select()); } })),
      list.length ? el('ul', { class: 'law-list' }, list.map((t) => { const st = tripStatus(t); const pk = packed(t); return el('li', {}, el('button', { type: 'button', class: `law-row world-triprow ${st.kind}`, 'aria-label': `Trip: ${t.name}`, onclick: () => { tripId = t.id; pinId = null; place = null; render(); fitTrip(t); } },
        el('span', { text: '🧳' }), el('span', { class: 'law-row-name', text: t.name }),
        el('span', { class: 'small muted', text: [st.text, t.stops.length ? `${t.stops.length} stop${t.stops.length === 1 ? '' : 's'}` : '', pk.total ? `${pk.done}/${pk.total} packed` : ''].filter(Boolean).join(' · ') }))); }))
        : el('p', { class: 'small muted', text: 'Plan a trip: its dates, its stops on the map, and what to pack.' }));
  }
  function fitTrip(t) { const r = routeOf(t); if (!r.length || !map) return; const lon = r.reduce((a, x) => a + x[0], 0) / r.length; const lat = r.reduce((a, x) => a + x[1], 0) / r.length; const span = Math.max(...r.map((x) => Math.max(Math.abs(x[0] - lon), Math.abs(x[1] - lat) * 1.6)), 0.5); map.flyTo(lon, lat, Math.max(1.2, Math.min(9, 60 / span))); }
  // ---- the trip in the other apps: Calendar, a packing checklist, a Budget category, events there, fuel ----
  function linksCard(t) {
    const L = (t.links ??= {}); const say = (m) => { msg.textContent = m; };
    const budget = store.json('cc.budget', null); const cat = budget?.cats?.find((c) => c.id === tripCatId(t));
    const spent = cat ? (budget.entries ?? []).filter((e) => e.cat === cat.id).reduce((x, e) => x + e.amount, 0) : 0;
    const car = (() => { const g = store.json('cc.garage', null); return g?.vehicles?.find((v) => v.id === g.current) ?? g?.vehicles?.[0] ?? null; })();
    const km = tripKm(t); const fuel = el('span', { class: 'small' });
    if (car && km) import('../garage/garage-core.js').then((gc) => { const f = gc.tripFuel(car, km * gc.KM_TO_MI); fuel.textContent = f.cost != null ? `⛽ ≈ $${f.cost.toFixed(2)} in fuel for ${f.miles.toLocaleString('en-US')} mi (${f.gallons} gal at ${f.mpg} mpg)` : `⛽ ${f.miles.toLocaleString('en-US')} mi: set miles per gallon in Garage → Costs for the fuel cost`; }).catch(() => {});
    return el('section', { class: 'world-links', 'aria-label': 'This trip in your other apps' },
      el('h3', { text: 'Bring it together' }),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn small-btn', disabled: !t.start ? true : null, title: t.start ? null : 'Give the trip dates first', text: L.calendar ? '📅 Update in Calendar' : '📅 Add to Calendar', onclick: async () => {
          const list = (await idb.get('calendar.events')) ?? []; const id = L.calendar || `trip-${t.id}`; const ev = { ...tripEvent(t, id), color: '#5ac8fa' };
          const i = list.findIndex((e) => e.id === id); if (i >= 0) list[i] = { ...list[i], ...ev }; else list.push(ev);
          await idb.set('calendar.events', list); L.calendar = id; saveTrip(t); record('calendar:event'); render(); say(`${t.name} is in Calendar${tripDays(t) > 1 ? `, every day ${t.start} to ${t.end}` : ''}.`);
        } }),
        el('button', { type: 'button', class: 'btn small-btn', disabled: !t.packing.length ? true : null, title: t.packing.length ? null : 'Add things to pack first', text: L.checklist ? '✅ Update the checklist' : '✅ Packing → Checklists', onclick: () => {
          const c = { lists: [], ...(store.json('cc.checklists', null) ?? {}) }; const had = c.lists.find((x) => x.id === L.checklist); const l = tripChecklist(t, had);
          c.lists = had ? c.lists.map((x) => (x === had ? l : x)) : [...c.lists, l]; store.set('cc.checklists', JSON.stringify(c)); L.checklist = l.id; saveTrip(t); render(); say(`"${l.name}" is in Checklists.`);
        } }),
        L.checklist ? el('a', { class: 'btn small-btn ghost', href: '#/checklists', text: 'Open it' }) : null,
        el('button', { type: 'button', class: 'btn small-btn', text: '🎟️ Events there', disabled: !t.stops.length ? true : null, title: t.stops.length ? null : 'Add a stop first', onclick: () => { setIntent('events', { action: 'trip', ...tripEventsQuery(t) }); location.hash = '#/events'; } })),
      el('div', { class: 'row wrap world-trip-budget' }, cat ? el('span', { class: 'small' }, `💰 ${t.name}: $${spent.toFixed(2)} of $${Number(cat.limit).toFixed(0)} spent · `, el('a', { href: '#/budget', text: 'Budget' })) : (() => {
        const lim = el('input', { type: 'number', min: '0', step: '50', inputmode: 'numeric', placeholder: 'Budget $', 'aria-label': 'Trip budget', class: 'world-trip-lim' });
        return [lim, el('button', { type: 'button', class: 'btn small-btn', text: '💰 Give it a budget', onclick: () => {
          const b = { ...emptyBudget(), ...(budget ?? {}) };
          b.cats = [...b.cats, { id: tripCatId(t), name: t.name, icon: '✈️', limit: Math.max(0, Number(lim.value) || 0) }]; b.edited = Date.now(); store.set('cc.budget', JSON.stringify(b)); L.budget = tripCatId(t); saveTrip(t); render(); say(`${t.name} is a category in Budget: log what you spend there under it.`);
        } })];
      })()),
      car && km ? fuel : null);
  }
  function tripCard(t) {
    const st = tripStatus(t); const days = tripDays(t); const km = tripKm(t); const pk = packed(t);
    const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
    const itemIn = el('input', { type: 'text', maxlength: '80', 'aria-label': 'Something to pack', placeholder: 'Something to pack…' });
    const addItem = () => { if (!itemIn.value.trim()) return; t.packing = addItems(t.packing, [itemIn.value]); saveTrip(t); render(); requestAnimationFrame(() => cardsSlot.querySelector('[aria-label="Something to pack"]')?.focus()); };
    itemIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } });
    const fromPins = data.pins.length ? el('select', { 'aria-label': 'Add a stop from your places', onchange: (e) => { const p = data.pins.find((x) => x.id === e.target.value); if (p) { t.stops.push(newStop({ name: p.name, lon: p.lon, lat: p.lat })); saveTrip(t); render(); } } },
      el('option', { value: '', text: '＋ From your places…' }), data.pins.map((p) => el('option', { value: p.id, text: p.name }))) : null;
    return el('section', { class: 'card world-trip', 'aria-label': 'Trip' },
      el('div', { class: 'card-head' }, el('h2', { text: `🧳 ${t.name}` }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close the trip', text: '✕', onclick: () => { tripId = null; addingStop = false; render(); map?.draw(); } })),
      el('p', { class: `small world-trip-status ${st.kind}`, text: [st.text, days ? `${days} day${days === 1 ? '' : 's'}` : '', km ? `about ${km.toLocaleString()} km between stops` : ''].filter(Boolean).join(' · ') }),
      field('Name', el('input', { type: 'text', value: t.name, maxlength: '60', 'aria-label': 'Trip name', onchange: (e) => { t.name = e.target.value.trim() || t.name; saveTrip(t); render(); } })),
      el('div', { class: 'row wrap world-trip-dates' },
        field('Starts', el('input', { type: 'date', value: t.start, 'aria-label': 'Starts', onchange: (e) => { t.start = e.target.value; if (t.end && t.end < t.start) t.end = t.start; saveTrip(t); render(); } })),
        field('Ends', el('input', { type: 'date', value: t.end, min: t.start || null, 'aria-label': 'Ends', onchange: (e) => { t.end = e.target.value; saveTrip(t); render(); } }))),
      el('h3', { text: 'Stops' }),
      t.stops.length ? el('ol', { class: 'world-stops' }, t.stops.map((s, i) => el('li', { class: 'world-stop' },
        el('span', { class: 'world-stop-n', 'aria-hidden': 'true', text: String(i + 1) }),
        el('input', { type: 'text', class: 'world-stop-name', value: s.name, 'aria-label': `Stop ${i + 1} name`, onchange: (e) => { s.name = e.target.value.trim() || s.name; saveTrip(t); render(); } }),
        el('input', { type: 'date', class: 'world-stop-date', value: s.date, min: t.start || null, max: t.end || null, 'aria-label': `Stop ${i + 1} day`, onchange: (e) => { s.date = e.target.value; saveTrip(t); } }),
        el('span', { class: 'world-stop-acts' },
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${s.name} up`, text: '↑', disabled: i === 0, onclick: () => { t.stops = moveStop(t.stops, s.id, -1); saveTrip(t); render(); } }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${s.name} down`, text: '↓', disabled: i === t.stops.length - 1, onclick: () => { t.stops = moveStop(t.stops, s.id, 1); saveTrip(t); render(); } }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${s.name}`, text: '✕', onclick: () => { t.stops = t.stops.filter((x) => x !== s); saveTrip(t); render(); } })))))
        : el('p', { class: 'small muted', text: 'No stops yet.' }),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: `btn small-btn${addingStop ? ' primary' : ''}`, 'aria-pressed': String(addingStop), text: addingStop ? 'Tap the map for the stop…' : '📍 Add a stop on the map', onclick: () => { addingStop = !addingStop; adding = false; render(); if (addingStop) stageSlot.scrollIntoView({ block: 'center' }); } }),
        fromPins, t.stops.length ? el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Show the route', onclick: () => fitTrip(t) }) : null),
      el('h3', { text: `Packing${pk.total ? ` · ${pk.done}/${pk.total}` : ''}` }),
      pk.total ? el('div', { class: 'world-packbar', role: 'progressbar', 'aria-label': 'Packed', 'aria-valuemin': '0', 'aria-valuemax': String(pk.total), 'aria-valuenow': String(pk.done) }, el('span', { style: { width: `${Math.round((pk.done / pk.total) * 100)}%` } })) : null,
      t.packing.length ? el('ul', { class: 'world-pack' }, t.packing.map((it) => el('li', { class: it.done ? 'done' : '' },
        el('label', {}, el('input', { type: 'checkbox', checked: it.done, onchange: (e) => { it.done = e.target.checked; saveTrip(t); render(); } }), ` ${it.text}`),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${it.text}`, text: '✕', onclick: () => { t.packing = t.packing.filter((x) => x !== it); saveTrip(t); render(); } })))) : null,
      el('div', { class: 'row wrap' }, itemIn, el('button', { type: 'button', class: 'btn small-btn', text: 'Add', onclick: addItem }),
        el('button', { type: 'button', class: 'btn small-btn ghost', text: '＋ The basics', onclick: () => { t.packing = addItems(t.packing, BASICS); saveTrip(t); render(); } }),
        pk.done ? el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Uncheck all', onclick: () => { for (const x of t.packing) x.done = false; saveTrip(t); render(); } }) : null),
      linksCard(t),
      field('Notes', el('textarea', { rows: 3, 'aria-label': 'Trip notes', placeholder: 'Flights, hotels, ideas…', onchange: (e) => { t.notes = e.target.value; saveTrip(t); msg.textContent = 'Trip notes saved.'; } }, t.notes)),
      el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Remove trip', onclick: () => { if (!confirm(`Remove the trip ${t.name}?`)) return; (data.removedTrips ??= []).push(t.id); data.trips = data.trips.filter((x) => x !== t); tripId = null; addingStop = false; save(); render(); map?.draw(); } }));
  }

  function render() {
    const pin = data.pins.find((p) => p.id === pinId); const trip = data.trips.find((t) => t.id === tripId);
    if (!headSlot.firstChild) fill(headSlot,
      el('section', { class: 'card world-head' },
        el('div', { class: 'card-head' }, el('div', {}, el('p', { class: 'small muted', text: 'Drag to move, pinch to zoom (far out, a globe). Tap a country or city for its bio; 📍 pin your places with notes and photos; 🧳 plan trips below.' })),
          el('a', { class: 'btn small-btn ghost', href: '#/worldtrivia', text: '🏆 World Trivia' }))));
    const st = mapPane(); if (stageSlot.firstChild !== st) fill(stageSlot, st);
    const btn = st.addBtn; btn.classList.toggle('primary', adding); btn.setAttribute('aria-pressed', String(adding)); btn.textContent = adding ? 'Tap the map to pin…' : '📍 Add pin';
    fill(cardsSlot, pin ? pinCard(pin) : null, place ? placeCard(place) : null, trip ? tripCard(trip) : null, tripsList(), pinsList());
  }
  // (From the assistant: a place shown on the map.)
  const intent = takeIntent('world');
  render();
  if (intent?.map) requestAnimationFrame(() => map?.flyTo(intent.map[0], intent.map[1], 4));
  return () => { map?.destroy(); for (const u of urls.values()) URL.revokeObjectURL(u); };
}
