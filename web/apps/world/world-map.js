// World, the map: the whole world drawn on a canvas with its country borders. Drag to scroll it (it goes round and
// round, east to west), pinch, double-tap or scroll to zoom; zoomed far out it becomes a globe you spin. Zoomed in on the US its
// states show, and closer still its counties (loaded the first time); in any other country, its states or provinces
// (each country's loaded the first time), and the big cities. Pins, the found
// countries and capitals of a Trivia game, and a small green burst for each right answer, drawn on top.
import { geoPath, geoEquirectangular, geoOrthographic, geoAlbersUsa, geoContains, geoDistance, geoCentroid } from '../../vendor/d3/d3-geo.min.mjs';
import { feature, mesh } from '../../vendor/topojson/index.js';

const BASE = new URL('./', import.meta.url);
const cache = {};
/** A TopoJSON file of this app's, as GeoJSON features and the borders between them (once, then kept). */
export function load(file, object) {
  return (cache[file] ??= fetch(new URL(file, BASE)).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); })
    .then((t) => ({ features: feature(t, t.objects[object]).features, borders: mesh(t, t.objects[object], (a, b) => a !== b), outline: mesh(t, t.objects[object], (a, b) => a === b) })));
}
export const STATE_CODES = { '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', 10: 'DE', 11: 'DC', 12: 'FL', 13: 'GA', 15: 'HI', 16: 'ID', 17: 'IL', 18: 'IN', 19: 'IA', 20: 'KS', 21: 'KY', 22: 'LA', 23: 'ME', 24: 'MD', 25: 'MA', 26: 'MI', 27: 'MN', 28: 'MS', 29: 'MO', 30: 'MT', 31: 'NE', 32: 'NV', 33: 'NH', 34: 'NJ', 35: 'NM', 36: 'NY', 37: 'NC', 38: 'ND', 39: 'OH', 40: 'OK', 41: 'OR', 42: 'PA', 44: 'RI', 45: 'SC', 46: 'SD', 47: 'TN', 48: 'TX', 49: 'UT', 50: 'VT', 51: 'VA', 53: 'WA', 54: 'WV', 55: 'WI', 56: 'WY', 72: 'PR' };
/** Where each region opens: [lon, lat, zoom (1 = the whole world across the screen)]. */
export const VIEWS = { world: [10, 20, 1.2], Europe: [15, 52, 4.2], Asia: [90, 30, 2.2], Africa: [18, 2, 2.4], 'North America': [-95, 40, 2.2], 'South America': [-60, -20, 2.6], Oceania: [150, -18, 2.6], US: [-97, 39, 4] };

/**
 * The map on `canvas`. opts: { region ('us' for the US only), flat (never a globe: Trivia), view: [lon, lat, zoom], fill(f, { colors, mix(colour, t) }) → colour | null
 * for a country (or a state, on the US map), pins() → [{ id, lon, lat, label, color }], dots() → [{ at: [lon, lat],
 * color, label }], cities() → [{ name, lon, lat, iso2 }] (shown zoomed in), onTap({ lon, lat, country, state, pin,
 * city }) }. → { draw, flyTo, burst, view, destroy }.
 */
export function worldMap(canvas, opts = {}) {
  const us = opts.region === 'us'; const ctx = canvas.getContext('2d');
  const home = opts.view ?? (us ? [-96, 38, 1] : VIEWS.world); let [lon, lat, zoom] = home;
  let world = null; let states = null; let counties = null; let countiesAsked = false;
  // (Other countries' states and provinces: each country's the first time you zoom in on it (lazy/regions/), then kept.)
  const regions = new Map(); let regionIndex = null; fetch(new URL('lazy/regions/index.json', BASE)).then((r) => r.json()).then((j) => { regionIndex = j; }).catch(() => {}); let W = 0; let H = 0; let dpr = 1; let frame = 0; let bursts = [];
  const colors = {}; const readColors = () => { const cs = getComputedStyle(canvas); for (const k of ['surface', 'idle-bg', 'border', 'primary', 'text', 'muted', 'bg']) colors[k] = cs.getPropertyValue(`--${k}`).trim() || '#888'; };
  // (Canvas can't read CSS variables or color-mix: colours made here, `t` of `c` over the land's colour.)
  const rgb = (c) => { ctx.fillStyle = '#000'; ctx.fillStyle = c; const v = ctx.fillStyle; if (v[0] === '#') return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)); return v.match(/[\d.]+/g).slice(0, 3).map(Number); };
  const mixes = new Map(); const mix = (c, t, over = colors.land) => { const key = `${c}|${t}|${over}`; if (!mixes.has(key)) { const a = rgb(c); const b = rgb(over); mixes.set(key, `rgb(${a.map((v, i) => Math.round(v * t + b[i] * (1 - t))).join(',')})`); } return mixes.get(key); };
  const pal = { colors, mix };
  load('geo/countries.json', 'countries').then((d) => { world = d; draw(); }).catch(() => {});
  load('geo/us-states.json', 'states').then((d) => { states = d; draw(); }).catch(() => {});

  // ---- the projection for the view: flat (it scrolls round), a globe zoomed far out, or the US (Alaska and Hawaii inset) ----
  const GLOBE = 0.9; // (below this zoom, a globe)
  function projection() {
    if (us) return geoAlbersUsa().scale(W * 1.25 * zoom).translate([W / 2 - (lon + 96) * W * 0.012 * zoom, H / 2 + (lat - 38) * W * 0.0155 * zoom]);
    if (zoom < GLOBE) return geoOrthographic().rotate([-lon, -lat]).scale(globeR()).translate([W / 2, H / 2]).clipAngle(90).precision(0.6);
    const k = (W / (2 * Math.PI)) * zoom; const y = Math.max(-80, Math.min(80, lat));
    return geoEquirectangular().rotate([-lon, 0]).scale(k).translate([W / 2, H / 2 + (y * Math.PI / 180) * k]).precision(0.5);
  }
  const globe = () => !us && !opts.flat && zoom < GLOBE;
  function globeR() { return Math.min(W, H) * 0.47 * (0.6 + 0.4 * Math.max(0, Math.min(1, (zoom - 0.5) / (GLOBE - 0.5)))); }

  function draw() { if (!frame) frame = requestAnimationFrame(paint); }
  function paint() {
    frame = 0; if (!W) return; canvas.dataset.view = [lon, lat, zoom].map((v) => v.toFixed(2)).join(' '); readColors(); colors.land = mix(colors.text, 0.2, colors.surface); colors.ocean = mix(colors.primary, 0.07, colors.surface);
    const p = projection(); const path = geoPath(p, ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); if (!globe()) { ctx.fillStyle = colors.ocean; ctx.fillRect(0, 0, W, H); }
    if (globe()) { ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = colors.ocean; ctx.fill(); ctx.strokeStyle = colors.border; ctx.lineWidth = 1; ctx.stroke(); }
    const fillOf = opts.fill ?? (() => null);
    const land = us ? states : world;
    if (land) {
      for (const f of land.features) { const c = fillOf(f, pal); ctx.beginPath(); path(f); ctx.fillStyle = c || colors.land; ctx.fill(); }
      canvas.dataset.ready = '1';
      ctx.beginPath(); path(land.borders); ctx.strokeStyle = colors.surface; ctx.lineWidth = us ? 1 : Math.min(1.2, 0.5 + zoom * 0.15); ctx.stroke();
    }
    // (The US's states on the world map once zoomed in; its counties closer still.)
    const usInView = () => !globe() && zoom >= 3 && lon > -170 && lon < -50 && lat > 15 && lat < 72;
    if ((us ? zoom >= 2.2 : zoom >= 9 && usInView())) {
      if (counties) { ctx.beginPath(); path(counties.borders); ctx.strokeStyle = colors.border; ctx.globalAlpha = 0.55; ctx.lineWidth = 0.5; ctx.stroke(); ctx.globalAlpha = 1; }
      else if (!countiesAsked) { countiesAsked = true; load('lazy/us-counties.json', 'counties').then((d) => { counties = d; draw(); }).catch(() => { countiesAsked = false; }); }
    }
    if (!us && !globe() && zoom >= 3.5 && regionIndex && opts.isoOf) {
      // (The country in the middle of the screen: its regions fetched; every one fetched so far drawn.)
      const mid = p.invert?.([W / 2, H / 2]); const f = mid && world?.features.find((x) => geoContains(x, mid)); const iso = f && opts.isoOf(f);
      if (iso && iso !== 'US' && regionIndex[iso] && !regions.has(iso)) { regions.set(iso, null); load(`lazy/regions/${iso}.json`, 'regions').then((d) => { regions.set(iso, d); draw(); }).catch(() => regions.delete(iso)); }
      ctx.strokeStyle = colors.muted; ctx.globalAlpha = 0.55; ctx.lineWidth = zoom >= 8 ? 1 : 0.7;
      for (const d of regions.values()) if (d) { ctx.beginPath(); path(d.borders); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (states && (us ? zoom >= 2.2 : usInView())) { ctx.beginPath(); path(states.borders); ctx.strokeStyle = colors.muted; ctx.globalAlpha = 0.7; ctx.lineWidth = zoom >= 9 ? 1.4 : 0.9; ctx.stroke(); ctx.globalAlpha = 1; }
    const visible = (at) => { if (globe() && geoDistance(at, [lon, lat]) > Math.PI / 2 - 0.02) return null; const xy = p(at); return xy && xy[0] > -20 && xy[0] < W + 20 && xy[1] > -20 && xy[1] < H + 20 ? xy : null; };
    ctx.font = '600 11px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    const label = (text, x, y, color = colors.text) => { ctx.lineWidth = 3; ctx.strokeStyle = colors.surface; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y); };
    if (opts.cities && !us && zoom >= 3.2) for (const c of opts.cities()) { const xy = visible([c.lon, c.lat]); if (!xy) continue; ctx.beginPath(); ctx.arc(xy[0], xy[1], 3, 0, 7); ctx.fillStyle = colors.text; ctx.fill(); if (zoom >= 5) label(c.name, xy[0] + 6, xy[1]); }
    // (Routes: a trip's way from stop to stop, dashed, curving with the globe.)
    if (opts.routes) for (const r of opts.routes()) { if (r.coords.length < 2) continue; ctx.beginPath(); path({ type: 'LineString', coordinates: r.coords }); ctx.setLineDash([6, 5]); ctx.lineWidth = 2.5; ctx.strokeStyle = r.color ?? colors.primary; ctx.stroke(); ctx.setLineDash([]); }
    if (opts.dots) for (const d of opts.dots()) { const xy = visible(d.at); if (!xy) continue; ctx.beginPath(); ctx.arc(xy[0], xy[1], d.r ?? 4, 0, 7); ctx.fillStyle = d.color; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = colors.surface; ctx.stroke(); if (d.label && (us ? zoom >= 1 : zoom >= 2.5)) label(d.label, xy[0] + 7, xy[1]); }
    if (opts.pins) for (const pin of opts.pins()) { const xy = visible([pin.lon, pin.lat]); if (!xy) continue; const [x, y] = xy; ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - 8, y - 11, x - 7, y - 21, x, y - 21); ctx.bezierCurveTo(x + 7, y - 21, x + 8, y - 11, x, y); ctx.fillStyle = pin.color ?? '#e5484d'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.beginPath(); ctx.arc(x, y - 14, 2.6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); if (zoom >= 2 && pin.label) label(pin.label, x + 9, y - 13); }
    // (Each right answer: a small green burst where it is, gone in under a second.)
    const now = performance.now(); bursts = bursts.filter((b) => now - b.t0 < 900);
    for (const b of bursts) { const xy = b.at ? visible(b.at) : b.xy; if (!xy) continue; const k = (now - b.t0) / 900; for (const s of b.sparks) { const d = s.v * (1 - (1 - k) ** 2) * 26; const x = xy[0] + Math.cos(s.a) * d; const y = xy[1] + Math.sin(s.a) * d + k * k * 8; ctx.beginPath(); ctx.arc(x, y, 1.8 * (1 - k) + 0.4, 0, 7); ctx.fillStyle = `hsla(${s.h}, 85%, ${55 + s.v * 15}%, ${1 - k})`; ctx.fill(); } }
    if (bursts.length) draw();
  }

  // ---- size: the canvas as wide as it's shown, sharp on any screen ----
  const resize = () => { const r = canvas.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = Math.round(r.width); H = Math.round(r.height); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); draw(); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null; ro?.observe(canvas); resize();

  // ---- drag, pinch, wheel; a tap that didn't move is a tap ----
  const ptrs = new Map(); let lastTap = null; let moved = 0; let pinch = null; let anim = 0;
  const clampZoom = (z) => Math.max(us ? 0.7 : opts.flat ? 1 : 0.5, Math.min(us ? 14 : 60, z));
  function pan(dx, dy) {
    if (!W) return;
    if (us) { lon -= dx / (W * 0.012 * zoom); lat += dy / (W * 0.0155 * zoom); return; }
    if (globe()) { const r = globeR(); lon -= (dx / r) * 57.3; lat = Math.max(-85, Math.min(85, lat + (dy / r) * 57.3)); }
    else { const k = (W / (2 * Math.PI)) * zoom; lon -= (dx / k) * 57.2958; lat = Math.max(-80, Math.min(80, lat + (dy / k) * 57.2958)); }
    lon = ((lon + 540) % 360) - 180;
  }
  function zoomAt(z, x, y) {
    if (!W) return;
    // (Zoom about the point under the fingers: what's there stays there.)
    const p0 = projection(); const at = p0.invert?.([x, y]); zoom = clampZoom(z);
    if (at && !globe() && !us) { const p1 = projection(); const xy = p1(at); if (xy) pan(x - xy[0], y - xy[1]); }
    draw();
  }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => { canvas.setPointerCapture?.(e.pointerId); ptrs.set(e.pointerId, pos(e)); cancelAnimationFrame(anim); if (ptrs.size === 1) moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; moved = 99; } };
  const move = (e) => {
    if (!ptrs.has(e.pointerId)) return; const prev = ptrs.get(e.pointerId); const now = pos(e); ptrs.set(e.pointerId, now);
    if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt(pinch.z * (d / pinch.d), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return; }
    moved += Math.abs(now[0] - prev[0]) + Math.abs(now[1] - prev[1]); if (moved > 6) { pan(now[0] - prev[0], now[1] - prev[1]); draw(); }
  };
  const up = (e) => { if (!ptrs.has(e.pointerId)) return; const at = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size && moved <= 6) { const t = performance.now(); if (e.pointerType !== 'mouse' && lastTap && t - lastTap.t < 320 && Math.hypot(at[0] - lastTap.at[0], at[1] - lastTap.at[1]) < 30) { lastTap = null; zoomAt(zoom * 2, at[0], at[1]); } else { lastTap = { t, at }; tap(at); } } };
  const wheel = (e) => { e.preventDefault(); const [x, y] = pos(e); zoomAt(zoom * Math.exp(-e.deltaY * 0.0015), x, y); };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = null; });
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('dblclick', (e) => { const [x, y] = pos(e); zoomAt(zoom * 2, x, y); });

  function hit([x, y]) {
    const p = projection(); const at = p.invert?.([x, y]); if (!at || !Number.isFinite(at[0])) return null;
    if (globe() && geoDistance(at, [lon, lat]) > Math.PI / 2) return null;
    const near = (pt, r) => { const xy = p([pt.lon, pt.lat]); return xy && Math.hypot(xy[0] - x, xy[1] - y) <= r; };
    const out = { lon: at[0], lat: at[1] };
    if (opts.pins) out.pin = opts.pins().find((pin) => { const xy = p([pin.lon, pin.lat]); return xy && Math.hypot(xy[0] - x, xy[1] - 14 - y) <= 16; }) ?? null;
    if (opts.cities && zoom >= 3.2 && !us) out.city = opts.cities().find((c) => near(c, 12)) ?? null;
    if (world && !us) out.country = world.features.find((f) => geoContains(f, at)) ?? null;
    if (states && (us || zoom >= 3)) out.state = states.features.find((f) => geoContains(f, at)) ?? null;
    if (!us && zoom >= 3.5) for (const d of regions.values()) { const r = d?.features.find((f) => geoContains(f, at)); if (r) { out.region = r; break; } }
    return out;
  }
  function tap(xy) { const h = hit(xy); if (h) opts.onTap?.(h); }

  return {
    draw,
    get view() { return [lon, lat, zoom]; },
    /** Glide to a place (and a zoom). */
    flyTo(toLon, toLat, toZoom = zoom) {
      cancelAnimationFrame(anim); const from = [lon, lat, zoom]; let dl = toLon - from[0]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; const t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 600); const e = 1 - (1 - k) ** 3; lon = ((from[0] + dl * e + 540) % 360) - 180; lat = from[1] + (toLat - from[1]) * e; zoom = Math.exp(Math.log(from[2]) + (Math.log(clampZoom(toZoom)) - Math.log(from[2])) * e); paint(); if (k < 1) anim = requestAnimationFrame(step); };
      anim = requestAnimationFrame(step);
    },
    /** Zoom in or out a step (the + and − buttons). */
    zoomBy(f) { zoomAt(zoom * f, W / 2, H / 2); },
    /** Back to where it opened (the whole map, or its region). */
    reset() { this.flyTo(home[0], home[1], home[2]); },
    /** A small green burst at a place (or at the middle of a country's shape). */
    burst(at) { const sparks = Array.from({ length: 16 }, (_, i) => ({ a: (i / 16) * Math.PI * 2 + Math.random() * 0.3, v: 0.6 + Math.random() * 0.4, h: 110 + Math.random() * 40 })); bursts.push({ at, t0: performance.now(), sparks }); draw(); },
    centroid: (f) => geoCentroid(f),
    /** The country (or state) under a place. */
    countryAt: (at) => (us ? states : world)?.features.find((f) => geoContains(f, at)) ?? null,
    destroy() { cancelAnimationFrame(frame); cancelAnimationFrame(anim); ro?.disconnect(); },
  };
}
