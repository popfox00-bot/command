// Playlist (`npm run test:web`): audio files heard on the phone, typed songs, the order and its reasons.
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
const SR = 11025;
/** A WAV (16-bit mono) of a beat at `bpm` over a chord, `secs` long; `fade` 'out' at its end. */
function wav({ bpm, notes, secs = 45, fadeOut = false }) {
  const n = SR * secs; const pcm = Buffer.alloc(44 + n * 2); const beat = 60 / bpm;
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + n * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / SR; let x = 0; for (const f of notes) x += 0.1 * Math.sin(2 * Math.PI * f * t);
    const b = (t % beat) / beat; if (b < 0.03) x += 0.6 * Math.sin(2 * Math.PI * 60 * t) * (1 - b / 0.03);
    if (fadeOut && t > secs - 12) x *= (secs - t) / 12;
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x * 0.5 * 32767))), 44 + i * 2);
  }
  return pcm;
}

test('Playlist: audio files heard on the phone (their first and last 20 s) and a typed song, ordered for listening with a reason for each pairing; offline', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.route(/^https:\/\//, (r) => r.abort());
  await context.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('cc.playlist', JSON.stringify({ songs: [], online: false })); } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/playlist`);
  // Typed: a song and an album line (the album needs the network: offline, it says so).
  await page.getByLabel('Songs, albums or links').fill('Hello - Adele\nhttps://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
  await page.getByRole('button', { name: '＋ Add' }).click();
  await page.getByText(/Added 1 song\. Spotify links can't be read by a web app/).waitFor();
  // Three files: 100 BPM in A minor, 100 BPM in C major (its neighbour), 140 BPM in F♯ major (a clash).
  await page.locator('input[type=file][accept^="audio/"]').first().setInputFiles([
    { name: 'Band - Fast Clash.wav', mimeType: 'audio/wav', buffer: wav({ bpm: 140, notes: [185, 233.08, 277.18] }) },
    { name: 'Band - Calm Opener.wav', mimeType: 'audio/wav', buffer: wav({ bpm: 100, notes: [220, 261.63, 329.63], fadeOut: true }) },
    { name: 'Other - Smooth Follow.wav', mimeType: 'audio/wav', buffer: wav({ bpm: 101, notes: [261.63, 329.63, 392] }) },
  ]);
  await page.getByText(/3 files added: they're heard on the phone/).waitFor();
  assert.equal(await page.locator('.pl-list .pl-song').count(), 4); // (before ordering: shown as added)
  await page.getByRole('button', { name: /Listen & order/ }).click();
  const order = page.getByRole('region', { name: 'In order' }); await order.waitFor({ timeout: 60000 });
  await page.getByText(/Ordered 4 songs\. 1 couldn't be heard/).waitFor();
  const names = await order.locator('.pl-song strong').allTextContents();
  assert.equal(names.length, 4);
  assert.ok(names.indexOf('Smooth Follow') === names.indexOf('Calm Opener') + 1 || names.indexOf('Calm Opener') === names.indexOf('Smooth Follow') + 1, `the matched pair together: ${names}`);
  const whys = await order.locator('.pl-why').allTextContents(); assert.equal(whys.length, 3);
  assert.ok(whys.some((w) => /same tempo \(10[01]→10[01] BPM\)/.test(w) && /neighbouring keys/.test(w)), whys.join(' | '));
  const sums = await order.locator('.pl-sum').allTextContents();
  assert.ok(sums.filter((s) => /heard: your file \(first and last 20 s\)/.test(s)).length === 3 && sums.some((s) => /not heard yet/.test(s)), sums.join(' | '));
  assert.match(sums.join(' '), /10[01] BPM · 8A/);
  // Kept after a reload (the order and the files).
  await page.reload(); await page.getByRole('region', { name: 'In order' }).waitFor();
  assert.deepEqual(await page.getByRole('region', { name: 'In order' }).locator('.pl-song strong').allTextContents(), names);
  assert.deepEqual(errors, []); await context.close();
});
