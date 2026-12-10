// Minecraft → Farms (once WorldAtlas' Tutorials): reached from the Minecraft app; the farms it starts with (3D, supply list, space needed);
// a new design drawn layer by layer (palette, search, air), its supply list, a video link; kept after a reload.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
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

test('Farms: from the Minecraft app (WorldAtlas just the map, back to Minecraft); a farm\'s 3D view, supply list and size; a design drawn layer by layer, kept after a reload', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  // Minecraft: WorldAtlas, Farms and Design. WorldAtlas is just the map now (no Tutorials), back to Minecraft.
  await page.goto(`${origin}${BASE}index.html#/minecraft`);
  await page.locator('.hub-grid .app-name').nth(3).waitFor(); // (the hub is drawn once its module loads)
  assert.deepEqual(await page.$$eval('.hub-grid .app-name', (els) => els.map((e) => e.textContent)), ['WorldAtlas', 'Farms', 'Design', 'Resource Packs', 'Behavior Packs', 'Map Art Builder']);
  await page.getByRole('link', { name: /WorldAtlas/ }).click();
  await page.waitForURL(/apps\/worldatlas\/index\.html/);
  assert.equal(await page.getByRole('link', { name: '📚 Tutorials' }).count(), 0);
  await page.getByRole('link', { name: '‹ Minecraft' }).click();
  await page.getByRole('link', { name: /Farms/ }).click();
  await page.getByRole('heading', { name: 'Farms' }).waitFor();
  assert.ok(await page.locator('.card').count() >= 5, 'the farms it starts with');
  // A farm: its 3D view drawn, the space it takes, its supply list, built up layer by layer.
  await page.getByRole('button', { name: /Automatic Sugar Cane Farm/ }).click();
  await page.getByText('Space needed').waitFor();
  assert.deepEqual(await page.locator('.dim strong').allTextContents(), ['10', '4', '5']);
  const supply = await page.locator('.supply').textContent(); assert.match(supply, /Piston8/); assert.match(supply, /Observer8/); assert.match(supply, /Plants \(shown grown\)/);
  const painted = () => page.locator('.view3d canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  const all = await painted(); assert.ok(all > 1000, 'drawn in 3D');
  await page.getByLabel('Layers shown').fill('1'); assert.ok((await painted()) < all, 'fewer layers, less of it');
  assert.ok(await page.getByRole('link', { name: 'Videos (YouTube)' }).count());
  // A new design: 3×3, two layers.
  await page.getByRole('button', { name: '‹ Farms' }).click();
  await page.getByRole('button', { name: '+ New' }).click();
  await page.getByLabel('Name').fill('My hut'); await page.getByLabel('Name').dispatchEvent('change');
  await page.getByLabel('Width').fill('3'); await page.getByLabel('Depth').fill('3'); await page.getByLabel('Layers').fill('2');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByPlaceholder('https://youtube.com/…').fill('https://youtu.be/dQw4w9WgXcQ'); await page.getByLabel('Link title').fill('Build video');
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  // Layer 1 all cobblestone (from the palette); one block taken out (air).
  await page.getByRole('button', { name: 'Cobblestone', exact: true }).click();
  await page.getByRole('button', { name: /Fill layer with Cobblestone/ }).click();
  await page.getByRole('button', { name: '⬚ Air (erase)' }).click();
  { const g = page.locator('.ed-grid'); const b = await g.boundingBox(); await g.click({ position: { x: b.width / 6, y: b.height / 6 } }); }
  // Layer 2: one block found by search.
  await page.getByRole('button', { name: 'Layer above', exact: true }).click();
  await page.getByLabel('Search all blocks').fill('crafting');
  await page.getByRole('button', { name: 'Crafting Table' }).click();
  { const g = page.locator('.ed-grid'); const b = await g.boundingBox(); await g.click({ position: { x: b.width / 2, y: b.height / 2 } }); }
  await page.getByRole('button', { name: '‹ Done' }).click();
  await page.getByRole('heading', { name: 'My hut' }).waitFor();
  const s2 = await page.locator('.supply').textContent(); assert.match(s2, /Cobblestone8/); assert.match(s2, /Crafting Table1/);
  // Kept after a reload.
  await page.reload(); await page.getByRole('button', { name: /My hut/ }).click();
  assert.match(await page.locator('.supply').textContent(), /Cobblestone8.*Crafting Table1/);
  assert.equal(await page.getByRole('link', { name: 'Build video' }).getAttribute('href'), 'https://youtu.be/dQw4w9WgXcQ');
  assert.deepEqual(errors, []);
  await page.close();
});

test('Minecraft → Design: a picture made into blocks, Standard and Large; materials, the placement map by section, row by row, saved', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/minecraft`);
  await page.getByRole('link', { name: /Design/ }).click();
  await page.waitForURL(/#\/mcdesign$/);
  // (A picture: a red sky over a blue sea, a white sun, 800 × 450.)
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 800; c.height = 450; const x = c.getContext('2d'); x.fillStyle = '#a12722'; x.fillRect(0, 0, 800, 225); x.fillStyle = '#2c2e8f'; x.fillRect(0, 225, 800, 225); x.fillStyle = '#f4f4f4'; x.beginPath(); x.arc(400, 120, 60, 0, Math.PI * 2); x.fill(); const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]; });
  await page.locator('#mcd-photo').setInputFiles({ name: 'sunset.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await page.getByRole('tab', { name: 'Standard · 64×36' }).waitFor();
  const stats = async () => (await page.locator('.mcd-stats').innerText()).replace(/\s+/g, ' ');
  assert.match(await stats(), /^64×36 blocks wide × high 2,304 blocks \d+ kinds 1\.3 shulker boxes$/);
  const names = await page.locator('.mcd-mats tbody td:nth-child(2)').allTextContents();
  assert.ok(names.slice(0, 3).some((n) => /Red/.test(n)) && names.slice(0, 3).some((n) => /Blue/.test(n)) && names.some((n) => /White/.test(n)), names.join(', '));
  assert.match(await page.locator('.mcd-mats tfoot').innerText(), /2,304/);
  // The placement map: 4 × 3 sections of 16 (a wall: rows from the bottom); a section's rows spelled out.
  await page.getByText(/In 12 sections of 16 × 16/).waitFor();
  assert.match(await page.locator('.mcd-sec strong').textContent(), /^Section A3: columns 1–16, rows 21–36$/);
  const rows = page.locator('.mcd-rows li'); assert.equal(await rows.count(), 16);
  assert.match(await rows.first().textContent(), /^Row 21: .*16 Red/);
  // Large: twice the detail.
  await page.getByRole('tab', { name: 'Large · 128×72' }).click();
  assert.match(await stats(), /^128×72 blocks wide × high 9,216 blocks \d+ kinds 5\.3 shulker boxes$/);
  // Saved: the materials list.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '📋 Save the materials list' }).click()]);
  assert.equal(dl.suggestedFilename(), 'sunset-large-materials.csv');
  const csv = (await import('node:fs')).readFileSync(await dl.path(), 'utf8'); assert.match(csv, /^Code,Block,Blocks,Stacks\nA,"/); assert.match(csv, /In all,9216/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Minecraft → Design → 🧊 3D model: a checked .mapart3d.json, the same each time, top = the design; 128 × 128 in under 2 s at phone speed', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/mcdesign`);
  // (A square picture with detail: stripes of colour and light, 512 × 512, so Large is 128 × 128.)
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'); for (let i = 0; i < 16; i++) { x.fillStyle = `hsl(${i * 23}, 70%, ${20 + (i % 5) * 15}%)`; x.fillRect(0, i * 32, 512, 32); } x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]; });
  await page.locator('#mcd-photo').setInputFiles({ name: 'stripes.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await page.getByRole('tab', { name: 'Large · 128×128' }).click();
  // The 2D design is as it was; the 3D model is below it, with its size.
  assert.match((await page.locator('.mcd-stats').innerText()).replace(/\s+/g, ' '), /^128×128 blocks wide × high 16,384 blocks/);
  await page.getByRole('heading', { name: '🧊 3D model' }).waitFor();
  assert.match(await page.getByLabel('3D model size').textContent(), /^128 wide × 8 high × 128 deep · [\d,]+ blocks \(16,384 design \+ [\d,]+ filler\)$/);
  await page.getByLabel('Tallest').selectOption('32'); await page.getByLabel('Steps').selectOption('0'); await page.getByLabel('Shape').selectOption('solid');
  assert.match(await page.getByLabel('3D model size').textContent(), /^128 wide × 32 high × 128 deep · [\d,]+ blocks$/);
  // At about a phone's speed (the CPU slowed 4×): saved, checked, timed.
  const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const save = async () => { const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '🧊 Save the 3D model' }).click()]); await page.getByText(/^Saved stripes-large\.mapart3d\.json/).waitFor(); return dl; };
  const dl1 = await save();
  const secs = Number((await page.getByText(/^Saved stripes-large/).textContent()).match(/made in ([\d.]+) s/)[1]);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log(`# 128×128 solid, 32 high, CPU 4× slower: ${secs} s`);
  assert.ok(secs < 2, `${secs} s`);
  assert.equal(dl1.suggestedFilename(), 'stripes-large.mapart3d.json');
  const fs = await import('node:fs'); const a = fs.readFileSync(await dl1.path());
  const dl2 = await save(); const b = fs.readFileSync(await dl2.path());
  assert.ok(a.equals(b), 'the same picture and settings: the same bytes');
  const { validateModel } = await import('../../web/apps/minecraft/design-3d.js');
  const m = JSON.parse(a.toString('utf8')); validateModel(m);
  assert.deepEqual(m.size, [128, 32, 128]); assert.equal(m.format, 'mapart-3d'); assert.equal(m.version, 1);
  // (From above: the picture's top-left white square is at the north-west corner, x 0–15, z 0–15.)
  const top = new Map(); for (const [x, y, z, i] of m.blocks) { const k = z * 128 + x; if (!top.has(k) || y > top.get(k)[0]) top.set(k, [y, m.palette[i]]); }
  assert.equal(top.size, 128 * 128);
  for (const [x, z] of [[2, 2], [10, 12]]) assert.match(top.get(z * 128 + x)[1], /white|snow|quartz/, `${x},${z}`);
  assert.doesNotMatch(top.get(2 * 128 + 100)[1], /white|snow|quartz/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Minecraft → Map Art Builder: 🔑 a code for the permanent add-on (and the add-on itself), 📦 an add-on file; designs sent from Design (flat and 3D)', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/minecraft`);
  await page.getByRole('link', { name: /Map Art Builder/ }).click();
  await page.waitForURL(/#\/mapart$/);
  await page.getByText('Choose a photo, open or paste a block map').waitFor();
  // 🖼 Upload a photo: the photo picker, then the photo in blocks (128 wide) with its code.
  const photo = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#2c2e8f'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#f1af15'; x.fillRect(64, 32, 128, 64); const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: '🖼 Upload a photo' }).click()]);
  await chooser.setFiles({ name: 'flag.png', mimeType: 'image/png', buffer: Buffer.from(photo) });
  await page.getByText('Your photo').waitFor();
  assert.match(await page.getByLabel('The art', { exact: true }).textContent(), /^128 × 64 · 8,192 blocks/);
  assert.match(await page.getByLabel('Code size').textContent(), /^1 command/);
  await page.getByRole('button', { name: '🖼 Upload another photo' }).waitFor();
  await page.reload(); await page.getByText('Choose a photo, open or paste a block map').waitFor();
  await page.getByRole('button', { name: 'Try a sample' }).click();
  assert.match(await page.getByLabel('The art', { exact: true }).textContent(), /^32 × 32 · 1,024 blocks · 11 kinds$/);
  // 🔑 Code (the first tab): one command, copied; it reads back as the same picture.
  assert.equal(await page.getByRole('tab', { name: '🔑 Code' }).getAttribute('aria-selected'), 'true');
  assert.match(await page.getByLabel('Code size').textContent(), /^1 command · \d+ characters · 11 kinds$/);
  const cmd = await page.locator('.mab-code .mab-cmd').textContent(); assert.match(cmd, /^\/mapart:build [一-跿]+$/);
  await page.getByRole('button', { name: 'Copy command 1' }).click(); await page.getByText(/^Copied: paste it/).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), cmd);
  const { codeToArt } = await import('../../web/apps/minecraft/mapcode.js');
  const a = codeToArt(cmd.slice('/mapart:build '.length)); assert.deepEqual([a.w, a.h, a.wall, a.support, new Set(a.blocks).size], [32, 32, false, true, 11]);
  // Fewer kinds of block: a shorter code, the preview as it'll be built; plain characters; a wall.
  const len = (await page.getByLabel('Code size').textContent()).match(/(\d+) characters/)[1];
  await page.getByLabel('Kinds of block').selectOption('4');
  assert.match(await page.getByLabel('The art', { exact: true }).textContent(), /· 4 kinds$/);
  assert.ok(Number((await page.getByLabel('Code size').textContent()).match(/(\d+) characters/)[1]) < Number(len));
  await page.getByText('Code options').click(); await page.getByLabel('Characters').selectOption('plain');
  assert.match(await page.locator('.mab-code .mab-cmd').textContent(), /^\/mapart:build [A-Za-z0-9_-]+$/);
  await page.getByLabel('Placement').selectOption('wall');
  assert.equal(codeToArt((await page.locator('.mab-code .mab-cmd').textContent()).slice(14)).wall, true);
  // The permanent add-on.
  const fs = await import('node:fs'); const { readZip } = await import('../../web/lib/zip.js');
  const unzip = async (dl) => Object.fromEntries((await readZip(new Blob([fs.readFileSync(await dl.path())]))).map((f) => [f.name, f.bytes]));
  let [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Get the Map Art \(codes\) add-on/ }).click()]);
  assert.equal(dl.suggestedFilename(), 'MapArt_codes.mcaddon');
  let f = await unzip(dl); assert.ok(f['MapArt_codes/scripts/main.js'] && f['MapArt_codes/scripts/mapcode.js'] && f['MapArt_codes/manifest.json'] && f['MapArt_codes/structures/mapart_manual.mcstructure']);
  // 📦 Add-on file.
  await page.getByRole('tab', { name: '📦 Add-on file' }).click();
  assert.match(await page.getByLabel('The add-on').textContent(), /^1,024 blocks · 1 command$/);
  [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '⬇️ Make the add-on' }).click()]);
  assert.equal(dl.suggestedFilename(), 'MapArt_sunset.mcaddon'); f = await unzip(dl); assert.ok(f['MapArt_sunset/manifest.json'] && f['MapArt_sunset/functions/manual.mcfunction']);
  assert.equal(await page.getByLabel('Commands to run').textContent(), '/function mapart/sunset\n/function mapart/sunset/done');
  // From Design: flat, then as a 3D model.
  await page.goto(`${origin}${BASE}index.html#/mcdesign`);
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 320; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#a12722'; x.fillRect(0, 0, 320, 80); x.fillStyle = '#e9ecec'; x.fillRect(0, 80, 320, 80); const b = await new Promise((ok) => c.toBlob(ok, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]; });
  const design = async () => { await page.goto(`${origin}${BASE}index.html#/mcdesign`); await page.locator('#mcd-photo').setInputFiles({ name: 'flag.png', mimeType: 'image/png', buffer: Buffer.from(png) }); await page.getByRole('tab', { name: 'Standard · 64×32' }).waitFor(); };
  await design(); await page.getByRole('button', { name: '🧱 Add-on (flat)' }).click(); await page.waitForURL(/#\/mapart$/);
  await page.getByText('From Design · standard').waitFor();
  assert.match(await page.getByLabel('The art', { exact: true }).textContent(), /^64 × 32 · 2,048 blocks/);
  await page.getByRole('tab', { name: '🔑 Code' }).click(); await page.getByLabel('Placement').selectOption('flat');
  const flag = codeToArt((await page.locator('.mab-code .mab-cmd').textContent()).slice(14)); assert.deepEqual([flag.w, flag.h], [64, 32]);
  assert.ok(flag.blocks.some((b) => /red/.test(b)) && flag.blocks.some((b) => /white/.test(b)));
  await design(); await page.getByRole('button', { name: '🧱 Add-on (3D)' }).click(); await page.waitForURL(/#\/mapart$/);
  await page.getByRole('group', { name: '3D view' }).waitFor();
  await page.getByText('Codes are for flat pictures and walls').waitFor();
  await page.getByRole('tab', { name: '📦 Add-on file' }).click();
  assert.equal(await page.getByLabel('Art name').inputValue(), 'flag-standard-3d');
  [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '⬇️ Make the add-on' }).click()]);
  assert.equal(dl.suggestedFilename(), 'MapArt_flag_standard_3d.mcaddon');
  f = await unzip(dl); assert.match(JSON.parse(new TextDecoder().decode(f['MapArt_flag_standard_3d/manifest.json'])).header.description, /^3D build 64×\d+×32/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('WorldAtlas → ⚙ Settings → 🌍 Worlds: named worlds, each with its own seed, Bedrock version and markers (none shared); the first keeps its data and sync', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }); const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept());
  // (IndexedDB read and written straight, on a page without the worlds script.)
  const plain = await context.newPage(); await plain.goto(`${origin}${BASE}apps/laundrytimer/index.html`);
  const idb = (db, fn, arg) => plain.evaluate(([name, src, a]) => new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onsuccess = () => { const d = r.result; new Function('d', 'a', `return (${src})(d, a)`)(d, a).then((v) => { d.close(); ok(v); }, no); }; r.onerror = () => no(r.error); }), [db, fn.toString(), arg]);
  const seedIn = (db) => idb(db, (d) => new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get('settings'); q.onsuccess = () => ok(q.result?.seed ?? null); }));
  const addMarker = (db, name) => idb(db, (d, n) => new Promise((ok) => { const t = d.transaction('markers', 'readwrite'); const at = new Date().toISOString(); t.objectStore('markers').put({ id: `m-${n}`, name: n, categoryId: 'base', x: 100, y: null, z: 100, dim: 'overworld', notes: '', status: 'found', createdAt: at, updatedAt: at, showLinked: false }); t.oncomplete = () => ok(true); }), name);
  const settings = async () => { await page.getByRole('button', { name: 'Settings' }).click(); await page.getByRole('region', { name: 'Worlds' }).locator('.cc-worlds-what').first().waitFor(); };
  const close = () => page.getByRole('button', { name: 'Close' }).first().click();
  const markerNames = async () => { await page.getByRole('button', { name: 'Markers' }).click(); await page.getByLabel('Search markers').waitFor(); const t = await page.locator('.sheet.open').textContent(); await close(); return t; };
  await page.goto(`${origin}${BASE}apps/worldatlas/index.html`);
  // ⚙ Settings: 🌍 Worlds first (no button over the map now); the first world, "My world", as before.
  await page.getByRole('button', { name: 'Settings' }).waitFor(); assert.equal(await page.locator('.cc-world').count(), 0);
  await settings();
  assert.match(await page.locator('.cc-worlds-list li').first().textContent(), /^My worldSeed -2829401596156382806 · 2 markers · open now/);
  assert.equal(await page.getByLabel('Seed', { exact: true }).inputValue(), '-2829401596156382806');
  // The versions are Bedrock's (it lists them by Java's).
  const versions = await page.locator('.settings select').evaluateAll((ss) => ss.map((s) => [...s.options].map((o) => o.textContent)).find((o) => o.some((t) => /Bedrock 1\.18/.test(t))));
  assert.deepEqual(versions, ['Bedrock 1.21.50 and newer', 'Bedrock 1.21.40–1.21.44', 'Bedrock 1.21.0–1.21.31', 'Bedrock 1.20', 'Bedrock 1.19.50–1.19.83', 'Bedrock 1.19.0–1.19.41', 'Bedrock 1.18']);
  assert.ok(!(await page.locator('.settings').textContent()).includes('Java-parity'));
  // Readable in dark mode: the worlds' text is light on the dark panel.
  const [fg, bg] = await page.locator('.cc-worlds-what strong').first().evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e.closest('li')).backgroundColor]);
  const lum = (c) => { const [r, g, b] = c.match(/\d+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  assert.ok(lum(fg) > 180 && lum(bg) < 60, `text ${fg} on ${bg}`);
  // + New world: a name, its seed and Bedrock version; it opens on them, with no markers.
  await page.getByLabel('New world name').fill('Hardcore'); await page.getByLabel('New world seed').fill('12345'); await page.getByLabel('New world version').selectOption({ label: 'Bedrock 1.20' });
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Add and open' }).click()]);
  assert.equal(await page.title(), 'Hardcore · WorldAtlas');
  await settings();
  assert.equal(await page.getByLabel('Seed', { exact: true }).inputValue(), '12345');
  assert.equal(await page.locator('.settings select').evaluateAll((ss) => ss.find((s) => [...s.options].some((o) => /Bedrock 1\.18/.test(o.textContent) && !s.closest('.cc-worlds')))?.value), '25');
  await page.getByText('Sync is for your first world (My world) only: Hardcore is kept on this device.').waitFor();
  assert.match(await page.locator('.cc-worlds-list li.on').textContent(), /^HardcoreSeed 12345 · 0 markers · open now/);
  await close();
  // Saved coordinates are each world's own: a marker in one isn't in the other.
  const dbs = (await plain.evaluate(() => indexedDB.databases())).map((d) => d.name); const hard = dbs.find((n) => n !== 'worldatlas');
  assert.equal(await seedIn('worldatlas'), '-2829401596156382806'); assert.equal(await seedIn(hard), '12345');
  await addMarker('worldatlas', 'Home base'); await addMarker(hard, 'Hardcore camp');
  await page.reload(); await page.getByRole('button', { name: 'Markers' }).waitFor();
  let names = await markerNames(); assert.ok(names.includes('Hardcore camp') && !names.includes('Home base') && !names.includes('Dungeon A'), names);
  assert.match(await page.evaluate(() => fetch('https://script.google.com/macros/s/x/exec').then(() => 'sent', (e) => e.message)), /first world \(My world\) only/);
  // Rename, a world that can't be deleted (the first, the open one), back to the first: its markers, not Hardcore's.
  await settings(); page.removeAllListeners('dialog'); page.once('dialog', (d) => d.accept('Speedrun'));
  await page.getByRole('button', { name: 'Rename Hardcore' }).click(); await page.getByText(/^SpeedrunSeed 12345 · 1 marker · open now/).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Delete My world' }).count(), 0); assert.equal(await page.getByRole('button', { name: 'Delete Speedrun' }).count(), 0);
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Open My world' }).click()]);
  names = await markerNames(); assert.ok(names.includes('Home base') && names.includes('Dungeon A') && !names.includes('Hardcore camp'), names);
  // Deleted (from another world): its database and markers gone.
  page.on('dialog', (d) => d.accept()); await settings();
  await page.getByRole('button', { name: 'Delete Speedrun' }).click(); await page.getByText('Deleted Speedrun.').waitFor();
  assert.deepEqual((await plain.evaluate(() => indexedDB.databases())).map((d) => d.name), ['worldatlas']);
  assert.deepEqual(errors, []);
  await context.close();
});
