// 4.08 (`npm run test:web`): Focus, Meal Planner with recipe prices, trips into the other apps, Garage trip cost, links in Notes, actions in Search, Home widgets.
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
async function open(init = {}, hash = '') {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.route(/^https:\/\//, (r) => r.abort());
  await context.addInitScript((d) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, init);
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html${hash}`);
  return { context, page, errors };
}
const store = (page, k) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), k);

test('Focus: a task, a session started and paused, the Live strip counting it elsewhere, finished early into today\'s minutes and a Game of Life count', async () => {
  const { context, page, errors } = await open({}, '#/focus');
  await page.getByLabel('New task').fill('Study torts'); await page.getByLabel('Done in').selectOption('lawschool'); await page.getByRole('button', { name: '＋ Add' }).click();
  assert.equal(await page.getByLabel('Task', { exact: true }).inputValue(), (await store(page, 'cc.focus')).tasks[0].id);
  await page.getByRole('button', { name: /^▶ Start 25 min focus/ }).click();
  await page.getByRole('button', { name: 'Pause' }).waitFor(); assert.match(await page.locator('.fc-time').textContent(), /^2[45]:\d\d$/);
  await page.getByRole('link', { name: /Open Law School/ }).waitFor();
  // (Elsewhere, the Live strip counts it down with the task's name.)
  await page.evaluate(() => { location.hash = '#/notes'; }); await page.locator('.live', { hasText: 'Study torts' }).waitFor();
  await page.locator('.live-row').click(); await page.waitForURL(/#\/focus/);
  // (Made to have run 12 minutes, then finished now: 12 minutes counted.)
  await page.evaluate(() => { const f = JSON.parse(localStorage.getItem('cc.focus')); f.run.end -= 12 * 60000; f.run.started -= 12 * 60000; localStorage.setItem('cc.focus', JSON.stringify(f)); location.hash = '#/notes'; });
  await page.evaluate(() => { location.hash = '#/focus'; }); await page.getByRole('button', { name: 'Finish now' }).click();
  await page.locator('.fc-msg', { hasText: /12 min of focus on Study torts/ }).waitFor();
  assert.match(await page.locator('.fc-tile').first().textContent(), /12 min.*1 session/);
  await page.getByRole('link', { name: 'Open Law School ›' }).waitFor(); await page.getByRole('button', { name: /^▶ Start 5 min break/ }).waitFor();
  const act = await store(page, 'cc.activity'); const today = Object.values(act)[0]; assert.equal(today['focus:min'], 12); assert.equal(today['focus:session'], 1);
  assert.deepEqual(errors, []); await context.close();
});

test('Meal Planner with Recipes: prices give a serving\'s cost; Plan it; the week\'s cost; cooked for six makes leftovers; one grocery list into Notes; a cooked meal\'s cost into Budget', async () => {
  const recipe = { id: 'r1', title: 'Chili', servings: 4, ingredients: ['2 cups beans', '1 onion, diced', '1 lb beef'], steps: ['Cook it all.'], notes: '', tags: [], added: 1, edited: 1 };
  const { context, page, errors } = await open({ 'cc.recipes': { recipes: [recipe], removed: [] } }, '#/recipes');
  await page.getByRole('button', { name: /Chili/ }).click(); await page.getByRole('button', { name: /Add prices/ }).click();
  await page.getByLabel('Price of 2 cups beans').fill('2'); await page.getByLabel('Price of 1 onion, diced').fill('1'); await page.getByLabel('Price of 1 lb beef').fill('7');
  await page.getByRole('button', { name: 'Save prices' }).click(); await page.locator('.rc-cost', { hasText: '≈ $2.50 a serving · $10 for 4' }).waitFor();
  assert.equal((await store(page, 'cc.prices')).beef.price, 7);
  // Cook mode, finished: its cost into Budget.
  await page.getByRole('button', { name: '👩‍🍳 Cook' }).click(); await page.getByRole('button', { name: '✓ Finished' }).click();
  await page.getByRole('button', { name: 'Log $10 to Budget' }).click(); await page.getByText('$10 logged under Groceries.').waitFor();
  const b = await store(page, 'cc.budget'); assert.equal(b.entries.at(-1).amount, 10); assert.equal(b.entries.at(-1).cat, 'groceries');
  // Plan it: today's dinner for 6 (2 people eat).
  await page.getByRole('button', { name: '📅 Plan it' }).click(); await page.waitForURL(/#\/meals/);
  await page.getByLabel('Servings', { exact: true }).fill('6'); await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('.ml-day.today .ml-name', { hasText: 'Chili' }).waitFor(); await page.getByText('≈ $15 for the week').waitFor();
  // The grocery list: into Notes'.
  await page.getByRole('tab', { name: 'Grocery list' }).click(); await page.locator('.ml-glist li', { hasText: '3 cups beans' }).waitFor();
  await page.getByRole('button', { name: 'Add 3 to the grocery list' }).click(); await page.getByText('✓ Added 3 to your grocery list (Notes).').waitFor();
  const g = await page.evaluate(async () => (await (await import('./lib/idb.js')).idb.get('grocery.v1')).items.map((i) => i.name.toLowerCase()).sort());
  assert.deepEqual(g, ['beans', 'beef', 'onion']);
  // Cooked: 4 servings left over.
  await page.getByRole('tab', { name: 'Week' }).click(); await page.getByRole('button', { name: 'Cooked Chili' }).click();
  await page.locator('.ml-msg', { hasText: /4 servings left over/ }).waitFor(); await page.getByRole('tab', { name: 'Leftovers (1)' }).click();
  await page.getByRole('button', { name: 'Have Chili tonight' }).waitFor();
  assert.equal(Object.values(await store(page, 'cc.activity'))[0]['meals:cook'], 1);
  assert.deepEqual(errors, []); await context.close();
});

test('A trip into Calendar (every day), Checklists and Budget; Garage works out its fuel; the car\'s bills and value in Garage and Inventory', async () => {
  const trip = { id: 'tx', name: 'Moab', start: '2027-04-02', end: '2027-04-04', stops: [{ id: 's1', name: 'Denver', lon: -104.99, lat: 39.74, date: '', notes: '' }, { id: 's2', name: 'Moab', lon: -109.55, lat: 38.57, date: '', notes: '' }], packing: [{ id: 'p1', text: 'Tent', done: true }, { id: 'p2', text: 'Boots', done: false }], notes: '', added: 1, edited: 1 };
  const car = { id: 'v1', year: 2013, make: 'Volvo', model: 'S60', trim: 'T5', vin: '', miles: 90000, schedule: [], log: [], fuel: [{ id: 'f1', at: Date.now() - 20 * DAY, miles: 89000, gallons: 12, cost: 42, full: true }, { id: 'f2', at: Date.now() - 5 * DAY, miles: 89300, gallons: 12, cost: 48, full: true }], expenses: [] };
  const bill = { id: 'b1', name: 'Car insurance', icon: '🚗', kind: 'bill', amount: 100, freq: 'month', due: '2027-01-01', day: 1, cat: 'transport', autopay: true, remind: 0, note: '', trial: '', active: true, paid: [], vehicle: 'v1' };
  const { context, page, errors } = await open({ 'cc.world': { pins: [], trips: [trip] }, 'cc.garage': { vehicles: [car], current: 'v1' }, 'cc.bills': { bills: [bill] } }, '#/world');
  await page.getByRole('button', { name: /Moab/ }).first().click();
  const links = page.getByRole('region', { name: 'This trip in your other apps' }); await links.waitFor();
  await links.getByRole('button', { name: '📅 Add to Calendar' }).click(); await links.getByRole('button', { name: '📅 Update in Calendar' }).waitFor();
  const ev = await page.evaluate(async () => (await (await import('./lib/idb.js')).idb.get('calendar.events')));
  assert.equal(ev.length, 1); assert.equal(ev[0].title, '✈️ Moab'); assert.equal(ev[0].repeat, 'daily'); assert.equal(ev[0].until, '2027-04-04');
  await links.getByRole('button', { name: '✅ Packing → Checklists' }).click(); await links.getByRole('link', { name: 'Open it' }).waitFor();
  const cl = (await store(page, 'cc.checklists')).lists[0]; assert.equal(cl.name, 'Packing: Moab'); assert.deepEqual(cl.items.map((i) => i.done), [true, false]);
  await links.getByLabel('Trip budget').fill('800'); await links.getByRole('button', { name: '💰 Give it a budget' }).click();
  await links.getByText(/Moab: \$0\.00 of \$800 spent/).waitFor(); assert.ok((await store(page, 'cc.budget')).cats.some((c) => c.id === 'trip-tx' && c.limit === 800));
  await links.locator('span', { hasText: /⛽ ≈ \$\d+\.\d\d in fuel for \d+ mi \(\d+(\.\d)? gal at 25 mpg\)/ }).waitFor();
  // Garage: the trip's miles, the cost; its bill and a year all in; the value.
  await page.evaluate(() => { location.hash = '#/garage'; }); await page.getByRole('tab', { name: 'Costs' }).click();
  const tc = page.getByRole('region', { name: 'Trip cost' }); await tc.getByLabel('Miles to drive').fill('100'); await tc.locator('.gar-tripout', { hasText: '100 mi · about 4 gal at 25 mpg · ≈ $16.00 in fuel (at $4.00/gal)' }).waitFor();
  await tc.getByLabel('Round trip').check(); await tc.locator('.gar-tripout', { hasText: '200 mi' }).waitFor();
  const own = page.getByRole('region', { name: 'Owning it' }); await own.getByRole('link', { name: '🚗 Car insurance' }).waitFor();
  assert.match(await own.locator('.gar-tile').first().textContent(), /\$1,290\.00.*\$90\.00 logged \+ \$1,200\.00 bills/);
  await own.getByLabel('Value').fill('9000'); await own.getByLabel('Value').press('Tab');
  await page.evaluate(() => { location.hash = '#/inventory'; }); await page.getByRole('region', { name: 'Vehicles' }).getByText('2013 Volvo S60 T5').waitFor();
  assert.match(await page.locator('.inv-tile').first().textContent(), /\$9,000.*with \$9,000 in vehicles/);
  assert.deepEqual(errors, []); await context.close();
});

test('Notes: [[a note]] links it (a missing one made in a tap), the note linked back, a bill named in it opens in Bills', async () => {
  const { context, page, errors } = await open({ 'cc.bills': { bills: [{ id: 'nf', name: 'Netflix', icon: '📺', kind: 'sub', amount: 15.49, freq: 'month', due: '2027-01-05', day: 5, cat: 'fun', autopay: false, remind: 3, note: '', trial: '', active: true, paid: [] }] } }, '#/notes');
  await page.getByRole('button', { name: '+ Note' }).click(); await page.getByLabel('Title').fill('Money');
  await page.getByLabel('Note text').fill('Cancel Netflix? See [[Ideas]].');
  const links = page.getByRole('region', { name: 'Links' }); await links.getByRole('button', { name: 'Netflix · Bill' }).waitFor();
  await links.getByRole('button', { name: '＋ Ideas' }).click(); await page.waitForFunction(() => document.querySelector('.nt-title')?.value === 'Ideas');
  await page.getByRole('region', { name: 'Links' }).getByRole('button', { name: '📝 Money' }).click(); await page.waitForFunction(() => document.querySelector('.nt-title')?.value === 'Money');
  await page.getByRole('region', { name: 'Links' }).getByRole('button', { name: '📝 Ideas' }).waitFor();
  await page.getByRole('region', { name: 'Links' }).getByRole('button', { name: 'Netflix · Bill' }).click();
  await page.waitForURL(/#\/bills/); await page.getByRole('heading', { name: /Netflix/ }).first().waitFor();
  assert.deepEqual(errors, []); await context.close();
});

test('Search runs what you type: a bill added, a focus session started, a meal planned', async () => {
  const { context, page, errors } = await open({ 'cc.assistant.speak': 'off' });
  await page.locator('.app-tile[data-app="notes"]').waitFor();
  const ask = async (q) => { await page.evaluate(() => { location.hash = '#/'; }); await page.getByRole('button', { name: 'Search', exact: true }).click(); await page.getByLabel('Search everything').fill(q); };
  await ask('add bill Netflix 15.99 monthly'); await page.getByRole('option', { name: /Do it: Bills: add Netflix, \$15\.99 monthly/ }).click();
  await page.waitForURL(/#\/bills/); await page.waitForFunction(() => JSON.parse(localStorage.getItem('cc.bills') ?? '{}').bills?.some((b) => b.name === 'Netflix' && b.amount === 15.99));
  await page.keyboard.press('Escape');
  await ask('focus 20 minutes on spanish'); await page.getByLabel('Search everything').press('Enter');
  await page.waitForURL(/#\/focus/); await page.getByRole('button', { name: 'Pause' }).waitFor(); assert.match(await page.locator('.fc-time').textContent(), /^(20|19):\d\d$/);
  assert.equal((await store(page, 'cc.focus')).tasks[0].name, 'spanish');
  await page.keyboard.press('Escape');
  await ask('plan tacos for dinner'); await page.getByLabel('Search everything').press('Enter');
  await page.waitForURL(/#\/meals/); await page.locator('.ml-day.today .ml-name', { hasText: 'Tacos' }).waitFor();
  assert.deepEqual(errors, []); await context.close();
});

test('Home widgets: bills due, plants to water, tonight\'s meal and focus today, each opening its app; switched off in Settings', async () => {
  const now = Date.now(); const k = (d) => new Date(now + d * DAY).toLocaleDateString('en-CA');
  const { context, page, errors } = await open({
    'cc.bills': { bills: [{ id: 'w', name: 'Water', icon: '💧', kind: 'bill', amount: 40, freq: 'month', due: k(-1), day: 1, cat: 'bills', autopay: false, remind: 3, note: '', trial: '', active: true, paid: [] }] },
    'cc.plants': { plants: [{ id: 'p', name: 'Fern', every: 7, last: now - 9 * DAY, log: [] }] },
    'cc.meals': { people: 2, days: { [k(0)]: { breakfast: [], lunch: [], dinner: [{ id: 's', recipe: null, text: 'Tacos', servings: 2, cooked: false }] } } },
  });
  const box = page.getByRole('region', { name: 'Widgets' }).or(page.locator('.home-widgets')); await page.locator('.home-widget').first().waitFor();
  const ids = await page.locator('.home-widget').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  assert.ok(ids[0] === '#/bills' && ids.includes('#/plants') && ids.includes('#/meals'), JSON.stringify(ids));
  assert.match(await page.locator('.home-widget').first().getAttribute('aria-label'), /Bills: 1 late\. Water · \$40 · late/);
  await page.locator('.home-widget[href="#/meals"]').click(); await page.waitForURL(/#\/meals/);
  await page.evaluate(() => { location.hash = '#/settings/home'; }); await page.getByLabel('Widget: Bills due').uncheck();
  await page.evaluate(() => { location.hash = '#/'; }); await page.locator('.home-widget[href="#/plants"]').waitFor();
  assert.equal(await page.locator('.home-widget[href="#/bills"]').count(), 0); void box;
  assert.deepEqual(errors, []); await context.close();
});

test('Line icons in place of emojis: drawn on buttons and headings, the words (and the emoji, out of sight) unchanged; content and fields left alone; off in Settings', async () => {
  const { context, page, errors } = await open({}, '#/bills');
  const add = page.getByRole('button', { name: '＋ Add' }); await add.waitFor();
  assert.equal(await add.locator('svg.emo-ic').count(), 1); assert.equal(await add.textContent(), '＋ Add');
  assert.equal(await add.locator('.emo-sr').evaluate((n) => n.getBoundingClientRect().width), 0);
  // (Redrawn with new text: the icon comes back.)
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === '＋ Add'); b.textContent = '✓ Done'; });
  await page.locator('button', { hasText: '✓ Done' }).locator('svg.emo-ic').waitFor();
  // Notes: what you type stays as typed.
  await page.evaluate(() => { location.hash = '#/notes'; }); await page.getByRole('button', { name: '+ Note' }).click();
  await page.getByLabel('Title').fill('📅 Plans'); assert.equal(await page.getByLabel('Title').inputValue(), '📅 Plans');
  // Off: emojis again.
  await page.evaluate(() => { location.hash = '#/settings/home'; }); await page.getByLabel('Line icons instead of emojis').uncheck();
  await page.waitForLoadState('load'); await page.evaluate(() => { location.hash = '#/bills'; }); await page.getByRole('button', { name: '＋ Add' }).waitFor();
  assert.equal(await page.locator('svg.emo-ic').count(), 0);
  assert.deepEqual(errors, []); await context.close();
});
