// The new apps' rules (no screen): Recipes, Budget, Workouts, Plants, Checklists, Daily Grid, Word Ladder, Quick Tap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseQty, formatQty, scaleLine, itemName, parseRecipeText, findRecipes, newRecipe } from '../web/apps/recipes/recipes-core.js';
import { emptyBudget, monthOf, shiftMonth, money, monthSummary, monthsBack, newEntry, garageEntries } from '../web/apps/budget/budget-core.js';
import { e1rm, newSet, bestsFor, newBests, progressOf, volumeOf, exerciseOrder, clock, emptyLog } from '../web/apps/workouts/workouts-core.js';
import { newPlant, dueText, byNeed, careFor, plantReminders, daysLeft } from '../web/apps/plants/plants-core.js';
import { newList, addItem, progress, resetList, moveItem, TEMPLATES } from '../web/apps/checklists/checklists-core.js';
import { picture, clueOf, cluesOf, matching, solved, daily, streak, rng, seedOf } from '../web/apps/dailygrid/dailygrid-core.js';
import { readWords, oneApart, shortestPath, makePuzzle, dailyPuzzle, stepProblem } from '../web/apps/wordladder/wordladder-core.js';
import { waitMs, rate, average, keepResult } from '../web/apps/quicktap/quicktap-core.js';

test('Recipes: quantities read, scaled and said as a cook would; a pasted recipe read; a shopping name', () => {
  assert.equal(parseQty('1 1/2'), 1.5); assert.equal(parseQty('½'), 0.5); assert.equal(parseQty('2½'), 2.5); assert.ok(Number.isNaN(parseQty('a')));
  assert.equal(formatQty(1.5), '1 1/2'); assert.equal(formatQty(1 / 3), '1/3'); assert.equal(formatQty(2.25), '2 1/4'); assert.equal(formatQty(3), '3');
  assert.equal(scaleLine('1 1/2 cups flour', 2), '3 cups flour'); assert.equal(scaleLine('½ tsp salt', 3), '1 1/2 tsp salt');
  assert.equal(scaleLine('2-3 cloves garlic', 2), '4–6 cloves garlic'); assert.equal(scaleLine('Salt to taste', 2), 'Salt to taste');
  assert.equal(itemName('2 cloves garlic, minced'), 'garlic'); assert.equal(itemName('1 (14 oz) can diced tomatoes'), 'tomatoes'); assert.equal(itemName('200 g rice noodles'), 'rice noodles');
  const r = parseRecipeText('Pad Thai\nServes 2\n\nIngredients\n200 g rice noodles\n- 2 eggs\n\nMethod\n1. Soak the noodles.\n2) Fry the eggs.\nNotes\nGood cold.');
  assert.deepEqual(r, { title: 'Pad Thai', servings: 2, ingredients: ['200 g rice noodles', '2 eggs'], steps: ['Soak the noodles.', 'Fry the eggs.'], notes: 'Good cold.' });
  const list = [newRecipe({ title: 'Tacos', ingredients: ['tortillas'], edited: 1 }), newRecipe({ title: 'Soup', ingredients: ['2 carrots'], tags: ['dinner'], edited: 2 })];
  assert.deepEqual(findRecipes(list, 'carrot').map((x) => x.title), ['Soup']); assert.deepEqual(findRecipes(list).map((x) => x.title), ['Soup', 'Tacos']);
});

test('Budget: a month by category against its limits; the months before; Garage costs under Transport', () => {
  const b = emptyBudget(); const t = Date.parse('2027-03-10T12:00:00');
  b.entries.push(newEntry({ amount: '$45.50', cat: 'groceries', note: 'Market' }, t), newEntry({ amount: '600', cat: 'eating' }, t), newEntry({ amount: '20', cat: 'gone' }, t), newEntry({ amount: '10', cat: 'fun' }, Date.parse('2027-02-01T12:00:00')));
  assert.equal(newEntry({ amount: 'abc', cat: 'fun' }), null); assert.equal(newEntry({ amount: '-5', cat: 'fun' }), null);
  const s = monthSummary(b, '2027-03');
  assert.equal(s.spent, 665.5); assert.equal(s.byCat.find((c) => c.id === 'eating').over, true); assert.equal(s.byCat.find((c) => c.id === 'other').spent, 20, 'a gone category counts as Other');
  assert.equal(shiftMonth('2027-01', -1), '2026-12'); assert.equal(monthOf(t), '2027-03'); assert.equal(money(1234.5), '$1,234.50'); assert.equal(money(12), '$12');
  assert.deepEqual(monthsBack(b, '2027-03', 3).map((m) => m.spent), [0, 10, 665.5]);
  const garage = { vehicles: [{ year: 2013, make: 'Volvo', model: 'S60', fuel: [{ id: 'f1', at: t, cost: 52 }], expenses: [{ id: 'e1', at: t, kind: 'Oil change', amount: 80, note: '' }] }] };
  assert.equal(garageEntries(garage).length, 2);
  assert.equal(monthSummary(b, '2027-03', garage).byCat.find((c) => c.id === 'transport').spent, 132);
  assert.equal(monthSummary({ ...b, garage: false }, '2027-03', garage).byCat.find((c) => c.id === 'transport').spent, 0, 'Garage off');
});

test('Workouts: sets, estimated max, bests and when a set beats them, progress', () => {
  assert.equal(e1rm({ w: 100, reps: 5 }), 116.7); assert.equal(e1rm({ w: 0, reps: 20 }), 20);
  assert.deepEqual(newSet('Squat', '5', '135'), { ex: 'Squat', reps: 5, w: 135 }); assert.equal(newSet('Squat', '0', '135'), null); assert.equal(newSet('', '5', '1'), null);
  const s1 = { at: 1, sets: [{ ex: 'Squat', reps: 5, w: 135 }, { ex: 'Push-up', reps: 20, w: 0 }] }; const s2 = { at: 2, sets: [{ ex: 'Squat', reps: 3, w: 155 }] };
  assert.deepEqual(bestsFor([s1, s2], 'Squat'), { heaviest: 155, reps: 5, best: 170.5 });
  assert.deepEqual(newBests({ ex: 'Squat', reps: 1, w: 160 }, bestsFor([s1, s2], 'Squat')), ['heaviest']);
  assert.deepEqual(newBests({ ex: 'Push-up', reps: 25, w: 0 }, bestsFor([s1], 'Push-up')), ['best']);
  assert.deepEqual(newBests({ ex: 'Deadlift', reps: 5, w: 200 }, bestsFor([s1], 'Deadlift')), [], 'a first time is no best');
  assert.deepEqual(progressOf([s2, s1], 'Squat').map((p) => p.best), [157.5, 170.5]); assert.equal(volumeOf(s1), 675);
  assert.equal(exerciseOrder({ ...emptyLog(), sessions: [s1, s2] })[0], 'Squat'); assert.equal(clock(90000), '1:30');
});

test('Plants: when each is due, how that\'s said, the order, care, and its reminder', () => {
  const now = Date.parse('2027-03-10T15:00:00'); const day = 86400000;
  const a = { ...newPlant({ name: 'Basil', every: 2 }, now - 3 * day) }; const b = newPlant({ name: 'Cactus', every: 14 }, now); const c = newPlant({ name: 'Fern', every: 3 }, now - 3 * day);
  assert.deepEqual(dueText(a, now), { text: '1 day overdue', kind: 'over' }); assert.deepEqual(dueText(c, now), { text: 'Water today', kind: 'today' }); assert.equal(dueText(b, now).text, 'In 14 days');
  assert.deepEqual(byNeed([b, c, a], now).map((p) => p.name), ['Basil', 'Fern', 'Cactus']);
  careFor(a, 'water', now); assert.equal(daysLeft(a, now), 2); careFor(a, 'feed', now + 1); assert.equal(a.log[0].what, 'feed'); assert.equal(a.last, now, 'feeding isn\'t watering');
  const r = plantReminders({ plants: [c] })[0]; assert.equal(new Date(r.at).getHours(), 9); assert.match(r.title, /Water Fern/); assert.equal(r.url, '#/plants');
});

test('Checklists: templates, items added once, ticked, moved, started over', () => {
  const [icon, name, items] = TEMPLATES[0]; const l = newList({ icon, name, items });
  assert.equal(l.items.length, items.length); assert.equal(addItem(l.items, ' towel ').length, items.length, 'not twice');
  l.items = addItem(l.items, 'Snack'); l.items[0].done = true; assert.deepEqual(progress(l), { done: 1, total: items.length + 1 });
  assert.equal(moveItem(l.items, l.items.at(-1).id, -1).at(-2).text, 'Snack'); assert.deepEqual(progress(resetList(l)), { done: 0, total: items.length + 1 });
});

test('Daily Grid: the day\'s picture the same each time; clues; solved by any picture that matches; streaks', () => {
  assert.deepEqual(daily(8, '2027-03-10').clues, daily(8, '2027-03-10').clues); assert.notDeepEqual(daily(8, '2027-03-10').clues, daily(8, '2027-03-11').clues);
  assert.deepEqual(clueOf([1, 1, 0, 1, 0]), [2, 1]); assert.deepEqual(clueOf([0, 0]), [0]);
  const g = picture(5, seedOf('x')); for (const row of g) assert.ok(row.some(Boolean), 'no empty row');
  const clues = cluesOf(g); const marks = g.map((row) => row.map((v) => (v ? 1 : 2)));
  assert.equal(solved(marks, clues), true); marks[0][0] = marks[0][0] === 1 ? 0 : 1; assert.equal(matching(marks, clues).rows[0], false); assert.equal(solved(marks, clues), false);
  const r1 = rng(5); const r2 = rng(5); assert.equal(r1(), r2());
  const now = Date.parse('2027-03-10T15:00:00');
  assert.equal(streak(['2027-03-08', '2027-03-09', '2027-03-10'], now), 3); assert.equal(streak(['2027-03-08', '2027-03-09'], now), 2, 'today not done yet'); assert.equal(streak(['2027-03-07'], now), 0);
});

test('Word Ladder: words a letter apart, the shortest way, a puzzle 4–5 steps apart (the same each day), what can come next', () => {
  const words = readWords(readFileSync(new URL('../web/apps/wordladder/words4.txt', import.meta.url), 'utf8'));
  assert.ok(words.common.length > 800 && words.all.size > 1500); assert.ok(words.all.has('cold') && words.all.has('warm'));
  assert.equal(oneApart('cold', 'cord'), true); assert.equal(oneApart('cold', 'card'), false);
  const p = shortestPath('cold', 'warm', words.all); assert.ok(p && p.length >= 4 && p[0] === 'cold' && p.at(-1) === 'warm'); for (let i = 1; i < p.length; i++) assert.ok(oneApart(p[i - 1], p[i]));
  const d1 = dailyPuzzle(words, '2027-03-10'); assert.deepEqual(d1, dailyPuzzle(words, '2027-03-10')); assert.ok(d1.best >= 4 && d1.best <= 5);
  assert.ok(makePuzzle(words, 42));
  assert.equal(stepProblem('cord', 'cold', words.all), ''); assert.match(stepProblem('card', 'cold', words.all), /just one letter/); assert.match(stepProblem('coxd', 'cold', words.all), /isn't in the word list/); assert.match(stepProblem('co', 'cold', words.all), /Four letters/);
});

test('Quick Tap: the wait, a rating, the average, the best kept', () => {
  assert.equal(waitMs(() => 0), 1200); assert.equal(waitMs(() => 0.999999), 3600);
  assert.equal(rate(180).rating, 'Lightning'); assert.equal(rate(500).rating, 'Warming up');
  assert.equal(average([200, 300]), 250);
  const k = keepResult(keepResult(null, 300, 1), 250, 2); assert.equal(k.best, 250); assert.deepEqual(k.history.map((h) => h.avg), [250, 300]);
});
