// GTA (`npm run test:web`): the Leonida map in Games: markers, search, a place's card, done per mode, filters, your
// own markers, kept after a reload.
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

test('GTA: the map of Leonida (in Games); search a place, its card, ✓ done in Story mode only; filters; a marker of your own; kept after a reload', async () => {
  const context = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`);
  await page.locator('.app-tile[data-app="gta"]').click(); await page.waitForURL(/#\/gta$/);
  const map = page.locator('canvas.gta-map[data-shown]'); await map.waitFor({ timeout: 20000 });
  assert.ok(Number(await map.getAttribute('data-shown')) > 2000, 'thousands of markers on the whole map');
  assert.match(await page.locator('.gta-credit').textContent(), /Open GTA 6 Map.*CC BY 4\.0/);
  // Search: a place by name; chosen, its card and the map zoomed to it.
  await page.getByLabel('Search places').fill('electric fang'); await page.locator('.gta-result', { hasText: 'Electric Fang Tattoo' }).first().click();
  const card = page.getByRole('region', { name: 'Place' }); await card.getByRole('heading', { name: /Electric Fang Tattoo/ }).waitFor();
  assert.match(await card.textContent(), /Tattoo parlour · Vice City.*🚪 Go inside/);
  assert.ok(Number(await map.getAttribute('data-zoom')) >= 8);
  // ✓ Done in Story mode; not in Free roam.
  await card.getByRole('button', { name: 'Mark done' }).click(); await card.getByRole('button', { name: '✓ Done in Story' }).waitFor();
  await page.getByRole('tab', { name: 'Free roam' }).click(); await page.getByLabel('Search places').fill('electric fang'); await page.locator('.gta-result').first().click();
  await card.getByRole('button', { name: 'Mark done' }).waitFor();
  // Filters: only places you go into; then only one kind.
  await page.locator('.gta-filters summary').click(); await page.getByRole('button', { name: 'Whole map' }).click(); await page.waitForTimeout(150);
  const all = Number(await map.getAttribute('data-shown'));
  await page.getByRole('radio', { name: '🚪 Go inside' }).click(); await page.waitForTimeout(100); const inside = Number(await map.getAttribute('data-shown'));
  assert.ok(inside > 500 && inside < all / 2, `${inside} of ${all}`);
  await page.getByRole('radio', { name: 'Everything' }).click(); await page.getByRole('button', { name: 'Only Places' }).click(); await page.waitForTimeout(100);
  assert.ok(Number(await map.getAttribute('data-shown')) < all);
  // A marker of your own (in Free roam): named; kept after a reload, with the mode and the done list.
  await page.getByRole('button', { name: '📍 Add marker' }).click(); const b = await map.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  const mine = page.getByRole('region', { name: 'Your marker' }); await mine.getByLabel('Marker name').fill('Getaway car'); await mine.getByLabel('Marker name').press('Tab');
  await mine.getByRole('heading', { name: '📍 Getaway car' }).waitFor();
  await page.reload(); await page.locator('canvas.gta-map[data-shown]').waitFor({ timeout: 20000 });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('cc.gta')));
  assert.equal(kept.mode, 'free'); assert.equal(kept.mine.free[0].name, 'Getaway car'); assert.equal(kept.done.story.length, 1); assert.deepEqual(kept.done.free, []);
  assert.equal(await page.getByRole('tab', { name: 'Free roam' }).getAttribute('aria-selected'), 'true');
  assert.deepEqual(errors, []);
  await context.close();
});
