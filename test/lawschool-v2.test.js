// Law School, version 2 (lawschool-core.js): the upgrade from the first version (nothing lost, the old copy kept), the
// nine statuses (white text on each at 4.5:1), the dashboard (decisions, what's coming up, deposit deadlines) and the
// admitted schools compared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrate, needsMigration, loadTracker, KEY, BACKUP_KEY, SCHEMA, STATUSES, decisions, upcoming, depositOf, setDeposit, compare, tally } from '../web/apps/lawschool/lawschool-core.js';

const OLD = { schools: [
  { id: 's1', name: 'Yale Law School', state: 'CT', lon: -72.9, lat: 41.3, status: 'accepted', notes: 'visit in April', wiki: { title: 'Yale Law School', extract: 'x', url: 'u' }, website: 'https://law.yale.edu', image: 'data:image/jpeg;base64,AAA', stats: { accept: '5', lsat50: '175' }, aba: 'yale', deadlines: [{ id: 'd1', label: 'Seat deposit', date: '2027-04-15' }, { id: 'd2', label: 'Second deposit', date: '2027-06-01' }] },
  { id: 's2', name: 'CU Law', state: 'CO', status: 'pending', stats: {} },
  { id: 's3', name: 'Stanford Law School', state: 'CA', status: 'waitlist', stats: {} },
  { id: 's4', name: 'Somewhere', state: 'NY', status: 'denied', stats: {} },
  { id: 's5', name: 'Oddball', state: 'TX', status: 'mystery', stats: {} },
] };

test('the upgrade: every field kept, statuses renamed (accepted → admitted, pending → submitted), new fields empty, a FAFSA date added; running it again changes nothing', () => {
  assert.equal(needsMigration(OLD), true); assert.equal(needsMigration({ schemaVersion: SCHEMA, schools: [] }), false); assert.equal(needsMigration(null), false);
  const v2 = migrate(JSON.parse(JSON.stringify(OLD)));
  assert.equal(v2.schemaVersion, 2);
  assert.deepEqual(v2.schools.map((s) => s.status), ['admitted', 'submitted', 'waitlist', 'denied', 'submitted']);
  const y = v2.schools[0]; const o = OLD.schools[0];
  for (const k of Object.keys(o)) if (k !== 'status') assert.deepEqual(y[k], o[k], `${k} kept`);
  assert.deepEqual([y.decisionDate, y.scholarship, y.netCost, y.programNotes], ['', '', '', '']);
  assert.deepEqual(v2.schools[1].deadlines, [], 'a school with no deadlines gets an empty list');
  assert.equal(v2.keyDates.length, 1); assert.match(v2.keyDates[0].label, /FAFSA/); assert.equal(v2.keyDates[0].date, '2027-03-01');
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(v2))), v2, 'idempotent');
  // (Data from a device still on the old version, synced over a current one: its old statuses read right too.)
  assert.equal(migrate({ ...v2, schools: [{ ...y, status: 'accepted' }] }).schools[0].status, 'admitted');
  // (Key dates you removed stay removed.)
  assert.deepEqual(migrate({ ...v2, keyDates: [] }).keyDates, []);
  assert.deepEqual(migrate(null), { schemaVersion: 2, schools: [], keyDates: migrate(null).keyDates });
});

test('loading old data: the first version kept once under its own key, the upgrade written back; later loads don\'t touch that copy', () => {
  const m = new Map([[KEY, JSON.stringify(OLD)]]);
  const store = { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v), json: (k, d) => { try { return JSON.parse(m.get(k)) ?? d; } catch { return d; } } };
  const d = loadTracker(store);
  assert.equal(d.schools.length, 5); assert.deepEqual(JSON.parse(m.get(BACKUP_KEY)), OLD, 'the old copy, exactly');
  assert.equal(JSON.parse(m.get(KEY)).schemaVersion, 2, 'written back upgraded');
  m.set(KEY, JSON.stringify({ schools: [] })); loadTracker(store); assert.deepEqual(JSON.parse(m.get(BACKUP_KEY)), OLD, 'the first backup never overwritten');
});

test('statuses: nine, each with its own glyph, white text on each colour at 4.5:1 or more', () => {
  assert.equal(STATUSES.length, 9); assert.equal(new Set(STATUSES.map((s) => s[3])).size, 9, 'distinct glyphs');
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  for (const [id, , color] of STATUSES) { const r = 1.05 / (lum(color) + 0.05); assert.ok(r >= 4.5, `${id}: ${r.toFixed(2)}`); }
});

test('the dashboard: decisions in and still out; what\'s coming up from today (schools\' deadlines and key dates, not a denied school\'s); the deposit deadline read and set', () => {
  const d = migrate(JSON.parse(JSON.stringify(OLD)));
  assert.deepEqual(decisions(d.schools), { received: 3, pending: 2 });
  assert.equal(tally(d.schools).admitted, 1);
  d.schools[3].deadlines = [{ id: 'x', label: 'Seat deposit', date: '2027-05-01' }];
  d.keyDates.push({ id: 'lsat', label: 'LSAT retake', date: '2027-01-09' });
  assert.deepEqual(upcoming(d, '2027-01-01').map((u) => `${u.date} ${u.label}${u.school ? ` (${u.school})` : ''}`), ['2027-01-09 LSAT retake', '2027-03-01 FAFSA (typical school priority date: check each school)', '2027-04-15 Seat deposit (Yale Law School)', '2027-06-01 Second deposit (Yale Law School)']);
  assert.deepEqual(upcoming(d, '2027-05-01').map((u) => u.date), ['2027-06-01'], 'past ones left out');
  const y = d.schools[0]; assert.equal(depositOf(y), '2027-04-15');
  setDeposit(y, '2027-04-20'); assert.equal(depositOf(y), '2027-04-20'); assert.equal(y.deadlines.filter((x) => x.label === 'Seat deposit').length, 1, 'the same deadline changed, not another added');
  const cu = d.schools[1]; setDeposit(cu, '2027-05-15'); assert.deepEqual(cu.deadlines.map((x) => [x.label, x.date]), [['Seat deposit', '2027-05-15']]);
  setDeposit(cu, ''); assert.deepEqual(cu.deadlines, []);
});

test('the admitted schools compared: biggest scholarship first, tuition from the ABA numbers, the place, your program notes', () => {
  const d = migrate(JSON.parse(JSON.stringify(OLD)));
  d.schools[1].status = 'admitted'; d.schools[1].scholarship = '$45,000'; d.schools[1].programNotes = 'Silicon Flatirons';
  d.schools[0].scholarship = '10000'; d.schools[0].netCost = '210,000';
  const rows = compare(d.schools, (s) => (s.id === 's2' ? { tuition: 40000, tuitionOut: 60000, city: 'Boulder' } : null));
  assert.deepEqual(rows.map((r) => [r.school.name, r.scholarship, r.netCost, r.place]), [['CU Law', 45000, null, 'Boulder, CO'], ['Yale Law School', 10000, 210000, 'CT']]);
  assert.deepEqual(rows[0].tuition, { in: 40000, out: 60000 }); assert.equal(rows[0].programNotes, 'Silicon Flatirons');
});
