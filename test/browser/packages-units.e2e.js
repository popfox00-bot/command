// Units: lengths and temperatures, and currency by the day's rates (a stand-in), kept for offline use.
// The home screen's Updates card: each line opens its tab; today's games each open that game.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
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

// (A stand-in Worker token, made up here: not a real one.)
const FAKE_TOKEN = ['stand', 'in'].join('-').padEnd(28, '0');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS' };



test('Units: lengths and temperatures, ⇅ swaps, every other unit listed; currency by the day\'s rates, kept for offline', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('https://api.frankfurter.app/**', (r) => r.fulfill({ headers: CORS, json: { base: 'USD', date: '2026-11-18', rates: { EUR: 0.9, GBP: 0.8, JPY: 150 } } }));
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}`);
  await page.click('.app-tile >> text=Units');
  await page.waitForSelector('.un-big');
  assert.equal(await page.textContent('#title'), 'Units');
  await page.fill('.un-amount', '10');
  assert.match(await page.textContent('.un-big'), /^3\.048 meters$/);
  await page.getByRole('button', { name: 'Swap From and To' }).click();
  assert.match(await page.textContent('.un-big'), /^32\.8084 feet$/);
  assert.match(await page.textContent('.un-all'), /Inches\s*393\.701/);
  await page.getByRole('tab', { name: 'Temperature' }).click();
  await page.fill('.un-amount', '212');
  assert.match(await page.textContent('.un-big'), /^100 celsius$/);
  await page.getByRole('tab', { name: 'Currency' }).click();
  await page.fill('.un-amount', '100');
  await page.waitForFunction(() => /90\.00 EUR/.test(document.querySelector('.un-big')?.textContent ?? ''));
  assert.match(await page.textContent('.un-note'), /2026-11-18/);
  // Offline (the rate sources unreachable, the kept rates a day old): the kept rates used.
  await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('cc.units.rates')); r.at = 0; localStorage.setItem('cc.units.rates', JSON.stringify(r)); });
  await context.unroute('https://api.frankfurter.app/**');
  await context.route('https://api.frankfurter.app/**', (r) => r.abort());
  await context.route('https://open.er-api.com/**', (r) => r.abort());
  await page.goto(`${origin}${BASE}#/`); await page.click('.app-tile >> text=Units');
  await page.waitForFunction(() => /Offline: using the rates of 2026-11-18/.test(document.querySelector('.un-note')?.textContent ?? ''));
  assert.match(await page.textContent('.un-big'), /90\.00 EUR/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Home: each line of the Updates card opens its tab; a game today opens that game (its day, picked out)', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('https://site.api.espn.com/**', (r) => r.fulfill({ status: 503, headers: CORS, body: 'off' }));
  await context.route('https://api.weather.gov/**', (r) => r.fulfill({ status: 503, headers: CORS, body: 'off' }));
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}`);
  await page.evaluate(() => {
    const now = Date.now(); const today = new Date(); today.setHours(19, 0, 0, 0); const at = (h) => { const d = new Date(today); d.setHours(h); return d.toISOString(); };
    localStorage.setItem('cc.updates.sports', JSON.stringify({
      'nba:den': { at: now, team: { id: '7', abbr: 'DEN', name: 'Denver Nuggets' }, games: [{ id: 'g1', date: at(19), state: 'pre', home: { id: '7', abbr: 'DEN' }, away: { id: '1', abbr: 'UTA' }, tv: 'ALT' }] },
      'nhl:col': { at: now, team: { id: '17', abbr: 'COL', name: 'Colorado Avalanche' }, games: [{ id: 'g2', date: at(17), state: 'pre', home: { id: '17', abbr: 'COL' }, away: { id: '5', abbr: 'DAL' } }] },
    }));
  });
  await page.reload();
  await page.waitForSelector('.upd-game-line');
  // Today's games, a line each, by start time.
  assert.deepEqual(await page.$$eval('.upd-game-line .upd-game-teams', (n) => n.map((x) => x.textContent)), ['DAL @ COL', 'UTA @ DEN']);
  assert.match(await page.textContent('.upd-prev-label'), /2 games today/);
  // The Weather line opens the Weather tab.
  await page.click('.upd-prev[href="#/updates/weather"]');
  await page.waitForFunction(() => location.hash === '#/updates/weather');
  await page.waitForSelector('.upd-hub-tabs [aria-selected=true] >> text=Weather');
  // A game opens Sports on it.
  await page.goto(`${origin}${BASE}#/`);
  await page.click('.upd-game-line >> text=UTA @ DEN');
  await page.waitForFunction(() => location.hash === '#/updates/sports/g1');
  await page.waitForSelector('.upd-game.upd-focus[data-game="g1"]');
  assert.equal(await page.textContent('.cal-views [aria-selected=true]'), 'Day');
  assert.deepEqual(errors, []);
  await context.close();
});
