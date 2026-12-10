// The desk's window and alarm (desk-sky.js, desk.js): the sun's height for a time and place, the sky's colours by it,
// the weather words read, and when the alarm rings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunElevation, skyColors, weatherOf } from '../web/lib/desk-sky.js';

test('the sun: high at noon in June, below the horizon at midnight; the sky by its height', () => {
  const noon = sunElevation(new Date('2026-06-21T19:00:00Z'), 39.74, -105.06); // (1 pm in Denver, daylight time)
  assert.ok(noon > 70 && noon < 75, `${noon}`);
  assert.ok(sunElevation(new Date('2026-06-21T07:00:00Z'), 39.74, -105.06) < -20); // (1 am)
  assert.ok(Math.abs(sunElevation(new Date('2026-12-21T19:00:00Z'), 39.74, -105.06) - 26.8) < 1.5); // (winter's noon)
  const [dayTop] = skyColors(40); const [nightTop] = skyColors(-30); const [greyTop] = skyColors(40, 1);
  const lum = (c) => c.match(/\d+/g).map(Number).reduce((a, b) => a + b, 0);
  assert.ok(lum(dayTop) > lum(nightTop)); const [r, g, b] = greyTop.match(/\d+/g).map(Number); assert.ok(Math.abs(r - b) < Math.abs(Number(dayTop.match(/\d+/g)[0]) - Number(dayTop.match(/\d+/g)[2])), 'cloud greys it');
});

test('weather words read for the window', () => {
  assert.deepEqual(weatherOf('Sunny'), { cloud: 0, rain: false, snow: false, storm: false, fog: false });
  assert.equal(weatherOf('Partly Cloudy').cloud, 0.45); assert.equal(weatherOf('Mostly Cloudy').cloud, 0.7);
  assert.ok(weatherOf('Rain Showers Likely').rain); assert.ok(weatherOf('Light Snow').snow); assert.ok(weatherOf('Chance Thunderstorms').storm); assert.ok(weatherOf('Patchy Fog').fog);
  // (Fog beside "Sunny" still greys the sky and veils the sun.)
  const f = weatherOf('Sunny and Patchy Fog'); assert.ok(f.fog); assert.ok(f.cloud >= 0.55);
});

test('merging monitors with their boxes: the first ticked keeps its app; ticked again, separated; the third merged in too', async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const { mergeStep } = await import('../web/lib/desk.js');
  let s = { span: null, owner: null, pending: null };
  s = mergeStep(s, 1); assert.deepEqual(s, { span: null, owner: null, pending: 1 }, 'the middle one waits');
  s = mergeStep(s, 2); assert.deepEqual(s, { span: [1, 2], owner: 1, pending: null }, 'middle + right, the middle\'s app');
  s = mergeStep(s, 0); assert.equal(s.pending, 0, 'the third waits');
  s = mergeStep(s, 1); assert.deepEqual(s, { span: [0, 2], owner: 0, pending: null }, 'all three, the third\'s app (ticked first)');
  s = mergeStep(s, 0); assert.deepEqual(s, { span: null, owner: null, pending: null }, 'unticked: separated');
  // (Left then right: all three, the left's app; a box ticked twice: nothing.)
  assert.deepEqual(mergeStep(mergeStep({ span: null, owner: null, pending: null }, 2), 0), { span: [0, 2], owner: 2, pending: null });
  assert.deepEqual(mergeStep({ span: null, owner: null, pending: 1 }, 1), { span: null, owner: null, pending: null });
});

test('the desk\'s own apps belong to its objects (each opens on the monitor nearest it)', async () => {
  const { objectOf, DESK_APPS } = await import('../web/lib/desk.js');
  assert.equal(objectOf('garage'), 'keys'); assert.equal(objectOf('calculator'), 'calc'); assert.equal(objectOf('clock'), 'clock');
  assert.equal(objectOf('updates', '#/updates/weather'), 'window'); assert.equal(objectOf('updates', '#/updates/sports/g1'), 'phone'); assert.equal(objectOf('updates', '#/updates'), 'cal');
  assert.equal(objectOf('notes'), ''); assert.ok(!('packages' in DESK_APPS));
});

test('the window shows the fog the forecast opens with, though the hour says Sunny', async () => {
  const { weatherSummary } = await import('../web/lib/home-extras.js');
  const n = Date.now(); const h = 3600e3; const iso = (x) => new Date(x).toISOString();
  const day = (short) => weatherSummary({ hourly: [{ start: iso(n - h), end: iso(n + h), short: 'Sunny', tempF: 50 }], daily: [{ start: iso(n - 2 * h), end: iso(n + 5 * h), isDaytime: true, short }] }, { name: 'X' });
  assert.equal(day('Patchy Fog then Sunny').fog, true); assert.equal(day('Sunny then Patchy Fog').fog, false); assert.equal(day('Sunny').fog, false);
});

test('the phone: a game still live after midnight keeps its TV channel', async () => {
  const { phoneLines } = await import('../web/lib/desk.js');
  const r = phoneLines({ today: [], next: { live: true, game: { id: 'g', date: new Date(Date.now() - 3 * 3600e3).toISOString(), detail: 'Q4 2:00', tv: 'ESPN', away: { abbr: 'KC' }, home: { abbr: 'DEN' } } } });
  assert.equal(r.head, 'Live'); assert.equal(r.lines[0].when, '🔴 Q4 2:00 · 📺 ESPN');
});
