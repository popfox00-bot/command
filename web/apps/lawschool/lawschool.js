// Law School, in three tabs: Tracker (your applications), 1L Study (a daily study game for first year: study/) and
// Settings (appearance, backup and restore, study reset and reminders: law-settings.js).
// Tracker: a dashboard (how many in each status, decisions in and still out, what's coming up: deposit deadlines,
// FAFSA, an LSAT retake), the schools as pins on a map of the US coloured by status (tap a pin to set it; tap a state to
// zoom in; zoomed in, a pin opens the school: its status, decision date, scholarship, net cost, deposit deadline, IP and
// tech program notes, its picture and summary from Wikipedia, website, ABA 509 admission numbers and deadlines), and
// the admitted schools compared side by side. Kept on this device; upgraded in place from older versions, the first version's copy kept apart (lawschool-core.js: migrate).
import { css, el, fill, store } from '../../lib/dom.js';
import { WIDTH, HEIGHT, STATES } from './us-states.js';
import { SCHOOLS as ABA, YEAR as ABA_YEAR } from './aba509.js';
import { KEY, loadTracker as loadCore, abaMatch, statsFor, STATUSES, statusOf, project, newSchool, tally, decisions, upcoming, depositOf, setDeposit, compare, disclosureSearch, wikiUrls, bestTitle, fromSummary, fromEntity } from './lawschool-core.js';
import { remindersChanged } from '../../lib/reminders.js';
import { takeIntent } from '../../lib/intents.js';

css(new URL('./lawschool.css', import.meta.url));

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) { if (v == null) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); } for (const c of kids.flat()) if (c) n.append(c); return n; };

const loadTracker = () => loadCore(store);
const TABS = [['tracker', 'Tracker', ''], ['study', '1L Study', 'study'], ['settings', 'Settings', 'settings']];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const longDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const money = (v) => { const n = Number(String(v ?? '').replace(/[$,\s]/g, '')); return String(v ?? '').trim() && Number.isFinite(n) ? `$${Math.round(n).toLocaleString('en-US')}` : '—'; };

export function mount(host) {
  const tabOf = () => TABS.find((t) => t[2] && t[2] === (location.hash || '').split('/')[2])?.[0] ?? 'tracker';
  const switcher = el('nav', { class: 'segmented law-tabs', role: 'tablist', 'aria-label': 'Law School' });
  const body = el('div', { class: 'law-body' }); host.append(switcher, body);
  // (A tab: its address (#/lawschool, #/lawschool/study, #/lawschool/settings), so Back and links work; shown here.)
  let tab = null; let stop = null; let n = 0;
  function show(id) {
    if (id === tab) return; tab = id; const mine = ++n;
    if (typeof stop === 'function') stop(); stop = null; fill(body);
    fill(switcher, TABS.map(([t, label, path]) => el('button', { type: 'button', class: `seg${tab === t ? ' active' : ''}`, role: 'tab', 'aria-selected': String(tab === t), text: label, onclick: () => { const h = `#/lawschool${path ? `/${path}` : ''}`; if (location.hash !== h) location.hash = h; show(t); } })));
    if (id === 'tracker') { stop = tracker(body); return; }
    import(id === 'study' ? './study/study.js' : './law-settings.js').then((m) => { if (mine === n) stop = m.mount(body); }).catch((e) => fill(body, el('p', { class: 'card small warn-text', role: 'alert', text: `Couldn't open it: ${e.message}` })));
  }
  const onHash = () => { if ((location.hash || '').startsWith('#/lawschool')) show(tabOf()); };
  addEventListener('hashchange', onHash);
  show(tabOf());
  return () => { removeEventListener('hashchange', onHash); n++; if (typeof stop === 'function') stop(); };
}

function tracker(host) {
  const data = loadTracker(); const save = () => { store.set(KEY, JSON.stringify(data)); remindersChanged(); };
  let view2 = 'map';
  let zoom = null; let picked = null; let adding = false; let statusFor = null; let anim = 0;
  const msg = el('p', { class: 'small', role: 'status' });
  const root = el('div', { class: 'law' }); host.append(root);
  const svg = s('svg', { class: 'law-map', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'img', 'aria-label': 'Map of the United States with your law schools' });
  const stateOf = (code) => STATES.find((x) => x.code === code);
  const where = (sc) => (sc.lon != null && sc.lat != null ? project(sc.lon, sc.lat) : (() => { const b = stateOf(sc.state)?.box ?? [0, 0, WIDTH, HEIGHT]; return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; })());

  // ---- the view: the whole map, or a state (its box, padded, the map's shape) ----
  const boxFor = (code) => { if (!code) return [0, 0, WIDTH, HEIGHT]; const [x0, y0, x1, y1] = stateOf(code).box; let w = x1 - x0; let h = y1 - y0; const pad = Math.max(w, h) * 0.12; w += pad * 2; h += pad * 2; const ar = WIDTH / HEIGHT; if (w / h > ar) h = w / ar; else w = h * ar; const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; return [cx - w / 2, cy - h / 2, w, h]; };
  let view = boxFor(null);
  function goTo(code) {
    const from = view; const to = boxFor(code); zoom = code; picked = null; statusFor = null; cancelAnimationFrame(anim); const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 350); const e = 1 - (1 - k) ** 3; view = from.map((v, i) => v + (to[i] - v) * e); drawMap(); if (k < 1) anim = requestAnimationFrame(step); else render(); };
    anim = requestAnimationFrame(step);
  }

  function drawMap() {
    // (A pin the same size on screen whatever the zoom and the screen: map units a pixel.)
    svg.setAttribute('viewBox', view.join(' ')); const unit = view[2] / (svg.getBoundingClientRect().width || WIDTH);
    fill(svg,
      s('g', { class: 'law-states' }, STATES.map((st) => s('path', { d: st.d, class: `law-state${zoom === st.code ? ' on' : ''}${data.schools.some((x) => x.state === st.code) ? ' has' : ''}`, 'data-state': st.code, 'aria-label': st.name, onclick: () => { if (zoom !== st.code) goTo(st.code); } }, s('title', {}, st.name)))),
      s('g', { class: 'law-pins' }, data.schools.filter((sc) => !zoom || sc.state === zoom).map((sc) => {
        const [x, y] = where(sc); const [, label, color] = statusOf(sc.status); const r = (zoom ? 10 : 7) * unit;
        return s('g', { class: `law-pin${picked === sc.id ? ' on' : ''}`, 'data-school': sc.id, transform: `translate(${x} ${y})`, role: 'button', tabindex: '0', 'aria-label': `${sc.name}: ${label}`, onclick: (e) => { e.stopPropagation(); tapPin(sc); } },
          s('circle', { r: r * 1.6, fill: 'transparent' }), s('circle', { r, fill: color, stroke: '#fff', 'stroke-width': 2 * unit }),
          zoom ? (() => { const left = x > view[0] + view[2] * 0.55; return s('text', { x: left ? -r * 1.5 : r * 1.5, y: r * 0.45, 'font-size': 13 * unit, 'text-anchor': left ? 'end' : 'start', class: 'law-pin-label' }, sc.name); })() : null);
      })));
  }
  function tapPin(sc) { if (zoom) { picked = sc.id; statusFor = null; } else { statusFor = sc.id; picked = null; } render(); }

  async function lookUp(sc) {
    const get = async (u) => { const r = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`${r.status}`); return r.json(); };
    try {
      const title = bestTitle(await get(wikiUrls.search(`${sc.name} law school`))) ?? sc.name;
      const w = fromSummary(await get(wikiUrls.summary(title)));
      sc.wiki = { title: w.title, extract: w.extract, url: w.url }; if (w.lon != null) { sc.lon = w.lon; sc.lat = w.lat; }
      if (w.qid) { try { const e = fromEntity(await get(wikiUrls.entity(w.qid)), w.qid); if (e.website) sc.website = e.website; if (sc.lon == null && e.lon != null) { sc.lon = e.lon; sc.lat = e.lat; } } catch { /* without it */ } }
      // (Its picture, made small and kept here: the app shows only pictures of its own.)
      if (w.image) { try { const b = await (await fetch(w.image, { credentials: 'omit' })).blob(); const bmp = await createImageBitmap(b); const k = Math.min(1, 480 / bmp.width); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); sc.image = c.toDataURL('image/jpeg', 0.8); } catch { /* no picture */ } }
      msg.textContent = sc.lon != null ? `Found ${sc.name} on Wikipedia.` : `Found ${sc.name}, but not where it is: pinned in the middle of its state.`;
    } catch { msg.textContent = `Couldn't look up ${sc.name} (offline?): pinned in the middle of its state. Try ↻ later.`; }
    save(); render();
  }

  function render() {
    const t = tally(data.schools);
    drawMap();
    const z = zoom ? stateOf(zoom) : null; const sc = data.schools.find((x) => x.id === (picked ?? statusFor));
    fill(root,
      z ? null : dashboard(t),
      z ? null : el('div', { class: 'segmented law-views', role: 'tablist', 'aria-label': 'Tracker view' }, [['map', 'Map'], ['compare', `Compare (${data.schools.filter((x) => x.status === 'admitted').length})`]].map(([id, label]) => el('button', { type: 'button', role: 'tab', class: `seg${view2 === id ? ' active' : ''}`, 'aria-selected': String(view2 === id), text: label, onclick: () => { view2 = id; render(); } }))),
      !z && view2 === 'compare' ? compareView() : null,
      view2 === 'compare' && !z ? msg : el('section', { class: 'card law-head' },
        el('div', { class: 'card-head' }, el('div', {}, el('h2', { text: z ? z.name : 'Your law schools' }), el('p', { class: 'small muted', text: z ? 'Tap a school for its details.' : 'Tap a state to zoom in; tap a pin to set its result.' })),
          z ? el('button', { type: 'button', class: 'btn small-btn', text: '‹ All states', onclick: () => goTo(null) }) : el('button', { type: 'button', class: 'icon-btn', 'aria-label': adding ? 'Close' : 'Add a school', 'aria-expanded': String(adding), text: adding ? '✕' : '＋', onclick: () => { adding = !adding; render(); } })),
        el('div', { class: 'law-tally', 'aria-label': 'Results' }, STATUSES.filter(([id]) => t[id]).map(([id, label, color, glyph]) => el('span', { class: 'law-chip' }, el('span', { class: 'law-dot', style: { background: color }, 'aria-hidden': 'true', text: glyph }), `${t[id]} ${label.toLowerCase()}`)))),
      view2 === 'compare' && !z ? null : [
      adding && !z ? addForm() : null,
      el('div', { class: 'card law-stage' }, svg),
      statusFor && sc ? statusCard(sc) : null,
      picked && sc ? detailCard(sc) : null,
      el('section', { class: 'card' }, el('h2', { text: z ? `Schools in ${z.name}` : 'All schools' }),
        (() => { const list = data.schools.filter((x) => !z || x.state === z.code).sort((a, b) => a.name.localeCompare(b.name)); return list.length ? el('ul', { class: 'law-list' }, list.map((x) => { const [, label, color, glyph] = statusOf(x.status); return el('li', {}, el('button', { type: 'button', class: 'law-row', 'aria-label': `${x.name}, ${label}`, onclick: () => { if (zoom !== x.state) { goTo(x.state); setTimeout(() => { picked = x.id; render(); }, 380); } else { picked = x.id; render(); } } }, el('span', { class: 'law-dot', style: { background: color }, 'aria-hidden': 'true', text: glyph }), el('span', { class: 'law-row-name', text: x.name }), el('span', { class: 'small muted', text: `${x.state} · ${label}` }))); })) : el('p', { class: 'small muted', text: z ? 'No schools here yet.' : 'Add the schools you applied to with ＋.' }); })()),
      msg]);
  }

  // ---- the dashboard: counts by status, decisions in and out, what's coming up (and your key dates) ----
  let keyOpen = false;
  function dashboard(t) {
    const dec = decisions(data.schools); const next = upcoming(data, today()).slice(0, 8);
    const label = el('input', { type: 'text', placeholder: 'e.g. LSAT retake', 'aria-label': 'Key date name', value: 'LSAT retake' });
    const date = el('input', { type: 'date', 'aria-label': 'Key date' });
    return el('section', { class: 'card law-dash', 'aria-label': 'Dashboard' },
      el('div', { class: 'law-dash-top' },
        el('div', { class: 'law-big' }, el('strong', { text: String(dec.received) }), el('span', { class: 'small', text: 'decisions in' })),
        el('div', { class: 'law-big' }, el('strong', { text: String(dec.pending) }), el('span', { class: 'small', text: 'still waiting' })),
        el('div', { class: 'law-big' }, el('strong', { text: String(t.admitted) }), el('span', { class: 'small', text: 'admitted' }))),
      el('h3', { class: 'law-sub', text: 'Coming up' }),
      next.length ? el('ul', { class: 'law-next' }, next.map((n) => el('li', {}, el('span', { class: 'law-next-date', text: new Date(`${n.date}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) }), el('span', { class: 'law-next-what' }, el('strong', { text: n.label }), n.school ? el('span', { class: 'small muted', text: n.school }) : null)))) : el('p', { class: 'small muted', text: 'Nothing coming up. Add deposit deadlines on each school, and key dates below.' }),
      el('button', { type: 'button', class: 'linkish small', 'aria-expanded': String(keyOpen), text: keyOpen ? 'Done with key dates' : 'Key dates (FAFSA, LSAT retake…)', onclick: () => { keyOpen = !keyOpen; render(); } }),
      keyOpen ? el('div', { class: 'law-keys' },
        el('ul', { class: 'law-dl-list' }, (data.keyDates ?? []).map((d) => { const inp = el('input', { type: 'date', value: d.date ?? '', 'aria-label': `${d.label} date`, onchange: () => { d.date = inp.value; save(); render(); } }); return el('li', { class: 'law-dl' }, el('span', { text: d.label }), inp, el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${d.label}`, text: '✕', onclick: () => { data.keyDates = data.keyDates.filter((x) => x !== d); save(); render(); } })); })),
        el('form', { class: 'law-dl-add', onsubmit: (e) => { e.preventDefault(); if (!label.value.trim() || !date.value) { (label.value.trim() ? date : label).focus(); return; } (data.keyDates ??= []).push({ id: `k${Date.now().toString(36)}`, label: label.value.trim().slice(0, 80), date: date.value }); save(); render(); } }, label, date, el('button', { type: 'submit', class: 'btn small-btn', text: 'Add key date' }))) : null);
  }
  // ---- the admitted schools side by side ----
  function compareView() {
    const rows = compare(data.schools, (sc) => abaMatch(sc, ABA));
    if (!rows.length) return el('section', { class: 'card' }, el('p', { class: 'small muted', text: 'No admitted schools yet. Set a school to Admitted to compare it here.' }));
    const cell = (sc, key, ph, mode = 'text') => { const i = el('input', { type: 'text', inputmode: mode, value: sc[key] ?? '', placeholder: ph, 'aria-label': `${sc.name} ${key}` }); i.addEventListener('change', () => { sc[key] = i.value.trim(); save(); render(); }); return i; };
    return el('section', { class: 'card law-compare', 'aria-label': 'Admitted schools compared' },
      el('h2', { text: 'Admitted schools' }),
      el('div', { class: 'law-cmp-list' }, rows.map((r) => el('article', { class: 'law-cmp' },
        el('div', { class: 'card-head' }, el('h3', { text: r.school.name }), el('span', { class: 'small muted', text: r.place })),
        el('div', { class: 'law-facts' },
          el('div', {}, el('span', { class: 'small muted', text: 'Scholarship (a year)' }), el('strong', { text: money(r.school.scholarship) })),
          el('div', {}, el('span', { class: 'small muted', text: 'Net cost (yours)' }), el('strong', { text: money(r.school.netCost) })),
          el('div', {}, el('span', { class: 'small muted', text: 'Tuition (ABA 509)' }), el('strong', { text: r.tuition ? (r.tuition.out && r.tuition.out !== r.tuition.in ? `${money(r.tuition.in)} · ${money(r.tuition.out)} non-res.` : money(r.tuition.in)) : '—' })),
          el('div', {}, el('span', { class: 'small muted', text: 'Seat deposit by' }), el('strong', { text: depositOf(r.school) ? longDay(depositOf(r.school)) : '—' }))),
        el('div', { class: 'law-cmp-edit' },
          el('label', { class: 'field' }, el('span', { text: 'Scholarship ($ a year)' }), cell(r.school, 'scholarship', 'e.g. 30000', 'decimal')),
          el('label', { class: 'field' }, el('span', { text: 'Net cost ($, your estimate)' }), cell(r.school, 'netCost', 'e.g. 180000', 'decimal'))),
        el('label', { class: 'field' }, el('span', { text: 'IP / tech program notes' }), (() => { const ta = el('textarea', { rows: '2', 'aria-label': `${r.school.name} IP and tech program notes`, placeholder: 'Clinics, journals, centers, faculty…' }); ta.value = r.school.programNotes ?? ''; ta.addEventListener('change', () => { r.school.programNotes = ta.value; save(); }); return ta; })())))));
  }

  let prefill = null;
  function addForm() {
    const name = el('input', { type: 'text', placeholder: 'e.g. University of Colorado Law School', 'aria-label': 'School name', autocomplete: 'off', value: prefill?.name ?? '' });
    const st = el('select', { 'aria-label': 'State' }, el('option', { value: '', text: 'State…' }), STATES.map((x) => el('option', { value: x.code, text: x.name, selected: prefill?.state && (x.code.toLowerCase() === prefill.state.toLowerCase() || x.name.toLowerCase() === prefill.state.toLowerCase()) ? true : null })));
    prefill = null;
    return el('form', { class: 'card law-add', onsubmit: async (e) => {
      e.preventDefault(); if (!name.value.trim()) { msg.textContent = 'Enter the school\'s name.'; return; } if (!st.value) { msg.textContent = 'Pick its state.'; return; }
      const sc = newSchool({ name: name.value, state: st.value }); data.schools.push(sc); adding = false; save(); msg.textContent = `Looking up ${sc.name}…`; render(); await lookUp(sc);
    } }, el('h2', { text: 'Add a school' }), el('label', { class: 'field' }, el('span', { text: 'Name' }), name), el('label', { class: 'field' }, el('span', { text: 'State' }), st),
    el('p', { class: 'small muted', text: 'It\'s looked up on Wikipedia for its picture, summary, place on the map and website.' }), el('button', { type: 'submit', class: 'btn primary block', text: 'Add school' }));
  }
  /** A school's status, set (each with its glyph; the chosen one bordered, not faded). */
  function statusButtons(sc) {
    return el('div', { class: 'law-status-btns', role: 'group', 'aria-label': 'Result' }, STATUSES.map(([id, label, color, glyph]) => el('button', { type: 'button', class: `btn small-btn${sc.status === id ? ' active' : ''}`, 'aria-pressed': String(sc.status === id), onclick: () => {
      sc.status = id; if (['admitted', 'waitlist', 'denied'].includes(id) && !sc.decisionDate) sc.decisionDate = today(); save(); msg.textContent = `${sc.name}: ${label}.`; render();
    } }, el('span', { class: 'law-dot', style: { background: color }, 'aria-hidden': 'true', text: glyph }), label)));
  }
  /** A school's decision: its date, scholarship, net cost, deposit deadline and IP/tech program notes. */
  function decisionBox(sc) {
    const field = (key, label, attrs = {}) => { const i = el('input', { type: 'text', value: sc[key] ?? '', 'aria-label': `${sc.name} ${label}`, ...attrs }); i.addEventListener('change', () => { sc[key] = i.value.trim(); save(); }); return el('label', { class: 'field' }, el('span', { text: label }), i); };
    const dep = el('input', { type: 'date', value: depositOf(sc), 'aria-label': `${sc.name} seat deposit deadline` });
    dep.addEventListener('change', () => { setDeposit(sc, dep.value); save(); render(); });
    const notes = el('textarea', { rows: '2', 'aria-label': `${sc.name} IP and tech program notes`, placeholder: 'Clinics, journals, centers, faculty…' }); notes.value = sc.programNotes ?? ''; notes.addEventListener('change', () => { sc.programNotes = notes.value; save(); });
    return el('div', { class: 'law-decision' },
      el('h3', { class: 'law-sub', text: 'Decision' }),
      el('div', { class: 'law-two' }, field('decisionDate', 'Decision date', { type: 'date' }), el('label', { class: 'field' }, el('span', { text: 'Seat deposit by' }), dep)),
      el('div', { class: 'law-two' }, field('scholarship', 'Scholarship ($ a year)', { inputmode: 'decimal', placeholder: 'e.g. 30000' }), field('netCost', 'Net cost ($, your estimate)', { inputmode: 'decimal', placeholder: 'e.g. 180000' })),
      el('label', { class: 'field' }, el('span', { text: 'IP / tech program notes' }), notes));
  }
  /** On the whole map: a pin's result, set. */
  function statusCard(sc) {
    return el('section', { class: 'card law-status', 'aria-label': `${sc.name}: result` }, el('div', { class: 'card-head' }, el('strong', { text: sc.name }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: () => { statusFor = null; render(); } })),
      statusButtons(sc));
  }
  /** Zoomed in: the school. */
  // (A school's deadlines: application, seat deposit, scholarship…; each a reminder, Settings → 🔔 Reminders.)
  function deadlinesBox(sc) {
    const list = [...(sc.deadlines ?? [])].sort((a, b) => a.date.localeCompare(b.date));
    const label = el('select', { 'aria-label': 'Deadline' }, ['Application', 'Seat deposit', 'Second deposit', 'Scholarship', 'Financial aid', 'Decision expected', 'Visit / admitted students day'].map((t) => el('option', { value: t, text: t })));
    const date = el('input', { type: 'date', 'aria-label': 'Deadline date' });
    const now = today();
    return el('div', { class: 'law-deadlines' },
      el('h3', { class: 'law-sub', text: 'Deadlines' }),
      list.length ? el('ul', { class: 'law-dl-list' }, list.map((d) => el('li', { class: `law-dl${d.date < now ? ' past' : ''}` },
        el('span', { text: `${d.label}` }), el('span', { class: 'small muted', text: new Date(`${d.date}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) }),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${d.label} deadline`, text: '✕', onclick: () => { sc.deadlines = (sc.deadlines ?? []).filter((x) => x !== d); save(); render(); } })))) : el('p', { class: 'small muted', text: 'None yet. Add them to be reminded (Settings → 🔔 Reminders).' }),
      el('form', { class: 'law-dl-add', onsubmit: (e) => { e.preventDefault(); if (!date.value) { date.focus(); return; } (sc.deadlines ??= []).push({ id: `d${Date.now().toString(36)}`, label: label.value, date: date.value }); save(); render(); } },
        label, date, el('button', { type: 'submit', class: 'btn small-btn', text: 'Add deadline' })));
  }
  function detailCard(sc) {
    const [, label, color] = statusOf(sc.status);
    // (Its ABA 509 numbers (every ABA-approved school's, kept in the app): filled in; what you type over them is kept.)
    const aba = abaMatch(sc, ABA); const st = statsFor(sc, aba);
    const num = (k, ph) => { const i = el('input', { type: 'text', inputmode: 'decimal', value: st[k] ?? '', placeholder: ph, 'aria-label': `${sc.name} ${k}` }); i.addEventListener('change', () => { sc.stats = { ...(sc.stats ?? {}), [k]: i.value.trim() }; save(); }); return i; };
    const usd = (n) => (n == null ? '—' : `$${Math.round(n).toLocaleString('en-US')}`);
    const which = el('select', { 'aria-label': 'ABA school' }, el('option', { value: 'none', text: 'Not matched', selected: !aba ? true : null }), ABA.filter((x) => x.state === sc.state).map((x) => el('option', { value: x.id, text: `${x.name} (${x.city})`, selected: aba?.id === x.id ? true : null })));
    which.addEventListener('change', () => { sc.aba = which.value; sc.stats = {}; save(); render(); });
    return el('section', { class: 'card law-detail', 'aria-label': sc.name },
      sc.image ? el('img', { class: 'law-img', src: sc.image, alt: sc.name }) : null,
      el('div', { class: 'card-head' }, el('h2', { text: sc.name }), el('span', { class: 'badge law-badge', style: { background: color, color: '#fff' }, text: `${statusOf(sc.status)[3]} ${label}` })),
      // (Its result, here too.)
      statusButtons(sc),
      decisionBox(sc),
      sc.wiki?.extract ? el('p', { class: 'small', text: sc.wiki.extract }) : el('p', { class: 'small muted', text: 'No summary yet: ↻ to look it up.' }),
      el('h3', { class: 'law-sub', text: 'Admissions' }),
      aba ? el('div', { class: 'law-facts' },
        el('div', {}, el('span', { class: 'small muted', text: 'Applied / admitted' }), el('strong', { text: `${aba.apps?.toLocaleString('en-US') ?? '—'} / ${aba.offers?.toLocaleString('en-US') ?? '—'}` })),
        el('div', {}, el('span', { class: 'small muted', text: 'Tuition (a year)' }), el('strong', { text: aba.tuitionOut && aba.tuitionOut !== aba.tuition ? `${usd(aba.tuition)} · ${usd(aba.tuitionOut)} non-res.` : usd(aba.tuition) })),
        el('div', {}, el('span', { class: 'small muted', text: 'Scholarships' }), el('strong', { text: aba.grantPct != null ? `${aba.grantPct}% get one · median ${usd(aba.grant50)}` : '—' })),
        el('div', {}, el('span', { class: 'small muted', text: 'First-time bar pass' }), el('strong', { text: aba.bar != null ? `${aba.bar}%` : '—' }))) : null,
      el('div', { class: 'law-stats' },
        el('label', { class: 'field' }, el('span', { text: 'Acceptance rate (%)' }), num('accept', 'e.g. 22')),
        el('div', { class: 'law-range' }, el('span', { class: 'small muted', text: 'LSAT 25th / 50th / 75th' }), el('div', { class: 'law-three' }, num('lsat25', '25th'), num('lsat50', 'median'), num('lsat75', '75th'))),
        el('div', { class: 'law-range' }, el('span', { class: 'small muted', text: 'GPA 25th / 50th / 75th' }), el('div', { class: 'law-three' }, num('gpa25', '25th'), num('gpa50', 'median'), num('gpa75', '75th')))),
      el('p', { class: 'small muted', text: aba ? `From ${aba.name}'s ABA Standard 509 disclosure (${ABA_YEAR} entering class). Type over any number to change it.` : 'Not matched to an ABA-approved school yet: pick it below, or type its numbers from its ABA 509 disclosure.' }),
      el('label', { class: 'field law-match' }, el('span', { text: 'ABA school' }), which),
      deadlinesBox(sc),
      el('div', { class: 'row wrap' },
        sc.website ? el('a', { class: 'btn small-btn primary', href: sc.website, target: '_blank', rel: 'noopener noreferrer', text: '🌐 Website' }) : null,
        el('a', { class: 'btn small-btn', href: disclosureSearch(sc.name), target: '_blank', rel: 'noopener noreferrer', text: '📊 509 disclosure' }),
        sc.wiki?.url ? el('a', { class: 'btn small-btn ghost', href: sc.wiki.url, target: '_blank', rel: 'noopener noreferrer', text: 'Wikipedia' }) : null,
        el('button', { type: 'button', class: 'btn small-btn ghost', text: '↻', 'aria-label': `Look up ${sc.name} again`, onclick: () => { msg.textContent = `Looking up ${sc.name}…`; lookUp(sc); } }),
        el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Remove', onclick: () => { if (!confirm(`Remove ${sc.name}?`)) return; data.schools = data.schools.filter((x) => x.id !== sc.id); picked = null; save(); render(); } })));
  }

  // (From the assistant: a school shown (its result just set), or one to add, filled in.)
  const intent = takeIntent('lawschool');
  if (intent?.add) { adding = true; prefill = intent.add; }
  const shown = intent?.pick && data.schools.find((x) => x.id === intent.pick);
  if (shown) { zoom = shown.state; view = boxFor(shown.state); picked = shown.id; }
  render();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => drawMap()) : null; ro?.observe(svg);
  return () => { cancelAnimationFrame(anim); ro?.disconnect(); };
}
