// Map Art Builder → 🔑 Code: a block map got ready for a code (mapcode.js): fewer kinds of block if asked (the least
// used merged into the nearest colour left), lone stray pixels cleaned up if asked (each made like its
// neighbours), then numbered from the shared block list. The cleaner the picture, the shorter its code.
import { blockNumber, artToCode } from './mapcode.js';
import { lab } from './design-core.js';

/** The kinds-of-block limits offered (0: all), and the clean-up levels. */
export const COLOR_LIMITS = [0, 32, 24, 16, 12, 8, 6, 4];
export const CLEANUPS = [['off', 'Off'], ['light', 'Light'], ['strong', 'Strong']];

/**
 * A block map (grid[row][col] of block ids, null for empty) made ready: → { grid (the picture as it'll be built),
 * art (for encodeArt, without wall/support/scale), kinds, missing (ids codes can't name) }.
 */
export function prepare(grid, { colors = 0, clean = 'off', colorOf = () => [128, 128, 128] } = {}) {
  const h = grid.length; const w = grid[0]?.length ?? 0;
  let g = grid.map((r) => r.map((b) => b ?? null));
  // (Fewer kinds: the least used, one by one, become the nearest colour still in.)
  if (colors > 0) {
    const count = new Map(); for (const r of g) for (const b of r) if (b) count.set(b, (count.get(b) ?? 0) + 1);
    const into = new Map(); const L = new Map([...count.keys()].map((b) => [b, lab(colorOf(b))]));
    const left = new Set(count.keys());
    while (left.size > colors) {
      let worst = null; for (const b of left) if (!worst || count.get(b) < count.get(worst) || (count.get(b) === count.get(worst) && b > worst)) worst = b;
      left.delete(worst); const a = L.get(worst); let best = null; let bd = Infinity;
      for (const b of left) { const c = L.get(b); const d = (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 + (a[2] - c[2]) ** 2; if (d < bd || (d === bd && b < best)) { bd = d; best = b; } }
      into.set(worst, best); count.set(best, count.get(best) + count.get(worst));
      for (const [k, v] of into) if (v === worst) into.set(k, best);
    }
    if (into.size) g = g.map((r) => r.map((b) => (b && into.has(b) ? into.get(b) : b)));
  }
  // (Clean-up: a pixel unlike all four neighbours becomes what most of them are: Light where 3 or 4 agree, Strong
  // where 2 do, twice over.)
  const passes = clean === 'strong' ? 2 : clean === 'light' ? 1 : 0; const need = clean === 'strong' ? 2 : 3;
  for (let p = 0; p < passes; p++) {
    const src = g; g = src.map((r) => r.slice());
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const me = src[y][x]; const nb = [x > 0 ? src[y][x - 1] : undefined, y > 0 ? src[y - 1][x] : undefined, x < w - 1 ? src[y][x + 1] : undefined, y < h - 1 ? src[y + 1][x] : undefined].filter((v) => v !== undefined);
      if (nb.some((v) => v === me)) continue;
      const tally = new Map(); for (const v of nb) tally.set(v, (tally.get(v) ?? 0) + 1);
      let best; let bn = 0; for (const v of nb) { const n = tally.get(v); if (n > bn) { bn = n; best = v; } }
      if (bn >= need) g[y][x] = best;
    }
  }
  // (Numbered: the code's own short list, the most used first.)
  const count = new Map(); const missing = new Set();
  for (const r of g) for (const b of r) { const id = b ?? 'minecraft:air'; count.set(id, (count.get(id) ?? 0) + 1); if (blockNumber(id) == null) missing.add(id); }
  const order = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || (a < b ? -1 : 1));
  const local = new Map(order.map((b, i) => [b, i])); const cells = new Int16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = local.get(g[y][x] ?? 'minecraft:air');
  return { grid: g, art: { w, h, cells, palette: order.map((b) => blockNumber(b) ?? 0) }, kinds: order.filter((b) => b !== 'minecraft:air').length, missing: [...missing] };
}

/** A block map to its code: prepare() then artToCode(); → { ...code, grid, kinds, missing } (code is null if missing). */
export function codeFor(grid, { colors = 0, clean = 'off', colorOf, wall = false, support = false, scale = 1, style = 'compact', max = 450 } = {}) {
  const p = prepare(grid, { colors, clean, colorOf });
  if (p.missing.length) return { ...p, code: null };
  return { ...p, code: artToCode({ ...p.art, wall, support: !wall && support, scale }, { style, max }) };
}
