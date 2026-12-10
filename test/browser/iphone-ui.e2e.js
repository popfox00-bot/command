// iPhone touches (`npm run test:web`): long-press menus, badges, Spotlight, the Live strip.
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


const DAY = 86400000; const day = (t) => new Date(t).toLocaleDateString('en-CA');
async function open(init = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.route(/^https:\/\//, (r) => r.abort());
  await context.addInitScript((d) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, init);
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`); await page.locator('.app-tile[data-app="notes"]').waitFor();
  return { context, page, errors };
}
const press = async (page, sel, ms) => { const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.width * 0.4); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); };

test('Long press: the app\'s shortcuts (New note opens a new note), Edit Home Screen, Hide; held longer, editing', async () => {
  const { context, page, errors } = await open();
  await press(page, '.app-tile[data-app="notes"]', 700);
  const menu = page.getByRole('menu', { name: 'Notes menu' }); await menu.waitFor();
  assert.deepEqual(await menu.getByRole('menuitem').allTextContents(), ['New note', 'New checklist', 'Grocery list', 'Edit Home Screen', 'Hide from Home']);
  assert.equal(await page.getByRole('button', { name: 'Done' }).count(), 0, 'not editing yet');
  await menu.getByRole('menuitem', { name: 'New note' }).click(); await page.waitForURL(/#\/notes/);
  await page.locator('.nt-editor, textarea, [aria-label="Title"]').first().waitFor();
  await page.goto(`${origin}${BASE}index.html`); await page.locator('.app-tile[data-app="calendar"], .app-tile[data-app="bills"]').first().waitFor();
  // (An app with no shortcuts: Edit Home Screen and Hide; tapping outside closes it.)
  await press(page, '.app-tile[data-app="units"]', 700);
  const m2 = page.getByRole('menu', { name: 'Units menu' }); await m2.waitFor(); assert.deepEqual(await m2.getByRole('menuitem').allTextContents(), ['Edit Home Screen', 'Hide from Home']);
  await page.mouse.click(5, 5); await m2.waitFor({ state: 'detached' });
  // Held on longer: editing.
  await press(page, '.app-tile[data-app="units"]', 1300); await page.getByRole('button', { name: 'Done' }).waitFor();
  assert.equal(await page.locator('.qa').count(), 0);
  assert.deepEqual(errors, []); await context.close();
});

test('Badges: bills late or due, warranties ending; a folder adds up its apps\'; off in Settings', async () => {
  const now = Date.now(); const bill = (id, name, due) => ({ id, name, icon: '🧾', kind: 'bill', amount: 10, freq: 'month', due, day: 1, cat: 'bills', autopay: false, remind: 3, note: '', trial: '', active: true, paid: [] });
  const { context, page, errors } = await open({ 'cc.bills': { bills: [bill('a', 'Water', day(now - DAY)), bill('b', 'Power', day(now)), bill('c', 'Rent', day(now + 20 * DAY))] }, 'cc.inventory': { items: [{ id: 'i', name: 'TV', warranty: day(now + 5 * DAY) }] } });
  await page.locator('.app-tile[data-app="bills"] .app-badge').waitFor();
  assert.equal(await page.locator('.app-tile[data-app="bills"] .app-badge').textContent(), '2');
  assert.equal(await page.locator('.app-tile[data-app="inventory"] .app-badge').textContent(), '1');
  assert.match(await page.locator('.app-tile[data-app="bills"]').getAttribute('aria-label'), /Bills, 2 new/);
  assert.equal(await page.locator('.app-tile[data-app="notes"] .app-badge').count(), 0);
  await page.evaluate(() => localStorage.setItem('cc.home.folders', JSON.stringify({ f: { name: 'Money', apps: ['bills', 'inventory'] } }))); await page.reload();
  await page.locator('.folder-tile .app-badge').waitFor(); assert.equal(await page.locator('.folder-tile .app-badge').textContent(), '3');
  await page.goto(`${origin}${BASE}index.html#/settings/home`); await page.getByRole('checkbox', { name: 'Badges on app icons' }).uncheck();
  await page.goto(`${origin}${BASE}index.html`); await page.locator('.folder-tile').waitFor(); await page.waitForTimeout(400);
  assert.equal(await page.locator('.app-badge').count(), 0);
  assert.deepEqual(errors, []); await context.close();
});

test('Spotlight: Search finds apps, settings and what\'s in your apps; a sum; a bill opens on its page; "/" on a keyboard', async () => {
  const { context, page, errors } = await open({ 'cc.bills': { bills: [{ id: 'nf', name: 'Netflix', icon: '🎬', kind: 'sub', amount: 15.49, freq: 'month', due: day(Date.now() + 9 * DAY), day: 1, cat: 'fun', autopay: false, remind: 3, note: '', trial: '', active: true, paid: [] }] } });
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const spot = page.getByRole('dialog', { name: 'Spotlight' }); await spot.waitFor();
  await page.getByLabel('Search everything').fill('12*4+3'); await spot.locator('.spot-sum', { hasText: '= 51' }).waitFor();
  await page.getByLabel('Search everything').fill('net'); await spot.locator('.spot-group', { hasText: 'Bills' }).waitFor();
  await page.getByLabel('Search everything').fill('bill');
  assert.match(await spot.textContent(), /Apps.*Bills/);
  await page.getByLabel('Search everything').fill('netflix'); await spot.locator('.spot-row', { hasText: 'Netflix' }).click();
  await page.waitForURL(/#\/bills/); await page.getByRole('heading', { name: 'Netflix' }).waitFor();
  await page.goto(`${origin}${BASE}index.html`); await page.locator('.app-tile').first().waitFor();
  await page.keyboard.press('/'); await spot.waitFor(); await page.getByLabel('Search everything').fill('remind');
  await spot.locator('.spot-row', { hasText: 'Reminders' }).waitFor(); await page.keyboard.press('Escape'); await spot.waitFor({ state: 'detached' });
  assert.deepEqual(errors, []); await context.close();
});

test('Live strip: a running timer and a parking meter, ticking; hidden inside their app; a tap opens it', async () => {
  const { context, page, errors } = await open();
  await page.evaluate(() => { localStorage.setItem('cc.clock.timer', JSON.stringify({ end: Date.now() + 125000, total: 300 })); localStorage.setItem('cc.parking.spot', JSON.stringify({ lat: 1, lon: 1, at: Date.now(), note: '', meterEnd: Date.now() + 8 * 60000 })); });
  const live = page.locator('.live'); await live.waitFor();
  assert.match(await live.textContent(), /Timer2:0\d\+1/);
  await live.getByRole('button').click(); await live.locator('.live-row', { hasText: 'Meter' }).waitFor();
  assert.match(await live.locator('.live-row', { hasText: 'Meter' }).textContent(), /Meter[78]:\d\d/);
  await live.locator('.live-row', { hasText: 'Timer' }).click(); await page.waitForURL(/#\/clock/);
  await page.waitForFunction(() => !document.querySelector('.live') || !document.querySelector('.live').textContent.includes('Timer'));
  assert.match(await live.textContent(), /Meter/, 'the meter still shows inside Clock');
  assert.deepEqual(errors, []); await context.close();
});
