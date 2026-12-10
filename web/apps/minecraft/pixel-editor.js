// Build from scratch: a texture drawn a pixel at a time on a grid the size of the real thing (16 × 16 for a block or
// an item, as the game's own; 32 × 32 if you like; a painting 16 a block). The photo editor's markup tools, made for
// pixels: Pen, Line, Box, Oval (outlined or filled), Fill, Eraser and Pick (a colour off the grid), the dye colours
// or any colour, mirror left ↔ right, undo and redo, and Mojang's own texture to start from. A block shows tiled
// beside it (how it looks side by side). pixel-core.js has the rules.
import { css, el } from '../../lib/dom.js';
import { icon } from '../../lib/icon.js';
import { rgba, hexOf, blank, copy, inside, get, line, box, oval, mirrored, paint, fill, colorsIn, PALETTE } from './pixel-core.js';

const TOOLS = [['pen', '✎', 'Pen'], ['line', '╱', 'Line'], ['rect', '▭', 'Box'], ['ellipse', '◯', 'Oval'], ['fill', '🪣', 'Fill'], ['eraser', '⌫', 'Eraser'], ['pick', '💧', 'Pick colour']];
const CLEAR = [0, 0, 0, 0];

/** A picture (a canvas or bitmap) as the grid's cells, `w` × `h` (scaled cell for cell, no blur). */
function cellsOf(src, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0, w, h); const d = g.getImageData(0, 0, w, h);
  return { width: w, height: h, data: new Uint8ClampedArray(d.data) };
}
const canvasOf = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0); return c; };

/**
 * The grid, full screen. { title, width, height (cells), start (a picture to begin with, or null), base (() → Mojang's
 * texture as a canvas, for "Start from Mojang's"), sizes ([16, 32] to offer a choice; a block's or item's), tiled }
 * → a promise of { blob (PNG), width, height }, or null if cancelled.
 */
export async function drawPixels({ title = 'Draw it', width = 16, height = 16, start = null, base = null, sizes = null, tiled = false } = {}) {
  await css(new URL('./pixel-editor.css', import.meta.url));
  let img = start ? cellsOf(start, width, height) : blank(width, height);
  let tool = 'pen'; let color = '#5e7c16'; let filled = false; let mirror = false; let note = '';
  const undo = []; const redo = []; let drag = null; let ghost = null;
  const remember = () => { undo.push(copy(img)); if (undo.length > 60) undo.shift(); redo.length = 0; };

  return new Promise((resolve) => {
    const grid = el('canvas', { class: 'px-grid', role: 'img', 'aria-label': `The grid: ${width} × ${height} pixels` });
    const tile = tiled ? el('canvas', { class: 'px-tile', width: 1, height: 1, role: 'img', 'aria-label': 'Tiled: how it looks side by side' }) : null;
    const tools = el('div', { class: 'px-tools', role: 'toolbar', 'aria-label': 'Tools' });
    const colors = el('div', { class: 'px-colors swatches' });
    const extras = el('div', { class: 'px-extras' });
    const status = el('p', { class: 'small muted px-note', 'aria-live': 'polite' });
    const finish = async (keep) => {
      if (!keep) { close(); resolve(null); return; }
      const c = canvasOf(img); const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      close(); resolve(blob ? { blob, width: img.width, height: img.height } : null);
    };
    const sheet = el('div', { class: 'px', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('div', { class: 'px-bar' }, el('button', { type: 'button', class: 'px-cancel', text: 'Cancel', onclick: () => finish(false) }), el('strong', { text: title }), el('button', { type: 'button', class: 'px-done', text: 'Done', onclick: () => finish(true) })),
      el('div', { class: 'px-stage' }, grid, tile), tools, colors, extras, status);
    const onKey = (e) => { if (e.key === 'Escape') finish(false); else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? doRedo : doUndo)(); } };
    const onResize = () => drawGrid();
    // (Going elsewhere in the app, Back included, closes it as Cancel would: it never stays over another page.)
    const onLeave = () => finish(false);
    const close = () => { sheet.remove(); document.body.classList.remove('px-open'); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); window.removeEventListener('hashchange', onLeave); };

    // (The grid drawn at the size it's shown: a checkerboard where it's see-through, a line between cells.)
    let cell = 16;
    function drawGrid() {
      const stage = grid.parentElement?.getBoundingClientRect(); const room = Math.max(160, Math.min((stage?.width || 360) - (tile ? 108 : 16), window.innerHeight * 0.5));
      cell = Math.max(4, Math.floor(room / Math.max(img.width, img.height)));
      const W = cell * img.width; const H = cell * img.height; const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
      grid.width = Math.round(W * dpr); grid.height = Math.round(H * dpr); grid.style.width = `${W}px`; grid.style.height = `${H}px`;
      const g = grid.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const shown = ghost ? copy(img) : img; if (ghost) paint(shown, ghost.cells, ghost.color);
      for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
        const [r, gg, b, a] = get(shown, x, y);
        g.fillStyle = (x + y) % 2 ? '#d9d9d9' : '#f4f4f4'; g.fillRect(x * cell, y * cell, cell, cell);
        if (a) { g.fillStyle = `rgb(${r} ${gg} ${b} / ${a / 255})`; g.fillRect(x * cell, y * cell, cell, cell); }
      }
      if (cell >= 6) {
        g.strokeStyle = 'rgb(0 0 0 / .14)'; g.lineWidth = 1 / dpr; g.beginPath();
        for (let x = 1; x < img.width; x++) { g.moveTo(x * cell, 0); g.lineTo(x * cell, H); }
        for (let y = 1; y < img.height; y++) { g.moveTo(0, y * cell); g.lineTo(W, y * cell); }
        g.stroke();
        // (Every eighth line darker, and the middle when mirroring: easier to count.)
        g.strokeStyle = 'rgb(0 0 0 / .32)'; g.beginPath();
        for (let x = 8; x < img.width; x += 8) { g.moveTo(x * cell, 0); g.lineTo(x * cell, H); }
        for (let y = 8; y < img.height; y += 8) { g.moveTo(0, y * cell); g.lineTo(W, y * cell); }
        g.stroke();
      }
      if (mirror) { g.strokeStyle = '#e8590c'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); }
      if (tile) {
        const k = Math.max(1, Math.floor(96 / (img.width * 3))); const tw = img.width * 3 * k; tile.width = tw; tile.height = tw; tile.style.width = tile.style.height = `${tw}px`;
        const t = tile.getContext('2d'); t.imageSmoothingEnabled = false; const src = canvasOf(shown);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) t.drawImage(src, i * img.width * k, j * img.height * k, img.width * k, img.height * k);
      }
    }
    const at = (e) => { const r = grid.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / (r.width / img.width)), Math.floor((e.clientY - r.top) / (r.height / img.height))]; };
    const ink = () => (tool === 'eraser' ? CLEAR : rgba(color));
    const withMirror = (cells) => (mirror ? mirrored(cells, img.width) : cells);
    const shapeCells = (a, b) => (tool === 'line' ? line(a[0], a[1], b[0], b[1]) : tool === 'rect' ? box(a[0], a[1], b[0], b[1], filled) : oval(a[0], a[1], b[0], b[1], filled));

    grid.addEventListener('pointerdown', (e) => {
      const p = at(e); if (!inside(img, p[0], p[1])) return; e.preventDefault(); grid.setPointerCapture?.(e.pointerId);
      if (tool === 'pick') { const h = hexOf(get(img, p[0], p[1])); if (h) { color = h; note = `Picked ${h}.`; } else note = 'That pixel is see-through: nothing to pick.'; tool = 'pen'; drawAll(); return; }
      remember();
      if (tool === 'fill') { const n = withMirror([p]).reduce((s, q) => s + fill(img, q[0], q[1], ink()), 0); if (!n) undo.pop(); drawGrid(); return; }
      if (tool === 'pen' || tool === 'eraser') { paint(img, withMirror([p]), ink()); drag = { last: p }; drawGrid(); return; }
      drag = { from: p }; ghost = { cells: withMirror(shapeCells(p, p)), color: ink() }; drawGrid();
    });
    grid.addEventListener('pointermove', (e) => {
      if (!drag) return; const p = at(e);
      if (drag.last) { if (p[0] === drag.last[0] && p[1] === drag.last[1]) return; paint(img, withMirror(line(drag.last[0], drag.last[1], p[0], p[1])), ink()); drag.last = p; drawGrid(); return; }
      ghost = { cells: withMirror(shapeCells(drag.from, p)), color: ink() }; drawGrid();
    });
    const up = () => { if (!drag) return; if (ghost) { paint(img, ghost.cells, ghost.color); ghost = null; } drag = null; drawGrid(); drawColors(); };
    grid.addEventListener('pointerup', up); grid.addEventListener('pointercancel', up); grid.addEventListener('lostpointercapture', up);

    function doUndo() { if (!undo.length) return; redo.push(copy(img)); img = undo.pop(); drawAll(); }
    function doRedo() { if (!redo.length) return; undo.push(copy(img)); img = redo.pop(); drawAll(); }
    function drawTools() {
      tools.replaceChildren(...TOOLS.map(([id, glyph, label]) => el('button', { type: 'button', class: `px-tool${tool === id ? ' active' : ''}`, 'aria-pressed': String(tool === id), 'aria-label': label, title: label, onclick: () => { tool = id; note = id === 'pick' ? 'Tap a pixel to use its colour.' : ''; drawAll(); } }, el('span', { 'aria-hidden': 'true', text: glyph }), el('span', { class: 'px-tlabel', text: label.split(' ')[0] }))));
    }
    function drawColors() {
      const used = colorsIn(img, 8).filter((h) => !PALETTE.includes(h));
      const custom = el('input', { type: 'color', value: color, 'aria-label': 'Any colour', class: 'swatch-custom', oninput: (e) => { color = e.target.value; if (tool === 'eraser' || tool === 'pick') tool = 'pen'; drawTools(); drawSwatchMarks(); } });
      const sw = (c, used2 = false) => el('button', { type: 'button', class: `swatch${color === c ? ' active' : ''}${used2 ? ' px-used' : ''}`, style: { background: c }, 'aria-label': `Colour ${c}${used2 ? ' (in your drawing)' : ''}`, 'data-c': c, onclick: () => { color = c; if (tool === 'eraser' || tool === 'pick') tool = 'pen'; drawTools(); drawSwatchMarks(); } });
      colors.replaceChildren(...PALETTE.map((c) => sw(c)), ...used.map((c) => sw(c, true)), custom);
    }
    const drawSwatchMarks = () => { for (const b of colors.querySelectorAll('.swatch')) b.classList.toggle('active', b.dataset.c === color); };
    function drawExtras() {
      const chk = (label, on, set) => el('label', { class: 'px-check' }, el('input', { type: 'checkbox', checked: on ? true : null, 'aria-label': label, onchange: (e) => { set(e.target.checked); drawAll(); } }), ` ${label}`);
      const row = (...kids) => el('div', { class: 'px-row' }, ...kids);
      extras.replaceChildren(
        row(el('button', { type: 'button', class: 'btn small-btn', disabled: !undo.length, onclick: doUndo }, icon('undo-2', { size: 14 }), ' Undo'),
          el('button', { type: 'button', class: 'btn small-btn', disabled: !redo.length, onclick: doRedo }, icon('redo-2', { size: 14 }), ' Redo'),
          el('button', { type: 'button', class: 'btn small-btn ghost', onclick: () => { remember(); img = blank(img.width, img.height); note = 'Cleared (Undo brings it back).'; drawAll(); } }, 'Clear')),
        row(chk('Filled shapes', filled, (v) => { filled = v; }), chk('Mirror', mirror, (v) => { mirror = v; })),
        row(sizes ? el('label', { class: 'px-size' }, el('span', { text: 'Grid' }), el('select', { 'aria-label': 'Grid size', onchange: (e) => { const n = Number(e.target.value); remember(); img = cellsOf(canvasOf(img), n, n); note = `Now ${n} × ${n}.`; drawAll(); } }, sizes.map((n) => el('option', { value: String(n), selected: img.width === n }, `${n} × ${n}${n === 16 ? ' (the game\'s own)' : ''}`)))) : null,
        base ? el('button', { type: 'button', class: 'btn small-btn', onclick: async () => {
          note = 'Getting Mojang\'s…'; drawStatus();
          try { const b = await base(); remember(); img = cellsOf(b, img.width, img.height); note = 'Mojang\'s texture, to change as you like.'; } catch { note = navigator.onLine === false ? 'You\'re offline: Mojang\'s texture needs a connection the first time.' : 'Couldn\'t get Mojang\'s texture.'; }
          drawAll();
        } }, 'Start from Mojang\'s') : null));
    }
    const drawStatus = () => { status.textContent = note || `${img.width} × ${img.height} · ${{ pen: 'Tap or drag to draw', line: 'Drag from one end to the other', rect: 'Drag from corner to corner', ellipse: 'Drag across the oval\'s box', fill: 'Tap an area to fill it', eraser: 'Tap or drag to make see-through', pick: 'Tap a pixel to use its colour' }[tool]}.`; };
    function drawAll() { drawTools(); drawColors(); drawExtras(); drawGrid(); drawStatus(); note = ''; }

    document.body.append(sheet); document.body.classList.add('px-open');
    document.addEventListener('keydown', onKey); window.addEventListener('resize', onResize); window.addEventListener('hashchange', onLeave);
    drawAll();
  });
}
