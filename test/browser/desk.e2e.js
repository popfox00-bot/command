// On a computer (`npm run test:web`): three screens side by side, an app open on each at once (its group's screen), kept
// after a reload; ‹ back to a screen's apps; Home clears them; the assistant opens on the right screen; the window's sky
// and weather, the alarm clock (set, rings, snooze), the desk calendar.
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


test('Desk: three monitors, an app on each at once (each on one monitor, no questions), kept after a reload; ‹ and Home; the assistant\'s app on its monitor', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`);
  const scr = (n) => page.locator(`.dscreen[data-screen="${n}"]`);
  await scr(3).waitFor(); assert.equal(await page.locator('.dscreen').count(), 3);
  assert.deepEqual(await page.locator('.dscreen-name').allTextContents(), ['Productivity', 'Creativity', 'Games']);
  assert.ok(await page.locator('#view-home').isHidden(), 'no phone home screen');
  // (The desk's own apps aren't on the monitors: Garage, Calculator, Clock.)
  for (const id of ['garage', 'parking', 'calculator', 'clock']) assert.equal(await page.locator(`.dscreen .app-tile[data-app="${id}"]`).count(), 0, id);
  // An app on each, all open at once.
  await scr(1).locator('.app-tile[data-app="units"]').click(); await page.waitForURL(/#\/units/);
  await scr(2).locator('.app-tile[data-app="rap"]').click(); await scr(2).getByRole('tab', { name: /Create/ }).waitFor();
  await scr(3).locator('.app-tile[data-app="minecraft"]').click(); await page.waitForURL(/#\/minecraft/);
  await page.waitForFunction(() => [...document.querySelectorAll('.dscreen-app')].map((e) => e.textContent).join() === 'Units,Rap,Minecraft');
  assert.equal(await page.locator('.desk-open-pop').count(), 0, 'no "Open with" question');
  // Kept after a reload.
  await page.reload(); await scr(2).getByRole('tab', { name: /Create/ }).waitFor();
  assert.deepEqual(await page.locator('.dscreen-app').allTextContents(), ['Units', 'Rap', 'Minecraft']);
  // ‹: that screen back to its apps, the others as they are.
  await scr(2).getByRole('link', { name: 'Creativity: its apps' }).click(); await scr(2).locator('.app-tile[data-app="shopping"]').waitFor();
  assert.deepEqual(await page.locator('.dscreen-app').allTextContents(), ['Units', '', 'Minecraft']);
  // The assistant: Shopping opens on the Creativity screen.
  await page.getByRole('button', { name: /^Assistant/ }).click(); await page.getByLabel('What to do', { exact: true }).fill('open shopping'); await page.getByLabel('What to do', { exact: true }).press('Enter');
  await page.waitForURL(/#\/shopping/); await page.waitForFunction(() => document.querySelectorAll('.dscreen-app')[1].textContent === 'Shopping');
  // Home (the Dock's middle button): every screen back to its apps.
  await page.evaluate(() => { location.hash = '#/'; }); await page.waitForFunction(() => [...document.querySelectorAll('.dscreen-app')].every((e) => !e.textContent));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Desk: a phone-sized window keeps the phone layout', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage(); await page.goto(`${origin}${BASE}index.html`);
  await page.locator('#view-home').waitFor(); assert.equal(await page.locator('.dscreen').count(), 0); assert.ok(await page.locator('#view-home').isVisible());
  await context.close();
});


test('Desk: the window shows the sky now and Weather\'s news; the phone on its stand Sports; the clock, keys, calculator, calendar and window each open their app on the nearest monitor; no Updates card', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    localStorage.setItem('cc.updates.place', JSON.stringify({ lat: 39.74, lon: -105.06, name: 'Lakewood, CO' }));
    const iso = (h) => new Date(Date.now() + h * 3600e3).toISOString();
    localStorage.setItem('cc.updates.weather', JSON.stringify({ at: Date.now(), hourly: [{ end: iso(1), tempF: 33, short: 'Light Snow', precip: 70 }],
      daily: [{ name: 'Today', start: iso(-2), end: iso(4), isDaytime: true, tempF: 36, short: 'Snow' }, { name: 'Tonight', start: iso(4), end: iso(16), isDaytime: false, tempF: 18, short: 'Clear', precip: 10 }, { name: 'Saturday', start: iso(16), end: iso(28), isDaytime: true, tempF: 44, short: 'Sunny' }],
      alerts: [{ event: 'Winter Storm Warning' }] }));
    localStorage.setItem('cc.updates.sports', JSON.stringify({ 'nfl:den': { games: [{ id: 'g1', date: iso(-0.01), state: 'in', detail: 'Q3 4:12', away: { abbr: 'KC', score: 10 }, home: { abbr: 'DEN', score: 17 }, tv: 'CBS' }] } })); });
  await page.goto(`${origin}${BASE}index.html`);
  const sky = page.locator('.desk-sky'); await page.waitForFunction(() => document.querySelector('.desk-sky')?.dataset.elev);
  assert.equal(await sky.getAttribute('data-weather'), 'snow'); assert.match(await page.locator('.desk-window-label').textContent(), /33° Light Snow · Lakewood, CO/);
  // (Weather's news in the window: today's high and low, rain, the alert, the periods ahead.)
  assert.equal(await page.locator('.desk-window-facts').textContent(), 'H 36° · L 18° · 70% rain');
  assert.match(await page.locator('.desk-window-alert').textContent(), /Winter Storm Warning/);
  assert.deepEqual(await page.locator('.desk-ahead strong').allTextContents(), ['Tonight', 'Saturday']);
  // (No Updates card on the monitors; Sports on the phone, live.)
  assert.equal(await page.locator('#desk .updates-card').count(), 0);
  const phone = page.locator('.dphone'); assert.match(await phone.locator('.dphone-head').textContent(), /Sports · Live/);
  assert.match(await phone.locator('.dphone-game.live').textContent(), /^NFLKC 10 @ DEN 17.*Q3 4:12.*CBS/); assert.equal(await phone.locator('.dphone-game.live .league-badge').textContent(), 'NFL');
  assert.match(await phone.locator('.dphone-game').getAttribute('href'), /#\/updates\/sports\/g1$/);
  // (The phone stands behind the clock and above it.)
  const pb = await page.locator('.desk-phone').boundingBox(); const cb = await page.locator('.desk-clock').boundingBox();
  assert.ok(pb.y < cb.y && pb.x < cb.x + cb.width, JSON.stringify({ pb, cb }));
  const { sunElevation } = await import('../../web/lib/desk-sky.js');
  assert.ok(Math.abs(Number(await sky.getAttribute('data-elev')) - sunElevation(new Date(), 39.74, -105.06)) < 1.5, 'the sun where it is now');
  // The desk calendar: today; what's next in Calendar.
  await page.evaluate(async () => { const { idb } = await import('./lib/idb.js'); const d = new Date(Date.now() + 86400e3); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; await idb.set('calendar.events', [{ id: 'e1', title: 'Dentist', date: k, start: '09:30', allDay: false }]); });
  await page.reload(); const cal = page.locator('.dcal'); await cal.locator('.dcal-ev', { hasText: 'Dentist' }).waitFor();
  assert.match(await cal.getAttribute('aria-label'), /Coming up: Dentist · .* 9:30/);
  assert.equal(await cal.locator('.dcal-day').textContent(), String(new Date().getDate()));
  // The desk's own: the clock (no alarm), the keys, the calculator, the calendar, the window, the phone: each app on the monitor nearest it.
  assert.doesNotMatch(await page.locator('.desk-clock').textContent(), /⏰|off/);
  const monOf = async (app) => { await page.waitForFunction((n) => [...document.querySelectorAll('.dscreen-app')].some((e) => e.textContent === n), app); return page.evaluate((n) => [...document.querySelectorAll('.dscreen-app')].findIndex((e) => e.textContent === n) + 1, app); };
  await page.getByRole('link', { name: /^Clock:/ }).click(); assert.equal(await monOf('Clock'), 1, 'the clock: the left monitor');
  // (The keys ask: Garage or Parking; Escape closes the question.)
  const keys = page.getByRole('button', { name: /Car keys/ }); await keys.click(); assert.equal(await keys.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape'); assert.equal(await page.getByRole('menu').count(), 0);
  await keys.click(); await page.getByRole('menuitem', { name: 'Garage' }).click(); assert.equal(await monOf('Garage'), 1, 'the keys: the left monitor');
  await keys.click(); await page.getByRole('menuitem', { name: 'Parking' }).click(); assert.equal(await monOf('Parking'), 1, 'Parking from the keys: the left monitor too');
  assert.equal(await page.getByRole('menu').count(), 0, 'the question closed once picked');
  await page.getByRole('link', { name: /^Desk calendar/ }).click(); assert.equal(await monOf('Updates'), 3, 'the calendar: the right monitor');
  await page.getByRole('link', { name: 'Calculator (opens Calculator)' }).click(); assert.equal(await monOf('Calculator'), 3, 'the calculator, in front of the right monitor');
  await page.locator('.desk-window').click({ position: { x: 600, y: 30 } }); await page.waitForFunction(() => location.hash === '#/updates/weather'); assert.equal(await monOf('Updates'), 2, 'the window: the middle monitor');
  assert.deepEqual(errors, []);
  await context.close();
});


test('Desk: the monitors touch; ◀ ▶ change a monitor\'s category; ticking two monitors\' boxes merges them (the first ticked keeps its app), unticking separates; full screen and back; the old usage notes erased', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`);
  await page.evaluate(async () => { const { idb } = await import('./lib/idb.js'); await idb.set('desk.usage', [{ ev: 'open', app: 'x' }]); });
  await page.reload();
  const scr = (n) => page.locator(`.dscreen[data-screen="${n}"]`); await scr(3).waitFor();
  await page.waitForFunction(async () => !(await (await import('./lib/idb.js')).idb.get('desk.usage')));
  // Touching: each monitor's right edge is the next one's left.
  const boxes = await page.locator('.dmon').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right)]));
  assert.ok(Math.abs(boxes[0][1] - boxes[1][0]) <= 1 && Math.abs(boxes[1][1] - boxes[2][0]) <= 1, JSON.stringify(boxes));
  // ◀ ▶: the right monitor shows Productivity's apps, then back to Games.
  await scr(3).getByRole('button', { name: 'Monitor 3: the next category' }).click();
  assert.equal(await scr(3).locator('.dscreen-name').textContent(), 'Productivity'); await scr(3).locator('.app-tile[data-app="notes"]').waitFor();
  await scr(3).getByRole('button', { name: 'Monitor 3: the category before' }).click(); assert.equal(await scr(3).locator('.dscreen-name').textContent(), 'Games');
  // An app on the middle monitor; its box ticked, then the right one's: merged, the middle one's app across both.
  await scr(2).locator('.app-tile[data-app="rap"]').click(); await scr(2).getByRole('tab', { name: /Create/ }).waitFor();
  await scr(2).getByLabel('Merge monitor 2 with another').check(); assert.ok(await page.locator('.dmon[data-monitor="2"].merge-waiting').count());
  await scr(3).getByLabel('Merge monitor 3 with another').click(); // (merged: this monitor steps aside)
  await page.locator('.dmon[data-monitor="3"][hidden]').waitFor({ state: 'attached' }); await page.waitForTimeout(400);
  const w2 = await scr(2).evaluate((n) => n.getBoundingClientRect().width); const w1 = await scr(1).evaluate((n) => n.getBoundingClientRect().width);
  assert.ok(w2 > w1 * 1.8, `${w2} vs ${w1}`); assert.equal(await scr(2).locator('.dscreen-app').textContent(), 'Rap');
  // The third still changes category.
  await scr(1).getByRole('button', { name: 'Monitor 1: the next category' }).click(); assert.equal(await scr(1).locator('.dscreen-name').textContent(), 'Creativity');
  // Unticked: separate again.
  await scr(2).getByLabel('Merge monitor 2 with another').uncheck(); assert.equal(await page.locator('.dmon:not([hidden])').count(), 3);
  // Full screen: the app over the desk; ‹ Desk back.
  await scr(2).getByRole('button', { name: /^Full screen/ }).click();
  const full = page.locator('.desk-full'); await full.getByRole('button', { name: '‹ Desk' }).waitFor(); assert.equal(await full.getAttribute('data-app'), 'rap');
  await page.keyboard.press('Escape'); await full.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Desk: an app too wide for one monitor opens across two by itself (a free neighbour), and ‹ separates them again', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`);
  const scr = (n) => page.locator(`.dscreen[data-screen="${n}"]`); await scr(3).waitFor();
  // Files needs more than a third of 1600 px: it takes monitor 1 and monitor 2 (showing no app).
  await scr(1).locator('.app-tile[data-app="files"]').click(); await page.waitForURL(/#\/files/);
  await page.locator('.dmon[data-monitor="2"][hidden]').waitFor({ state: 'attached' }); await page.waitForTimeout(400);
  const w1 = await scr(1).evaluate((n) => n.getBoundingClientRect().width); const w3 = await scr(3).evaluate((n) => n.getBoundingClientRect().width);
  assert.ok(w1 > w3 * 1.8, `${w1} vs ${w3}`); assert.equal(await scr(1).locator('.dscreen-app').textContent(), 'Files');
  // ‹ back to its apps: three monitors again.
  await scr(1).getByRole('link', { name: 'Productivity: its apps' }).click(); await page.waitForFunction(() => document.querySelectorAll('.dmon:not([hidden])').length === 3);
  // A narrow app stays on one monitor.
  await scr(1).locator('.app-tile[data-app="units"]').click(); await page.waitForURL(/#\/units/); await page.waitForTimeout(300);
  assert.equal(await page.locator('.dmon:not([hidden])').count(), 3);
  assert.deepEqual(errors, []);
  await context.close();
});
