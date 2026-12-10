// Reminders (`npm run test:web`): turned on in Settings; the Clock timer ending shows a notification (allowed), or
// with notifications not allowed, a Law School deadline listed on the home screen and dismissed with ✓.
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


test('Reminders: turned on; a timer ending notifies (allowed); a deadline listed on the home screen (not allowed), ✓ dismisses it', async () => {
  // Allowed: a notification when the Clock timer ends (the app on another screen).
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await ctx.grantPermissions(['notifications'], { origin });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/settings`); await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('summary', { hasText: 'Reminders' }).click();
  // (Only where this browser grants notifications to a test: some headless builds don't.)
  const granted = await page.evaluate(() => Notification.permission === 'granted');
  await page.getByRole('button', { name: '🔔 Turn on reminders' }).click();
  if (granted) {
    await page.getByText('🔔 On: notifications').waitFor();
    await page.evaluate(() => { localStorage.setItem('cc.clock.timer', JSON.stringify({ end: Date.now() + 1500, total: 2 })); dispatchEvent(new Event('cc-reminders-changed')); });
    await page.waitForFunction(async () => (await (await navigator.serviceWorker.ready).getNotifications()).some((n) => n.title === '⏲️ Time\'s up'), null, { timeout: 15000 });
  } else await page.getByText(/🔔 On: /).waitFor();
  assert.deepEqual(errors, []); await ctx.close();
  // Not allowed: listed on the home screen; ✓ and it's gone (and stays gone).
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await ctx2.newPage(); p2.on('pageerror', (e) => errors.push(e.message));
  await p2.addInitScript(() => { Object.defineProperty(Notification, 'permission', { get: () => 'denied' }); Notification.requestPermission = async () => 'denied'; });
  const today = new Date(); const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  await p2.goto(`${origin}${BASE}index.html#/settings`);
  await p2.evaluate((d) => localStorage.setItem('cc.lawschool', JSON.stringify({ schools: [{ id: 's1', name: 'Yale Law School', state: 'CT', status: 'pending', deadlines: [{ id: 'd1', label: 'Seat deposit', date: d }] }] })), ymd);
  await p2.locator('summary', { hasText: 'Reminders' }).click();
  await p2.getByLabel('Remind me before a deadline').selectOption('1');
  await p2.getByRole('button', { name: '🔔 Turn on reminders' }).click(); await p2.getByText('🔔 On: on the home screen').waitFor();
  await p2.goto(`${origin}${BASE}index.html`);
  const card = p2.getByRole('region', { name: 'Reminders' }); await card.waitFor();
  assert.match(await card.textContent(), /⚖️ Seat deposit.*Yale Law School/);
  await card.getByRole('button', { name: /^Done: ⚖️ Seat deposit/ }).first().click();
  for (let i = 0; i < 3 && await card.getByRole('button', { name: /^Done:/ }).count(); i++) await card.getByRole('button', { name: /^Done:/ }).first().click();
  await card.waitFor({ state: 'detached' });
  await p2.reload(); await p2.waitForTimeout(1500); assert.equal(await p2.getByRole('region', { name: 'Reminders' }).count(), 0, 'stays dismissed');
  assert.deepEqual(errors, []); await ctx2.close();
});
