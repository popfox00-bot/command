// Bills and Inventory (`npm run test:web`).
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


async function open(hash) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  await context.route(/^https:\/\//, (r) => r.abort());
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept());
  await page.goto(`${origin}${BASE}index.html${hash}`);
  return { context, page, errors };
}
const today = () => new Date().toLocaleDateString('en-CA');
const shift = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA'); };

test('Bills: add from a starter and your own, ✓ Paid moves it on, autopay pays itself, totals, Budget counts it, a Game of Life goal', async () => {
  const { context, page, errors } = await open('#/bills');
  await page.getByRole('button', { name: '＋ Add' }).click();
  await page.getByRole('button', { name: /Netflix/ }).click();
  await page.getByLabel('Amount').fill('15.49'); await page.getByLabel('Next due').fill(today());
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Added Netflix' }).waitFor();
  // Your own: rent, autopay, its day already gone a month ago → paid by itself twice (last month's and today's... up to today).
  await page.getByRole('button', { name: '＋ Add' }).click(); await page.getByRole('button', { name: '✎ Your own' }).click();
  await page.getByLabel('Name').fill('Rent'); await page.getByLabel('Icon').fill('🏠'); await page.getByLabel('Amount').fill('1500'); await page.getByLabel('Next due').fill(shift(-3));
  await page.getByLabel('Autopay').check(); await page.getByRole('button', { name: 'Add', exact: true }).click();
  const sum = page.locator('.bl-sum');
  assert.match(await sum.textContent(), /A month\$1,515\.49.*A year\$18,185\.88/);
  assert.match(await sum.textContent(), /Bills \$1,500 · Subscriptions \$15\.49 a month \(\$185\.88 a year\)/);
  const netflix = page.locator('.bl-up .bl-row', { hasText: 'Netflix' }).first();
  assert.match(await netflix.textContent(), /Due today/);
  await netflix.getByRole('button', { name: 'Paid Netflix' }).click();
  assert.match(await page.locator('.bl-msg').textContent(), /Netflix paid: next due/);
  assert.equal(await page.locator('.bl-up .bl-row', { hasText: 'Netflix' }).first().locator('.bl-due.today').count(), 0);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('cc.bills')));
  const rent = st.bills.find((b) => b.name === 'Rent'); const nf = st.bills.find((b) => b.name === 'Netflix');
  assert.equal(rent.paid.length, 1); assert.ok(rent.paid[0].auto); assert.ok(rent.due > today(), 'autopay moved it on');
  assert.equal(nf.paid[0].amount, 15.49); assert.ok(nf.due > today());
  // Its page: history, stop (cancelled), start again.
  await page.getByRole('button', { name: 'Netflix: its page' }).first().click();
  assert.match(await page.locator('.bl-hist').textContent(), /\$15\.49/);
  await page.getByRole('button', { name: '⏹ Cancelled it' }).click(); assert.match(await page.locator('.bl-msg').textContent(), /stopped/);
  await page.getByRole('button', { name: '‹ Bills' }).click(); assert.match(await sum.textContent(), /A month\$1,500/);
  // Budget counts both payments (Bills switch on), read-only there.
  await page.goto(`${origin}${BASE}index.html#/budget`); await page.waitForFunction(() => document.body.textContent.includes('🎬 Netflix'));
  const body = await page.locator('body').textContent();
  assert.match(body, /🎬 Netflix/); assert.match(body, /🏠 Rent \(autopay\)/);
  // Recorded for Game of Life ("Pay 1 bill").
  const act = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cc.activity')))[0]);
  assert.equal(act['bills:paid'], 1);
  assert.deepEqual(errors, []); await context.close();
});

test('Inventory: add with a photo and a warranty, find it, rooms, its page, report and CSV', async () => {
  const { context, page, errors } = await open('#/inventory');
  await page.getByRole('button', { name: '＋ Add' }).click();
  await page.getByLabel('Name').fill('TV'); await page.getByLabel('Room').fill('Living room'); await page.getByLabel('Kind').selectOption('electronics');
  await page.getByLabel('Value each').fill('799.99'); await page.getByLabel('Brand').fill('Sony'); await page.getByLabel('Model').fill('Bravia 55'); await page.getByLabel('Serial number').fill('SN-4471');
  await page.getByLabel('Bought').fill(shift(-350)); await page.getByRole('button', { name: '1 year' }).click();
  // A photo (a small PNG made here).
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('input[aria-label="📷 Photo"]', { name: 'tv.png', mimeType: 'image/png', buffer: png });
  await page.locator('.inv-ok', { hasText: '✓ Photo' }).waitFor();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: '＋ Add' }).click();
  await page.getByLabel('Name').fill('Dining chair'); await page.getByLabel('Room').fill('Dining room'); await page.getByLabel('Kind').selectOption('furniture'); await page.getByLabel('Value each').fill('120'); await page.getByLabel('How many').fill('4');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  assert.match(await page.locator('.inv-sum').textContent(), /Worth in all\$1,279\.99.*Things5.*Under warranty1/);
  assert.match(await page.locator('.inv-alert').textContent(), /Warranty ending soon: TV \(1[45] days\)/);
  // Find by serial; filter by room.
  await page.getByLabel('Find').fill('sn-4471'); assert.deepEqual(await page.locator('.inv-text strong').allTextContents(), ['TV']);
  await page.getByLabel('Find').fill(''); await page.getByRole('button', { name: 'Dining room · 4' }).click(); assert.deepEqual(await page.locator('.inv-text strong').allTextContents(), ['Dining chair ×4']);
  await page.getByRole('button', { name: 'All rooms' }).click();
  // Its page, with the photo kept on this phone.
  await page.getByRole('button', { name: 'TV: its page' }).click();
  await page.waitForFunction(() => /blob:/.test(document.querySelector('.inv-photo')?.style.backgroundImage ?? ''));
  assert.match(await page.locator('.inv-page').textContent(), /💻 Electronics · 📍 Living room.*🛡️ Warranty ends in.*\$799\.99.*Sony.*Bravia 55.*SN-4471/);
  await page.getByRole('button', { name: '✎ Edit' }).click(); await page.getByLabel('Value each').fill('650'); await page.getByRole('button', { name: 'Save' }).click();
  assert.match(await page.locator('.inv-page').textContent(), /\$650/);
  await page.getByRole('button', { name: '‹ Inventory' }).click();
  // CSV and the report.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '⬇ CSV' }).click()]);
  const csv = (await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8')).split('\r\n');
  assert.equal(csv.length, 3); assert.match(csv.find((l) => l.startsWith('TV')), /^TV,Living room,Electronics,Sony,Bravia 55,SN-4471,1,650,650,/);
  await page.getByRole('button', { name: '📄 Report' }).click();
  assert.match(await page.locator('.inv-report').textContent(), /Home inventory.*5 things · \$1,130.*Living room · \$650.*Dining room · \$480/);
  assert.equal(await page.locator('.inv-table tbody tr').count(), 2);
  const act = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cc.activity')))[0]);
  assert.equal(act['inventory:add'], 2);
  assert.deepEqual(errors, []); await context.close();
});
