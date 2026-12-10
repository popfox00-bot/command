// The desk's window: the sky outside as it is now where you are: its colour from where the sun is (worked out from
// the time and your Weather place: night, dawn, day, dusk), the sun or the moon and stars, and the weather Weather last
// loaded: clouds, rain, snow, fog, a storm's flashes. Drawn on a canvas, gently moving, paused while hidden.

/** Where the sun is: its height above the horizon (degrees) at `date` for `lat`, `lon` (NOAA's approximations). */
export function sunElevation(date, lat, lon) {
  const rad = Math.PI / 180; const d = new Date(date);
  const start = Date.UTC(d.getUTCFullYear(), 0, 0); const day = (d - start) / 86400000; const hours = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  const g = ((2 * Math.PI) / 365) * (day - 1 + (hours - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const solarMin = hours * 60 + eqt + 4 * lon; const ha = (solarMin / 4 - 180) * rad;
  const cosZen = Math.sin(lat * rad) * Math.sin(decl) + Math.cos(lat * rad) * Math.cos(decl) * Math.cos(ha);
  return 90 - Math.acos(Math.max(-1, Math.min(1, cosZen))) / rad;
}
/** Whether the sun is rising (true) or setting: the morning half of the solar day. */
export const morning = (date, lon) => { const d = new Date(date); const solar = (d.getUTCHours() + d.getUTCMinutes() / 60 + lon / 15 + 24) % 24; return solar < 12; };

// (The sky's top and horizon colours by the sun's height.)
const KEYS = [[-18, '#060a1c', '#0d1430'], [-10, '#0c1638', '#1d2b5a'], [-4, '#1f2f66', '#c76b5a'], [0, '#3a5ea8', '#f4a261'], [6, '#4b86d0', '#ffd3a1'], [15, '#3d8bfd', '#bfe0ff'], [40, '#2f7ff0', '#a8d2ff']];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
/** The sky's colours (top, horizon) for the sun's height, greyed by cloud (0…1). */
export function skyColors(elev, cloud = 0) {
  let i = KEYS.findIndex((k) => elev < k[0]); if (i === -1) i = KEYS.length - 1; if (i === 0) i = 1;
  const [e0, t0, h0] = KEYS[i - 1]; const [e1, t1, h1] = KEYS[i]; const t = Math.max(0, Math.min(1, (elev - e0) / (e1 - e0)));
  let top = mix(hex(t0), hex(t1), t); let hor = mix(hex(h0), hex(h1), t);
  const grey = (c, k) => { const y = Math.round(c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11); return mix(c, [y, y, y + 6], k); };
  top = grey(top, cloud * 0.75); hor = grey(hor, cloud * 0.75);
  return [`rgb(${top})`, `rgb(${hor})`];
}
/** What the weather words mean for the window: { cloud 0…1, rain, snow, storm, fog }. */
export function weatherOf(sky = '') {
  const s = String(sky).toLowerCase();
  const cloud = /mostly cloudy/.test(s) ? 0.7 : /overcast|\bcloudy\b/.test(s) && !/partly|mostly sunny/.test(s) ? 0.9 : /partly/.test(s) ? 0.45 : /mostly sunny|mostly clear/.test(s) ? 0.2 : /rain|shower|drizzle|snow|storm|sleet/.test(s) ? 0.85 : /fog|haze|smoke/.test(s) ? 0.6 : 0;
  // (Fog in the words, even beside "Sunny": a fog never shows a clear sky.)
  const fog = /fog|haze|smoke|mist/.test(s);
  return { cloud: fog ? Math.max(cloud, 0.55) : cloud, rain: /rain|shower|drizzle|sleet/.test(s), snow: /snow|flurr|sleet|blizzard/.test(s), storm: /thunder|t-storm|storm/.test(s), fog };
}

/** The window drawn on `canvas`, from `get()` → { lat, lon, sky (weather words) }. → { draw, stop }. */
export function skyWindow(canvas, get) {
  const ctx = canvas.getContext('2d'); let raf = 0; let last = 0; let W = 0; let H = 0; let flash = 0;
  const stars = Array.from({ length: 70 }, () => [Math.random(), Math.random() * 0.75, Math.random() * 1.2 + 0.3]);
  const clouds = Array.from({ length: 7 }, (_, i) => ({ x: Math.random(), y: 0.08 + Math.random() * 0.45, s: 0.6 + Math.random() * 0.8, v: 0.004 + Math.random() * 0.006, i }));
  const drops = Array.from({ length: 140 }, () => [Math.random(), Math.random(), 0.6 + Math.random() * 0.6]);
  const size = () => { const r = canvas.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); } ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  function paint(t) {
    raf = requestAnimationFrame(paint); if (document.hidden || t - last < 50) return; const dt = Math.min(0.2, (t - last) / 1000 || 0.05); last = t; size(); if (!W) return;
    const { lat, lon, sky } = get(); const now = new Date(); const elev = sunElevation(now, lat, lon); const w = weatherOf(sky);
    const [top, hor] = skyColors(elev, w.cloud); const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, hor); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // (Stars at night, fewer under cloud.)
    const dark = Math.max(0, Math.min(1, (-elev - 4) / 10)) * (1 - w.cloud);
    if (dark > 0) for (const [x, y, r] of stars) { ctx.globalAlpha = dark * (0.5 + 0.5 * Math.sin(t / 700 + x * 50)); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x * W, y * H, r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    // (The sun across the window through the day, low at its edges; the moon at night.)
    const am = morning(now, lon); const k = Math.max(0, Math.min(1, elev / 60)); const sx = W * (am ? 0.15 + 0.35 * k : 0.85 - 0.35 * k); const sy = H * (0.85 - 0.7 * k);
    if (elev > -3) { ctx.globalAlpha = 1 - w.cloud * 0.8; const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, 34); sg.addColorStop(0, elev < 8 ? '#ffe2a8' : '#fffbe6'); sg.addColorStop(0.35, elev < 8 ? 'rgba(255,190,120,.85)' : 'rgba(255,248,220,.9)'); sg.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill(); }
    else { ctx.globalAlpha = 0.9 - w.cloud * 0.7; ctx.fillStyle = '#e8ecf5'; ctx.beginPath(); ctx.arc(W * 0.78, H * 0.22, 11, 0, 7); ctx.fill(); ctx.fillStyle = top; ctx.beginPath(); ctx.arc(W * 0.78 + 5, H * 0.2, 10, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    // (Clouds drifting: more and darker the cloudier it is.)
    const n = Math.round(w.cloud * clouds.length); const shade = elev < -4 ? 0.35 : elev < 4 ? 0.7 : 1; const tone = Math.round(255 * shade * (1 - w.cloud * 0.35));
    for (const c of clouds.slice(0, n)) { c.x = (c.x + c.v * dt * 3) % 1.3; const cx = (c.x - 0.15) * W; const cy = c.y * H; const r = 26 * c.s; ctx.fillStyle = `rgba(${tone},${tone},${Math.min(255, tone + 6)},${0.55 + w.cloud * 0.35})`; for (const [dx, dy, rr] of [[0, 0, 1], [r * 0.9, -r * 0.3, 0.8], [r * 1.7, 0, 0.9], [r * 0.8, r * 0.25, 0.85]]) { ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r * rr, 0, 7); ctx.fill(); } }
    // (Rain or snow falling; a storm's flash now and then; fog over it all.)
    if (w.rain || w.snow) for (const d of drops) { d[1] += dt * (w.snow ? 0.12 : 1.1) * d[2]; d[0] += dt * (w.snow ? 0.03 * Math.sin(t / 900 + d[2] * 9) : 0.08); if (d[1] > 1) { d[1] = 0; d[0] = Math.random(); } ctx.strokeStyle = w.snow ? 'rgba(255,255,255,.9)' : 'rgba(200,220,255,.55)'; ctx.fillStyle = 'rgba(255,255,255,.9)'; if (w.snow && !w.rain) { ctx.beginPath(); ctx.arc(d[0] * W, d[1] * H, 1.6 * d[2], 0, 7); ctx.fill(); } else { ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(d[0] * W, d[1] * H); ctx.lineTo(d[0] * W - 2, d[1] * H + 9 * d[2]); ctx.stroke(); } }
    if (w.storm) { if (flash <= 0 && Math.random() < 0.004) flash = 1; if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); flash -= dt * 3; } }
    // (Fog: a pale veil over the whole window, thickest low down, with slow drifting banks; greyer at night.)
    if (w.fog) {
      const f = elev < -4 ? [120, 126, 140] : [214, 218, 226]; const fg = ctx.createLinearGradient(0, 0, 0, H);
      fg.addColorStop(0, `rgba(${f},.35)`); fg.addColorStop(0.5, `rgba(${f},.6)`); fg.addColorStop(1, `rgba(${f},.85)`); ctx.fillStyle = fg; ctx.fillRect(0, 0, W, H);
      for (let b = 0; b < 3; b++) { const y = H * (0.45 + b * 0.18); const x = ((t / (24000 + b * 9000) + b * 0.37) % 1.6 - 0.3) * W; const bg = ctx.createRadialGradient(x, y, 4, x, y, W * 0.45); bg.addColorStop(0, `rgba(${f},.45)`); bg.addColorStop(1, `rgba(${f},0)`); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); }
    }
    canvas.dataset.elev = elev.toFixed(1); canvas.dataset.weather = Object.entries(w).filter(([k, v]) => k !== 'cloud' && v).map(([k]) => k).join(' ') || (w.cloud > 0.5 ? 'cloudy' : 'clear');
  }
  raf = requestAnimationFrame(paint);
  return { stop: () => cancelAnimationFrame(raf) };
}
