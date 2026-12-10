// Builds the World app's data (web/apps/world/): the countries' borders (world-atlas 50m, simplified, TopoJSON), the
// US states and counties (us-atlas, lon/lat, simplified; counties loaded only when zoomed into a state), and
// world-data.js: each country's names (for Trivia's answers: every common, official and other spelling), capital and its
// place, continent; the 50 most populous countries' biggest cities; the US state capitals. From world-countries (ODbL),
// all-the-cities (GeoNames, CC BY 4.0), world-atlas and us-atlas (with topojson-client, -server and -simplify) (Natural Earth and the US Census Bureau: public domain).
// `node scripts/build-world-data.mjs <node_modules with those packages>`; the output is committed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const NM = process.argv[2]; const req = createRequire(join(NM, 'x.js'));
const { presimplify, simplify } = req('topojson-simplify'); const countries = req('world-countries'); const cities = req('all-the-cities');
const OUT = new URL('../web/apps/world/', import.meta.url);
// (A TopoJSON file simplified to keep `keep` of its points (the rest the least visible), then quantized (1e4).)
const { feature, quantize } = req('topojson-client'); const { topology } = req('topojson-server'); const { quantile } = req('topojson-simplify');
const topo = (file, keep, objects) => {
  const src = JSON.parse(readFileSync(join(NM, file))); const name = objects[0];
  let t = presimplify(topology({ [name]: feature(src, src.objects[name]) })); t = simplify(t, quantile(t, 1 - keep));
  t.arcs = t.arcs.map((arc) => arc.map((p) => [p[0], p[1]])); return quantize(t, 1e4);
};
const write = (name, data) => { const s = JSON.stringify(data); writeFileSync(new URL(name, OUT), s); console.log(name, (s.length / 1024).toFixed(0), 'KB'); };
write('geo/countries.json', topo('world-atlas/countries-50m.json', 0.35, ['countries']));
write('geo/us-states.json', topo('us-atlas/states-10m.json', 0.25, ['states']));
write('lazy/us-counties.json', topo('us-atlas/counties-10m.json', 0.2, ['counties']));

// ---- countries: names, capital, continent ----
const EXTRA = { GB: ['uk', 'great britain', 'britain', 'england'], US: ['usa', 'us', 'america', 'united states of america'], AE: ['uae', 'emirates'], CD: ['drc', 'dr congo', 'drc congo', 'congo kinshasa', 'democratic republic of congo', 'dem rep congo', 'zaire'], CG: ['rep of congo', 'republic of congo', 'congo brazzaville', 'congo republic', 'congo'], CI: ['ivory coast'], CZ: ['czech republic', 'czechia'], MM: ['burma'], TL: ['east timor'], SZ: ['swaziland', 'eswatini'], NL: ['holland', 'the netherlands'], VA: ['vatican', 'holy see', 'vatican city'], KN: ['saint kitts', 'st kitts', 'st kitts and nevis', 'saint kitts and nevis'], LC: ['st lucia', 'saint lucia'], VC: ['st vincent', 'saint vincent', 'st vincent and the grenadines'], KP: ['north korea', 'dprk'], KR: ['south korea', 'korea'], CF: ['car', 'central african rep'], BA: ['bosnia', 'bosnia herzegovina'], MK: ['macedonia', 'north macedonia'], CV: ['cape verde', 'cabo verde'], VN: ['viet nam'], LA: ['laos'], RU: ['russia'], IR: ['iran', 'persia'], SY: ['syria'], TZ: ['tanzania'], BO: ['bolivia'], VE: ['venezuela'], MD: ['moldova'], BN: ['brunei'], GM: ['gambia', 'the gambia'], BS: ['bahamas', 'the bahamas'], FM: ['micronesia'], TW: ['taiwan'], PS: ['palestine'], XK: ['kosovo'], DO: ['dominican republic', 'dr', 'dominican rep'], TR: ['turkey', 'turkiye'], ST: ['sao tome', 'sao tome and principe'], TT: ['trinidad', 'trinidad and tobago'], AG: ['antigua', 'antigua and barbuda'], GW: ['guinea bissau'], GQ: ['equatorial guinea'], PG: ['papua new guinea', 'png'], SB: ['solomon islands'], MH: ['marshall islands'], SA: ['saudi arabia', 'saudi'], ZA: ['south africa', 'rsa'], NZ: ['new zealand', 'nz'], PH: ['philippines'] };
const wanted = countries.filter((c) => c.independent || ['XK', 'TW', 'PS'].includes(c.cca2));
const cityBy = new Map(); for (const ct of cities) { if (!cityBy.has(ct.country)) cityBy.set(ct.country, []); cityBy.get(ct.country).push(ct); }
const continentOf = (c) => (c.region === 'Americas' ? (c.subregion === 'South America' ? 'South America' : 'North America') : c.region === 'Antarctic' ? 'Antarctica' : c.region);
const round = (v) => Math.round(v * 1000) / 1000;
const COUNTRIES = wanted.map((c) => {
  const cap = c.capital?.[0] ?? '';
  const pool = (cityBy.get(c.cca2) ?? []); const pplc = pool.filter((x) => x.featureCode === 'PPLC');
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const capCity = pplc.find((x) => norm(x.name) === norm(cap)) ?? pool.filter((x) => norm(x.name) === norm(cap)).sort((a, b) => b.population - a.population)[0] ?? pplc[0];
  const names = new Set([c.name.common, c.name.official, ...Object.values(c.name.native ?? {}).flatMap((n) => [n.common, n.official]), ...c.altSpellings.filter((a) => a.length > 3), ...(EXTRA[c.cca2] ?? [])]);
  return { id: c.ccn3 || null, iso2: c.cca2, name: c.name.common, names: [...names], capital: cap, cap: capCity ? [round(capCity.loc.coordinates[0]), round(capCity.loc.coordinates[1])] : null, continent: continentOf(c), latlng: c.latlng };
}).filter((c) => c.continent !== 'Antarctica').sort((a, b) => a.name.localeCompare(b.name));
// (The 50 most populous countries, in order (UN estimates, 2024); the first 20 with their 10 biggest cities.)
const TOP50 = ['IN', 'CN', 'US', 'ID', 'PK', 'NG', 'BR', 'BD', 'RU', 'ET', 'MX', 'JP', 'EG', 'PH', 'CD', 'VN', 'IR', 'TR', 'DE', 'TH', 'TZ', 'GB', 'FR', 'ZA', 'IT', 'KE', 'MM', 'CO', 'KR', 'SD', 'UG', 'ES', 'DZ', 'IQ', 'AR', 'AF', 'YE', 'CA', 'AO', 'UA', 'MA', 'PL', 'UZ', 'MY', 'MZ', 'GH', 'PE', 'SA', 'MG', 'CI'];
const CITIES = Object.fromEntries(TOP50.slice(0, 20).map((iso) => [iso, (cityBy.get(iso) ?? []).filter((x) => ['PPLC', 'PPLA', 'PPLA2', 'PPL', 'PPLA3'].includes(x.featureCode)).sort((a, b) => b.population - a.population).filter((x, i, a) => a.findIndex((y) => y.name === x.name) === i).slice(0, 10).map((x) => [x.name, round(x.loc.coordinates[0]), round(x.loc.coordinates[1]), x.population])]));
// ---- US state capitals ----
const STATE_CAPS = { AL: 'Montgomery', AK: 'Juneau', AZ: 'Phoenix', AR: 'Little Rock', CA: 'Sacramento', CO: 'Denver', CT: 'Hartford', DE: 'Dover', FL: 'Tallahassee', GA: 'Atlanta', HI: 'Honolulu', ID: 'Boise', IL: 'Springfield', IN: 'Indianapolis', IA: 'Des Moines', KS: 'Topeka', KY: 'Frankfort', LA: 'Baton Rouge', ME: 'Augusta', MD: 'Annapolis', MA: 'Boston', MI: 'Lansing', MN: 'Saint Paul', MS: 'Jackson', MO: 'Jefferson City', MT: 'Helena', NE: 'Lincoln', NV: 'Carson City', NH: 'Concord', NJ: 'Trenton', NM: 'Santa Fe', NY: 'Albany', NC: 'Raleigh', ND: 'Bismarck', OH: 'Columbus', OK: 'Oklahoma City', OR: 'Salem', PA: 'Harrisburg', RI: 'Providence', SC: 'Columbia', SD: 'Pierre', TN: 'Nashville', TX: 'Austin', UT: 'Salt Lake City', VT: 'Montpelier', VA: 'Richmond', WA: 'Olympia', WV: 'Charleston', WI: 'Madison', WY: 'Cheyenne' };
const us = cityBy.get('US');
const US_CAPITALS = Object.entries(STATE_CAPS).map(([code, cap]) => { const c = us.filter((x) => x.adminCode === code && x.name === cap).sort((a, b) => (b.featureCode === 'PPLA') - (a.featureCode === 'PPLA') || b.population - a.population)[0]; if (!c) throw new Error(`${cap}, ${code}`); return { code, capital: cap, cap: [round(c.loc.coordinates[0]), round(c.loc.coordinates[1])] }; });
const missing = COUNTRIES.filter((c) => !c.cap).map((c) => c.name);
writeFileSync(new URL('world-data.js', OUT), `// The World app's places (generated by scripts/build-world-data.mjs: don't edit by hand). Countries (names and other
// spellings, capital and where it is, continent: world-countries, ODbL; capitals' places: GeoNames via all-the-cities,
// CC BY 4.0), the 50 most populous countries (the first 20 with their 10 biggest cities), the US state capitals.
export const COUNTRIES = ${JSON.stringify(COUNTRIES)};
export const TOP50 = ${JSON.stringify(TOP50)};
export const CITIES = ${JSON.stringify(CITIES)};
export const US_CAPITALS = ${JSON.stringify(US_CAPITALS)};
`);
console.log(COUNTRIES.length, 'countries; no capital place:', missing.join(', ') || 'none');
