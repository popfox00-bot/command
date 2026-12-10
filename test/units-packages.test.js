// Units (web/apps/units/units-core.js) and Suggest Improvements' Drive file (web/lib/suggestions.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, convertMoney, show, parseRates } from '../web/apps/units/units-core.js';
import { toMarkdown } from '../web/lib/suggestions.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('units: lengths, weights, volumes and the rest by their factors; temperature by its formulas', () => {
  near(convert('length', 1, 'mi', 'km'), 1.609344);
  near(convert('length', 12, 'in', 'ft'), 1);
  near(convert('weight', 1, 'kg', 'lb'), 2.20462262);
  near(convert('volume', 1, 'gal', 'cup'), 16);
  near(convert('temperature', 212, 'F', 'C'), 100);
  near(convert('temperature', 0, 'C', 'K'), 273.15);
  near(convert('temperature', -40, 'C', 'F'), -40);
  near(convert('speed', 60, 'mph', 'kph'), 96.56064);
  near(convert('data', 1, 'GiB', 'MB'), 1073.741824);
  assert.ok(Number.isNaN(convert('length', 1, 'mi', 'kg')), 'not the same kind');
  assert.ok(Number.isNaN(convert('length', 'x', 'mi', 'km')));
  assert.equal(show(1609.344), (1609.34).toLocaleString());
  assert.equal(show(NaN), '—');
});

test('units: currency by the day\'s rates (from either source), 2 decimals (yen none)', () => {
  const r = parseRates({ base: 'USD', date: '2026-11-18', rates: { EUR: 0.9, JPY: 150, GBP: 0.8, bad: 1, XXX: -1 } });
  assert.deepEqual(r, { base: 'USD', date: '2026-11-18', rates: { EUR: 0.9, JPY: 150, GBP: 0.8, USD: 1 } });
  near(convertMoney(10, 'USD', 'EUR', r.rates), 9);
  near(convertMoney(9, 'EUR', 'GBP', r.rates), 8);
  assert.equal(show(1500, 'JPY'), (1500).toLocaleString(undefined, { maximumFractionDigits: 0 }));
  assert.equal(parseRates({ base_code: 'USD', time_last_update_utc: 'Tue', rates: { EUR: 0.9 } }).rates.EUR, 0.9);
  assert.equal(parseRates({}), null);
  assert.ok(Number.isNaN(convertMoney(1, 'USD', 'ZZZ', r.rates)));
});



test('suggestions: Copy all lists each with its date and id, a line each (newlines kept as " / ")', () => {
  const md = toMarkdown([{ id: 's1', text: 'Dark mode\nfor Draw', at: Date.UTC(2026, 10, 18, 12) }], new Date(Date.UTC(2026, 10, 18, 13)));
  assert.match(md, /^# Command: suggested improvements/);
  assert.match(md, /- \[ \] 2026-11-18 \(s1\): Dark mode \/ for Draw/);
  assert.match(toMarkdown([], new Date()), /\(none\)/);
});
