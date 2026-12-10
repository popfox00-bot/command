// Fortnite (`npm run test:web`): the map (places live from fortnite-api.com, filtered, searched, your own markers), weapons, loadouts; offline, this season's places.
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


const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC', 'base64');
async function phone({ online = true } = {}) {
  // (No service worker: its requests would go round the stand-in below.)
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const asked = [];
  await context.route(/^https:\/\//, async (r) => {
    const u = r.request().url(); asked.push(u);
    if (!online) return r.abort();
    if (u === 'https://fortnite-api.com/v1/map') { try {
      // (fortnite-api.com's answer: this season's places in its own shape, and one new one, as next season might bring.)
      const { SEASON_POIS } = await import('../../web/apps/fortnite/fortnite-pois.js');
      const pois = SEASON_POIS.map(([id, name, x, y]) => ({ id: `Athena.Location.${id}`, name, location: { x, y, z: 0 } }));
      pois.push({ id: 'Athena.Location.POI.Generic.99', name: 'Brand New Bay', location: { x: 0, y: 0, z: 0 } });
      return r.fulfill({ json: { status: 200, data: { images: {}, pois } }, headers: { 'access-control-allow-origin': '*' } });
    } catch { return r.abort(); } }
    if (u === 'https://fortnite-api.com/images/map.png') return r.fulfill({ body: PNG, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } });
    return r.abort();
  });
  return { context, page, errors, asked };
}

test('Fortnite map: the island\'s places live (a new one included), each kind on or off; searched; a boss\'s card; a marker of your own added, named and removed', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html#/fortnite`);
  await page.getByRole('button', { name: 'Brand New Bay (Named locations)' }).waitFor();
  await page.locator('.fn-map img.fn-pic').waitFor();
  assert.equal(await page.locator('.fn-pin.k-named').count(), 15);
  assert.match(await page.locator('.fn-small', { hasText: 'places live' }).textContent(), /43 places live from fortnite-api\.com/);
  // Landmarks off, then back.
  const landmarks = page.getByRole('button', { name: /^🏷️ Landmarks/ });
  await landmarks.click(); assert.equal(await page.locator('.fn-pin.k-landmark').count(), 0); assert.equal(await landmarks.getAttribute('aria-pressed'), 'false');
  await landmarks.click(); assert.equal(await page.locator('.fn-pin.k-landmark').count(), 14);
  // Searched: a boss by what it drops; its card.
  await page.getByLabel('Search places').fill('dmr');
  await page.locator('.fn-results button', { hasText: 'Wall Warden Peely' }).click();
  const card = page.getByRole('region', { name: 'Place' }); await card.getByRole('heading', { name: 'Wall Warden Peely' }).waitFor();
  assert.match(await card.textContent(), /Boss · at Peely's Point.*Drops the Wall Warden DMR and Slurp Juice/);
  await card.getByRole('button', { name: 'Close' }).click();
  // Your own marker: a chest spot, tapped onto the map; named; removed.
  await page.getByRole('button', { name: '＋ 🧰 Chest spot' }).click(); await page.getByText('Tap the map for your chest spot…').waitFor();
  const box = await page.locator('.fn-map').boundingBox(); await page.mouse.click(box.x + box.width * 0.15, box.y + box.height * 0.9);
  await card.getByRole('heading', { name: 'Chest spot 1' }).waitFor();
  await card.getByLabel('Name').fill('Two chests by the dock'); await card.getByLabel('Name').press('Tab');
  await page.getByRole('button', { name: 'Two chests by the dock (Chest spots)' }).waitFor();
  await page.reload(); await page.getByRole('button', { name: 'Two chests by the dock (Chest spots)' }).click();
  await card.getByRole('button', { name: 'Remove marker' }).click(); assert.equal(await page.locator('.fn-pin.k-chest').count(), 0);
  // Zoom: ＋ makes it bigger, ⤢ the whole island.
  await page.getByRole('button', { name: 'Zoom in' }).click(); assert.match(await page.locator('.fn-stage').getAttribute('style'), /scale\(1\.6\)/);
  await page.getByRole('button', { name: 'The whole island' }).click(); assert.match(await page.locator('.fn-stage').getAttribute('style'), /scale\(1\)/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Fortnite offline: this season\'s places anyway; weapons with what they do and when to use them; Items, Bosses and Season tabs', async () => {
  const { context, page, errors } = await phone({ online: false });
  await page.goto(`${origin}${BASE}index.html#/fortnite`);
  await page.getByRole('button', { name: "Peely's Point (Named locations)" }).waitFor();
  await page.getByText('The map picture downloads the first time you\'re online; the places show anyway.').waitFor();
  assert.match(await page.locator('.fn-small', { hasText: 'places' }).last().textContent(), /42 places from this season's list/);
  await page.getByRole('tab', { name: /Weapons/ }).click();
  assert.equal(await page.locator('.fn-weapon').count(), 14);
  await page.getByRole('button', { name: /^💥 Shotguns/ }).click(); assert.deepEqual(await page.locator('.fn-wname strong').allTextContents(), ['Knock Tally Shotgun', 'Shatterpoint Shotgun', 'Thunder Pump Shotgun']);
  await page.locator('.fn-wtop', { hasText: 'Shatterpoint' }).click();
  const w = page.locator('.fn-weapon.open'); await w.getByText('When to use it').waitFor();
  assert.match(await w.textContent(), /Lever-action slug shotgun.*Uncommon \(launch\).*Legendary.*Infinite.*cluster grenades.*Wall Warden Brite Bomber/);
  await page.getByRole('tab', { name: /Items/ }).click(); await page.getByText('Mechanical arms climb walls').waitFor();
  await page.getByRole('tab', { name: /Bosses/ }).click(); await page.getByRole('heading', { name: '👑 Joey Caliente' }).waitFor();
  await page.getByRole('tab', { name: /Season/ }).click(); await page.getByRole('heading', { name: '♾️ Fortnite Infinite' }).waitFor();
  assert.match(await page.locator('.fn-sources').textContent(), /fndb\.gg.*fortnite-api\.com/s);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Fortnite loadouts: a style\'s suggestion; the best five from what you tick, with why; saved and removed', async () => {
  const { context, page, errors } = await phone({ online: false });
  await page.goto(`${origin}${BASE}index.html#/fortnite`);
  await page.getByRole('tab', { name: /Loadouts/ }).click();
  await page.getByRole('button', { name: '🎯 Long range' }).click();
  assert.deepEqual(await page.getByRole('region', { name: 'Suggested loadout' }).locator('.fn-slot strong').allTextContents(), ['Crown Holder AR', 'Wall Warden DMR', 'Shatterpoint Shotgun', 'Crash Pad Jr.', 'Slurp Juice']);
  await page.getByRole('button', { name: '⚖️ Balanced' }).click();
  for (const n of ['Thunder Pump Shotgun', 'Striker AR', 'Lancehead Pistol', 'Bandage', 'Med Kit']) await page.getByRole('button', { name: n, exact: true }).click();
  const best = page.getByRole('list', { name: 'Your best loadout' });
  assert.deepEqual(await best.locator('strong').allTextContents(), ['Thunder Pump Shotgun', 'Striker AR', 'Lancehead Pistol', 'Med Kit', 'Bandage']);
  assert.match(await best.textContent(), /second heal, as you've no mobility/);
  page.once('dialog', (d) => d.accept('Tuesday squad'));
  await page.getByRole('button', { name: '💾 Save this loadout' }).click();
  await page.getByRole('region', { name: 'Saved loadouts' }).getByText('Tuesday squad').waitFor();
  await page.reload(); await page.getByRole('tab', { name: /Loadouts/ }).click(); await page.getByText('Tuesday squad').waitFor();
  await page.getByRole('button', { name: 'Remove Tuesday squad' }).click(); assert.equal(await page.getByRole('region', { name: 'Saved loadouts' }).count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});
