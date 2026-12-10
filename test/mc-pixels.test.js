// Minecraft → Resource Packs → Build from scratch (web/apps/minecraft/pixel-core.js), and Behavior Packs' requests file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rgba, hexOf, blank, get, line, box, oval, mirrored, paint, fill, colorsIn, PALETTE } from '../web/apps/minecraft/pixel-core.js';
import { requests } from '../web/apps/minecraft/behavior-core.js';
import { toMarkdown as suggestionsMd } from '../web/lib/suggestions.js';

test('pixels: colours both ways; see-through is no colour', () => {
  assert.deepEqual(rgba('#5e7c16'), [0x5e, 0x7c, 0x16, 255]); assert.deepEqual(rgba(null), [0, 0, 0, 0]);
  assert.equal(hexOf([0x5e, 0x7c, 0x16, 255]), '#5e7c16'); assert.equal(hexOf([9, 9, 9, 0]), null);
  assert.equal(new Set(PALETTE).size, PALETTE.length); for (const c of PALETTE) assert.match(c, /^#[0-9a-f]{6}$/);
});

test('pixels: a line touches cell to cell, end to end; a box\'s edge or all of it; an oval inside its box, symmetrical', () => {
  assert.deepEqual(line(0, 0, 3, 0), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  const d = line(0, 0, 5, 3); assert.deepEqual(d[0], [0, 0]); assert.deepEqual(d.at(-1), [5, 3]);
  for (let i = 1; i < d.length; i++) assert.ok(Math.abs(d[i][0] - d[i - 1][0]) <= 1 && Math.abs(d[i][1] - d[i - 1][1]) <= 1);
  assert.equal(box(0, 0, 3, 3).length, 12); assert.equal(box(3, 3, 0, 0, true).length, 16);
  const o = oval(0, 0, 7, 7, true); const k = new Set(o.map(([x, y]) => `${x},${y}`));
  for (const [x, y] of o) { assert.ok(x >= 0 && x <= 7 && y >= 0 && y <= 7); assert.ok(k.has(`${7 - x},${y}`) && k.has(`${x},${7 - y}`), 'symmetrical'); }
  assert.ok(!k.has('0,0') && k.has('3,0') && k.has('0,3'), 'round, not square');
  const edge = oval(0, 0, 7, 7); assert.ok(edge.length < o.length && !edge.some(([x, y]) => x === 3 && y === 3), 'the outline leaves the middle');
});

test('pixels: paint (and erase), mirrored left ↔ right; fill a joined area of one colour only', () => {
  const img = blank(16, 16); const red = rgba('#b02e26');
  assert.equal(paint(img, mirrored([[1, 2]], 16), red), 2); assert.deepEqual(get(img, 14, 2), red);
  assert.equal(paint(img, [[1, 2], [99, 99]], red), 0, 'already red; off the grid ignored');
  paint(img, box(4, 4, 8, 8), red); // a closed square
  assert.equal(fill(img, 6, 6, rgba('#3ab3da')), 9, 'the inside of the square only'); assert.deepEqual(get(img, 0, 0), [0, 0, 0, 0]);
  assert.equal(fill(img, 0, 0, rgba('#fed83d')), 256 - 25 - 2, 'everything outside it (round the square, not through it)');
  assert.equal(fill(img, 0, 0, rgba('#fed83d')), 0, 'the same colour: nothing changes');
  paint(img, [[6, 6]], [0, 0, 0, 0]); assert.deepEqual(get(img, 6, 6), [0, 0, 0, 0]);
  assert.deepEqual(colorsIn(img), ['#fed83d', '#b02e26', '#3ab3da']);
});

test('Behavior Packs: its own list, beside Suggested improvements, in the same shape', () => {
  assert.notEqual(requests.KEY, 'cc.suggestions');
  const md = requests.toMarkdown([{ id: 'b1', text: 'Creepers drop\nfirework stars', at: Date.UTC(2026, 11, 8, 12) }], new Date(Date.UTC(2026, 11, 8, 13)));
  assert.match(md, /^# Command: Minecraft behavior pack requests/); assert.match(md, /Minecraft → Behavior Packs/);
  assert.match(md, /- \[ \] 2026-12-08 \(b1\): Creepers drop \/ firework stars/);
  assert.match(suggestionsMd([], new Date()), /^# Command: suggested improvements[\s\S]*Settings → Suggest Improvements[\s\S]*\(none\)/);
});
