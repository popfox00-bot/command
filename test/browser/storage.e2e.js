// Storage (Productivity): what's on this device as a pie and a list (largest items inside), GB from
// 1,000 MB, and the limits in the app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let server; let browser; let origin;

before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith(BASE)) { res.writeHead(404).end(); return; }
    const rel = path.slice(BASE.length) || 'index.html';
    try { res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(await readFile(join(WEB, rel))); } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

test('Storage: a pie of what\'s on this device, its items, and the limits in the app', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/`);
  // Home: Storage is in Productivity.
  await page.locator('a[href="#/storage"]').first().waitFor();
  await page.evaluate(async () => {
    const { idb } = await import('./lib/idb.js');
    await idb.set('draw.sketch1', new Uint8Array(3e6)); await idb.set('editor.session', { blob: new Uint8Array(1.5e6) });
  });
  await page.goto(`${origin}${BASE}index.html#/storage`);
  const device = page.locator('.stg-card').first();
  await device.locator('.stg-pie').waitFor();
  assert.ok(await device.locator('.stg-pie-slice').count() >= 2, 'slices drawn');
  assert.match(await device.locator('.stg-legend').innerText(), /Drawings[\s\S]*MB/);
  await device.getByText('Drawings', { exact: true }).last().click();
  assert.match(await device.locator('.stg-items').first().innerText(), /Drawing \(sketch1\)/);
  assert.equal(await page.locator('.stg-card').count(), 2, 'this device, and the limits');
  assert.match(await page.locator('.stg-card').nth(1).innerText(), /Limits in the app[\s\S]*WorldAtlas Tutorials/);
  assert.doesNotMatch(await page.locator('.stg').innerText(), /Google Drive/);
  assert.deepEqual(errors, []);
  await ctx.close();
});
