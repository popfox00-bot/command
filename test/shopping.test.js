// Shopping (web/apps/shopping/shopping-core.js): what was typed read as things to buy or a meal, where in a store each
// thing usually is, and the searches built (nothing sent until a link is tapped).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aisleOf, itemsOf, kindOf, byAisle, itemLinks, mealLinks, storesLink, storeKind } from '../web/apps/shopping/shopping-core.js';

test('things to buy, food or not, each in its part of the store; a meal is a meal', () => {
  assert.equal(aisleOf('eggs'), 'Dairy & eggs'); assert.equal(aisleOf('Bell peppers'), 'Produce'); assert.equal(aisleOf('paper towels'), 'Paper & cleaning');
  assert.equal(aisleOf('superglue'), 'Hardware & tools'); assert.equal(aisleOf('AA batteries'), 'Electronics'); assert.equal(aisleOf('dog food'), 'Pet');
  assert.equal(aisleOf('flux capacitor'), '');
  assert.deepEqual(itemsOf('eggs, spinach and feta'), ['eggs', 'spinach', 'feta']);
  assert.equal(kindOf('pad thai'), 'meal'); assert.equal(kindOf('superglue'), 'ingredients'); assert.equal(kindOf('eggs, milk'), 'ingredients');
  assert.deepEqual(byAisle(['tape', 'milk', 'bananas', 'mystery']).map(([a]) => a), ['Produce', 'Dairy & eggs', 'Hardware & tools', 'Other']);
});

test('the searches: the right kind of store, near your place', () => {
  const place = { lat: 39.74, lon: -105.06, name: 'Lakewood, CO' };
  assert.equal(storeKind('milk'), 'grocery store'); assert.equal(storeKind('superglue'), 'hardware store'); assert.equal(storeKind('paper towels'), 'store');
  const [maps, apple] = itemLinks('superglue', place);
  assert.match(decodeURIComponent(maps.url), /hardware store superglue near Lakewood, CO/); assert.match(apple.url, /sll=39\.74,-105\.06/);
  assert.match(decodeURIComponent(mealLinks('pad thai', null)[0].url), /pad thai restaurant near me/);
  assert.match(decodeURIComponent(storesLink(place, ['milk', 'eggs'])), /grocery stores near Lakewood/);
  assert.match(decodeURIComponent(storesLink(place, ['milk', 'tape'])), /supermarkets and department stores/);
});
