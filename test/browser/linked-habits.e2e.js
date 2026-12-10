// Game of Life habits linked to other apps (`npm run test:web`): a goal from another app fills in as you do it there.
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


test('Game of Life: 🔗 a goal from another app checks itself off from what you do there, with partial points', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.route(/^https:\/\//, (r) => r.abort());
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}apps/gameoflife/index.html`); await page.locator('#habitList').waitFor();
  await page.getByRole('button', { name: '🔗 Add a goal from another app' }).click();
  // Apps with goals of their own come first (Language first), every other app after (open it, time in it).
  assert.equal(await page.locator('#linkApp option').first().textContent(), '🗣️ Language');
  assert.ok(await page.locator('#linkApp optgroup[label="Open it, or time in it"] option', { hasText: 'Shopping' }).count());
  assert.deepEqual(await page.locator('#linkKind option').allTextContents(), ['Earn XP', 'Reach the daily goal', 'Finish practices', 'Translate', 'Open it', 'Spend time in it']);
  await page.locator('#linkTarget').fill('40');
  assert.equal(await page.locator('#linkPreview').textContent(), 'Earn 40 XP in Language · up to 30 pts');
  await page.getByRole('button', { name: 'Add goal' }).click();
  const card = page.locator('.habit-card', { hasText: 'Earn 40 XP in Language' });
  assert.match(await card.textContent(), /🔗 🗣️ Language.*0\/30 pts.*0 \/ 40 XP today.*Open Language ›/);
  // Another goal: open Shopping (any app works).
  await page.getByRole('button', { name: '🔗 Add a goal from another app' }).click();
  await page.locator('#linkApp').selectOption('shopping'); assert.deepEqual(await page.locator('#linkKind option').allTextContents(), ['Open it', 'Spend time in it']);
  await page.locator('#linkKind').selectOption({ label: 'Spend time in it' }); await page.locator('#linkTarget').fill('1');
  await page.getByRole('button', { name: 'Add goal' }).click();
  assert.ok(await page.locator('.habit-card', { hasText: 'Spend 1 minute in Shopping' }).count());
  // XP earned in Language: half the target → half the points; then the whole → done, a streak day.
  await page.evaluate(() => globalThis.ccActivity.record('language:xp', 20)); await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.match(await card.textContent(), /15\/30 pts.*20 \/ 40 XP today/);
  assert.equal(await page.locator('#pointsNum').textContent(), '15');
  await page.evaluate(() => { globalThis.ccActivity.record('language:xp', 25); globalThis.ccActivity.record('ms:shopping', 61000); }); await page.reload();
  assert.match(await card.textContent(), /1 day.*30\/30 pts.*Done today ✓ \(45 XP\)/);
  assert.match(await page.locator('.habit-card', { hasText: 'Spend 1 minute in Shopping' }).textContent(), /Done today ✓/);
  // The target can be changed (✎).
  await card.locator('.edit-icon').click(); await page.locator('#editLinkTarget').fill('100'); await page.locator('#saveEditBtn').click();
  assert.match(await card.textContent(), /14\/30 pts.*45 \/ 100 XP today/);
  // From the app itself: a Language practice counts for "Finish 1 Language practice".
  await page.getByRole('button', { name: '🔗 Add a goal from another app' }).click();
  await page.locator('#linkKind').selectOption({ label: 'Finish practices' }); await page.getByRole('button', { name: 'Add goal' }).click();
  await page.locator('.habit-card', { hasText: 'Finish 1 Language practice' }).getByRole('link', { name: 'Open Language ›' }).click();
  await page.getByRole('tab', { name: '📚 Learn' }).click(); await page.getByRole('button', { name: /Numbers/ }).click(); await page.getByRole('button', { name: '▶ Practise' }).click();
  for (let i = 0; i < 10; i++) { const t = page.locator('.lg-type'); if (await t.count()) { await t.fill('x'); await page.getByRole('button', { name: 'Check' }).click(); } else await page.locator('.lg-choice').first().click(); await page.locator('.lg-feedback .btn.primary').click(); }
  await page.getByRole('button', { name: 'Done' }).click(); await page.goBack(); await page.waitForURL(/gameoflife/); await page.locator('#habitList .habit-card').first().waitFor();
  assert.match(await page.locator('.habit-card', { hasText: 'Finish 1 Language practice' }).textContent(), /Done today ✓/);
  assert.deepEqual(errors, []); await context.close();
});
