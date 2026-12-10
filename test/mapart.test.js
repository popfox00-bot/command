// Minecraft → Map Art Builder (mapart-core.js): Design's 3D model and block maps made into a Bedrock add-on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseInput, buildAddon, planSize } from '../web/apps/minecraft/mapart-core.js';
import { readZip } from '../web/lib/zip.js';
import { modelFrom, modelJSON } from '../web/apps/minecraft/design-3d.js';
import { PAGES, TITLE, STRUCTURE, MANUAL_SCRIPT } from '../web/apps/minecraft/mapart-manual.js';

const files = async (zip) => Object.fromEntries((await readZip(new Blob([zip]))).map((f) => [f.name, f.bytes]));
const text = (b) => new TextDecoder().decode(b);

test('Design\'s .mapart3d.json is read as a 3D model and made into an add-on: manifest, a structure, the build and done functions', async () => {
  const vox = []; for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) vox.push([x, y, z, y ? 'minecraft:white_concrete' : 'minecraft:hardened_clay']);
  const src = parseInput(modelJSON(modelFrom(vox)));
  assert.equal(src.kind, '3d'); assert.deepEqual([src.model.w, src.model.hgt, src.model.d, src.model.count], [2, 2, 2, 8]);
  const r = buildAddon(src, { name: 'Tiny Cube', scale: 1, anchor: { x: 10, y: 64, z: -5 } });
  assert.equal(r.name, 'tiny_cube'); assert.equal(r.parts, 1); assert.equal(r.tiles, 1); assert.deepEqual(r.cmds, ['/function mapart/tiny_cube', '/function mapart/tiny_cube/done']);
  const f = await files(r.zip);
  assert.deepEqual(Object.keys(f).sort(), ['MapArt_tiny_cube/functions/manual.mcfunction', 'MapArt_tiny_cube/functions/mapart/tiny_cube.mcfunction', 'MapArt_tiny_cube/functions/mapart/tiny_cube/done.mcfunction', 'MapArt_tiny_cube/manifest.json', 'MapArt_tiny_cube/scripts/main.js', 'MapArt_tiny_cube/structures/mapart_manual.mcstructure', 'MapArt_tiny_cube/structures/mapart_tiny_cube_0_0.mcstructure']);
  const man = JSON.parse(text(f['MapArt_tiny_cube/manifest.json'])); assert.equal(man.format_version, 2); assert.equal(man.modules[0].type, 'data'); assert.match(man.header.description, /3D build 2×2×2/);
  assert.match(text(f['MapArt_tiny_cube/functions/mapart/tiny_cube.mcfunction']), /structure load mystructure:mapart_tiny_cube_0_0 10 64 -5/);
  // (The structure: little-endian NBT, a compound with size 2 × 2 × 2 and both blocks in its palette.)
  const nbt = f['MapArt_tiny_cube/structures/mapart_tiny_cube_0_0.mcstructure']; const s = text(nbt);
  assert.equal(nbt[0], 10); assert.ok(s.includes('minecraft:hardened_clay') && s.includes('minecraft:white_concrete') && s.includes('block_indices'));
  const dv = new DataView(nbt.buffer, nbt.byteOffset); const at = s.indexOf('size') + 4; assert.deepEqual([nbt[at], dv.getInt32(at + 1, true), dv.getInt32(at + 5, true), dv.getInt32(at + 9, true), dv.getInt32(at + 13, true)], [3, 3, 2, 2, 2]);
});

test('a block map: flat with a stone layer, or a wall; big art in parts of 4 sections; the limits', () => {
  const grid = JSON.stringify(Array.from({ length: 300 }, () => Array.from({ length: 300 }, () => 'white_concrete')));
  const src = parseInput(grid); assert.equal(src.kind, '2d');
  const flat = planSize(src, 1, 'flat', true); assert.deepEqual([flat.w, flat.d, flat.hgt, flat.blocks, flat.parts], [300, 300, 2, 180000, 3]);
  const wall = planSize(src, 2, 'wall', false); assert.deepEqual([wall.w, wall.hgt], [600, 600]); assert.match(wall.errs[0], /384 tall/);
  const r = buildAddon(src, { name: 'big', scale: 1, orient: 'flat', support: true, anchor: { x: 0, y: 70, z: 0 } });
  assert.equal(r.parts, 3); assert.equal(r.tiles, 25); assert.deepEqual(r.cmds.slice(-2), ['/function mapart/big/part3', '/function mapart/big/done']);
});

// (A little-endian NBT reader, to check what the game will read.)
function readNbt(u8) {
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let p = 0; const dec = new TextDecoder();
  const str = () => { const n = d.getUint16(p, true); p += 2; const s = dec.decode(u8.subarray(p, p + n)); p += n; return s; };
  const val = (t) => {
    switch (t) {
      case 1: return d.getInt8(p++); case 2: { const v = d.getInt16(p, true); p += 2; return v; } case 3: { const v = d.getInt32(p, true); p += 4; return v; }
      case 4: { const v = d.getBigInt64(p, true); p += 8; return v; } case 5: { const v = d.getFloat32(p, true); p += 4; return v; } case 8: return str();
      case 9: { const it = d.getInt8(p++); const n = d.getInt32(p, true); p += 4; return Array.from({ length: n }, () => val(it)); }
      case 10: { const o = {}; for (;;) { const tt = d.getInt8(p++); if (!tt) return o; const k = str(); o[k] = val(tt); } }
      default: throw new Error(`tag ${t}`);
    }
  };
  const t = d.getInt8(p++); str(); const root = val(t); assert.equal(p, u8.length, 'every byte read'); return root;
}

test('every add-on has the /manual book: the same files whatever the art; the script registers /manual; the book\'s pages', async () => {
  const a = await files(buildAddon(parseInput('[["white_concrete","red_wool"]]'), { name: 'one', scale: 1 }).zip);
  const b = await files(buildAddon(parseInput(modelJSON(modelFrom([[0, 0, 0, 'minecraft:stone'], [0, 1, 0, 'minecraft:gold_block']]))), { name: 'two', scale: 2 }).zip);
  for (const n of ['functions/manual.mcfunction', 'scripts/main.js', 'structures/mapart_manual.mcstructure']) assert.deepEqual(a[`MapArt_one/${n}`], b[`MapArt_two/${n}`], n);
  const man = JSON.parse(text(a['MapArt_one/manifest.json']));
  assert.deepEqual(man.modules.map((m) => m.type), ['data', 'script']); assert.equal(man.modules[1].entry, 'scripts/main.js'); assert.equal(man.modules[1].language, 'javascript');
  assert.deepEqual(man.dependencies, [{ module_name: '@minecraft/server', version: '2.0.0' }]); assert.match(man.header.description, /\/manual/);
  assert.notEqual(man.modules[0].uuid, man.modules[1].uuid);
  assert.equal(text(a['MapArt_one/functions/manual.mcfunction']).split('\n')[0], `structure load ${STRUCTURE} ~ ~ ~`);
  assert.match(MANUAL_SCRIPT, /registerCommand\(\s*\{ name: 'mapart:manual'/); assert.match(MANUAL_SCRIPT, /permissionLevel: CommandPermissionLevel\.Any/); assert.match(MANUAL_SCRIPT, /structure load mystructure:mapart_manual ~ ~ ~/);
  // (The structure: one block of space, untouched, with the written book in it.)
  const s = readNbt(a['MapArt_one/structures/mapart_manual.mcstructure']);
  assert.deepEqual(s.size, [1, 1, 1]); assert.deepEqual(s.structure.block_indices, [[-1], [-1]]); assert.deepEqual(s.structure_world_origin, [0, 0, 0]);
  const [e] = s.structure.entities; assert.equal(e.identifier, 'minecraft:item'); assert.equal(e.Item.Name, 'minecraft:written_book'); assert.equal(e.Item.Count, 1);
  assert.equal(e.Item.tag.title, TITLE); assert.deepEqual(e.Item.tag.pages.map((x) => x.text), PAGES);
  // (Every command the add-ons use is in the book; each page fits a Bedrock page.)
  const all = PAGES.join('\n');
  for (const c of ['/manual', '/function manual', '/function mapart/NAME', '/function mapart/NAME/part1', '/function mapart/NAME/done', '/structure load mystructure:mapart_NAME_ROW_COL', '/tickingarea list']) assert.ok(all.includes(c), c);
  for (const p of PAGES) assert.ok(p.length <= 256, `${p.length}: ${p.slice(0, 30)}`);
});
