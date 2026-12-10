// Fortnite (Games): a companion for this season's Battle Royale (Fortnite Infinite, v44.00), like GTA is for Leonida.
// 🗺️ Map: the island with its named locations, landmarks, Infinite Ruins and Infinity Vaults (live from fortnite-api.com,
// so next season's places come by themselves), the season's bosses, Marvel item spots and Mjolnir, and markers of your
// own (chest spots, fishing, vehicles, services, notes); each kind on or off, searchable. 🔫 Weapons: every gun in the
// pool, what it does, when to use it, its stats (launch, Legendary, Infinite) and how to get it. 🎒 Items, 👑 Bosses,
// 🧰 Loadouts (the season's suggestions, and the best five slots from what you've picked up), ℹ️ Season (Runs,
// Infinite rarity, healing, Sprites, what's vaulted, sources). Unofficial: not made or endorsed by Epic Games. The map
// picture is fortnite-api.com's (Epic's art), downloaded once and kept on this device.
import { css, el, fill, store } from '../../lib/dom.js';
import { SEASON, SOURCES, CLASSES, WEAPONS, ITEMS, BOSSES, SYSTEMS } from './fortnite-data.js';
import { KEY, KINDS, ONE, kindOf, MINE, loadState, placesFrom, seasonPlaces, extrasOn, shownPlaces, findWeapons, STYLES, SUGGESTED, itemById, bestLoadout, slotName, CHOOSABLE } from './fortnite-core.js';

css(new URL('./fortnite.css', import.meta.url));
const API = 'https://fortnite-api.com';
const MAP_IMG = `${API}/images/map.png`; const CACHE = 'cmd.fortnite-map';
const SIZE = 2048;
/** `node` with its colour (--c) set: a custom property can't be set by assigning to style. */
const tint = (node, c) => { node.style.setProperty('--c', c); return node; };

/** The map picture: from this device's cache, else downloaded (and kept). → an object URL, or '' offline. */
async function mapPicture() {
  try { const c = await caches.open(CACHE); let r = await c.match(MAP_IMG); if (!r) { const got = await fetch(MAP_IMG, { mode: 'cors', credentials: 'omit' }); if (!got.ok) throw new Error(`${got.status}`); await c.put(MAP_IMG, got.clone()); r = got; } return URL.createObjectURL(await r.blob()); }
  catch { return ''; }
}
/** The map's places: live (kept for offline), else the kept ones, else this season's. */
async function livePlaces() {
  try { const r = await fetch(`${API}/v1/map`, { credentials: 'omit' }); if (!r.ok) throw new Error(`${r.status}`); const j = await r.json(); const pois = j?.data?.pois; if (Array.isArray(pois) && pois.length) { store.set('cc.fortnite.pois', JSON.stringify(pois)); return { places: placesFrom(pois), live: true }; } } catch { /* kept or season */ }
  const kept = store.json('cc.fortnite.pois', null); return { places: kept ? placesFrom(kept) : seasonPlaces(), live: false };
}

export function mount(host) {
  const st = loadState(store.json(KEY, null)); const save = () => store.set(KEY, JSON.stringify(st));
  let tab = 'map'; let places = seasonPlaces(); let live = false; let picture = ''; let picked = null; let q = ''; let adding = null;
  let wCls = 'all'; let wSort = 'dps'; let wQ = ''; let openW = null;
  const view = { k: 1, x: 0, y: 0 }; let stage = null; let frame = null;
  const root = el('div', { class: 'fn' }); host.append(root);
  const all = () => [...places, ...extrasOn(places), ...st.marks.map((m) => ({ ...m, label: m.name, mine: true }))];

  // ---- 🗺️ the map: pan (drag), zoom (pinch, wheel, ＋ −) ----
  function clamp() { const W = frame.clientWidth; const max = 0; const min = W - W * view.k; view.x = Math.min(max, Math.max(min, view.x)); view.y = Math.min(max, Math.max(min, view.y)); }
  function place() { if (!stage) return; clamp(); stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`; stage.style.setProperty('--inv', String(1 / view.k)); frame.classList.toggle('close', view.k >= 2.2); }
  function zoomAt(f, cx, cy) { const k = Math.min(8, Math.max(1, view.k * f)); const r = k / view.k; view.x = cx - (cx - view.x) * r; view.y = cy - (cy - view.y) * r; view.k = k; place(); }
  function focus(p) { const W = frame.clientWidth; view.k = Math.max(view.k, 3); view.x = W / 2 - (p.u / SIZE) * W * view.k; view.y = W / 2 - (p.v / SIZE) * W * view.k; place(); }
  function mapTab() {
    frame = el('div', { class: `fn-map${adding ? ' adding' : ''}`, role: 'application', 'aria-label': 'The island: drag to move, pinch or scroll to zoom' });
    stage = el('div', { class: 'fn-stage' });
    stage.append(picture ? el('img', { class: 'fn-pic', src: picture, alt: '', draggable: 'false' }) : el('div', { class: 'fn-pic fn-nopic', 'aria-hidden': 'true' }));
    const shown = shownPlaces(all(), st.off, q);
    for (const p of shown) {
      const [, , icon, color] = kindOf(p.kind);
      stage.append(tint(el('button', { type: 'button', class: `fn-pin k-${p.kind}${picked?.id === p.id ? ' on' : ''}`, style: { left: `${(p.u / SIZE) * 100}%`, top: `${(p.v / SIZE) * 100}%` }, 'aria-label': `${p.label} (${kindOf(p.kind)[1]})`, onclick: (e) => { e.stopPropagation(); if (adding) return; picked = p; draw(); } },
        el('span', { class: 'fn-dot', 'aria-hidden': 'true', text: icon }), p.kind === 'named' || p.id === picked?.id ? el('span', { class: 'fn-name', text: p.label }) : el('span', { class: 'fn-name far', text: p.label })), color));
    }
    frame.append(stage);
    // (Gestures: one finger moves, two pinch; a tap while adding drops your marker.)
    const pts = new Map(); let start = null; let moved = false;
    frame.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); start = { ...view, pts: new Map(pts) }; moved = false; if (pts.size > 1) for (const id of pts.keys()) try { frame.setPointerCapture(id); } catch { /* gone */ } });
    frame.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !start) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size >= 2 && start.pts.size >= 2) { const [a, b] = [...pts.values()]; const [a0, b0] = [...start.pts.values()]; const r = frame.getBoundingClientRect(); const d = Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(1, Math.hypot(a0[0] - b0[0], a0[1] - b0[1])); const cx = (a0[0] + b0[0]) / 2 - r.left; const cy = (a0[1] + b0[1]) / 2 - r.top; const k = Math.min(8, Math.max(1, start.k * d)); view.x = cx - (cx - start.x) * (k / start.k); view.y = cy - (cy - start.y) * (k / start.k); view.k = k; moved = true; place(); return; }
      const p0 = start.pts.get(e.pointerId); if (!p0) return; const dx = e.clientX - p0[0]; const dy = e.clientY - p0[1]; if (!moved && Math.hypot(dx, dy) <= 4) return; if (!moved) { moved = true; try { frame.setPointerCapture(e.pointerId); } catch { /* gone */ } } view.x = start.x + dx; view.y = start.y + dy; place();
    });
    const up = (e) => {
      if (!moved && adding && pts.size === 1) { const r = stage.getBoundingClientRect(); const u = ((e.clientX - r.left) / r.width) * SIZE; const v = ((e.clientY - r.top) / r.height) * SIZE; const m = { id: `m${Date.now().toString(36)}`, kind: adding, name: `${ONE[adding]} ${st.marks.filter((x) => x.kind === adding).length + 1}`, u, v, note: '' }; st.marks.push(m); save(); adding = null; picked = { ...m, label: m.name, mine: true }; pts.delete(e.pointerId); draw(); return; }
      pts.delete(e.pointerId); start = pts.size ? { ...view, pts: new Map(pts) } : null;
    };
    frame.addEventListener('pointerup', up); frame.addEventListener('pointerleave', (e) => { if (!frame.hasPointerCapture?.(e.pointerId)) { pts.delete(e.pointerId); if (!pts.size) start = null; } }); frame.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); start = null; });
    frame.addEventListener('wheel', (e) => { e.preventDefault(); const r = frame.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    const search = el('input', { type: 'search', class: 'fn-search', value: q, 'aria-label': 'Search places', placeholder: 'Search places, bosses…' });
    search.addEventListener('input', () => { q = search.value; draw(); requestAnimationFrame(() => { const s = root.querySelector('.fn-search'); s?.focus(); s?.setSelectionRange(s.value.length, s.value.length); }); });
    const groups = [['map', 'The island'], ['season', 'This season'], ['mine', 'Your markers']];
    const counts = new Map(); for (const p of all()) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
    const results = q.trim() ? shown.slice(0, 8) : [];
    return [
      el('section', { class: 'fn-panel fn-mapwrap' }, frame,
        el('div', { class: 'fn-maptools' }, el('button', { type: 'button', class: 'fn-iconbtn', 'aria-label': 'Zoom in', text: '+', onclick: () => zoomAt(1.6, frame.clientWidth / 2, frame.clientWidth / 2) }),
          el('button', { type: 'button', class: 'fn-iconbtn', 'aria-label': 'Zoom out', text: '−', onclick: () => zoomAt(0.625, frame.clientWidth / 2, frame.clientWidth / 2) }),
          el('button', { type: 'button', class: 'fn-iconbtn', 'aria-label': 'The whole island', text: '⤢', onclick: () => { view.k = 1; view.x = 0; view.y = 0; place(); } })),
        adding ? el('p', { class: 'fn-hint', role: 'status', text: `Tap the map for your ${ONE[adding].toLowerCase()}…` }) : null,
        !picture ? el('p', { class: 'fn-hint', text: 'The map picture downloads the first time you\'re online; the places show anyway.' }) : null),
      picked ? placeCard(picked) : null,
      el('section', { class: 'fn-panel' }, search,
        results.length ? el('ul', { class: 'fn-results' }, results.map((p) => el('li', {}, el('button', { type: 'button', onclick: () => { picked = p; q = ''; draw(); requestAnimationFrame(() => focus(p)); } }, el('span', { 'aria-hidden': 'true', text: kindOf(p.kind)[2] }), ` ${p.label}`, el('small', { text: ` · ${kindOf(p.kind)[1]}` }))))) : null,
        groups.map(([g, t]) => el('div', { class: 'fn-filter' }, el('h3', { text: t }), el('div', { class: 'fn-chips' }, KINDS.filter((k) => k[4] === g).map(([k, name, icon, color]) => {
          const on = !st.off.includes(k);
          return tint(el('button', { type: 'button', class: `fn-chip${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => { st.off = on ? [...st.off, k] : st.off.filter((x) => x !== k); save(); draw(); } }, `${icon} ${name}`, el('small', { text: ` ${counts.get(k) ?? 0}` })), color);
        })))),
        el('div', { class: 'fn-filter' }, el('h3', { text: 'Add a marker' }), el('div', { class: 'fn-chips' }, MINE.map((k) => tint(el('button', { type: 'button', class: `fn-chip add${adding === k ? ' on' : ''}`, onclick: () => { adding = adding === k ? null : k; picked = null; draw(); if (adding) root.querySelector('.fn-map')?.scrollIntoView({ block: 'center' }); } }, `＋ ${kindOf(k)[2]} ${ONE[k]}`), kindOf(k)[3])))),
        el('p', { class: 'fn-small', text: `${places.length} places ${live ? 'live from fortnite-api.com' : 'from this season\'s list'} · ${SEASON.name} ${SEASON.version}` })),
    ];
  }
  function placeCard(p) {
    const k = kindOf(p.kind); const near = p.mine ? null : places.filter((x) => x.kind === 'named' && x.id !== p.id).map((x) => [x, Math.hypot(x.u - p.u, x.v - p.v)]).sort((a, b) => a[1] - b[1])[0];
    return tint(el('section', { class: 'fn-panel fn-place', 'aria-label': 'Place' },
      el('div', { class: 'fn-place-head' }, el('span', { class: 'fn-place-icon', 'aria-hidden': 'true', text: k[2] }), el('div', {}, el('h2', { text: p.label }), el('p', { class: 'fn-small', text: `${ONE[p.kind] ?? k[1]}${p.near ? ` · at ${p.near}` : near && p.kind !== 'named' ? ` · near ${near[0].name}` : ''}${p.approx ? ' · roughly here' : ''}` })),
        el('button', { type: 'button', class: 'fn-iconbtn', 'aria-label': 'Close', text: '✕', onclick: () => { picked = null; draw(); } })),
      p.note && !p.mine ? el('p', { text: p.note }) : null,
      p.kind === 'boss' ? (() => { const b = BOSSES.find((x) => x.name === p.name); return b ? el('p', { class: 'fn-small', text: `${b.where}${b.tip ? ` ${b.tip}` : ''}` }) : null; })() : null,
      p.mine ? [el('label', { class: 'fn-field' }, 'Name', el('input', { type: 'text', value: p.name, maxlength: '40', onchange: (e) => { const m = st.marks.find((x) => x.id === p.id); m.name = e.target.value.trim() || m.name; save(); picked = { ...m, label: m.name, mine: true }; draw(); } })),
        el('label', { class: 'fn-field' }, 'Note', el('input', { type: 'text', value: st.marks.find((x) => x.id === p.id)?.note ?? '', maxlength: '120', placeholder: 'What\'s here…', onchange: (e) => { st.marks.find((x) => x.id === p.id).note = e.target.value; save(); } })),
        el('button', { type: 'button', class: 'fn-btn ghost', text: 'Remove marker', onclick: () => { st.marks = st.marks.filter((x) => x.id !== p.id); save(); picked = null; draw(); } })] : null,
      el('button', { type: 'button', class: 'fn-btn', text: 'Show on the map', onclick: () => { focus(p); frame?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } })), k[3]);
  }

  // ---- 🔫 weapons ----
  const rarityOf = (w) => w.rarity ?? (w.cls === 'marvel' ? 'Rare' : 'Legendary');
  const stat = (label, v, unit = '') => el('div', { class: 'fn-stat' }, el('span', { text: label }), el('strong', { text: v == null ? '—' : `${v}${unit}` }));
  function weaponCard(w) {
    const open = openW === w.id; const b = w.legendary ?? w.launch ?? {};
    return el('article', { class: `fn-weapon r-${rarityOf(w).toLowerCase()}${open ? ' open' : ''}` },
      el('button', { type: 'button', class: 'fn-wtop', 'aria-expanded': String(open), onclick: () => { openW = open ? null : w.id; draw(); } },
        el('span', { class: 'fn-wicon', 'aria-hidden': 'true', text: (CLASSES.find((c) => c[0] === w.cls) ?? [])[2] ?? '🔫' }),
        el('span', { class: 'fn-wname' }, el('strong', { text: w.name }), el('small', { text: `${(CLASSES.find((c) => c[0] === w.cls) ?? [])[1] ?? ''}${w.ammo !== 'None' ? ` · ${w.ammo} ammo` : ''}` })),
        el('span', { class: 'fn-tags' }, w.isNew ? el('span', { class: 'fn-tag new', text: 'NEW' }) : null, w.unvaulted ? el('span', { class: 'fn-tag back', text: 'BACK' }) : null, w.infinite ? el('span', { class: 'fn-tag inf', text: '♾️' }) : null),
        b.dps ? el('span', { class: 'fn-wdps' }, el('strong', { text: String(Math.round(b.dps)) }), el('small', { text: 'DPS' })) : null),
      el('p', { class: 'fn-does', text: w.does }),
      open ? [
        w.launch || w.legendary ? el('div', { class: 'fn-stats' },
          w.launch ? el('div', { class: 'fn-statrow' }, el('h4', { text: 'Uncommon (launch)' }), stat('Damage', w.launch.dmg), stat('DPS', w.launch.dps), stat('Magazine', w.launch.mag), stat('Reload', w.launch.reload, 's'), stat('In chests', w.launch.chest, '%')) : null,
          w.legendary ? el('div', { class: 'fn-statrow' }, el('h4', { text: 'Legendary' }), stat('Damage', w.legendary.dmg), stat('DPS', w.legendary.dps)) : null,
          w.infinite ? el('div', { class: 'fn-statrow inf' }, el('h4', { text: '♾️ Infinite' }), stat('Damage', w.infinite.dmg), stat('DPS', w.infinite.dps)) : null) : null,
        w.infiniteFx ? el('p', { class: 'fn-inf' }, el('strong', { text: '♾️ Infinite: ' }), w.infiniteFx) : null,
        w.boss || w.where ? el('p', { class: 'fn-where' }, el('strong', { text: '📍 How to get it: ' }), w.boss ?? w.where) : null,
        el('h4', { text: 'When to use it' }), el('ul', { class: 'fn-use' }, w.use.map((u) => el('li', { text: u })))] : null);
  }
  function weaponsTab() {
    const list = findWeapons({ cls: wCls, q: wQ, by: wSort }); const search = el('input', { type: 'search', class: 'fn-search', value: wQ, 'aria-label': 'Search weapons', placeholder: 'Search weapons…' });
    search.addEventListener('input', () => { wQ = search.value; draw(); requestAnimationFrame(() => { const s = root.querySelector('.fn-search'); s?.focus(); s?.setSelectionRange(s.value.length, s.value.length); }); });
    return [el('section', { class: 'fn-panel' }, search,
      el('div', { class: 'fn-chips' }, [['all', 'All', '✳️'], ...CLASSES].map(([id, n, ic]) => el('button', { type: 'button', class: `fn-chip${wCls === id ? ' on' : ''}`, 'aria-pressed': String(wCls === id), onclick: () => { wCls = id; draw(); } }, `${ic} ${n}`))),
      el('div', { class: 'fn-sort' }, el('span', { class: 'fn-small', text: 'Sort:' }), [['dps', 'DPS'], ['dmg', 'Damage'], ['name', 'A–Z']].map(([id, n]) => el('button', { type: 'button', class: `fn-chip small${wSort === id ? ' on' : ''}`, onclick: () => { wSort = id; draw(); } }, n)))),
    el('div', { class: 'fn-weapons' }, list.map(weaponCard)),
    el('p', { class: 'fn-small fn-pad', text: 'DPS and damage at Legendary (from the game files); tap a weapon for its launch stats, Infinite version, where to get it and when to use it. Hotfixes change numbers.' })];
  }
  function itemsTab() {
    const kinds = [['mobility', '💨 Mobility'], ['heal', '❤️ Healing'], ['shield', '🛡️ Shields'], ['throwable', '💣 Throwables'], ['defense', '🫧 Defense'], ['gizmo', '🧩 Gizmos']];
    return kinds.map(([k, t]) => { const list = ITEMS.filter((x) => x.kind === k); return list.length ? el('section', { class: 'fn-panel' }, el('h2', { text: t }), el('ul', { class: 'fn-items' }, list.map((x) => el('li', { class: `r-${(x.rarity ?? 'common').toLowerCase()}` },
      el('div', { class: 'fn-item-head' }, el('strong', { text: x.name }), el('span', { class: 'fn-tags' }, x.isNew ? el('span', { class: 'fn-tag new', text: 'NEW' }) : null, x.unvaulted ? el('span', { class: 'fn-tag back', text: 'BACK' }) : null, x.pocket ? el('span', { class: 'fn-tag', text: 'POCKET' }) : null)),
      el('p', { text: x.does }), x.use ? el('p', { class: 'fn-small', text: `Use: ${x.use}` }) : null)))) : null; });
  }
  function bossesTab() {
    return [...BOSSES.map((b) => el('section', { class: 'fn-panel fn-boss' }, el('h2', { text: `👑 ${b.name}` }), el('p', { class: 'fn-small', text: `📍 ${b.poi}: ${b.where}` }),
      el('div', { class: 'fn-drops' }, b.drops.map((d) => el('span', { class: 'fn-drop', text: d }))), b.tip ? el('p', { text: b.tip }) : null,
      el('button', { type: 'button', class: 'fn-btn', text: 'Show on the map', onclick: () => { const p = extrasOn(places).find((x) => x.name === b.name); tab = 'map'; picked = p; draw(); if (p) requestAnimationFrame(() => focus(p)); } }))),
    el('p', { class: 'fn-small fn-pad', text: 'No boss drops a medallion this season.' })];
  }
  function loadoutsTab() {
    const has = new Set(st.have); const best = bestLoadout(st.have, st.style); const sug = SUGGESTED[st.style];
    const slotEl = (s) => { const x = s.id ? itemById(s.id) : null; return el('li', { class: `fn-slot${x ? '' : ' empty'}` }, el('small', { text: slotName(s.slot) }), el('strong', { text: x ? x.name : '—' }), s.why ? el('span', { class: 'fn-small', text: s.why }) : null); };
    const groups = [...new Set(CHOOSABLE.map((c) => c.group))];
    return [
      el('section', { class: 'fn-panel' }, el('h2', { text: 'Your style' }), el('div', { class: 'fn-chips' }, STYLES.map(([id, n, d]) => el('button', { type: 'button', class: `fn-chip${st.style === id ? ' on' : ''}`, title: d, 'aria-pressed': String(st.style === id), onclick: () => { st.style = id; save(); draw(); } }, n))),
        el('p', { class: 'fn-small', text: (STYLES.find((s) => s[0] === st.style) ?? [])[2] })),
      el('section', { class: 'fn-panel', 'aria-label': 'Suggested loadout' }, el('h2', { text: '⭐ Suggested' }), el('ol', { class: 'fn-slots' }, sug.slots.map((id) => el('li', { class: 'fn-slot' }, el('strong', { text: itemById(id).name })))), el('p', { class: 'fn-small', text: sug.why }),
        el('button', { type: 'button', class: 'fn-btn ghost', text: 'Use as what I have', onclick: () => { st.have = [...sug.slots]; save(); draw(); } })),
      el('section', { class: 'fn-panel', 'aria-label': 'From what you have' }, el('h2', { text: '🎒 From what you have' }),
        el('p', { class: 'fn-small', text: 'Tick what you\'ve picked up (or like to carry): the best five slots for your style.' }),
        groups.map((g) => el('div', { class: 'fn-filter' }, el('h3', { text: g }), el('div', { class: 'fn-chips' }, CHOOSABLE.filter((c) => c.group === g).map((c) => el('button', { type: 'button', class: `fn-chip small${has.has(c.id) ? ' on' : ''}`, 'aria-pressed': String(has.has(c.id)), onclick: () => { st.have = has.has(c.id) ? st.have.filter((x) => x !== c.id) : [...st.have, c.id]; save(); draw(); } }, c.name))))),
        st.have.length ? [el('ol', { class: 'fn-slots best', 'aria-label': 'Your best loadout' }, best.slots.map(slotEl)),
          el('div', { class: 'fn-row' }, el('button', { type: 'button', class: 'fn-btn', text: '💾 Save this loadout', onclick: () => { const name = prompt('Name it:', `${(STYLES.find((s) => s[0] === st.style) ?? [])[1]} loadout`)?.trim(); if (!name) return; st.loadouts.unshift({ id: `l${Date.now().toString(36)}`, name, style: st.style, slots: best.slots.filter((s) => s.id).map((s) => s.id) }); save(); draw(); } }),
            el('button', { type: 'button', class: 'fn-btn ghost', text: 'Clear', onclick: () => { st.have = []; save(); draw(); } }))] : null),
      st.loadouts.length ? el('section', { class: 'fn-panel', 'aria-label': 'Saved loadouts' }, el('h2', { text: '💾 Saved' }), el('ul', { class: 'fn-saved' }, st.loadouts.map((l) => el('li', {}, el('strong', { text: l.name }), el('span', { class: 'fn-small', text: l.slots.map((id) => itemById(id)?.name ?? id).join(' · ') }),
        el('button', { type: 'button', class: 'fn-iconbtn', 'aria-label': `Remove ${l.name}`, text: '✕', onclick: () => { st.loadouts = st.loadouts.filter((x) => x !== l); save(); draw(); } }))))) : null];
  }
  function seasonTab() {
    return [el('section', { class: 'fn-panel fn-season' }, el('p', { class: 'fn-eyebrow', text: `${SEASON.chapter} · ${SEASON.version} · ${new Date(`${SEASON.date}T12:00:00`).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}` }), el('h2', { text: `♾️ ${SEASON.name}` }), el('p', { class: 'fn-small', text: `On ${SEASON.island}: ${WEAPONS.length - 3} guns, 3 Marvel items, ${ITEMS.length} items and ${BOSSES.length} bosses.` })),
      ...SYSTEMS.map(([t, d]) => el('section', { class: 'fn-panel' }, el('h3', { text: t }), el('p', { text: d }))),
      el('section', { class: 'fn-panel' }, el('h3', { text: 'Sources' }), el('ul', { class: 'fn-sources' }, SOURCES.map(([t, u]) => el('li', {}, el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: t })))),
        el('p', { class: 'fn-small', text: 'An unofficial companion: not made, endorsed or checked by Epic Games. Fortnite is a trademark of Epic Games. The map picture is Epic\'s, served by fortnite-api.com and kept on this device; the place markers, data and everything else here are this app\'s own.' }))];
  }

  function draw() {
    fill(root,
      el('nav', { class: 'fn-tabs', role: 'tablist' }, [['map', '🗺️', 'Map'], ['weapons', '🔫', 'Weapons'], ['items', '🎒', 'Items'], ['bosses', '👑', 'Bosses'], ['loadouts', '🧰', 'Loadouts'], ['season', 'ℹ️', 'Season']].map(([id, ic, t]) => el('button', { type: 'button', role: 'tab', class: `fn-tab${tab === id ? ' on' : ''}`, 'aria-selected': String(tab === id), onclick: () => { tab = id; draw(); } }, el('span', { 'aria-hidden': 'true', text: ic }), el('span', { text: t })))),
      ...(tab === 'weapons' ? weaponsTab() : tab === 'items' ? itemsTab() : tab === 'bosses' ? bossesTab() : tab === 'loadouts' ? loadoutsTab() : tab === 'season' ? seasonTab() : mapTab()));
    if (tab === 'map') requestAnimationFrame(place);
  }
  draw();
  mapPicture().then((u) => { picture = u; if (tab === 'map') draw(); });
  livePlaces().then((r) => { places = r.places; live = r.live; if (tab === 'map') draw(); });
  const onResize = () => { if (tab === 'map') place(); }; addEventListener('resize', onResize);
  return () => { removeEventListener('resize', onResize); if (picture) URL.revokeObjectURL(picture); };
}
