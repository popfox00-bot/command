// Language (`npm run test:web`): the offline translator (with a stand-in for the model, which is downloaded only after asking) and learning.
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


// A stand-in for the translation worker: "downloads" with progress, then puts each sentence in brackets with the model.
const FAKE = () => {
  const Real = globalThis.Worker; const loaded = new Set(); globalThis.__lgCalls = [];
  globalThis.Worker = function (url, opts) {
    if (!String(url).includes('translate-worker')) return new Real(url, opts);
    const w = { onmessage: null, terminate() {}, postMessage(m) {
      globalThis.__lgCalls.push(m.type); const send = (d) => setTimeout(() => w.onmessage?.({ data: { id: m.id, ...d } }), 20);
      if (m.type === 'load') { send({ type: 'progress', file: 'encoder', loaded: 50, total: 100 }); setTimeout(async () => { const c = await caches.open('transformers-cache'); for (const f of ['encoder_model_quantized.onnx', 'decoder_model_merged_quantized.onnx']) await c.put(`https://huggingface.co/${m.model}/resolve/main/onnx/${f}`, new Response('x')); loaded.add(m.model); send({ type: 'ready' }); }, 60); }
      else if (m.type === 'translate') send({ type: 'done', lines: m.lines.map((p) => p.map((s) => `[${m.model.split('-').pop()}] ${s}`)) });
    } };
    return w;
  };
};

async function open() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.route(/^https:\/\//, (r) => r.abort()); await context.addInitScript(FAKE);
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/language`); await page.locator('.lg').waitFor();
  return { context, page, errors };
}

test('Translate: asks before downloading a direction, then translates sentence by sentence; Spanish → Romanian goes through English; recent and saved words kept', async () => {
  const { context, page, errors } = await open();
  // Nothing is downloaded until asked.
  const dl = page.getByRole('button', { name: /Download English → Spanish \(113 MB\)/ }); await dl.waitFor();
  assert.equal(await page.getByRole('button', { name: '🔁 Translate' }).count(), 0);
  assert.deepEqual(await page.evaluate(() => globalThis.__lgCalls), []);
  await dl.click(); await page.getByRole('button', { name: '🔁 Translate' }).waitFor();
  await page.getByLabel('Text in English').fill('Where is the station? Two tickets.\nThanks.');
  await page.getByRole('button', { name: '🔁 Translate' }).click();
  await page.locator('.lg-outtext').waitFor();
  assert.equal(await page.locator('.lg-outtext').textContent(), '[es] Where is the station? [es] Two tickets.\n[es] Thanks.');
  assert.match(await page.locator('.lg-tr').textContent(), /Offline: English → Spanish runs on this phone/);
  // Spanish → Romanian needs both of its models (through English).
  await page.getByRole('group', { name: 'From' }).getByRole('button', { name: /Spanish/ }).click();
  await page.getByRole('group', { name: 'To' }).getByRole('button', { name: /Romanian/ }).click();
  assert.match(await page.locator('.lg-need').textContent(), /two models \(about 226 MB.*goes through English/);
  await page.getByRole('button', { name: /Download Spanish → English/ }).click(); await page.getByRole('button', { name: /Download English → Romanian/ }).click();
  await page.getByLabel('Text in Spanish').fill('Hola'); await page.getByRole('button', { name: '🔁 Translate' }).click();
  await page.waitForFunction(() => document.querySelector('.lg-outtext')?.textContent === '[ro] [en] Hola');
  // Recent translations, on this phone; a short one can be saved to learn.
  await page.getByRole('button', { name: '⭐ Save to learn' }).click();
  assert.equal(await page.locator('.lg-hist li').count(), 2);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('cc.language')));
  assert.deepEqual([st.from, st.to, st.words[0].src, st.words[0].dst], ['es', 'ro', 'Hola', '[ro] [en] Hola']);
  // Offline languages list.
  await page.locator('.lg-models summary').click();
  assert.equal(await page.locator('.lg-models li', { hasText: '✓' }).count(), 3);
  await page.locator('.lg-models li', { hasText: 'English → Spanish' }).getByRole('button', { name: 'Remove' }).click();
  await page.locator('.lg-models li', { hasText: 'English → Spanish' }).getByRole('button', { name: 'Download' }).waitFor();
  assert.deepEqual(errors, []); await context.close();
});

test('Learn (offline): pick languages, practise a topic (choose and type, accents forgiven), spaced review, my words, notes', async () => {
  const { context, page, errors } = await open(); await context.setOffline(true);
  await page.getByRole('tab', { name: '📚 Learn' }).click();
  await page.locator('.lg-pairsel .lg-pillrow').nth(1).getByRole('button', { name: /Romanian/ }).click();
  assert.match(await page.locator('.lg-pairsel').textContent(), /I speak.*English.*I'm learning/);
  assert.match(await page.locator('.lg-stats').textContent(), /0\/18\d/);
  await page.getByRole('button', { name: /Greetings: 0 of/ }).click();
  assert.ok(await page.locator('.lg-words li').count() >= 8);
  await page.getByRole('button', { name: '▶ Practise' }).click();
  // Answer every question right, from the course's own words.
  const { CARDS, show } = await import('../../web/apps/language/language-course.js');
  for (let i = 0; i < 10; i++) {
    const prompt = (await page.locator('.lg-prompt .lg-big').textContent()).trim(); const kind = (await page.locator('.lg-prompt .muted').textContent());
    const card = CARDS.find((c) => show(c, 'ro') === prompt || show(c, 'en') === prompt);
    if (/Type it/.test(kind)) { await page.locator('.lg-type').fill(show(card, 'ro').normalize('NFD').replace(/[̀-ͯ]/g, '')); await page.getByRole('button', { name: 'Check' }).click(); }
    else if (/What does this mean/.test(kind)) await page.locator('.lg-choice', { hasText: new RegExp(`^${show(card, 'en').replace(/[?.*+()]/g, '\\$&')}$`) }).click();
    else await page.locator('.lg-choice', { hasText: new RegExp(`^${show(card, 'ro').replace(/[?.*+()]/g, '\\$&')}$`) }).click();
    assert.match(await page.locator('.lg-feedback').textContent(), /✓ Right/);
    await page.locator('.lg-feedback .btn.primary').click();
  }
  assert.match(await page.locator('.lg-result').textContent(), /10 of 10 right/);
  // XP: every answer right (combo bonuses climbing) and a flawless +20: well past the 50 XP goal.
  const res = await page.locator('.lg-result').textContent(); const xp = Number(res.match(/\+(\d+) XP/)[1]);
  assert.ok(xp >= 180, res); assert.match(res, /including a \+20 bonus for a flawless practice/); assert.match(res, /Daily goal reached/); assert.match(res, /New badge: Flawless/);
  await page.getByRole('button', { name: 'Done' }).click();
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('cc.language')));
  assert.equal(Object.keys(st.srs).filter((k) => k.startsWith('ro:greet:')).length, 10); assert.equal(st.days.length, 1);
  assert.equal(st.xp, xp); assert.equal(st.log[Object.keys(st.log)[0]].answers, 10); assert.equal(st.perfect, 1); assert.ok(st.badges.includes('first') && st.badges.includes('perfect'));
  const act = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cc.activity')))[0]);
  assert.deepEqual([act['language:xp'], act['language:lesson'], act['language:goal']], [xp, 1, 1], 'recorded for Game of Life');
  assert.match(await page.locator('.lg-today').textContent(), /Daily goal done/);
  // The daily tracker: today ticked, the day's details, the goal choice, badges.
  await page.getByRole('button', { name: '📅 Daily tracker' }).click();
  assert.match(await page.locator('.lg-daydetail').textContent(), new RegExp(`${xp} XP · 🎯 goal met · 1 practice · 10/10 right`));
  await page.getByRole('button', { name: 'Intense · 200 XP' }).click();
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('cc.language'))).goal, 200);
  assert.deepEqual(await page.locator('.lg-badge.got strong').allTextContents(), ['First steps', 'Flawless', 'Big day']);
  await page.getByRole('button', { name: '‹ Topics' }).click();
  assert.match(await page.locator('.lg-stats').textContent(), /🔥 1/);
  // Nothing due yet (right answers come back later); a wrong one is due now.
  assert.equal(await page.locator('.lg-review').count(), 0);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cc.language')); const k = Object.keys(s.srs)[0]; s.srs[k].due = 0; localStorage.setItem('cc.language', JSON.stringify(s)); });
  await context.setOffline(false); await page.reload(); await page.locator('.lg').waitFor(); await context.setOffline(true); await page.getByRole('tab', { name: '📚 Learn' }).click();
  await page.getByRole('button', { name: '🔁 Review 1' }).click(); await page.locator('.lg-session').waitFor();
  await page.getByRole('button', { name: 'Stop' }).click();
  // Grammar notes and my words.
  await page.getByRole('button', { name: '📖 Romanian notes' }).click(); assert.ok(await page.locator('.lg-note').count() >= 3);
  await page.getByRole('button', { name: '‹ Topics' }).click(); await page.getByRole('button', { name: /My words \(0\)/ }).click();
  assert.match(await page.locator('[aria-label="My words"]').textContent(), /None yet/);
  assert.deepEqual(errors, []); await context.close();
});
