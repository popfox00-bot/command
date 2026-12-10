// Shopping (`npm run test:web`): where to buy things nearby (and which part of the store), where to eat a meal.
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

test('Shopping (Creativity): things to buy, food or not, each in its part of the store with where to buy it nearby; a meal, where to eat it; recent kept', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('cc.updates.place', JSON.stringify({ lat: 39.74, lon: -105.06, name: 'Lakewood, CO' })));
  await page.goto(`${origin}${BASE}index.html`);
  await page.locator('.app-tile[data-app="shopping"]').click(); await page.waitForURL(/#\/shopping$/);
  await page.getByText('Near Lakewood, CO.').waitFor();
  await page.getByLabel('Things to buy, or a meal').fill('paper towels, superglue, eggs'); await page.getByRole('button', { name: '🔎 Find' }).click();
  const where = page.getByRole('region', { name: 'Where to buy' }); await where.waitFor();
  assert.deepEqual(await where.locator('.shop-aisle h4').allTextContents(), ['Dairy & eggs', 'Paper & cleaning', 'Hardware & tools']);
  assert.match(decodeURIComponent(await where.locator('.shop-item', { hasText: 'superglue' }).getByRole('link', { name: 'Stores on Google Maps' }).getAttribute('href')), /hardware store superglue near Lakewood, CO/);
  assert.equal(await page.getByRole('region', { name: 'Eat out' }).count(), 0, 'a list to buy: no restaurants');
  // A meal: where to eat it first.
  await page.getByLabel('Things to buy, or a meal').fill('pad thai'); await page.getByLabel('Things to buy, or a meal').press('Enter');
  const eat = page.getByRole('region', { name: 'Eat out' }); await eat.waitFor();
  assert.match(decodeURIComponent(await eat.getByRole('link', { name: 'Google Maps' }).getAttribute('href')), /pad thai restaurant near Lakewood, CO/);
  assert.equal(await eat.getByRole('link', { name: 'Yelp' }).getAttribute('target'), '_blank');
  // Recent: both, newest first.
  assert.deepEqual(await page.locator('.shop-recent .chip').allTextContents(), ['pad thai', 'paper towels, superglue, eggs']);
  assert.deepEqual(errors, []);
  await context.close();
});
