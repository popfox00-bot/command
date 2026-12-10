// App use (web/lib/usage.js): an open counts after 5 seconds of use; time counts only while the page is on screen and
// you've done something in the last 90 seconds; the most used apps first (opens and time counting the same).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
before(() => { globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) }; });

test('scores and order: opens and time each against the most; apps not used keep their order after the used ones', async () => {
  const { scores, byUse, usageList, timeText } = await import('../web/lib/usage.js');
  const data = { apps: { b: { opens: 10, ms: 60_000 }, c: { opens: 2, ms: 600_000 }, d: { opens: 5, ms: 0 } } };
  const s = scores(data); assert.equal(s.get('b'), 1.1); assert.equal(s.get('c'), 1.2); assert.equal(s.get('d'), 0.5);
  const apps = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  assert.deepEqual(byUse(apps, data).map((x) => x.id), ['c', 'b', 'd', 'a', 'e']);
  assert.deepEqual(byUse(apps, { apps: {} }).map((x) => x.id), ['a', 'b', 'c', 'd', 'e'], 'nothing counted: as they were');
  assert.deepEqual(usageList(data).map((u) => u.id), ['c', 'b', 'd']);
  assert.equal(timeText(40_000), '40 s'); assert.equal(timeText(12 * 60_000), '12 min'); assert.equal(timeText(125 * 60_000), '2 h 5 min');
});

test('counting: a quick look counts for nothing; 5 seconds of use is; idle time and time hidden don\'t count; a long gap isn\'t time', async () => {
  const { enterApp, readUsage, counting, IDLE_MS, _usage } = await import('../web/lib/usage.js'); _usage.stop();
  const second = () => { _usage.setLastTick(Date.now() - 1000); _usage.tick(); };
  enterApp('notes'); for (let i = 0; i < 3; i++) second(); enterApp(null);
  assert.equal(readUsage().apps.notes?.opens ?? 0, 0, 'three seconds: not an open'); assert.equal(readUsage().apps.notes?.ms ?? 0, 0, 'nor its seconds');
  enterApp('budget'); for (let i = 0; i < 6; i++) second();
  assert.equal(readUsage().apps.budget.opens, 1, 'five seconds in: an open');
  for (let i = 0; i < 10; i++) second(); assert.equal(readUsage().apps.budget.opens, 1, 'still one open');
  // Idle: no touch for over 90 seconds.
  _usage.setLastInput(Date.now() - IDLE_MS - 1); for (let i = 0; i < 5; i++) second(); _usage.flush();
  assert.equal(Math.round(readUsage().apps.budget.ms / 1000), 16, 'idle seconds not counted');
  // A long gap (the phone asleep): at most two seconds.
  _usage.setLastInput(Date.now()); _usage.setLastTick(Date.now() - 60_000); _usage.tick(); _usage.flush();
  assert.equal(Math.round(readUsage().apps.budget.ms / 1000), 18);
  assert.equal(counting(1000, true, 0), true); assert.equal(counting(IDLE_MS + 1, true, 0), false); assert.equal(counting(1000, false, 0), false, 'hidden');
  enterApp(null);
});
