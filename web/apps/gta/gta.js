// GTA (Games): a map of Leonida, GTA VI's state, like WorldAtlas is for a Minecraft world. Its land, water, beaches,
// parks, roads, railways and buildings drawn here (from the community's Open GTA 6 Map data, CC BY 4.0; no game art),
// with every place found so far as a marker: shops, bars and clubs, hotels, safehouses, police and hospitals (buildings
// you go into), and the collectibles, activities, random events and crimes (things you do or pick up). Search them,
// show only some kinds, or only what you can go into or only what you can do; in Story mode or Free roam, each with its
// own ✓ done list and your own markers. The data downloads the first time the app opens, then works offline.
import { css, el, fill, store } from '../../lib/dom.js';
import { KEY, MODES, accessOf, placeOf, unpack, loadState, shown, search, counts } from './gta-core.js';

css(new URL('./gta.css', import.meta.url));
const DATA = new URL('./lazy/', import.meta.url);
let cache = null;
async function data() {
  if (cache) return cache;
  const get = async (f) => { const r = await fetch(new URL(f, DATA)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
  const [map, pl] = await Promise.all([get('map.json'), get('places.json')]);
  cache = { map, kinds: pl.kinds, groups: pl.groups, places: pl.places.map(placeOf) }; return cache;
}

export function mount(host) {
  const st = loadState(store.json(KEY, null)); const save = () => store.set(KEY, JSON.stringify(st));
  const root = el('div', { class: 'gta' }); host.append(root);
  const msg = el('p', { class: 'small', role: 'status' });
  fill(root, el('section', { class: 'card' }, el('p', { class: 'small muted', text: 'Loading the map of Leonida… (downloaded once, then it works offline)' })));
  let stop = () => {};
  data().then((d) => { stop = build(d); }).catch(() => fill(root, el('section', { class: 'card' }, el('p', { text: 'Couldn\'t load the map. Open GTA again once you\'re online: after the first time it works offline.' }))));

  function build(d) {
    const kindOf = new Map(d.kinds.map((k) => [k.key, k])); const kindName = (k) => kindOf.get(k)?.name ?? k;
    const done = () => new Set(st.done[st.mode]); let doneSet = done();
    let sel = null; let adding = false; let hover = null;

    // ---- the map: Leonida drawn from its shapes, pan and zoom ----
    const canvas = el('canvas', { class: 'gta-map', tabindex: '0', role: 'application', 'aria-label': 'Map of Leonida: drag to move, scroll or pinch to zoom, tap a marker' });
    const ctx = canvas.getContext('2d');
    const P = (flatRings) => { const p = new Path2D(); for (const r of flatRings) { p.moveTo(r[0] / 10, r[1] / 10); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i] / 10, r[i + 1] / 10); p.closePath(); } return p; };
    const L = (lines) => { const p = new Path2D(); for (const r of lines) { p.moveTo(r[0] / 10, r[1] / 10); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i] / 10, r[i + 1] / 10); } return p; };
    const land = P(d.map.land.flat()); const surf = Object.fromEntries(Object.entries(d.map.surface).map(([k, polys]) => [k, P(polys.flat())]));
    const roads = Object.fromEntries(Object.entries(d.map.roads).map(([k, ls]) => [k, L(ls)])); const rails = L(d.map.rails);
    const districts = d.map.districts.map((x) => ({ ...x, path: P(x.rings) }));
    // (The view: the map point at the centre, and pixels per map unit.)
    const B = { x0: 200, y0: 210, x1: 620, y1: 790 }; let W = 0; let H = 0; let view = null;
    const fit = () => { const s = Math.min(W / (B.x1 - B.x0), H / (B.y1 - B.y0)) * 0.95; return { cx: (B.x0 + B.x1) / 2, cy: (B.y0 + B.y1) / 2, s }; };
    const toScreen = (x, y) => [(x - view.cx) * view.s + W / 2, (y - view.cy) * view.s + H / 2];
    const toMap = (sx, sy) => [(sx - W / 2) / view.s + view.cx, (sy - H / 2) / view.s + view.cy];
    const clampView = () => { const f = fit(); view.s = Math.max(f.s * 0.8, Math.min(f.s * 60, view.s)); view.cx = Math.max(B.x0, Math.min(B.x1, view.cx)); view.cy = Math.max(B.y0, Math.min(B.y1, view.cy)); };
    let raf = 0; const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const token = (v, f) => getComputedStyle(root).getPropertyValue(v).trim() || f;
    // (Its colours read once, and again only when the theme changes: not every frame.)
    let colors = null; const colorsNow = () => (colors ??= { sea: token('--gta-sea', '#1f6f8b'), land: token('--gta-land', '#e9e2cf'), shallow: token('--gta-shallow', '#4fa3b8'), sand: token('--gta-sand', '#f2d79b'), park: token('--gta-park', '#a8d08d'), urban: token('--gta-urban', '#d9d2c3'), building: token('--gta-building', '#c2b8a6'), road: token('--gta-road', '#ffffff'), highway: token('--gta-highway', '#f5b041'), text: token('--gta-text', '#1d2a33') });
    const themeQ = matchMedia('(prefers-color-scheme: dark)'); const retheme = () => { colors = null; draw(); }; themeQ.addEventListener?.('change', retheme);
    const themeObs = new MutationObserver(retheme); themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    function size() { const r = canvas.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); if (!view) view = fit(); clampView(); draw(); }
    let visible = [];
    function paint() {
      raf = 0; if (!W) return; const dpr = canvas.width / W; const k = view.s;
      const C = colorsNow();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = C.sea; ctx.fillRect(0, 0, W, H);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - view.cx * k), dpr * (H / 2 - view.cy * k));
      ctx.fillStyle = C.shallow; if (surf.shallow) ctx.fill(surf.shallow, 'evenodd');
      ctx.fillStyle = C.land; ctx.fill(land, 'evenodd');
      for (const [layer, col] of [['urban', C.urban], ['paved', C.urban], ['sand', C.sand], ['park', C.park]]) if (surf[layer]) { ctx.fillStyle = col; ctx.fill(surf[layer], 'evenodd'); }
      if (k / fit().s > 5 && surf.building) { ctx.fillStyle = C.building; ctx.fill(surf.building, 'evenodd'); }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const line = (p, px, col) => { if (!p) return; ctx.strokeStyle = col; ctx.lineWidth = px / k; ctx.stroke(p); };
      if (k > 5) line(roads.minor, Math.min(3, k * 0.18), C.road);
      if (k > 3) line(roads.street, Math.min(4, k * 0.25), C.road);
      line(roads.main, Math.max(1, Math.min(5, k * 0.35)), C.road);
      line(roads.highway, Math.max(1.2, Math.min(6, k * 0.45)), C.highway);
      if (k > 2.5) { ctx.setLineDash([4 / k, 4 / k]); line(rails, 1.5, '#6c6f73'); ctx.setLineDash([]); }
      // (Labels and markers in screen pixels.)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (k < 9) for (const x of districts) { const [sx, sy] = toScreen(x.x, x.y); ctx.font = `700 ${k < 2 ? 11 : 14}px system-ui, sans-serif`; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.strokeText(x.name.toUpperCase(), sx, sy); ctx.fillStyle = C.text; ctx.fillText(x.name.toUpperCase(), sx, sy); }
      visible = [];
      // (Zoomed out, small dots; nearer, bigger; close in, each with its icon.)
      const z = k / fit().s; const big = z >= 6; const r = big ? 11 : z >= 3 ? 4 : z >= 1.6 ? 2.6 : 1.7;
      for (const p of d.places) {
        if (!shown(p, st, doneSet)) continue; const [sx, sy] = toScreen(p.x, p.y); if (sx < -12 || sy < -12 || sx > W + 12 || sy > H + 12) continue;
        visible.push([p, sx, sy]); const kd = kindOf.get(p.kind); const isDone = doneSet.has(p.id);
        ctx.globalAlpha = isDone ? 0.45 : 1; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fillStyle = kd?.colour ?? '#888'; ctx.fill();
        if (big) { ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.font = '12px system-ui, sans-serif'; ctx.fillText(isDone ? '✓' : kd?.icon ?? '•', sx, sy + 0.5); }
        ctx.globalAlpha = 1;
      }
      for (const m of st.mine[st.mode]) { const [sx, sy] = toScreen(m.x, m.y); visible.push([{ ...m, mine: true }, sx, sy]); ctx.font = '22px system-ui, sans-serif'; ctx.fillText('📍', sx, sy - 10); }
      const s = sel && toScreen(sel.x, sel.y); if (s) { ctx.beginPath(); ctx.arc(s[0], s[1], big ? 16 : 9, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = '#e5484d'; ctx.stroke(); }
      if (big && hover) { const [p, sx, sy] = hover; ctx.font = '600 12px system-ui, sans-serif'; const w = ctx.measureText(p.name).width + 12; ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(sx - w / 2, sy - 34, w, 20); ctx.fillStyle = '#fff'; ctx.fillText(p.name, sx, sy - 24); }
      canvas.dataset.zoom = (k / fit().s).toFixed(2); canvas.dataset.shown = String(visible.length);
    }
    const nearest = (sx, sy, rad = 18) => { let best = null; let bd = rad * rad; for (const v of visible) { const dd = (v[1] - sx) ** 2 + (v[2] - sy) ** 2; if (dd < bd) { bd = dd; best = v; } } return best; };
    // (Drag to move, wheel or pinch to zoom, tap a marker; with 📍 Add marker on, a tap puts one there.)
    const ptrs = new Map(); let moved = false; let pinch = null;
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); moved = false; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: view.s }; } });
    canvas.addEventListener('pointermove', (e) => {
      const last = ptrs.get(e.pointerId); if (!last) { const h = nearest(e.offsetX, e.offsetY, 12); if (h?.[0] !== hover?.[0]) { hover = h; canvas.style.cursor = h ? 'pointer' : ''; draw(); } return; }
      const now = [e.offsetX, e.offsetY]; ptrs.set(e.pointerId, now);
      if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; view.s = pinch.s * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d); moved = true; clampView(); draw(); return; }
      const dx = now[0] - last[0]; const dy = now[1] - last[1]; if (Math.abs(dx) + Math.abs(dy) > 1) moved = true; view.cx -= dx / view.s; view.cy -= dy / view.s; clampView(); draw();
    });
    const up = (e) => {
      const was = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!was || moved) return;
      if (adding) { const [x, y] = toMap(e.offsetX, e.offsetY); const m = { id: `m${Date.now().toString(36)}`, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, name: 'My marker', note: '', at: Date.now() }; st.mine[st.mode].push(m); save(); adding = false; select({ ...m, mine: true }); msg.textContent = 'Marker added: name it and add a note below.'; return; }
      const h = nearest(e.offsetX, e.offsetY); select(h ? h[0] : null);
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [mx, my] = toMap(e.offsetX, e.offsetY); view.s *= Math.exp(-e.deltaY * 0.0015); clampView(); const [nx, ny] = toMap(e.offsetX, e.offsetY); view.cx += mx - nx; view.cy += my - ny; clampView(); draw(); }, { passive: false });
    canvas.addEventListener('dblclick', (e) => { const [mx, my] = toMap(e.offsetX, e.offsetY); view.cx = mx; view.cy = my; view.s *= 2; clampView(); draw(); });
    canvas.addEventListener('keydown', (e) => { const step = 60 / view.s; const m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]; if (m) { e.preventDefault(); view.cx += m[0]; view.cy += m[1]; } else if (e.key === '+' || e.key === '=') view.s *= 1.5; else if (e.key === '-') view.s /= 1.5; else return; clampView(); draw(); });
    const flyTo = (x, y, s = null) => { view.cx = x; view.cy = y; if (s) view.s = Math.max(view.s, fit().s * s); clampView(); draw(); };
    const zoomBy = (f) => { view.s *= f; clampView(); draw(); };
    const ro = new ResizeObserver(size); ro.observe(canvas);

    // ---- above the map: mode, search, filters ----
    const modeBar = el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Mode' });
    const drawModes = () => fill(modeBar, MODES.map(([id, name]) => el('button', { type: 'button', role: 'tab', class: `seg${st.mode === id ? ' active' : ''}`, 'aria-selected': String(st.mode === id), text: name, onclick: () => { st.mode = id; save(); doneSet = done(); sel = null; drawModes(); drawFilters(); drawCard(); draw(); msg.textContent = `${name}: its own ✓ done list and markers.`; } })));
    const q = el('input', { type: 'search', class: 'gta-search', placeholder: 'Search places: a name, "tattoo", "safehouse", "Vice Beach"…', 'aria-label': 'Search places', autocomplete: 'off' });
    const results = el('ul', { class: 'gta-results', 'aria-label': 'Search results' });
    q.addEventListener('input', () => { const list = search(d.places, q.value, kindName); fill(results, q.value.trim() && !list.length ? [el('li', { class: 'small muted', text: 'Nothing found.' })] : list.map((p) => el('li', {}, el('button', { type: 'button', class: 'gta-result', onclick: () => { select(p); flyTo(p.x, p.y, 8); results.replaceChildren(); } }, el('span', { 'aria-hidden': 'true', text: kindOf.get(p.kind)?.icon ?? '•' }), el('strong', { text: p.name }), el('span', { class: 'small muted', text: [p.type || kindName(p.kind), p.area].filter(Boolean).join(' · ') }))))); });
    const access = el('div', { class: 'segmented gta-access', role: 'radiogroup', 'aria-label': 'Show' });
    const filterBox = el('div', { class: 'gta-kinds' });
    function drawFilters() {
      fill(access, [['all', 'Everything'], ['enter', '🚪 Go inside'], ['interact', '✋ Do or pick up']].map(([id, t]) => el('button', { type: 'button', role: 'radio', class: `seg${st.access === id ? ' active' : ''}`, 'aria-checked': String(st.access === id), text: t, onclick: () => { st.access = id; save(); drawFilters(); draw(); } })));
      const c = counts(d.places, doneSet); const on = (k) => !st.kinds || st.kinds.includes(k);
      const setKinds = (list) => { st.kinds = list.length === d.kinds.length ? null : list; save(); drawFilters(); draw(); };
      fill(filterBox,
        el('div', { class: 'row wrap' },
          el('button', { type: 'button', class: 'btn small-btn ghost', text: 'All', onclick: () => setKinds(d.kinds.map((k) => k.key)) }),
          el('button', { type: 'button', class: 'btn small-btn ghost', text: 'None', onclick: () => setKinds([]) }),
          el('label', { class: 'switch-row' }, el('input', { type: 'checkbox', checked: st.hideDone ? true : null, onchange: (e) => { st.hideDone = e.target.checked; save(); draw(); } }), el('span', { text: 'Hide done' }))),
        d.groups.map((g) => { const ks = d.kinds.filter((k) => k.group === g && c[k.key]); if (!ks.length) return null;
          return el('fieldset', { class: 'gta-group' }, el('legend', {}, el('button', { type: 'button', class: 'linkish', text: g, 'aria-label': `Only ${g}`, onclick: () => setKinds(ks.map((k) => k.key)) })),
            ks.map((k) => el('label', { class: 'gta-kind' }, el('input', { type: 'checkbox', checked: on(k.key) ? true : null, onchange: (e) => { const cur = st.kinds ?? d.kinds.map((x) => x.key); setKinds(e.target.checked ? [...new Set([...cur, k.key])] : cur.filter((x) => x !== k.key)); } }),
              el('span', { class: 'gta-dot', style: { background: k.colour }, 'aria-hidden': 'true', text: k.icon }), el('span', { text: k.name }), el('span', { class: 'small muted', text: `${c[k.key][1] ? `${c[k.key][1]}/` : ''}${c[k.key][0]}` })))); }));
    }

    // ---- the place chosen: what it is, ✓ done (in this mode); your marker: its name and note ----
    const card = el('div', { class: 'gta-card-slot' });
    function select(p) { sel = p; drawCard(); draw(); }
    function drawCard() {
      if (!sel) { fill(card); return; }
      const p = sel;
      if (p.mine) {
        const m = st.mine[st.mode].find((x) => x.id === p.id); if (!m) { sel = null; fill(card); return; }
        fill(card, el('section', { class: 'card gta-card', 'aria-label': 'Your marker' },
          el('div', { class: 'card-head' }, el('h2', { text: `📍 ${m.name}` }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: () => select(null) })),
          el('p', { class: 'small muted', text: `Your marker · ${MODES.find(([id]) => id === st.mode)[1]}` }),
          el('label', { class: 'field' }, el('span', { text: 'Name' }), el('input', { type: 'text', value: m.name, 'aria-label': 'Marker name', onchange: (e) => { m.name = e.target.value.trim() || 'My marker'; save(); sel = { ...m, mine: true }; drawCard(); draw(); } })),
          el('label', { class: 'field' }, el('span', { text: 'Note' }), el('textarea', { rows: 2, 'aria-label': 'Marker note', onchange: (e) => { m.note = e.target.value; save(); msg.textContent = 'Note saved.'; } }, m.note)),
          el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Remove marker', onclick: () => { st.mine[st.mode] = st.mine[st.mode].filter((x) => x !== m); save(); select(null); } })));
        return;
      }
      const kd = kindOf.get(p.kind); const isDone = doneSet.has(p.id); const acc = accessOf(p.kind);
      fill(card, el('section', { class: 'card gta-card', 'aria-label': 'Place' },
        el('div', { class: 'card-head' }, el('div', {}, el('h2', { text: `${kd?.icon ?? ''} ${p.name}` }), el('p', { class: 'small muted', text: [p.type || kd?.name, p.area].filter(Boolean).join(' · ') })), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: () => select(null) })),
        el('div', { class: 'chips' }, el('span', { class: 'chip', text: acc === 'enter' ? '🚪 Go inside' : '✋ Do or pick up' }), el('span', { class: 'chip', text: kd?.name ?? p.kind })),
        p.about ? el('p', { class: 'gta-about', text: p.about }) : null,
        el('div', { class: 'row wrap' },
          el('button', { type: 'button', class: `btn small-btn${isDone ? '' : ' primary'}`, 'aria-pressed': String(isDone), text: isDone ? `✓ Done in ${st.mode === 'story' ? 'Story' : 'Free roam'}` : 'Mark done', onclick: () => { const list = st.done[st.mode]; st.done[st.mode] = isDone ? list.filter((x) => x !== p.id) : [...list, p.id]; save(); doneSet = done(); drawCard(); drawFilters(); draw(); } }),
          el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Zoom to it', onclick: () => flyTo(p.x, p.y, 10) }))));
    }

    const addBtn = el('button', { type: 'button', class: 'btn small-btn', 'aria-pressed': 'false', text: '📍 Add marker', onclick: () => { adding = !adding; addBtn.classList.toggle('primary', adding); addBtn.setAttribute('aria-pressed', String(adding)); addBtn.textContent = adding ? 'Tap the map…' : '📍 Add marker'; } });
    const total = d.places.length;
    fill(root,
      el('section', { class: 'card gta-head' },
        el('div', { class: 'card-head' }, el('div', {}, el('h2', { text: 'Leonida' }), el('p', { class: 'small muted', text: `${total.toLocaleString()} places found so far. Drag to move, scroll or pinch to zoom; tap a marker.` })), modeBar),
        q, results),
      el('section', { class: 'card gta-stage' }, canvas,
        el('div', { class: 'gta-tools' }, addBtn, el('button', { type: 'button', class: 'btn small-btn ghost', text: '⤢ Whole map', 'aria-label': 'Whole map', onclick: () => { view = fit(); draw(); } }), el('span', { class: 'grow' }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom out', text: '−', onclick: () => zoomBy(1 / 1.8) }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom in', text: '+', onclick: () => zoomBy(1.8) }))),
      msg, card,
      el('details', { class: 'card gta-filters' }, el('summary', { text: 'Show on the map' }), access, filterBox),
      el('p', { class: 'small muted gta-credit' }, 'Map data from ', el('a', { href: 'https://github.com/fbritoferreira/gta6', target: '_blank', rel: 'noopener noreferrer', text: 'Open GTA 6 Map' }), ' (fbritoferreira), ', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener noreferrer', text: 'CC BY 4.0' }), ', simplified for this app. A fan-made map: not affiliated with Rockstar Games. Places are what the community has found so far.'));
    drawModes(); drawFilters(); size();
    return () => { ro.disconnect(); cancelAnimationFrame(raf); themeQ.removeEventListener?.('change', retheme); themeObs.disconnect(); };
  }
  return () => stop();
}
