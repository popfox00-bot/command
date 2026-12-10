// Minecraft → Design → 3D model (design-3d.js): the .mapart3d.json the Map Art Builder imports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelFrom, modelJSON, validateModel, designModel, designModelCount, heightsOf, bedrockId, LIMITS } from '../web/apps/minecraft/design-3d.js';
import { paletteOf, cellColors, blocksFor, gridSize } from '../web/apps/minecraft/design-core.js';

test('1. a 2 × 2 × 2 cube of stone: exactly the expected file', () => {
  const vox = []; for (let x = 1; x >= 0; x--) for (let z = 0; z < 2; z++) for (let y = 1; y >= 0; y--) vox.push([x, y, z, 'minecraft:stone']);
  const want = '{"format":"mapart-3d","version":1,"size":[2,2,2],"palette":["minecraft:stone"],"blocks":[[0,0,0,0],[1,0,0,0],[0,0,1,0],[1,0,1,0],[0,1,0,0],[1,1,0,0],[0,1,1,0],[1,1,1,0]]}';
  const text = modelJSON(modelFrom(vox));
  assert.equal(text, want);
  assert.deepEqual(JSON.parse(text), JSON.parse(want));
  // (Moved so the lowest corner is 0, 0, 0; air left out; one palette entry for blocks with the same states in another order.)
  const m = modelFrom([[5, 3, 7, 'minecraft:stone'], [6, 3, 7, 'minecraft:air'], [5, 4, 7, { name: 'minecraft:oak_stairs', states: { weirdo_direction: 2, upside_down_bit: false } }], [6, 4, 7, { name: 'minecraft:oak_stairs', states: { upside_down_bit: false, weirdo_direction: 2 } }]]);
  assert.deepEqual(m.size, [2, 2, 1]); assert.equal(m.palette.length, 2); assert.deepEqual(m.blocks, [[0, 0, 0, 0], [0, 1, 0, 1], [1, 1, 0, 1]]);
  assert.match(modelJSON(m), /\{"name":"minecraft:oak_stairs","states":\{"weirdo_direction":2,"upside_down_bit":false\}\}/, 'states keep their JSON types');
});

test('2. the checker: whole numbers ≥ 0, inside size, no two at one place, real palette entries, no air, the limits', () => {
  const ok = () => ({ format: 'mapart-3d', version: 1, size: [2, 1, 1], palette: ['minecraft:stone'], blocks: [[0, 0, 0, 0], [1, 0, 0, 0]] });
  assert.deepEqual(validateModel(ok()), { blocks: 2, size: [2, 1, 1] });
  const bad = (change, re) => { const m = ok(); change(m); assert.throws(() => validateModel(m), re); };
  bad((m) => { m.blocks[1] = [1.5, 0, 0, 0]; }, /whole number/);
  bad((m) => { m.blocks[1] = [-1, 0, 0, 0]; }, /whole number/);
  bad((m) => { m.blocks[1] = [2, 0, 0, 0]; }, /outside the size/);
  bad((m) => { m.blocks[1] = [0, 0, 0, 0]; }, /Two blocks at \(0, 0, 0\)/);
  bad((m) => { m.blocks.reverse(); }, /out of order/);
  bad((m) => { m.blocks[1][3] = 1; }, /no palette entry/);
  bad((m) => { m.palette = ['minecraft:air']; }, /air/);
  bad((m) => { m.palette.push('minecraft:stone'); }, /twice/);
  bad((m) => { m.palette = [{ name: 'minecraft:oak_stairs', states: { a: 1 } }, { name: 'minecraft:oak_stairs', states: { a: 1 } }]; }, /twice/);
  bad((m) => { m.palette = [{ name: 'minecraft:oak_stairs', states: { a: [1] } }]; }, /boolean, number or string/);
  bad((m) => { m.palette = ['stone block']; }, /isn't a block id/);
  bad((m) => { m.size = [3, 1, 1]; }, /size must be \[2, 1, 1\]/);
  bad((m) => { m.size = [2049, 1, 1]; }, /the most is 2048/);
  bad((m) => { m.size = [2, 385, 1]; }, /the most is 384/);
  bad((m) => { m.size = [2, 1, 2049]; }, /the most is 2048/);
  bad((m) => { m.blocks = { length: LIMITS.blocks + 1 }; }, /blocks must be a list/);
  bad((m) => { m.format = 'other'; }, /format/);
  const big = ok(); big.blocks = new Array(LIMITS.blocks + 1); assert.throws(() => validateModel(big), /the most is 9,000,000/);
});

// (A picture to work from: top half light blue sky, a dark band, a white bottom-left square, and a red column on the
// right: not the same any way it's turned.)
function picture(W = 256, H = 256) {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = [58, 175, 217];
    if (y > H * 0.45 && y < H * 0.55) c = [20, 21, 25];
    if (y >= H * 0.55 && x < W * 0.4) c = [233, 236, 236];
    if (y >= H * 0.55 && x >= W * 0.4) c = [152, 94, 67];
    if (x > W * 0.85) c = [161, 39, 34];
    c = c.map((v) => Math.max(0, Math.min(255, v + ((x * 7 + y * 13) % 9) - 4)));
    rgba.set([...c, 255], (y * W + x) * 4);
  }
  return { rgba, W, H };
}
function design(long, groups = ['concrete', 'wool', 'terracotta', 'natural']) {
  const p = picture(); const { w, h } = gridSize(p.W, p.H, long); const palette = paletteOf(groups); const colors = cellColors(p.rgba, p.W, p.H, w, h);
  return { d: { w, h, cells: blocksFor(colors, w, h, palette), palette }, colors };
}

test('3. the same picture and settings twice: the same bytes; every export is checked', () => {
  for (const opts of [{ shape: 'surface', height: 8, steps: 4, smooth: true }, { shape: 'solid', height: 16, steps: 0, darkHigh: true }]) {
    const a = design(64); const b = design(64);
    const ta = modelJSON(designModel(a.d, a.colors, opts)); const tb = modelJSON(designModel(b.d, b.colors, opts));
    assert.equal(ta, tb); assert.ok(validateModel(JSON.parse(ta)).blocks > 0);
  }
});

test('4. from above, the top of the model is the 2D design (picture top = north = z 0; left = west = x 0)', () => {
  for (const shape of ['surface', 'solid']) {
    const { d, colors } = design(48); const m = designModel(d, colors, { shape, height: 12, steps: 0 });
    assert.equal(m.size[0], d.w); assert.equal(m.size[2], d.h);
    const top = new Map(); for (const [x, y, z, i] of m.blocks) { const k = z * d.w + x; const t = top.get(k); if (!t || y > t[0]) top.set(k, [y, m.palette[i]]); }
    assert.equal(top.size, d.w * d.h, 'every square of the design has a column');
    for (let z = 0; z < d.h; z++) for (let x = 0; x < d.w; x++) assert.equal(top.get(z * d.w + x)[1], bedrockId(d.palette[d.cells[z * d.w + x]].id), `${shape} (${x}, ${z})`);
    // (The red column is on the east side, the white square at the south-west: not mirrored or turned.)
    assert.match(top.get(0 * d.w + (d.w - 1))[1], /red/); assert.match(top.get((d.h - 1) * d.w + 0)[1], /white|snow|quartz/);
  }
});

test('the shapes: light high (or dark), steps; surface has one design block per column on filler that closes its sides', () => {
  const colors = Float32Array.from([0, 0, 0, 128, 128, 128, 255, 255, 255]);
  assert.deepEqual([...heightsOf(colors, 3, 1, { height: 9, steps: 0 })], [1, 5, 9], "mid grey: L* 54");
  assert.deepEqual([...heightsOf(colors, 3, 1, { height: 9, steps: 0, darkHigh: true })], [9, 5, 1]);
  assert.deepEqual([...heightsOf(colors, 3, 1, { height: 9, steps: 2 })], [1, 9, 9]);
  const { d, colors: c } = design(32);
  const s = designModel(d, c, { shape: 'surface', height: 8, steps: 4 }); const solid = designModel(d, c, { shape: 'solid', height: 8, steps: 4 });
  assert.ok(s.blocks.length < solid.blocks.length, 'the surface takes fewer blocks');
  const designIds = new Set(d.palette.map((p) => bedrockId(p.id)));
  const perCol = new Map(); for (const [x, , z, i] of s.blocks) { if (designIds.has(s.palette[i]) && s.palette[i] !== 'minecraft:stone') perCol.set(z * d.w + x, (perCol.get(z * d.w + x) ?? 0) + 1); }
  assert.ok([...perCol.values()].every((n) => n === 1), 'one design block per column');
  const cnt = designModelCount(d, c, { shape: 'surface', height: 8, steps: 4 }); assert.equal(cnt.blocks, s.blocks.length); assert.equal(cnt.design, d.w * d.h);
  // (No hole in the sides: wherever a column is higher than its neighbour, it reaches down to the neighbour's height.)
  const occ = new Set(s.blocks.map(([x, y, z]) => `${x},${y},${z}`)); const tops = new Map(); for (const [x, y, z] of s.blocks) tops.set(`${x},${z}`, Math.max(tops.get(`${x},${z}`) ?? -1, y));
  for (let z = 1; z < d.h - 1; z++) for (let x = 1; x < d.w - 1; x++) { const t = tops.get(`${x},${z}`); const n = Math.min(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => tops.get(`${x + a},${z + b}`))); for (let y = Math.min(t, n + 1); y <= t; y++) assert.ok(occ.has(`${x},${y},${z}`), `side closed at ${x},${y},${z}`); }
  // (Bedrock's own names.)
  assert.equal(bedrockId('terracotta'), 'minecraft:hardened_clay'); assert.equal(bedrockId('white_terracotta'), 'minecraft:white_terracotta'); assert.equal(bedrockId('snow_block'), 'minecraft:snow'); assert.equal(bedrockId('bricks'), 'minecraft:brick_block');
  // (Sand on top always has a block under it.)
  const sandPal = paletteOf(['natural']); const sand = sandPal.findIndex((p) => p.id === 'sand');
  const sd = { w: 3, h: 3, cells: Uint16Array.from({ length: 9 }, () => sand), palette: sandPal }; const sc = new Float32Array(27).fill(200); sc.set([255, 255, 255], 12);
  const sm = designModel(sd, sc, { shape: 'surface', height: 4, steps: 0 }); const so = new Set(sm.blocks.map(([x, y, z]) => `${x},${y},${z}`));
  for (const [x, y, z, i] of sm.blocks) if (sm.palette[i] === 'minecraft:sand' && y > 0) assert.ok(so.has(`${x},${y - 1},${z}`), 'sand is held up');
  assert.throws(() => designModel({ ...d, w: 3000 }, c), /the most is 2048/);
  assert.throws(() => designModel(d, c, { height: 400 }), /the most is 384/);
});

test('5. a 128 × 128 design exports well within 2 seconds (here; a phone is slower: see the browser test)', () => {
  const p = picture(); const palette = paletteOf(['concrete', 'wool', 'terracotta', 'natural']); const colors = cellColors(p.rgba, p.W, p.H, 128, 128);
  const d = { w: 128, h: 128, cells: blocksFor(colors, 128, 128, palette), palette };
  for (const shape of ['surface', 'solid']) {
    const t0 = performance.now(); const text = modelJSON(designModel(d, colors, { shape, height: 32, steps: 0 })); const ms = performance.now() - t0;
    console.log(`# 128×128 ${shape}, 32 high: ${JSON.parse(text).blocks.length} blocks, ${(text.length / 1e6).toFixed(1)} MB, ${ms.toFixed(0)} ms`);
    assert.ok(ms < 1000, `${ms} ms`);
  }
});
