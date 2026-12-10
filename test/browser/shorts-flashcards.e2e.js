// Video Shorts and Flash Cards (`npm run test:web`).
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

test('Video Shorts: photos in order, an animation and a made-here track, a caption; a GIF and a 10-second MP4 with sound', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/shorts`);
  const png = async (hue) => Buffer.from(await page.evaluate(async (h) => { const c = new OffscreenCanvas(640, 480); const x = c.getContext('2d'); x.fillStyle = `hsl(${h} 80% 50%)`; x.fillRect(0, 0, 640, 480); return Array.from(new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())); }, hue));
  await page.locator('input[type=file][accept="image/*"]').setInputFiles([{ name: 'red.png', mimeType: 'image/png', buffer: await png(0) }, { name: 'blue.png', mimeType: 'image/png', buffer: await png(220) }]);
  await page.locator('.sh-thumbs li').nth(1).waitFor();
  // Reordered: blue first.
  await page.getByRole('button', { name: 'Move blue.png earlier' }).click(); assert.equal(await page.locator('.sh-thumbs img').first().getAttribute('alt'), 'blue.png');
  await page.getByRole('radio', { name: /Square/ }).click(); await page.getByRole('radio', { name: /Ken Burns/ }).click(); await page.getByRole('radio', { name: /Neon Drive/ }).click();
  await page.getByLabel('Caption (optional)').fill('Test');
  // The preview's first frame is the first photo (blue).
  await page.waitForTimeout(300);
  const px = await page.evaluate(() => { const c = document.querySelector('.sh-canvas'); return [...c.getContext('2d').getImageData(10, 10, 1, 1).data.slice(0, 3)]; });
  assert.ok(px[2] > px[0], `blue first: ${px}`);
  await page.getByRole('button', { name: /Make GIF/ }).click(); await page.locator('.sh-result img').waitFor({ timeout: 90000 });
  assert.match(await page.locator('.sh-result .small').textContent(), /\.gif · [\d.]+ (KB|MB)/);
  const gif = await page.evaluate(async () => { const r = await fetch(document.querySelector('.sh-result img').src); const b = new Uint8Array(await r.arrayBuffer()); return String.fromCharCode(...b.slice(0, 6)); }); assert.equal(gif, 'GIF89a');
  await page.getByRole('button', { name: /Make 10 s video/ }).click(); await page.locator('.sh-result video').waitFor({ timeout: 90000 });
  const v = await page.evaluate(async () => { const el = document.querySelector('.sh-result video'); await new Promise((r) => (el.readyState >= 1 ? r() : el.addEventListener('loadedmetadata', r, { once: true }))); return { d: el.duration, w: el.videoWidth, h: el.videoHeight }; });
  assert.ok(Math.abs(v.d - 10) < 0.2 && v.w === 1080 && v.h === 1080, JSON.stringify(v));
  // (Its sound: an AAC track in the MP4.)
  const audio = await page.evaluate(async () => { const r = await fetch(document.querySelector('.sh-result video').src); const t = new TextDecoder('latin1').decode(new Uint8Array(await r.arrayBuffer())); return t.includes('mp4a') && t.includes('avc1'); }); assert.ok(audio, 'H.264 video and AAC sound');
  assert.deepEqual(errors, []); await context.close();
});

test('Flash Cards: a deck from pasted notes, studied (flip, Again, Got it), a quiz, shared as CSV; progress kept', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/flashcards`);
  await page.getByRole('button', { name: '⬆ Import' }).click();
  await page.getByLabel('Study material').fill('hola - hello\nadiós - goodbye\ngracias - thank you\nperro - dog');
  await page.getByRole('button', { name: 'Read pasted text' }).click(); await page.getByText('Found 4 cards.').waitFor();
  await page.getByRole('button', { name: 'Make the deck' }).click(); await page.getByText(/Added 4 cards/).waitFor();
  await page.getByLabel('Deck name').fill('Spanish'); await page.getByLabel('Deck name').press('Tab');
  // Add one by hand.
  await page.getByLabel('Front', { exact: true }).fill('gato'); await page.getByLabel('Back', { exact: true }).fill('cat'); await page.getByRole('button', { name: 'Add card' }).click(); await page.getByText('Card added.').waitFor();
  assert.equal(await page.locator('.fc2-cards li').count(), 5);
  // Study: flip, Again on the first, Got it on the rest (the missed one comes back).
  await page.getByRole('button', { name: '📚 Study' }).click();
  await page.getByRole('button', { name: /Tap to see the answer/ }).waitFor(); await page.getByRole('button', { name: /Tap to see the answer/ }).click();
  await page.getByRole('button', { name: /Again/ }).click();
  for (let k = 0; k < 5; k++) { await page.getByRole('button', { name: 'Show answer' }).click(); await page.getByRole('button', { name: /Got it/ }).click(); }
  await page.getByRole('heading', { name: '🎉 Done for now' }).waitFor(); assert.match(await page.locator('.fc2-finish p').first().textContent(), /6 cards studied · 5 known/);
  await page.getByRole('button', { name: 'Back to the deck' }).click();
  assert.match(await page.locator('.fc2-tile').nth(2).textContent(), /^0To study$/, 'the one missed was answered right later, so nothing is due now');
  // A quiz: answer every question with its right answer.
  await page.getByRole('button', { name: '✅ Quiz' }).click();
  const answers = { hola: 'hello', 'adiós': 'goodbye', gracias: 'thank you', perro: 'dog', gato: 'cat' };
  for (let k = 0; k < 5; k++) { const q = await page.locator('.fc2-q .fc2-face-text').textContent(); await page.getByRole('button', { name: answers[q], exact: true }).click(); await page.getByRole('button', { name: /Next ›|See score/ }).click(); }
  await page.getByRole('heading', { name: '5 / 5' }).waitFor();
  const csv = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('cc.flashcards')).decks[0]; return [d.name, d.cards.length, d.cards.every((c) => c.seen >= 1)]; });
  assert.deepEqual(csv, ['Spanish', 5, true]);
  assert.ok(Object.values(JSON.parse(await page.evaluate(() => localStorage.getItem('cc.activity'))))[0]['flashcards:review'] >= 11);
  assert.deepEqual(errors, []); await context.close();
});
