// Garage (garage-core.js, garage-3d.js): the built-in S60, its schedule, parts and search, NHTSA's answers, the 3D picking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGarage, newVehicle, nameOf, scheduleOf, markDone, dueOf, intervalText, searchParts, PARTS, partLinks, videosFor, youTubeId, urls, vinSpecs, recallsOf, ratingOf } from '../web/apps/garage/garage-core.js';
import { carMesh, projector, pick, yawToward, SHAPES, shapeFor } from '../web/apps/garage/garage-3d.js';

const DAY = 86400000; const NOW = Date.UTC(2026, 11, 3);

test('the garage starts with the 2013 Volvo S60 T5: its specs and Volvo\'s schedule (timing belt at 120k / 10 years)', () => {
  const g = loadGarage(null); assert.equal(g.vehicles.length, 1); const v = g.vehicles[0];
  assert.equal(nameOf(v), '2013 Volvo S60 T5'); assert.equal(v.builtIn, true); assert.equal(g.current, v.id);
  assert.ok(v.specs.some(([k, val]) => k === 'Engine' && /inline-5/.test(val)));
  const tb = v.schedule.find((j) => j.id === 'timing'); assert.deepEqual([tb.miles, tb.months], [120000, 120]); assert.equal(intervalText(tb), 'Every 120,000 mi or 10 years');
  assert.equal(intervalText(v.schedule.find((j) => j.id === 'oil')), 'Every 10,000 mi or 12 months');
  // (Typed in again: the same, built in.)
  assert.equal(newVehicle({ year: 2013, make: 'volvo', model: 's60', trim: 'T5' }).builtIn, true);
  const other = newVehicle({ year: 2018, make: 'Toyota', model: 'Camry', vin: '4t1b11hk5ju000000', miles: 41000 }, 'v1');
  assert.equal(other.builtIn, false); assert.equal(other.vin, '4T1B11HK5JU000000'); assert.ok(other.schedule.some((j) => j.id === 'oil' && j.miles === 7500));
  assert.deepEqual(loadGarage({ vehicles: [other], current: 'gone' }).current, 'v1');
});

test('the schedule: never done (due by miles from 0), done (next due by miles and date), soon, overdue; most urgent first', () => {
  const v = newVehicle({ year: 2013, make: 'Volvo', model: 'S60', trim: 'T5', miles: 95000 });
  const oil = v.schedule.find((j) => j.id === 'oil');
  assert.equal(dueOf(oil, 95000, NOW).status, 'overdue', 'never done here: due at 10,000');
  markDone(v, 'oil', { miles: 94500, at: NOW - 30 * DAY });
  const d = dueOf(oil, v.miles, NOW); assert.equal(d.status, 'ok'); assert.equal(d.dueMiles, 104500); assert.equal(d.milesLeft, 9500); assert.ok(d.daysLeft > 300);
  assert.equal(dueOf(oil, 104000, NOW).status, 'soon'); assert.equal(dueOf(oil, 104600, NOW).status, 'overdue');
  assert.equal(dueOf(oil, 95000, NOW + 320 * DAY).status, 'soon', 'by date too'); assert.equal(dueOf(oil, 95000, NOW + 340 * DAY).status, 'overdue');
  assert.equal(dueOf(v.schedule.find((j) => j.id === 'wipers'), 95000, NOW).status, 'unknown', 'a by-date job never done');
  assert.equal(v.log[0].name, 'Engine oil and filter'); assert.equal(v.miles, 95000);
  const order = scheduleOf(v, NOW).map((r) => r.due.status); assert.deepEqual([...order].sort((a, b) => ['overdue', 'soon', 'unknown', 'ok'].indexOf(a) - ['overdue', 'soon', 'unknown', 'ok'].indexOf(b)), order);
  markDone(v, 'timing', { miles: 120500, at: NOW }); assert.equal(v.miles, 120500, 'the odometer brought up');
});

test('parts: found by name, other names and system; each with a place on the model and links for this vehicle', () => {
  assert.equal(searchParts('oil filter')[0].id, 'oilfilter'); assert.equal(searchParts('battery')[0].id, 'battery');
  assert.equal(searchParts('pollen')[0].id, 'cabin'); assert.equal(searchParts('serpentine')[0].id, 'belt');
  assert.ok(searchParts('brakes').length >= 4); assert.deepEqual(searchParts('zzz'), []); assert.deepEqual(searchParts(''), []);
  for (const p of PARTS) { assert.equal(p.pos.length, 3); assert.ok(Math.abs(p.pos[0]) <= 2.4 && p.pos[1] >= 0 && p.pos[1] <= 1.5 && Math.abs(p.pos[2]) <= 1, p.id); }
  assert.equal(new Set(PARTS.map((p) => p.id)).size, PARTS.length);
  const s60 = newVehicle({ year: 2013, make: 'Volvo', model: 'S60', trim: 'T5' }); const filter = PARTS.find((p) => p.id === 'oilfilter');
  assert.ok(partLinks(s60, filter).every(([, u]) => u.startsWith('https://')));
  // Three DIY video options a part: this exact car, where it is, and the same platform's guides (or common problems).
  const vids = videosFor(s60, filter); assert.equal(vids.length, 3); assert.ok(vids.every((x) => x.url.startsWith('https://www.youtube.com/results?search_query=')));
  assert.match(decodeURIComponent(vids[0].url), /2013 Volvo S60 T5 Oil filter replacement DIY/); assert.match(vids[2].title, /Volvo P3/);
  assert.match(videosFor(newVehicle({ year: 2018, make: 'Toyota', model: 'Camry' }), filter)[2].title, /Common problems/);
  assert.equal(youTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), 'dQw4w9WgXcQ'); assert.equal(youTubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ'); assert.equal(youTubeId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ'); assert.equal(youTubeId('not a link'), null);
});

test('NHTSA: the VIN decoded, recalls and the crash rating read; the URLs', () => {
  const v = { year: 2013, make: 'Volvo', model: 'S60' };
  assert.equal(urls.recalls(v), 'https://api.nhtsa.gov/recalls/recallsByVehicle?make=Volvo&model=S60&modelYear=2013');
  assert.equal(urls.vin('YV1612FH5D1234567'), 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/YV1612FH5D1234567?format=json');
  const d = vinSpecs({ Results: [{ ModelYear: '2013', Make: 'VOLVO', Model: 'S60', Trim: 'T5', BodyClass: 'Sedan/Saloon', DisplacementL: '2.5', EngineCylinders: '5', EngineHP: '250', FuelTypePrimary: 'Gasoline', DriveType: 'FWD/Front-Wheel Drive', TransmissionStyle: 'Automatic', TransmissionSpeeds: '6', PlantCountry: 'BELGIUM', PlantCity: 'GHENT' }] });
  assert.deepEqual([d.year, d.make, d.model, d.trim], [2013, 'Volvo', 'S60', 'T5']); assert.deepEqual(d.specs.find(([k]) => k === 'Engine'), ['Engine', '2.5 5']); assert.deepEqual(d.specs.find(([k]) => k === 'Built in'), ['Built in', 'GHENT BELGIUM']);
  assert.deepEqual(recallsOf({ results: [{ NHTSACampaignNumber: '13V123000', ReportReceivedDate: '01/02/2013', Component: 'AIR BAGS', Summary: 'S', Remedy: 'R' }] }), [{ id: '13V123000', date: '01/02/2013', component: 'AIR BAGS', summary: 'S', remedy: 'R' }]);
  assert.deepEqual(ratingOf({ Results: [{ OverallRating: '5', VehicleDescription: '2013 Volvo S60 4 DR FWD', VehicleId: 7 }] }), { overall: '5', description: '2013 Volvo S60 4 DR FWD', id: 7 });
  assert.equal(ratingOf({ Results: [] }), null); assert.deepEqual(recallsOf({}), []);
});

test('the 3D model: a closed body and four wheels; a tap picks the nearest part on screen; turning toward a part', () => {
  const mesh = carMesh(); assert.ok(mesh.length > 500); assert.equal(mesh.filter((f) => f.wheel).length, 4 * 27, 'tire, sidewall, rim and 5 spokes each');
  assert.ok(mesh.some((f) => f.glass) && mesh.filter((f) => f.light).length === 4, 'glass; two headlights, two tail lights');
  assert.ok(mesh.every((f) => f.pts.every((p) => p.every(Number.isFinite))));
  // (The S60's own shape, from Volvo's figures: 4,628 mm long, 1,484 high, a 2,776 mm wheelbase; others by body type.)
  const s60 = SHAPES['s60-2013']; assert.equal(Math.round(s60.L * 2000), 4628); assert.equal(Math.max(...s60.top.map(([, y]) => y)), 1.484); assert.equal(Math.round((s60.axles[1] - s60.axles[0]) * 1000), 2776);
  assert.equal(shapeFor({ year: 2013, make: 'Volvo', model: 'S60' }), s60); assert.equal(shapeFor({ make: 'Toyota', model: 'RAV4' }), SHAPES.suv);
  assert.equal(shapeFor({ make: 'Ford', model: 'F-150' }), SHAPES.pickup); assert.equal(shapeFor({ make: 'Honda', model: 'Accord', info: { specs: [['Body', 'Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)']] } }), SHAPES.suv); assert.equal(shapeFor({ make: 'Honda', model: 'Accord' }), SHAPES.sedan);
  const proj = projector({ yaw: 0, pitch: 0, zoom: 100 }, 400, 300);
  const battery = PARTS.find((p) => p.id === 'battery'); const [bx, by] = proj(battery.pos);
  assert.equal(pick(PARTS, proj, bx + 3, by - 2)?.id, 'battery'); assert.equal(pick(PARTS, proj, 2, 2), null);
  // (Turned toward the passenger side, a part on that side faces the viewer: nearer than the middle of the car.)
  const tb = PARTS.find((p) => p.id === 'timing'); const p2 = projector({ yaw: yawToward(tb.pos), pitch: 0, zoom: 100 }, 400, 300);
  const depth = (pt) => p2(pt)[2]; // (larger: nearer the viewer, drawn last)
  assert.ok(depth(tb.pos) > depth([tb.pos[0], tb.pos[1], 0]) && depth(tb.pos) > depth([tb.pos[0], tb.pos[1], -0.58]), 'the timing belt\'s side faces you');
  const bat = projector({ yaw: yawToward(battery.pos), pitch: 0, zoom: 100 }, 400, 300); assert.ok(bat(battery.pos)[2] > bat([battery.pos[0], battery.pos[1], 0.58])[2], 'the battery\'s (driver) side faces you');
});

test('costs: miles per gallon between full tanks; spending by month; cost per mile; what a receipt says', async () => {
  const { newFill, newExpense, mpgOf, costsOf, readReceipt } = await import('../web/apps/garage/garage-core.js');
  const at = (d) => Date.parse(`${d}T12:00:00`);
  const fuel = [newFill({ at: at('2026-10-01'), miles: 10000, gallons: 12, cost: 40 }), newFill({ at: at('2026-10-15'), miles: 10300, gallons: 6, cost: 20, full: false }), newFill({ at: at('2026-11-01'), miles: 10600, gallons: 14, cost: 48 })];
  const m = mpgOf(fuel); assert.deepEqual(m.points.map((p) => p.mpg), [30]); assert.equal(m.avg, 30); // (600 mi over the 20 gal put in since the first full tank)
  const v = { fuel, expenses: [newExpense({ at: at('2026-11-20'), kind: 'Service', amount: 92 })] };
  const c = costsOf(v, { now: at('2026-12-01'), months: 3 });
  assert.deepEqual(c.months.map((x) => [x.key, x.fuel, x.other]), [['2026-10', 60, 0], ['2026-11', 48, 92], ['2026-12', 0, 0]]);
  assert.equal(c.total, 200); assert.equal(c.driven, 600); assert.equal(c.perMile, 0.33);
  const r = readReceipt('CHEVRON\n12/02/2026\nREGULAR 10.250 GAL\nSUBTOTAL 35.00\nTAX 2.10\nTOTAL $37.10');
  assert.deepEqual(r, { amount: 37.1, date: '2026-12-02', gallons: 10.25, vendor: 'CHEVRON', kind: 'fuel' });
  const s = readReceipt('Midas Auto Service\nNov 3, 2026\nBrake pads 189.00\nLabor 120.00\nTax 15.12\nAmount Due 324.12');
  assert.equal(s.amount, 324.12); assert.equal(s.date, '2026-11-03'); assert.equal(s.kind, 'Service');
  assert.deepEqual(readReceipt(''), { amount: null, date: null, gallons: null, vendor: '', kind: 'Other' });
});
