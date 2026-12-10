// Minecraft → Resource Packs (packs-core.js): the features' textures, the pixel work, each edition's pack files,
// Bedrock's no-Nether-fog files, and picking a Modrinth version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURES, FAVOURITES, NETHERITE, ORES, GLASS, NETHERITE_COLORS, POPULAR, hueColor, jobs, apply, recolor, vivid, outline, clearGlass, fade, lush, javaMeta, bedrockManifest, noFogFiles, packName, fileName, pickVersion, uuid } from '../web/apps/minecraft/packs-core.js';

const img = (w, h, px) => ({ width: w, height: h, data: new Uint8ClampedArray(Array.from({ length: w * h }, (_, i) => px(i % w, Math.floor(i / w))).flat()) });
const at = (m, x, y) => [...m.data.slice((y * m.width + x) * 4, (y * m.width + x) * 4 + 4)];
const hueOf = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const d = mx - mn; if (!d) return null; return Math.round(((mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60)); };

test('features: both editions where textures can do it; no fog on Bedrock only; Favourites the key ones', () => {
  assert.deepEqual(FEATURES.filter((f) => f.editions.includes('java')).map((f) => f.id), ['netherite', 'vivid', 'outline', 'lush', 'glass', 'pumpkin']);
  assert.deepEqual(FEATURES.find((f) => f.id === 'nofog').editions, ['bedrock']);
  assert.deepEqual(FAVOURITES, ['vivid', 'lush', 'glass', 'pumpkin', 'nofog']);
  assert.equal(ORES.length, 20); assert.equal(GLASS.length, 17); assert.ok(NETHERITE.some(([, j]) => j.includes('entity/equipment/humanoid/netherite')) && NETHERITE.some(([, j]) => j.includes('models/armor/netherite_layer_1')), 'armour for both old and new Java');
  assert.ok(GLASS.some(([b, [j]]) => b === 'blocks/glass_silver' && j === 'block/light_gray_stained_glass'), 'Bedrock silver is Java light gray');
  assert.ok(ORES.some(([b, [j]]) => b === 'blocks/quartz_ore' && j === 'block/nether_quartz_ore'));
});

test('jobs: one per texture, with what to do', () => {
  const j = jobs(['netherite', 'outline'], { netheriteHue: 214 });
  assert.equal(j.length, NETHERITE.length + ORES.length);
  assert.deepEqual(j.find((x) => x.src === 'blocks/diamond_ore').job, { kind: 'ore', vivid: false, outline: '#4aedd9', coal: false });
  assert.equal(j.find((x) => x.src === 'items/netherite_ingot').job.hue, 214);
  assert.equal(jobs(FAVOURITES).length, ORES.length + GLASS.length + 2 + 1);
  assert.deepEqual(jobs(['nofog']), [], 'no fog is files, not textures');
  // (Ancient debris, netherite's ore, takes the netherite colour: alone, and with vivid ores and outlines, its outline in that colour too.)
  const alone = jobs(['netherite'], { netheriteHue: 214 }).filter((x) => /ancient_debris/.test(x.src));
  assert.deepEqual(alone.map((x) => x.job), [{ kind: 'ore', hue: 214, vivid: false, outline: '', coal: false }, { kind: 'ore', hue: 214, vivid: false, outline: '', coal: false }]);
  const all = jobs(['netherite', 'vivid', 'outline'], { netheriteHue: 214 }); const debris = all.find((x) => x.src === 'blocks/ancient_debris_top').job;
  assert.equal(debris.hue, 214); assert.equal(debris.vivid, false, 'not brightened past the rest of the netherite'); assert.equal(debris.outline, hueColor(214)); assert.equal(all.filter((x) => x.src === 'blocks/ancient_debris_top').length, 1, 'one job per texture');
  assert.equal(all.find((x) => x.src === 'blocks/diamond_ore').job.outline, '#4aedd9', 'other ores keep their own colour');
  assert.equal(jobs(['outline']).find((x) => x.src === 'blocks/ancient_debris_side').job.outline, '#a3664e', 'without coloured netherite, its own colour');
  const d = apply({ width: 3, height: 3, data: new Uint8ClampedArray(Array(9).fill([110, 70, 60, 255]).flat()) }, debris);
  assert.ok(Math.abs(hueOf([...d.data.slice(16, 19)]) - 214) <= 3, 'the middle recoloured blue'); assert.deepEqual([...d.data.slice(0, 3)], [1, 3, 5].map((i) => parseInt(hueColor(214).slice(i, i + 2), 16)));
});

test('pixels: netherite recoloured to its hue, shades kept; see-through pixels left alone', () => {
  const m = img(2, 1, (x) => (x ? [0, 0, 0, 0] : [60, 50, 55, 255])); recolor(m, 214);
  const h = hueOf(at(m, 0, 0)); assert.ok(Math.abs(h - 214) <= 2, String(h)); assert.deepEqual(at(m, 1, 0), [0, 0, 0, 0]);
  for (const [, , hue] of NETHERITE_COLORS) { const n = img(1, 1, () => [80, 70, 75, 255]); recolor(n, hue); assert.ok(Math.abs(((hueOf(at(n, 0, 0)) - hue + 540) % 360) - 180) <= 3, `${hue}`); }
});

test('pixels: vivid ores brighten the coloured specks only; coal\'s darkest go black; outlines frame the texture', () => {
  const m = img(2, 1, (x) => (x ? [128, 128, 128, 255] : [60, 200, 190, 255])); vivid(m);
  assert.deepEqual(at(m, 1, 0), [128, 128, 128, 255], 'stone untouched'); assert.ok(at(m, 0, 0)[1] > 200);
  const c = img(2, 1, (x) => (x ? [128, 128, 128, 255] : [40, 40, 40, 255])); vivid(c, true); assert.deepEqual(at(c, 0, 0), [8, 8, 8, 255]);
  const o = outline(img(4, 4, () => [128, 128, 128, 255]), '#ff0000');
  assert.deepEqual(at(o, 0, 0), [255, 0, 0, 255]); assert.deepEqual(at(o, 3, 2), [255, 0, 0, 255]); assert.deepEqual(at(o, 1, 1), [128, 128, 128, 255]);
});

test('pixels: clear glass keeps its frame and one even tint (stained stays coloured, plain goes clear); pumpkin fades; colours richer', () => {
  const streak = (x, y) => (x === 0 || y === 0 || x === 4 || y === 4 ? [200, 220, 230, 255] : x === y ? [250, 250, 250, 255] : [0, 0, 0, 0]);
  const g = clearGlass(img(5, 5, streak)); assert.deepEqual(at(g, 1, 1), [0, 0, 0, 0]); assert.deepEqual(at(g, 0, 2), [200, 220, 230, 255]);
  const red = clearGlass(img(5, 5, (x, y) => (x === 0 || y === 0 || x === 4 || y === 4 ? [120, 60, 50, 255] : x === y ? [200, 120, 110, 160] : [150, 50, 40, 100])));
  assert.deepEqual(at(red, 1, 1), [150, 50, 40, 100]); assert.deepEqual(at(red, 2, 3), [150, 50, 40, 100]);
  assert.equal(at(fade(img(1, 1, () => [0, 0, 0, 200])), 0, 0)[3], 40);
  const l = lush(img(1, 1, () => [120, 160, 80, 255])); const before = [120, 160, 80]; const sat = ([r, g2, b]) => Math.max(r, g2, b) - Math.min(r, g2, b);
  assert.ok(sat(at(l, 0, 0)) > sat(before));
  const a = apply(img(3, 3, () => [60, 200, 190, 255]), { kind: 'ore', vivid: true, outline: '#00ff00' }); assert.deepEqual(at(a, 0, 0), [0, 255, 0, 255]);
});

test('pack files: Java pack.mcmeta for 1.21 → 26.3; Bedrock manifest with fresh ids', () => {
  const j = JSON.parse(javaMeta('x')).pack; assert.deepEqual([j.pack_format, j.supported_formats, j.min_format, j.max_format], [34, [34, 64], [34, 0], [97, 1]]);
  let n = 0; const m = JSON.parse(bedrockManifest('Name', 'Desc', () => `id${n++}`));
  assert.deepEqual([m.format_version, m.header.name, m.header.uuid, m.modules[0].type, m.modules[0].uuid], [2, 'Name', 'id0', 'resources', 'id1']);
  assert.match(uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('Bedrock no Nether fog: Mojang\'s client biomes with only their fog changed; the fog only at the render edge; older versions too', () => {
  const vanilla = { hell: { format_version: '1.21.120', 'minecraft:client_biome': { description: { identifier: 'minecraft:hell' }, components: { 'minecraft:fog_appearance': { fog_identifier: 'minecraft:fog_hell' }, 'minecraft:ambient_sounds': { loop: 'ambient.nether_wastes.loop' } } } } };
  const files = Object.fromEntries(noFogFiles(vanilla).map((f) => [f.name, JSON.parse(f.text)]));
  assert.deepEqual(Object.keys(files), ['fogs/command_center_nether_clear.json', 'biomes/hell.client_biome.json', 'biomes_client.json']);
  const fog = files['fogs/command_center_nether_clear.json']['minecraft:fog_settings'];
  assert.equal(fog.description.identifier, 'command_center:nether_clear'); assert.deepEqual(fog.distance.air, { fog_start: 0.9, fog_end: 1.0, fog_color: '#330808', render_distance_type: 'render' });
  const hell = files['biomes/hell.client_biome.json']['minecraft:client_biome'];
  assert.equal(hell.components['minecraft:fog_appearance'].fog_identifier, 'command_center:nether_clear'); assert.equal(hell.components['minecraft:ambient_sounds'].loop, 'ambient.nether_wastes.loop', 'sounds kept');
  assert.equal(vanilla.hell['minecraft:client_biome'].components['minecraft:fog_appearance'].fog_identifier, 'minecraft:fog_hell', 'Mojang\'s copy untouched');
  assert.deepEqual(Object.keys(files['biomes_client.json'].biomes), ['minecraft:hell', 'minecraft:crimson_forest', 'minecraft:warped_forest', 'minecraft:soulsand_valley', 'minecraft:basalt_deltas']);
});

test('names, and a Modrinth version for a game version', () => {
  assert.equal(packName(FAVOURITES), 'Command Favourites'); assert.equal(packName(['netherite', 'glass'], 'Blue'), 'Command: Blue netherite + Clear glass');
  assert.equal(fileName('Command: Blue netherite + Clear glass', 'java'), 'CC Blue netherite + Clear glass.zip'); assert.equal(fileName('Command Favourites', 'bedrock'), 'CC Favourites.mcpack');
  const vs = [{ name: 'B', game_versions: ['1.21.4'], loaders: ['minecraft'], files: [{ primary: false, url: 'u0', size: 1, filename: 'x' }, { primary: true, url: 'u1', size: 2, filename: 'y.zip' }] }, { name: 'C', game_versions: ['26.3'], loaders: ['minecraft'], files: [{ url: 'u2', size: 3, filename: 'z.zip' }] }];
  assert.deepEqual(pickVersion(vs, '1.21.4'), { name: 'B', url: 'u1', size: 2, file: 'y.zip' }); assert.equal(pickVersion(vs, '1.20.1'), null);
  assert.equal(new Set(POPULAR.map(([s]) => s)).size, POPULAR.length);
});
