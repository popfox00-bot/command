// Bills (web/apps/bills/) and Inventory (web/apps/inventory/): due dates, totals, autopay, Budget's entries, reminders;
// finding things, worth, warranties, CSV.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDue, newBill, perMonth, perYear, totals, status, pay, catchUp, upcoming, billReminders, dayKey, freqName } from '../web/apps/bills/bills-core.js';
import { allEntries, monthSummary, emptyBudget, billsEntries } from '../web/apps/budget/budget-core.js';
import { remindersFrom, DEFAULTS } from '../web/lib/reminders.js';
import { newItem, worth, find, totals as invTotals, warrantyOf, plusMonths, toCSV, warrantyReminders, kindOf } from '../web/apps/inventory/inventory-core.js';

const at = (y, m, d) => new Date(y, m - 1, d, 10).getTime();

test('due dates: weeks, months that keep their day (the 31st), quarters, years; once has no next', () => {
  assert.equal(nextDue('2027-01-31', 'month'), '2027-02-28');
  assert.equal(nextDue('2027-02-28', 'month', 31), '2027-03-31', 'back to the 31st');
  assert.equal(nextDue('2028-01-31', 'month'), '2028-02-29', 'a leap year');
  assert.equal(nextDue('2026-12-30', 'week'), '2027-01-06'); assert.equal(nextDue('2026-12-30', '2weeks'), '2027-01-13');
  assert.equal(nextDue('2026-11-15', 'quarter'), '2027-02-15'); assert.equal(nextDue('2026-08-31', 'half'), '2027-02-28'); assert.equal(nextDue('2026-12-07', 'year'), '2027-12-07');
  assert.equal(nextDue('2026-12-07', 'once'), null); assert.equal(freqName('quarter'), 'Every 3 months');
});

test('what they cost: a month and a year, bills and subscriptions apart, stopped ones left out', () => {
  const rent = newBill({ name: 'Rent', amount: 1500, freq: 'month' }); const netflix = newBill({ name: 'Netflix', kind: 'sub', amount: 15.49, freq: 'month', cat: 'fun' });
  const prime = newBill({ name: 'Prime', kind: 'sub', amount: 139, freq: 'year', cat: 'fun' }); const gym = newBill({ name: 'Gym', kind: 'sub', amount: 10, freq: 'week' }); gym.active = false;
  assert.equal(perMonth(prime), 11.58); assert.equal(perYear(netflix), 185.88); assert.equal(perMonth(gym), 43.33);
  const t = totals([rent, netflix, prime, gym]);
  assert.deepEqual([t.month, t.year, t.billsMonth, t.subsMonth], [1527.07, 18324.88, 1500, 27.07]);
  assert.equal(t.byCat.get('fun'), 27.07);
});

test('status, paying, and autopay catching up on its due dates', () => {
  const now = at(2026, 12, 7);
  const b = newBill({ name: 'Phone', amount: 60, due: '2026-12-05' });
  assert.deepEqual([status(b, now).kind, status(b, now).text], ['late', '2 days late']);
  b.due = '2026-12-07'; assert.equal(status(b, now).text, 'Due today'); b.due = '2026-12-10'; assert.deepEqual([status(b, now).kind, status(b, now).text], ['soon', 'Due in 3 days']);
  b.due = '2026-12-30'; b.day = 30; assert.equal(status(b, now).kind, 'later');
  pay(b, { at: now, amount: 62.5 }); assert.equal(b.due, '2027-01-30'); assert.deepEqual([b.paid[0].amount, b.paid[0].due], [62.5, '2026-12-30']);
  const once = newBill({ name: 'Fee', freq: 'once', amount: 20 }); pay(once); assert.equal(once.active, false); assert.equal(status(once).text, 'Paid');
  const auto = newBill({ name: 'Insurance', amount: 100, freq: 'month', due: '2026-10-15', autopay: true });
  assert.equal(catchUp([auto, b], now), 2); assert.equal(auto.due, '2026-12-15'); assert.deepEqual(auto.paid.map((p) => p.due), ['2026-11-15', '2026-10-15']);
  assert.ok(auto.paid.every((p) => p.auto)); assert.equal(dayKey(auto.paid[0].at), '2026-11-15', 'paid on its due date');
});

test('coming up: repeats inside the window, soonest first', () => {
  const now = at(2026, 12, 7);
  const w = newBill({ name: 'Cleaner', amount: 40, freq: 'week', due: '2026-12-08' }); const m = newBill({ name: 'Rent', amount: 1500, due: '2026-12-31' });
  const up = upcoming([w, m], now, 30);
  assert.deepEqual(up.map((u) => `${u.bill.name} ${u.due}`), ['Cleaner 2026-12-08', 'Cleaner 2026-12-15', 'Cleaner 2026-12-22', 'Cleaner 2026-12-29', 'Rent 2026-12-31', 'Cleaner 2027-01-05']);
});

test('Budget counts Bills\' payments under each one\'s category (switch on by default)', () => {
  const b = newBill({ name: 'Electric', icon: '💡', amount: 80 }); pay(b, { at: at(2026, 12, 3), amount: 82 }); pay(b, { at: at(2026, 12, 4), amount: 0 });
  const bills = { bills: [b] }; const budget = emptyBudget();
  assert.deepEqual(billsEntries(bills).map((e) => [e.amount, e.cat, e.note, e.bills]), [[82, 'bills', '💡 Electric', true]]);
  assert.equal(monthSummary(budget, '2026-12', null, bills).byCat.find((c) => c.id === 'bills').spent, 82);
  budget.bills = false; assert.equal(allEntries(budget, null, bills).length, 0);
});

test('reminders: ahead and on the day (not for autopay), free trials; Settings switches', () => {
  assert.ok(DEFAULTS.bills && DEFAULTS.inventory);
  const b = newBill({ name: 'Water', amount: 30, due: '2026-12-20', remind: 3 }); const a = newBill({ name: 'Car', amount: 300, due: '2026-12-20', autopay: true, remind: 1 });
  const s = newBill({ name: 'Streamy', kind: 'sub', amount: 9.99, due: '2027-01-10', trial: '2027-01-09', remind: 0 });
  const r = billReminders({ bills: [b, a, s] });
  assert.deepEqual(r.map((x) => x.title), ['🧾 Water is due in 3 days', '🧾 Water is due today', '🧾 Car autopays in 1 day', '🧾 Streamy is due today', '🧾 Streamy\'s free trial ends in 2 days']);
  assert.equal(dayKey(r[0].at), '2026-12-17'); assert.equal(new Date(r[0].at).getHours(), 9); assert.equal(dayKey(r[4].at), '2027-01-07');
  const store = { 'cc.bills': { bills: [b] }, 'cc.inventory': { items: [{ ...newItem({ name: 'Laptop' }), warranty: '2027-03-01' }] } };
  const all = remindersFrom({ get: (k) => store[k], prefs: { ...DEFAULTS, on: true }, billReminders, warrantyReminders });
  assert.ok(all.some((x) => x.id.startsWith('bills:')) && all.some((x) => x.id.startsWith('inventory:')));
  assert.ok(!remindersFrom({ get: (k) => store[k], prefs: { ...DEFAULTS, bills: false, inventory: false }, billReminders, warrantyReminders }).some((x) => /^(bills|inventory):/.test(x.id)));
});

test('Inventory: worth, finding by any word, totals by room and kind', () => {
  const tv = newItem({ name: 'TV', room: 'Living room', kind: 'electronics', value: 800, brand: 'Sony', model: 'Bravia 55', serial: 'SN123' });
  const chairs = newItem({ name: 'Dining chair', room: 'Dining room', kind: 'furniture', value: 120, qty: 4 }); const ring = newItem({ name: 'Ring', room: 'Bedroom', kind: 'jewelry', value: 2000 });
  assert.equal(worth(chairs), 480);
  assert.deepEqual(find([tv, chairs, ring], 'sony').map((i) => i.name), ['TV']); assert.deepEqual(find([tv, chairs, ring], 'sn123').length, 1);
  assert.deepEqual(find([tv, chairs, ring], 'furniture dining').map((i) => i.name), ['Dining chair']); assert.equal(find([tv, ring], '').length, 2);
  const t = invTotals([tv, chairs, ring]); assert.deepEqual([t.total, t.count], [3280, 6]);
  assert.deepEqual(t.byRoom.map(([r, w, c]) => `${r} ${w} ${c}`), ['Bedroom 2000 1', 'Living room 800 1', 'Dining room 480 4']);
  assert.equal(kindOf('nope').name, 'Other');
});

test('Inventory: warranties and months from purchase; CSV for an insurer', () => {
  const now = at(2026, 12, 7);
  assert.equal(plusMonths('2026-01-31', 1), '2026-02-28'); assert.equal(plusMonths('2025-12-07', 24), '2027-12-07'); assert.equal(plusMonths('', 12), '');
  const w = (d) => warrantyOf({ warranty: d }, now);
  assert.deepEqual([w('2026-12-20').kind, w('2026-12-20').text], ['ending', 'Warranty ends in 13 days']);
  assert.equal(w('2027-06-01').kind, 'on'); assert.equal(w('2026-11-01').kind, 'over'); assert.equal(warrantyOf({}, now).kind, 'none');
  const csv = toCSV([newItem({ name: 'Couch, grey', value: 900, note: 'He said "comfy"' })]).split('\r\n');
  assert.equal(csv[0].split(',')[0], 'Name'); assert.ok(csv[1].startsWith('"Couch, grey",Living room,Other')); assert.ok(csv[1].endsWith('"He said ""comfy"""'));
  const r = warrantyReminders({ items: [{ ...newItem({ name: 'Fridge', store: 'Home Depot' }), warranty: '2027-02-10' }] });
  assert.deepEqual(r.map((x) => [x.title, dayKey(x.at)]), [['📦 Fridge: warranty ends in a month', '2027-01-11'], ['📦 Fridge: warranty ends in a week', '2027-02-03']]);
});
