// Collage & Superimpose: combine several photos into one.
//   Grid  - a layout of cells; each photo can be panned and zoomed inside its cell.
//   Free  - an optional background photo with photos on top; move, resize, rotate,
//           fade, flip and reorder each layer (one finger drags, two fingers pinch/rotate, or use
//           the corner handle); 🧽 erase parts of a layer to show what's under it (🖌 restore brings
//           them back), and a Layers list to pick, hide or reorder them. From Edit, 🖼 Overlay image
//           puts the photo being edited at the bottom and an image over it.
import { el, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { sniffType, decodeImage, fitSize, drawToCanvas, encodeCanvas, MAX_CANVAS_PIXELS } from '../../lib/image.js';
import { shareFiles, canShareFiles, downloadBlob, formatBytes } from '../../lib/files.js';
import { colorStats, matchColors } from '../../lib/color-match.js';
import { createHistory } from '../editor/state.js';
import { LAYOUTS, ASPECTS, cellRects, coverRect, panBy, layerHit, handlePoint, dragHandle, pinchTransform } from './collage-core.js';

const SAVE_KEY = 'collage.session';
const IMAGE_MAX = 2400;
const BACKGROUNDS = ['#ffffff', '#111111', '#f4efe6', '#ffd6e0', '#d6ecff', '#dff5e1', '#fff1c1'];

const defaultState = () => ({
  mode: 'grid', aspect: '1:1', bg: '#ffffff',
  layout: '4', gap: 12, radius: 0, cells: [],
  base: null, layers: [],
});

/** mount(host, { onEdit, file }) — `file` is added as a layer (e.g. a cutout); onEdit sends the result to Photo. */
export function mount(host, { onEdit, file: initialFile } = {}) {
  const images = new Map(); // id -> { blob, bmp (canvas), w, h }
  // Layer masks: id -> { canvas (white where the layer shows, clear where it's erased), blob (as saved: its
  // alpha) }.
  // A stroke makes a new one (the old stays for undo); a layer without one shows all of itself.
  const masks = new Map();
  let tool = 'move'; let brush = 40; let soft = 50; let cursor = null; let hint = '';
  let history = createHistory(defaultState());
  let selected = null; // grid: cell index; free: layer id
  let saveTimer = 0;
  let canvas; let panel; let undoBtn; let redoBtn;
  let pickTarget = null; // { kind: 'cell', index } | { kind: 'base' } | { kind: 'layer' }
  let swapHint = null;   // while holding a photo to move it to another frame: { from, to, p }
  const st = () => history.state;

  // ---------- images ----------

  async function addImage(blob) {
    const bitmap = await decodeImage(blob, await sniffType(blob));
    const fit = fitSize(bitmap.width, bitmap.height, IMAGE_MAX);
    const bmp = drawToCanvas(bitmap, fit.width, fit.height, null);
    bitmap.close?.();
    const id = crypto.randomUUID();
    images.set(id, { blob, bmp, w: bmp.width, h: bmp.height });
    return id;
  }

  const picker = el('input', { type: 'file', accept: 'image/*,.heic,.heif', class: 'visually-hidden', id: 'cl-file' });
  picker.addEventListener('change', async () => {
    const files = [...picker.files];
    picker.value = '';
    if (!files.length || !pickTarget) return;
    try {
      const ids = [];
      for (const f of files) ids.push(await addImage(f));
      placeImages(ids, pickTarget);
    } catch (err) { window.alert(err.message); }
  });

  function placeImages(ids, target) {
    const s = st();
    if (target.kind === 'cell') {
      const cells = [...s.cells];
      let i = target.index;
      for (const id of ids) { // fill this cell, then the next empty ones
        while (i < LAYOUTS[s.layout].cells.length && cells[i]?.src && i !== target.index) i += 1;
        if (i >= LAYOUTS[s.layout].cells.length) break;
        cells[i] = { src: id, zoom: 1, ox: 0, oy: 0 };
        i += 1;
      }
      commit({ ...s, cells });
      selected = target.index;
    } else if (target.kind === 'base') {
      commit({ ...s, base: ids[0], aspect: 'base' });
    } else {
      const layers = [...s.layers];
      ids.forEach((id, k) => {
        const im = images.get(id);
        const layer = { id: crypto.randomUUID(), src: id, x: 0.5 + k * 0.04, y: 0.5 + k * 0.04, scale: Math.min(0.6, 0.6 * (im.w / im.h)), rot: 0, opacity: 1, flip: false };
        layers.push(layer);
        selected = layer.id;
      });
      hint = ''; tool = 'move';
      commit({ ...s, mode: 'free', layers });
    }
  }

  function pick(target, multiple = false) {
    pickTarget = target;
    picker.multiple = multiple;
    picker.click();
  }

  // ---------- state ----------

  function commit(next) { if (history.push(next)) changed(); }
  function live(next) { history.replace(next); draw(); }
  function changed() {
    undoBtn.disabled = !history.canUndo; redoBtn.disabled = !history.canRedo;
    renderPanel(); draw(); persist();
  }
  let loaded = false; // (Nothing saved until the saved work is back: an empty start would overwrite it.)
  function persist() {
    clearTimeout(saveTimer);
    if (!loaded) return;
    saveTimer = setTimeout(async () => { try {
      const used = new Set([st().base, ...st().cells.map((c) => c?.src), ...st().layers.map((l) => l.src)].filter(Boolean));
      // (Each layer's mask too: how much of it shows at each of its pixels, made once.)
      const usedMasks = [...new Set(st().layers.map((l) => l.mask).filter(Boolean))];
      for (const id of usedMasks) {
        const m = masks.get(id); if (!m || m.blob) continue;
        const { width: mw, height: mh } = m.canvas; const d = m.canvas.getContext('2d').getImageData(0, 0, mw, mh).data;
        const a = new Uint8Array(mw * mh); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
        m.blob = { w: mw, h: mh, a };
      }
      await idb.set(SAVE_KEY, { state: st(), images: [...used].map((id) => ({ id, blob: images.get(id)?.blob })).filter((x) => x.blob), masks: usedMasks.map((id) => ({ id, data: masks.get(id)?.blob })).filter((x) => x.data), savedAt: Date.now() });
    } catch { /* storage full or off: the work stays on screen */ } }, 400);
  }

  // ---------- geometry ----------

  function canvasAspect() {
    const s = st();
    if (s.aspect === 'base' && s.base && images.has(s.base)) { const b = images.get(s.base); return b.w / b.h; }
    return ASPECTS[s.aspect] ?? 1;
  }

  /** Render the whole collage into ctx at W×H. `ui` adds selection outlines and handles. */
  function render(ctx, W, H, ui = false) {
    const s = st();
    ctx.save();
    ctx.fillStyle = s.bg; ctx.fillRect(0, 0, W, H);
    const k = W / 1000; // gap/radius are in thousandths of the width
    if (s.mode === 'grid') {
      const rects = cellRects(s.layout, W, H, s.gap * k);
      rects.forEach((r, i) => {
        const cell = s.cells[i];
        ctx.save();
        roundRect(ctx, r.x, r.y, r.w, r.h, s.radius * k);
        ctx.clip();
        const im = cell?.src && images.get(cell.src);
        if (im) {
          const d = coverRect(im.w, im.h, r, cell.zoom, cell.ox, cell.oy);
          ctx.drawImage(im.bmp, d.dx, d.dy, d.dw, d.dh);
        } else if (ui) {
          ctx.fillStyle = 'rgba(127,127,127,0.18)'; ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.fillStyle = 'rgba(127,127,127,0.9)'; ctx.font = `${Math.max(14, r.w * 0.12)}px -apple-system, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', r.x + r.w / 2, r.y + r.h / 2);
        }
        ctx.restore();
        if (ui && selected === i && !swapHint) { ctx.strokeStyle = '#0a84ff'; ctx.lineWidth = 3 * (W / canvas.clientWidth); ctx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3); }
        // Moving a photo to another frame: the frame it would go to, outlined.
        if (ui && swapHint && swapHint.to === i) { ctx.save(); ctx.strokeStyle = '#30d158'; ctx.lineWidth = 4 * (W / canvas.clientWidth); ctx.setLineDash([10, 6]); ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4); ctx.restore(); }
      });
    } else {
      if (s.base && images.has(s.base)) {
        const b = images.get(s.base);
        const d = coverRect(b.w, b.h, { x: 0, y: 0, w: W, h: H });
        ctx.drawImage(b.bmp, d.dx, d.dy, d.dw, d.dh);
      }
      for (const l of s.layers) {
        const im = images.get(l.src);
        if (!im || l.hidden) continue;
        const w = l.scale * W; const h = w * (im.h / im.w);
        ctx.save();
        ctx.translate(l.x * W, l.y * H); ctx.rotate(l.rot); if (l.flip) ctx.scale(-1, 1);
        ctx.globalAlpha = l.opacity;
        const src = l.match ? matchedBmp(l, im, W, H, ui ? 640 : 2048) : im.bmp;
        ctx.drawImage(l.mask && masks.has(l.mask) ? maskedBmp(l, src, ui ? 1024 : 4096) : src, -w / 2, -h / 2, w, h);
        ctx.restore();
        if (ui && selected === l.id) {
          const px = W / canvas.clientWidth;
          ctx.save();
          ctx.translate(l.x * W, l.y * H); ctx.rotate(l.rot);
          ctx.strokeStyle = '#0a84ff'; ctx.lineWidth = 2 * px; ctx.setLineDash([6 * px, 4 * px]);
          ctx.strokeRect(-w / 2, -h / 2, w, h);
          ctx.restore();
          const [hx, hy] = handlePoint(l, im.w / im.h, W, H);
          if (tool === 'move') { ctx.beginPath(); ctx.arc(hx, hy, 12 * px, 0, Math.PI * 2); ctx.fillStyle = '#0a84ff'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * px; ctx.stroke(); }
        }
      }
      // (The brush: a ring as big as it is, where the finger is.)
      if (ui && cursor && tool !== 'move') {
        const px = W / canvas.clientWidth;
        ctx.save(); ctx.beginPath(); ctx.arc(cursor[0], cursor[1], (brush / 2) * px, 0, Math.PI * 2);
        ctx.lineWidth = 2 * px; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([4 * px, 4 * px]); ctx.strokeStyle = '#000'; ctx.stroke(); ctx.restore();
      }
    }
    ctx.restore();
  }

  /**
   * 🎨 Match color: the layer's image with the light and color of what's behind it (the background
   * photo under it, or the background color), by the layer's Match amount. Worked out at a modest size
   * and kept until the layer moves, resizes or the amount changes.
   */
  const matchCache = new Map();
  function matchedBmp(l, im, W, H, max) {
    const s = st();
    const key = `${max}|${l.src}|${l.match}|${s.base}|${s.bg}|${Math.round(l.x * 50)}|${Math.round(l.y * 50)}|${Math.round(l.scale * 50)}`;
    const hit = matchCache.get(`${l.id}|${max}`);
    if (hit?.key === key) return hit.canvas;
    // What's behind: the background as drawn, at a small size, under the layer (and a little around).
    const SW = 360; const SH = Math.max(1, Math.round(SW * (H / W)));
    const back = document.createElement('canvas'); back.width = SW; back.height = SH;
    const bx = back.getContext('2d', { willReadFrequently: true });
    bx.fillStyle = s.bg; bx.fillRect(0, 0, SW, SH);
    if (s.base && images.has(s.base)) { const b = images.get(s.base); const d = coverRect(b.w, b.h, { x: 0, y: 0, w: SW, h: SH }); bx.drawImage(b.bmp, d.dx, d.dy, d.dw, d.dh); }
    const lw = l.scale * SW; const lh = lw * (im.h / im.w); const r = Math.hypot(lw, lh) * 0.6;
    const x0 = Math.max(0, Math.floor(l.x * SW - r)); const y0 = Math.max(0, Math.floor(l.y * SH - r));
    const x1 = Math.min(SW, Math.ceil(l.x * SW + r)); const y1 = Math.min(SH, Math.ceil(l.y * SH + r));
    const target = x1 > x0 && y1 > y0 ? colorStats(bx.getImageData(x0, y0, x1 - x0, y1 - y0).data, x1 - x0, y1 - y0) : null;
    // The layer's image at up to `max` px (less on screen than for the saved collage), matched.
    const k = Math.min(1, max / Math.max(im.w, im.h)); const w = Math.max(1, Math.round(im.w * k)); const h = Math.max(1, Math.round(im.h * k));
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const ox = out.getContext('2d', { willReadFrequently: true }); ox.drawImage(im.bmp, 0, 0, w, h);
    if (target) ox.putImageData(new ImageData(matchColors(ox.getImageData(0, 0, w, h).data, w, h, target, l.match / 100), w, h), 0, 0);
    matchCache.set(`${l.id}|${max}`, { key, canvas: out });
    return out;
  }

  /**
   * The layer's image (`src`, as drawn) with its mask applied (what's erased made clear), at up to `max` px.
   * Kept until the mask, the image or the size changes (a stroke changes the mask's version).
   */
  const maskCache = new Map();
  function maskedBmp(l, src, max) {
    const m = masks.get(l.mask);
    const key = `${l.mask}|${m.version ?? 0}|${src.width}x${src.height}|${l.match ?? 0}`;
    const hit = maskCache.get(`${l.id}|${max}`);
    if (hit?.key === key) return hit.canvas;
    const k = Math.min(1, max / Math.max(src.width, src.height)); const w = Math.max(1, Math.round(src.width * k)); const h = Math.max(1, Math.round(src.height * k));
    const out = hit?.canvas?.width === w && hit.canvas.height === h ? hit.canvas : document.createElement('canvas');
    out.width = w; out.height = h;
    const x = out.getContext('2d'); x.clearRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    x.drawImage(src, 0, 0, w, h);
    x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high';
    x.drawImage(m.canvas, 0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
    maskCache.set(`${l.id}|${max}`, { key, canvas: out });
    return out;
  }

  /** A new mask for the layer, a copy of its current one (or all shown), at up to 1024 px. Its id. */
  function newMask(l) {
    const im = images.get(l.src); const k = Math.min(1, 1024 / Math.max(im.w, im.h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.w * k)); c.height = Math.max(1, Math.round(im.h * k));
    const x = c.getContext('2d');
    const old = l.mask && masks.get(l.mask);
    if (old) x.drawImage(old.canvas, 0, 0, c.width, c.height); else { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    const id = crypto.randomUUID(); masks.set(id, { canvas: c, blob: null, version: 0 });
    return id;
  }

  /** Where canvas point (px, py) falls on the layer's mask (its own pixels), or null off it. */
  function onMask(l, m, px, py, W, H) {
    const im = images.get(l.src); const w = l.scale * W; const h = w * (im.h / im.w);
    const dx = px - l.x * W; const dy = py - l.y * H;
    const c = Math.cos(-l.rot); const sn = Math.sin(-l.rot);
    let lx = dx * c - dy * sn; const ly = dx * sn + dy * c;
    if (l.flip) lx = -lx;
    return [((lx + w / 2) / w) * m.canvas.width, ((ly + h / 2) / h) * m.canvas.height, m.canvas.width / w];
  }

  /** A dab of the brush on the mask at canvas point p: 🧽 erases (clears), 🖌 restores; soft-edged by Softness. */
  function dab(l, m, p, W, H) {
    const [mx, my, k] = onMask(l, m, p[0], p[1], W, H);
    const r = Math.max(1, (brush / 2) * (W / canvas.clientWidth) * k);
    const x = m.canvas.getContext('2d');
    const g = x.createRadialGradient(mx, my, r * Math.max(0, 1 - soft / 100) * 0.999, mx, my, r);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over';
    x.fillStyle = g; x.beginPath(); x.arc(mx, my, r, 0, Math.PI * 2); x.fill();
    x.globalCompositeOperation = 'source-over';
    m.version = (m.version ?? 0) + 1; m.blob = null;
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function draw() {
    if (!canvas?.isConnected) return;
    const a = canvasAspect();
    const maxW = canvas.parentElement.clientWidth || 360;
    const maxH = Math.min(window.innerHeight * 0.55, 620);
    const cssW = Math.floor(Math.min(maxW, maxH * a)); const cssH = Math.floor(cssW / a);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`; canvas.style.height = `${cssH}px`;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    render(canvas.getContext('2d'), canvas.width, canvas.height, true);
  }

  // ---------- layout ----------

  function build() {
    canvas = el('canvas', { class: 'cl-canvas', 'aria-label': 'Collage' });
    panel = el('div', { class: 'ed-panel' });
    undoBtn = el('button', { class: 'icon-btn', 'aria-label': 'Undo', text: '↶', onclick: () => { if (history.undo()) changed(); } });
    redoBtn = el('button', { class: 'icon-btn', 'aria-label': 'Redo', text: '↷', onclick: () => { if (history.redo()) changed(); } });
    host.replaceChildren(
      el('div', { class: 'ed-top' },
        el('button', { class: 'icon-btn', 'aria-label': 'Start over', text: '✕', onclick: () => { if (window.confirm('Start a new collage? This one will be discarded.')) { history.reset(defaultState()); selected = null; idb.del(SAVE_KEY); changed(); } } }),
        el('div', { class: 'ed-top-mid' }, undoBtn, redoBtn),
        el('button', { class: 'btn primary small-btn', text: 'Done', onclick: openExport })),
      el('div', { class: 'segmented', role: 'tablist' }, ...[['grid', 'Grid'], ['free', 'Free / Superimpose']].map(([id, label]) => el('button', {
        class: `seg cl-mode${st().mode === id ? ' active' : ''}`, role: 'tab', 'aria-selected': String(st().mode === id), text: label, 'data-mode': id,
        onclick: () => { selected = null; commit({ ...st(), mode: id, aspect: id === 'free' && st().base ? 'base' : st().aspect === 'base' ? '1:1' : st().aspect }); },
      }))),
      el('div', { class: 'ed-stage cl-stage' }, canvas), panel, picker);
    bindPointer();
    changed();
  }

  function chipRow(items, active, onPick) {
    return el('div', { class: 'chips' }, ...items.map(([id, label]) => el('button', { class: `chip${active === id ? ' active' : ''}`, text: label, onclick: () => onPick(id) })));
  }

  function slider(label, min, max, value, onInput, onChange) {
    const r = el('input', { type: 'range', min: String(min), max: String(max), value: String(value), 'aria-label': label });
    let before = null;
    r.addEventListener('input', () => { before ??= st(); onInput(Number(r.value)); });
    r.addEventListener('change', () => { const next = st(); if (before) history.replace(before); before = null; onChange?.(next); commit(next); });
    return el('label', { class: 'field' }, el('span', { text: label }), el('span', { class: 'range-row' }, r));
  }

  function renderPanel() {
    for (const b of host.querySelectorAll('.cl-mode')) b.classList.toggle('active', b.dataset.mode === st().mode);
    const s = st();
    const common = [
      el('strong', { class: 'small', text: 'Shape' }),
      chipRow([...(s.mode === 'free' && s.base ? [['base', 'Photo']] : []), ...Object.keys(ASPECTS).map((k) => [k, k])], s.aspect, (id) => commit({ ...st(), aspect: id })),
      el('div', { class: 'swatches' }, ...BACKGROUNDS.map((c) => el('button', {
        class: `swatch${s.bg === c ? ' active' : ''}`, style: { background: c }, 'aria-label': `Background ${c}`, onclick: () => commit({ ...st(), bg: c }),
      }))),
    ];
    if (s.mode === 'grid') {
      const cell = selected != null ? s.cells[selected] : null;
      panel.replaceChildren(...[
        chipRow(Object.entries(LAYOUTS).map(([id, l]) => [id, l.label]), s.layout, (id) => { selected = null; commit({ ...st(), layout: id }); }),
        el('div', { class: 'row wrap' },
          el('button', { class: 'btn small-btn primary', text: 'Add photos', onclick: () => pick({ kind: 'cell', index: firstEmpty() }, true) }),
          cell?.src ? el('button', { class: 'btn small-btn', text: 'Replace', onclick: () => pick({ kind: 'cell', index: selected }) }) : null,
          cell?.src ? el('button', { class: 'btn small-btn ghost', text: 'Remove', onclick: () => { const cells = [...st().cells]; cells[selected] = null; commit({ ...st(), cells }); } }) : null),
        cell?.src ? slider('Zoom', 100, 400, Math.round(cell.zoom * 100), (v) => { const cells = [...st().cells]; cells[selected] = { ...cells[selected], zoom: v / 100 }; live({ ...st(), cells }); }) : null,
        el('p', { class: 'muted small', text: cell?.src ? 'Drag the photo to position it in its frame. Hold it, then drag, to move it to another frame.' : 'Tap a frame to add a photo.' }),
        slider('Spacing', 0, 60, s.gap, (v) => live({ ...st(), gap: v })),
        slider('Rounded corners', 0, 80, s.radius, (v) => live({ ...st(), radius: v })),
        ...common,
      ].filter(Boolean));
    } else {
      const layer = s.layers.find((l) => l.id === selected);
      const idx = s.layers.indexOf(layer);
      const upd = (patch, how = commit) => how({ ...st(), layers: st().layers.map((l) => (l.id === selected ? { ...l, ...patch } : l)) });
      panel.replaceChildren(...[
        el('div', { class: 'row wrap' },
          el('button', { class: 'btn small-btn', text: s.base ? 'Change background photo' : 'Background photo', onclick: () => pick({ kind: 'base' }) }),
          s.base ? el('button', { class: 'btn small-btn ghost', text: 'Remove background', onclick: () => commit({ ...st(), base: null, aspect: st().aspect === 'base' ? '1:1' : st().aspect }) }) : null),
        el('div', { class: 'row wrap' },
          el('button', { class: 'btn small-btn primary', text: '+ Photo', onclick: () => pick({ kind: 'layer' }, true) })),
        layer ? el('div', { class: 'row wrap' },
          el('button', { class: 'btn small-btn', text: '⇋ Flip', onclick: () => upd({ flip: !layer.flip }) }),
          el('button', { class: 'btn small-btn', text: 'Forward', disabled: idx === s.layers.length - 1, onclick: () => { const L = [...st().layers]; [L[idx], L[idx + 1]] = [L[idx + 1], L[idx]]; commit({ ...st(), layers: L }); } }),
          el('button', { class: 'btn small-btn', text: 'Backward', disabled: idx === 0, onclick: () => { const L = [...st().layers]; [L[idx], L[idx - 1]] = [L[idx - 1], L[idx]]; commit({ ...st(), layers: L }); } }),
          el('button', { class: 'btn small-btn', text: 'Duplicate', onclick: () => { const copy = { ...layer, id: crypto.randomUUID(), x: layer.x + 0.04, y: layer.y + 0.04 }; selected = copy.id; commit({ ...st(), layers: [...st().layers, copy] }); } }),
          el('button', { class: 'btn small-btn ghost', text: 'Delete', onclick: () => { selected = null; commit({ ...st(), layers: st().layers.filter((l) => l.id !== layer.id) }); } })) : null,
        // (What a finger does on the selected layer: move it, or erase / restore parts of it.)
        layer ? chipRow([['move', '✋ Move'], ['erase', '🧽 Erase'], ['restore', '🖌 Restore']], tool, (id) => { tool = id; renderPanel(); draw(); }) : null,
        layer && tool !== 'move' ? slider('Brush size', 6, 160, brush, (v) => { brush = v; cursor = [canvas.width / 2, canvas.height / 2]; draw(); }, () => { cursor = null; }) : null,
        layer && tool !== 'move' ? slider('Softness', 0, 100, soft, (v) => { soft = v; }) : null,
        layer && tool !== 'move' && layer.mask ? el('div', { class: 'row wrap' }, el('button', { class: 'btn small-btn ghost', text: '↺ Restore all of it', onclick: () => upd({ mask: null }) })) : null,
        layer ? slider('Opacity', 10, 100, Math.round(layer.opacity * 100), (v) => upd({ opacity: v / 100 }, live)) : null,
        layer ? slider('🎨 Match color (to what\'s behind it)', 0, 100, Math.round(layer.match ?? 0), (v) => upd({ match: v }, live)) : null,
        el('p', { class: 'muted small', text: hint || (layer
          ? tool === 'erase' ? 'Brush over the layer to erase it there: what\'s under it shows. 🖌 Restore brings it back.'
            : tool === 'restore' ? 'Brush over what was erased to bring it back.'
              : 'Drag to move. Two fingers (or the blue dot) resize and rotate.'
          : s.layers.length ? 'Tap a layer to select it.' : 'Choose a background photo, then add photos on top.') }),
        s.layers.length ? layersList(s) : null,
        ...common,
      ].filter(Boolean));
    }
  }

  /** The layers, top first, then the background: tap one to select it, 👁 to hide or show it, ↑ ↓ to move it. */
  function layersList(s) {
    const thumb = (im, l) => {
      const c = el('canvas', { class: 'cl-layer-thumb checker', width: '40', height: '40' }); if (!im) return c;
      const x = c.getContext('2d'); const k = Math.min(40 / im.w, 40 / im.h); const w = im.w * k; const h = im.h * k;
      const src = l?.mask && masks.has(l.mask) ? maskedBmp(l, im.bmp, 256) : im.bmp;
      x.drawImage(src, (40 - w) / 2, (40 - h) / 2, w, h); return c;
    };
    const rows = [...s.layers].map((l, i) => ({ l, i })).reverse().map(({ l, i }) => el('div', { class: `cl-layer${selected === l.id ? ' active' : ''}${l.hidden ? ' off' : ''}`, 'data-layer': String(i) },
      el('button', { type: 'button', class: 'cl-layer-pick', 'aria-label': `Select layer ${i + 1}`, onclick: () => { selected = l.id; renderPanel(); draw(); } },
        thumb(images.get(l.src), l), el('span', { class: 'small', text: `Layer ${i + 1}${l.mask ? ' · erased in places' : ''}` })),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': l.hidden ? `Show layer ${i + 1}` : `Hide layer ${i + 1}`, 'aria-pressed': String(!l.hidden), text: l.hidden ? '🚫' : '👁', onclick: () => commit({ ...st(), layers: st().layers.map((x) => (x.id === l.id ? { ...x, hidden: !x.hidden } : x)) }) }),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move layer ${i + 1} up`, text: '↑', disabled: i === s.layers.length - 1, onclick: () => { const L = [...st().layers]; [L[i], L[i + 1]] = [L[i + 1], L[i]]; commit({ ...st(), layers: L }); } }),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move layer ${i + 1} down`, text: '↓', disabled: i === 0, onclick: () => { const L = [...st().layers]; [L[i], L[i - 1]] = [L[i - 1], L[i]]; commit({ ...st(), layers: L }); } })));
    const bg = el('div', { class: 'cl-layer cl-layer-bg' },
      el('span', { class: 'cl-layer-pick' }, thumb(s.base ? images.get(s.base) : null), el('span', { class: 'small muted', text: s.base ? 'Background photo' : 'Background color' })));
    return el('div', { class: 'cl-layers', role: 'list', 'aria-label': 'Layers' }, el('strong', { class: 'small', text: 'Layers' }), ...rows, bg);
  }

  function firstEmpty() {
    const n = LAYOUTS[st().layout].cells.length;
    for (let i = 0; i < n; i++) if (!st().cells[i]?.src) return i;
    return 0;
  }

  // ---------- touch ----------

  function bindPointer() {
    const pts = new Map();
    let g = null; // gesture
    const at = (e) => { const r = canvas.getBoundingClientRect(); const k = canvas.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };

    canvas.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, at(e));
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      const s = st(); const W = canvas.width; const H = canvas.height; const p = at(e);
      if (pts.size === 2) {
        // Two fingers: pinch the selected layer (free) or zoom the selected cell (grid).
        const [a, b] = [...pts.values()];
        if (s.mode === 'free' && selected && tool === 'move') { const l = s.layers.find((x) => x.id === selected); if (l) g = { kind: 'pinch', a, b, start: l, before: g?.before ?? s }; }
        else if (s.mode === 'grid' && selected != null && s.cells[selected]?.src) g = { kind: 'zoom', a, b, start: s.cells[selected], before: g?.before ?? s };
        return;
      }
      if (s.mode === 'grid') {
        const rects = cellRects(s.layout, W, H, s.gap * (W / 1000));
        const i = rects.findIndex((r) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h);
        if (i < 0) return;
        if (!s.cells[i]?.src) { selected = i; renderPanel(); draw(); g = { kind: 'tapEmpty', index: i, p }; return; }
        selected = i; renderPanel(); draw();
        g = { kind: 'pan', index: i, p, rect: rects[i], start: s.cells[i], before: s, rects };
        // Hold still for a moment, then drag: the photo moves to another frame (swapping with it).
        const hold = g;
        hold.timer = setTimeout(() => {
          if (g !== hold) return;
          live(hold.before);
          g = { kind: 'swap', index: i, p, to: i, rects, before: s };
          swapHint = { from: i, to: i, p };
          canvas.classList.add('cl-holding');
          navigator.vibrate?.(15);
          draw();
        }, 450);
      } else if (tool !== 'move' && s.layers.some((l) => l.id === selected)) {
        // A stroke of the brush on the selected layer: a new mask for it (the old kept for undo).
        const l = s.layers.find((x) => x.id === selected);
        const id = newMask(l);
        live({ ...s, layers: s.layers.map((x) => (x.id === l.id ? { ...x, mask: id } : x)) });
        const m = masks.get(id); cursor = p;
        dab({ ...l, mask: id }, m, p, W, H); draw();
        g = { kind: 'brush', id: l.id, mask: id, last: p, before: s };
      } else {
        const px = W / canvas.clientWidth;
        const cur = s.layers.find((l) => l.id === selected);
        if (cur) {
          const im = images.get(cur.src);
          const [hx, hy] = handlePoint(cur, im.w / im.h, W, H);
          if (Math.hypot(p[0] - hx, p[1] - hy) < 26 * px) { g = { kind: 'handle', id: cur.id, before: s }; return; }
        }
        const hit = [...s.layers].reverse().find((l) => { const im = images.get(l.src); return im && layerHit(l, im.w / im.h, W, H, p[0], p[1], 6 * px); });
        selected = hit?.id ?? null;
        renderPanel(); draw();
        if (hit) g = { kind: 'move', id: hit.id, p, start: hit, before: s };
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, at(e));
      if (!g) return;
      const s = st(); const W = canvas.width; const H = canvas.height; const p = at(e);
      if (g.kind === 'pan' && g.timer && Math.hypot(p[0] - g.p[0], p[1] - g.p[1]) > 6 * (canvas.width / canvas.clientWidth)) { clearTimeout(g.timer); g.timer = 0; }
      if (g.kind === 'brush') {
        // (Dabs along the way, a third of the brush apart: a smooth stroke, not dots.)
        const l = s.layers.find((x) => x.id === g.id); const m = masks.get(g.mask); if (!l || !m) return;
        const step = Math.max(1, (brush / 3) * (W / canvas.clientWidth));
        const d = Math.hypot(p[0] - g.last[0], p[1] - g.last[1]); const n = Math.max(1, Math.ceil(d / step));
        for (let k = 1; k <= n; k++) dab(l, m, [g.last[0] + ((p[0] - g.last[0]) * k) / n, g.last[1] + ((p[1] - g.last[1]) * k) / n], W, H);
        g.last = p; cursor = p; draw();
        return;
      }
      if (g.kind === 'swap') {
        const to = g.rects.findIndex((r) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h);
        g.to = to < 0 ? g.index : to;
        swapHint = { from: g.index, to: g.to, p };
        draw();
        return;
      }
      if (g.kind === 'pan') {
        const im = images.get(g.start.src);
        const o = panBy(im.w, im.h, g.rect, g.start.zoom, g.start.ox, g.start.oy, p[0] - g.p[0], p[1] - g.p[1]);
        const cells = [...s.cells]; cells[g.index] = { ...g.start, ...o };
        live({ ...s, cells });
      } else if (g.kind === 'move') {
        const layers = s.layers.map((l) => (l.id === g.id ? { ...g.start, x: g.start.x + (p[0] - g.p[0]) / W, y: g.start.y + (p[1] - g.p[1]) / H } : l));
        live({ ...s, layers });
      } else if (g.kind === 'handle') {
        const l = s.layers.find((x) => x.id === g.id); const im = images.get(l.src);
        const t = dragHandle(l, im.w / im.h, W, H, p[0], p[1]);
        live({ ...s, layers: s.layers.map((x) => (x.id === g.id ? { ...x, ...t } : x)) });
      } else if ((g.kind === 'pinch' || g.kind === 'zoom') && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const t = pinchTransform(g.a, g.b, a, b);
        if (g.kind === 'pinch') {
          const l = g.start;
          const next = { ...l, scale: Math.max(0.03, l.scale * t.scale), rot: l.rot + t.rot, x: l.x + (t.mid[0] - t.mid0[0]) / W, y: l.y + (t.mid[1] - t.mid0[1]) / H };
          live({ ...s, layers: s.layers.map((x) => (x.id === l.id ? next : x)) });
        } else {
          const cells = [...s.cells]; cells[selected] = { ...g.start, zoom: Math.min(4, Math.max(1, g.start.zoom * t.scale)) };
          live({ ...s, cells });
        }
      }
    });

    const end = (e) => {
      pts.delete(e.pointerId);
      if (!g || pts.size) return;
      clearTimeout(g.timer);
      if (g.kind === 'swap') {
        swapHint = null; canvas.classList.remove('cl-holding');
        if (g.to !== g.index) {
          const cells = [...st().cells]; [cells[g.index], cells[g.to]] = [cells[g.to] ?? null, cells[g.index]];
          selected = g.to;
          commit({ ...st(), cells });
        } else draw();
      } else if (g.kind === 'tapEmpty') pick({ kind: 'cell', index: g.index }, true);
      else if (g.kind === 'brush') { cursor = null; const next = st(); history.replace(g.before); hint = ''; commit(next); }
      else if (g.before) { const next = st(); history.replace(g.before); commit(next); }
      g = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  // ---------- export ----------

  function exportCanvas(longEdge) {
    const a = canvasAspect();
    let W = a >= 1 ? longEdge : Math.round(longEdge * a);
    let H = a >= 1 ? Math.round(longEdge / a) : longEdge;
    if (W * H > MAX_CANVAS_PIXELS) { const k = Math.sqrt(MAX_CANVAS_PIXELS / (W * H)); W = Math.floor(W * k); H = Math.floor(H * k); }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    render(c.getContext('2d'), W, H, false);
    return c;
  }

  function openExport() {
    const prefs = { size: 2048, type: 'image/jpeg', ...store.json('cc.collage.export', {}) };
    const status = el('p', { class: 'muted small', text: 'Preparing…' });
    const shareBtn = el('button', { class: 'btn primary', text: 'Share', disabled: true });
    const saveBtn = el('button', { class: 'btn', text: 'Save', disabled: true });
    const editBtn = onEdit ? el('button', { class: 'btn ghost', text: 'Edit in Photo', disabled: true }) : null;
    const sizeSel = el('select', {}, ...[[1080, '1080 px'], [2048, '2048 px'], [3000, '3000 px'], [4096, '4096 px']].map(([v, l]) => el('option', { value: String(v), text: l, selected: v === prefs.size })));
    const typeSel = el('select', {}, ...[['image/jpeg', 'JPEG'], ['image/png', 'PNG']].map(([v, l]) => el('option', { value: v, text: l, selected: v === prefs.type })));
    const dlg = el('dialog', { class: 'ed-dialog' }, el('div', { class: 'sheet' },
      el('h2', { text: 'Save collage' }),
      el('label', { class: 'field' }, el('span', { text: 'Size (long edge)' }), sizeSel),
      el('label', { class: 'field' }, el('span', { text: 'Format' }), typeSel),
      status,
      el('div', { class: 'row wrap end' }, el('button', { class: 'btn ghost', text: 'Close', onclick: () => dlg.close() }), editBtn, saveBtn, shareBtn)));
    const make = async () => {
      shareBtn.disabled = saveBtn.disabled = true; if (editBtn) editBtn.disabled = true;
      store.set('cc.collage.export', JSON.stringify(prefs));
      const c = exportCanvas(prefs.size);
      const blob = await encodeCanvas(c, prefs.type, 0.92);
      const name = `Collage ${new Date().toISOString().slice(0, 10)}.${prefs.type === 'image/png' ? 'png' : 'jpg'}`;
      const f = new File([blob], name, { type: blob.type });
      status.textContent = `${name} · ${c.width}×${c.height} · ${formatBytes(blob.size)}`;
      saveBtn.disabled = false; saveBtn.onclick = () => downloadBlob(blob, name);
      shareBtn.hidden = !canShareFiles([f]); shareBtn.disabled = false; shareBtn.onclick = () => shareFiles([f], name).catch(() => {});
      if (editBtn) { editBtn.disabled = false; editBtn.onclick = () => { dlg.close(); onEdit(f); }; }
    };
    sizeSel.addEventListener('change', () => { prefs.size = Number(sizeSel.value); make(); });
    typeSel.addEventListener('change', () => { prefs.type = typeSel.value; make(); });
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    make().catch((err) => { status.textContent = `Could not export: ${err.message}`; });
  }

  // ---------- start ----------

  window.addEventListener('resize', draw);
  build();
  const ready = idb.get(SAVE_KEY).then(async (saved) => {
    if (!saved?.state) { loaded = true; return; }
    for (const { id, blob } of saved.images ?? []) {
      try {
        const bitmap = await decodeImage(blob, await sniffType(blob));
        const fit = fitSize(bitmap.width, bitmap.height, IMAGE_MAX);
        const bmp = drawToCanvas(bitmap, fit.width, fit.height, null);
        images.set(id, { blob, bmp, w: bmp.width, h: bmp.height });
      } catch { /* skip unreadable */ }
    }
    for (const { id, data } of saved.masks ?? []) {
      try {
        const c = document.createElement('canvas'); c.width = data.w; c.height = data.h;
        const img = new ImageData(data.w, data.h); for (let i = 0; i < data.a.length; i++) { img.data[i * 4] = 255; img.data[i * 4 + 1] = 255; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = data.a[i]; }
        c.getContext('2d').putImageData(img, 0, 0); masks.set(id, { canvas: c, blob: data, version: 0 });
      } catch { /* skip unreadable */ }
    }
    history.reset({ ...defaultState(), ...saved.state });
    loaded = true;
    changed();
  }).catch(() => { loaded = true; });
  const addLayerFile = async (blob) => { await ready; placeImages([await addImage(blob)], { kind: 'layer' }); };
  if (initialFile) addLayerFile(initialFile);

  const unmount = () => { window.removeEventListener('resize', draw); clearTimeout(saveTimer); persist(); };
  unmount.openFile = (blob) => { addLayerFile(blob); return true; };
  /** A photo from the editor: into the first empty frame of the grid (more frames if they're all full). */
  unmount.placeInGrid = async (blob) => {
    await ready;
    const id = await addImage(blob);
    let s = st();
    if (s.mode !== 'grid') s = { ...s, mode: 'grid', aspect: s.aspect === 'base' ? '1:1' : s.aspect };
    const n = LAYOUTS[s.layout].cells.length;
    let i = [...Array(n).keys()].find((k) => !s.cells[k]?.src);
    if (i === undefined) {
      // All frames full: the next layout with more of them, if there is one.
      const bigger = Object.keys(LAYOUTS).find((k) => LAYOUTS[k].cells.length > n);
      if (bigger) { s = { ...s, layout: bigger }; i = n; } else i = n - 1;
    }
    const cells = [...s.cells]; cells[i] = { src: id, zoom: 1, ox: 0, oy: 0 };
    selected = i;
    commit({ ...s, cells });
  };
  /**
   * 🖼 Overlay image, from Edit: the photo being edited at the bottom (the background, its shape the
   * collage's), then an image to lay over it (the file picker opens; + Photo does the same).
   */
  unmount.overlayOn = async (blob) => {
    await ready;
    // (A collage in progress: asked first, it's replaced; Undo brings it back.)
    const busy = st().mode === 'free' ? st().layers.length > 0 || !!st().base : st().cells.some((c) => c?.src);
    if (busy && !window.confirm('Start an overlay with this photo? The collage in progress is replaced (Undo brings it back).')) return;
    const id = await addImage(blob);
    selected = null; tool = 'move';
    hint = 'Now add the image to lay over it: + Photo. Then 🧽 Erase parts of it to show the photo under it.';
    commit({ ...st(), mode: 'free', base: id, aspect: 'base', layers: [] });
    try { pick({ kind: 'layer' }); } catch { /* the button does it */ }
  };
  unmount.show = () => draw();
  return unmount;
}
