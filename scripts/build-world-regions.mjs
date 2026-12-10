// World's states and provinces of every country (but the US, which has its own, with counties): from Natural Earth's
// state and province boundaries (public domain), one small TopoJSON file per country in web/apps/world/lazy/regions/<ISO2>.json
// (fetched the first time you zoom in on that country, then cached), simplified for a phone screen, and index.json
// listing them. Run: node scripts/build-world-regions.mjs <Natural Earth's 10m states and provinces .geojson> <node_modules with
// topojson-server, topojson-simplify, topojson-client, d3-array>.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const [src, mods] = process.argv.slice(2);
const req = createRequire(join(resolve(mods), 'x.js'));
const { topology } = req('topojson-server'); const { geoArea } = req('d3-geo'); const { presimplify, simplify, quantile } = req('topojson-simplify'); const { quantize } = req('topojson-client');
const OUT = resolve(import.meta.dirname, '../web/apps/world/lazy/regions');
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const all = JSON.parse(readFileSync(src, 'utf8')).features;
const by = new Map();
for (const f of all) {
  let iso = f.properties.iso_a2; if (!iso || iso === '-1' || iso === '-99') iso = { KOS: 'XK', FRA: 'FR', NOR: 'NO' }[f.properties.adm0_a3] ?? null;
  if (!iso || iso === 'US') continue;
  (by.get(iso) ?? by.set(iso, []).get(iso)).push({ type: 'Feature', properties: { name: f.properties.name || f.properties.gn_name || '', type: f.properties.type_en || '' }, geometry: f.geometry });
}
// (Specks dropped: islands too small to see when a country fills the screen.)
function trim(feats) {
  const parts = feats.flatMap((f) => (f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : []).map((c) => geoArea({ type: 'Polygon', coordinates: c })));
  const total = parts.reduce((a, b) => a + b, 0); const min = total * 2e-5;
  return feats.map((f) => {
    if (f.geometry?.type !== 'MultiPolygon') return f;
    const keep = f.geometry.coordinates.filter((c) => geoArea({ type: 'Polygon', coordinates: c }) >= min);
    const biggest = f.geometry.coordinates.reduce((m, c) => (geoArea({ type: 'Polygon', coordinates: c }) > geoArea({ type: 'Polygon', coordinates: m }) ? c : m));
    return { ...f, geometry: { type: 'MultiPolygon', coordinates: keep.length ? keep : [biggest] } };
  });
}
const index = {}; let total = 0;
for (const [iso, feats] of [...by].sort()) {
  const t = topology({ regions: { type: 'FeatureCollection', features: trim(feats) } });
  const p = presimplify(t);
  // (Big countries kept coarser than small ones: about the same detail on screen once zoomed to fit.)
  const pts = p.arcs.reduce((n, a) => n + a.length, 0); const keep = Math.min(0.35, Math.max(0.01, 4000 / pts));
  const s = simplify(p, quantile(p, keep)); // (quantile(t, k): the weight that keeps about the share k of the points)
  for (const a of s.arcs) for (const pt of a) pt.length = 2;
  const q = quantize(s, 1e4);
  const text = JSON.stringify(q); writeFileSync(join(OUT, `${iso}.json`), text); total += text.length;
  index[iso] = { n: feats.length, kind: [...new Set(feats.map((f) => f.properties.type))].slice(0, 2).join('/') };
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
console.log(`${Object.keys(index).length} countries, ${(total / 1e6).toFixed(2)} MB`);
