// Browser tests for the PWA tools (`npm run test:web`). Needs Playwright's Chromium:
//   npx playwright install chromium   (or set PLAYWRIGHT_CHROMIUM_EXECUTABLE)
// Serves web/ under /command/web/, the same sub-path GitHub Pages uses.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { createPdf } from '../../web/lib/pdf-writer.js';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE_PATH = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf' };

let server; let browser; let origin; let files;

before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith(BASE_PATH)) { res.writeHead(404).end(); return; }
    const rel = path.slice(BASE_PATH.length) || 'index.html';
    try {
      const body = await readFile(join(WEB, rel.endsWith('/') ? rel + 'index.html' : rel));
      res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });

  const dir = await mkdtemp(join(tmpdir(), 'cc-e2e-'));
  const jpeg = new Uint8Array(await readFile(resolve(import.meta.dirname, '../fixtures/web/tiny.jpg')));
  const pdf = createPdf([{ width: 64, height: 48, image: { kind: 'jpeg', bytes: jpeg } }, { width: 64, height: 48, image: { kind: 'jpeg', bytes: jpeg } }]);
  await writeFile(join(dir, 'two-pages.pdf'), pdf);
  files = [resolve(import.meta.dirname, '../fixtures/web/tiny.jpg'), join(WEB, 'icons/icon-512.png'), join(dir, 'two-pages.pdf')];
});

after(async () => { await browser?.close(); server?.close(); });

async function openApp(context, hash = '') {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${origin}${BASE_PATH}${hash}`);
  return { page, errors };
}

async function convertTo(page, label) {
  await page.getByRole('radio', { name: label, exact: true }).click();
  await page.getByRole('button', { name: /^Convert/ }).click();
  await page.waitForSelector('.results:not([hidden]) h3');
  return page.$$eval('.result strong', (els) => els.map((e) => e.textContent));
}

test('home screen of apps: Files holds the others, Jobs is in Settings; old links still work; no setup needed', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const { page, errors } = await openApp(context);
  await page.waitForSelector('.app-tile');
  assert.deepEqual(await page.$$eval('.app-name', (els) => els.map((e) => e.textContent)), ['Notes', 'Files', 'Draw', 'Units', 'Clock', 'Calculator', 'Garage', 'Parking', 'Law School', 'Travel', 'Storage', 'Laundry Timer', 'Recipes', 'Budget', 'Workouts', 'Plants', 'Focus', 'Meal Planner', 'Flash Cards', 'Checklists', 'Game of Life', 'Bills', 'Inventory', 'Language', 'Rap', 'Shopping', 'Events', 'Playlist', 'Fun Facts', 'Video Shorts', 'Inkling', 'Trade Desk', 'Games', 'Basketball Draft', 'Best Move', 'Checkers', 'That One Ad', 'Spelling Bee', 'Daily Word', 'Solitaire', 'Tile Match', 'Blackjack', 'Daily Grid', 'Word Ladder', 'Quick Tap', 'World Trivia', 'GTA', 'Fortnite', 'Minecraft']);
  assert.equal(await page.textContent('#title'), 'Command');
  // Files: a page of its apps; each opens with its own name, back to Files.
  await page.click('.app-tile >> text=Files');
  await page.waitForSelector('.studio-hub .app-tile');
  assert.equal(await page.textContent('#title'), 'Files');
  assert.deepEqual(await page.$$eval('.studio-hub .app-name', (els) => els.map((e) => e.textContent)), ['Photo Editor', 'Video Editor', 'Convert', 'PDF', 'Scan']);
  await page.click('.studio-hub .app-tile >> text=Photo Editor');
  await page.waitForSelector('.studio-sub:not([hidden]) [role=tab]');
  assert.equal(await page.textContent('#title'), 'Photo Editor');
  assert.deepEqual(await page.$$eval('.studio-sub [role=tab]', (els) => els.map((e) => e.textContent)), ['✏️ Edit', '🧩 Collage', '✂️ Cutout']);
  assert.equal(await page.textContent('#view-app .back'), '‹ Files');
  await page.click('#view-app .back');
  await page.waitForFunction(() => location.hash === '#/files');
  // Scan has documents and QR codes.
  await page.click('.studio-hub .app-tile >> text=Scan');
  await page.waitForSelector('.studio-sub:not([hidden]) [role=tab]');
  assert.deepEqual(await page.$$eval('.studio-sub:not([hidden]) [role=tab]', (els) => els.map((e) => e.textContent)), ['📄 Documents', '▦ QR codes']);
  await page.click('.studio-sub >> text=▦ QR codes');
  await page.waitForSelector('#view-app:not([hidden]) >> text=QR & Barcode');
  assert.equal(await page.textContent('#title'), 'Scan');
  await page.click('#view-app .back');
  await page.click('#view-app .back');
  await page.waitForSelector('#view-home:not([hidden])');
  // Jobs lives in Settings now, and goes back there.
  await page.click('#home-settings');
  await page.click('.st-link >> text=Jobs');
  await page.waitForSelector('#view-jobs:not([hidden])');
  assert.equal(await page.isVisible('#jobs-actions'), true);
  await page.click('#view-jobs .back');
  await page.waitForFunction(() => location.hash === '#/settings');
  await page.click('#view-app .back');
  await page.click('.app-tile >> text=Draw');
  await page.waitForSelector('text=New drawing');
  assert.equal(await page.isVisible('#settings[open]'), false);
  assert.equal(await page.isVisible('#jobs-actions'), false, 'jobs buttons hidden in apps');
  assert.equal(await page.isVisible('#update'), false, 'no update prompt on a first visit');
  // Bookmarks from before: Tools goes home, its tools to their own apps.
  for (const [from, to] of [['#/qr', '#/files/qr'], ['#/tools', '#/'], ['#/tools/editor', '#/files/photo'], ['#/tools/editor/pdf', '#/files/pdf'], ['#/tools/draw', '#/draw'], ['#/tools/qr', '#/files/qr']]) {
    // (Tried again if a page busy loading (its service worker installing) misses the change.)
    for (let tryNo = 0; ; tryNo++) {
      await page.goto(`${origin}${BASE_PATH}${from}`);
      const ok = await page.waitForFunction((t) => location.hash === t, to, { timeout: 8000 }).then(() => true, () => false);
      if (ok) break;
      assert.ok(tryNo < 2, `${from} didn't go to ${to} (at ${await page.evaluate(() => location.hash)})`);
    }
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('converter: images and PDFs to JPEG, PNG, WebP and one combined PDF', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const { page, errors } = await openApp(context, '#/tools/convert');
  await page.setInputFiles('#cv-files', files);
  await page.waitForSelector('.file-list li:nth-child(3)');
  assert.deepEqual(await page.$$eval('.file .badge', (els) => els.map((e) => e.textContent)), ['JPEG', 'PNG', 'PDF']);

  assert.deepEqual(await convertTo(page, 'JPEG'), ['tiny.jpg', 'icon-512.jpg', 'two-pages-p1.jpg', 'two-pages-p2.jpg']);
  assert.deepEqual(await convertTo(page, 'PNG'), ['tiny.png', 'icon-512.png', 'two-pages-p1.png', 'two-pages-p2.png']);
  assert.deepEqual(await convertTo(page, 'WebP'), ['tiny.webp', 'icon-512.webp', 'two-pages-p1.webp', 'two-pages-p2.webp']);
  const pdf = await convertTo(page, 'PDF');
  assert.deepEqual(pdf, ['tiny-and-2-more.pdf']);
  assert.match(await page.textContent('.result .muted'), /4 pages/);
  assert.doesNotMatch(await page.textContent('.results'), /null|undefined/);
  await page.waitForSelector('button:has-text("Download all")', { state: 'detached' }).catch(() => {});
  assert.deepEqual(errors, []);
  await context.close();
});

test('converter: max size and output types are applied', async () => {
  const context = await browser.newContext();
  const { page } = await openApp(context, '#/tools/convert');
  await page.setInputFiles('#cv-files', [files[1]]); // 512x512 PNG
  await page.getByRole('radio', { name: 'JPEG', exact: true }).click();
  await page.selectOption('.field select', '1080');
  await page.getByRole('button', { name: /^Convert/ }).click();
  await page.waitForSelector('.result');
  assert.match(await page.textContent('.result .muted'), /512×512/, 'never upscales');
  const type = await page.$eval('.result img', async (img) => (await (await fetch(img.src)).blob()).type);
  assert.equal(type, 'image/jpeg');
  await context.close();
});

test('WebP encoder (WebAssembly, used on Safari) produces a real WebP', async () => {
  const context = await browser.newContext();
  const { page } = await openApp(context, '#/tools');
  const header = await page.evaluate(async () => {
    const { encodeWebp } = await import('./lib/webp.js');
    const c = new OffscreenCanvas(8, 8);
    const x = c.getContext('2d'); x.fillStyle = 'red'; x.fillRect(0, 0, 8, 8);
    const out = await encodeWebp(x.getImageData(0, 0, 8, 8), 80);
    return String.fromCharCode(...out.slice(0, 4)) + String.fromCharCode(...out.slice(8, 12));
  });
  assert.equal(header, 'RIFFWEBP');
  await context.close();
});

test('works offline after the first visit', async () => {
  const context = await browser.newContext();
  const { page } = await openApp(context, '#/tools');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.goto(`${origin}${BASE_PATH}#/tools/convert`);
  await page.setInputFiles('#cv-files', files);
  const names = await convertTo(page, 'PNG');
  assert.equal(names.length, 4, 'images and PDFs convert with no network');
  await context.close();
});

test('Files app: old converter link redirects, and Edit sends a converted image to the photo editor', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const { page, errors } = await openApp(context, '#/tools/convert');
  await page.waitForFunction(() => location.hash === '#/files/convert');
  await page.setInputFiles('#cv-files', [files[1]]);
  await convertTo(page, 'PNG');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.waitForFunction(() => location.hash === '#/files/photo');
  await page.waitForSelector('.ed-canvas');
  assert.equal(await page.getAttribute('[role=tab][aria-selected=true]', 'href'), '#/files/photo');
  // Back to Convert: its results are kept (each stays alive).
  await page.click('#view-app .back');
  await page.click('.studio-hub .app-tile >> text=Convert');
  await page.waitForSelector('.result');
  assert.deepEqual(errors, []);
  await context.close();
});

test('on a phone, nothing zooms in when tapped: every text box and picker at 16px at least, in every app and page; none wider than the screen', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const { page } = await openApp(context);
  const where = ['', '#/files', '#/notes', '#/draw', '#/units', '#/rap', '#/updates', '#/calendar', '#/settings', '#/sports',
    '#/files/photo', '#/files/collage', '#/files/cutout', '#/files/convert', '#/files/pdf', '#/files/scan', '#/files/qr'].map((h) => `${BASE_PATH}${h}`)
    .concat(['apps/inkling/index.html', 'apps/tradedesk/index.html', 'apps/laundrytimer/index.html', 'apps/worldatlas/index.html'].map((p) => `${BASE_PATH}${p}`));
  for (const url of where) {
    await page.goto(`${origin}${url}`);
    await page.waitForTimeout(400);
    const got = await page.evaluate(() => {
      document.querySelectorAll('details').forEach((d) => { d.open = true; });
      const boxes = [...document.querySelectorAll('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]):not([type=hidden]), select, textarea')];
      return {
        viewport: document.querySelector('meta[name=viewport]')?.content ?? '',
        small: boxes.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.className || e.getAttribute('aria-label') || e.tagName),
        width: document.documentElement.scrollWidth,
      };
    });
    assert.match(got.viewport, /maximum-scale=1/, `${url}: the page can't be zoomed in by itself`);
    assert.deepEqual(got.small, [], `${url}: text boxes under 16px`);
    assert.ok(got.width <= 390, `${url}: ${got.width}px wide`);
  }
  await context.close();
});
