// Law School (lawschool-core.js, us-states.js): the map projection (checked against d3-geo's geoAlbersUsa), the states,
// schools and their results, Wikipedia's and Wikidata's answers read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project, newSchool, tally, statusOf, bestTitle, fromSummary, fromEntity, wikiUrls, disclosureSearch } from '../web/apps/lawschool/lawschool-core.js';
import { STATES, WIDTH, HEIGHT } from '../web/apps/lawschool/us-states.js';

test('the projection: the same places as d3-geo\'s geoAlbersUsa (scale 1300), Alaska and Hawaii in their insets', () => {
  // (Expected: geoAlbersUsa().scale(1300).translate([487.5, 305]), as us-atlas draws its states.)
  const want = { Denver: [-104.99, 39.74, 342.85, 273.87], Boston: [-71.06, 42.36, 908.66, 167.09], Miami: [-80.19, 25.76, 822.78, 572.57], Seattle: [-122.33, 47.61, 97.68, 46.25], Anchorage: [-149.9, 61.22, 112.28, 544.26], Honolulu: [-157.86, 21.31, 266.92, 549.12], 'New Haven': [-72.93, 41.31, 884.27, 198.17], Austin: [-97.74, 30.27, 463.98, 497.39] };
  for (const [name, [lon, lat, x, y]] of Object.entries(want)) { const [px, py] = project(lon, lat); assert.ok(Math.abs(px - x) < 0.01 && Math.abs(py - y) < 0.01, `${name}: ${px}, ${py}`); }
});

test('the states: 50 and DC, each a path with its box inside the map; a city inside its state\'s box', () => {
  assert.equal(STATES.length, 51); assert.deepEqual([WIDTH, HEIGHT], [975, 610]);
  for (const s of STATES) { assert.match(s.code, /^[A-Z]{2}$/); assert.match(s.d, /^M/); const [x0, y0, x1, y1] = s.box; assert.ok(x0 >= (s.code === 'AK' ? -60 : -1) && y0 >= -1 && x1 <= WIDTH + 1 && y1 <= HEIGHT + 1 && x1 > x0, s.code); } // (Alaska's Aleutians reach past the left edge, as us-atlas draws them.)
  const co = STATES.find((s) => s.code === 'CO'); const [x, y] = project(-104.99, 39.74); assert.ok(x > co.box[0] && x < co.box[2] && y > co.box[1] && y < co.box[3], 'Denver in Colorado');
});

test('schools: submitted to start, results counted; Wikipedia and Wikidata read (a law school\'s article first, its picture, place and website)', () => {
  const a = newSchool({ name: ' Yale Law School ', state: 'CT' }, 'a'); assert.equal(a.name, 'Yale Law School'); assert.equal(a.status, 'submitted'); assert.equal(statusOf('nope')[0], 'submitted');
  const b = { ...newSchool({ name: 'B', state: 'CO' }), status: 'admitted' };
  assert.deepEqual(tally([a, b]), { 'not-submitted': 0, submitted: 1, complete: 0, review: 0, interview: 0, waitlist: 0, admitted: 1, denied: 0, withdrawn: 0 });
  assert.equal(bestTitle({ query: { search: [{ title: 'Yale University' }, { title: 'Yale Law School' }] } }), 'Yale Law School'); assert.equal(bestTitle({}), null);
  const w = fromSummary({ title: 'Yale Law School', extract: 'The law school of Yale.', content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Yale_Law_School' } }, coordinates: { lat: 41.31, lon: -72.93 }, thumbnail: { source: 'https://upload.wikimedia.org/x.jpg' }, wikibase_item: 'Q1' });
  assert.deepEqual(w, { title: 'Yale Law School', extract: 'The law school of Yale.', url: 'https://en.wikipedia.org/wiki/Yale_Law_School', lon: -72.93, lat: 41.31, image: 'https://upload.wikimedia.org/x.jpg', qid: 'Q1' });
  assert.deepEqual(fromEntity({ entities: { Q1: { claims: { P856: [{ mainsnak: { datavalue: { value: 'https://law.yale.edu' } } }], P625: [{ mainsnak: { datavalue: { value: { latitude: 41.3, longitude: -72.9 } } } }] } } } }, 'Q1'), { website: 'https://law.yale.edu', lon: -72.9, lat: 41.3 });
  assert.match(wikiUrls.search('Yale law school'), /origin=\*/); assert.match(wikiUrls.summary('Yale Law School'), /page\/summary\/Yale_Law_School$/); assert.match(disclosureSearch('Yale Law School'), /509/);
});

test('ABA 509 numbers: the school found from its name, Wikipedia title and state; what you typed over them kept', async () => {
  const { abaMatch, statsFor } = await import('../web/apps/lawschool/lawschool-core.js');
  const { SCHOOLS, YEAR } = await import('../web/apps/lawschool/aba509.js');
  assert.equal(YEAR, 2025); assert.equal(SCHOOLS.length, 196);
  const m = (name, state, title = '') => abaMatch({ name, state, wiki: { title } }, SCHOOLS)?.id ?? null;
  assert.equal(m('DU Sturm Law', 'CO', 'Sturm College of Law'), 'denver'); assert.equal(m('CU Boulder', 'CO'), 'colorado');
  assert.equal(m('UCLA Law', 'CA'), 'california-los-angeles'); assert.equal(m('NYU Law', 'NY'), 'new-york-university');
  assert.equal(m('Michigan Law', 'MI'), 'michigan'); assert.equal(m('Michigan State Law', 'MI'), 'michigan-state-university');
  assert.equal(m('Penn Carey Law', 'PA', 'University of Pennsylvania Carey Law School'), 'pennsylvania'); assert.equal(m('Yale Law School', 'CT'), 'yale-university');
  assert.equal(m('Some Law School', 'ZZ'), null);
  assert.equal(abaMatch({ name: 'X', state: 'CO', aba: 'denver' }, SCHOOLS).id, 'denver'); assert.equal(abaMatch({ name: 'CU', state: 'CO', aba: 'none' }, SCHOOLS), null);
  const du = SCHOOLS.find((s) => s.id === 'denver');
  assert.deepEqual(statsFor({ stats: { lsat50: '161' } }, du), { accept: '41.33', lsat25: '156', lsat50: '161', lsat75: '162', gpa25: '3.36', gpa50: '3.66', gpa75: '3.8' });
  assert.deepEqual(statsFor({}, null), { accept: '', lsat25: '', lsat50: '', lsat75: '', gpa25: '', gpa50: '', gpa75: '' });
});
