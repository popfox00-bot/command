// Updates download only what changed (`npm run test:web`): the first visit caches the app (not the on-device models);
// a new version, where one file changed, downloads that file (and the page itself), copying the rest from the last
// version's cache; a model is fetched the first time it's used, then kept, also across versions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
let server; let browser; let origin; const asked = []; const overrides = new Map();

before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = path.startsWith(BASE) ? path.slice(BASE.length) || 'index.html' : null;
    asked.push(rel);
    try { res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(overrides.get(rel) ?? await readFile(join(WEB, rel))); } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

test('an update downloads only the files that changed; the on-device models are cached when first used and kept across versions', async () => {
  const context = await browser.newContext(); const page = await context.newPage();
  const sw = await readFile(join(WEB, 'sw.js'), 'utf8');
  const precache = JSON.parse(sw.slice(sw.indexOf('const PRECACHE = ') + 17, sw.indexOf('/* PRECACHE:END */')).trim().replace(/;$/, ''));
  // First visit: every listed file, none of the models.
  await page.goto(`${origin}${BASE}`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async (v) => (await caches.keys()).includes(`cmd-${v}`), precache.version);
  for (const f of ['app.js', 'apps/minecraft/mapcode.js', 'vendor/pdfjs/pdf.min.mjs'].filter((x) => precache.files.includes(x))) assert.ok(asked.includes(f), f);
  assert.ok(!asked.some((f) => f?.startsWith('vendor/mediapipe/') || f?.startsWith('vendor/tesseract/')), 'no models on install');
  assert.ok(!precache.files.some((f) => precache.lazy.folders.some((d) => f.startsWith(d))));
  await page.reload(); await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // (The checks from here are made on a page of the app's that doesn't reload itself when an update comes, as Home does.)
  const app = page; const probe = await context.newPage(); await probe.goto(`${origin}${BASE}apps/laundrytimer/index.html`); await probe.waitForFunction(() => !!navigator.serviceWorker.controller);
  // A model, used: fetched once, then from its cache.
  const model = 'vendor/face/model/tiny_face_detector_model-weights_manifest.json';
  asked.length = 0;
  const first = await probe.evaluate((u) => fetch(new URL(u, location.origin + '/command/web/')).then((r) => r.status), model); assert.equal(first, 200);
  assert.deepEqual(asked.filter((f) => f === model), [model]);
  asked.length = 0; await probe.evaluate((u) => fetch(new URL(u, location.origin + '/command/web/')).then((r) => r.text()), model); assert.equal(asked.filter((f) => f === model).length, 0, 'the second time from its cache');
  // A new version: one file changed.
  const changed = 'apps/clock/clock.js';
  const body = `${await readFile(join(WEB, changed), 'utf8')}\n// (a change in the new version)\n`;
  overrides.set(changed, body);
  overrides.set('sw.js', sw.replace(`"version": "${precache.version}"`, '"version": "0123456789ab"').replace(`"${changed}": "${precache.hashes[changed]}"`, `"${changed}": "fffffffffff0"`));
  asked.length = 0;
  await probe.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await probe.waitForFunction(async () => (await caches.keys()).includes('cmd-0123456789ab') && !!(await (await caches.open('cmd-0123456789ab')).match(location.origin + '/command/web/' + '__precache-hashes.json')), null, { timeout: 30000 });
  // (The server's log can trail the browser's cache by a moment.)
  for (let t = 0; t < 50 && !(asked.includes(changed) && asked.includes('index.html')); t++) await new Promise((r) => setTimeout(r, 100));
  const downloaded = [...new Set(asked.filter((f) => f && f !== 'sw.js'))].sort();
  assert.deepEqual(downloaded.filter((f) => f !== 'config.js'), [changed, 'index.html'].sort(), `downloaded: ${downloaded.join(', ')}`);
  // The new cache: the changed file as it is now, the others copied, every listed file there.
  await probe.waitForFunction(async (c) => !!(await (await caches.open('cmd-0123456789ab')).match(location.origin + '/command/web/' + c)), changed, { timeout: 15000 });
  const check = await probe.evaluate(async ([c, files]) => { const cache = await caches.open('cmd-0123456789ab'); let hit = null; for (let i = 0; i < 50 && !hit; i++) { hit = await cache.match(location.origin + '/command/web/' + c); if (!hit) await new Promise((r) => setTimeout(r, 100)); } /* (the cache can still be filling on a slow machine) */ const t = await hit.text(); let n = 0; for (const f of files) if (await cache.match(location.origin + '/command/web/' + f)) n++; return { changed: t.includes('(a change in the new version)'), n }; }, [changed, precache.files]);
  assert.equal(check.changed, true); assert.equal(check.n, precache.files.length);
  // Once it takes over: the old version's cache gone, the models' cache kept.
  await probe.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); r.waiting?.postMessage('skip-waiting'); });
  await probe.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL && !(await navigator.serviceWorker.getRegistration()).waiting, null, { timeout: 15000 });
  await probe.waitForFunction(async (v) => !(await caches.keys()).includes(`cmd-${v}`), precache.version, { timeout: 15000 });
  assert.ok((await probe.evaluate(() => caches.keys())).includes(`cmd-lazy-${precache.lazy.version}`));
  asked.length = 0; await probe.evaluate((u) => fetch(new URL(u, location.origin + '/command/web/')).then((r) => r.text()), model); assert.equal(asked.filter((f) => f === model).length, 0, 'still from its cache after the update');
  void app; await context.close();
  overrides.clear();
});
