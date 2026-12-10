// Events (web/apps/events/): the sites, reading Ticketmaster's and SeatGeek's answers, one event from both, prices
// compared all-in, your teams' next games.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SITES, tmUrl, sgUrl, tmEvents, sgEvents, merge, best, compare, allIn, alike, searchWords, teamGames } from '../web/apps/events/events-core.js';

const TM = { _embedded: { events: [{ id: 'A1', name: 'Taylor Swift | The Eras Tour', url: 'https://www.ticketmaster.com/event/A1', dates: { start: { localDate: '2027-06-03', localTime: '19:00:00', dateTime: '2027-06-04T01:00:00Z' } }, priceRanges: [{ type: 'standard', currency: 'USD', min: 89.5, max: 449.5 }], images: [{ ratio: '16_9', width: 640, url: 'https://s1.ticketm.net/a.jpg' }, { ratio: '3_2', width: 1024, url: 'https://s1.ticketm.net/b.jpg' }], classifications: [{ segment: { name: 'Music' } }], sales: { public: { startDateTime: '2027-01-10T15:00:00Z' } }, _embedded: { venues: [{ name: 'Empower Field at Mile High', city: { name: 'Denver' }, state: { stateCode: 'CO' } }] } },
  { id: 'B2', name: 'Denver Nuggets vs. Los Angeles Lakers', url: 'https://www.ticketmaster.com/event/B2', dates: { start: { localDate: '2027-01-15', localTime: '19:30:00' } }, classifications: [{ segment: { name: 'Sports' } }], _embedded: { venues: [{ name: 'Ball Arena', city: { name: 'Denver' }, state: { stateCode: 'CO' } }] } }] } };
const SG = { events: [{ id: 9, title: 'Taylor Swift', datetime_local: '2027-06-03T19:00:00', datetime_utc: '2027-06-04T01:00:00', url: 'https://seatgeek.com/taylor-swift-tickets/9', type: 'concert', venue: { name: 'Empower Field at Mile High', city: 'Denver', state: 'CO' }, stats: { lowest_price: 120, highest_price: 2400, average_price: 410, listing_count: 1832 }, performers: [{ image: 'https://seatgeek.com/images/p.jpg' }] },
  { id: 10, title: 'Lakers at Nuggets', datetime_local: '2027-01-15T19:30:00', url: 'https://seatgeek.com/x/10', type: 'nba', taxonomies: [{ name: 'sports' }], venue: { name: 'Ball Arena', city: 'Denver', state: 'CO' }, stats: { lowest_price: 61, listing_count: 900 }, performers: [] },
  { id: 11, title: 'Comedy Night', datetime_local: '2027-02-01T20:00:00', url: 'https://seatgeek.com/x/11', type: 'comedy', venue: { name: 'Comedy Works', city: 'Denver', state: 'CO' }, stats: { lowest_price: null }, performers: [] }] };

test('the sites: six, each with a search link and whether its prices include fees', () => {
  assert.deepEqual(SITES.map((s) => s.id), ['ticketmaster', 'seatgeek', 'stubhub', 'vividseats', 'tickpick', 'gametime']);
  for (const s of SITES) assert.match(s.search('Taylor Swift Denver'), /^https:\/\/[^ ]+Taylor(%20|\+)Swift/);
  assert.deepEqual(SITES.filter((s) => s.prices === 'all-in').map((s) => s.id), ['tickpick', 'gametime']);
});

test('API links: your key, the words, city, kind and from today', () => {
  const t = new URL(tmUrl({ key: 'K', q: 'nuggets', city: 'Denver', category: 'sports', from: '2026-12-07' }));
  assert.deepEqual([t.hostname, t.searchParams.get('apikey'), t.searchParams.get('keyword'), t.searchParams.get('city'), t.searchParams.get('classificationName'), t.searchParams.get('startDateTime')], ['app.ticketmaster.com', 'K', 'nuggets', 'Denver', 'Sports', '2026-12-07T00:00:00Z']);
  const s = new URL(sgUrl({ key: 'C', q: 'nuggets', city: 'Denver', category: 'music', from: '2026-12-07' }));
  assert.deepEqual([s.hostname, s.searchParams.get('client_id'), s.searchParams.get('q'), s.searchParams.get('venue.city'), s.searchParams.get('taxonomies.name')], ['api.seatgeek.com', 'C', 'nuggets', 'Denver', 'concert']);
});

test('answers read into one shape', () => {
  const [t] = tmEvents(TM);
  assert.deepEqual([t.name, t.date, t.time, t.venue, t.city, t.min, t.max, t.category, t.image, t.onSale], ['Taylor Swift | The Eras Tour', '2027-06-03', '19:00', 'Empower Field at Mile High', 'Denver, CO', 89.5, 449.5, 'music', 'https://s1.ticketm.net/a.jpg', '2027-01-10T15:00:00Z']);
  assert.equal(tmEvents(TM)[1].min, null, 'no price range: null');
  const s = sgEvents(SG);
  assert.deepEqual([s[0].min, s[0].avg, s[0].count, s[0].category, s[1].category, s[2].category, s[2].min], [120, 410, 1832, 'music', 'sports', 'comedy', null]);
  assert.deepEqual(tmEvents({}), []); assert.deepEqual(sgEvents(null), []);
});

test('the same event from both sites put together, the cheapest first; different events kept apart', () => {
  assert.ok(alike('Taylor Swift | The Eras Tour', 'Taylor Swift') >= 0.6); assert.ok(alike('Denver Nuggets vs. Los Angeles Lakers', 'Lakers at Nuggets') >= 0.34);
  const m = merge([tmEvents(TM), sgEvents(SG)]);
  assert.deepEqual(m.map((g) => [g.date, g.offers.map((o) => o.site)]), [['2027-01-15', ['seatgeek', 'ticketmaster']], ['2027-02-01', ['seatgeek']], ['2027-06-03', ['ticketmaster', 'seatgeek']]]);
  assert.deepEqual(best(m[2]), { site: 'ticketmaster', price: 89.5 }); assert.deepEqual(best(m[0]), { site: 'seatgeek', price: 61 }); assert.equal(best(m[1]), null);
  assert.equal(searchWords(m[2]), 'Taylor Swift | The Eras Tour Denver 2027-06-03');
});

test('prices compared all-in: fees added where a site adds them, yours as you saw them, cheapest first', () => {
  assert.equal(allIn({ price: 100, feePct: 25 }, 'stubhub'), 125); assert.equal(allIn({ price: 100, feePct: 25 }, 'tickpick'), 100, 'all-in already'); assert.equal(allIn({ price: 0 }, 'stubhub'), null);
  const g = merge([tmEvents(TM), sgEvents(SG)])[2];
  const rows = compare(g, { tickpick: { price: 130 }, stubhub: { price: 95, allIn: true } }, { qty: 2, feePct: 25 });
  assert.deepEqual(rows.map((r) => [r.site, r.each, r.total, r.mine]), [['stubhub', 95, 190, true], ['ticketmaster', 111.88, 223.76, false], ['tickpick', 130, 260, true], ['seatgeek', 150, 300, false]]);
  assert.match(rows[1].how, /from \$89\.5 \+ 25% fees/);
});

test('your teams\' next games, from what Sports last loaded (not other teams\' TV games, not past ones)', () => {
  const now = Date.parse('2027-01-10T12:00:00Z');
  const cache = { 'nba:den': { games: [{ id: 'g1', date: '2027-01-15T02:30:00Z', state: 'pre', home: { name: 'Denver Nuggets' }, away: { name: 'Los Angeles Lakers' } }, { id: 'g0', date: '2027-01-05T02:30:00Z', state: 'post', completed: true, home: { name: 'Denver Nuggets' }, away: { name: 'X' } }] }, 'prime:national': { games: [{ id: 'g9', date: '2027-01-12T02:00:00Z', state: 'pre', home: { name: 'A' }, away: { name: 'B' } }] } };
  const t = teamGames(cache, now);
  assert.deepEqual(t.map((x) => [x.name, x.league]), [['Los Angeles Lakers at Denver Nuggets', 'nba']]);
});
