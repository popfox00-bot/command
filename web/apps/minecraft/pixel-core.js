// Build from scratch: the pixel grid's rules, apart from the screen. A picture is { width, height, data } (RGBA, one
// cell a pixel, as ImageData); the tools work out which cells a stroke or a shape covers (a line, a box, an oval,
// filled or not, mirrored if asked) and paint them, fill a same-coloured area, or read a cell's colour.

/** '#rrggbb' → [r, g, b, 255]; null (or 'transparent') → [0, 0, 0, 0]. */
export function rgba(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ''));
  if (!m) return [0, 0, 0, 0];
  const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}
/** [r, g, b, a] → '#rrggbb' (null when see-through). */
export const hexOf = ([r, g, b, a]) => (a < 8 ? null : `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`);

export const blank = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
export const copy = (img) => ({ width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) });
export const inside = (img, x, y) => x >= 0 && y >= 0 && x < img.width && y < img.height;
export const get = (img, x, y) => { const i = (y * img.width + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];

/** The cells from (x0, y0) to (x1, y1), each touching the last (Bresenham). → [[x, y]]. */
export function line(x0, y0, x1, y1) {
  const out = []; const dx = Math.abs(x1 - x0); const dy = -Math.abs(y1 - y0); const sx = x0 < x1 ? 1 : -1; const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy; let x = x0; let y = y0;
  for (;;) { out.push([x, y]); if (x === x1 && y === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; } }
  return out;
}
/** A box with corners (x0, y0) and (x1, y1): its edge, or all of it. → [[x, y]]. */
export function box(x0, y0, x1, y1, filled = false) {
  const [l, r] = [Math.min(x0, x1), Math.max(x0, x1)]; const [t, b] = [Math.min(y0, y1), Math.max(y0, y1)]; const out = [];
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) if (filled || x === l || x === r || y === t || y === b) out.push([x, y]);
  return out;
}
/** An oval in the box with corners (x0, y0) and (x1, y1): its edge (cells with a side outside it), or all of it. → [[x, y]]. */
export function oval(x0, y0, x1, y1, filled = false) {
  const [l, r] = [Math.min(x0, x1), Math.max(x0, x1)]; const [t, b] = [Math.min(y0, y1), Math.max(y0, y1)];
  const cx = (l + r + 1) / 2; const cy = (t + b + 1) / 2; const rx = (r - l + 1) / 2; const ry = (b - t + 1) / 2;
  const on = (x, y) => x >= l && x <= r && y >= t && y <= b && ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0001;
  const out = [];
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) if (on(x, y) && (filled || !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1))) out.push([x, y]);
  return out;
}
/** Cells and their mirror images across the middle (left ↔ right), each once. */
export function mirrored(cells, width) {
  const seen = new Set(); const out = [];
  for (const [x, y] of cells) for (const c of [[x, y], [width - 1 - x, y]]) { const k = c[0] + c[1] * 4096; if (!seen.has(k)) { seen.add(k); out.push(c); } }
  return out;
}
/** Paint `cells` with `color` ([r, g, b, a]; [0, 0, 0, 0] erases), those inside the picture. → how many changed. */
export function paint(img, cells, color) {
  let n = 0;
  for (const [x, y] of cells) {
    if (!inside(img, x, y)) continue; const i = (y * img.width + x) * 4;
    if (img.data[i] === color[0] && img.data[i + 1] === color[1] && img.data[i + 2] === color[2] && img.data[i + 3] === color[3]) continue;
    img.data.set(color, i); n++;
  }
  return n;
}
/** Fill: the area of cells the same colour as (x, y), joined side to side, painted `color`. → how many changed. */
export function fill(img, x, y, color) {
  if (!inside(img, x, y)) return 0; const from = get(img, x, y); if (same(from, color)) return 0;
  const W = img.width; const stack = [[x, y]]; const cells = []; const seen = new Uint8Array(W * img.height);
  while (stack.length) {
    const [cx, cy] = stack.pop(); if (!inside(img, cx, cy) || seen[cy * W + cx]) continue; seen[cy * W + cx] = 1;
    if (!same(get(img, cx, cy), from)) continue; cells.push([cx, cy]);
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return paint(img, cells, color);
}
/** The colours used in a picture, most-used first (see-through left out). → ['#rrggbb']. */
export function colorsIn(img, max = 12) {
  const n = new Map();
  for (let i = 0; i < img.data.length; i += 4) { const h = hexOf([img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]); if (h) n.set(h, (n.get(h) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, max).map(([h]) => h);
}

// Colours to start with: Minecraft's sixteen dye colours (as on concrete and wool), then a few earthy ones for blocks.
export const PALETTE = [
  '#f9fffe', '#9d9d97', '#474f52', '#1d1d21', '#835432', '#b02e26', '#f9801d', '#fed83d',
  '#80c71f', '#5e7c16', '#169c9c', '#3ab3da', '#3c44aa', '#8932b8', '#c74ebd', '#f38baa',
  '#7b5a3a', '#5d4027', '#b8945f', '#8f8f8f', '#6b6b6b', '#4a7a2f', '#dbd3a0', '#2c63c2',
];
