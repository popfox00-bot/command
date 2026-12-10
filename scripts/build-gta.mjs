// Builds the GTA app's map data (web/apps/gta/lazy/) from Open GTA 6 Map (fbritoferreira/gta6, CC BY 4.0):
//   node scripts/build-gta.mjs /path/to/gta6
// Only its vector data and place list are used (no map tiles, no screenshots): shapes simplified, coordinates rounded to
// a tenth of a map unit (the map is 1024 units across; one unit is 32 game units) and packed as flat integer arrays
// (×10). Changed from the original: simplified, rounded, merged (locations + places), screenshots and sources dropped.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = process.argv[2];
if (!SRC) { console.error('usage: node scripts/build-gta.mjs /path/to/gta6'); process.exit(1); }
const OUT = new URL('../web/apps/gta/lazy/', import.meta.url).pathname;
const read = (f) => JSON.parse(readFileSync(join(SRC, 'public/data', f), 'utf8'));

// (Ramer–Douglas–Peucker: points closer than `tol` to the line kept dropped; a closed ring (ends the same) split at
// its farthest point first.)
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); const [ax, ay] = pts[a]; const [bx, by] = pts[b]; const dx = bx - ax; const dy = by - ay; const len = Math.hypot(dx, dy);
    let far = -1; let fd = tol;
    for (let i = a + 1; i < b; i++) { const d = len ? Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay); if (d > fd) { fd = d; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const pack = (pts, tol) => { const s = simplify(pts, tol); const out = []; let px = null; let py = null; for (const [x, y] of s) { const X = Math.round(x * 10); const Y = Math.round(y * 10); if (X === px && Y === py) continue; out.push(X, Y); px = X; py = Y; } return out; };
const ring = (pts, tol) => { const r = pack(pts, tol); return r.length >= 6 ? r : null; };

const land = read('land.json').map((poly) => poly.map((r) => ring(r, 0.12)).filter(Boolean)).filter((p) => p.length);
const surface = {};
for (const f of read('surface.json').features) { const k = f.properties.layer; const rings = f.geometry.coordinates.map((r) => ring(r, k === 'building' ? 0.05 : 0.12)).filter(Boolean); if (rings.length) (surface[k] ??= []).push(rings); }
const roads = {};
for (const f of read('roads.json').features) { const k = f.properties.kind; const lines = f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates]; for (const l of lines) { const p = pack(l, 0.08); if (p.length >= 4) (roads[k] ??= []).push(p); } }
const rails = read('rails.json').features.flatMap((f) => (f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates])).map((l) => pack(l, 0.1)).filter((p) => p.length >= 4);
const districts = read('districts.json').map((d) => ({ name: d.name, x: d.x, y: d.y, rings: d.rings.map((r) => ring(r, 0.15)).filter(Boolean) }));
const labels = read('labels.json'); const routes = read('routes.json');
writeFileSync(join(OUT, 'map.json'), JSON.stringify({ land, surface, roads, rails, districts, labels, routes }));

const cats = read('categories.json');
const removed = new Set(read('removed.json').map((r) => r.id));
const r1 = (v) => Math.round(v * 10) / 10;
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const places = [...read('locations.json'), ...read('places.json')].filter((p) => !removed.has(p.id) && Number.isFinite(p.x) && Number.isFinite(p.y))
  .map((p) => [p.id, p.kind, r1(p.x), r1(p.y), clean(p.name), clean(p.type), clean(p.area), clean(p.description || p.service || '')]);
writeFileSync(join(OUT, 'places.json'), JSON.stringify({ groups: cats.groups, kinds: cats.kinds.map(({ key, name, colour, icon, group }) => ({ key, name, colour, icon, group })), places }));
console.log(`map.json, places.json: ${places.length} places`);
