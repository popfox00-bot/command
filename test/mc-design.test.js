// Minecraft → Design (web/apps/minecraft/design-core.js): a photo's grid, each cell's average colour, the nearest
// block as the eye sees it, the materials (codes by use, stacks and boxes) and each row as runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, paletteOf, lab, nearest, gridSize, cellColors, blocksFor, materials, stacksOf, rowRuns, codeFor } from '../web/apps/minecraft/design-core.js';

test('the blocks: full solid ones in groups, every id once, sensible colours', () => {
  const all = paletteOf(GROUPS.map((g) => g.id));
  assert.equal(new Set(all.map((b) => b.id)).size, all.length);
  assert.ok(all.length >= 85);
  assert.ok(all.every((b) => /^#[0-9a-f]{6}$/.test(b.hex)));
  assert.ok(lab([255, 255, 255])[0] > 99 && Math.abs(lab([128, 128, 128])[1]) < 0.5, 'Lab white and grey');
});

test('nearest blocks: colours go to the block that looks closest', () => {
  const p = paletteOf(['concrete', 'wool']);
  const name = (rgb) => p[nearest(p, rgb)].name;
  assert.match(name([10, 10, 14]), /Black/); assert.match(name([240, 240, 240]), /White/);
  assert.match(name([160, 40, 34]), /Red/); assert.match(name([45, 46, 140]), /Blue Concrete/); assert.match(name([245, 195, 40]), /Yellow/);
  assert.match(paletteOf(['natural'])[nearest(paletteOf(['natural']), [162, 131, 79])].name, /Oak Planks/);
});

test('the grid: the photo\'s shape, each cell its average colour', () => {
  assert.deepEqual(gridSize(1600, 900, 64), { w: 64, h: 36 }); assert.deepEqual(gridSize(900, 1600, 128), { w: 72, h: 128 });
  // (A 4 × 2 picture: left half red, right half blue; into 2 × 1 cells.)
  const W = 4; const H = 2; const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; px.set(x < 2 ? [200, 0, 0, 255] : [0, 0, 200, 255], i); }
  assert.deepEqual([...cellColors(px, W, H, 2, 1)].map(Math.round), [200, 0, 0, 0, 0, 200]);
  // (A cell over both: their average.)
  assert.deepEqual([...cellColors(px, W, H, 1, 1)].map(Math.round), [100, 0, 100]);
  // (Transparent counts as white.)
  assert.deepEqual([...cellColors(new Uint8ClampedArray([0, 0, 0, 0]), 1, 1, 1, 1)].map(Math.round), [255, 255, 255]);
});

test('the design, its materials and rows; dithering mixes blocks for an in-between colour', () => {
  const p = paletteOf(['concrete']);
  const colors = new Float32Array([8, 10, 15, 8, 10, 15, 207, 213, 214, 8, 10, 15]); // (black, black, white, black)
  const cells = blocksFor(colors, 4, 1, p);
  const m = materials(cells, p);
  assert.deepEqual(m.list.map((x) => [x.code, x.block.name, x.count]), [['A', 'Black Concrete', 3], ['B', 'White Concrete', 1]]);
  assert.deepEqual(rowRuns(cells, 4, 0).map((r) => [p[r.i].name, r.n]), [['Black Concrete', 2], ['White Concrete', 1], ['Black Concrete', 1]]);
  // (A mid grey, 40 cells: plain, all one block; dithered, more than one.)
  const grey = new Float32Array(40 * 3).fill(110); const g2 = paletteOf(['concrete']).filter((b) => /^(White|Black) Concrete$/.test(b.name));
  assert.equal(new Set(blocksFor(grey, 40, 1, g2)).size, 1);
  assert.equal(new Set(blocksFor(grey, 40, 1, g2, { dither: true })).size, 2);
});

test('codes, stacks and shulker boxes', () => {
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(codeFor), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  assert.equal(stacksOf(40).words, '40'); assert.equal(stacksOf(64).words, '1 stack'); assert.equal(stacksOf(130).words, '2 stacks + 2');
  assert.equal(stacksOf(64 * 27).boxes, 1);
});
