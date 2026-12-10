// Calendar app, in the browser: home → Calendar, week view with today highlighted, add an event and
// a weekly one, month and day views, edit and delete; events stay after a reload and never leave
// the phone.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
const NOW = Date.parse('2026-10-30T18:00:00Z'); // Friday Oct 30, noon in Denver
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

async function open(context, hash = '') {
  const page = await context.newPage();
  const errors = []; const external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  page.on('request', (r) => { if (!r.url().startsWith(origin) && !/^(blob|data):/.test(r.url())) external.push(r.url()); });
  await page.clock.setFixedTime(NOW);
  await page.goto(`${origin}${BASE}${hash}`);
  return { page, errors, external };
}

test('Calendar: week view with today highlighted; add, repeat, month and day views, edit, delete; kept after a reload', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Denver' });
  const { page, errors, external } = await open(context);
  // From the home screen's Updates card: the Updates page, Calendar first.
  await page.click('.updates-head');
  await page.waitForSelector('.cal');
  assert.equal(await page.textContent('#title'), 'Updates');
  assert.equal(await page.textContent('.upd-hub-tabs [aria-selected=true]'), '📅 Calendar');
  assert.equal(await page.textContent('.cal-views [aria-selected=true]'), 'Week');
  assert.equal(await page.textContent('.cal-title'), 'Oct 25 – 31, 2026');
  assert.match(await page.textContent('.cal-day.cal-today'), /Fri\s*30\s*Today/);

  // A new event: starts today at the next hour.
  await page.getByRole('button', { name: '+ Event' }).click();
  await page.fill('[aria-label=Title]', 'Dentist');
  assert.equal(await page.inputValue('[aria-label=Date]'), '2026-10-30');
  assert.equal(await page.inputValue('[aria-label=Starts]'), '13:00');
  await page.fill('[aria-label=Starts]', '15:30');
  await page.fill('[aria-label=Ends]', '16:15');
  await page.fill('[aria-label=Location]', 'Main St');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForFunction(() => /Dentist/.test(document.querySelector('.cal-day.cal-today')?.textContent ?? ''));
  assert.match(await page.textContent('.cal-day.cal-today'), /3:30 PM – 4:15 PM\s*Dentist/);

  // A weekly all-day event from the "+" on Monday: shows on Mondays.
  await page.getByRole('button', { name: 'Add on Monday, Oct 26' }).click();
  await page.fill('[aria-label=Title]', 'Trash day');
  await page.check('[aria-label="All day"]');
  await page.selectOption('[aria-label=Repeat]', 'weekly');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForFunction(() => /Trash day/.test(document.querySelector('.cal-list')?.textContent ?? ''));
  await page.getByRole('button', { name: 'Next' }).click();
  assert.equal(await page.textContent('.cal-title'), 'Nov 1 – 7, 2026');
  assert.match(await page.textContent('.cal-day:has-text("Mon")'), /All day\s*Trash day/);
  assert.doesNotMatch(await page.textContent('.cal-list'), /Dentist/);

  // Month view: today's cell is highlighted; tapping a day opens it.
  await page.getByRole('tab', { name: 'Month' }).click();
  assert.equal(await page.textContent('.cal-title'), 'November 2026');
  await page.getByRole('button', { name: 'Today' }).click();
  assert.equal(await page.textContent('.cal-title'), 'October 2026');
  assert.match(await page.getAttribute('.cal-cell.cal-today', 'aria-label'), /Friday, October 30, today, 1 item/);
  await page.click('.cal-cell.cal-today');
  assert.equal(await page.textContent('.cal-views [aria-selected=true]'), 'Day');
  assert.match(await page.textContent('.cal-list'), /Dentist[\s\S]*📍 Main St/);

  // Kept after a reload (Day view remembered).
  await page.reload();
  await page.waitForSelector('.cal-item');
  assert.equal(await page.textContent('.cal-views [aria-selected=true]'), 'Day');

  // Edit, then delete.
  await page.click('.cal-item >> text=Dentist');
  await page.fill('[aria-label=Title]', 'Dentist (moved)');
  await page.fill('[aria-label=Date]', '2026-10-31');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForFunction(() => /Saturday/.test(document.querySelector('.cal-title')?.textContent ?? ''));
  assert.match(await page.textContent('.cal-list'), /Dentist \(moved\)/);
  await page.click('.cal-item >> text=Dentist (moved)');
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.waitForFunction(() => !/Dentist/.test(document.querySelector('.cal-list')?.textContent ?? ''));
  const stored = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('app'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('calendar.events'); q.onsuccess = () => res(q.result); }; }));
  assert.deepEqual(stored.map((e) => e.title), ['Trash day']);

  assert.deepEqual(external, [], 'events never leave the phone');
  assert.deepEqual(errors, []);
  await context.close();
});
