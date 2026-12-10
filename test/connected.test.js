// 4.08: Focus, Meal Planner, recipe costs, Garage trip fuel and owning costs, trips into the other apps, links in
// Notes, typed actions in Search, and Home widgets: their rules, apart from the screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const DAY = 86400000;
const at = (k, h = 12) => Date.parse(`${k}T${String(h).padStart(2, '0')}:00:00`);

test('Focus: a session, then a break (the long one after the fourth); pause and resume; ended early counts what ran; caught up when closed', async () => {
  const f = await import('../web/apps/focus/focus-core.js');
  const s = f.loadFocus({ settings: { focus: 25, short: 5, long: 15, every: 2 } }); const t0 = at('2026-12-08', 9);
  f.start(s, 'focus', { now: t0, task: 'x' }); assert.equal(f.leftOf(s.run, t0 + 60000), 24 * 60000);
  f.pause(s, t0 + 10 * 60000); assert.equal(s.run.left, 15 * 60000); assert.equal(f.leftOf(s.run, t0 + 99 * 60000), 15 * 60000, 'paused: time stands still');
  f.resume(s, t0 + 20 * 60000); assert.equal(s.run.end, t0 + 35 * 60000);
  let r = f.finish(s, t0 + 35 * 60000); assert.equal(r.logged.min, 25); assert.equal(r.next, 'short'); assert.equal(s.run, null);
  f.start(s, 'short', { now: t0 + 36 * 60000 }); r = f.finish(s, t0 + 41 * 60000); assert.equal(r.logged, null); assert.equal(r.next, 'focus');
  f.start(s, 'focus', { now: t0 + 42 * 60000 }); r = f.finish(s, t0 + 52 * 60000, { early: true }); assert.equal(r.logged.min, 10, 'ended early: what ran'); assert.equal(r.next, 'long', 'the second of two: a long break');
  f.start(s, 'focus', { now: t0 + 60 * 60000 }); r = f.finish(s, t0 + 60 * 60000 + 20000, { early: true }); assert.equal(r.logged, null, 'under a minute: not counted');
  f.start(s, 'focus', { now: t0 + 70 * 60000, minutes: 1 }); assert.equal(f.catchUp(s, t0 + 70 * 60000 + 30000), null, 'still going');
  r = f.catchUp(s, t0 + 80 * 60000); assert.equal(r.logged.min, 1); assert.equal(f.minutesOn(s.log, '2026-12-08'), 36); assert.equal(f.sessionsOn(s.log, '2026-12-08'), 3);
  assert.deepEqual(f.byTask(s.log, t0 + DAY).map((x) => [x.task, x.min]), [['x', 25], [null, 11]]);
  assert.equal(f.week(s.log, t0).at(-1).min, 36); assert.equal(f.fmtMin(85), '1 h 25 min'); assert.equal(f.fmtMin(40), '40 min');
});

test('Focus: the streak counts days in a row up to today (today not done yet doesn\'t break it)', async () => {
  const f = await import('../web/apps/focus/focus-core.js'); const now = at('2026-12-08', 9);
  const log = [at('2026-12-05'), at('2026-12-06'), at('2026-12-07')].map((t) => ({ at: t, min: 25 }));
  assert.equal(f.streak(log, now), 3); assert.equal(f.streak([...log, { at: at('2026-12-08'), min: 5 }], now), 4); assert.equal(f.streak(log.slice(0, 2), now), 0);
});

test('Meal Planner: the week from Monday; cooked for more than eat it makes leftovers that last 3 days; a leftover planned in is used up', async () => {
  const m = await import('../web/apps/meals/meals-core.js');
  assert.equal(m.weekStart('2026-12-10'), '2026-12-07'); assert.equal(m.weekStart('2026-12-13'), '2026-12-07'); assert.equal(m.weekDays('2026-12-07').length, 7);
  const s = m.loadMeals({ people: 2 }); const recipes = [{ id: 'r1', title: 'Chili', servings: 4, ingredients: ['2 cups beans', '1 onion, diced'] }];
  const slot = m.newSlot({ recipe: 'r1', servings: 6 }); m.slotsOf(s, '2026-12-08', 'dinner').push(slot);
  const l = m.cook(s, '2026-12-08', slot, recipes); assert.equal(l.servings, 4); assert.equal(l.until, '2026-12-11'); assert.equal(l.name, 'Chili'); assert.ok(slot.cooked);
  const eat = m.newSlot({ leftover: l.id, text: 'Chili', recipe: 'r1', servings: 3 }); m.slotsOf(s, '2026-12-09', 'lunch').push(eat); m.cook(s, '2026-12-09', eat, recipes);
  assert.equal(m.goodLeftovers(s, '2026-12-09')[0].servings, 1); assert.equal(m.goodLeftovers(s, '2026-12-12').length, 0, 'gone after its day');
  assert.equal(m.dropOld(s, '2026-12-12'), 1);
  assert.equal(m.cook(s, '2026-12-09', m.newSlot({ text: 'Pizza', servings: 2 }), recipes), null, 'just enough: no leftovers');
});

test('Meal Planner: one grocery list from the planned recipes, scaled and put together; the week\'s cost from Recipes\' prices', async () => {
  const m = await import('../web/apps/meals/meals-core.js'); const rc = await import('../web/apps/recipes/recipes-core.js');
  const recipes = [{ id: 'a', title: 'Chili', servings: 4, ingredients: ['2 cups beans', '1 onion, diced'], costs: [2, 1] }, { id: 'b', title: 'Soup', servings: 2, ingredients: ['1 onion', '3 cups stock'] }];
  const s = m.loadMeals({}); m.slotsOf(s, '2026-12-08', 'dinner').push(m.newSlot({ recipe: 'a', servings: 8 })); m.slotsOf(s, '2026-12-09', 'lunch').push(m.newSlot({ recipe: 'b', servings: 2 }));
  const done = m.newSlot({ recipe: 'b', servings: 2 }); done.cooked = true; m.slotsOf(s, '2026-12-10', 'dinner').push(done);
  m.slotsOf(s, '2026-12-20', 'dinner').push(m.newSlot({ recipe: 'a', servings: 2 }));
  const planned = m.plannedRecipes(s, recipes, '2026-12-08', '2026-12-14'); assert.equal(planned.length, 2, 'cooked and later ones left out');
  const g = m.groceryFor(planned); assert.deepEqual(g.map((x) => x.name), ['beans', 'onion', 'stock']);
  assert.deepEqual(g.find((x) => x.name === 'onion').amounts, ['2 onion, diced', '1 onion']); assert.deepEqual(g.find((x) => x.name === 'beans').amounts, ['4 cups beans']);
  assert.deepEqual(m.costFor(planned, rc.costPerServing), { total: 6, priced: 1, unpriced: 1 });
  assert.equal(m.nextMeal(s, recipes, at('2026-12-08', 18)).name, 'Chili'); assert.equal(m.nextMeal(s, recipes, at('2026-12-11', 18)), null);
});

test('Recipes: a recipe\'s cost from each line\'s price, a serving\'s; prices remembered by ingredient and suggested', async () => {
  const rc = await import('../web/apps/recipes/recipes-core.js');
  const r = { title: 'Pancakes', servings: 4, ingredients: ['2 cups flour', '2 eggs', 'a pinch of salt'], costs: [0.8, 0.9, null] };
  assert.deepEqual(rc.recipeCost(r), { total: 1.7, priced: 2, lines: 3 }); assert.equal(rc.costPerServing(r), 0.43);
  assert.equal(rc.recipeCost({ ...r, costs: [] }), null); assert.equal(rc.costPerServing({ ...r, costs: undefined }), null);
  const book = rc.learnPrices({}, r, 5); assert.deepEqual(Object.keys(book).sort(), ['eggs', 'flour']);
  assert.equal(rc.suggestPrice(book, '3 large eggs').price, 0.9);
});

test('Garage: a drive\'s fuel from the logged mpg and the last price (or ones set); a year of owning it with its bills', async () => {
  const g = await import('../web/apps/garage/garage-core.js');
  const v = { fuel: [{ at: 1, miles: 1000, gallons: 10, cost: 35, full: true }, { at: 2, miles: 1300, gallons: 10, cost: 40, full: true }], expenses: [] };
  assert.equal(g.lastPrice(v), 4);
  const f = g.tripFuel(v, 150, { roundTrip: true }); assert.deepEqual(f, { miles: 300, gallons: 10, cost: 40, mpg: 30, price: 4 });
  assert.equal(g.tripFuel({ fuel: [] }, 100).cost, null, 'no mpg: no cost');
  assert.equal(g.tripFuel({ fuel: [], mpg: 25, gasPrice: 3 }, 100).cost, 12);
  const now = Date.parse('2026-12-08T12:00:00'); const car = { fuel: [{ at: now - 5 * DAY, miles: 0, gallons: 0, cost: 50, full: false }], expenses: [{ at: now - 40 * DAY, amount: 100 }] };
  assert.deepEqual(g.yearCost(car, 1200, now), { logged: 150, bills: 1200, total: 1350 });
});

test('Trips into the other apps: a Calendar event every day of it, its packing list as a checklist (ticks kept), where to look for events', async () => {
  const t = await import('../web/apps/world/trips-core.js');
  const trip = { id: 'x', name: 'Lisbon', start: '2027-03-01', end: '2027-03-04', stops: [{ name: 'Lisbon, Portugal', date: '2027-03-01' }, { name: 'Sintra' }], packing: [{ text: 'Passport', done: true }, { text: 'Adapter', done: false }] };
  const e = t.tripEvent(trip, 'ev1'); assert.equal(e.title, '✈️ Lisbon'); assert.equal(e.repeat, 'daily'); assert.equal(e.until, '2027-03-04'); assert.ok(e.allDay); assert.match(e.notes, /4 days[\s\S]*1\. Lisbon, Portugal \(2027-03-01\)[\s\S]*2\. Sintra/);
  assert.equal(t.tripEvent({ ...trip, end: '' }, 'e').repeat, 'none');
  const l = t.tripChecklist(trip, null, 9); assert.equal(l.name, 'Packing: Lisbon'); assert.deepEqual(l.items.map((x) => [x.text, x.done]), [['Passport', true], ['Adapter', false]]);
  const again = t.tripChecklist({ ...trip, packing: [{ text: 'Passport', done: false }, { text: 'Adapter', done: false }] }, { ...l, items: [l.items[0], { ...l.items[1], done: true }] }, 10);
  assert.equal(again.id, l.id); assert.deepEqual(again.items.map((x) => x.done), [true, true], 'ticked in either place: kept');
  assert.deepEqual(t.tripEventsQuery(trip), { city: 'Lisbon', from: '2027-03-01', to: '2027-03-04' }); assert.equal(t.tripCatId(trip), 'trip-x');
});

test('Notes links: [[titles]] link notes (missing ones offered), notes linking here, things in other apps mentioned by name', async () => {
  const L = await import('../web/lib/links-core.js');
  const a = { id: 'a', title: 'Trip ideas', body: 'See [[Packing]] and [[Budget plan]]; pay Netflix Premium before.\nAlso water Fern.' };
  const b = { id: 'b', title: 'Packing', body: 'For the trip. Back to [[trip ideas]].' };
  const notes = [a, b];
  assert.deepEqual(L.bracketed(a.body), ['Packing', 'Budget plan']);
  const nl = L.noteLinks(a, notes); assert.deepEqual(nl.notes.map((x) => x.id), ['b']); assert.deepEqual(nl.missing, ['Budget plan']);
  assert.deepEqual(L.backlinks(a, notes).map((x) => x.id), ['b']); assert.deepEqual(L.backlinks(b, notes).map((x) => x.id), ['a']);
  const store = { 'cc.bills': { bills: [{ id: 'n1', name: 'Netflix' }, { id: 'n2', name: 'Netflix Premium' }] }, 'cc.plants': { plants: [{ name: 'Fern' }] }, 'cc.recipes': { recipes: [{ id: 'r', title: 'Ox' }] } };
  const items = L.linkables((k) => store[k] ?? null); assert.equal(items.some((x) => x.name === 'Ox'), false, 'names under 3 letters left out');
  const ms = L.mentions(a, items); assert.deepEqual(ms.map((x) => x.name), ['Netflix Premium', 'Fern'], 'the longer name wins; once each');
  assert.deepEqual(ms[0].intent, { app: 'bills', data: { action: 'open', id: 'n2' } });
  assert.deepEqual(L.mentions({ title: 'Ferns', body: '' }, items), [], 'whole words only');
});

test('Search actions: a bill, a focus session and a planned meal understood and sure', async () => {
  const { plan } = await import('../web/lib/assistant-core.js'); const one = (q) => { const p = plan(q, { apps: [] })[0]; return p.sure ? p.candidates[0].action : null; };
  assert.deepEqual(one('add bill Netflix 15.99 monthly'), { kind: 'bill', name: 'Netflix', amount: 15.99, freq: 'month', sub: false });
  assert.deepEqual(one('add a subscription spotify $11.99 a month'), { kind: 'bill', name: 'Spotify', amount: 11.99, freq: 'month', sub: true });
  assert.deepEqual(one('add bill car insurance 600 yearly'), { kind: 'bill', name: 'Car Insurance', amount: 600, freq: 'year', sub: false });
  assert.deepEqual(one('focus 25 minutes on torts'), { kind: 'focus', minutes: 25, task: 'torts' });
  assert.deepEqual(one('start a focus session'), { kind: 'focus', minutes: null, task: '' });
  assert.deepEqual(one('plan tacos for dinner tomorrow'), { kind: 'meal', text: 'tacos', meal: 'dinner', when: 'tomorrow' });
  assert.equal(one('set a timer for 10 minutes').kind, 'timer');
});

test('Home widgets: only those with something to say, in order, not the ones switched off', async () => {
  const { widgets } = await import('../web/lib/widgets-core.js'); const now = at('2026-12-08', 18); const k = (d) => new Date(now + d * DAY).toLocaleDateString('en-CA');
  const bill = (id, name, due, autopay = false) => ({ id, name, icon: '🧾', kind: 'bill', amount: 50, freq: 'month', due, day: 1, cat: 'bills', autopay, remind: 3, active: true, paid: [] });
  const data = {
    'cc.bills': { bills: [bill('a', 'Water', k(-2)), bill('b', 'Power', k(3)), bill('c', 'Rent', k(20)), bill('d', 'Phone', k(1), true)] },
    'cc.plants': { plants: [{ id: 'p', name: 'Fern', every: 7, last: now - 9 * DAY }] },
    'cc.meals': { people: 2, days: { [k(0)]: { dinner: [{ id: 's', recipe: null, text: 'Tacos', servings: 2, cooked: false }] } } },
    'cc.focus': { log: [{ at: now - 3600000, min: 50 }] },
  };
  const get = (key) => data[key] ?? null;
  const w = widgets(get, now); assert.deepEqual(w.map((x) => x.id), ['bills', 'plants', 'meals', 'focus']);
  assert.equal(w[0].value, '1 late'); assert.equal(w[0].tone, 'alert'); assert.equal(w[0].lines.length, 2); assert.match(w[0].lines[0], /^Water · \$50 · late$/);
  assert.equal(w[2].value, 'Tacos'); assert.equal(w[2].title, 'Tonight'); assert.equal(w[3].value, '50 min');
  assert.deepEqual(widgets(get, now, ['plants', 'focus']).map((x) => x.id), ['bills', 'meals']);
  assert.deepEqual(widgets(() => null, now), [], 'nothing kept: no widgets');
});

test('Live strip: a focus session counting down with its task; a break; paused', async () => {
  const { activities } = await import('../web/lib/live-core.js'); const now = 1e12;
  const get = (run) => (k) => (k === 'cc.focus' ? { tasks: [{ id: 't', name: 'Torts' }], run } : null);
  assert.deepEqual(activities(get({ phase: 'focus', task: 't', end: now + 125000 }), now).map((a) => [a.label, a.value]), [['Torts', '2:05']]);
  assert.equal(activities(get({ phase: 'short', end: now + 60000 }), now)[0].label, 'Break');
  assert.equal(activities(get({ phase: 'focus', left: 60000 }), now)[0].label, 'Paused · Focus');
  assert.deepEqual(activities(get({ phase: 'focus', end: now - 1 }), now), []);
});
