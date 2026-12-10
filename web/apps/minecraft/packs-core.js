// Resource Packs' rules, apart from the screen: the single-feature packs built on the phone (which textures each
// changes, from Mojang's own vanilla textures, and how), the pixel work (recolour, vivid ores, outlines, clear glass,
// lush colours), each edition's pack files (Java pack.mcmeta, Bedrock manifest.json), Bedrock's no-Nether-fog files
// (Mojang's own client biomes with only their fog changed), and the popular packs listed from Modrinth.

// Mojang's own vanilla Bedrock resource pack (github.com/Mojang/bedrock-samples). Its textures are the same pictures
// Java uses; only the file names differ (JAVA_NAME). Fetched by the phone when a pack is built, never stored here.
export const SAMPLES = 'https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/';
export const JAVA_ROOT = 'assets/minecraft/textures/';

// [Bedrock texture (under textures/), Java texture(s) (under assets/minecraft/textures/)]
const COLORS = [['white', 'white'], ['orange', 'orange'], ['magenta', 'magenta'], ['light_blue', 'light_blue'], ['yellow', 'yellow'], ['lime', 'lime'], ['pink', 'pink'], ['gray', 'gray'], ['silver', 'light_gray'], ['cyan', 'cyan'], ['purple', 'purple'], ['blue', 'blue'], ['brown', 'brown'], ['green', 'green'], ['red', 'red'], ['black', 'black']];
export const NETHERITE = [
  ['blocks/netherite_block', ['block/netherite_block']], ['items/netherite_ingot', ['item/netherite_ingot']], ['items/netherite_scrap', ['item/netherite_scrap']],
  ...['sword', 'pickaxe', 'axe', 'shovel', 'hoe', 'helmet', 'chestplate', 'leggings', 'boots'].map((t) => [`items/netherite_${t}`, [`item/netherite_${t}`]]),
  // (Armour as worn: before Java 1.21.2 models/armor/…_layer_N, from 1.21.2 entity/equipment/…; both written.)
  ['models/armor/netherite_1', ['models/armor/netherite_layer_1', 'entity/equipment/humanoid/netherite']],
  ['models/armor/netherite_2', ['models/armor/netherite_layer_2', 'entity/equipment/humanoid_leggings/netherite']],
];
// [Bedrock, Java, the ore's own colour (for its outline)]
export const ORES = [
  ['coal_ore', '#1c1c1c'], ['iron_ore', '#d8af93'], ['copper_ore', '#e0734d'], ['gold_ore', '#fcee4b'], ['redstone_ore', '#ff0000'], ['lapis_ore', '#1d55e0'], ['emerald_ore', '#17dd62'], ['diamond_ore', '#4aedd9'],
].flatMap(([n, c]) => [[`blocks/${n}`, [`block/${n}`], c], [`blocks/deepslate/deepslate_${n}`, [`block/deepslate_${n}`], c]])
  .concat([['blocks/quartz_ore', ['block/nether_quartz_ore'], '#f0ebe4'], ['blocks/nether_gold_ore', ['block/nether_gold_ore'], '#fcee4b'], ['blocks/ancient_debris_side', ['block/ancient_debris_side'], '#a3664e'], ['blocks/ancient_debris_top', ['block/ancient_debris_top'], '#a3664e']]);
export const GLASS = [['blocks/glass', ['block/glass']], ...COLORS.map(([b, j]) => [`blocks/glass_${b}`, [`block/${j}_stained_glass`]])];
export const COLORMAPS = [['colormap/grass', ['colormap/grass']], ['colormap/foliage', ['colormap/foliage']]];
export const PUMPKIN = [['misc/pumpkinblur', ['misc/pumpkinblur']]];
// The Nether's biomes (Bedrock ids) and their water colour (kept as it was).
export const NETHER_BIOMES = [['hell', '#905957'], ['crimson_forest', '#905957'], ['warped_forest', '#905957'], ['soulsand_valley', '#905957'], ['basalt_deltas', '#3f76e4']];

export const NETHERITE_COLORS = [['blue', 'Blue', 214], ['purple', 'Purple', 275], ['red', 'Red', 355], ['green', 'Green', 135], ['gold', 'Gold', 45], ['pink', 'Pink', 320], ['teal', 'Teal', 178]];

/**
 * The single-feature packs built on the phone: { id, name, what, editions: ['java', 'bedrock'] }.
 * Brightness and Java's fog can't be done with textures (Java needs its lightmap or fog shader replaced, version by
 * version; Bedrock has no lightmap texture at all), so those come from Modrinth's packs (Java) or the game's own
 * settings (Bedrock): see EXTRAS.
 */
export const FEATURES = [
  { id: 'netherite', name: 'Coloured netherite', what: 'Netherite blocks, ingots, scrap, tools and armour (worn too), and ancient debris (its ore), in a colour of your choice: blue, purple, red…', editions: ['java', 'bedrock'] },
  { id: 'vivid', name: 'Vivid ores', what: 'Every ore\'s specks brighter and more saturated, so they stand out in dark caves (deepslate and Nether ores too).', editions: ['java', 'bedrock'] },
  { id: 'outline', name: 'Ore outlines', what: 'A thin border in each ore\'s own colour: diamonds cyan, gold yellow, redstone red… seen from further off.', editions: ['java', 'bedrock'] },
  { id: 'lush', name: 'Lush nature colours', what: 'Grass and leaves in richer, more saturated colours in every biome (from the game\'s own colour maps).', editions: ['java', 'bedrock'] },
  { id: 'glass', name: 'Clear glass', what: 'Glass and all stained glass with only their frame: the streaks gone, a clear view through.', editions: ['java', 'bedrock'] },
  { id: 'pumpkin', name: 'Clear pumpkin view', what: 'Wearing a carved pumpkin (to look at Endermen safely) without the dark overlay.', editions: ['java', 'bedrock'] },
  { id: 'nofog', name: 'No Nether fog', what: 'See across the Nether: its five biomes\' thick fog only at the edge of your render distance, like the Overworld.', editions: ['bedrock'] },
];
/** The ★ Favourites: the key features in one pack (Java adds brightness and no fog from Modrinth beside it). */
export const FAVOURITES = ['vivid', 'lush', 'glass', 'pumpkin', 'nofog'];

/** For Java, what textures can't do: well-known packs on Modrinth for the same jobs (by slug). */
export const EXTRAS = { bright: ['fullbright-ub', 'Brighter caves (Fullbright UB)'], nofog: ['nofog', 'No fog'], lowfire: ['low-fire-pack', 'Low fire'] };

/** Popular Java packs, from Modrinth (live: its downloads, versions and files). `needs`: a mod it needs, if any. */
export const POPULAR = [
  ['faithful-32x', 'Textures'], ['faithful-64x', 'Textures'], ['bare-bones', 'Textures'], ['fresh-animations', 'Animations', 'Entity Model Features + Entity Texture Features (mods)'],
  ['better-leaves', 'Nature'], ['dramatic-skys', 'Nature', 'OptiFine or a sky mod'], ['default-dark-mode', 'Interface'], ['enchant-icons-countxd', 'Interface'],
  ['visible-ores', 'Caves'], ['new-glowing-ores', 'Caves', 'a mod for glowing textures (e.g. Continuity + LambDynamicLights)'], ['fullbright-ub', 'Caves'], ['nofog', 'Caves'],
  ['low-fire-pack', 'PvP'], ['clear-glass', 'Building'], ['fast-better-grass', 'Nature', 'Continuity or OptiFine (connected textures)'],
];
/** Bedrock packs elsewhere (Modrinth is Java only): links to their own pages. */
export const BEDROCK_LINKS = [
  ['Faithful for Bedrock', 'https://faithfulpack.net/', 'The classic 32× look, made for Bedrock too.'],
  ['CurseForge: Bedrock texture packs', 'https://www.curseforge.com/minecraft-bedrock/texture-packs', 'Thousands of Bedrock packs, most downloaded first.'],
  ['Minecraft Marketplace', 'https://www.minecraft.net/en-us/marketplace', 'Mojang\'s own store, inside the game too.'],
];

// ---- pixels: `img` is { data: RGBA bytes, width, height } (an ImageData); changed in place ----
function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2; const d = mx - mn;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function rgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12; const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const each = (img, fn) => { const d = img.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const out = fn(d[i], d[i + 1], d[i + 2], i); if (out) { d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; } } return img; };

/** Netherite in another colour: its shades kept (dark to light), its hue `hue`, its colour stronger. */
export const recolor = (img, hue) => each(img, (r, g, b) => { const [, s, l] = hsl(r, g, b); return rgb(hue, clamp(0.3 + s * 0.9 + (0.5 - Math.abs(l - 0.4)) * 0.3, 0, 0.85), clamp(l * 1.08)); });
/** Ores' specks (the coloured pixels; coal's the darkest) brighter and stronger; the stone around them left alone. */
export function vivid(img, coal = false) {
  return each(img, (r, g, b) => { const [h, s, l] = hsl(r, g, b);
    if (coal) return l < 0.2 ? [8, 8, 8] : null;
    if (s < 0.18) return null; return rgb(h, clamp(s * 1.45 + 0.1), clamp(l * 1.2 + 0.06, 0, 0.9)); });
}
/** A 1-pixel border in a colour ("#rrggbb") round the whole texture (each frame, for animated strips). */
export function outline(img, color) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)); const { width: w, height: h, data } = img; const fh = Math.min(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x && x < w - 1 && y % fh && (y + 1) % fh) continue; const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
  return img;
}
/**
 * Glass without its streaks: the frame kept, the inside one even tint (its most common colour), so plain glass is
 * clear and stained glass keeps its colour.
 */
export function clearGlass(img) {
  const { width: w, height: h, data } = img; const seen = new Map();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4; const k = data[i + 3] ? `${data[i]},${data[i + 1]},${data[i + 2]},${data[i + 3]}` : '0,0,0,0'; seen.set(k, (seen.get(k) ?? 0) + 1); }
  const [r, g, b, a] = [...seen].sort((p, q) => q[1] - p[1])[0][0].split(',').map(Number);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a; }
  return img;
}
/** The pumpkin overlay faded to a faint edge (a fifth of its darkness). */
export const fade = (img, keep = 0.2) => { const d = img.data; for (let i = 3; i < d.length; i += 4) d[i] = Math.round(d[i] * keep); return img; };
/** Colour maps (grass, foliage) richer: more saturated, a touch lighter. */
export const lush = (img) => each(img, (r, g, b) => { const [h, s, l] = hsl(r, g, b); return rgb(h, clamp(s * 1.3 + 0.05), clamp(l * 1.04)); });

/** A hue's bright colour, "#rrggbb" (a coloured netherite's outline). */
export const hueColor = (hue) => `#${rgb(hue, 0.75, 0.55).map((v) => v.toString(16).padStart(2, '0')).join('')}`;

// ---- packs ----
export function uuid(rand = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const b = rand(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
/** Java's pack.mcmeta: one pack for 1.21 → 26.3, declared as current packs on Modrinth do (supported_formats for before 1.21.9, min/max formats from it on). */
export const JAVA_RANGE = 'Java 1.21 to 26.3';
export const javaMeta = (description) => JSON.stringify({ pack: { pack_format: 34, supported_formats: [34, 64], min_format: [34, 0], max_format: [97, 1], description } }, null, 2);
/** Bedrock's manifest.json (its own new ids each build). */
export const bedrockManifest = (name, description, id = uuid) => JSON.stringify({ format_version: 2, header: { name, description, uuid: id(), version: [1, 0, 0], min_engine_version: [1, 20, 0] }, modules: [{ type: 'resources', uuid: id(), version: [1, 0, 0] }] }, null, 2);

/** The texture jobs for some features: [{ src (Bedrock texture under textures/), java: [paths], job: { kind, … } }]. */
export function jobs(features, { netheriteHue = 214 } = {}) {
  const out = []; const on = new Set(features); const ores = on.has('vivid') || on.has('outline');
  if (on.has('netherite')) for (const [src, java] of NETHERITE) out.push({ src, java, job: { kind: 'recolor', hue: netheriteHue } });
  for (const [src, java, color] of ORES) {
    // (Ancient debris is netherite's ore: with coloured netherite it takes the same colour and shades as the rest of it
    // (not brightened further, which would make it neon), its outline in that colour.)
    const debris = /ancient_debris/.test(src) && on.has('netherite');
    if (!ores && !debris) continue;
    out.push({ src, java, job: { kind: 'ore', ...(debris ? { hue: netheriteHue } : {}), vivid: on.has('vivid') && !debris, outline: on.has('outline') ? (debris ? hueColor(netheriteHue) : color) : '', coal: /coal/.test(src) } });
  }
  if (on.has('glass')) for (const [src, java] of GLASS) out.push({ src, java, job: { kind: 'glass' } });
  if (on.has('lush')) for (const [src, java] of COLORMAPS) out.push({ src, java, job: { kind: 'lush' } });
  if (on.has('pumpkin')) for (const [src, java] of PUMPKIN) out.push({ src, java, job: { kind: 'fade' } });
  return out;
}
/** One job's pixel work on a texture (in place). */
export function apply(img, job) {
  if (job.kind === 'recolor') return recolor(img, job.hue);
  if (job.kind === 'ore') { if (job.hue != null) recolor(img, job.hue); if (job.vivid) vivid(img, job.coal); if (job.outline) outline(img, job.outline); return img; }
  if (job.kind === 'glass') return clearGlass(img);
  if (job.kind === 'lush') return lush(img);
  if (job.kind === 'fade') return fade(img);
  return img;
}

/** Bedrock's no-Nether-fog files: the fog (fogs/…), Mojang's own client biomes (`vanilla`: id → its JSON) with only their fog changed, and biomes_client.json for older versions. → [{ name, text }]. */
export function noFogFiles(vanilla = {}) {
  const fog = { format_version: '1.16.100', 'minecraft:fog_settings': { description: { identifier: 'command_center:nether_clear' }, distance: {
    air: { fog_start: 0.9, fog_end: 1.0, fog_color: '#330808', render_distance_type: 'render' },
    weather: { fog_start: 0.9, fog_end: 1.0, fog_color: '#330808', render_distance_type: 'render' } } } };
  const files = [{ name: 'fogs/command_center_nether_clear.json', text: JSON.stringify(fog, null, 2) }];
  for (const [id] of NETHER_BIOMES) {
    const v = vanilla[id]; if (!v?.['minecraft:client_biome']) continue;
    const copy = JSON.parse(JSON.stringify(v)); const comps = (copy['minecraft:client_biome'].components ??= {});
    comps['minecraft:fog_appearance'] = { fog_identifier: 'command_center:nether_clear' };
    files.push({ name: `biomes/${id}.client_biome.json`, text: JSON.stringify(copy, null, 2) });
  }
  files.push({ name: 'biomes_client.json', text: JSON.stringify({ biomes: Object.fromEntries(NETHER_BIOMES.map(([id, water]) => [`minecraft:${id}`, { water_surface_color: water, fog_identifier: 'command_center:nether_clear', inherit_from_prior_fog: false }])) }, null, 2) });
  return files;
}
/** A pack's name from its features ("Command: Vivid ores + Clear glass"; the Favourites by name). */
export function packName(features, hueName = '') {
  const names = features.map((f) => (f === 'netherite' ? `${hueName || 'Coloured'} netherite` : FEATURES.find((x) => x.id === f)?.name ?? f));
  return FAVOURITES.every((f) => features.includes(f)) && features.length === FAVOURITES.length ? 'Command Favourites' : `Command: ${names.join(' + ')}`;
}
export const fileName = (name, edition) => `${name.replace(/^Command:?\s*/, 'CC ').replace(/[^\w +-]+/g, '').replace(/\s+/g, ' ').trim()}${edition === 'java' ? '.zip' : '.mcpack'}`;
/** A Modrinth version for a game version: the newest that lists it, its main file. → { name, url, size, file } | null. */
export function pickVersion(versions = [], game = '') {
  const v = versions.find((x) => (x.game_versions ?? []).includes(game) && (x.loaders ?? []).includes('minecraft')) ?? null; if (!v) return null;
  const f = v.files.find((x) => x.primary) ?? v.files[0]; return f ? { name: v.name || v.version_number, url: f.url, size: f.size, file: f.filename } : null;
}
