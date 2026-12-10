// Travel → 🧳 Trips (web/apps/world/trips-core.js): dates, where a trip is now, order, packing, stops, merging devices.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newTrip, newStop, addItems, BASICS, tripDays, tripStatus, sortTrips, packed, moveStop, routeOf, tripKm, mergeTrips } from '../web/apps/world/trips-core.js';

const NOW = Date.parse('2027-03-10T15:00:00');
test('a trip\'s days and where it is now: coming up, going on, ended, undated', () => {
  const t = newTrip({ name: 'Lisbon', start: '2027-03-22', end: '2027-03-28' }, NOW);
  assert.equal(tripDays(t), 7); assert.deepEqual(tripStatus(t, NOW), { kind: 'upcoming', text: 'In 12 days' });
  assert.equal(tripStatus({ ...t, start: '2027-03-11' }, NOW).text, 'Tomorrow');
  assert.deepEqual(tripStatus({ ...t, start: '2027-03-08', end: '2027-03-12' }, NOW), { kind: 'now', text: 'Day 3 of 5' });
  assert.equal(tripStatus({ ...t, start: '2027-03-01', end: '2027-03-04' }, NOW).kind, 'past');
  assert.deepEqual(tripStatus(newTrip({}, NOW), NOW), { kind: 'undated', text: 'No dates yet' }); assert.equal(tripDays(newTrip({}, NOW)), 0);
  const order = sortTrips([{ ...t, id: 'past', start: '2027-01-01', end: '2027-01-02' }, { ...t, id: 'soon2', start: '2027-05-01', end: '' }, { ...t, id: 'undated', start: '', end: '' }, { ...t, id: 'now', start: '2027-03-09', end: '2027-03-11' }, { ...t, id: 'soon1' }], NOW);
  assert.deepEqual(order.map((x) => x.id), ['now', 'soon1', 'soon2', 'undated', 'past']);
});

test('packing and stops: the basics added once, ticked off; stops moved; the route and its length', () => {
  let list = addItems([], ['Passport', ' passport ', 'Camera']); assert.deepEqual(list.map((x) => x.text), ['Passport', 'Camera']);
  list = addItems(list, BASICS); assert.equal(list.length, 2 + BASICS.length);
  list[0].done = true; assert.deepEqual(packed({ packing: list }), { done: 1, total: 12 });
  const a = newStop({ name: 'Denver', lon: -104.99, lat: 39.74 }); const b = newStop({ name: 'Boulder', lon: -105.27, lat: 40.01 }); const c = newStop({ name: 'Nowhere' });
  const t = { stops: [a, b, c] };
  assert.deepEqual(moveStop(t.stops, b.id, -1).map((x) => x.name), ['Boulder', 'Denver', 'Nowhere']); assert.equal(moveStop(t.stops, a.id, -1), t.stops, 'the first can\'t go up');
  assert.deepEqual(routeOf(t), [[-104.99, 39.74], [-105.27, 40.01]], 'stops without a place left off the route');
  assert.ok(Math.abs(tripKm(t) - 39) <= 2, `about 39 km (${tripKm(t)})`);
});
