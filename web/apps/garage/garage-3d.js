// Garage → the 3D car: the vehicle's shape from its real dimensions (the 2013 Volvo S60's own; a sedan, hatchback, SUV
// or pickup for others), its body lofted from rounded cross-sections, with glass, grille, lights, mirrors and 5-spoke
// wheels, drawn on a
// canvas with flat shading, see-through so the parts inside show as dots. Drag to turn it, pinch (or the wheel, or
// + −) to zoom; tap a dot for the part; find a part and the view turns to it and marks it. No libraries.
import { glRenderer } from './garage-gl.js';

// ---- shapes, from real dimensions (metres; x: back → front, y: up, z: driver side − → passenger +) ----
const lerp = (pts, x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); } return pts[pts.length - 1][1]; };
/**
 * Body shapes. `top`: the roof line along the length (x, height); `belt`: the window line; `half`: half the width
 * along the length; `glass`: where the windshield, rear window and side windows are (x ranges); `wheels`: the axles'
 * x and the wheel radius. The S60's from Volvo's figures: 4,628 mm long, 1,865 wide, 1,484 high, 2,776 wheelbase,
 * 235/45 R17 tires (643 mm across), its fastback roof falling into a short trunk.
 */
export const SHAPES = {
  's60-2013': { L: 2.314, roofHalf: 0.69, clearance: 0.17, axles: [-1.386, 1.39], wheelR: 0.322,
    top: [[-2.314, 0.9], [-2.27, 0.99], [-2.0, 1.03], [-1.6, 1.05], [-1.35, 1.12], [-0.75, 1.41], [-0.1, 1.484], [0.45, 1.47], [1.02, 1.07], [1.55, 0.95], [2.05, 0.86], [2.25, 0.76], [2.314, 0.6]],
    belt: [[-2.31, 0.98], [-1.0, 0.97], [1.0, 0.91], [2.31, 0.84]],
    half: [[-2.314, 0.78], [-2.15, 0.9], [-1.8, 0.93], [1.75, 0.93], [2.1, 0.88], [2.314, 0.72]],
    glass: { rear: [-1.35, -0.75], windshield: [0.45, 1.02], side: [-1.25, 0.98] }, grille: 'volvo' },
  sedan: { L: 2.4, roofHalf: 0.7, clearance: 0.16, axles: [-1.4, 1.42], wheelR: 0.33,
    top: [[-2.4, 0.92], [-2.3, 1.02], [-1.6, 1.05], [-1.2, 1.4], [-0.2, 1.45], [0.5, 1.43], [1.15, 1.0], [2.1, 0.86], [2.4, 0.66]],
    belt: [[-2.4, 0.95], [2.4, 0.86]], half: [[-2.4, 0.8], [-2.1, 0.9], [1.9, 0.9], [2.4, 0.74]], glass: { rear: [-1.6, -1.2], windshield: [0.5, 1.15], side: [-1.1, 1.0] } },
  hatchback: { L: 2.1, roofHalf: 0.68, clearance: 0.15, axles: [-1.25, 1.3], wheelR: 0.31,
    top: [[-2.1, 0.75], [-2.08, 1.3], [-1.9, 1.45], [0.3, 1.48], [1.0, 1.0], [1.8, 0.85], [2.1, 0.62]],
    belt: [[-2.1, 0.98], [2.1, 0.88]], half: [[-2.1, 0.8], [-1.9, 0.88], [1.7, 0.88], [2.1, 0.72]], glass: { rear: [-2.08, -1.9], windshield: [0.3, 1.0], side: [-1.8, 0.9] } },
  suv: { L: 2.38, roofHalf: 0.78, clearance: 0.21, axles: [-1.42, 1.42], wheelR: 0.37,
    top: [[-2.38, 0.95], [-2.36, 1.6], [-2.1, 1.72], [0.5, 1.75], [1.1, 1.25], [2.1, 1.08], [2.38, 0.8]],
    belt: [[-2.38, 1.12], [2.38, 1.05]], half: [[-2.38, 0.86], [-2.15, 0.95], [2.0, 0.95], [2.38, 0.82]], glass: { rear: [-2.36, -2.1], windshield: [0.5, 1.1], side: [-2.0, 1.0] } },
  pickup: { L: 2.85, roofHalf: 0.78, clearance: 0.25, axles: [-1.85, 1.75], wheelR: 0.39,
    top: [[-2.85, 1.15], [-0.6, 1.15], [-0.55, 1.85], [0.6, 1.88], [1.15, 1.3], [2.5, 1.18], [2.85, 0.9]],
    belt: [[-2.85, 1.15], [2.85, 1.12]], half: [[-2.85, 0.95], [2.6, 0.98], [2.85, 0.85]], glass: { rear: [-0.58, -0.56], windshield: [0.6, 1.15], side: [-0.5, 1.1] } },
};
/** The shape for a vehicle: the S60's own, or one for its body type (NHTSA's body class, or a guess from the model). */
export function shapeFor(v = {}) {
  if (v.year === 2013 && /volvo/i.test(v.make ?? '') && /^s60$/i.test(v.model ?? '')) return SHAPES['s60-2013'];
  const body = `${v.body ?? ''} ${(v.info?.specs ?? []).find(([k]) => k === 'Body')?.[1] ?? ''} ${v.model ?? ''}`.toLowerCase();
  if (/pickup|truck|f-?150|silverado|ram|tacoma|tundra|sierra|ranger|frontier|colorado/.test(body)) return SHAPES.pickup;
  if (/sport utility|suv|mpv|crossover|cr-v|rav4|xc\d|explorer|tahoe|highlander|pilot|cx-|tucson|outback|forester|4runner|wrangler|escape|equinox/.test(body)) return SHAPES.suv;
  if (/hatch|golf|fit|civic hatch|mini|yaris|fiesta|i3/.test(body)) return SHAPES.hatchback;
  return SHAPES.sedan;
}

/** The body as faces: [{ pts: [[x, y, z]…], color, glass?, wheel?, light? }]. */
export function carMesh(color = '#2c4a6e', shape = SHAPES['s60-2013']) {
  const faces = []; const N = 40; const { L } = shape; const [ra, fa] = shape.axles; const R = shape.wheelR;
  const top = (x) => lerp(shape.top, x); const belt = (x) => Math.min(lerp(shape.belt, x), top(x) - 0.02); const half = (x) => lerp(shape.half, x);
  const inX = (x, [a, b]) => x > a && x < b;
  const gl = shape.glass; const cabin = (x) => inX(x, [gl.rear[0], gl.windshield[1]]);
  // (A section: rounded at the sill and the shoulder, the cabin drawn in at the top: "tumblehome".)
  // (14 points a section, always: hood and trunk sections with their top as wide as the body allows.)
  const ring = (x) => {
    const w = half(x); const t = top(x); const b = belt(x); const c = shape.clearance; const lo = Math.min(t, c + 0.5);
    const pts = cabin(x)
      ? (() => { const wr = Math.min(shape.roofHalf, w * 0.8); return [[-w * 0.93, c], [-w, c + 0.16], [-w, lo], [-w * 0.985, b], [-w * 0.9, b + 0.03], [-wr, t - 0.05], [-wr * 0.72, t], [wr * 0.72, t], [wr, t - 0.05], [w * 0.9, b + 0.03], [w * 0.985, b], [w, lo], [w, c + 0.16], [w * 0.93, c]]; })()
      : [[-w * 0.93, c], [-w, c + 0.16], [-w, lo], [-w * 0.985, t - 0.03], [-w * 0.95, t - 0.01], [-w * 0.86, t], [-w * 0.55, t], [w * 0.55, t], [w * 0.86, t], [w * 0.95, t - 0.01], [w * 0.985, t - 0.03], [w, lo], [w, c + 0.16], [w * 0.93, c]];
    return pts.map(([z, y]) => [x, y, z]);
  };
  const rings = []; for (let i = 0; i <= N; i++) rings.push(ring(-L + (2 * L * i) / N));
  const GLASS = '#22313f'; const GRILLE = '#15171a'; const HEAD = '#e8eef3'; const TAIL = '#b3121b'; const TRIM = '#1c1e21';
  for (let i = 0; i < N; i++) {
    const a = rings[i]; const b = rings[i + 1]; const xm = (a[0][0] + b[0][0]) / 2; const M = a.length;
    for (let k = 0; k < M - 1; k++) {
      const q = [a[k], b[k], b[k + 1], a[k + 1]]; const ym = (a[k][1] + a[k + 1][1]) / 2; const roofish = k >= 5 && k <= M - 7;
      // (Glass: the side windows above the belt in the cabin; the windshield and rear window across the top.)
      const side = (k === 4 || k === M - 6) && inX(xm, gl.side) && ym > belt(xm);
      const screen = roofish && (inX(xm, gl.windshield) || inX(xm, gl.rear));
      const rocker = k === 0 || k === M - 2;
      faces.push({ pts: q, color: side || screen ? GLASS : rocker ? TRIM : color, glass: side || screen });
    }
  }
  // Ends: the nose (grille, headlights) and the tail (lights).
  const endFace = (ring, front) => {
    const xs = ring[0][0]; const pts = front ? ring : [...ring].reverse();
    faces.push({ pts, color });
    const y0 = shape.clearance; const yt = top(xs);
    const quad = (z0, z1, ya, yb, col, extra = {}) => faces.push({ pts: front ? [[xs + 0.004, ya, z0], [xs + 0.004, ya, z1], [xs + 0.004, yb, z1], [xs + 0.004, yb, z0]] : [[xs - 0.004, ya, z1], [xs - 0.004, ya, z0], [xs - 0.004, yb, z0], [xs - 0.004, yb, z1]], color: col, ...extra });
    if (front) { quad(-0.36, 0.36, y0 + 0.2, Math.min(yt - 0.06, y0 + 0.5), GRILLE); quad(-0.86 * half(xs) / 0.8, -0.42, yt - 0.14, yt - 0.04, HEAD, { light: true }); quad(0.42, 0.86 * half(xs) / 0.8, yt - 0.14, yt - 0.04, HEAD, { light: true }); quad(-0.7, 0.7, y0 + 0.04, y0 + 0.14, TRIM); } else { quad(-0.9 * half(xs) / 0.8, -0.38, yt - 0.18, yt - 0.04, TAIL, { light: true }); quad(0.38, 0.9 * half(xs) / 0.8, yt - 0.18, yt - 0.04, TAIL, { light: true }); quad(-0.6, 0.6, y0 + 0.06, y0 + 0.16, TRIM); }
  };
  endFace(rings[0], false); endFace(rings[N], true);
  // Side mirrors, at the base of the windshield.
  for (const s of [-1, 1]) { const mx = gl.windshield[0] + (gl.windshield[1] - gl.windshield[0]) * 0.75; const my = belt(mx) + 0.04; const z0 = s * half(mx); const z1 = s * (half(mx) + 0.17);
    faces.push({ pts: [[mx, my, z0], [mx, my, z1], [mx, my + 0.12, z1], [mx, my + 0.12, z0]], color: TRIM }); faces.push({ pts: [[mx - 0.12, my + 0.12, z0], [mx - 0.12, my + 0.12, z1], [mx, my + 0.12, z1], [mx, my + 0.12, z0]], color }); }
  // Wheels: the tire's tread and sidewall, and a 5-spoke rim.
  for (const wx of [ra, fa]) for (const side of [-1, 1]) {
    const zIn = side * (half(wx) - 0.2); const zOut = side * (half(wx) + 0.02); const S = 20; const cy = R;
    const p = (i, z, r = R) => [wx + r * Math.cos((2 * Math.PI * i) / S), cy + r * Math.sin((2 * Math.PI * i) / S), z];
    faces.push({ pts: Array.from({ length: S }, (_, i) => p(i, zOut)), color: '#141518', wheel: true });
    faces.push({ pts: Array.from({ length: S }, (_, i) => p(i, zOut + side * 0.005, R * 0.66)), color: '#9aa1a8', wheel: true });
    for (let k = 0; k < 5; k++) { const a0 = (2 * Math.PI * k) / 5; const sp = (ang, r) => [wx + r * Math.cos(ang), cy + r * Math.sin(ang), zOut + side * 0.01];
      faces.push({ pts: [sp(a0 - 0.18, R * 0.15), sp(a0 - 0.12, R * 0.62), sp(a0 + 0.12, R * 0.62), sp(a0 + 0.18, R * 0.15)], color: '#3a3f45', wheel: true }); }
    for (let i = 0; i < S; i++) faces.push({ pts: [p(i, zIn), p(i + 1, zIn), p(i + 1, zOut), p(i, zOut)], color: '#202226', wheel: true });
  }
  return faces;
}

// ---- the chosen part, drawn as a shape of its own (a box, a cylinder, a disc…) in one colour that stands out ----
export const PART_COLOR = '#e6007e'; // (magenta: unlike the car, the backdrop, glass, lights and the yellow dots)
/** A box centred at c, sx × sy × sz: its six faces. */
function box([cx, cy, cz], [sx, sy, sz]) {
  const x = [cx - sx / 2, cx + sx / 2]; const y = [cy - sy / 2, cy + sy / 2]; const z = [cz - sz / 2, cz + sz / 2];
  const v = (i, j, k) => [x[i], y[j], z[k]];
  return [[v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)], [v(0, 0, 1), v(0, 1, 1), v(1, 1, 1), v(1, 0, 1)], [v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)], [v(1, 0, 0), v(1, 0, 1), v(1, 1, 1), v(1, 1, 0)], [v(0, 0, 0), v(0, 0, 1), v(1, 0, 1), v(1, 0, 0)], [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)]];
}
/** A cylinder centred at c, radius r, `len` long along `axis` ('x' | 'y' | 'z'): its two ends and its sides. */
function cylinder(c, r, len, axis = 'y', n = 14) {
  const at = (a, t) => { const u = Math.cos(a) * r; const w = Math.sin(a) * r; return axis === 'x' ? [c[0] + t, c[1] + u, c[2] + w] : axis === 'z' ? [c[0] + u, c[1] + w, c[2] + t] : [c[0] + u, c[1] + t, c[2] + w]; };
  const ring = (t) => Array.from({ length: n }, (_, i) => at((i / n) * Math.PI * 2, t));
  const a = ring(-len / 2); const b = ring(len / 2);
  return [a, [...b].reverse(), ...a.map((p, i) => [p, a[(i + 1) % n], b[(i + 1) % n], b[i]])];
}
const mirrorZ = (faces) => faces.flatMap((f) => [f, f.map(([x, y, z]) => [x, y, -z])]);
/** The chosen part as faces (point lists) at its place in the car: a shape close to the real part's. */
export function partShape(part) {
  const c = part.pos; const [x, y, z] = c;
  switch (part.id) {
    case 'engine': return box(c, [0.55, 0.42, 0.9]);
    case 'oilfilter': return cylinder(c, 0.05, 0.13, 'y');
    case 'oilcap': return cylinder(c, 0.045, 0.03, 'y');
    case 'plugs': return [-0.2, -0.1, 0, 0.1, 0.2].flatMap((dz) => cylinder([x, y, z + dz], 0.016, 0.12, 'y', 8));
    case 'timing': return [...cylinder(c, 0.15, 0.03, 'z'), ...box([x, y, z + 0.02], [0.36, 0.42, 0.02])];
    case 'belt': return cylinder(c, 0.13, 0.025, 'z');
    case 'pcv': case 'brakefluid': case 'washer': return cylinder(c, 0.045, 0.1, 'y');
    case 'thermostat': return cylinder(c, 0.045, 0.05, 'z');
    case 'coolant': return box(c, [0.14, 0.16, 0.12]);
    case 'radiator': return box(c, [0.05, 0.42, 1.2]);
    case 'battery': return box(c, [0.26, 0.2, 0.17]);
    case 'fusehood': return box(c, [0.18, 0.08, 0.14]);
    case 'fusecabin': return box(c, [0.04, 0.16, 0.12]);
    case 'obd': return box(c, [0.04, 0.03, 0.07]);
    case 'airfilter': return box(c, [0.3, 0.12, 0.24]);
    case 'cabin': return box(c, [0.04, 0.1, 0.22]);
    case 'trans': return box(c, [0.38, 0.3, 0.34]);
    case 'fuelpump': return cylinder(c, 0.1, 0.12, 'y');
    case 'wipers': return [-0.25, 0.25].flatMap((dz) => box([x, y, z + dz], [0.03, 0.02, 0.48]));
    case 'headlights': return mirrorZ(box(c, [0.08, 0.1, 0.32]));
    case 'taillights': return mirrorZ(box(c, [0.08, 0.08, 0.32]));
    case 'cat': return cylinder(c, 0.07, 0.36, 'x');
    case 'muffler': return cylinder(c, 0.1, 0.42, 'x');
    case 'spare': return cylinder(c, 0.3, 0.14, 'y', 18);
    case 'tires': return [[1.39, -0.93], [1.39, 0.93], [-1.39, -0.93], [-1.39, 0.93]].flatMap(([px, pz]) => cylinder([px, 0.33, pz], 0.33, 0.21, 'z', 18));
    default:
      if (/^brake[fr][lr]$/.test(part.id)) return [...cylinder(c, 0.17, 0.03, 'z', 16), ...box([x + 0.12, y + 0.08, z], [0.08, 0.12, 0.07])]; // (the disc and its caliper)
      return box(c, [0.14, 0.14, 0.14]);
  }
}
/** A colour's lightness (0 dark … 1 light), for the backdrop that stands out from it. */
export const lightness = (hex) => { const n = parseInt(String(hex).slice(1), 16); const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const t = v / 255; return t <= 0.03928 ? t / 12.92 : ((t + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

/** A camera: turned `yaw` (around the up axis) and `pitch`, `zoom` (pixels a unit), centred in a w × h view. */
export function projector({ yaw = -0.7, pitch = 0.42, zoom = 70 }, w, h) {
  const cy = Math.cos(yaw); const sy = Math.sin(yaw); const cp = Math.cos(pitch); const sp = Math.sin(pitch);
  return ([x, y, z]) => {
    const yy = y - 0.7; // (turn around the middle of the car)
    const x1 = x * cy - z * sy; const z1 = x * sy + z * cy;
    const y2 = yy * cp - z1 * sp; const z2 = yy * sp + z1 * cp;
    return [w / 2 + x1 * zoom, h / 2 - y2 * zoom, z2];
  };
}
/** The part whose dot is nearest the point (within `r` px), or null. `parts`: [{ pos }]; `proj` from projector(). */
export function pick(parts, proj, px, py, r = 24) {
  let best = null; let bd = r * r;
  for (const p of parts) { const [x, y] = proj(p.pos); const d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
/** The yaw that turns a point toward the viewer (its side of the car facing you). */
// (Depth grows toward the viewer: x·sin(yaw) + z·cos(yaw) at no pitch, largest when (sin, cos) points at (x, z). A part on
// a side is seen mostly from that side; one down the middle from its end, at an angle.)
export const yawToward = ([x, , z]) => Math.atan2(x * 0.6, Math.abs(z) < 0.2 ? 0.7 : z + Math.sign(z) * 0.3);

/**
 * The viewer in `canvas`: { draw, select(part), zoomBy(f), setSeeThrough(on), destroy }. `parts`: [{ id, name, pos }];
 * `onPick(part)` when a dot is tapped.
 */
export function carViewer(canvas, { color, parts, shape, onPick = () => {}, useGl = true }) {
  const ctx = canvas.getContext('2d'); const mesh = carMesh(color, shape); const darkCar = lightness(color || '#2c4a6e') < 0.3;
  let gl = null; try { gl = useGl ? glRenderer() : null; } catch { gl = null; }
  const cam = { yaw: -0.7, pitch: 0.42, zoom: 70 }; let selected = null; let seeThrough = true; let pulse = 0; let raf = 0;
  const light = [0.4, 0.8, 0.45]; const ln = Math.hypot(...light); const L = light.map((v) => v / ln);
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * f))); return `rgb(${c.join(',')})`; };
  function size() { const r = canvas.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1); const w = Math.max(200, Math.round(r.width)); const h = Math.max(160, Math.round(r.height)); if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; } ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return [w, h]; }
  function draw() {
    const [w, h] = size(); const proj = projector(cam, w, h);
    ctx.clearRect(0, 0, w, h);
    // (A studio backdrop that stands out from the car, whatever the app's theme: light behind a dark car, dark behind a
    // light one.)
    const bd = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.5, Math.max(w, h) * 0.75);
    if (darkCar) { bd.addColorStop(0, '#f4f6f9'); bd.addColorStop(1, '#c3cbd5'); } else { bd.addColorStop(0, '#3a4049'); bd.addColorStop(1, '#14171c'); }
    ctx.fillStyle = bd; ctx.fillRect(0, 0, w, h);
    // (The ground's shadow.)
    ctx.fillStyle = darkCar ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.35)'; ctx.beginPath(); const g = [[-2.4, 0, -1.05], [2.4, 0, -1.05], [2.4, 0, 1.05], [-2.4, 0, 1.05]].map(proj); ctx.moveTo(g[0][0], g[0][1]); for (const p of g.slice(1)) ctx.lineTo(p[0], p[1]); ctx.fill();
    // (With the graphics chip: drawn by it, copied in; else by the canvas, back faces first.)
    const glc = gl && !gl.lost() ? gl.render(mesh, cam, proj, w, h, Math.min(2, window.devicePixelRatio || 1), seeThrough) : null;
    if (glc) ctx.drawImage(glc, 0, 0, w, h);
    const drawn = glc ? [] : mesh.map((f) => { const pts = f.pts.map(proj); const depth = pts.reduce((s, p) => s + p[2], 0) / pts.length;
      const a = f.pts[0]; const b = f.pts[1]; const c = f.pts[2]; const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const nl = Math.hypot(...n) || 1;
      const lit = 0.55 + 0.45 * Math.abs((n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / nl);
      return { f, pts, depth, lit }; }).sort((p, q) => p.depth - q.depth);
    for (const { f, pts, lit } of drawn) {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath();
      ctx.globalAlpha = seeThrough && !f.wheel && !f.light ? (f.glass ? 0.3 : 0.45) : 1; ctx.fillStyle = f.light ? f.color : shade(f.color, f.glass ? 0.6 + lit * 0.5 : lit); ctx.fill();
      ctx.globalAlpha = seeThrough ? 0.3 : 0.5; ctx.strokeStyle = f.glass ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.18)'; ctx.lineWidth = 0.5; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // The chosen part: its own shape in the car, in one colour (the others' dots hidden until it's let go).
    if (selected) {
      const glow = 0.85 + 0.15 * Math.sin(pulse);
      const faces = partShape(selected).map((pts0) => { const pts = pts0.map(proj); const a = pts0[0]; const b = pts0[1]; const c = pts0[2];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const v2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const n = [u[1] * v2[2] - u[2] * v2[1], u[2] * v2[0] - u[0] * v2[2], u[0] * v2[1] - u[1] * v2[0]]; const nl = Math.hypot(...n) || 1;
        return { pts, depth: pts.reduce((t, p) => t + p[2], 0) / pts.length, lit: (0.6 + 0.4 * Math.abs((n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / nl)) * glow }; }).sort((p, q) => p.depth - q.depth);
      // (A small part (a filter, a cap) drawn at least ~30 px across on screen, around its own middle, so it can be seen;
      // a ring around it too.)
      const all = faces.flatMap((f) => f.pts); const xs = all.map((q) => q[0]); const ys = all.map((q) => q[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cy = (Math.min(...ys) + Math.max(...ys)) / 2; const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1);
      const k = Math.max(1, 30 / span); const big = (q) => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * k];
      for (const { pts, lit } of faces) { const sp = pts.map(big); ctx.beginPath(); ctx.moveTo(sp[0][0], sp[0][1]); for (const q of sp.slice(1)) ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.fillStyle = shade(PART_COLOR, lit); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 0.8; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(22, (span * k) / 2 + 10) + 2 * Math.sin(pulse), 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = PART_COLOR; ctx.stroke(); ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
    // The parts: a dot each (when one's chosen, only it, named).
    const dots = parts.filter((p) => !selected || selected.id === p.id).map((p) => ({ p, at: proj(p.pos) })).sort((a, b) => a.at[2] - b.at[2]);
    for (const { p, at } of dots) {
      const on = selected?.id === p.id; const r = on ? 4 : 5.5;
      ctx.beginPath(); ctx.arc(at[0], at[1], r, 0, Math.PI * 2); ctx.fillStyle = on ? '#fff' : '#ffcc00'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = on ? PART_COLOR : 'rgba(0,0,0,.7)'; ctx.stroke();
      if (on) { ctx.font = '600 13px system-ui, sans-serif'; const tw = ctx.measureText(p.name).width; const x = Math.min(w - tw - 12, Math.max(6, at[0] + 14)); const y = Math.max(18, at[1] - 12); ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(x - 5, y - 14, tw + 10, 20); ctx.fillStyle = '#fff'; ctx.fillText(p.name, x, y); }
    }
  }
  function animate() { cancelAnimationFrame(raf); let n = 0; const step = () => { pulse += 0.25; draw(); if (++n < 48 && selected) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); }
  // ---- touch: one finger turns, two pinch; a tap picks ----
  const ptrs = new Map(); let start = null; let moved = false; let pinch = null;
  const onDown = (e) => { canvas.setPointerCapture?.(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = false; start = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: cam.zoom }; } };
  const onMove = (e) => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; cam.zoom = Math.max(30, Math.min(260, pinch.zoom * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d))); moved = true; draw(); return; }
    const dx = e.clientX - start.x; const dy = e.clientY - start.y; if (Math.hypot(dx, dy) > 6) moved = true;
    if (moved) { cam.yaw = start.yaw + dx * 0.01; cam.pitch = Math.max(-0.2, Math.min(1.35, start.pitch + dy * 0.01)); draw(); }
  };
  const onUp = (e) => {
    const was = ptrs.has(e.pointerId); ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!was || ptrs.size) return;
    // (A tap: a dot picks its part; with one chosen (the others hidden), a tap anywhere else lets it go and shows them all.)
    if (!moved) { const r = canvas.getBoundingClientRect(); const [w, h] = [r.width, r.height]; const p = pick(selected ? [selected] : parts, projector(cam, w, h), e.clientX - r.left, e.clientY - r.top, selected ? 40 : 24); if (p && !selected) { selected = p; onPick(p); animate(); } else if (!p && selected) { selected = null; onPick(null); draw(); } }
  };
  const onWheel = (e) => { e.preventDefault(); cam.zoom = Math.max(30, Math.min(260, cam.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); draw(); };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('wheel', onWheel, { passive: false });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => draw()) : null; ro?.observe(canvas);
  draw();
  return {
    draw,
    /** A part chosen (from a search, or the list): the view turned to it, zoomed in, marked. */
    select(part) { selected = part ?? null; if (!part) { draw(); return; } if (part) { cam.yaw = yawToward(part.pos); cam.pitch = part.pos[1] < 0.5 ? 0.15 : 0.55; cam.zoom = Math.max(cam.zoom, 95); } animate(); },
    zoomBy(f) { cam.zoom = Math.max(30, Math.min(260, cam.zoom * f)); draw(); },
    setSeeThrough(on) { seeThrough = on; draw(); },
    get camera() { return { ...cam }; },
    get selected() { return selected; },
    /** Drawn by the graphics chip (WebGL), or by the canvas. */
    get webgl() { return !!gl && !gl.lost(); },
    destroy() { cancelAnimationFrame(raf); ro?.disconnect(); },
  };
}
