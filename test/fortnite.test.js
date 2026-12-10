// Fortnite (web/apps/fortnite/): places on the map picture, their kinds, the season's extras, weapons and loadouts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMap, poiKind, placesFrom, seasonPlaces, extrasOn, shownPlaces, findWeapons, bestLoadout, SUGGESTED, STYLES, itemById, CHOOSABLE, KINDS } from '../web/apps/fortnite/fortnite-core.js';
import { WEAPONS, ITEMS, BOSSES, SEASON } from '../web/apps/fortnite/fortnite-data.js';

test('places: world positions onto this season\'s map picture (checked against its labels); their kinds; numbered when they share a name', () => {
  const p = seasonPlaces(); assert.equal(p.length, 42);
  const at = (n) => p.find((x) => x.name === n);
  // (Where the labelled map puts them, within a few pixels.)
  for (const [n, u, v] of [["Peely's Point", 744, 763], ['Signal Summit', 980, 270], ['Bluebell Bluffs', 699, 1578], ['Wallside Watch', 1470, 926]]) { assert.ok(Math.abs(at(n).u - u) < 3 && Math.abs(at(n).v - v) < 3, n); }
  assert.deepEqual(['named', 'landmark', 'ruins', 'infinity'].map((k) => p.filter((x) => x.kind === k).length), [14, 14, 8, 6]);
  assert.equal(poiKind('POI.Generic.01', 'Wallside Watch'), 'named'); assert.equal(poiKind('UnNamedPOI.Landmark.24', 'Infinity Vault'), 'infinity');
  assert.deepEqual(p.filter((x) => x.kind === 'infinity').map((x) => x.label).slice(0, 2), ['Infinity Vault 1', 'Infinity Vault 2']);
  // (fortnite-api.com's own shape too.)
  assert.equal(placesFrom([{ id: 'Athena.Location.POI.Generic.06', name: "Peely's Point", location: { x: -35865, y: -38455 } }])[0].kind, 'named');
  const [u, v] = toMap(0, 0); assert.ok(u > 900 && u < 1100 && v > 900 && v < 1100, 'the middle near the middle');
});

test('the season\'s extras beside their places; filters and search', () => {
  const p = seasonPlaces(); const x = extrasOn(p);
  assert.deepEqual(x.filter((e) => e.kind === 'boss').map((e) => e.name), BOSSES.map((b) => b.name));
  const peely = x.find((e) => e.name === 'Wall Warden Peely'); const pp = p.find((e) => e.name === "Peely's Point"); assert.ok(Math.hypot(peely.u - pp.u, peely.v - pp.v) < 40);
  const mj = x.find((e) => e.kind === 'mjolnir'); assert.equal(mj.approx, true);
  const all = [...p, ...x];
  assert.equal(shownPlaces(all, ['landmark', 'ruins', 'infinity', 'boss', 'marvel', 'mjolnir']).length, 14, 'only named locations');
  assert.deepEqual(shownPlaces(all, [], 'dmr').map((e) => e.name), ['Wall Warden Peely'], 'searched by its note');
  assert.ok(KINDS.every((k) => k.length === 5));
});

test('weapons: every one described with when to use it; stats where published; sorted by DPS; searchable', () => {
  assert.equal(SEASON.version, 'v44.00');
  for (const w of WEAPONS) { assert.ok(w.does && w.use.length, w.name); if (w.cls !== 'marvel') assert.ok(w.legendary?.dps > 0 && w.launch, w.name); }
  const shotguns = findWeapons({ cls: 'shotgun' }); assert.deepEqual(shotguns.map((w) => w.id), ['knocktally', 'shatterpoint', 'thunder'], 'by Legendary DPS');
  assert.deepEqual(findWeapons({ q: 'thermal' }).map((w) => w.id), ['wallwarden']);
  assert.deepEqual(findWeapons({ cls: 'ar', by: 'dmg' })[0].id, 'crownholder');
  for (const x of ITEMS) assert.ok(x.does, x.name);
});

test('loadouts: every suggestion is five real items; the best five from what you have, by style, with a second heal for a slot you can\'t fill', () => {
  for (const [id] of STYLES) { const s = SUGGESTED[id]; assert.equal(s.slots.length, 5); for (const x of s.slots) assert.ok(itemById(x), x); }
  const all = CHOOSABLE.map((c) => c.id); assert.ok(!all.includes('crown'), 'a Victory Crown can\'t be carried');
  const agg = bestLoadout(all, 'aggressive').slots.map((s) => s.id); assert.deepEqual(agg, ['knocktally', 'shieldbreaker', 'stampede', 'wallwalkers', 'smallshield']);
  const rng = bestLoadout(all, 'range').slots.map((s) => s.id); assert.deepEqual(rng.slice(0, 3), ['shatterpoint', 'crownholder', 'wallwarden']);
  const some = bestLoadout(['thunder', 'striker', 'bandage', 'medkit', 'lancehead'], 'balanced');
  assert.deepEqual(some.missing, ['mobility']); assert.deepEqual(some.slots.map((s) => s.id), ['thunder', 'striker', 'lancehead', 'medkit', 'bandage']);
  assert.match(some.slots[3].why, /second heal/); assert.ok(some.slots.every((s) => s.why));
  assert.equal(bestLoadout([], 'balanced').slots.filter((s) => s.id).length, 0);
});
