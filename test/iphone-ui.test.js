// iPhone touches: badges (lib/badges.js), quick actions (lib/quick-actions.js), Spotlight (lib/spotlight-core.js),
// the Live strip (lib/live-core.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countBadges, badgeText } from '../web/lib/badges.js';
import { QUICK } from '../web/lib/quick-actions.js';
import { search, score, calc, snippet, SETTINGS } from '../web/lib/spotlight-core.js';
import { activities, clock } from '../web/lib/live-core.js';
import { APPS } from '../web/apps/index.js';
import { ICONS } from '../web/lib/icons.js';
import { newBill } from '../web/apps/bills/bills-core.js';

const DAY = 86400000; const day = (t) => new Date(t).toLocaleDateString('en-CA');

test('badges: real counts from each app\'s own data; 99+', async () => {
  const now = Date.now();
  const data = {
    'cc.bills': { bills: [newBill({ name: 'Late', amount: 10, due: day(now - 2 * DAY) }), newBill({ name: 'Today', amount: 10, due: day(now) }), newBill({ name: 'Auto', amount: 10, due: day(now), autopay: true }), newBill({ name: 'Later', amount: 10, due: day(now + 9 * DAY) })] },
    'cc.plants': { plants: [{ id: 'p', name: 'Fern', every: 3, last: now - 10 * DAY }, { id: 'q', name: 'Cactus', every: 30, last: now - DAY }] },
    'cc.inventory': { items: [{ id: 'i', name: 'TV', warranty: day(now + 10 * DAY) }, { id: 'j', name: 'Sofa', warranty: day(now + 200 * DAY) }] },
    'cc.lawschool': { schools: [{ deadlines: [{ date: day(now + 3 * DAY) }, { date: day(now + 30 * DAY) }] }] },
  };
  const b = await countBadges(now, (k) => data[k] ?? null);
  assert.equal(b.get('bills'), 2, 'late and due today, not autopay'); assert.equal(b.get('inventory'), 1); assert.equal(b.get('lawschool'), 1);
  assert.equal(b.get('plants'), 1, 'only the one due'); assert.equal(b.has('garage'), false);
  assert.equal(badgeText(7), '7'); assert.equal(badgeText(150), '99+');
});

test('quick actions: for real apps, with real icons', () => {
  for (const [id, list] of Object.entries(QUICK)) { assert.ok(APPS.some((a) => a.id === id), id); for (const [label, ic, fn] of list) { assert.ok(label && ICONS[ic], `${id}: ${ic}`); assert.equal(typeof fn, 'function'); } }
});

test('Spotlight: ranked matches by kind; settings; snippets', () => {
  assert.equal(score('cal', 'Calendar'), 3); assert.equal(score('table', 'Crafting table'), 2); assert.equal(score('pump', 'Pool', 'pump room'), 1); assert.equal(score('xyz', 'Calendar'), 0);
  assert.equal(score('cafe', 'Café Rio'), 3, 'accents forgiven');
  const r = search('tv', { apps: [{ id: 'tradedesk', name: 'Trade Desk', note: 'x', href: '#/tradedesk' }], items: [{ id: 'i1', name: 'TV', brand: 'Sony', room: 'Living room' }], notes: [{ id: 'n1', title: 'Shopping', body: 'buy a TV mount' }], bills: [{ id: 'b1', name: 'Netflix', amount: 15, due: '2027-01-01', note: 'TV' }] });
  assert.deepEqual(r.map((x) => [x.kind, x.title]), [['Notes', 'Shopping'], ['Bills', 'Netflix'], ['Inventory', 'TV']]);
  assert.deepEqual(r.find((x) => x.kind === 'Inventory').go, { hash: '#/inventory', intent: { app: 'inventory', data: { action: 'open', id: 'i1' } } });
  assert.deepEqual(search('remind', {}).map((x) => x.go.hash), ['#/settings/reminders']);
  assert.equal(search('notes', { apps: [{ id: 'notes', name: 'Notes', note: 'Lists', href: '#/notes' }] })[0].kind, 'Apps');
  assert.equal(snippet('Remember to buy a new TV mount for the bedroom wall soon', 'tv'), 'Remember to buy a new TV mount for the bedroom wall soon');
  assert.equal(SETTINGS.length, 8);
});

test('Spotlight sums: numbers and operators only, nothing run', () => {
  assert.equal(calc('12*4 + 3'), 51); assert.equal(calc('12 × 4'), 48); assert.equal(calc('15% of 80'), 12); assert.equal(calc('200 * 15%'), 30);
  assert.equal(calc('2^10'), 1024); assert.equal(calc('(1+2)*3/4'), 2.25); assert.equal(calc('1,200 / 4'), 300); assert.equal(calc('-5+2'), -3);
  for (const bad of ['42', 'hello', 'alert(1)', '2+', '(1+2', '1/0', 'constructor']) assert.equal(calc(bad), null, bad);
});

test('Live strip: the timer (running and paused), stopwatch, a meter, your team\'s live game', () => {
  const now = 1e12; const store = { 'cc.clock.timer': { end: now + 65000, total: 300 }, 'cc.clock.stopwatch': { start: now - 3723000, before: 0 }, 'cc.parking.spot': { meterEnd: now + 5 * 60000 } };
  const a = activities((k) => store[k], now, [{ game: { id: 'g1', away: { abbr: 'LAL', score: 95 }, home: { abbr: 'DEN', score: 98 }, detail: 'Q4 2:31' }, live: true }, { game: { id: 'g2' }, live: false }]);
  assert.deepEqual(a.map((x) => [x.id, x.label, x.value, !!x.urgent]), [['timer', 'Timer', '1:05', false], ['stopwatch', 'Stopwatch', '1:02:03', false], ['meter', 'Meter', '5:00', true], ['game:g1', 'LAL 95 – DEN 98', 'Q4 2:31', false]]);
  assert.deepEqual(activities((k) => ({ 'cc.clock.timer': { left: 90000, total: 300 } })[k], now).map((x) => x.label), ['Timer paused']);
  assert.deepEqual(activities(() => null, now), []); assert.deepEqual(activities((k) => ({ 'cc.parking.spot': { meterEnd: now - 1 } })[k], now), [], 'a meter run out is gone');
  assert.equal(clock(59000), '0:59'); assert.equal(clock(3600000), '1:00:00');
});
