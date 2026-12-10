// Home screen folders (`npm run test:web`): an app held over another becomes a folder; opened, renamed, emptied.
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


async function open() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.route(/^https:\/\//, (r) => r.abort());
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`); await page.locator('.app-tile[data-app="notes"]').waitFor();
  return { context, page, errors };
}
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.width * 0.4 }; };
/** A long press on a tile (editing starts), then `from` dragged and held over the middle of `to`, let go. */
async function holdOver(page, from, to, { hold = 700 } = {}) {
  const a = await center(page.locator(from)); await page.mouse.move(a.x, a.y); await page.mouse.down();
  const b = await center(page.locator(to)); await page.mouse.move(b.x, b.y, { steps: 10 }); await page.waitForTimeout(hold); await page.mouse.up();
}

test('Folders: an app held over another makes a 2×2 folder (named by its category); kept; another added; opened, renamed, emptied', async () => {
  const { context, page, errors } = await open();
  // (A long press starts editing.)
  const n = await center(page.locator('.app-tile[data-app="draw"]')); await page.mouse.move(n.x, n.y); await page.mouse.down(); await page.waitForTimeout(1300); await page.mouse.up();
  await page.getByRole('button', { name: 'Done' }).waitFor();
  await holdOver(page, '.app-tile[data-app="files"]', '.app-tile[data-app="notes"]');
  const folder = page.locator('.folder-tile'); await folder.waitFor();
  assert.equal(await folder.locator('.app-name').textContent(), 'Productivity');
  assert.equal(await folder.locator('.folder-mini').count(), 2);
  assert.equal(await page.locator('#app-grid .home-cat .app-tile[data-app="files"]').count(), 0, 'Files is in the folder now');
  // (A quick pass over an app only moves things aside: no folder.)
  await holdOver(page, '.app-tile[data-app="units"]', '.app-tile[data-app="clock"]', { hold: 0 });
  assert.equal(await page.locator('.folder-tile').count(), 1);
  // Another app held over the folder goes in.
  await holdOver(page, '.app-tile[data-app="draw"]', '.folder-tile');
  await page.locator('.folder-tile .folder-mini').nth(2).waitFor();
  await page.getByRole('button', { name: 'Done' }).click();
  const f = JSON.parse(await page.evaluate(() => localStorage.getItem('cc.home.folders'))); const id = Object.keys(f)[0];
  assert.deepEqual(f[id], { name: 'Productivity', apps: ['notes', 'files', 'draw'] });
  // Kept after a reload, where Notes was.
  await page.reload(); await page.locator('.folder-tile').waitFor();
  assert.equal(await page.locator('.home-cat[data-cat="productivity"] .app-tile').first().getAttribute('data-folder'), id);
  // Opened: its apps four at a time, renamed.
  await page.locator('.folder-tile').click(); await page.getByRole('dialog', { name: 'Productivity folder' }).waitFor(); const dlg = page.locator('.home-folder');
  assert.deepEqual(await dlg.locator('.app-name').allTextContents(), ['Notes', 'Files', 'Draw']);
  await dlg.getByRole('button', { name: 'Rename Productivity' }).click(); await dlg.getByLabel('Folder name').fill('Work'); await dlg.getByLabel('Folder name').press('Enter');
  await page.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('cc.home.folders')))[0].name === 'Work');
  await page.getByRole('dialog', { name: 'Work folder' }).waitFor({ timeout: 100 }).catch(() => {});
  // Long press inside: take two out; one left, it's an app again.
  const t = await center(dlg.locator('.app-tile[data-app="files"]')); await page.mouse.move(t.x, t.y); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
  await dlg.getByRole('button', { name: 'Take Files out of Work' }).click(); await dlg.getByRole('button', { name: 'Take Draw out of Work' }).click();
  await page.locator('.home-folder').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.folder-tile').count(), 0); assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('cc.home.folders'))), {});
  for (const a of ['notes', 'files', 'draw']) assert.equal(await page.locator(`.home-cat .app-tile[data-app="${a}"]`).count(), 1, a);
  assert.deepEqual(errors, []); await context.close();
});

test('Folders: an app opened from a folder; more than four make pages with dots', async () => {
  const { context, page, errors } = await open();
  await page.evaluate(() => localStorage.setItem('cc.home.folders', JSON.stringify({ fx: { name: 'Games', apps: ['dailygrid', 'wordladder', 'quicktap', 'worldtrivia', 'fortnite'] } })));
  await page.reload(); await page.locator('.folder-tile').click();
  const dlg = page.getByRole('dialog', { name: 'Games folder' }); await dlg.waitFor();
  assert.equal(await dlg.locator('.home-folder-page').count(), 2); assert.equal(await dlg.locator('.home-folder-dot').count(), 2);
  assert.equal(await dlg.locator('.home-folder-page').first().locator('.app-tile').count(), 4);
  await dlg.locator('.app-tile[data-app="quicktap"]').click(); await page.waitForURL(/#\/quicktap/);
  assert.equal(await page.locator('.home-folder').count(), 0);
  assert.deepEqual(errors, []); await context.close();
});
