// Garage (`npm run test:web`): the built-in 2013 Volvo S60 T5, its schedule (marked done), its 3D model (a part found),
// its parts, its details and NHTSA's recalls; a vehicle added by VIN, looked up the first time.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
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

test('Garage: the S60 to start with; its schedule marked done; a part found in 3D; parts; details with NHTSA\'s recalls; a vehicle added by VIN', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const asked = [];
  const json = (body) => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await context.route('https://api.nhtsa.gov/**', (r) => { const u = r.request().url(); asked.push(u);
    if (u.includes('/recalls/')) return r.fulfill(json({ results: u.includes('model=S60') ? [{ NHTSACampaignNumber: '13V999000', ReportReceivedDate: '05/01/2013', Component: 'FUEL SYSTEM', Summary: 'A fuel line may crack.', Remedy: 'Dealers will replace it.' }] : [] }));
    return r.fulfill(json({ Results: [{ OverallRating: '5', VehicleDescription: 'Test car', VehicleId: 1 }] })); });
  await context.route('https://vpic.nhtsa.dot.gov/**', (r) => { asked.push(r.request().url()); return r.fulfill(json({ Results: [{ ModelYear: '2018', Make: 'TOYOTA', Model: 'Camry', Trim: 'SE', BodyClass: 'Sedan/Saloon', DisplacementL: '2.5', EngineCylinders: '4', EngineHP: '203', FuelTypePrimary: 'Gasoline', DriveType: 'FWD/Front-Wheel Drive' }] })); });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`);
  await page.locator('.app-tile[data-app="garage"]').click(); await page.waitForURL(/#\/garage$/);
  assert.equal(await page.locator('.gar-head h2').textContent(), '2013 Volvo S60 T5');
  // 🗓 Schedule: at 95,000 miles, never done here: overdue; the oil done: next due in 10,000 miles.
  await page.getByLabel('Odometer').fill('95000'); await page.getByLabel('Odometer').press('Enter'); await page.getByLabel('Odometer').blur();
  const oil = page.locator('.gar-job', { hasText: 'Engine oil and filter' });
  await oil.waitFor(); assert.match(await oil.getAttribute('class'), /gar-overdue/);
  page.once('dialog', (d) => d.accept('94800'));
  await page.getByRole('button', { name: 'Mark Engine oil and filter done' }).click();
  await page.getByText('Engine oil and filter marked done.').waitFor();
  assert.match(await oil.getAttribute('class'), /gar-ok/); assert.match(await oil.textContent(), /Up to date.*in 9,800 mi · by .*last at 94,800 mi/);
  assert.match(await page.getByLabel('Maintenance', { exact: true }).textContent(), /overdue/);
  assert.match(await page.locator('.gar-job', { hasText: 'Timing belt' }).textContent(), /Every 120,000 mi or 10 years/);
  // 🚗 3D: the model drawn; a part found: turned to, marked, its card with how-to and shops.
  await page.getByRole('tab', { name: '3D' }).click();
  const canvas = page.locator('.gar-canvas'); await canvas.waitFor();
  await page.waitForFunction(() => { const c = document.querySelector('.gar-canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n > 20000; });
  await page.getByLabel('Find a part').fill('battery'); await page.getByRole('button', { name: 'Find', exact: true }).click();
  const card = page.locator('.gar-part'); await card.waitFor();
  assert.match(await card.textContent(), /^BatteryElectrical.*driver side/);
  // Three DIY videos on YouTube (this car, where it is, the same platform's guides), and two shops.
  const vids = card.getByRole('list', { name: 'DIY videos' }).getByRole('link'); assert.equal(await vids.count(), 3);
  assert.match(decodeURIComponent(await vids.first().getAttribute('href')), /youtube\.com\/results\?search_query=2013 Volvo S60 T5 Battery replacement DIY/);
  assert.match(await vids.nth(2).textContent(), /Same-platform guides \(Volvo P3\)/);
  // A video of your own kept for the part (a YouTube link), then removed.
  page.once('dialog', (d) => d.accept('My battery swap'));
  await card.getByLabel('Keep a video for Battery').fill('https://youtu.be/dQw4w9WgXcQ'); await card.getByRole('button', { name: 'Keep' }).click();
  const kept = page.locator('.gar-part').getByRole('list', { name: 'Videos you kept' }); await kept.waitFor();
  assert.equal(await kept.getByRole('link').getAttribute('href'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'); assert.match(await kept.textContent(), /My battery swap/);
  // A drag turns it (the picture changes); the battery stays chosen.
  const shot = () => canvas.evaluate((c) => c.toDataURL());
  const before = await shot(); const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 100, box.y + 100); await page.mouse.down(); await page.mouse.move(box.x + 180, box.y + 110, { steps: 6 }); await page.mouse.up();
  assert.notEqual(await shot(), before); assert.match(await page.locator('.gar-part').textContent(), /^Battery/);
  await page.getByLabel('Find a part').fill('nothing like this'); await page.getByRole('button', { name: 'Find', exact: true }).click(); await page.getByText('No part matches "nothing like this".').waitFor();
  // 🔩 Parts: searched; shown in 3D.
  await page.getByRole('tab', { name: 'Parts' }).click(); await page.getByLabel('Search parts').fill('pollen');
  assert.deepEqual(await page.locator('.gar-part-row strong').allTextContents(), ['Cabin air filter']);
  await page.getByRole('button', { name: 'Show Cabin air filter in 3D' }).click(); await page.locator('.gar-part', { hasText: 'Cabin air filter' }).waitFor();
  // ℹ️ Details: built-in specs, and NHTSA's recall and rating (looked up the first time).
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.locator('.gar-recalls li').first().waitFor();
  assert.match(await page.getByLabel('Specifications').textContent(), /Engine2\.5 L turbocharged inline-5/);
  assert.match(await page.locator('.gar-recalls').textContent(), /FUEL SYSTEM · 13V999000.*A fuel line may crack\..*Remedy: Dealers will replace it\./);
  await page.getByText('⭐ NHTSA overall crash rating: 5 of 5').waitFor();
  // Added by VIN: decoded, its own general schedule.
  await page.getByRole('button', { name: 'Add vehicle' }).click();
  await page.getByLabel('Year').selectOption('2018'); await page.getByLabel('Make').fill('Toyota'); await page.getByLabel('Model').fill('Camry'); await page.getByLabel('VIN').fill('4T1B11HK5JU123456'); await page.getByLabel('Miles').fill('41000');
  await page.getByRole('button', { name: 'Add to garage' }).click();
  await page.getByRole('heading', { name: 'Recalls' }).waitFor(); await page.getByText('No recalls listed for this model year.').waitFor();
  assert.match(await page.getByLabel('Specifications').textContent(), /BodySedan\/Saloon.*Horsepower203/);
  assert.ok(asked.some((u) => u.includes('DecodeVinValues/4T1B11HK5JU123456')));
  await page.getByRole('tab', { name: 'Schedule' }).click(); assert.match(await page.locator('.gar-job', { hasText: 'Engine oil and filter' }).textContent(), /Every 7,500 mi or 12 months/);
  // Kept after a reload.
  await page.reload(); await page.getByLabel('Vehicle', { exact: true }).waitFor();
  assert.deepEqual(await page.getByLabel('Vehicle', { exact: true }).locator('option').allTextContents(), ['2013 Volvo S60 T5', '2018 Toyota Camry SE']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Garage → Costs: fill-ups (miles per gallon, cost per mile), an expense, spending by month; a receipt photo read on the phone fills in the form', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/garage`); await page.getByRole('tab', { name: 'Costs' }).click();
  const fillUp = async (date, miles, gal, cost) => {
    await page.getByRole('button', { name: '⛽ Add fill-up' }).click(); const f = page.getByRole('form', { name: 'Add fill-up' });
    await f.getByLabel('Date').fill(date); await f.getByLabel('Odometer at fill-up').fill(String(miles)); await f.getByLabel('Gallons').fill(String(gal)); await f.getByLabel('Fuel cost').fill(String(cost));
    await f.getByRole('button', { name: 'Add' }).click(); await page.getByText('Fill-up added.').waitFor();
  };
  await fillUp('2026-10-01', 90000, 12, 42); await fillUp('2026-11-01', 90360, 12, 44);
  const tiles = await page.locator('.gar-tiles').first().textContent();
  assert.match(tiles, /Miles per gallon30/); assert.match(tiles, /Cost per mile\$0\.24over 360 mi/);
  await page.getByRole('button', { name: '🧾 Add expense' }).click(); const ex = page.getByRole('form', { name: 'Add expense' });
  await ex.getByLabel('Kind').selectOption('Insurance'); await ex.getByLabel('Amount').fill('120'); await ex.getByLabel('Date').fill('2026-11-05'); await ex.getByRole('button', { name: 'Add' }).click();
  await page.getByText('Expense added.').waitFor();
  assert.equal(await page.locator('.gar-log-row').count(), 3);
  assert.match(await page.locator('.gar-table').evaluate((d) => d.textContent), /Nov\$44\.00\$120\.00/);
  assert.ok(await page.locator('.gar-chart .gar-other').count() >= 1);
  // A receipt: its photo read here (Tesseract, offline); a service receipt fills in an expense, the photo kept with it.
  const png = await page.evaluate(async () => { const c = new OffscreenCanvas(900, 700); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 700); x.fillStyle = '#000'; x.font = 'bold 54px sans-serif';
    ['JIFFY LUBE', 'Oil Change Service', 'Date: Nov 20, 2026', 'Subtotal 70.00', 'Tax 5.60', 'TOTAL 75.60'].forEach((t, i) => x.fillText(t, 60, 100 + i * 100));
    const b = await c.convertToBlob({ type: 'image/png' }); const s = new Uint8Array(await b.arrayBuffer()); let t = ''; for (const v of s) t += String.fromCharCode(v); return btoa(t); });
  await page.getByLabel('Receipt photo').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const form = page.getByRole('form', { name: 'Add expense' }); await form.waitFor({ timeout: 90000 });
  assert.equal(await form.getByLabel('Amount').inputValue(), '75.6'); assert.equal(await form.getByLabel('Kind').inputValue(), 'Service'); assert.equal(await form.getByLabel('Date').inputValue(), '2026-11-20');
  await form.getByRole('button', { name: 'Add' }).click(); await page.getByRole('button', { name: 'Open the receipt' }).waitFor();
  await page.reload(); await page.getByRole('tab', { name: 'Costs' }).click(); assert.equal(await page.locator('.gar-log-row').count(), 4);
  assert.deepEqual(errors, []);
  await context.close();
});
