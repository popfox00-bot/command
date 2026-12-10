// App use (`npm run test:web`): the apps you use most first on Home; idle and quick looks not counted; your own order instead.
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


test('App use: an app used puts itself first in its category; a quick look and idle time don\'t count; Settings shows what\'s counted, your own order instead, and Reset', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route(/^https:\/\//, (r) => r.abort());
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto(`${origin}${BASE}index.html`);
  const prod = () => page.locator('.home-cat[data-cat="productivity"] .app-name').allTextContents();
  assert.equal((await prod())[0], 'Notes');
  // Checklists used for a while (taps along the way): first in Productivity.
  await page.goto(`${origin}${BASE}index.html#/checklists`); await page.getByRole('region', { name: 'Your lists' }).waitFor();
  for (let i = 0; i < 4; i++) { await page.mouse.click(200, 300); await page.clock.runFor(3000); }
  // Budget opened and left idle for five minutes: an open, but only 90 seconds of it counted.
  await page.goto(`${origin}${BASE}index.html#/budget`); await page.getByRole('region', { name: 'This month' }).waitFor();
  await page.clock.runFor(300_000);
  // Plants: a quick look (2 seconds): not an open.
  await page.goto(`${origin}${BASE}index.html#/plants`); await page.clock.runFor(2000);
  await page.goto(`${origin}${BASE}index.html#/`); await page.locator('.home-cat').first().waitFor();
  const u = await page.evaluate(() => JSON.parse(localStorage.getItem('cc.usage')).apps);
  assert.equal(u.checklists.opens, 1); assert.ok(u.checklists.ms >= 11000 && u.checklists.ms <= 14000, `checklists ${u.checklists.ms}`);
  assert.equal(u.budget.opens, 1); assert.ok(u.budget.ms >= 88000 && u.budget.ms <= 93000, `idle not counted: ${u.budget.ms}`);
  assert.equal(u.plants?.opens ?? 0, 0, 'a quick look isn\'t an open');
  assert.deepEqual((await prod()).slice(0, 3), ['Budget', 'Checklists', 'Notes'], 'the most used first (Budget\'s time, then Checklists; Plants\' quick look not counted)');
  assert.equal(u.plants?.ms ?? 0, 0, 'nor its seconds');
  // Settings: what's been counted; My order puts Home back as it was.
  await page.goto(`${origin}${BASE}index.html#/settings`); await page.locator('summary', { hasText: 'Edit Home Screen' }).click();
  const list = page.getByRole('list', { name: 'Most used apps' }); await list.waitFor();
  assert.match(await list.locator('li').first().textContent(), /Budget.*1 open · [12] min/);
  await page.getByRole('radio', { name: '✋ My order' }).click();
  await page.goto(`${origin}${BASE}index.html#/`); await page.locator('.home-cat').first().waitFor();
  assert.equal((await prod())[0], 'Notes');
  await page.goto(`${origin}${BASE}index.html#/settings`); await page.locator('summary', { hasText: 'Edit Home Screen' }).click();
  await page.getByRole('radio', { name: '📊 Most used first' }).click();
  page.once('dialog', (d) => d.accept()); await page.getByRole('button', { name: 'Reset what\'s been counted' }).click();
  await page.getByText('Nothing counted yet.').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});
