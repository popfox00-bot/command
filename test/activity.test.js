// The activity log (web/lib/activity.js): what you did in each app, day by day, for Game of Life habits linked to apps.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { record, count, read, dayOf, LIST, choices, labelFor, KEY } = await import('../web/lib/activity-mod.js');
beforeEach(() => mem.clear());

test('record and count by day; minutes from time; days older than 400 are dropped', () => {
  const t = new Date(2026, 11, 7, 10).getTime();
  record('language:xp', 15, t); record('language:xp', 10, t); record('workouts:set', 1, t); record('ms:notes', 125_000, t);
  record('language:xp', 99, t - 86400000);
  assert.equal(count('language:xp', dayOf(t)), 25); assert.equal(count('language:xp', dayOf(t - 86400000)), 99);
  assert.equal(count('ms:notes', dayOf(t)), 2, 'whole minutes');
  assert.equal(count('nothing', dayOf(t)), 0);
  record('x', 0, t); record('', 1, t); assert.equal(Object.keys(read()[dayOf(t)]).length, 3, 'nothing for zero or no kind');
  record('old', 1, t - 500 * 86400000); record('new', 1, t);
  assert.ok(!Object.values(read()).some((d) => d.old), 'old days pruned'); assert.ok(JSON.parse(mem.get(KEY))[dayOf(t)].new);
});

test('a bad store reads as empty', () => { mem.set(KEY, 'not json'); assert.deepEqual(read(), {}); mem.set(KEY, '[1]'); assert.deepEqual(read(), {}); });

test('what a habit can link to: each app\'s actions, then opening and time in any app', () => {
  assert.equal(new Set(LIST.map((c) => c.kind)).size, LIST.length);
  for (const c of LIST) assert.ok(c.app && c.name && c.label && c.unit && c.target > 0 && c.points > 0, c.kind);
  const all = choices([{ id: 'notes', name: 'Notes' }]);
  assert.deepEqual(all.slice(-2).map((c) => c.kind), ['open:notes', 'ms:notes']);
  assert.equal(labelFor(all.at(-1), 20), 'Spend 20 minutes in Notes'); assert.equal(labelFor(all.at(-1), 1), 'Spend 1 minute in Notes');
  const budget = LIST.find((c) => c.kind === 'budget:entry');
  assert.equal(labelFor(budget, 1), 'Log 1 spending entry in Budget'); assert.equal(labelFor(budget, 3), 'Log 3 spending entries in Budget');
});

test('every app a goal names exists', async () => {
  const { APPS } = await import('../web/apps/index.js'); const ids = new Set(APPS.map((a) => a.id));
  for (const c of LIST) assert.ok(ids.has(c.app), c.app);
});
