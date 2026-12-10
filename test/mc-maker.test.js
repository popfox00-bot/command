// Minecraft → Resource Packs → Make your own (maker-core.js): what can be replaced, shapes and sizes, pixel work,
// Bedrock's painting atlas, and the pack's files by edition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS, ITEMS, PAINTINGS, TARGETS, ratioOf, sizeOf, findTargets, posterize, maskBy, atlasRect, filesFor } from '../web/apps/minecraft/maker-core.js';

const img = (w, h, px) => ({ width: w, height: h, data: new Uint8ClampedArray(Array.from({ length: w * h }, (_, i) => px(i)).flat()) });

test('targets: blocks, items and paintings, each once, with both editions\' files', () => {
  assert.ok(BLOCKS.length >= 40 && ITEMS.length >= 35 && PAINTINGS.length === 26);
  assert.equal(new Set(TARGETS.map((t) => t.key)).size, TARGETS.length);
  for (const t of [...BLOCKS, ...ITEMS]) { assert.match(t.bedrock, /^(blocks|items)\//); assert.match(t.java, /^(block|item)\//); }
  assert.deepEqual(BLOCKS.find((t) => t.name === 'Dark oak planks'), { kind: 'block', key: 'block/dark_oak_planks', name: 'Dark oak planks', bedrock: 'blocks/planks_big_oak', java: 'block/dark_oak_planks' });
  assert.equal(ITEMS.find((t) => t.name === 'Totem of Undying').bedrock, 'items/totem');
  assert.deepEqual(findTargets('planks', 'block').map((t) => t.name), ['Oak planks', 'Spruce planks', 'Birch planks', 'Dark oak planks']);
  assert.ok(findTargets('sword').every((t) => t.kind === 'item'));
});

test('shapes and sizes: blocks and items square; a painting its own shape, 16 pixels a block or more', () => {
  const sky = PAINTINGS.find((p) => p.java === 'painting/skeleton');
  assert.equal(ratioOf(BLOCKS[0]), 1); assert.equal(ratioOf(sky), 4 / 3);
  assert.deepEqual(sizeOf(ITEMS[0], 32), { w: 32, h: 32 }); assert.deepEqual(sizeOf(sky, 64), { w: 256, h: 192 });
});

test('Bedrock\'s painting atlas: every painting in its place, inside the 256 × 256 picture, none overlapping', () => {
  const rects = PAINTINGS.map((p) => ({ p, ...atlasRect(p) }));
  for (const r of rects) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 256 && r.y + r.h <= 256, r.p.name);
  for (const a of rects) for (const b of rects) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.p.name} / ${b.p.name}`);
  assert.deepEqual(atlasRect(PAINTINGS.find((p) => p.java === 'painting/pool'), 4), { x: 0, y: 128, w: 128, h: 64 });
});

test('pixels: pixel-art colours step each channel; an item\'s outline cuts the picture', () => {
  const p = posterize(img(1, 1, () => [100, 130, 200, 255]), 6); assert.deepEqual([...p.data], [102, 153, 204, 255]);
  const m = maskBy(img(2, 1, () => [10, 20, 30, 255]), img(2, 1, (i) => [0, 0, 0, i ? 0 : 255])); assert.deepEqual([...m.data], [10, 20, 30, 255, 10, 20, 30, 0]);
});

test('the pack\'s files: each texture at its edition\'s path; Bedrock\'s paintings into the atlas, Java\'s one file each', () => {
  const made = [{ key: 'block/dirt' }, { key: 'item/diamond' }, { key: 'painting/pool' }, { key: 'nothing/here' }];
  const j = filesFor(made, 'java'); assert.deepEqual(j.files.map((f) => f.path), ['assets/minecraft/textures/block/dirt.png', 'assets/minecraft/textures/item/diamond.png', 'assets/minecraft/textures/painting/pool.png']); assert.deepEqual(j.atlas, []);
  const b = filesFor(made, 'bedrock'); assert.deepEqual(b.files.map((f) => f.path), ['textures/blocks/dirt.png', 'textures/items/diamond.png']); assert.deepEqual(b.atlas.map((a) => a.target.name), ['Pool']);
});
