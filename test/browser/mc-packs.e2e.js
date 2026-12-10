// Minecraft → Resource Packs (`npm run test:web`), with Mojang's samples and Modrinth stood in for.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let server; let browser; let origin;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = path.startsWith(BASE) ? path.slice(BASE.length) || 'index.html' : null;
    try { res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(await readFile(join(WEB, rel))); } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

import { readFileSync } from 'node:fs';

const PNG = readFileSync(join(WEB, 'apps/gameoflife/icon-32.png'));
const PROJECTS = [{ slug: 'faithful-32x', title: 'Faithful 32x', description: 'The classic', downloads: 5.5e6, icon_url: null }, { slug: 'bare-bones', title: 'Bare Bones', description: 'Trailer style', downloads: 8.2e6, icon_url: null }];
async function open() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  const seen = []; await context.route(/^https:\/\//, async (r) => {
    const u = new URL(r.request().url()); seen.push(u.href);
    if (u.hostname === 'raw.githubusercontent.com') {
      if (u.pathname.endsWith('.png')) return r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG });
      const id = u.pathname.match(/biomes\/(\w+)\.client_biome\.json$/)?.[1];
      if (id) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ format_version: '1.21.120', 'minecraft:client_biome': { description: { identifier: `minecraft:${id}` }, components: { 'minecraft:fog_appearance': { fog_identifier: `minecraft:fog_${id}` } } } }) });
    }
    if (u.hostname === 'api.modrinth.com') {
      const j = (b) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
      if (u.pathname === '/v2/tag/game_version') return j([{ version: '26.3', version_type: 'release' }, { version: '26.3-rc1', version_type: 'snapshot' }, { version: '1.21.4', version_type: 'release' }]);
      if (u.pathname === '/v2/projects') return j(PROJECTS.filter((p) => JSON.parse(u.searchParams.get('ids')).includes(p.slug)));
      const slug = u.pathname.match(/^\/v2\/project\/([\w-]+)\/version$/)?.[1];
      if (slug) return j(slug === 'bare-bones' ? [] : [{ name: `${slug} 1.0`, game_versions: JSON.parse(u.searchParams.get('game_versions')), loaders: ['minecraft'], files: [{ primary: true, url: `https://cdn.modrinth.com/data/x/${slug}.zip`, size: 3 * 1024 * 1024, filename: `${slug}.zip` }] }]);
      if (u.pathname === '/v2/search') return j({ hits: [{ slug: 'faithful-32x' }] });
    }
    return r.abort();
  });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/mcpacks`); await page.locator('.mp').waitFor();
  return { context, page, errors, seen };
}
async function unzip(page, dl) {
  const { readZip } = await import('../../web/lib/zip.js'); const files = await readZip(new Uint8Array(readFileSync(await dl.path())));
  return Object.fromEntries(files.map((f) => [f.name, f.bytes]));
}

test('Resource Packs: ★ Favourites for Bedrock (no Nether fog included), and a purple-netherite Java pack, built from Mojang\'s textures', async () => {
  const { context, page, errors, seen } = await open();
  await page.getByRole('tab', { name: 'Bedrock', exact: true }).click();
  await page.getByRole('button', { name: 'Build Favourites' }).click(); await page.locator('.mp-file').waitFor();
  assert.match(await page.locator('.mp-file').textContent(), /CC Favourites\.mcpack.*40 textures/);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.mp-file').getByRole('button', { name: 'Save' }).click()]);
  const zip = await unzip(page, dl); const names = Object.keys(zip);
  for (const n of ['manifest.json', 'pack_icon.png', 'textures/blocks/diamond_ore.png', 'textures/blocks/deepslate/deepslate_gold_ore.png', 'textures/blocks/glass_silver.png', 'textures/colormap/grass.png', 'textures/misc/pumpkinblur.png', 'fogs/command_center_nether_clear.json', 'biomes/hell.client_biome.json', 'biomes/soulsand_valley.client_biome.json', 'biomes_client.json']) assert.ok(names.includes(n), n);
  const man = JSON.parse(new TextDecoder().decode(zip['manifest.json'])); assert.equal(man.header.name, 'Command Favourites'); assert.equal(man.modules[0].type, 'resources');
  assert.equal(JSON.parse(new TextDecoder().decode(zip['biomes/hell.client_biome.json']))['minecraft:client_biome'].components['minecraft:fog_appearance'].fog_identifier, 'command_center:nether_clear');
  assert.ok(seen.some((u) => u.endsWith('/resource_pack/textures/blocks/diamond_ore.png')));
  // Java: one feature, purple netherite, its own pack; the Java extras from Modrinth beside it.
  await page.getByRole('tab', { name: 'Java', exact: true }).click();
  assert.equal(await page.getByRole('checkbox', { name: 'No Nether fog' }).count(), 0, 'not a Java texture feature');
  for (const n of ['Vivid ores', 'Lush nature colours', 'Clear glass', 'Clear pumpkin view']) await page.getByRole('checkbox', { name: n }).uncheck();
  await page.getByRole('checkbox', { name: 'Coloured netherite' }).check(); await page.getByRole('radio', { name: 'Purple' }).click();
  await page.getByRole('button', { name: 'Build Java pack' }).click(); await page.locator('.mp-file').waitFor();
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.locator('.mp-file').getByRole('button', { name: 'Save' }).click()]);
  assert.equal(dl2.suggestedFilename(), 'CC Purple netherite.zip');
  const j = await unzip(page, dl2);
  for (const n of ['pack.mcmeta', 'pack.png', 'assets/minecraft/textures/item/netherite_ingot.png', 'assets/minecraft/textures/block/netherite_block.png', 'assets/minecraft/textures/models/armor/netherite_layer_1.png', 'assets/minecraft/textures/entity/equipment/humanoid/netherite.png', 'assets/minecraft/textures/entity/equipment/humanoid_leggings/netherite.png']) assert.ok(j[n], n);
  assert.equal(JSON.parse(new TextDecoder().decode(j['pack.mcmeta'])).pack.pack_format, 34);
  await page.locator('.mp-extras .mp-row').first().waitFor(); assert.equal(await page.locator('.mp-extras .mp-row').count(), 3);
  assert.deepEqual(errors, []); await context.close();
});

test('Resource Packs: popular Java packs from Modrinth for the chosen version (or not yet), search; Bedrock links instead', async () => {
  const { context, page, errors } = await open();
  await page.getByRole('tab', { name: 'Popular', exact: true }).click();
  const faithful = page.locator('.mp-row', { hasText: 'Faithful 32x' }); await faithful.locator('a.btn').waitFor();
  assert.equal(await faithful.locator('a.btn').getAttribute('href'), 'https://cdn.modrinth.com/data/x/faithful-32x.zip'); assert.match(await faithful.textContent(), /5\.5M downloads.*3 MB/);
  await page.locator('.mp-row', { hasText: 'Bare Bones' }).getByText('Not for 26.3').waitFor();
  assert.deepEqual(await page.locator('.mp-ver option').allTextContents(), ['26.3', '1.21.4'], 'releases only');
  await page.getByLabel('Game version').selectOption('1.21.4'); await page.locator('.mp-row', { hasText: 'Bare Bones' }).getByText('Not for 1.21.4').waitFor();
  await page.getByLabel('Search resource packs').fill('faithful'); await page.getByLabel('Search resource packs').press('Enter');
  await page.getByRole('heading', { name: 'Found for 1.21.4' }).waitFor();
  await page.getByRole('tab', { name: 'Bedrock', exact: true }).click(); await page.getByRole('tab', { name: 'Find packs' }).click();
  assert.ok(await page.getByRole('link', { name: 'Faithful for Bedrock' }).count());
  assert.deepEqual(errors, []); await context.close();
});

test('Make your own: a photo as a block and a painting, through the photo editor (square / the painting\'s shape); kept; built for Bedrock (the atlas) and Java', async () => {
  const { context, page, errors } = await open();
  const photo = Buffer.from(await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#e03131'; g.fillRect(0, 0, 150, 200); g.fillStyle = '#1971c2'; g.fillRect(150, 0, 150, 200); return [...new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg'))).arrayBuffer())]; }));
  await page.getByRole('tab', { name: 'Make your own' }).click();
  await page.getByLabel('Find what to replace').fill('dirt'); await page.getByRole('button', { name: 'Dirt', exact: true }).click();
  await page.locator('input[aria-label="Choose a photo"]').setInputFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: photo });
  const dlg = page.getByRole('dialog', { name: 'Your Dirt' }); await dlg.waitFor();
  assert.ok(await dlg.getByRole('button', { name: 'Square' }).count(), 'square frame offered');
  await dlg.getByRole('button', { name: 'Done' }).click(); await page.locator('canvas.mk-preview').waitFor();
  await page.getByLabel('Pixels per block').selectOption('16'); await page.getByRole('button', { name: 'Use it' }).click(); await page.locator('.mk-chip', { hasText: 'Dirt' }).waitFor();
  await page.getByRole('tab', { name: 'Paintings' }).click(); await page.getByRole('button', { name: 'Skeleton', exact: true }).click();
  await page.locator('input[aria-label="Choose a photo"]').setInputFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: photo });
  const d2 = page.getByRole('dialog', { name: 'Your Skeleton' }); await d2.waitFor(); assert.ok(await d2.getByRole('button', { name: '4×3 painting' }).count());
  await d2.getByRole('button', { name: 'Done' }).click(); await page.locator('canvas.mk-preview').waitFor(); await page.getByRole('button', { name: 'Use it' }).click();
  await page.locator('.mk-pack h3', { hasText: '2 textures' }).waitFor();
  // (Kept on this phone: still there after a reload.)
  await page.reload(); await page.getByRole('tab', { name: 'Make your own' }).click(); await page.locator('.mk-pack').waitFor();
  assert.deepEqual(await page.locator('.mk-chip').allTextContents(), ['Dirt', 'Skeleton']);
  await page.getByRole('tab', { name: 'Bedrock', exact: true }).click(); await page.getByRole('button', { name: 'Build Bedrock pack' }).click();
  await page.locator('.mk-pack .mp-file', { hasText: '.mcpack' }).waitFor();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.mk-pack').getByRole('button', { name: 'Save' }).click()]);
  const b = await unzip(page, dl); assert.deepEqual(Object.keys(b).sort(), ['manifest.json', 'pack_icon.png', 'textures/blocks/dirt.png', 'textures/painting/kz.png']);
  const size = (bytes) => [new DataView(bytes.buffer, bytes.byteOffset).getUint32(16), new DataView(bytes.buffer, bytes.byteOffset).getUint32(20)];
  assert.deepEqual(size(b['textures/blocks/dirt.png']), [16, 16]); assert.deepEqual(size(b['textures/painting/kz.png']), [1024, 1024], 'the atlas scaled to the 64-pixel painting');
  await page.getByRole('tab', { name: 'Java', exact: true }).click(); assert.equal(await page.locator('.mk-pack .mp-file').count(), 0, 'Bedrock\'s pack not offered for Java');
  await page.getByRole('button', { name: 'Build Java pack' }).click(); await page.locator('.mk-pack .mp-file', { hasText: '.zip' }).waitFor();
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.locator('.mk-pack').getByRole('button', { name: 'Save' }).click()]);
  const j = await unzip(page, dl2); assert.deepEqual(Object.keys(j).sort(), ['assets/minecraft/textures/block/dirt.png', 'assets/minecraft/textures/painting/skeleton.png', 'pack.mcmeta', 'pack.png']);
  assert.deepEqual(size(j['assets/minecraft/textures/painting/skeleton.png']), [256, 192]);
  assert.deepEqual(errors, []); await context.close();
});

test('Make your own → Build from scratch: a 16 × 16 grid coloured in (fill, a box, the pen, mirrored, undo and redo, picking a colour), kept, edited again and built into the pack', async () => {
  const { context, page, errors } = await open();
  await page.getByRole('tab', { name: 'Make your own' }).click();
  await page.getByLabel('Find what to replace').fill('dirt'); await page.getByRole('button', { name: 'Dirt', exact: true }).click();
  assert.ok(await page.getByRole('button', { name: 'Choose a photo' }).count(), 'a photo is still one way');
  await page.getByRole('button', { name: 'Build from scratch' }).click();
  const dlg = page.getByRole('dialog', { name: 'Draw your Dirt' }); await dlg.waitFor();
  assert.equal(await dlg.getByRole('img', { name: 'The grid: 16 × 16 pixels' }).count(), 1);
  assert.equal(await dlg.getByRole('img', { name: /Tiled/ }).count(), 1, 'a block shows tiled');
  const g = await dlg.locator('.px-grid').boundingBox(); const c = g.width / 16; const at = (x, y) => [g.x + (x + 0.5) * c, g.y + (y + 0.5) * c];
  const tap = async (x, y) => { const [px, py] = at(x, y); await page.mouse.click(px, py); };
  const drag = async (a, b) => { await page.mouse.move(...at(...a)); await page.mouse.down(); await page.mouse.move(...at(...b), { steps: 6 }); await page.mouse.up(); };
  // Fill all of it brown, a filled blue box, a red pen line mirrored to the other side.
  await dlg.getByRole('button', { name: 'Colour #835432' }).click(); await dlg.getByRole('button', { name: 'Fill' }).click(); await tap(0, 0);
  await dlg.getByRole('button', { name: 'Colour #3c44aa' }).click(); await dlg.getByRole('button', { name: 'Box' }).click(); await dlg.getByLabel('Filled shapes').check(); await drag([2, 2], [5, 5]);
  await dlg.getByLabel('Mirror').check(); await dlg.getByRole('button', { name: 'Colour #b02e26' }).click(); await dlg.getByRole('button', { name: 'Pen' }).click(); await drag([0, 10], [3, 10]);
  // A mistake taken back and put back again; Pick takes a colour off the grid.
  await dlg.getByRole('button', { name: 'Eraser' }).click(); await tap(8, 0);
  await dlg.getByRole('button', { name: 'Undo' }).click(); await dlg.getByRole('button', { name: 'Redo' }).click(); await dlg.getByRole('button', { name: 'Undo' }).click();
  await dlg.getByRole('button', { name: 'Pick colour' }).click(); await tap(3, 3);
  assert.match(await dlg.locator('.px-note').textContent(), /Picked #3c44aa/);
  assert.equal(await dlg.getByRole('button', { name: 'Pen' }).getAttribute('aria-pressed'), 'true', 'back to the pen');
  await dlg.getByRole('button', { name: 'Done' }).click(); await page.locator('canvas.mk-preview').waitFor();
  assert.equal(await page.getByLabel('Pixels per block').count(), 0, 'a drawing keeps its own size'); await page.getByText('Drawn 16 × 16 pixels per block.').waitFor();
  await page.getByRole('button', { name: 'Use it' }).click(); await page.locator('.mk-chip', { hasText: 'Dirt' }).waitFor();
  // (Edit it again: the drawing comes back; Mojang's to start from; cancelled leaves it as it was.)
  await page.locator('.mk-chip', { hasText: 'Dirt' }).click(); await page.getByRole('button', { name: 'Edit the drawing' }).click();
  const d2 = page.getByRole('dialog', { name: 'Draw your Dirt' }); await d2.waitFor();
  await d2.getByRole('button', { name: 'Start from Mojang\'s' }).click(); await d2.getByText('Mojang\'s texture, to change as you like.').waitFor();
  await d2.getByRole('button', { name: 'Cancel' }).click(); await d2.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Build Java pack' }).click(); await page.locator('.mk-pack .mp-file', { hasText: '.zip' }).waitFor();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.mk-pack').getByRole('button', { name: 'Save' }).click()]);
  const j = await unzip(page, dl); const bytes = j['assets/minecraft/textures/block/dirt.png']; assert.ok(bytes);
  const px = await page.evaluate(async (b) => { const bmp = await createImageBitmap(new Blob([new Uint8Array(b)], { type: 'image/png' })); const cv = new OffscreenCanvas(bmp.width, bmp.height); const g2 = cv.getContext('2d'); g2.drawImage(bmp, 0, 0); const d = g2.getImageData(0, 0, bmp.width, bmp.height).data; const hex = (x, y) => { const i = (y * bmp.width + x) * 4; return `#${[d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}/${d[i + 3]}`; }; return { w: bmp.width, h: bmp.height, bg: hex(0, 0), box: hex(4, 4), edge: hex(6, 6), pen: hex(1, 10), mirror: hex(14, 10), undone: hex(8, 0) }; }, [...bytes]);
  assert.deepEqual(px, { w: 16, h: 16, bg: '#835432/255', box: '#3c44aa/255', edge: '#835432/255', pen: '#b02e26/255', mirror: '#b02e26/255', undone: '#835432/255' });
  assert.deepEqual(errors, []); await context.close();
});

test('Minecraft → Behavior Packs: requests written, kept on the phone (apart from Suggest Improvements), copied out as text, deleted', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await page.goto(`${origin}${BASE}index.html#/minecraft`); await page.getByRole('link', { name: /Behavior Packs/ }).click();
  const box = page.getByLabel('Behavior pack request'); await box.waitFor();
  await box.fill('Zombies don\'t burn in daylight'); await page.getByRole('button', { name: 'Save request' }).click();
  await box.fill('Creepers drop a firework star\nas well as gunpowder'); await page.getByRole('button', { name: 'Save request' }).click();
  assert.deepEqual(await page.locator('.bp-row .bp-body > span:first-child').allTextContents(), ['Creepers drop a firework star\nas well as gunpowder', 'Zombies don\'t burn in daylight']);
  await page.getByRole('button', { name: '📋 Copy all' }).click(); await page.getByText('Copied: all of them, as text.').waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^# Command: Minecraft behavior pack requests[\s\S]*\): Zombies don't burn in daylight\n- \[ \] \d{4}-\d\d-\d\d \(b\w+\): Creepers drop a firework star \/ as well as gunpowder/);
  await page.reload(); await page.locator('.bp-row').nth(1).waitFor();
  await page.getByRole('button', { name: /Delete request: Zombies/ }).click(); await page.waitForFunction(() => document.querySelectorAll('.bp-row').length === 1);
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('cc.mcbehavior'))).length, 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('cc.suggestions')), null, 'Settings\' suggestions untouched');
  assert.deepEqual(errors, []); await context.close();
});
