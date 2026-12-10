// The assistant (`npm run test:web`): 🎙️ opens it; typed requests done (World Trivia started, a Law School result set, a
// timer, a sum, a grocery item); a vague one asks which.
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


test('Assistant: typed requests done across the apps; asked when unsure', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('cc.assistant.speak', 'off'); localStorage.setItem('cc.lawschool', JSON.stringify({ schools: [{ id: 's1', name: 'Santa Clara University School of Law', state: 'CA', status: 'pending', lon: -121.94, lat: 37.35 }, { id: 's2', name: 'Yale Law School', state: 'CT', status: 'pending' }] })); } });
  await page.goto(`${origin}${BASE}index.html`);
  const ask = async (text) => { if (!(await page.locator('dialog.asst[open]').count())) await page.getByRole('button', { name: /^Assistant/ }).click(); const box = page.getByLabel('What to do', { exact: true }); await box.fill(text); await box.press('Enter'); };
  // World Trivia, started.
  await ask('start world countries trivia');
  await page.waitForURL(/#\/worldtrivia$/); await page.getByRole('button', { name: 'Give up' }).waitFor(); assert.match(await page.getByLabel('Time left').textContent(), /^1[45]:\d\d$/);
  await page.locator('dialog.asst[open]').waitFor({ state: 'detached' }).catch(() => {}); await page.getByLabel('Type a country').fill('france'); await page.getByText('✓ France', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Give up' }).click();
  // Law School: a result set, the school shown.
  await ask('change status in law school to accepted at Santa Clara');
  await page.waitForURL(/#\/lawschool$/); await page.getByRole('region', { name: 'Santa Clara University School of Law' }).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cc.lawschool')).schools[0].status), 'admitted');
  assert.match(await page.locator('.law-badge').textContent(), /Admitted/);
  // A timer; a sum (answered in the panel); a grocery item.
  await ask('set a timer for 5 minutes'); await page.waitForURL(/#\/clock$/); await page.locator('.ck-left').waitFor(); assert.match(await page.locator('.ck-left').textContent(), /^[45]:\d\d$/);
  await ask('what is 18 percent of 64'); await page.locator('.asst-answer', { hasText: '11.52' }).waitFor();
  await page.getByLabel('What to do', { exact: true }).fill('add oat milk to my grocery list'); await page.getByLabel('What to do', { exact: true }).press('Enter');
  await page.waitForURL(/#\/notes\/grocery$/); await page.getByText('oat milk', { exact: false }).first().waitFor();
  // Vague: which did you mean (or say it another way).
  await ask('weather and minecraft stuff');
  const pick = page.getByRole('group', { name: 'Which did you mean?' }); await pick.waitFor();
  await pick.getByRole('button', { name: 'Open Minecraft' }).click(); await page.waitForURL(/#\/minecraft$/);
  // An app opened by name.
  await ask('open garage'); await page.waitForURL(/#\/garage$/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Voice: set up first (Settings → Voice) before the assistant listens; the phrases kept encrypted; deleted', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`);
  // The mic before setup: asked to set up the voice (typing still works).
  await page.getByRole('button', { name: /^Assistant/ }).click();
  await page.getByRole('link', { name: '🎙️ Set up my voice' }).click(); await page.waitForURL(/#\/settings\/voice$/);
  await page.getByRole('button', { name: '🎙️ Set up my voice' }).waitFor();
  // The phrases (here, made-up sounds standing in for a voice) kept: encrypted on the device.
  await page.evaluate(async () => {
    const vp = await import('./lib/voice-profile.js');
    const sayIt = (i) => { const x = new Float32Array(16000 * 1.6); for (let k = 4800; k < 20800; k++) x[k] = 0.2 * Math.sin((2 * Math.PI * (120 + 15 * i + (k % 3200) / 40) * k) / 16000); return x; };
    await vp.save(vp.PHRASES.map((t, i) => vp.take(t, sayIt(i), i === 2 ? 'change status in lost cool to accepted' : t.toLowerCase())));
  });
  const raw = await page.evaluate(async () => { const { idb } = await import('./lib/idb.js'); const r = await idb.get('voice.profile'); return { iv: !!r.iv, bytes: r.data.byteLength, plain: new TextDecoder().decode(r.data).includes('open notes') }; });
  assert.ok(raw.iv && raw.bytes > 1000 && !raw.plain, `encrypted: ${JSON.stringify(raw)}`);
  await page.reload(); await page.locator('summary', { hasText: 'Voice' }).waitFor();
  const card = page.locator('.st-voice'); await card.locator('.badge', { hasText: /✓ Set up · 10 phrases/ }).waitFor();
  const fx = await card.textContent(); assert.ok(fx.includes(`"lost" → "law"`) && fx.includes(`"cool" → "school"`), fx);
  // The setup's phrase list, to redo it.
  await card.getByRole('button', { name: 'Redo the setup' }).click(); await card.locator('.st-voice-row').nth(9).waitFor(); assert.equal(await card.locator('.st-voice-row').count(), 10); await card.getByRole('button', { name: 'Cancel' }).click();
  page.once('dialog', (d) => d.accept()); await card.getByRole('button', { name: 'Delete my voice data' }).click();
  await card.getByRole('button', { name: '🎙️ Set up my voice' }).waitFor();
  assert.equal(await page.evaluate(async () => { const { idb } = await import('./lib/idb.js'); return (await idb.get('voice.profile')) ?? null; }), null);
  assert.deepEqual(errors, []);
  await context.close();
});
