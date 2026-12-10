// World (world-core.js, world-data.js): answers matched however they're written (case, accents, "St", "Rep of", the
// names a country goes by), the Trivia games and their sizes, a game played (found, again, "Niger" then
// "Nigeria", the clock, the end), high scores (more found first, then faster; ten kept), pins and their dates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { norm, matcher, game, GAMES, play, tapPlay, flagOf, LANDMARKS, US_STATES, clock, record, newPin, pinDate, loadWorld, GAME_MS, wiki } from '../web/apps/world/world-core.js';
import { COUNTRIES, TOP50, CITIES, US_CAPITALS } from '../web/apps/world/world-data.js';

test('the data: 197 countries with continents and capitals; the 50 most populous (20 with their cities); 50 state capitals', () => {
  assert.equal(COUNTRIES.length, 197); assert.equal(TOP50.length, 50); assert.equal(Object.keys(CITIES).length, 20); assert.equal(US_CAPITALS.length, 50);
  for (const iso of TOP50.slice(0, 20)) assert.ok(CITIES[iso]?.length >= 5 && CITIES[iso].length <= 15, iso);
  for (const c of COUNTRIES) assert.ok(['Africa', 'Asia', 'Europe', 'Oceania', 'North America', 'South America'].includes(c.continent), c.name);
  const topo = JSON.parse(readFileSync(new URL('../web/apps/world/geo/countries.json', import.meta.url)));
  const ids = new Set(topo.objects.countries.geometries.map((g) => g.id)); const missing = COUNTRIES.filter((c) => !ids.has(c.id)).map((c) => c.name);
  assert.deepEqual(missing.sort(), ['Kosovo', 'Tuvalu'], 'all but two on the map by id (Kosovo by name; Tuvalu too small: a dot)');
});

test('answers: any case, accents, punctuation, "St"/"Saint", "Rep of", "The", and other names', () => {
  assert.equal(norm('  Côte d’Ivoire '), 'cote divoire'); assert.equal(norm('St. Kitts & Nevis'), 'saint kitts and nevis'); assert.equal(norm('The Gambia'), 'gambia');
  const m = matcher(game('countries').items);
  const cases = { 'ivory coast': 'CI', "Côte d'Ivoire": 'CI', 'côte d’ivoire': 'CI', 'Rep of Congo': 'CG', 'republic of the congo': 'CG', drc: 'CD', 'Saint Kitts': 'KN', 'st kitts and nevis': 'KN', UAE: 'AE', uk: 'GB', 'great britain': 'GB', usa: 'US', 'united states of america': 'US', 'the bahamas': 'BS', czechia: 'CZ', 'czech republic': 'CZ', 'east timor': 'TL', burma: 'MM', swaziland: 'SZ', holland: 'NL', 'são tomé and príncipe': 'ST', 'sao tome': 'ST', vatican: 'VA', deutschland: 'DE', 'north macedonia': 'MK', macedonia: 'MK', 'bosnia': 'BA' };
  for (const [a, iso] of Object.entries(cases)) assert.equal(m(a), iso, a);
  for (const a of ['', 'atlantis', 'xyz', 'congo republic of something']) assert.equal(m(a), null, a);
});

test('the games: countries, US capitals, each continent\'s capitals', () => {
  assert.deepEqual(GAMES, ['countries', 'flags', 'find', 'us-states', 'us-capitals', 'europe-capitals', 'asia-capitals', 'africa-capitals', 'north-america-capitals', 'south-america-capitals', 'oceania-capitals', 'landmarks']);
  assert.equal(game('countries').items.length, 197); assert.equal(game('us-capitals').items.length, 50);
  const total = GAMES.filter((g) => g.endsWith('-capitals') && g !== 'us-capitals').reduce((n, id) => n + game(id).items.length, 0); assert.ok(total >= 190, `${total}`);
  const eu = matcher(game('europe-capitals').items); assert.equal(eu('kiev'), 'UA'); assert.equal(eu('Paris'), 'FR'); assert.equal(eu('reykjavík'), 'IS');
  const us = matcher(game('us-capitals').items); assert.equal(us('st paul'), 'MN'); assert.equal(us('Saint Paul'), 'MN'); assert.equal(us('honolulu'), 'HI');
  assert.equal(game('nope'), null);
});

test('a game: found, found again, "Niger" then "Nigeria", the clock, the end', () => {
  const t0 = 1_000_000; const p = play(game('countries'), t0);
  assert.equal(p.answer('france').item.label, 'France'); assert.ok(p.answer('France').again); assert.equal(p.answer('nowhere'), null);
  assert.equal(p.answer('niger').item.label, 'Niger'); assert.ok(p.answer('niger').again, 'typing on past "niger"…'); assert.equal(p.answer('nigeria').item.label, 'Nigeria', '…to "nigeria"');
  assert.equal(p.left(t0 + 60_000), GAME_MS - 60_000); assert.equal(p.left(t0 + GAME_MS + 5), 0); assert.equal(clock(GAME_MS), '15:00'); assert.equal(clock(61_000), '1:01'); assert.equal(clock(400), '0:01');
  assert.equal(p.done, false); const r = p.end(t0 + 90_000); assert.deepEqual(r, { score: 3, total: 197, ms: 90_000, at: t0 + 90_000 }); assert.equal(p.done, true);
});

test('high scores: more found first, then faster; ten kept per game', () => {
  let s = {}; let k;
  k = record(s, 'countries', { score: 10, ms: 500_000, at: 1 }); s = k.scores; assert.ok(k.isBest);
  k = record(s, 'countries', { score: 10, ms: 400_000, at: 2 }); s = k.scores; assert.ok(k.isBest, 'same score, faster');
  k = record(s, 'countries', { score: 9, ms: 100_000, at: 3 }); s = k.scores; assert.ok(!k.isBest);
  for (let i = 0; i < 12; i++) s = record(s, 'countries', { score: 1, ms: i, at: 10 + i }).scores;
  assert.equal(s.countries.length, 10); assert.deepEqual(s.countries.slice(0, 3).map((x) => x.at), [2, 1, 3]);
  assert.equal(record(s, 'us-capitals', { score: 1, ms: 1, at: 1 }).scores.countries.length, 10);
});

test('pins: named, dated the day added unless given a date; Wikipedia URLs', () => {
  const p = newPin({ name: '  ', lon: 1, lat: 2 }, Date.UTC(2025, 0, 2)); assert.equal(p.name, 'Pinned place'); assert.deepEqual(p.photos, []); assert.equal(pinDate(p), Date.UTC(2025, 0, 2));
  p.date = '2020-05-06'; assert.equal(new Date(pinDate(p)).getDate(), 6); assert.equal(new Date(pinDate(p)).getFullYear(), 2020);
  assert.deepEqual(loadWorld(null), { pins: [] }); assert.deepEqual(loadWorld({ pins: [p] }).pins, [p]);
  assert.match(wiki.summary('São Paulo'), /summary\/S%C3%A3o_Paulo$/); assert.match(wiki.search('Kano Nigeria'), /origin=\*/);
});

test('more games: US states, flags, find the country, landmarks', () => {
  assert.equal(Object.keys(US_STATES).length, 50); const st = matcher(game('us-states').items); assert.equal(st('new york'), 'NY'); assert.equal(st('MASSACHUSETTS'), 'MA'); assert.equal(st('virginia'), 'VA');
  assert.equal(flagOf('fr'), '🇫🇷'); assert.equal(game('flags').items.length, 197); assert.equal(game('flags').kind, 'flags');
  const ids = new Set(game('countries').items.map((i) => i.iso2));
  for (const [name, lon, lat, iso] of LANDMARKS) { assert.ok(ids.has(iso), `${name}: ${iso}`); assert.ok(Math.abs(lon) <= 180 && Math.abs(lat) <= 90, name); }
  assert.ok(LANDMARKS.length >= 60); assert.equal(new Set(LANDMARKS.map((l) => l[0])).size, LANDMARKS.length);
});

test('a tap game: one asked at a time; right moves on; three wrong shows it (missed) and moves on; skip; the end', () => {
  const g = { id: 't', items: [{ key: 'a', label: 'A', iso2: 'FR' }, { key: 'b', label: 'B', iso2: 'DE' }, { key: 'c', label: 'C', iso2: 'IT' }] };
  const p = tapPlay(g, 0, () => 0.9); const first = p.current; assert.ok(first);
  assert.deepEqual(p.guess(first.iso2), { right: true, item: first }); assert.equal(p.index, 1);
  const second = p.current; assert.equal(p.guess('XX').tries, 1); assert.equal(p.guess(null).tries, 2); const r = p.guess('XX'); assert.ok(r.revealed); assert.ok(p.missed.has(second.key));
  assert.equal(p.skip().key, p.missed.size === 2 ? [...p.missed][1] : null); assert.ok(p.done); assert.equal(p.guess('FR'), null);
  assert.deepEqual(p.end(60_000), { score: 1, total: 3, ms: 60_000, at: 60_000 });
});
