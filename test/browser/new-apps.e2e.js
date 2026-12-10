// The new apps (`npm run test:web`): Game of Life, Recipes, Budget, Workouts, Plants, Checklists, Daily Grid, Word Ladder, Quick Tap.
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


async function phone() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('https://**', (r) => r.abort());
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
}

test('Game of Life (copied in from its own repository): opens from Home as Habit Ledger, its habits kept under its own key; ‹ Home goes back', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html`);
  await page.locator('.app-tile[data-app="gameoflife"]').click(); await page.waitForURL(/apps\/gameoflife\/index\.html$/);
  await page.getByText("Today's entries").waitFor();
  await page.getByPlaceholder('Add a habit…').fill('Read 20 pages'); await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('#chooseSingle').click(); // (a new habit: Single or Multiple)
  await page.locator('.habit, [class*="habit"]', { hasText: 'Read 20 pages' }).first().waitFor();
  assert.match(await page.evaluate(() => localStorage.getItem('habitLedger')), /Read 20 pages/, 'kept under its own key, as on its old site');
  await page.getByRole('link', { name: '‹ Home' }).click(); await page.locator('.app-tile[data-app="gameoflife"]').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Recipes: pasted and read; servings scale the quantities; cooked a step at a time; its ingredients looked up in Shopping', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html#/recipes`);
  await page.getByRole('button', { name: '📋 Paste a recipe' }).click();
  await page.getByLabel('The recipe, pasted').fill('Pad Thai\nServes 2\n\nIngredients\n200 g rice noodles\n1 1/2 tbsp fish sauce\n2 cloves garlic, minced\n\nMethod\n1. Soak the noodles.\n2. Fry the garlic.\n3. Toss it all together.');
  await page.getByRole('button', { name: 'Read it' }).click();
  await page.getByRole('heading', { name: 'Check what was read' }).waitFor();
  assert.equal(await page.getByLabel('Title').inputValue(), 'Pad Thai'); assert.equal(await page.getByLabel('Servings').inputValue(), '2');
  await page.getByRole('button', { name: 'Save' }).click();
  const r = page.getByRole('region', { name: 'Recipe' }); await r.getByRole('heading', { name: 'Pad Thai' }).waitFor();
  await r.getByRole('button', { name: 'More servings' }).click(); await r.getByRole('button', { name: 'More servings' }).click();
  await r.getByText('Serves 4').waitFor();
  assert.deepEqual(await r.locator('.rc-ings label').allTextContents(), [' 400 g rice noodles', ' 3 tbsp fish sauce', ' 4 cloves garlic, minced']);
  await r.getByRole('button', { name: '👩‍🍳 Cook' }).click();
  const cook = page.getByRole('region', { name: 'Cooking' }); await cook.getByText('Step 1 of 3').waitFor();
  await cook.getByText('Soak the noodles.').waitFor(); await cook.getByRole('button', { name: 'Next ›' }).click(); await cook.getByText('Fry the garlic.').waitFor();
  await cook.getByRole('button', { name: 'Next ›' }).click(); await cook.getByRole('button', { name: '✓ Finished' }).click();
  await r.getByRole('button', { name: '🛒 Where to buy' }).click(); await page.waitForURL(/#\/shopping$/);
  assert.equal(await page.getByLabel('Things to buy, or a meal').inputValue(), 'rice noodles, fish sauce, garlic');
  await page.getByRole('region', { name: 'Where to buy' }).waitFor();
  // Kept, and found by an ingredient.
  await page.goto(`${origin}${BASE}index.html#/recipes`); await page.getByLabel('Search recipes').fill('garlic');
  await page.getByRole('button', { name: /^Pad Thai/ }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Budget: a spend added to a category; the month\'s total and bars; Garage\'s fill-ups counted under Transport; limits changed; a spend removed', async () => {
  const { context, page, errors } = await phone();
  await page.addInitScript(() => { if (!localStorage.getItem('cc.garage')) localStorage.setItem('cc.garage', JSON.stringify({ vehicles: [{ id: 'v', year: 2013, make: 'Volvo', model: 'S60', fuel: [{ id: 'f1', at: Date.now(), cost: 52, miles: 1, gallons: 1 }], expenses: [] }] })); });
  await page.goto(`${origin}${BASE}index.html#/budget`);
  const month = page.getByRole('region', { name: 'This month' }); await month.waitFor();
  assert.match(await month.textContent(), /\$52 of \$2,050/, 'Garage\'s fill-up counted');
  await page.getByLabel('Amount').fill('45.50'); await page.getByRole('radio', { name: '🍔 Eating out' }).click(); await page.getByLabel('What for').fill('Tacos');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByText('Added $45.50 to Eating out.').waitFor();
  assert.match(await month.textContent(), /\$97\.50 of \$2,050/);
  const cats = page.getByRole('region', { name: 'Categories' });
  assert.match(await cats.locator('li', { hasText: 'Eating out' }).textContent(), /\$45\.50 \/ \$200/);
  await cats.getByRole('button', { name: 'Limits' }).click();
  await page.getByLabel('Eating out limit').fill('40'); await page.getByLabel('Eating out limit').dispatchEvent('change'); await page.getByRole('button', { name: 'Done' }).click();
  assert.match(await page.getByRole('region', { name: 'Categories' }).locator('li.over').textContent(), /Eating out/, 'over its limit');
  await page.getByRole('button', { name: 'Remove $45.50 Tacos' }).click();
  assert.match(await month.textContent(), /\$52 of/);
  assert.equal(await page.getByRole('img', { name: /Spent the last 6 months/ }).count(), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Workouts: sets logged; a heavier one is a new best 🏆; the rest timer runs; bests and progress', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html#/workouts`);
  await page.getByLabel('Exercise', { exact: true }).selectOption('Squat');
  await page.getByLabel('Reps').fill('5'); await page.getByLabel('Weight (lb)').fill('135'); await page.getByRole('button', { name: 'Add set' }).click();
  await page.getByText('Set added: 5 × 135 lb.').waitFor();
  await page.getByLabel('Reps').fill('3'); await page.getByLabel('Weight (lb)').fill('155'); await page.getByRole('button', { name: 'Add set' }).click();
  await page.getByText('🏆 New best: heaviest Squat (155 lb)!').waitFor();
  assert.match(await page.getByRole('region', { name: "Today's workout" }).textContent(), /Today · 2 sets · 1,140 lb lifted.*Squat5 × 135 lb✕3 × 155 lb 🏆/);
  await page.getByRole('region', { name: 'Rest timer' }).getByRole('button', { name: '1:00' }).click();
  await page.waitForFunction(() => /^0:5\d$/.test(document.querySelector('.wo-resttime')?.textContent ?? ''));
  await page.getByRole('tab', { name: '📈 Progress' }).click();
  assert.match(await page.getByRole('region', { name: 'Bests' }).textContent(), /Squat155 lb · ~170\.5/);
  await page.getByRole('tab', { name: '🗓 History' }).click(); await page.getByText(/Squat · 2 sets/).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Plants: added (watered today), watered and fed; the one that needs water first; its page and care log; kept', async () => {
  const { context, page, errors } = await phone();
  await page.addInitScript(() => { if (!localStorage.getItem('cc.plants')) localStorage.setItem('cc.plants', JSON.stringify({ plants: [{ id: 'p1', name: 'Fern', where: 'Bathroom', every: 3, last: Date.now() - 5 * 86400000, log: [], notes: '', added: 1, edited: 1 }] })); });
  await page.goto(`${origin}${BASE}index.html#/plants`);
  await page.getByRole('heading', { name: '💧 1 to water today' }).waitFor();
  await page.getByLabel('Plant name').fill('Basil'); await page.getByLabel('Water every (days)').fill('2'); await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByText('Added Basil: watered today, next in 2 days.').waitFor();
  assert.deepEqual(await page.locator('.pl-text strong').allTextContents(), ['Fern', 'Basil'], 'the overdue one first');
  assert.match(await page.locator('.pl-row').first().textContent(), /2 days overdue · Bathroom/);
  await page.getByRole('button', { name: 'Watered Fern' }).click(); await page.getByRole('heading', { name: '✓ All watered' }).waitFor();
  await page.getByRole('button', { name: 'Basil: its page' }).click();
  await page.getByRole('button', { name: 'Feed Basil' }).click(); await page.getByText('🧪 Fed.').waitFor();
  assert.deepEqual(await page.locator('.pl-log li span:first-child').allTextContents(), ['🧪 Fed', '💧 Watered']);
  await page.reload(); await page.getByRole('heading', { name: '✓ All watered' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Checklists: a ready-made list ticked off and started over; a list of your own with items added, moved and removed', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html#/checklists`);
  await page.getByRole('button', { name: '🏋️ Gym bag' }).click();
  const list = page.getByRole('region', { name: 'Checklist' }); await list.getByRole('heading', { name: '🏋️ Gym bag' }).waitFor();
  const n = await list.getByRole('checkbox').count();
  for (let i = 0; i < n; i++) await list.getByRole('checkbox').nth(i).check();
  await list.getByText('✓ All done').waitFor();
  await list.getByRole('button', { name: '↺ Start over' }).click(); assert.equal(await list.getByRole('checkbox', { checked: true }).count(), 0);
  await list.getByRole('button', { name: '‹ Lists' }).click();
  await page.getByLabel('New list name').fill('Camping'); await page.getByRole('button', { name: '＋ New list' }).click();
  for (const t of ['Tent', 'Stove', 'Lantern']) { await page.getByLabel('Add an item').fill(t); await page.getByLabel('Add an item').press('Enter'); }
  await list.getByRole('button', { name: 'Move Lantern up' }).click(); await list.getByRole('button', { name: 'Remove Tent' }).click();
  assert.deepEqual(await list.locator('.cl-items label span').allTextContents(), ['Lantern', 'Stove']);
  await page.reload(); await page.getByRole('button', { name: /^Camping: 0 of 2 done/ }).waitFor(); await page.getByRole('button', { name: /^Gym bag/ }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Daily Grid: today\'s 5×5 solved square by square (the lines glowing as they match); kept solved after a reload', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html#/dailygrid`);
  await page.getByRole('grid', { name: '5 by 5 puzzle' }).waitFor();
  const pic = await page.evaluate(async () => (await import('./apps/dailygrid/dailygrid-core.js')).daily(5).picture);
  for (const [r, row] of pic.entries()) for (const [c, on] of row.entries()) if (on) await page.getByRole('gridcell', { name: `Row ${r + 1}, column ${c + 1}: empty` }).click();
  await page.getByText(/^✓ Solved in \d+:\d\d!/).waitFor();
  assert.equal(await page.locator('.dg-clue.ok').count(), 10, 'every row and column matching');
  await page.reload(); await page.getByText(/^✓ Solved in/).waitFor(); assert.match(await page.locator('.dg-status').textContent(), /🔥 1 day streak/);
  await page.getByRole('radio', { name: '8×8' }).click(); await page.getByRole('grid', { name: '8 by 8 puzzle' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Word Ladder: today\'s ladder climbed a word at a time (a word not one letter apart refused; a hint given); done in the fewest steps', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html#/wordladder`);
  await page.getByLabel('Next word').waitFor();
  const p = await page.evaluate(async () => { const m = await import('./apps/wordladder/wordladder-core.js'); const { today } = await import('./apps/dailygrid/dailygrid-core.js'); const w = m.readWords(await (await fetch('./apps/wordladder/words4.txt')).text()); return m.dailyPuzzle(w, today()); });
  await page.getByLabel('Next word').fill(p.end); await page.getByLabel('Next word').press('Enter');
  await page.getByRole('alert').getByText(/Change just one letter|isn't in the word list/).waitFor();
  await page.getByRole('button', { name: '💡 Hint' }).click(); await page.getByText(`Try ${p.path[1].toUpperCase()}.`).waitFor();
  for (const w of p.path.slice(1)) { await page.getByLabel('Next word').fill(w); await page.getByLabel('Next word').press('Enter'); }
  await page.getByText(`✓ Done in ${p.best} steps (the fewest!) with 1 hint.`).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Quick Tap: too soon is caught; five taps on green give an average and a best, kept', async () => {
  const { context, page, errors } = await phone();
  await page.goto(`${origin}${BASE}index.html#/quicktap`);
  const pad = page.locator('.qt-pad'); await pad.waitFor();
  await pad.click(); await pad.click(); await page.locator('.qt-pad.early').waitFor();
  await pad.click(); // (that round again)
  for (let i = 0; i < 5; i++) { await page.locator('.qt-pad.go').waitFor({ timeout: 8000 }); await pad.click(); }
  await page.locator('.qt-pad.done').waitFor();
  assert.match(await pad.textContent(), /^\d+ ms/);
  assert.match(await page.locator('.qt-stats').textContent(), /🏆 Best average \d+ ms/);
  assert.ok((await page.evaluate(() => JSON.parse(localStorage.getItem('cc.quicktap')).best)) > 0);
  assert.deepEqual(errors, []);
  await context.close();
});
