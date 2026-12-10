// GTA (web/apps/gta): its map data (built from Open GTA 6 Map, CC BY 4.0, credited) and its rules: places you go
// into or do, search, filters, what's kept for Story mode and Free roam.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accessOf, placeOf, unpack, loadState, shown, search, counts, MODES } from '../web/apps/gta/gta-core.js';

const lazy = (f) => new URL(`../web/apps/gta/lazy/${f}`, import.meta.url);
const map = JSON.parse(readFileSync(lazy('map.json'), 'utf8'));
const pl = JSON.parse(readFileSync(lazy('places.json'), 'utf8'));
const places = pl.places.map(placeOf);

test('the map data: Leonida\'s land, water, roads and districts; thousands of places, each of a known kind, on the map; credited', () => {
  assert.ok(map.land.length > 100 && map.roads.highway.length > 100 && map.surface.shallow && map.surface.building, 'land, roads, water, buildings');
  assert.deepEqual(map.districts.map((d) => d.name).slice(0, 3), ['Vice City', 'Vice Beach', 'Gloriana Key']);
  for (const ring of map.land.flat()) assert.ok(ring.length % 2 === 0 && ring.length >= 6 && ring.every(Number.isInteger));
  assert.ok(places.length > 8000);
  const kinds = new Set(pl.kinds.map((k) => k.key)); const ids = new Set();
  for (const p of places) { assert.ok(kinds.has(p.kind), p.kind); assert.ok(p.x > 150 && p.x < 700 && p.y > 150 && p.y < 820, p.id); assert.ok(!ids.has(p.id), `${p.id} once`); ids.add(p.id); }
  assert.deepEqual(pl.groups, ['Collectibles', 'Activities', 'Crime', 'Places', 'Other']);
  const credits = readFileSync(lazy('CREDITS.txt'), 'utf8'); assert.match(credits, /Open GTA 6 Map/); assert.match(credits, /CC BY 4\.0/); assert.match(credits, /not affiliated/);
  // (No game art: no tiles or screenshots shipped.)
  assert.ok(!JSON.stringify(pl).includes('screenshots/'));
});

test('places you go into and places to do or pick up; search by name, type, area or kind', () => {
  assert.equal(accessOf('shop'), 'enter'); assert.equal(accessOf('safehouse'), 'enter'); assert.equal(accessOf('flamingo'), 'interact'); assert.equal(accessOf('stunt'), 'interact');
  assert.deepEqual(unpack([5015, 4568, 10, 20]), [[501.5, 456.8], [1, 2]]);
  const tattoo = search(places, 'tattoo'); assert.ok(tattoo.length > 3 && tattoo.every((p) => /tattoo/i.test(`${p.name} ${p.type}`)));
  assert.equal(search(places, 'electric fang')[0].name, 'Electric Fang Tattoo');
  const kindName = (k) => pl.kinds.find((x) => x.key === k)?.name ?? k; assert.ok(search(places, 'safehouses', kindName).some((p) => p.kind === 'safehouse'), 'a kind\'s name'); assert.ok(search(places, 'vice beach hotel', (k) => k).length >= 1, 'area and type together');
  assert.deepEqual(search(places, '   '), []);
});

test('filters, done in each mode, your markers: kept, and bad saved data made safe', () => {
  const st = loadState(null); assert.equal(st.mode, 'story'); assert.equal(st.kinds, null); assert.equal(st.access, 'all');
  assert.deepEqual(MODES.map(([id]) => id), ['story', 'free']);
  const shop = places.find((p) => p.kind === 'shop'); const card = places.find((p) => p.kind === 'card');
  assert.ok(shown(shop, st) && shown(card, st));
  assert.ok(shown(shop, { ...st, access: 'enter' }) && !shown(card, { ...st, access: 'enter' }));
  assert.ok(!shown(shop, { ...st, kinds: ['card'] }) && shown(card, { ...st, kinds: ['card'] }));
  assert.ok(!shown(card, { ...st, hideDone: true }, new Set([card.id])) && shown(card, st, new Set([card.id])));
  const c = counts(places, new Set([card.id])); assert.equal(c.card[1], 1); assert.ok(c.card[0] > 500);
  const kept = loadState({ mode: 'free', kinds: ['card', 3], access: 'nope', done: { story: ['a', 1], free: 'x' }, mine: { free: [{ id: 'm1', x: 500, y: 450, name: 'Car spot' }, { id: 'bad' }] } });
  assert.equal(kept.mode, 'free'); assert.deepEqual(kept.kinds, ['card']); assert.equal(kept.access, 'all');
  assert.deepEqual(kept.done, { story: ['a'], free: [] }); assert.deepEqual(kept.mine.free.map((m) => m.name), ['Car spot']); assert.deepEqual(kept.mine.story, []);
});
