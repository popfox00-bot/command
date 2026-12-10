// Parking (`npm run test:web`): parking near a place or business: the five nearest, rates when posted, rate sites.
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

const F = (name, lat, lon, street, housenumber) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { osm_type: 'W', osm_id: Math.round(lat * 1e4), name, street, housenumber, city: 'Denver', state: 'Colorado' } });
const PLACES = { type: 'FeatureCollection', features: [F('Coors Field', 39.7559, -104.9942, 'Blake Street', '2001'), F('Coors Field Gate A', 39.7562, -104.9940, 'Blake Street')] };
const lot = (id, dLat, tags) => ({ type: 'way', id, center: { lat: 39.7559 + dLat, lon: -104.9942 }, tags: { amenity: 'parking', ...tags } });
const MAP = { elements: [lot(1, 0.0003, { name: 'Wynkoop Garage', parking: 'multi-storey', charge: '4 USD/hour' }), lot(2, 0.0006, { name: 'Blake Lot', parking: 'surface', fee: 'yes' }), lot(3, 0.0009, { fee: 'no' }), lot(4, 0.0012, { parking: 'street_side' }), lot(5, 0.0015, {}), lot(6, 0.0018, {}), lot(7, 0.0002, { access: 'private', name: 'Staff only' })] };

test('Parking (Productivity): a business searched, one picked; the five nearest with rates when posted; rate sites; recent kept, last results there after a reload', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const asked = [];
  await context.route('https://photon.komoot.io/**', (r) => { asked.push(r.request().url()); r.fulfill({ json: PLACES, headers: { 'access-control-allow-origin': '*' } }); });
  await context.route('https://overpass-api.de/**', (r) => { asked.push(r.request().postData()); r.fulfill({ json: MAP, headers: { 'access-control-allow-origin': '*' } }); });
  await page.goto(`${origin}${BASE}index.html`);
  await page.locator('.app-tile[data-app="parking"]').click(); await page.waitForURL(/#\/parking$/);
  await page.getByLabel('A place or business').fill('Coors Field'); await page.getByLabel('A place or business').press('Enter');
  await page.getByText('Which one?').waitFor();
  await page.getByRole('button', { name: /^Coors Field 2001 Blake Street/ }).click();
  const card = page.getByRole('region', { name: 'Parking options' }); await card.waitFor();
  assert.equal(await card.locator('.park-spot').count(), 5, 'five options');
  assert.deepEqual(await card.locator('.park-spot strong').allTextContents(), ['Wynkoop Garage', 'Blake Lot', 'Parking', 'Street parking', 'Parking'], 'nearest first; private left out');
  assert.deepEqual(await card.locator('.park-rate').allTextContents(), ['$4/hour', 'Paid (rate not listed)', 'Free', 'Rate not listed', 'Rate not listed']);
  assert.match(await card.locator('.park-spot').first().locator('.park-meta').textContent(), /Garage · \d+ ft · 1 min walk/);
  assert.match(await card.locator('.park-spot').first().getByRole('link', { name: 'Directions' }).getAttribute('href'), /destination=39\.7562,-104\.9942/);
  const rates = page.getByRole('region', { name: 'Live rates' });
  assert.match(await rates.getByRole('link', { name: 'SpotHero rates' }).getAttribute('href'), /latitude=39\.7559&longitude=-104\.9942/);
  assert.match(decodeURIComponent(await rates.getByRole('link', { name: 'Parking on Google Maps' }).getAttribute('href')), /parking near Coors Field/);
  assert.ok(asked.some((x) => /around%3A800/.test(x ?? '')), 'within about half a mile');
  // Kept: the place under Recent, and the results after a reload (offline too).
  await page.reload(); await page.getByRole('region', { name: 'Parking options' }).waitFor();
  assert.match(await page.getByRole('region', { name: 'Parking options' }).textContent(), /Saved from/);
  assert.deepEqual(await page.locator('.park-recent .chip').allTextContents(), ['Coors Field']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Parking → 🚗 Where I parked: the spot kept (location, note, photo), a meter with its reminders, the walk back; kept after a reload; forgotten when you leave', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 39.7559, longitude: -104.9942, accuracy: 9 }, permissions: ['geolocation'] });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await context.route('https://**', (r) => r.abort());
  await page.goto(`${origin}${BASE}index.html#/parking`);
  const card = page.getByRole('region', { name: 'Where I parked' }); await card.waitFor();
  await card.getByRole('button', { name: '📍 I parked here' }).click();
  await card.getByText('Parked here: kept on this phone.').waitFor();
  assert.match(await card.textContent(), /39\.75590, -104\.99420 · within about 30 ft/);
  assert.match(await card.getByRole('link', { name: '🧭 Walk back' }).getAttribute('href'), /destination=39\.7559,-104\.9942&travelmode=walking/);
  await card.getByLabel('Where exactly (level, row, space)').fill('Level 3, row F'); await card.getByLabel('Where exactly (level, row, space)').press('Tab');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC', 'base64');
  await card.getByLabel('A photo of the spot').setInputFiles({ name: 'spot.png', mimeType: 'image/png', buffer: png });
  await card.getByRole('img', { name: 'Your photo of the spot' }).waitFor();
  // A meter: an hour; its reminders scheduled (reminders on).
  await page.evaluate(() => localStorage.setItem('cc.reminders', JSON.stringify({ on: true })));
  await card.getByRole('button', { name: '1 h', exact: true }).click();
  await card.getByText(/^(59 min|1 h) left · ends /).waitFor();
  let titles = [];
  for (let t = Date.now(); Date.now() - t < 10000 && titles.length < 2; await page.waitForTimeout(200)) titles = await page.evaluate(async () => { const { idb } = await import('./lib/idb.js'); return ((await idb.get('reminders.schedule')) ?? []).filter((r) => r.id.startsWith('parking:')).map((r) => r.title); });
  assert.deepEqual(titles, ['🅿️ Meter ends in 10 minutes', '🅿️ Your meter has run out']);
  // Kept after a reload.
  await page.reload(); await card.waitFor();
  assert.equal(await card.getByLabel('Where exactly (level, row, space)').inputValue(), 'Level 3, row F');
  await card.getByRole('img', { name: 'Your photo of the spot' }).waitFor();
  await card.getByText(/ left · ends /).waitFor();
  // Gone when you leave.
  await card.getByRole('button', { name: 'I\'ve left: forget this spot' }).click();
  await card.getByRole('button', { name: '📍 I parked here' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('cc.parking.spot')), null);
  assert.deepEqual(errors, []);
  await context.close();
});
