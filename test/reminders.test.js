// Reminders (lib/reminders.js): from Garage (one per vehicle for what's overdue or coming up; ahead of a date),
// Law School deadlines (ahead and on the day), the Clock timer; which are due now (not shown yet, not long ago).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remindersFrom, dueNow, DEFAULTS } from '../web/lib/reminders.js';
import { scheduleOf, newVehicle } from '../web/apps/garage/garage-core.js';

const NOW = Date.parse('2026-12-01T10:00:00');
const prefs = { ...DEFAULTS, on: true, ahead: 7 };

test('Garage: one reminder per vehicle with its overdue and coming-up jobs; again only when that changes', () => {
  const v = newVehicle({ year: 2015, make: 'Honda', model: 'Civic', miles: 50000 }, 'v1');
  const get = (k) => (k === 'cc.garage' ? { vehicles: [v] } : null);
  const r = remindersFrom({ get, now: NOW, prefs, scheduleOf });
  const g = r.filter((x) => x.id.startsWith('garage:v1:') && !x.id.endsWith(':date'));
  assert.equal(g.length, 1); assert.match(g[0].title, /overdue: 2015 Honda Civic/); assert.equal(g[0].url, '#/garage');
  assert.equal(remindersFrom({ get, now: NOW, prefs, scheduleOf })[0].id, r[0].id, 'the same id while nothing changes');
  v.schedule[0].last = { miles: 50000, at: NOW };
  const after = remindersFrom({ get, now: NOW, prefs, scheduleOf }).find((x) => !x.id.endsWith(':date'));
  assert.notEqual(after?.id, g[0].id, 'a job done: a new reminder (if any are left)');
  assert.equal(remindersFrom({ get, now: NOW, prefs: { ...prefs, garage: false }, scheduleOf }).length, 0);
});

test('Law School deadlines: a week ahead and on the day; the Clock timer when it ends', () => {
  const get = (k) => (k === 'cc.lawschool' ? { schools: [{ id: 's1', name: 'Yale Law School', deadlines: [{ id: 'd1', label: 'Seat deposit', date: '2026-12-10' }] }] } : k === 'cc.clock.timer' ? { end: NOW + 60000, total: 60 } : null);
  const r = remindersFrom({ get, now: NOW, prefs, scheduleOf });
  const law = r.filter((x) => x.id.startsWith('law:'));
  assert.deepEqual(law.map((x) => x.title), ['⚖️ Seat deposit: Yale Law School', '⚖️ Seat deposit today: Yale Law School']);
  assert.equal(law[0].at, Date.parse('2026-12-10T09:00:00') - 7 * 86400000);
  const t = r.find((x) => x.id.startsWith('clock:')); assert.equal(t.at, NOW + 60000); assert.equal(t.title, '⏲️ Time\'s up');
  // Due now: only what's come, and not shown already.
  assert.deepEqual(dueNow(r, {}, NOW).map((x) => x.id), []);
  assert.deepEqual(dueNow(r, {}, NOW + 61000).map((x) => x.id), [t.id]);
  assert.deepEqual(dueNow(r, { [t.id]: NOW }, NOW + 61000), []);
  assert.deepEqual(dueNow(r, {}, Date.parse('2026-12-03T10:00:00')).map((x) => x.id).sort(), [law[0].id, t.id].sort(), 'a week ahead of the 10th: the 3rd');
  assert.deepEqual(dueNow(r, {}, Date.parse('2027-02-01T10:00:00')), [], 'not from long ago');
});
