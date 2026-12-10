// Fun Facts' rules: the deck (more than 2,000 cards, none twice, every one short and in a category), the shuffle
// (the same seed, the same order), the filter, favourites, the generated country cards and the states' table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, deck, counts, view, indexOf, toggleFav, loadState, cardId, stateCards, rng } from '../web/apps/funfacts/funfacts-core.js';
import { geography } from '../web/apps/funfacts/data/countries.js';

test('the deck: thousands of short, unique cards, each in one of the categories, each with a stable id', () => {
  const d = deck();
  assert.ok(d.length >= 2000, `${d.length} cards`);
  assert.equal(new Set(d.map((x) => x.id)).size, d.length, 'no id twice');
  assert.equal(new Set(d.map((x) => x.t.toLowerCase())).size, d.length, 'no fact twice');
  const ids = new Set(CATEGORIES.map((c) => c[0])); for (const x of d) assert.ok(ids.has(x.c), x.c);
  const c = counts(d); for (const [id] of CATEGORIES) assert.ok((c.get(id) ?? 0) >= 50, `${id}: ${c.get(id)}`);
  for (const x of d) { assert.ok(x.t.length >= 15 && x.t.length <= 170, `length: ${x.t}`); assert.match(x.t, /[.!?]["”']?$|\.$/, `ends a sentence: ${x.t}`); }
  assert.equal(cardId('A fact.'), cardId('A fact.')); assert.notEqual(cardId('A fact.'), cardId('A fact!'));
});

test('no well-known myths stated as facts', () => {
  const t = deck().map((x) => x.t.toLowerCase()).join('\n');
  assert.doesNotMatch(t, /great wall[^.\n]*is visible[^.\n]*from space/); assert.doesNotMatch(t, /goldfish[^.\n]*three-second/); assert.doesNotMatch(t, /only letter[^.\n]*periodic table/);
  assert.match(t, /great wall of china is not visible to the naked eye from space/);
});

test('generated country cards and the 50 states: what the data says, in plain sentences', () => {
  assert.ok(geography.length >= 300);
  const t = geography.map((g) => g.t);
  assert.ok(t.includes('Lesotho is landlocked and completely surrounded by South Africa.'));
  assert.ok(t.includes('Liechtenstein is doubly landlocked: every country it borders is landlocked too.'));
  assert.ok(t.includes('Someone from Lesotho is called a Mosotho.'));
  assert.ok(t.some((x) => /^Russia is the largest country in the world by area/.test(x)));
  assert.ok(t.some((x) => /^Vatican City is the smallest country/.test(x)));
  assert.ok(!t.some((x) => /called an? (Danish|French|Dutch|British|Irish|Spanish)\./.test(x)), 'no adjectives as nouns');
  for (const g of geography) assert.ok(g.flag && g.k);
  const s = stateCards(); assert.equal(s.length, 100);
  assert.ok(s.includes('Delaware was the 1st state to ratify the US Constitution, in 1787.') && s.includes('Hawaii became the 50th US state in 1959.') && s.includes('Virginia is nicknamed Old Dominion.') && s.includes('Texas is nicknamed the Lone Star State.'));
});

test('the view: categories, favourites (newest first), shuffled the same way for the same seed, where you were', () => {
  const d = deck();
  const animals = view(d, { cats: ['animals'] }); assert.ok(animals.length > 50 && animals.every((x) => x.c === 'animals'));
  const two = view(d, { cats: ['animals', 'space'] }); assert.equal(two.length, counts(d).get('animals') + counts(d).get('space'));
  const a = view(d, { shuffle: true, seed: 42 }).map((x) => x.id); const b = view(d, { shuffle: true, seed: 42 }).map((x) => x.id); const c = view(d, { shuffle: true, seed: 43 }).map((x) => x.id);
  assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.equal(new Set(a).size, d.length, 'a shuffle has every card once');
  let favs = toggleFav([], d[5].id); favs = toggleFav(favs, d[9].id); assert.deepEqual(favs, [d[9].id, d[5].id]);
  assert.deepEqual(view(d, { favs }).map((x) => x.id), favs); assert.deepEqual(toggleFav(favs, d[9].id), [d[5].id]);
  assert.equal(indexOf(animals, animals[7].id), 7); assert.equal(indexOf(animals, 'nope'), 0);
  const s = loadState({ favs: ['x', 3], cats: ['animals', 'bogus'], shuffle: false, mode: 'favs' }); assert.deepEqual([s.favs, s.cats, s.shuffle, s.mode], [['x'], ['animals'], false, 'favs']);
  assert.equal(loadState(null).shuffle, true, 'shuffled to start'); const r = rng(1); assert.ok(r() >= 0 && r() < 1);
});
