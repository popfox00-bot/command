// Garage: your vehicles. For each: Schedule (each maintenance job, when it's next due by miles and date, marked done
// into its history), 3D (the car's shape from its real dimensions, turned and pinched, every part a dot to tap; find a
// part and it's shown), Parts (where each is, three DIY videos on YouTube, where to buy) and Details (built in for
// the 2013 Volvo S60 T5, and looked up once from NHTSA's free vehicle database: the VIN decoded, recalls, crash
// rating). Kept on this device.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { KEY, loadGarage, newVehicle, newFill, newExpense, mpgOf, costsOf, readReceipt, EXPENSE_KINDS, nameOf, scheduleOf, markDone, intervalText, partsFor, searchParts, partLinks, videosFor, youTubeId, urls, vinSpecs, recallsOf, ratingOf, tripFuel, lastPrice, yearCost, KM_TO_MI } from './garage-core.js';
import { carViewer, shapeFor } from './garage-3d.js';
import { remindersChanged } from '../../lib/reminders.js';
import { idb } from '../../lib/idb.js';
import { takeIntent } from '../../lib/intents.js';
import { perYear, freqName } from '../bills/bills-core.js';
import { tripKm } from '../world/trips-core.js';

css(new URL('./garage.css', import.meta.url));

const TABS = [['schedule', 'Schedule'], ['costs', 'Costs'], ['3d', '3D'], ['parts', 'Parts'], ['details', 'Details']];
const money = (n) => (n == null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
const SVG = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); for (const c of kids.flat()) if (c) n.append(c); return n; };
const STATUS = { overdue: 'Overdue', soon: 'Due soon', ok: 'Up to date', unknown: 'No record' };
const fmtDate = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

export function mount(host) {
  const g = loadGarage(store.json(KEY, null)); const save = () => { store.set(KEY, JSON.stringify(g)); remindersChanged(); };
  let tab = 'schedule'; let viewer = null; let costForm = null; let draft = null; let reading = ''; let adding = false; let part = null; let looking = false;
  const vehicle = () => g.vehicles.find((v) => v.id === g.current) ?? g.vehicles[0];
  const msg = el('p', { class: 'small', role: 'status' });
  const root = el('div', { class: 'gar' }); host.append(root);
  save();

  async function lookUp(v, force = false) {
    if (looking || (v.info && !force)) return; looking = true; render();
    const info = { at: Date.now(), specs: [], recalls: [], rating: null, errors: [] };
    const get = async (u) => { const r = await fetch(u, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`NHTSA answered ${r.status}`); return r.json(); };
    if (v.vin && v.vin.length === 17) { try { const d = vinSpecs(await get(urls.vin(v.vin))); info.specs = d.specs; if (d.trim && !v.trim) v.trim = d.trim; } catch (e) { info.errors.push(`VIN: ${e.message}`); } }
    try { info.recalls = recallsOf(await get(urls.recalls(v))); } catch (e) { info.errors.push(`Recalls: ${e.message}`); }
    try { info.rating = ratingOf(await get(urls.ratings(v))); } catch (e) { info.errors.push(`Ratings: ${e.message}`); }
    v.info = info; looking = false; save(); render();
  }

  function render() {
    viewer?.destroy(); viewer = null;
    const v = vehicle(); const rows = scheduleOf(v); const over = rows.filter((r) => r.due.status === 'overdue').length; const soon = rows.filter((r) => r.due.status === 'soon').length;
    fill(root,
      el('section', { class: 'card gar-head', 'aria-label': 'Your vehicle' },
        el('div', { class: 'card-head' },
          el('div', { class: 'gar-title' }, el('span', { class: 'gar-icon', 'aria-hidden': 'true', text: '🚗' }), el('div', {}, el('h2', { text: nameOf(v) }), el('p', { class: 'small muted', text: v.vin ? `VIN ${v.vin}` : v.builtIn ? 'Built in' : 'No VIN added' }))),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': adding ? 'Close' : 'Add vehicle', 'aria-expanded': String(adding), text: adding ? '✕' : '＋', onclick: () => { adding = !adding; render(); } })),
        g.vehicles.length > 1 ? el('label', { class: 'field' }, el('span', { text: 'Vehicle' }), (() => { const s = el('select', { 'aria-label': 'Vehicle' }, g.vehicles.map((x) => el('option', { value: x.id, text: nameOf(x), selected: x.id === v.id }))); s.addEventListener('change', () => { g.current = s.value; part = null; save(); render(); }); return s; })()) : null,
        el('div', { class: 'gar-stats' },
          el('label', { class: 'gar-odo' }, el('span', { class: 'small muted', text: 'Odometer' }), (() => { const i = el('input', { type: 'number', inputmode: 'numeric', min: '0', value: String(v.miles || ''), placeholder: '0', 'aria-label': 'Odometer' }); i.addEventListener('change', () => { v.miles = Math.max(0, Math.round(Number(i.value) || 0)); save(); render(); }); return i; })(), el('span', { class: 'small muted', text: 'mi' })),
          el('div', { class: 'gar-badges', 'aria-label': 'Maintenance' }, over ? el('span', { class: 'badge gar-b-over', text: `${over} overdue` }) : null, soon ? el('span', { class: 'badge gar-b-soon', text: `${soon} due soon` }) : null, !over && !soon ? el('span', { class: 'badge gar-b-ok', text: 'Nothing due' }) : null))),
      adding ? addForm() : null,
      el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Garage' }, TABS.map(([id, t]) => el('button', { type: 'button', role: 'tab', class: `seg${tab === id ? ' active' : ''}`, 'aria-selected': String(tab === id), text: t, onclick: () => { tab = id; render(); } }))),
      tab === 'schedule' ? schedulePane(v, rows) : tab === 'costs' ? costsPane(v) : tab === '3d' ? threeDPane(v) : tab === 'parts' ? partsPane(v) : detailsPane(v),
      msg);
    if (tab === 'details' && !v.info) lookUp(v);
  }

  function addForm() {
    const y = el('select', { 'aria-label': 'Year' }, Array.from({ length: 40 }, (_, i) => 2027 - i).map((n) => el('option', { value: String(n), text: String(n), selected: n === 2015 })));
    const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
    const make = el('input', { type: 'text', placeholder: 'Toyota', 'aria-label': 'Make', autocomplete: 'off' });
    const model = el('input', { type: 'text', placeholder: 'Camry', 'aria-label': 'Model', autocomplete: 'off' });
    const trim = el('input', { type: 'text', placeholder: 'Optional', 'aria-label': 'Trim', autocomplete: 'off' });
    const vin = el('input', { type: 'text', placeholder: '17 characters (optional)', 'aria-label': 'VIN', maxlength: '17', autocomplete: 'off', spellcheck: 'false' });
    const miles = el('input', { type: 'number', inputmode: 'numeric', placeholder: 'Current miles', 'aria-label': 'Miles' });
    return el('form', { class: 'card gar-add', onsubmit: (e) => {
      e.preventDefault();
      if (!make.value.trim() || !model.value.trim()) { msg.textContent = 'Enter at least the make and model.'; return; }
      if (vin.value && vin.value.trim().length !== 17) { msg.textContent = 'A VIN has 17 characters (or leave it empty).'; return; }
      const v = newVehicle({ year: y.value, make: make.value, model: model.value, trim: trim.value, vin: vin.value, miles: miles.value });
      if (g.vehicles.some((x) => x.id === v.id)) { msg.textContent = 'That vehicle is already in your garage.'; return; }
      g.vehicles.push(v); g.current = v.id; adding = false; tab = 'details'; save(); msg.textContent = `Added ${nameOf(v)}: looking it up…`; render();
    } },
    el('h2', { text: 'Add a vehicle' }),
    el('div', { class: 'gar-form-grid' }, field('Year', y), field('Make', make), field('Model', model), field('Trim', trim)), field('VIN', vin), field('Odometer', miles),
    el('p', { class: 'small muted', text: 'The first time, it\'s looked up in NHTSA\'s free vehicle database (the VIN decoded, recalls, crash rating), with a general maintenance schedule to adjust.' }),
    el('button', { type: 'submit', class: 'btn primary block', text: 'Add to garage' }));
  }

  // ---- Schedule ----
  function schedulePane(v, rows) {
    const when = (d) => d.status === 'unknown' ? 'Mark it done to start tracking' : [d.milesLeft != null ? (d.milesLeft < 0 ? `${(-d.milesLeft).toLocaleString()} mi overdue` : `in ${d.milesLeft.toLocaleString()} mi`) : null, d.dueAt != null ? (d.daysLeft < 0 ? `due since ${fmtDate(d.dueAt)}` : `by ${fmtDate(d.dueAt)}`) : null].filter(Boolean).join(' · ');
    return el('div', { class: 'gar-pane' },
      el('p', { class: 'small muted', text: v.builtIn ? 'Volvo\'s schedule for this car (service every 10,000 miles or 12 months), with a few jobs owners commonly add. Confirm in your owner\'s manual.' : 'A general schedule: adjust it to your owner\'s manual.' }),
      el('ul', { class: 'gar-list', 'aria-label': 'Maintenance schedule' }, rows.map(({ job, due }) => el('li', { class: `card gar-job gar-${due.status}` },
        el('div', { class: 'card-head' }, el('strong', { text: job.name }), el('span', { class: `badge gar-b-${due.status === 'overdue' ? 'over' : due.status}`, text: STATUS[due.status] })),
        el('p', { class: 'small gar-due', text: when(due) }),
        el('p', { class: 'small muted', text: [intervalText(job), job.last ? `last at ${job.last.miles.toLocaleString()} mi, ${fmtDate(job.last.at)}` : null, job.extra ? 'owner-recommended' : null].filter(Boolean).join(' · ') }),
        job.note ? el('p', { class: 'small muted gar-note', text: job.note }) : null,
        el('div', { class: 'row end' }, el('button', { type: 'button', class: 'btn small-btn', text: '✓ Mark done', 'aria-label': `Mark ${job.name} done`, onclick: () => {
          const m = prompt(`${job.name}: done at how many miles?`, String(v.miles || '')); if (m == null) return;
          markDone(v, job.id, { miles: Number(m) || v.miles }); save(); msg.textContent = `${job.name} marked done.`; render();
        } }))))),
      v.log.length ? el('details', { class: 'card gar-log' }, el('summary', { text: `Service history (${v.log.length})` }), el('ul', {}, v.log.map((l) => el('li', { class: 'small', text: `${fmtDate(l.at)} · ${l.miles.toLocaleString()} mi · ${l.name}` })))) : null);
  }

  // ---- 3D ----
  function threeDPane(v) {
    const parts = partsFor(v); const canvas = el('canvas', { class: 'gar-canvas', 'aria-label': `3D model of the ${nameOf(v)}: drag to turn, pinch to zoom, tap a dot for its part` });
    const card = el('div', { 'aria-live': 'polite' });
    // (A part chosen: shown in the car in its own colour, the other dots hidden; Show all parts (or a tap on the empty space) lets it go.)
    const show = (p) => { part = p; fill(card, p ? [el('button', { type: 'button', class: 'btn small-btn g3d-all', text: 'Show all parts', onclick: () => { viewer?.select(null); show(null); } }), partCard(v, p)] : el('p', { class: 'small muted center', text: 'Tap a yellow dot for its part, or search above.' })); };
    const q = el('input', { type: 'search', placeholder: 'Find a part: oil filter, battery…', 'aria-label': 'Find a part', list: 'gar-part-list', autocomplete: 'off' });
    const go = () => { const hit = searchParts(q.value, parts)[0]; if (!hit) { msg.textContent = `No part matches "${q.value}".`; return; } msg.textContent = ''; viewer?.select(hit); show(hit); };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }); q.addEventListener('change', go);
    const see = el('input', { type: 'checkbox', checked: true }); see.addEventListener('change', () => viewer?.setSeeThrough(see.checked));
    const pane = el('div', { class: 'gar-pane' },
      el('div', { class: 'gar-find' }, q, el('datalist', { id: 'gar-part-list' }, parts.map((p) => el('option', { value: p.name }))), el('button', { type: 'button', class: 'btn primary', text: 'Find', onclick: go })),
      el('div', { class: 'card gar-stage' }, canvas,
        el('div', { class: 'gar-zoom' }, el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom in', text: '+', onclick: () => viewer?.zoomBy(1.2) }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom out', text: '−', onclick: () => viewer?.zoomBy(1 / 1.2) })),
        el('div', { class: 'row space gar-stage-foot' }, el('label', { class: 'check' }, see, el('span', { class: 'small', text: 'See-through' })), el('span', { class: 'small muted', text: v.builtIn ? 'Shaped to the 2013 S60\'s dimensions · part spots approximate' : 'A typical body shape · part spots approximate' }))),
      card);
    requestAnimationFrame(() => { if (!canvas.isConnected) return; viewer = carViewer(canvas, { color: v.color || '#7a7f87', shape: shapeFor(v), parts, onPick: show }); if (part) viewer.select(part); show(part); });
    return pane;
  }
  /** A part: where it is, three DIY videos, videos you kept, where to buy. */
  function partCard(v, p) {
    v.videos ??= {}; const kept = v.videos[p.id] ?? [];
    const link = el('input', { type: 'url', placeholder: 'Paste a YouTube link to keep it here', 'aria-label': `Keep a video for ${p.name}`, autocomplete: 'off' });
    return el('section', { class: 'card gar-part', 'aria-label': p.name },
      el('div', { class: 'card-head' }, el('h2', { text: p.name }), el('span', { class: 'badge', text: p.system })),
      el('p', { class: 'small', text: p.where }),
      el('h3', { class: 'gar-sub', text: '▶️ DIY videos' }),
      el('ul', { class: 'gar-videos', 'aria-label': 'DIY videos' }, videosFor(v, p).map((x, i) => el('li', {}, el('a', { class: 'gar-video', href: x.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Video option ${i + 1}: ${x.title}` }, el('span', { class: 'gar-play', 'aria-hidden': 'true', text: '▶' }), el('span', { class: 'gar-video-text' }, el('strong', { text: x.title }), el('span', { class: 'small muted', text: `YouTube · ${x.sub}` })))))),
      kept.length ? el('ul', { class: 'gar-videos', 'aria-label': 'Videos you kept' }, kept.map((k) => el('li', { class: 'gar-kept' }, el('a', { class: 'gar-video', href: `https://www.youtube.com/watch?v=${k.id}`, target: '_blank', rel: 'noopener noreferrer' }, el('span', { class: 'gar-play', 'aria-hidden': 'true', text: '★' }), el('span', { class: 'gar-video-text' }, el('strong', { text: k.title || 'Your video' }), el('span', { class: 'small muted', text: `youtu.be/${k.id}` }))),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${k.title || 'video'}`, text: '✕', onclick: () => { v.videos[p.id] = kept.filter((x) => x !== k); save(); render(); } })))) : null,
      kept.length < 3 ? el('form', { class: 'gar-keep', onsubmit: (e) => { e.preventDefault(); const id = youTubeId(link.value); if (!id) { msg.textContent = 'That isn\'t a YouTube link.'; return; } const title = prompt('A name for it', p.name) ?? ''; v.videos[p.id] = [...kept, { id, title: title.trim().slice(0, 80) }]; save(); msg.textContent = 'Video kept for this part.'; render(); } }, link, el('button', { type: 'submit', class: 'btn small-btn', text: 'Keep' })) : null,
      el('div', { class: 'row wrap' }, el('span', { class: 'small muted', text: 'Parts:' }), partLinks(v, p).map(([t, u]) => el('a', { class: 'btn small-btn ghost', href: u, target: '_blank', rel: 'noopener noreferrer', text: t }))));
  }

  // ---- Parts ----
  function partsPane(v) {
    const parts = partsFor(v); const list = el('ul', { class: 'gar-list', 'aria-label': 'Parts' });
    const q = el('input', { type: 'search', placeholder: 'Search parts', 'aria-label': 'Search parts', autocomplete: 'off' });
    const draw = () => { const shown = q.value.trim() ? searchParts(q.value, parts) : parts; fill(list, shown.map((p) => el('li', { class: 'card gar-part-row' },
      el('div', {}, el('div', { class: 'card-head' }, el('strong', { text: p.name }), el('span', { class: 'badge', text: p.system })), el('p', { class: 'small muted', text: p.where })),
      el('div', { class: 'row end' }, el('button', { type: 'button', class: 'btn small-btn', text: 'Show in 3D', 'aria-label': `Show ${p.name} in 3D`, onclick: () => { part = p; tab = '3d'; render(); } }))))); };
    q.addEventListener('input', draw); draw();
    return el('div', { class: 'gar-pane' }, q, list);
  }

  // ---- Details ----
  // ---- 💲 Costs: fill-ups and other expenses; what they come to (a month at a time, per mile, miles per gallon); a
  // receipt's photo read on the phone (Tesseract, offline) to fill in the form, and kept with the expense. ----
  function costsPane(v) {
    const c = costsOf(v); const m = mpgOf(v.fuel ?? []);
    const tile = (label, value, sub) => el('div', { class: 'gar-tile' }, el('span', { class: 'small muted', text: label }), el('strong', { text: value }), sub ? el('span', { class: 'small muted', text: sub }) : null);
    const log = [...(v.fuel ?? []).map((f) => ({ ...f, type: 'fuel' })), ...(v.expenses ?? []).map((e) => ({ ...e, type: 'other' }))].sort((a, b) => b.at - a.at);
    return el('div', { class: 'gar-costs' },
      el('section', { class: 'card' },
        el('div', { class: 'gar-tiles' }, tile('Last 12 months', money(c.months.reduce((s, x) => s + x.fuel + x.other, 0)), `${money(c.months.reduce((s, x) => s + x.fuel, 0))} fuel`), tile('Cost per mile', c.perMile != null ? money(c.perMile) : '—', c.driven ? `over ${c.driven.toLocaleString('en-US')} mi` : 'log 2+ fill-ups'), tile('Miles per gallon', m.avg != null ? String(m.avg) : '—', m.best != null ? `best ${m.best} · worst ${m.worst}` : 'log full tanks')),
        el('div', { class: 'row wrap' },
          el('button', { type: 'button', class: 'btn small-btn primary', text: '⛽ Add fill-up', onclick: () => { costForm = 'fuel'; draft = null; render(); } }),
          el('button', { type: 'button', class: 'btn small-btn', text: '🧾 Add expense', onclick: () => { costForm = 'other'; draft = null; render(); } }),
          (() => { const f = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Receipt photo', onchange: () => f.files[0] && scanReceipt(v, f.files[0]) }); return [f, el('button', { type: 'button', class: 'btn small-btn', text: '📷 Scan a receipt', onclick: () => f.click() })]; })()),
        reading ? el('p', { class: 'small', role: 'status', text: reading }) : null),
      costForm ? costFormCard(v) : null,
      tripCostCard(v), ownCard(v),
      el('section', { class: 'card', 'aria-label': 'Spending by month' }, el('h3', { class: 'gar-h3', text: 'Spending by month' }), spendChart(c.months)),
      m.points.length > 1 ? el('section', { class: 'card', 'aria-label': 'Miles per gallon' }, el('h3', { class: 'gar-h3', text: 'Miles per gallon' }), mpgChart(m.points)) : null,
      el('section', { class: 'card', 'aria-label': 'Cost log' }, el('h3', { class: 'gar-h3', text: 'Log' }),
        log.length ? el('ul', { class: 'gar-log' }, log.map((x) => el('li', { class: 'gar-log-row' },
          el('span', { class: 'gar-log-ic', 'aria-hidden': 'true', text: x.type === 'fuel' ? '⛽' : '🧾' }),
          el('span', { class: 'gar-log-main' }, el('strong', { text: x.type === 'fuel' ? `${x.gallons ? `${x.gallons} gal` : 'Fill-up'}${x.full ? '' : ' (partial)'}` : x.kind }), el('span', { class: 'small muted', text: [fmtDate(x.at), x.miles ? `${x.miles.toLocaleString('en-US')} mi` : '', x.note].filter(Boolean).join(' · ') })),
          x.receipt ? el('button', { type: 'button', class: 'btn small-btn ghost', text: '🧾', 'aria-label': 'Open the receipt', onclick: async () => { const b = await idb.get(x.receipt); if (b) window.open(URL.createObjectURL(b), '_blank', 'noopener'); } }) : el('span'),
          el('span', { class: 'gar-log-amt', text: money(x.type === 'fuel' ? x.cost : x.amount) }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove', text: '✕', onclick: async () => { if (!confirm('Remove this entry?')) return; if (x.type === 'fuel') v.fuel = v.fuel.filter((y) => y.id !== x.id); else { v.expenses = v.expenses.filter((y) => y.id !== x.id); if (x.receipt) await idb.del(x.receipt); } save(); render(); } }))))
          : el('p', { class: 'small muted', text: 'Nothing logged yet. Add fill-ups for miles per gallon and cost per mile, and expenses (service, parts, insurance…), or scan a receipt.' })));
  }
  // ---- a drive's fuel cost: miles typed or a Travel trip's, at the miles per gallon logged and the last price paid ----
  let trip = { miles: '', round: false, from: '' };
  function tripCostCard(v) {
    const trips = (store.json('cc.world', null)?.trips ?? []).filter((t) => tripKm(t) > 0);
    const out = el('p', { class: 'gar-tripout', role: 'status' });
    const miles = el('input', { type: 'number', min: '0', inputmode: 'decimal', value: trip.miles, placeholder: 'Miles', 'aria-label': 'Miles to drive' });
    const round = el('input', { type: 'checkbox', checked: trip.round ? true : null, 'aria-label': 'Round trip' });
    const mpg = el('input', { type: 'number', min: '1', step: '0.1', inputmode: 'decimal', value: v.mpg ? String(v.mpg) : '', placeholder: String(mpgOf(v.fuel ?? []).avg ?? 25), 'aria-label': 'Miles per gallon' });
    const price = el('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', value: v.gasPrice ? String(v.gasPrice) : '', placeholder: String(lastPrice(v) ?? 3.5), 'aria-label': 'Price a gallon' });
    const fromTrip = trips.length ? el('select', { 'aria-label': 'From a Travel trip' }, el('option', { value: '', text: 'Or a Travel trip…' }), trips.map((t) => el('option', { value: t.id, text: `${t.name} (${Math.round(tripKm(t) * KM_TO_MI)} mi)`, selected: trip.from === t.id }))) : null;
    const calc = () => {
      trip = { miles: miles.value, round: round.checked, from: fromTrip?.value ?? '' };
      const f = tripFuel(v, miles.value, { roundTrip: round.checked, mpg: mpg.value || mpg.placeholder, price: price.value || price.placeholder });
      out.textContent = f.miles ? `${f.miles.toLocaleString('en-US')} mi · about ${f.gallons} gal at ${f.mpg} mpg${f.cost != null ? ` · ≈ ${money(f.cost)} in fuel (at ${money(f.price)}/gal)` : ''}` : 'Type the miles, or pick a trip.';
    };
    fromTrip?.addEventListener('change', () => { const t = trips.find((x) => x.id === fromTrip.value); if (t) miles.value = String(Math.round(tripKm(t) * KM_TO_MI)); calc(); });
    for (const i of [miles, round]) i.addEventListener('input', calc);
    mpg.addEventListener('change', () => { v.mpg = Number(mpg.value) || null; save(); calc(); });
    price.addEventListener('change', () => { v.gasPrice = Number(price.value) || null; save(); calc(); });
    const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
    const card = el('section', { class: 'card gar-trip', 'aria-label': 'Trip cost' }, el('h3', { class: 'gar-h3', text: '⛽ What a drive costs' }),
      el('div', { class: 'gar-tripgrid' }, field('Miles', miles), fromTrip ? field('Trip', fromTrip) : null, field('Miles per gallon', mpg), field('$ a gallon', price)),
      el('label', { class: 'row' }, round, ' Round trip'), out,
      el('p', { class: 'small muted', text: 'Miles per gallon from your full-tank fill-ups and the last price you paid, unless you set your own.' }));
    calc(); return card;
  }
  // ---- owning it: its value (counted in Inventory), its bills (insurance, loan… set in Bills) and a year's cost ----
  function ownCard(v) {
    const bills = (store.json('cc.bills', null)?.bills ?? []).filter((b) => b.vehicle === v.id && b.active);
    const yc = yearCost(v, bills.reduce((t, b) => t + perYear(b), 0));
    const value = el('input', { type: 'number', min: '0', step: '100', inputmode: 'numeric', value: v.value ? String(v.value) : '', placeholder: 'What it\'s worth', 'aria-label': 'Value' });
    value.addEventListener('change', () => { v.value = Math.max(0, Math.round(Number(value.value) || 0)) || null; save(); render(); });
    return el('section', { class: 'card gar-own', 'aria-label': 'Owning it' }, el('h3', { class: 'gar-h3', text: '🧾 Owning it' }),
      el('div', { class: 'gar-tiles' },
        el('div', { class: 'gar-tile' }, el('span', { class: 'small muted', text: 'A year, all in' }), el('strong', { text: money(yc.total) }), el('span', { class: 'small muted', text: `${money(yc.logged)} logged + ${money(yc.bills)} bills` })),
        el('div', { class: 'gar-tile' }, el('span', { class: 'small muted', text: 'A month' }), el('strong', { text: money(Math.round((yc.total / 12) * 100) / 100) }))),
      bills.length ? el('ul', { class: 'gar-bills' }, bills.map((b) => el('li', {}, el('a', { href: '#/bills', onclick: () => import('../../lib/intents.js').then((m) => m.setIntent('bills', { action: 'open', id: b.id })), text: `${b.icon} ${b.name}` }), el('span', { class: 'small muted', text: `${money(b.amount)} ${freqName(b.freq).toLowerCase()}` }))))
        : el('p', { class: 'small muted' }, 'Insurance, a loan or registration? Add it in ', el('a', { href: '#/bills', text: 'Bills' }), ' and choose this vehicle, and it\'s counted here.'),
      el('label', { class: 'field' }, el('span', { text: 'Value (shown in Inventory with what you own)' }), value));
  }
  function costFormCard(v) {
    const d = draft ?? {}; const today = new Date().toISOString().slice(0, 10);
    const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
    const date = el('input', { type: 'date', value: d.date ?? today, 'aria-label': 'Date' });
    const num = (label, val, ph) => el('input', { type: 'number', step: 'any', min: '0', inputmode: 'decimal', value: val ?? '', placeholder: ph, 'aria-label': label });
    if (costForm === 'fuel') {
      const miles = num('Odometer at fill-up', d.miles ?? (v.miles || ''), 'mi'); const gal = num('Gallons', d.gallons, 'e.g. 11.5'); const cost = num('Fuel cost', d.amount, '$');
      const full = el('input', { type: 'checkbox', checked: true, 'aria-label': 'Filled the tank' });
      return el('form', { class: 'card gar-form', 'aria-label': 'Add fill-up', onsubmit: (e) => { e.preventDefault(); const f = newFill({ at: Date.parse(`${date.value || today}T12:00:00`), miles: miles.value, gallons: gal.value, cost: cost.value, full: full.checked }); (v.fuel ??= []).push(f); if (f.miles > v.miles) v.miles = f.miles; costForm = null; draft = null; save(); record('garage:log'); msg.textContent = 'Fill-up added.'; render(); } },
        el('h3', { class: 'gar-h3', text: '⛽ Fill-up' }), field('Date', date), field('Odometer (mi)', miles), field('Gallons', gal), field('Cost ($)', cost),
        el('label', { class: 'check' }, full, el('span', { class: 'small', text: 'Filled the tank (counts for miles per gallon)' })),
        el('div', { class: 'row' }, el('button', { type: 'submit', class: 'btn primary', text: 'Add' }), el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: () => { costForm = null; draft = null; render(); } })));
    }
    const kind = el('select', { 'aria-label': 'Kind' }, EXPENSE_KINDS.map((k) => el('option', { value: k, text: k, selected: k === (d.kind && d.kind !== 'fuel' ? d.kind : 'Service') ? true : null })));
    const amount = num('Amount', d.amount, '$'); const note = el('input', { type: 'text', value: d.vendor ?? '', placeholder: 'What, where (optional)', 'aria-label': 'Note' });
    return el('form', { class: 'card gar-form', 'aria-label': 'Add expense', onsubmit: (e) => { e.preventDefault(); (v.expenses ??= []).push(newExpense({ at: Date.parse(`${date.value || today}T12:00:00`), kind: kind.value, amount: amount.value, note: note.value, receipt: d.receipt ?? null })); costForm = null; draft = null; save(); record('garage:log'); msg.textContent = 'Expense added.'; render(); } },
      el('h3', { class: 'gar-h3', text: d.receipt ? '🧾 Expense (from the receipt: check it)' : '🧾 Expense' }), field('Kind', kind), field('Amount ($)', amount), field('Date', date), field('Note', note),
      el('div', { class: 'row' }, el('button', { type: 'submit', class: 'btn primary', text: 'Add' }), el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: async () => { if (d.receipt) await idb.del(d.receipt); costForm = null; draft = null; render(); } })));
  }
  async function scanReceipt(v, file) {
    reading = 'Reading the receipt… (on this phone)'; render();
    let text = '';
    try { const { textFromImage } = await import('../rap/rap-import.js'); text = await textFromImage(file, (p) => { reading = `Reading the receipt… ${Math.round(p * 100)}%`; const st = root.querySelector('.gar-costs [role="status"]'); if (st) st.textContent = reading; }); } catch (e) { reading = `Couldn't read it (${e.message}): fill it in yourself.`; }
    const r = readReceipt(text);
    // (The photo kept on this phone with the expense, made small.)
    let receipt = null;
    try { const bmp = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)); const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close?.(); const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.82)); receipt = `garage.receipt.${Date.now().toString(36)}`; await idb.set(receipt, blob); } catch { receipt = null; }
    draft = { ...r, receipt: r.kind === 'fuel' ? null : receipt }; if (r.kind === 'fuel' && receipt) await idb.del(receipt);
    costForm = r.kind === 'fuel' ? 'fuel' : 'other';
    reading = text ? `Read: ${[r.vendor, r.amount != null ? money(r.amount) : null, r.date, r.gallons ? `${r.gallons} gal` : null].filter(Boolean).join(' · ') || 'nothing clear'}. Check it below.` : reading;
    render();
  }
  // (Bars: each month's fuel and other costs stacked, a gap between; a tooltip on each; a table too.)
  function spendChart(months) {
    const W = 340; const H = 160; const padL = 34; const padB = 20; const max = Math.max(50, ...months.map((x) => x.fuel + x.other));
    const nice = (() => { const p = 10 ** Math.floor(Math.log10(max)); for (const k of [1, 2, 2.5, 5, 10]) if (k * p >= max) return k * p; return 10 * p; })();
    const bw = (W - padL) / months.length; const y = (val) => H - padB - (val / nice) * (H - padB - 8);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gar-chart', role: 'img', 'aria-label': 'Spending by month, fuel and other costs' },
      [0, 0.5, 1].map((t) => [sv('line', { x1: padL, x2: W, y1: y(nice * t), y2: y(nice * t), class: 'gar-grid' }), sv('text', { x: padL - 4, y: y(nice * t) + 3, class: 'gar-axis', 'text-anchor': 'end' }, `$${Math.round(nice * t)}`)]),
      months.map((mo, i) => {
        const x = padL + i * bw + bw * 0.18; const w = bw * 0.64; const yf = y(mo.fuel); const yo = y(mo.fuel + mo.other);
        return sv('g', { class: 'gar-bar' },
          sv('title', {}, `${mo.label}: ${money(mo.fuel + mo.other)} (fuel ${money(mo.fuel)}, other ${money(mo.other)})`),
          sv('rect', { x: padL + i * bw, y: 0, width: bw, height: H - padB, fill: 'transparent' }),
          mo.fuel ? sv('rect', { x, y: yf, width: w, height: Math.max(1, H - padB - yf), rx: 2, class: 'gar-fuel' }) : null,
          mo.other ? sv('rect', { x, y: yo, width: w, height: Math.max(1, yf - yo - (mo.fuel ? 2 : 0)), rx: 2, class: 'gar-other' }) : null,
          sv('text', { x: padL + i * bw + bw / 2, y: H - 6, class: 'gar-axis', 'text-anchor': 'middle' }, i % 2 === months.length % 2 ? mo.label : ''));
      }));
    return el('div', {}, el('div', { class: 'gar-legend' }, el('span', {}, el('i', { class: 'gar-sw gar-fuel-bg' }), 'Fuel'), el('span', {}, el('i', { class: 'gar-sw gar-other-bg' }), 'Other')), svg,
      el('details', { class: 'gar-table' }, el('summary', { class: 'small', text: 'As a table' }), el('table', {}, el('tr', {}, el('th', { text: 'Month' }), el('th', { text: 'Fuel' }), el('th', { text: 'Other' })), months.map((mo) => el('tr', {}, el('td', { text: mo.label }), el('td', { text: money(mo.fuel) }), el('td', { text: money(mo.other) }))))));
  }
  function mpgChart(points) {
    const W = 340; const H = 140; const padL = 30; const padB = 18; const lo = Math.floor(Math.min(...points.map((p) => p.mpg)) - 2); const hi = Math.ceil(Math.max(...points.map((p) => p.mpg)) + 2);
    const x = (i) => padL + (i / (points.length - 1)) * (W - padL - 8); const y = (v2) => H - padB - ((v2 - lo) / (hi - lo)) * (H - padB - 8);
    return sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gar-chart', role: 'img', 'aria-label': `Miles per gallon, ${points.length} fill-ups` },
      [lo, hi].map((t) => [sv('line', { x1: padL, x2: W, y1: y(t), y2: y(t), class: 'gar-grid' }), sv('text', { x: padL - 4, y: y(t) + 3, class: 'gar-axis', 'text-anchor': 'end' }, String(t))]),
      sv('polyline', { points: points.map((p, i) => `${x(i)},${y(p.mpg)}`).join(' '), class: 'gar-line' }),
      points.map((p, i) => sv('g', {}, sv('title', {}, `${fmtDate(p.at)}: ${p.mpg} mpg at ${p.miles.toLocaleString('en-US')} mi`), sv('circle', { cx: x(i), cy: y(p.mpg), r: 10, fill: 'transparent' }), sv('circle', { cx: x(i), cy: y(p.mpg), r: 4, class: 'gar-dot' }))));
  }

  function detailsPane(v) {
    const i = v.info; const specs = [...(v.specs ?? []), ...(i?.specs ?? []).filter(([k]) => !(v.specs ?? []).some(([s]) => s === k))];
    return el('div', { class: 'gar-pane' },
      el('section', { class: 'card' }, el('h2', { text: 'Specifications' }),
        specs.length ? el('dl', { class: 'gar-specs', 'aria-label': 'Specifications' }, specs.flatMap(([k, val]) => [el('dt', { text: k }), el('dd', { text: val })])) : el('p', { class: 'small muted', text: v.vin ? 'No details yet.' : 'Add the VIN for its full details.' }),
        i?.rating?.overall ? el('p', { class: 'small', text: `⭐ NHTSA overall crash rating: ${i.rating.overall} of 5${i.rating.description ? ` (${i.rating.description})` : ''}` }) : null),
      el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', { text: 'Recalls' }), i ? el('span', { class: 'badge', text: String(i.recalls.length) }) : null),
        looking ? el('p', { class: 'small muted', text: 'Looking it up at NHTSA…' }) : !i ? null : i.recalls.length ? el('ul', { class: 'gar-recalls', 'aria-label': 'Recalls' }, i.recalls.map((r) => el('li', {}, el('strong', { text: r.component || 'Recall' }), el('span', { class: 'small muted', text: ` · ${r.id}${r.date ? ` · ${r.date}` : ''}` }), el('p', { class: 'small', text: r.summary }), r.remedy ? el('p', { class: 'small muted', text: `Remedy: ${r.remedy}` }) : null))) : el('p', { class: 'small muted', text: i.errors.some((e) => /^Recalls/.test(e)) ? 'Couldn\'t load the recalls.' : 'No recalls listed for this model year.' })),
      i?.errors.length ? el('p', { class: 'small mab-err', text: `Couldn't look up everything (${i.errors.join('; ')}). Built-in details are shown; try again when online.` }) : null,
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn', text: looking ? 'Looking up…' : '↻ Look up again', disabled: looking, onclick: () => lookUp(v, true) }),
        v.builtIn ? null : el('button', { type: 'button', class: 'btn ghost', text: 'Remove vehicle', onclick: () => { if (!confirm(`Remove ${nameOf(v)} and its history?`)) return; g.vehicles = g.vehicles.filter((x) => x.id !== v.id); g.current = g.vehicles[0]?.id; part = null; save(); render(); } })),
      i ? el('p', { class: 'small muted', text: `From NHTSA, ${fmtDate(i.at)}.` }) : null);
  }

  { const it = takeIntent('garage'); if (it?.tab && TABS.some(([id]) => id === it.tab)) tab = it.tab; }
  render();
  return () => { viewer?.destroy(); };
}
