// Map Art codes (mapcode.js, mapcode-prep.js) and the permanent Map Art add-on (mapart-perm.js), its script run
// against a stand-in for Minecraft's @minecraft/server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BLOCKS, blockNumber, encodeArt, decodeArt, bytesToText, textToBytes, artToCode, codeToArt, splitPieces, parsePiece, tagMatches, MAX_SIDE } from '../web/apps/minecraft/mapcode.js';
import { prepare, codeFor } from '../web/apps/minecraft/mapcode-prep.js';
import { permanentAddon, PERM_SCRIPT, PERM_FILE } from '../web/apps/minecraft/mapart-perm.js';
import { GROUPS } from '../web/apps/minecraft/design-core.js';
import { bedrockId } from '../web/apps/minecraft/design-3d.js';
import { PALETTE } from '../web/apps/minecraft/mapart-core.js';
import { readZip } from '../web/lib/zip.js';

const CODEC = readFileSync(new URL('../web/apps/minecraft/mapcode.js', import.meta.url), 'utf8');
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
/** A picture: bands of colour with some noise. */
function art(w, h, k, noise, extra = {}) {
  const cells = new Int16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = Math.floor((x / w) * 3 + (y / h) * 2) % k; if (rnd() < noise) v = Math.floor(rnd() * k); cells[y * w + x] = v; }
  return { w, h, cells, palette: [...Array(k).keys()].map((i) => i + 1), wall: false, support: false, scale: 1, ...extra };
}

test('the block list: every block Design and Map Art Builder use, air first, each once, numbers that fit', () => {
  assert.equal(BLOCKS[0], 'minecraft:air'); assert.equal(new Set(BLOCKS).size, BLOCKS.length); assert.ok(BLOCKS.length < 512);
  for (const g of GROUPS) for (const [id] of g.blocks) assert.notEqual(blockNumber(bedrockId(id)), null, id);
  for (const p of PALETTE) assert.notEqual(blockNumber(p.name), null, p.name);
  // (Append only: these numbers are in codes people have, so they never change.)
  assert.equal(blockNumber('minecraft:white_concrete'), 1); assert.equal(blockNumber('minecraft:black_wool'), 32); assert.equal(blockNumber('minecraft:hardened_clay'), 33); assert.equal(blockNumber('minecraft:stone'), 50);
});

test('codes read back exactly: sizes, settings, both text styles; damaged or partial codes are caught', () => {
  for (const a of [art(1, 1, 1, 0), art(32, 32, 4, 0.02), art(64, 40, 12, 0.1, { wall: true, scale: 2 }), art(100, 128, 30, 0.2, { support: true }), art(256, 3, 120, 1)]) {
    const bytes = encodeArt(a);
    for (const style of ['compact', 'plain']) {
      const back = codeToArt(bytesToText(bytes, style));
      assert.deepEqual([back.w, back.h, back.wall, back.support, back.scale], [a.w, a.h, a.wall, a.support, a.scale]);
      assert.deepEqual([...back.cells], [...a.cells]); assert.deepEqual(back.palette, a.palette); assert.deepEqual(back.blocks, a.palette.map((b) => BLOCKS[b]));
    }
  }
  const c = artToCode(art(64, 64, 10, 0.05));
  assert.ok([...c.text].every((ch) => ch.codePointAt(0) >= 0x4e00 && ch.codePointAt(0) < 0x4e00 + 16384), 'compact: Chinese characters only');
  assert.match(bytesToText(c.bytes, 'plain'), /^[A-Za-z0-9_-]+$/);
  assert.throws(() => codeToArt(c.text.slice(0, Math.floor(c.text.length / 2))), /damaged|not all there/);
  const chars = [...c.text]; chars[20] = String.fromCharCode(chars[20].charCodeAt(0) ^ 5); assert.throws(() => codeToArt(chars.join('')), /damaged|not all there/);
  assert.throws(() => codeToArt(''), /empty/);
  assert.throws(() => encodeArt(art(129, 10, 2, 0, { scale: 2 })), /at most 256/);
  assert.deepEqual([...textToBytes(` ${bytesToText(Uint8Array.of(1, 2, 3, 250), 'plain')}\n`)].slice(0, 4), [1, 2, 3, 250], 'spaces and line breaks skipped');
  assert.equal(MAX_SIDE, 256);
});

test('how short: simple art in one paste; a 128 × 128 picture far smaller than a plain listing', () => {
  const small = artToCode(art(32, 32, 4, 0.01)); assert.ok(small.text.length < 80, `${small.text.length}`); assert.equal(small.pieces.length, 1);
  const big = art(128, 128, 16, 0.08); const c = artToCode(big);
  const raw = Math.ceil((128 * 128 * 4) / 14); // (4 bits a pixel, no compression, as Chinese characters)
  console.log(`# 128×128, 16 kinds, 8% noise: ${c.bytes.length} bytes, ${c.text.length} characters (${bytesToText(c.bytes, 'plain').length} plain), ${c.pieces.length} pieces; no compression: ${raw}`);
  assert.ok(c.text.length < raw / 3, `${c.text.length} vs ${raw}`);
});

test('pieces: tagged with the code\'s check, any order, each within the length; a whole code is one piece', () => {
  const c = artToCode(art(128, 128, 20, 0.3), { max: 200 });
  assert.ok(c.pieces.length > 2); for (const p of c.pieces) assert.ok(p.length <= 200, `${p.length}`);
  const parsed = c.pieces.map(parsePiece).reverse(); assert.ok(parsed.every((p) => p.n === c.pieces.length && tagMatches(c.check, p.tag)));
  const text = parsed.sort((a, b) => a.i - b.i).map((p) => p.text).join(''); assert.equal(text, c.text);
  assert.deepEqual(parsePiece('"abc"'), { i: 1, n: 1, tag: '', text: 'abc' });
  assert.throws(() => parsePiece('4.3.abcd.xyz'), /number/);
  assert.deepEqual(splitPieces('short', 1), ['short']);
});

test('ready for a code: kinds limited (nearest colours), lone pixels cleaned up, empty cells as air, unknown blocks named', () => {
  const W = 'minecraft:white_wool'; const R = 'minecraft:red_wool'; const P = 'minecraft:pink_wool'; const B = 'minecraft:blue_wool';
  const colorOf = (b) => ({ [W]: [233, 236, 236], [R]: [161, 39, 34], [P]: [237, 141, 172], [B]: [53, 57, 157] })[b];
  const grid = [[W, W, W, W], [W, R, W, W], [B, B, P, P], [B, B, P, null]];
  const three = prepare(grid, { colors: 3, colorOf });
  assert.equal(three.kinds, 3); assert.equal(three.grid[1][1], P, 'red (least used) became pink, the nearest');
  const clean = prepare(grid, { clean: 'light', colorOf }); assert.equal(clean.grid[1][1], W, 'the lone red pixel cleaned up');
  assert.equal(prepare(grid, { colorOf }).grid[1][1], R, 'off: unchanged');
  assert.equal(three.art.palette.includes(0), true, 'the empty cell is air');
  const odd = codeFor([['minecraft:oak_stairs[weirdo_direction=1]']], { colorOf }); assert.equal(odd.code, null); assert.deepEqual(odd.missing, ['minecraft:oak_stairs[weirdo_direction=1]']);
  const ok = codeFor(grid, { colorOf, wall: true, scale: 2 }); assert.deepEqual(codeToArt(ok.code.text).blocks.sort(), [W, R, P, B, 'minecraft:air'].sort());
});

// ---- the permanent add-on, its script run against a stand-in Minecraft ----
async function loadAddon() {
  const { zip, name } = permanentAddon(CODEC); assert.equal(name, PERM_FILE);
  const files = Object.fromEntries((await readZip(new Blob([zip]))).map((f) => [f.name, f.bytes]));
  const dir = mkdtempSync(join(tmpdir(), 'mapart-')); mkdirSync(join(dir, 'scripts')); mkdirSync(join(dir, 'node_modules/@minecraft/server'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dir, 'scripts/main.js'), files['MapArt_codes/scripts/main.js']); writeFileSync(join(dir, 'scripts/mapcode.js'), files['MapArt_codes/scripts/mapcode.js']);
  writeFileSync(join(dir, 'node_modules/@minecraft/server/package.json'), '{"name":"@minecraft/server","type":"module","main":"index.js"}');
  writeFileSync(join(dir, 'node_modules/@minecraft/server/index.js'), `
    export const CommandPermissionLevel = { Any: 0 }; export const CustomCommandParamType = { String: 'string' }; export const CustomCommandStatus = { Success: 0, Failure: 1 };
    const props = new Map(); export const world = { getDynamicProperty: (k) => props.get(k), setDynamicProperty: (k, v) => (v === undefined ? props.delete(k) : props.set(k, v)) };
    let tick = 0; const jobs = []; let startup = null;
    export const system = { get currentTick() { return tick; }, run: (f) => f(), runJob: (g) => { jobs.push(g); }, beforeEvents: { startup: { subscribe: (f) => { startup = f; } } } };
    export const harness = { props, commands: new Map(), runJobs() { while (jobs.length) { const g = jobs.shift(); let n = 0; while (!g.next().done) { if (++n % 50 === 0) tick++; } } }, start() { startup({ customCommandRegistry: { registerCommand: (def, fn) => harness.commands.set(def.name, { def, fn }) } }); } };
  `);
  const server = await import(pathToFileURL(join(dir, 'node_modules/@minecraft/server/index.js')).href);
  await import(pathToFileURL(join(dir, 'scripts/main.js')).href);
  server.harness.start();
  return { files, h: server.harness };
}
function player(x = 100.6, y = 64, z = -20.2) {
  const placed = new Map(); const said = []; const ran = [];
  const dim = { heightRange: { min: -64, max: 320 }, runCommand: (c) => { ran.push(c); }, getBlock: (l) => ({ setType: (id) => placed.set(`${l.x},${l.y},${l.z}`, id) }) };
  return { id: 'p1', location: { x, y, z }, dimension: dim, sendMessage: (m) => said.push(m), runCommand: (c) => ran.push(c), placed, said, ran };
}

test('the permanent add-on: fixed ids and files; /mapart:build CODE builds the picture where you stand (flat, wall), pieces in any order, status and clear, /manual', async () => {
  const { files, h } = await loadAddon();
  const man = JSON.parse(new TextDecoder().decode(files['MapArt_codes/manifest.json']));
  assert.equal(man.header.uuid, '00c7bddd-b7cc-460d-b826-1949989e914e'); assert.deepEqual(man.modules.map((m) => m.type), ['data', 'script']); assert.deepEqual(man.dependencies, [{ module_name: '@minecraft/server', version: '2.0.0' }]);
  assert.ok(files['MapArt_codes/structures/mapart_manual.mcstructure'] && files['MapArt_codes/functions/manual.mcfunction']);
  assert.deepEqual([...h.commands.keys()].sort(), ['mapart:build', 'mapart:clear', 'mapart:manual', 'mapart:status']);
  assert.ok(h.commands.get('mapart:build').def.mandatoryParameters[0].type === 'string' && h.commands.get('mapart:build').def.cheatsRequired === false);
  // A flat picture, 3 × 2, with a stone layer: centred on the player, the art at their feet, the picture's top row north.
  const W = 'minecraft:white_concrete'; const R = 'minecraft:red_concrete';
  const grid = [[R, W, W], [W, W, null]];
  const { code } = codeFor(grid, { support: true });
  const p = player(); const res = h.commands.get('mapart:build').fn({ sourceEntity: p }, code.text);
  assert.equal(res.status, 0); assert.match(res.message, /building 3 x 2/); h.runJobs();
  assert.equal(p.placed.get('99,64,-22'), R); assert.equal(p.placed.get('100,64,-22'), W); assert.equal(p.placed.get('101,64,-21'), undefined, 'empty stays empty');
  assert.equal(p.placed.get('99,63,-22'), 'minecraft:stone'); assert.equal([...p.placed.values()].filter((v) => v === 'minecraft:stone').length, 5);
  assert.match(p.said.at(-1), /done!/); assert.ok(p.ran.some((c) => /^tickingarea add 99 64 -22 101 64 -21 mapart_code_1 true$/.test(c)) && p.ran.at(-1) === 'tickingarea remove mapart_code_1');
  // A wall, scale 2: 4 blocks north, the picture's top row at the top.
  const w = codeFor([[R], [W]], { wall: true, scale: 2 }); const q = player(0, 70, 0);
  h.commands.get('mapart:build').fn({ sourceEntity: q }, w.code.text); h.runJobs();
  assert.equal(q.placed.get('-1,73,-4'), R); assert.equal(q.placed.get('0,72,-4'), R); assert.equal(q.placed.get('0,71,-4'), W); assert.equal(q.placed.get('-1,70,-4'), W); assert.equal(q.placed.size, 8);
  // In pieces, out of order: each reports what's missing; the last builds.
  const big = codeFor(Array.from({ length: 40 }, (_, y) => Array.from({ length: 40 }, () => (rnd() < 0.7 ? W : R))), { max: 40 });
  assert.ok(big.code.pieces.length >= 3, `${big.code.pieces.length}`);
  const r2 = player(); const order = big.code.pieces.map((_, i) => i).reverse();
  const replies = order.map((i) => h.commands.get('mapart:build').fn({ sourceEntity: r2 }, big.code.pieces[i]).message);
  assert.match(replies[0], new RegExp(`piece ${big.code.pieces.length} of ${big.code.pieces.length} in. Still to paste: 1, 2`));
  assert.match(h.commands.get('mapart:status').fn({ sourceEntity: r2 }).message, /no pieces waiting/, 'after the last, nothing waits');
  assert.match(replies.at(-1), /building 40 x 40/); h.runJobs(); assert.equal(r2.placed.size, 1600);
  // Status, clear, a piece of another code, a damaged code.
  const r3 = player(); h.commands.get('mapart:build').fn({ sourceEntity: r3 }, big.code.pieces[0]);
  assert.match(h.commands.get('mapart:status').fn({ sourceEntity: r3 }).message, new RegExp(`1 of ${big.code.pieces.length} pieces in`));
  assert.ok(h.props.size >= 1, 'kept in the world');
  h.commands.get('mapart:clear').fn({ sourceEntity: r3 }); assert.match(h.commands.get('mapart:status').fn({ sourceEntity: r3 }).message, /no pieces waiting/);
  assert.equal(h.commands.get('mapart:build').fn({ sourceEntity: r3 }, code.text.slice(0, 3)).status, 1);
  assert.equal(h.commands.get('mapart:build').fn({}, code.text).status, 1, 'not a player');
  // /manual.
  const m = player(); assert.equal(h.commands.get('mapart:manual').fn({ sourceEntity: m }).status, 0); assert.deepEqual(m.ran, ['structure load mystructure:mapart_manual ~ ~ ~']);
  assert.match(PERM_SCRIPT, /from '\.\/mapcode\.js'/);
});
