// Law School (`npm run test:web`): schools added (looked up on Wikipedia: picture, summary, place, website), pinned on the
// US map; a pin's result set on the whole map; a state tapped zooms in; a pin there shows the school; kept after a reload.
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


test('Law School: schools pinned from Wikipedia; a result set on the whole map; a state zoomed in; a school\'s details; kept', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const json = (body) => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  const PLACES = { 'University of Colorado Law School': [-105.27, 40.01, 'Q100', 'https://www.colorado.edu/law'], 'Yale Law School': [-72.93, 41.31, 'Q200', 'https://law.yale.edu'] };
  await context.route('https://en.wikipedia.org/w/api.php**', (r) => { const q = new URL(r.request().url()).searchParams.get('srsearch'); const t = Object.keys(PLACES).find((k) => q.toLowerCase().includes(k.split(' ')[k.startsWith('Yale') ? 0 : 3].toLowerCase())); return r.fulfill(json({ query: { search: [{ title: 'Something else' }, { title: t }] } })); });
  await context.route('https://en.wikipedia.org/api/rest_v1/page/summary/**', (r) => { const t = decodeURIComponent(r.request().url().split('/summary/')[1]).replace(/_/g, ' '); const [lon, lat, qid] = PLACES[t]; return r.fulfill(json({ title: t, extract: `${t} is a law school.`, content_urls: { desktop: { page: `https://en.wikipedia.org/wiki/${t}` } }, coordinates: { lat, lon }, thumbnail: { source: 'https://upload.wikimedia.org/test.png' }, wikibase_item: qid })); });
  await context.route('https://www.wikidata.org/**', (r) => { const qid = r.request().url().match(/(Q\d+)\.json/)[1]; const site = Object.values(PLACES).find((p) => p[2] === qid)[3]; return r.fulfill(json({ entities: { [qid]: { claims: { P856: [{ mainsnak: { datavalue: { value: site } } }] } } } })); });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await context.route('https://upload.wikimedia.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png }));
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html`);
  await page.locator('.app-tile[data-app="lawschool"]').click(); await page.waitForURL(/#\/lawschool$/);
  await page.locator('.law-state').first().waitFor(); assert.equal(await page.locator('.law-state').count(), 51);
  const add = async (name, state) => { await page.getByRole('button', { name: 'Add a school' }).click(); await page.getByLabel('School name').fill(name); await page.getByLabel('State', { exact: true }).selectOption(state); await page.getByRole('button', { name: 'Add school' }).click(); await page.getByText(`Found ${name} on Wikipedia.`).waitFor(); };
  await add('University of Colorado Law School', 'CO'); await add('Yale Law School', 'CT');
  // Pinned where Wikipedia says (Boulder: in Colorado's shape's box), both submitted.
  assert.match(await page.getByLabel('Results').textContent(), /^\S*2 submitted$/);
  const pin = (name, status) => page.locator(`.law-pin[aria-label="${name}: ${status}"]`);
  const co = await page.locator('path[data-state="CO"]').boundingBox(); const cu = await pin('University of Colorado Law School', 'Submitted').boundingBox();
  assert.ok(cu.x > co.x && cu.x < co.x + co.width && cu.y > co.y && cu.y < co.y + co.height, 'CU in Colorado');
  // On the whole map: a pin's result set.
  await pin('Yale Law School', 'Submitted').click();
  await page.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Admitted' }).click();
  await page.getByText('Yale Law School: Admitted.').waitFor(); await pin('Yale Law School', 'Admitted').waitFor();
  assert.match(await page.getByLabel('Results').textContent(), /1 submitted.*1 admitted/);
  // A state tapped: zoomed in (its pins only); a pin there: the school (picture, summary, admissions, website).
  await page.locator('path[data-state="CO"]').click({ position: { x: 8, y: 8 } });
  await page.getByRole('heading', { name: 'Colorado', exact: true }).waitFor();
  assert.equal(await page.locator('.law-pin').count(), 1);
  const vb = (await page.locator('.law-map').getAttribute('viewBox')).split(' ').map(Number); assert.ok(vb[2] < 400, `zoomed: ${vb}`);
  await pin('University of Colorado Law School', 'Submitted').locator('circle').last().click(); // (the pin itself, not its name beside it)
  const card = page.getByRole('region', { name: 'University of Colorado Law School' }); await card.waitFor();
  assert.match(await card.locator('.law-img').getAttribute('src'), /^data:image\/jpeg/);
  assert.match(await card.textContent(), /University of Colorado Law School↗ Submitted.*is a law school\..*Admissions/);
  assert.equal(await card.getByRole('link', { name: '🌐 Website' }).getAttribute('href'), 'https://www.colorado.edu/law');
  // Its ABA 509 numbers filled in (the University of Colorado's, 2025 entering class); its result set here too.
  assert.equal(await card.getByLabel('University of Colorado Law School accept').inputValue(), '27.56');
  assert.deepEqual(await Promise.all(['lsat25', 'lsat50', 'lsat75', 'gpa50'].map((k) => card.getByLabel(`University of Colorado Law School ${k}`).inputValue())), ['161', '164', '167', '3.81']);
  assert.match(await card.locator('.law-facts').textContent(), /Applied \/ admitted3,458 \/ 953.*First-time bar pass89\.68%/);
  assert.equal(await card.getByLabel('ABA school').inputValue(), 'colorado');
  await card.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Waitlisted' }).click();
  await page.getByText('University of Colorado Law School: Waitlisted.').waitFor();
  // (Nothing wider than the phone: the deadline's date box too.)
  const vw = await page.evaluate(() => document.documentElement.clientWidth);
  for (const loc of [card.getByLabel('Deadline date'), card.getByLabel('Deadline', { exact: true }), card.getByRole('button', { name: 'Add deadline' })]) { const bb = await loc.boundingBox(); assert.ok(bb.x >= 0 && bb.x + bb.width <= vw, `inside the screen: ${JSON.stringify(bb)}`); }
  await card.getByLabel('University of Colorado Law School accept').fill('22'); await card.getByLabel('University of Colorado Law School lsat50').fill('165'); await card.getByLabel('University of Colorado Law School lsat50').press('Tab');
  await page.getByRole('button', { name: '‹ All states' }).click(); await page.getByRole('heading', { name: 'Your law schools' }).waitFor();
  // Kept after a reload.
  await page.reload(); await page.getByRole('heading', { name: 'Your law schools' }).waitFor();
  await pin('Yale Law School', 'Admitted').waitFor();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('cc.lawschool')).schools.find((s) => s.state === 'CO').stats); assert.equal(kept.accept, '22'); assert.equal(kept.lsat50, '165');
  assert.deepEqual(errors, []);
  await context.close();
});
