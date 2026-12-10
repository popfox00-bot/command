// Minecraft → Design, its sums (pure, tested): a photo cut into a grid of pixels, each pixel's main colour (the average
// of the photo under it), the Minecraft block nearest that colour as the eye sees it (CIELAB: lightness and two colour
// axes, where equal distances look about equally different), then what it takes to build: every block and how many
// (stacks of 64, shulker boxes of 27 stacks), a short code for each, and each row as runs ("4 White Concrete, then 2…").
// Only full, solid, opaque blocks that look the same from every side, so a wall or a floor reads the same.

/** The blocks to build with, by group: [id, name, average colour of its face]. */
export const GROUPS = [
  { id: 'concrete', name: 'Concrete', on: true, blocks: [['white_concrete', 'White Concrete', '#cfd5d6'], ['orange_concrete', 'Orange Concrete', '#e06101'], ['magenta_concrete', 'Magenta Concrete', '#a9309f'], ['light_blue_concrete', 'Light Blue Concrete', '#2389c7'], ['yellow_concrete', 'Yellow Concrete', '#f1af15'], ['lime_concrete', 'Lime Concrete', '#5ea918'], ['pink_concrete', 'Pink Concrete', '#d5658e'], ['gray_concrete', 'Gray Concrete', '#36393d'], ['light_gray_concrete', 'Light Gray Concrete', '#7d7d73'], ['cyan_concrete', 'Cyan Concrete', '#157788'], ['purple_concrete', 'Purple Concrete', '#64209c'], ['blue_concrete', 'Blue Concrete', '#2c2e8f'], ['brown_concrete', 'Brown Concrete', '#603c1f'], ['green_concrete', 'Green Concrete', '#495b24'], ['red_concrete', 'Red Concrete', '#8e2121'], ['black_concrete', 'Black Concrete', '#080a0f']] },
  { id: 'wool', name: 'Wool', on: true, blocks: [['white_wool', 'White Wool', '#e9ecec'], ['orange_wool', 'Orange Wool', '#f07613'], ['magenta_wool', 'Magenta Wool', '#bd44b3'], ['light_blue_wool', 'Light Blue Wool', '#3aafd9'], ['yellow_wool', 'Yellow Wool', '#f8c527'], ['lime_wool', 'Lime Wool', '#70b919'], ['pink_wool', 'Pink Wool', '#ed8dac'], ['gray_wool', 'Gray Wool', '#3e4447'], ['light_gray_wool', 'Light Gray Wool', '#8e8e86'], ['cyan_wool', 'Cyan Wool', '#158991'], ['purple_wool', 'Purple Wool', '#792aac'], ['blue_wool', 'Blue Wool', '#35399d'], ['brown_wool', 'Brown Wool', '#724728'], ['green_wool', 'Green Wool', '#546d1b'], ['red_wool', 'Red Wool', '#a12722'], ['black_wool', 'Black Wool', '#141519']] },
  { id: 'terracotta', name: 'Terracotta', on: true, blocks: [['terracotta', 'Terracotta', '#985e43'], ['white_terracotta', 'White Terracotta', '#d1b1a1'], ['orange_terracotta', 'Orange Terracotta', '#a15325'], ['magenta_terracotta', 'Magenta Terracotta', '#95576c'], ['light_blue_terracotta', 'Light Blue Terracotta', '#706c8a'], ['yellow_terracotta', 'Yellow Terracotta', '#ba8523'], ['lime_terracotta', 'Lime Terracotta', '#677534'], ['pink_terracotta', 'Pink Terracotta', '#a04d4e'], ['gray_terracotta', 'Gray Terracotta', '#392a23'], ['light_gray_terracotta', 'Light Gray Terracotta', '#876a61'], ['cyan_terracotta', 'Cyan Terracotta', '#575b5b'], ['purple_terracotta', 'Purple Terracotta', '#764656'], ['blue_terracotta', 'Blue Terracotta', '#4a3b5b'], ['brown_terracotta', 'Brown Terracotta', '#4d3323'], ['green_terracotta', 'Green Terracotta', '#4c532a'], ['red_terracotta', 'Red Terracotta', '#8f3d2e'], ['black_terracotta', 'Black Terracotta', '#251610']] },
  { id: 'natural', name: 'Stone, wood & sand', on: true, blocks: [['stone', 'Stone', '#7d7d7d'], ['smooth_stone', 'Smooth Stone', '#9e9e9e'], ['andesite', 'Andesite', '#888889'], ['diorite', 'Diorite', '#bdbcbd'], ['granite', 'Granite', '#956755'], ['deepslate', 'Deepslate', '#505053'], ['polished_blackstone', 'Polished Blackstone', '#353038'], ['sandstone', 'Sandstone', '#d8cb9b'], ['sand', 'Sand', '#dbcfa3'], ['red_sandstone', 'Red Sandstone', '#ba6621'], ['snow_block', 'Snow Block', '#f9fefe'], ['quartz_block', 'Quartz Block', '#ece6df'], ['bricks', 'Bricks', '#966153'], ['nether_bricks', 'Nether Bricks', '#2c161a'], ['mud_bricks', 'Mud Bricks', '#89674f'], ['clay', 'Clay', '#a0a6b3'], ['oak_planks', 'Oak Planks', '#a2834f'], ['spruce_planks', 'Spruce Planks', '#735531'], ['birch_planks', 'Birch Planks', '#c0af79'], ['jungle_planks', 'Jungle Planks', '#a07351'], ['acacia_planks', 'Acacia Planks', '#a85a32'], ['dark_oak_planks', 'Dark Oak Planks', '#42290f'], ['mangrove_planks', 'Mangrove Planks', '#763631'], ['cherry_planks', 'Cherry Planks', '#e3b3ad'], ['crimson_planks', 'Crimson Planks', '#653148'], ['warped_planks', 'Warped Planks', '#2b6963'], ['prismarine', 'Prismarine', '#63a39a'], ['dark_prismarine', 'Dark Prismarine', '#335b4c'], ['end_stone', 'End Stone', '#dbde9e'], ['purpur_block', 'Purpur Block', '#a97da9'], ['moss_block', 'Moss Block', '#596e2d'], ['obsidian', 'Obsidian', '#0f0a18']] },
  { id: 'precious', name: 'Metal & gem blocks', on: false, blocks: [['gold_block', 'Block of Gold', '#f6d03d'], ['iron_block', 'Block of Iron', '#dcdcdc'], ['diamond_block', 'Block of Diamond', '#62ede4'], ['emerald_block', 'Block of Emerald', '#2acb57'], ['lapis_block', 'Block of Lapis Lazuli', '#1f438c'], ['redstone_block', 'Block of Redstone', '#af1906'], ['coal_block', 'Block of Coal', '#101010'], ['copper_block', 'Block of Copper', '#c06c50'], ['netherite_block', 'Block of Netherite', '#423d3f']] },
];

const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** sRGB (0–255) → CIELAB (D65). */
export function lab([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = lin(r); const G = lin(g); const B = lin(b);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047); const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B); const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** The blocks of the groups chosen: [{ id, name, hex, rgb, lab, group }]. */
export function paletteOf(groupIds) {
  const out = [];
  for (const g of GROUPS) if (groupIds.includes(g.id)) for (const [id, name, hex] of g.blocks) { const rgb = hexRgb(hex); out.push({ id, name, hex, rgb, lab: lab(rgb), group: g.id }); }
  return out;
}

/** The nearest block (by CIELAB distance) to a colour: its index in `palette`. Remembered per colour (`memo`). */
export function nearest(palette, rgb, memo = null) {
  const key = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]; const had = memo?.get(key); if (had !== undefined) return had;
  const [L, A, B] = lab(rgb); let best = 0; let bd = Infinity;
  for (let i = 0; i < palette.length; i++) { const p = palette[i].lab; const d = (p[0] - L) ** 2 + (p[1] - A) ** 2 + (p[2] - B) ** 2; if (d < bd) { bd = d; best = i; } }
  memo?.set(key, best);
  return best;
}

/** A grid's size for a picture `W` × `H` with `long` blocks on its longer side: { w, h }. */
export const gridSize = (W, H, long) => (W >= H ? { w: long, h: Math.max(1, Math.round((H / W) * long)) } : { w: Math.max(1, Math.round((W / H) * long)), h: long });

/**
 * Each pixel's main colour: the average of the picture (`rgba`, `W` × `H`) under each cell of a `w` × `h` grid (the
 * area each covers, partly covered pixels counted by how much). Transparent pixels count as white. → Float32Array of
 * r, g, b per cell.
 */
export function cellColors(rgba, W, H, w, h) {
  const out = new Float32Array(w * h * 3); const sx = W / w; const sy = H / h;
  for (let cy = 0; cy < h; cy++) {
    const y0 = cy * sy; const y1 = y0 + sy;
    for (let cx = 0; cx < w; cx++) {
      const x0 = cx * sx; const x1 = x0 + sx; let r = 0; let g = 0; let b = 0; let wt = 0;
      for (let y = Math.floor(y0); y < Math.min(H, Math.ceil(y1)); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.min(W, Math.ceil(x1)); x++) {
          const k = wy * (Math.min(x + 1, x1) - Math.max(x, x0)); const i = (y * W + x) * 4; const a = rgba[i + 3] / 255;
          r += k * (rgba[i] * a + 255 * (1 - a)); g += k * (rgba[i + 1] * a + 255 * (1 - a)); b += k * (rgba[i + 2] * a + 255 * (1 - a)); wt += k;
        }
      }
      const o = (cy * w + cx) * 3; out[o] = r / wt; out[o + 1] = g / wt; out[o + 2] = b / wt;
    }
  }
  return out;
}

/**
 * The design: each cell's block (an index into `palette`), from its colour; `dither` spreads each cell's leftover
 * colour difference onto the ones after it (Floyd–Steinberg: smoother shading, but more scattered blocks to place).
 * → Uint16Array of w × h.
 */
export function blocksFor(colors, w, h, palette, { dither = false } = {}) {
  const c = Float32Array.from(colors); const out = new Uint16Array(w * h); const memo = new Map();
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 3; const rgb = [clamp(c[o]), clamp(c[o + 1]), clamp(c[o + 2])];
    const i = nearest(palette, rgb, memo); out[y * w + x] = i;
    if (dither) {
      const p = palette[i].rgb; const e = [c[o] - p[0], c[o + 1] - p[1], c[o + 2] - p[2]];
      const spread = (dx, dy, k) => { const xx = x + dx; const yy = y + dy; if (xx < 0 || xx >= w || yy >= h) return; const q = (yy * w + xx) * 3; for (let j = 0; j < 3; j++) c[q + j] += e[j] * k; };
      spread(1, 0, 7 / 16); spread(-1, 1, 3 / 16); spread(0, 1, 5 / 16); spread(1, 1, 1 / 16);
    }
  }
  return out;
}

/** A short code for each block, the most used first: A … Z, then AA, AB … */
export const codeFor = (n) => { let s = ''; n += 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

/** Stacks of 64 and shulker boxes (27 stacks) for a count: { stacks, rest, boxes } and words for it. */
export function stacksOf(n) {
  const stacks = Math.floor(n / 64); const rest = n % 64; const boxes = n / (64 * 27);
  const words = n < 64 ? `${n}` : `${stacks} stack${stacks === 1 ? '' : 's'}${rest ? ` + ${rest}` : ''}`;
  return { stacks, rest, boxes, words };
}

/**
 * What it takes: [{ i (palette index), block, count, code }] the most first, and a code per palette index (Map).
 */
export function materials(cells, palette) {
  const counts = new Map(); for (const i of cells) counts.set(i, (counts.get(i) ?? 0) + 1);
  const list = [...counts].sort((a, b) => b[1] - a[1]).map(([i, count], k) => ({ i, block: palette[i], count, code: codeFor(k) }));
  return { list, codes: new Map(list.map((m) => [m.i, m.code])) };
}

/** A row as runs of the same block, left to right: [{ i, n }]. */
export function rowRuns(cells, w, y) {
  const out = []; for (let x = 0; x < w; x++) { const i = cells[y * w + x]; const last = out[out.length - 1]; if (last && last.i === i) last.n++; else out.push({ i, n: 1 }); }
  return out;
}
