// Parking's rules (web/apps/parking/parking-core.js): rates and kinds read from the map, the nearest five open to
// the public, walks, the searches and links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photonUrl, photonPlaces, queryVariants, splitQuery, rankPlaces, placeUrl, placesOf, parkingQuery, parkingOf, rateOf, niceCharge, accessOf, kindOf, walkOf, metres, rateLinks, spotLinks } from '../web/apps/parking/parking-core.js';

test('rates as mapped: a charge, free, paid with no rate, nothing', () => {
  assert.deepEqual(rateOf({ fee: 'yes', charge: '2.00 USD/hour' }), { text: '$2.00/hour', known: true });
  assert.deepEqual(rateOf({ fee: 'no' }), { text: 'Free', known: true });
  assert.deepEqual(rateOf({ fee: 'yes' }), { text: 'Paid (rate not listed)', known: false });
  assert.deepEqual(rateOf({}), { text: 'Rate not listed', known: false });
  assert.equal(niceCharge('3 EUR / hour'), '€3/hour'); assert.equal(niceCharge('$15 event'), '$15 event');
});

test('kinds, who may park, walks', () => {
  assert.equal(kindOf({ parking: 'multi-storey' }), 'Garage'); assert.equal(kindOf({ parking: 'surface' }), 'Lot'); assert.equal(kindOf({ parking: 'street_side' }), 'Street parking'); assert.equal(kindOf({}), 'Parking');
  assert.equal(accessOf({ access: 'private' }), null); assert.equal(accessOf({ access: 'customers' }), 'Customers only'); assert.equal(accessOf({}), '');
  assert.equal(walkOf(100), '330 ft · 1 min walk'); assert.equal(walkOf(800), '0.5 mi · 10 min walk');
  assert.ok(Math.abs(metres({ lat: 39.75, lon: -105 }, { lat: 39.76, lon: -105 }) - 1112) < 5);
});

test('the nearest five open to the public, nearest first; a lot mapped twice kept once', () => {
  const at = { lat: 39.7559, lon: -104.9942 };
  const els = [
    { type: 'way', id: 1, center: { lat: 39.7570, lon: -104.9942 }, tags: { amenity: 'parking', name: 'Far Lot', parking: 'surface', fee: 'yes' } },
    { type: 'way', id: 2, center: { lat: 39.7561, lon: -104.9942 }, tags: { amenity: 'parking', name: 'Wynkoop Garage', parking: 'multi-storey', charge: '4 USD/hour', capacity: '300', opening_hours: '24/7' } },
    { type: 'node', id: 3, lat: 39.75612, lon: -104.99418, tags: { amenity: 'parking', name: 'Wynkoop Garage' } },
    { type: 'way', id: 4, center: { lat: 39.7560, lon: -104.9940 }, tags: { amenity: 'parking', access: 'private', name: 'Staff' } },
    { type: 'way', id: 5, center: { lat: 39.7565, lon: -104.9945 }, tags: { amenity: 'parking', fee: 'no', access: 'customers' } },
    { type: 'way', id: 6, center: { lat: 39.7580, lon: -104.9950 }, tags: { amenity: 'parking', parking: 'street_side' } },
    { type: 'way', id: 7, center: { lat: 39.7590, lon: -104.9960 }, tags: { amenity: 'parking' } },
    { type: 'way', id: 8, center: { lat: 39.7600, lon: -104.9970 }, tags: { amenity: 'parking' } },
    { type: 'way', id: 9 },
  ];
  const spots = parkingOf({ elements: els }, at);
  assert.equal(spots.length, 5);
  assert.deepEqual(spots.map((s) => s.id), ['way/2', 'way/5', 'way/1', 'way/6', 'way/7']);
  assert.equal(spots[0].rate.text, '$4/hour'); assert.equal(spots[0].hours, 'Open 24/7'); assert.equal(spots[0].spaces, 300); assert.equal(spots[0].kind, 'Garage');
  assert.equal(spots[1].name, 'Parking'); assert.equal(spots[1].access, 'Customers only'); assert.equal(spots[1].rate.text, 'Free');
});

test('the searches and links', () => {
  const u = new URL(placeUrl('Coors Field', { lat: 39.74, lon: -105.06 }));
  assert.equal(u.hostname, 'nominatim.openstreetmap.org'); assert.equal(u.searchParams.get('q'), 'Coors Field'); assert.equal(u.searchParams.get('limit'), '5'); assert.ok(u.searchParams.get('viewbox'));
  assert.deepEqual(placesOf([{ name: 'Coors Field', display_name: 'Coors Field, 2001, Blake Street, Denver, Colorado, USA', lat: '39.756', lon: '-104.994' }, { lat: 'x' }]), [{ name: 'Coors Field', detail: '2001, Blake Street, Denver', lat: 39.756, lon: -104.994 }]);
  assert.match(parkingQuery(39.7, -105, 800), /amenity"="parking"\]\(around:800,39.7,-105\)/);
  assert.deepEqual(rateLinks({ lat: 1, lon: 2, name: 'X' }).map((l) => l.label), ['SpotHero rates', 'ParkWhiz rates', 'Parking on Google Maps']);
  assert.match(spotLinks({ lat: 1, lon: 2 })[0].url, /destination=1,2/);
});

// (Real Photon answers, trimmed: what it gave for these searches near Lakewood, CO.)
const F = (name, lat, lon, street, housenumber, city, extra = {}) => ({ geometry: { coordinates: [lon, lat] }, properties: { osm_type: 'N', osm_id: Math.round(lat * 1e5 + lon * 1e3), name, street, housenumber, city, state: 'Colorado', ...extra } });
const LODO = F('Hapa Sushi Grill & Sake Bar - Lodo', 39.7497, -104.9996, 'Blake Street', '1514', 'Denver', { district: 'Lower Downtown' });
const PEARL = F('Hapa', 40.0175, -105.2806, 'Pearl Street', '1048', 'Boulder');
const near = { lat: 39.74, lon: -105.06 };

test('business names as people type them: the name and where, tried a few ways', () => {
  assert.deepEqual(splitQuery('Hapa Sushi Grill & Sake Bar - Pearl St'), { name: 'Hapa Sushi Grill & Sake Bar', where: 'Pearl St' });
  assert.deepEqual(splitQuery('Snooze near Union Station'), { name: 'Snooze', where: 'Union Station' });
  assert.deepEqual(splitQuery('Coors Field'), { name: 'Coors Field', where: '' });
  assert.deepEqual(queryVariants('Hapa Sushi Grill & Sake Bar - Pearl St'), ['Hapa Sushi Grill & Sake Bar Pearl St', 'hapa Pearl St']);
  assert.deepEqual(queryVariants('1701 Wynkoop St'), ['1701 Wynkoop St'], 'no bare house number');
  const u = new URL(photonUrl('Hapa', near)); assert.equal(u.hostname, 'photon.komoot.io'); assert.equal(u.searchParams.get('lat'), '39.740');
  assert.deepEqual(photonPlaces({ features: [PEARL] }).map((p) => [p.name, p.detail]), [['Hapa', '1048 Pearl Street, Boulder, Colorado']]);
});

test('ranked: the branch on the street asked for first ("Street" alone doesn\'t count), a place next to the rest of the name, each once', () => {
  const asTyped = photonPlaces({ features: [LODO, F('ShoGun Japanese Grill & Sushi Bar', 29.56, -95.39, 'West Broadway Street', '11200', 'Pearland')] });
  const short = photonPlaces({ features: [PEARL, F('Hapa Board Shop', 21.39, -157.95, 'Moanalua Road', '98', 'Waipahu')] });
  assert.deepEqual(rankPlaces([asTyped, short], 'Hapa Sushi Grill & Sake Bar - Pearl St', near).map((p) => p.name).slice(0, 2), ['Hapa', 'Hapa Sushi Grill & Sake Bar - Lodo']);
  const union = F('Union Station', 39.7530, -105.0001, 'Wynkoop Street', '1701', 'Denver'); const snooze = F('Snooze', 39.7531, -105.0003, 'Wynkoop Street', '1701', 'Denver');
  const ranked = rankPlaces([photonPlaces({ features: [union, union] }), photonPlaces({ features: [F('Snooze', 39.80, -105.08, 'W 56th Ave', '7240', 'Arvada'), snooze] })], 'Snooze Union Station', near);
  assert.equal(ranked[0].name, 'Snooze'); assert.match(ranked[0].detail, /1701 Wynkoop/); assert.equal(ranked.filter((p) => p.name === 'Union Station').length, 1);
});

test('Where I parked: how long ago, the meter, the walk back, and its reminders', async () => {
  const { agoText, meterState, walkLinks } = await import('../web/apps/parking/parking-spot.js');
  const { remindersFrom } = await import('../web/lib/reminders.js');
  assert.equal(agoText(20e3), 'just now'); assert.equal(agoText(25 * 60e3), '25 min'); assert.equal(agoText(125 * 60e3), '2 h 5 min'); assert.equal(agoText(26 * 3600e3), '1 day');
  const now = 1_800_000_000_000;
  assert.equal(meterState({ meterEnd: 0 }, now), null);
  const m = meterState({ meterEnd: now + 42 * 60e3 }, now); assert.equal(m.out, false); assert.equal(m.soon, false); assert.match(m.text, /^42 min left · ends /);
  assert.equal(meterState({ meterEnd: now + 5 * 60e3 }, now).soon, true); assert.equal(meterState({ meterEnd: now - 1 }, now).out, true);
  assert.match(walkLinks({ lat: 1.5, lon: 2.5 })[0].url, /destination=1\.5,2\.5&travelmode=walking/);
  const spot = { lat: 1, lon: 2, at: now - 60e3, note: 'Level 3', meterEnd: now + 60 * 60e3, meterSet: now };
  const list = remindersFrom({ get: (k) => (k === 'cc.parking.spot' ? spot : null), now, prefs: { on: true, parking: true } });
  assert.deepEqual(list.map((r) => [r.id, r.at - now, r.url]), [[`parking:${spot.meterEnd}:soon`, 50 * 60e3, '#/parking'], [`parking:${spot.meterEnd}:end`, 60 * 60e3, '#/parking']]);
  assert.match(list[0].body, /Level 3/);
  assert.equal(remindersFrom({ get: (k) => (k === 'cc.parking.spot' ? spot : null), now, prefs: { on: true, parking: false } }).length, 0, 'off in Settings');
  // (A meter set for under 10 minutes: only the one when it runs out.)
  assert.equal(remindersFrom({ get: () => ({ ...spot, meterEnd: now + 5 * 60e3 }), now, prefs: { parking: true } }).length, 1);
});
