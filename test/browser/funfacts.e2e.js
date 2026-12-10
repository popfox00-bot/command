// Fun Facts (`npm run test:web`): swipe, favorites, categories, shuffle, kept.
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


const DAY = 86400000;

test('Fun Facts: a card at a time, swiped or tapped on; ♥ keeps one in Favorites; categories narrow the deck; shuffle and in order; kept after a reload', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('cc.funfacts', JSON.stringify({ shuffle: false })); } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/funfacts`);
  const card = page.locator('.ff-card:not(.back)'); await card.waitFor();
  const total = Number((await card.locator('.ff-count').textContent()).match(/of ([\d,]+)/)[1].replace(/,/g, ''));
  assert.ok(total >= 2000, `${total} cards`);
  assert.match(await card.locator('.ff-count').textContent(), /^1 of /); assert.equal(await card.locator('.ff-cat').textContent(), ' Animals');
  const first = await card.locator('.ff-text').textContent();
  // Next by the button, back by a swipe to the right, next by a swipe to the left.
  await page.getByRole('button', { name: 'Next fact' }).click(); await page.locator('.ff-card:not(.back) .ff-count', { hasText: /^2 of / }).waitFor();
  const second = await card.locator('.ff-text').textContent(); assert.notEqual(second, first);
  const drag = async (dx) => { const b = await card.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); for (let k = 1; k <= 8; k++) await page.mouse.move(b.x + b.width / 2 + (dx * k) / 8, b.y + b.height / 2); await page.mouse.up(); };
  await drag(220); await page.locator('.ff-card:not(.back) .ff-count', { hasText: /^1 of / }).waitFor();
  await drag(-220); await page.locator('.ff-card:not(.back) .ff-count', { hasText: /^2 of / }).waitFor();
  await page.keyboard.press('ArrowRight'); await page.locator('.ff-card:not(.back) .ff-count', { hasText: /^3 of / }).waitFor();
  await page.keyboard.press('ArrowLeft'); await page.locator('.ff-card:not(.back) .ff-count', { hasText: /^2 of / }).waitFor();
  // ♥: in Favorites.
  await card.getByRole('button', { name: 'Add to favorites' }).click(); await card.getByRole('button', { name: 'Remove from favorites' }).waitFor();
  await page.getByRole('tab', { name: 'Favorites · 1' }).click(); await page.locator('.ff-card:not(.back) .ff-text', { hasText: second }).waitFor();
  assert.match(await card.locator('.ff-count').textContent(), /^1 of 1$/);
  // Categories: just Space.
  await page.getByRole('tab', { name: /All facts/ }).click(); await page.getByRole('button', { name: /^Categories/ }).click();
  await page.getByRole('button', { name: /Space · \d+/ }).click(); await page.locator('.ff-card:not(.back) .ff-cat', { hasText: 'Space' }).waitFor();
  const spaceN = Number((await card.locator('.ff-count').textContent()).match(/of ([\d,]+)/)[1].replace(/,/g, '')); assert.ok(spaceN >= 80 && spaceN < 200, `${spaceN}`);
  for (let k = 0; k < 5; k++) { await page.getByRole('button', { name: 'Next fact' }).click(); assert.equal((await card.locator('.ff-cat').textContent()).trim(), 'Space'); }
  // Shuffle: a different order of the same cards; In order goes back.
  const before = await card.locator('.ff-text').textContent();
  await page.getByRole('button', { name: /Shuffle/ }).click(); await page.waitForFunction((t) => document.querySelector('.ff-card:not(.back) .ff-text')?.textContent !== t, before);
  assert.equal(await page.getByRole('button', { name: /Shuffle/ }).getAttribute('aria-pressed'), 'true'); assert.equal((await card.locator('.ff-cat').textContent()).trim(), 'Space');
  const shuffled = await card.locator('.ff-text').textContent();
  // Kept after a reload: the category, the shuffle, the card, the favourite.
  await page.reload(); await card.waitFor();
  assert.equal(await card.locator('.ff-text').textContent(), shuffled); assert.equal(await page.getByRole('tab', { name: 'Favorites · 1' }).count(), 1);
  await page.getByRole('button', { name: 'In order' }).click(); assert.equal(await page.getByRole('button', { name: /Shuffle/ }).getAttribute('aria-pressed'), 'false');
  assert.deepEqual(errors, []); await context.close();
});
