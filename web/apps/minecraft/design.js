// Minecraft → Design: a photo made into Minecraft block art. The photo is cut into pixels, each pixel's main colour
// matched to the nearest block (design-core.js), in two sizes: Standard (fewer, bigger pixels: easier to build) and
// Large (more pixels: more like the photo). For each: the picture in blocks, the materials list (every block, how
// many, in stacks and shulker boxes, each with a short code), and the placement map: the design in 16 × 16 sections,
// each block's code in its square, and each row spelled out as runs, in the order you'd build it; and 🧊 a 3D model of it
// for the Map Art Builder (design-3d.js). All on this phone.
import { css, el, fill, store } from '../../lib/dom.js';
import { downloadBlob, shareFiles, canShareFiles } from '../../lib/files.js';
import { GROUPS, paletteOf, gridSize, cellColors, blocksFor, materials, stacksOf, rowRuns } from './design-core.js';
import { DEFAULTS_3D, FILLERS, EXT, MIME, designModel, designModelCount, modelJSON, bedrockId } from './design-3d.js';
import { handOff } from './mapart-handoff.js';

css(new URL('./design.css', import.meta.url));

const KEY = 'cc.mcdesign.options';
const DEFAULTS = { groups: GROUPS.filter((g) => g.on).map((g) => g.id), standard: 64, large: 128, dither: false, build: 'wall' };
const SECTION = 16;
const colLabel = (n) => { let s = ''; n += 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
// (Readable code text on a block's colour.)
const inkOn = (rgb) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 140 ? '#111' : '#fff');

export function mount(host) {
  const o = { ...DEFAULTS, ...store.json(KEY, {}) }; o.m3 = { ...DEFAULTS_3D, ...(o.m3 ?? {}) }; const save = () => store.set(KEY, JSON.stringify(o));
  let photo = null; let photoName = 'design'; let designs = null; let scale = 'standard'; let section = { sx: 0, sy: 0 };
  const input = el('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', id: 'mcd-photo' });
  input.addEventListener('change', () => { const f = input.files[0]; input.value = ''; if (f) openPhoto(f); });
  const optsBox = el('div', { class: 'options mcd-opts' }); const out = el('div', { class: 'mcd-out' }); const status = el('p', { class: 'small muted', role: 'status' });
  host.append(el('div', { class: 'mcd' },
    el('div', { class: 'drop' }, el('label', { class: 'btn primary block', for: 'mcd-photo', text: '🖼 Choose a photo' }), el('p', { class: 'muted small center', text: 'It\'s cut into pixels and each one matched to the nearest Minecraft block.' }), input),
    optsBox, status, out));
  drawOptions();

  function drawOptions() {
    const sizeSel = (k, choices) => { const s = el('select', { 'aria-label': k === 'standard' ? 'Standard size' : 'Large size' }, choices.map((n) => el('option', { value: String(n), text: `${n} blocks across`, selected: o[k] === n }))); s.addEventListener('change', () => { o[k] = Number(s.value); save(); make(); }); return s; };
    fill(optsBox,
      el('div', { class: 'mcd-row' }, el('label', { class: 'field' }, el('span', { text: 'Standard (easier)' }), sizeSel('standard', [32, 48, 64, 80])), el('label', { class: 'field' }, el('span', { text: 'Large (more detail)' }), sizeSel('large', [96, 128, 160, 192]))),
      el('fieldset', { class: 'mcd-groups' }, el('legend', { text: 'Blocks to use' }), GROUPS.map((g) => { const c = el('input', { type: 'checkbox', checked: o.groups.includes(g.id) }); c.addEventListener('change', () => { o.groups = c.checked ? [...new Set([...o.groups, g.id])] : o.groups.filter((x) => x !== g.id); if (!o.groups.length) { o.groups = [g.id]; c.checked = true; } save(); make(); }); return el('label', { class: 'check' }, c, el('span', { text: `${g.name} (${g.blocks.length})` })); })),
      el('div', { class: 'mcd-row' },
        el('label', { class: 'field' }, el('span', { text: 'Building it as' }), (() => { const s = el('select', { 'aria-label': 'Building it as' }, el('option', { value: 'wall', text: 'A wall (start at the bottom row)', selected: o.build === 'wall' }), el('option', { value: 'floor', text: 'A floor (start at the top row)', selected: o.build === 'floor' })); s.addEventListener('change', () => { o.build = s.value; save(); draw(); }); return s; })()),
        (() => { const c = el('input', { type: 'checkbox', checked: o.dither }); c.addEventListener('change', () => { o.dither = c.checked; save(); make(); }); return el('label', { class: 'check' }, c, el('span', { text: 'Smoother shading (more scattered blocks)' })); })()));
  }

  async function openPhoto(f) {
    status.textContent = 'Reading the photo…';
    try {
      const bmp = await createImageBitmap(f); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
      photo = { rgba: ctx.getImageData(0, 0, c.width, c.height).data, W: c.width, H: c.height, url: c.toDataURL('image/jpeg', 0.8) };
      photoName = (f.name || 'design').replace(/\.[^.]+$/, '') || 'design';
      make();
    } catch { status.textContent = 'That photo couldn\'t be read.'; }
  }

  function make() {
    if (!photo) return;
    status.textContent = 'Matching blocks…';
    const palette = paletteOf(o.groups);
    const one = (long) => { const { w, h } = gridSize(photo.W, photo.H, long); const colors = cellColors(photo.rgba, photo.W, photo.H, w, h); const cells = blocksFor(colors, w, h, palette, { dither: o.dither }); return { w, h, cells, colors, palette, ...materials(cells, palette) }; };
    designs = { standard: one(o.standard), large: one(o.large) }; section = { sx: 0, sy: 0 };
    status.textContent = ''; draw();
  }

  /** The design drawn: each block a square `cell` px, its code on it (`codes`), grid lines and labels (`map`). */
  function render(d, { cell = 8, codes = false, map = false, x0 = 0, y0 = 0, w = d.w, h = d.h } = {}) {
    const pad = map ? Math.max(18, cell) : 0; const c = document.createElement('canvas'); c.width = w * cell + pad; c.height = h * cell + pad;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const b = d.palette[d.cells[(y0 + y) * d.w + (x0 + x)]]; ctx.fillStyle = b.hex; ctx.fillRect(pad + x * cell, pad + y * cell, cell, cell);
      if (codes) { ctx.fillStyle = inkOn(b.rgb); ctx.font = `700 ${Math.round(cell * (d.codes.get(d.cells[(y0 + y) * d.w + (x0 + x)]).length > 1 ? 0.36 : 0.5))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(d.codes.get(d.cells[(y0 + y) * d.w + (x0 + x)]), pad + x * cell + cell / 2, pad + y * cell + cell / 2 + 1); }
    }
    if (map) {
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
      for (let x = 0; x <= w; x++) { ctx.beginPath(); ctx.moveTo(pad + x * cell + 0.5, pad); ctx.lineTo(pad + x * cell + 0.5, pad + h * cell); ctx.lineWidth = (x0 + x) % SECTION === 0 ? 2 : 1; ctx.stroke(); }
      for (let y = 0; y <= h; y++) { ctx.beginPath(); ctx.moveTo(pad, pad + y * cell + 0.5); ctx.lineTo(pad + w * cell, pad + y * cell + 0.5); ctx.lineWidth = (y0 + y) % SECTION === 0 ? 2 : 1; ctx.stroke(); }
      ctx.fillStyle = '#333'; ctx.font = `600 ${Math.max(9, Math.round(pad * 0.5))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let x = 0; x < w; x++) if (w <= 32 || (x0 + x + 1) % 5 === 0 || x === 0) ctx.fillText(String(x0 + x + 1), pad + x * cell + cell / 2, pad / 2);
      for (let y = 0; y < h; y++) if (h <= 32 || (rowNo(d, y0 + y)) % 5 === 0 || y === 0) ctx.fillText(String(rowNo(d, y0 + y)), pad / 2, pad + y * cell + cell / 2);
    }
    return c;
  }
  /** A row's number as it's built: a wall from the bottom (row 1 at the bottom), a floor from the top. */
  const rowNo = (d, y) => (o.build === 'wall' ? d.h - y : y + 1);

  function draw() {
    if (!designs) { fill(out); return; }
    const d = designs[scale]; const total = d.w * d.h; const st = stacksOf(total);
    const secW = Math.ceil(d.w / SECTION); const secH = Math.ceil(d.h / SECTION);
    section.sx = Math.min(section.sx, secW - 1); section.sy = Math.min(section.sy, secH - 1);
    const x0 = section.sx * SECTION; const y0 = section.sy * SECTION; const sw = Math.min(SECTION, d.w - x0); const sh = Math.min(SECTION, d.h - y0);
    const preview = render(d, { cell: Math.max(2, Math.floor(720 / Math.max(d.w, d.h))) }); preview.className = 'mcd-preview'; preview.setAttribute('aria-label', `The design in blocks, ${d.w} by ${d.h}`);
    // (The overview: tap a section to see its map.)
    const ov = render(d, { cell: Math.max(2, Math.floor(360 / Math.max(d.w, d.h))) }); ov.className = 'mcd-overview';
    const oc = ov.width / d.w; const octx = ov.getContext('2d'); octx.strokeStyle = 'rgba(255,255,255,.9)'; octx.lineWidth = 1;
    for (let sx = 1; sx < secW; sx++) { octx.beginPath(); octx.moveTo(sx * SECTION * oc, 0); octx.lineTo(sx * SECTION * oc, ov.height); octx.stroke(); }
    for (let sy = 1; sy < secH; sy++) { octx.beginPath(); octx.moveTo(0, sy * SECTION * oc); octx.lineTo(ov.width, sy * SECTION * oc); octx.stroke(); }
    octx.strokeStyle = '#ff2d55'; octx.lineWidth = 3; octx.strokeRect(x0 * oc + 1.5, y0 * oc + 1.5, sw * oc - 3, sh * oc - 3);
    ov.addEventListener('click', (e) => { const r = ov.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * d.w; const y = ((e.clientY - r.top) / r.height) * d.h; section = { sx: Math.min(secW - 1, Math.floor(x / SECTION)), sy: Math.min(secH - 1, Math.floor(y / SECTION)) }; draw(); });
    const secMap = render(d, { cell: 28, codes: true, map: true, x0, y0, w: sw, h: sh }); secMap.className = 'mcd-secmap';
    // (The rows of this section, in building order.)
    const ys = [...Array(sh).keys()].map((i) => y0 + i); if (o.build === 'wall') ys.reverse();
    const runsOf = (y) => rowRuns(d.cells, d.w, y).reduce((acc, r) => { const startX = acc.x; acc.x += r.n; if (acc.x > x0 && startX < x0 + sw) acc.list.push({ i: r.i, n: Math.min(acc.x, x0 + sw) - Math.max(startX, x0) }); return acc; }, { x: 0, list: [] }).list;
    const secName = `${colLabel(section.sx)}${o.build === 'wall' ? secH - section.sy : section.sy + 1}`;
    fill(out,
      el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Design size' }, [['standard', `Standard · ${designs.standard.w}×${designs.standard.h}`], ['large', `Large · ${designs.large.w}×${designs.large.h}`]].map(([k, label]) => el('button', { type: 'button', role: 'tab', class: `seg${scale === k ? ' active' : ''}`, 'aria-selected': String(scale === k), text: label, onclick: () => { scale = k; section = { sx: 0, sy: 0 }; draw(); } }))),
      el('div', { class: 'mcd-stats', role: 'group', 'aria-label': 'The design' },
        el('div', {}, el('strong', { text: `${d.w}×${d.h}` }), el('span', { text: 'blocks wide × high' })),
        el('div', {}, el('strong', { text: total.toLocaleString() }), el('span', { text: 'blocks' })),
        el('div', {}, el('strong', { text: String(d.list.length) }), el('span', { text: 'kinds' })),
        el('div', {}, el('strong', { text: st.boxes >= 1 ? st.boxes.toFixed(1) : String(Math.ceil(total / 64)) }), el('span', { text: st.boxes >= 1 ? 'shulker boxes' : 'stacks' }))),
      el('div', { class: 'mcd-pics' }, preview, el('img', { class: 'mcd-photo', src: photo.url, alt: 'The photo' })),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn', text: '🖼 Save the picture', onclick: () => saveCanvas(render(d, { cell: Math.max(4, Math.floor(1600 / Math.max(d.w, d.h))) }), `${photoName}-${scale}.png`) }),
        el('button', { type: 'button', class: 'btn', text: '🗺 Save the placement map', onclick: () => saveCanvas(withLegend(d, render(d, { cell: 24, codes: true, map: true })), `${photoName}-${scale}-map.png`) }),
        el('button', { type: 'button', class: 'btn ghost', text: '📋 Save the materials list', onclick: () => downloadBlob(new Blob([csv(d)], { type: 'text/csv' }), `${photoName}-${scale}-materials.csv`) }),
        el('button', { type: 'button', class: 'btn ghost', text: '🧱 Add-on (flat)', title: 'Make this design into a Minecraft add-on in Map Art Builder', onclick: () => sendFlat(d) })),
      model3d(d),
      el('h3', { text: '🧱 Materials' }),
      el('table', { class: 'mcd-mats' }, el('thead', {}, el('tr', {}, ['Code', 'Block', 'Blocks', 'Stacks'].map((t) => el('th', { text: t })))),
        el('tbody', {}, d.list.map((m) => el('tr', {}, el('td', {}, el('span', { class: 'mcd-code', style: { background: m.block.hex, color: inkOn(m.block.rgb) }, text: m.code })), el('td', { text: m.block.name }), el('td', { class: 'num', text: m.count.toLocaleString() }), el('td', { class: 'num', text: stacksOf(m.count).words })))),
        el('tfoot', {}, el('tr', {}, el('td', {}), el('td', { text: 'In all' }), el('td', { class: 'num', text: total.toLocaleString() }), el('td', { class: 'num', text: `${st.words}${st.boxes >= 1 ? ` (${st.boxes.toFixed(1)} boxes)` : ''}` })))),
      el('h3', { text: '🗺 Placement map' }),
      el('p', { class: 'small muted', text: `In ${secW * secH} section${secW * secH === 1 ? '' : 's'} of 16 × 16 (columns A, B… from the left; rows from the ${o.build === 'wall' ? 'bottom' : 'top'}). Tap a section to see where each block goes.` }),
      el('div', { class: 'mcd-mapwrap' }, ov, el('div', { class: 'mcd-sec' }, el('strong', { text: `Section ${secName}: columns ${x0 + 1}–${x0 + sw}, rows ${Math.min(rowNo(d, y0), rowNo(d, y0 + sh - 1))}–${Math.max(rowNo(d, y0), rowNo(d, y0 + sh - 1))}` }), el('div', { class: 'mcd-secmap-scroll' }, secMap))),
      el('h3', { text: `🧭 Row by row · section ${secName}` }),
      el('ol', { class: 'mcd-rows' }, ys.map((y) => el('li', {}, el('strong', { text: `Row ${rowNo(d, y)}: ` }), runsOf(y).flatMap((r, k) => [k ? ', ' : '', el('span', { class: 'mcd-run' }, el('span', { class: 'mcd-code small-code', style: { background: d.palette[r.i].hex, color: inkOn(d.palette[r.i].rgb) }, text: d.codes.get(r.i) }), ` ${r.n} ${d.palette[r.i].name}`)])))));
  }

  /** 🧊 3D model: its shape and height, how many blocks it takes, and Save (a .mapart3d.json for the Map Art Builder). */
  function model3d(d) {
    const m = o.m3; const info = el('p', { class: 'small', role: 'status', 'aria-label': '3D model size' }); const msg = el('p', { class: 'small muted', role: 'status' });
    const sel = (label, key, choices, num = true) => { const s = el('select', { 'aria-label': label }, choices.map(([v, t]) => el('option', { value: String(v), text: t, selected: m[key] === v }))); s.addEventListener('change', () => { m[key] = num ? Number(s.value) : s.value; save(); redraw(); }); return el('label', { class: 'field' }, el('span', { text: label }), s); };
    const chk = (label, key) => { const c = el('input', { type: 'checkbox', checked: m[key] }); c.addEventListener('change', () => { m[key] = c.checked; save(); redraw(); }); return el('label', { class: 'check' }, c, el('span', { text: label })); };
    const box = el('section', { class: 'mcd-3d', 'aria-label': '3D model' });
    function redraw() {
      let line = '';
      try { const c = designModelCount(d, d.colors, m); line = `${c.size[0]} wide × ${c.size[1]} high × ${c.size[2]} deep · ${c.blocks.toLocaleString()} blocks${m.shape === 'surface' ? ` (${c.design.toLocaleString()} design + ${c.filler.toLocaleString()} filler)` : ''}`; } catch (e) { line = e.message; }
      fill(box,
        el('h3', { text: '🧊 3D model' }),
        el('p', { class: 'small muted', text: 'For the Map Art Builder: it lies flat, so from above it\'s this design (the picture\'s top is north). Its height comes from how light each pixel is.' }),
        el('div', { class: 'mcd-row' },
          sel('Shape', 'shape', [['surface', 'Coloured top on a filler base'], ['solid', 'Solid colour columns']], false),
          sel('Tallest', 'height', [4, 8, 16, 32, 64].map((n) => [n, `${n} blocks`])),
          sel('Steps', 'steps', [[2, '2 levels'], [3, '3 levels'], [4, '4 levels'], [6, '6 levels'], [8, '8 levels'], [0, 'Every level']]),
          ...(m.shape === 'surface' ? [sel('Filler', 'filler', FILLERS.map(([id, name]) => [id, name]), false)] : [])),
        el('div', { class: 'row wrap' }, chk('Dark parts high', 'darkHigh'), chk('Smooth bumps', 'smooth')),
        (info.textContent = line, info),
        el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn', text: '🧊 Save the 3D model', onclick: saveModel }), el('button', { type: 'button', class: 'btn ghost', text: '🧱 Add-on (3D)', onclick: send3d })),
        msg);
    }
    function saveModel() {
      msg.textContent = 'Making the 3D model…';
      setTimeout(() => {
        try {
          const t0 = performance.now(); const text = modelJSON(designModel(d, d.colors, m)); const secs = (performance.now() - t0) / 1000;
          const name = `${photoName}-${scale}${EXT}`; const f = new File([text], name, { type: MIME });
          if (canShareFiles([f])) shareFiles([f], name).catch(() => downloadBlob(f, name)); else downloadBlob(f, name);
          msg.textContent = `Saved ${name} (checked; made in ${secs.toFixed(1)} s).`;
        } catch (e) { msg.textContent = `Couldn't make the 3D model: ${e.message}`; }
      }, 0);
    }
    function send3d() {
      try { handOff({ text: modelJSON(designModel(d, d.colors, m)), name: `${photoName}-${scale}-3d`, label: `From Design · ${scale} 3D` }); location.hash = '#/mapart'; } catch (e) { msg.textContent = `Couldn't make the 3D model: ${e.message}`; }
    }
    redraw(); return box;
  }

  /** The design, flat, to Map Art Builder (a grid of Bedrock ids, the picture's top row first). */
  function sendFlat(d) {
    const ids = d.palette.map((p) => bedrockId(p.id)); const grid = [];
    for (let y = 0; y < d.h; y++) { const row = []; for (let x = 0; x < d.w; x++) row.push(ids[d.cells[y * d.w + x]]); grid.push(row); }
    handOff({ text: JSON.stringify(grid), name: `${photoName}-${scale}`, label: `From Design · ${scale}` }); location.hash = '#/mapart';
  }

  /** The map with its key underneath (each code, its block and how many). */
  function withLegend(d, map) {
    const rowsN = Math.ceil(d.list.length / 3); const lh = 34; const c = document.createElement('canvas'); c.width = Math.max(map.width, 900); c.height = map.height + 20 + rowsN * lh + 20;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(map, 0, 0);
    const colW = c.width / 3; ctx.textBaseline = 'middle';
    d.list.forEach((m, k) => { const x = (k % 3) * colW + 12; const y = map.height + 20 + Math.floor(k / 3) * lh + lh / 2; ctx.fillStyle = m.block.hex; ctx.fillRect(x, y - 13, 26, 26); ctx.fillStyle = inkOn(m.block.rgb); ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(m.code, x + 13, y + 1); ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.font = '500 15px system-ui, sans-serif'; ctx.fillText(`${m.block.name} · ${m.count}`, x + 34, y + 1); });
    return c;
  }
  const csv = (d) => ['Code,Block,Blocks,Stacks', ...d.list.map((m) => `${m.code},"${m.block.name}",${m.count},"${stacksOf(m.count).words}"`), `,In all,${d.w * d.h},"${stacksOf(d.w * d.h).words}"`].join('\n');
  function saveCanvas(c, name) {
    c.toBlob((b) => { if (!b) return; const f = new File([b], name, { type: 'image/png' }); if (canShareFiles([f])) shareFiles([f], name).catch(() => downloadBlob(b, name)); else downloadBlob(b, name); }, 'image/png');
  }

  return () => {};
}
