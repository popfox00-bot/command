// Minecraft → Design → 🧊 3D model (pure, tested): the design made into a block model the Map Art Builder imports
// (".mapart3d.json": { format: "mapart-3d", version: 1, size: [W, H, D], palette, blocks: [[x, y, z, i], …] }).
// It lies flat, as seen from above, so its top matches the 2D design: x = east (the picture's left → right), y = up,
// z = south (the picture's top → bottom; its top row is north, z 0). The height comes from each pixel's brightness:
// light high (or dark high), in a few steps or every level, smoothed or not. Two shapes:
//   'surface': only the top block of each column is the design's; under it a filler (stone…) just deep enough to
//              close the sides where the height changes (and to the ground at the edges);
//   'solid':   each column the design's block from the ground up to its height.
// Only air is left out; blocks are listed by y, then z, then x, so the same picture and settings give the same file.

/** The most the Builder takes. */
export const LIMITS = { W: 2048, H: 384, D: 2048, blocks: 9_000_000 };
export const FORMAT = 'mapart-3d';
export const VERSION = 1;
export const EXT = '.mapart3d.json';
export const MIME = 'application/json';

/** Design's block ids that Bedrock spells differently (the rest are the same, with "minecraft:"). */
const BEDROCK = { terracotta: 'hardened_clay', snow_block: 'snow', bricks: 'brick_block', nether_bricks: 'nether_brick' };
/** A design block id as its Bedrock id. */
export const bedrockId = (id) => (String(id).includes(':') ? String(id) : `minecraft:${BEDROCK[id] ?? id}`);
/** Blocks that fall with nothing under them (kept up by the filler below). */
const FALLS = new Set(['minecraft:sand', 'minecraft:red_sand', 'minecraft:gravel']);
const AIR = new Set(['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air', 'air']);
/** Fillers for the 'surface' shape: [Bedrock id, name]. */
export const FILLERS = [['minecraft:stone', 'Stone'], ['minecraft:cobblestone', 'Cobblestone'], ['minecraft:dirt', 'Dirt'], ['minecraft:deepslate', 'Deepslate']];
export const DEFAULTS_3D = { shape: 'surface', height: 8, steps: 4, darkHigh: false, smooth: true, filler: 'minecraft:stone' };

const nameOf = (e) => (typeof e === 'string' ? e : e?.name);
/** A palette entry as one string, its states in name order (so two the same are seen as the same). */
const entryKey = (e) => (typeof e === 'string' ? e : `${e.name}|${JSON.stringify(Object.keys(e.states ?? {}).sort().map((k) => [k, e.states[k]]))}`);

/**
 * Whether a model is right; throws an Error naming what's wrong (the first few problems). Checks: the format and
 * version; size: three whole numbers ≥ 1 within the limits, each one more than the highest x, y, z used; the palette:
 * Bedrock ids ("namespace:name", or { name, states } with boolean, number or string values), no air, none twice;
 * blocks: [x, y, z, i] whole numbers ≥ 0 inside size, i an entry of the palette, no two at the same place, in order
 * (y, then z, then x); no more blocks than the limit. → { blocks, size } when it's right.
 */
export function validateModel(m) {
  const bad = []; const fail = (s) => { bad.push(s); return bad.length >= 5; };
  const isInt = (n) => Number.isInteger(n) && n >= 0;
  if (!m || typeof m !== 'object') throw new Error('The 3D model is empty.');
  if (m.format !== FORMAT) fail(`format must be "${FORMAT}".`);
  if (m.version !== VERSION) fail(`version must be ${VERSION}.`);
  const size = m.size;
  if (!Array.isArray(size) || size.length !== 3 || !size.every((n) => isInt(n) && n >= 1)) throw new Error([...bad, 'size must be three whole numbers, each at least 1.'].join(' '));
  const [W, H, D] = size;
  if (W > LIMITS.W) fail(`It's ${W} blocks wide; the most is ${LIMITS.W}.`);
  if (D > LIMITS.D) fail(`It's ${D} blocks deep; the most is ${LIMITS.D}.`);
  if (H > LIMITS.H) fail(`It's ${H} blocks high; the most is ${LIMITS.H}.`);
  const pal = m.palette;
  if (!Array.isArray(pal) || !pal.length) fail('The palette is empty.');
  const seen = new Set(); const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
  for (const [k, e] of (Array.isArray(pal) ? pal : []).entries()) {
    const n = nameOf(e);
    if (typeof n !== 'string' || !ID.test(n)) { if (fail(`Palette entry ${k} isn't a block id.`)) break; continue; }
    if (typeof e === 'object') {
      if (Object.keys(e).some((x) => x !== 'name' && x !== 'states')) { if (fail(`Palette entry ${k} has something besides name and states.`)) break; }
      if (e.states !== undefined && (typeof e.states !== 'object' || e.states === null || Array.isArray(e.states) || Object.values(e.states).some((v) => !['boolean', 'number', 'string'].includes(typeof v) || (typeof v === 'number' && !Number.isFinite(v))))) { if (fail(`Palette entry ${k}'s states must each be a boolean, number or string.`)) break; }
    }
    if (AIR.has(n)) { if (fail(`Palette entry ${k} is air; air is left out.`)) break; }
    const key = entryKey(e); if (seen.has(key)) { if (fail(`Palette entry ${k} (${n}) is there twice.`)) break; } seen.add(key);
  }
  const blocks = m.blocks;
  if (!Array.isArray(blocks)) fail('blocks must be a list.');
  else if (blocks.length > LIMITS.blocks) fail(`It's ${blocks.length.toLocaleString('en-US')} blocks; the most is ${LIMITS.blocks.toLocaleString('en-US')}.`);
  if (bad.length) throw new Error(bad.join(' '));
  const P = pal.length; let prev = -1; let mx = 0; let my = 0; let mz = 0;
  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k];
    if (!Array.isArray(b) || b.length !== 4) { if (fail(`Block ${k} isn't [x, y, z, palette index].`)) break; continue; }
    const [x, y, z, i] = b;
    if (!isInt(x) || !isInt(y) || !isInt(z) || !isInt(i)) { if (fail(`Block ${k} has a number that isn't a whole number ≥ 0.`)) break; continue; }
    if (x >= W || y >= H || z >= D) { if (fail(`Block ${k} (${x}, ${y}, ${z}) is outside the size.`)) break; continue; }
    if (i >= P) { if (fail(`Block ${k}'s palette index ${i} has no palette entry.`)) break; continue; }
    const key = (y * D + z) * W + x;
    if (key === prev) { if (fail(`Two blocks at (${x}, ${y}, ${z}).`)) break; } else if (key < prev) { if (fail(`Block ${k} is out of order (by y, then z, then x).`)) break; }
    prev = key; if (x > mx) mx = x; if (y > my) my = y; if (z > mz) mz = z;
  }
  if (!bad.length && blocks.length && (mx + 1 !== W || my + 1 !== H || mz + 1 !== D)) fail(`size must be [${mx + 1}, ${my + 1}, ${mz + 1}] (one more than the highest x, y, z).`);
  if (bad.length) throw new Error(bad.join(' '));
  return { blocks: blocks.length, size: [W, H, D] };
}

/**
 * A model from any blocks: [[x, y, z, entry], …] (entry a Bedrock id or { name, states }); air left out, the palette
 * in the order the blocks first use it, the blocks in order, moved so the lowest corner is 0, 0, 0. Checked.
 */
export function modelFrom(voxels) {
  const list = []; let x0 = Infinity; let y0 = Infinity; let z0 = Infinity;
  for (const [x, y, z, e] of voxels) { if (AIR.has(nameOf(e))) continue; list.push([x, y, z, e]); if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z; }
  if (!list.length) throw new Error('There are no blocks to export.');
  for (const v of list) { v[0] -= x0; v[1] -= y0; v[2] -= z0; }
  list.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  const palette = []; const idx = new Map(); const blocks = []; let mx = 0; let my = 0; let mz = 0;
  for (const [x, y, z, e] of list) {
    const key = entryKey(e); let i = idx.get(key); if (i === undefined) { i = palette.length; idx.set(key, i); palette.push(e); }
    blocks.push([x, y, z, i]); if (x > mx) mx = x; if (y > my) my = y; if (z > mz) mz = z;
  }
  const m = { format: FORMAT, version: VERSION, size: [mx + 1, my + 1, mz + 1], palette, blocks };
  validateModel(m); return m;
}

/** Each cell's brightness 0–1 (CIELAB lightness), from colours (r, g, b per cell), smoothed over its 3 × 3 or not. */
export function brightness(colors, w, h, { smooth = false } = {}) {
  const L = new Float64Array(w * h);
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  for (let i = 0; i < w * h; i++) {
    const Y = 0.2126 * lin(colors[i * 3]) + 0.7152 * lin(colors[i * 3 + 1]) + 0.0722 * lin(colors[i * 3 + 2]);
    L[i] = (Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y) / 100;
  }
  if (!smooth) return L;
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0; let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; const yy = y + dy; if (xx >= 0 && xx < w && yy >= 0 && yy < h) { s += L[yy * w + xx]; n++; } }
    out[y * w + x] = s / n;
  }
  return out;
}

/**
 * Each column's height in blocks (1 … `height`), from brightness: the picture's darkest to lightest spread over the
 * whole height (lightest highest, or darkest with `darkHigh`), in `steps` levels (0: every level). → Uint16Array.
 */
export function heightsOf(colors, w, h, { height = 8, steps = 0, darkHigh = false, smooth = false } = {}) {
  const H = Math.max(1, Math.round(height)); const S = Math.max(1, Math.min(H, steps > 0 ? Math.round(steps) : H));
  const L = brightness(colors, w, h, { smooth }); let lo = Infinity; let hi = -Infinity;
  for (const v of L) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo; const out = new Uint16Array(w * h);
  for (let i = 0; i < w * h; i++) {
    let v = span > 1e-9 ? (L[i] - lo) / span : 0; if (darkHigh) v = 1 - v;
    const q = S > 1 ? Math.round(v * (S - 1)) : 0;
    out[i] = 1 + (S > 1 ? Math.round((q * (H - 1)) / (S - 1)) : 0);
  }
  return out;
}

/** Each column's lowest block: the ground ('solid'), or just deep enough to close its sides ('surface'). */
function lowsOf(tops, w, h, shape, topFalls) {
  const low = new Uint16Array(w * h);
  if (shape === 'solid') return low;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x; const t = tops[i];
    // (A neighbour's top y is its height − 1, so this column's side is open from that neighbour's height up; the
    // edges are open to the ground.)
    let l = t - 1;
    if (x === 0 || z === 0 || x === w - 1 || z === h - 1) l = 0;
    else l = Math.min(l, tops[i - 1], tops[i + 1], tops[i - w], tops[i + w]);
    if (topFalls(i) && l === t - 1 && t > 1) l = t - 2; // (something under sand)
    low[i] = l;
  }
  return low;
}

/**
 * The design as a model. `design`: { w, h, cells (palette index per cell), palette ([{ id }]) }; `colors`: each cell's
 * colour (r, g, b), for its height; `opts`: { shape: 'surface' | 'solid', height, steps, darkHigh, smooth, filler }.
 * Built in order (y, then z, then x) with no sorting, and checked. → the model.
 */
export function designModel(design, colors, opts = {}) {
  const o = { ...DEFAULTS_3D, ...opts }; const { w, h, cells, palette } = design;
  if (w > LIMITS.W || h > LIMITS.D) throw new Error(`It's ${w} × ${h} blocks; the most is ${LIMITS.W} × ${LIMITS.D}.`);
  if (o.height > LIMITS.H) throw new Error(`The height is ${o.height}; the most is ${LIMITS.H}.`);
  const ids = palette.map((p) => bedrockId(p.id)); const filler = bedrockId(o.filler || DEFAULTS_3D.filler);
  const tops = heightsOf(colors, w, h, o);
  const low = lowsOf(tops, w, h, o.shape, (i) => FALLS.has(ids[cells[i]]));
  let count = 0; let maxTop = 0;
  for (let i = 0; i < w * h; i++) { count += tops[i] - low[i]; if (tops[i] > maxTop) maxTop = tops[i]; }
  if (count > LIMITS.blocks) throw new Error(`That's ${count.toLocaleString('en-US')} blocks; the most is ${LIMITS.blocks.toLocaleString('en-US')}. Use a smaller size or height, or the coloured-top shape.`);
  // (Entries numbered as the blocks first use them: the same settings, the same file.)
  const palOut = []; const at = new Map(); const pIdx = (id) => { let k = at.get(id); if (k === undefined) { k = palOut.length; at.set(id, k); palOut.push(id); } return k; };
  const blocks = new Array(count); let n = 0;
  for (let y = 0; y < maxTop; y++) for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x; if (y < low[i] || y >= tops[i]) continue;
    const id = o.shape === 'solid' || y === tops[i] - 1 ? ids[cells[i]] : filler;
    blocks[n++] = [x, y, z, pIdx(id)];
  }
  const m = { format: FORMAT, version: VERSION, size: [w, maxTop, h], palette: palOut, blocks };
  validateModel(m); return m;
}

/** How many blocks a model of the design takes, without making it: { blocks, design, filler, size }. */
export function designModelCount(design, colors, opts = {}) {
  const o = { ...DEFAULTS_3D, ...opts }; const { w, h, cells, palette } = design; const ids = palette.map((p) => bedrockId(p.id));
  const tops = heightsOf(colors, w, h, o); const low = lowsOf(tops, w, h, o.shape, (i) => FALLS.has(ids[cells[i]]));
  let blocks = 0; let maxTop = 0; for (let i = 0; i < w * h; i++) { blocks += tops[i] - low[i]; if (tops[i] > maxTop) maxTop = tops[i]; }
  const design_ = o.shape === 'solid' ? blocks : w * h;
  return { blocks, design: design_, filler: blocks - design_, size: [w, maxTop, h] };
}

/** The model as its file's text: checked, compact JSON (the same model, the same bytes). */
export function modelJSON(m) {
  validateModel(m);
  const pal = m.palette.map((e) => JSON.stringify(typeof e === 'string' ? e : (e.states ? { name: e.name, states: e.states } : { name: e.name }))).join(',');
  const parts = new Array(m.blocks.length); for (let k = 0; k < m.blocks.length; k++) { const b = m.blocks[k]; parts[k] = `[${b[0]},${b[1]},${b[2]},${b[3]}]`; }
  return `{"format":${JSON.stringify(m.format)},"version":${m.version},"size":[${m.size.join(',')}],"palette":[${pal}],"blocks":[${parts.join(',')}]}`;
}
