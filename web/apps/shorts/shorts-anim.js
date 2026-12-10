// Video Shorts' animations: any moment of the video drawn on a canvas (2D, a normal canvas or an OffscreenCanvas),
// from the photos, the preset, the time and the music's beats. The same drawing makes the live preview, the MP4 and
// the GIF, frame by frame. Each photo gets an equal share of the video (on the beat where the preset follows it).

/** The presets: [id, name, what it does]. */
export const PRESETS = [
  ['kenburns', 'Ken Burns', 'Slow zoom and pan, soft crossfades'], ['slide', 'Slide', 'Each photo slides in over the last'],
  ['beatzoom', 'Beat Zoom', 'Punches in on every beat'], ['flash', 'Flash Cuts', 'Fast cuts on the beat with a white flash'],
  ['spin', 'Spin In', 'Each photo spins and grows into place'], ['polaroid', 'Polaroids', 'Photos drop onto a pile, framed in white'],
  ['carousel', 'Carousel', 'Photos glide past side by side'], ['float', 'Dreamy', 'A gentle float with a soft glow'],
];
export const SIZES = [['9:16', 'Story · 9:16', 720, 1280], ['1:1', 'Square · 1:1', 1080, 1080], ['16:9', 'Wide · 16:9', 1280, 720]];

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const easeOut = (x) => 1 - (1 - clamp(x)) ** 3;
export const easeInOut = (x) => { const c = clamp(x); return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2; };
const easeBack = (x) => { const c = clamp(x); const k = 1.70158; return 1 + (k + 1) * (c - 1) ** 3 + k * (c - 1) ** 2; };

/** Which photo is showing at `t` and how far through its share: { i, p (0-1), start, len }. */
export function slotAt(t, n, dur = 10) { const len = dur / Math.max(1, n); const i = Math.min(n - 1, Math.floor(t / len)); return { i, p: (t - i * len) / len, start: i * len, len }; }
/** Time since the last beat (seconds), and its index; with no beats, a 120 BPM grid. */
export function sinceBeat(t, beats) { const b = beats?.length ? beats : Array.from({ length: 40 }, (_, k) => k * 0.5); let k = 0; for (let j = 0; j < b.length; j++) if (b[j] <= t) k = j; return { since: t - b[k], k }; }

/** A photo drawn to fill a box (cropped, never stretched), scaled `s` about its centre, moved by (dx, dy) of the box. */
function cover(ctx, img, x, y, w, h, s = 1, dx = 0, dy = 0) {
  const iw = img.width; const ih = img.height; const k = Math.max(w / iw, h / ih) * s; const dw = iw * k; const dh = ih * k;
  ctx.drawImage(img, x + (w - dw) / 2 + dx * w, y + (h - dh) / 2 + dy * h, dw, dh);
}
function contain(ctx, img, cx, cy, maxW, maxH) { const k = Math.min(maxW / img.width, maxH / img.height); const w = img.width * k; const h = img.height * k; ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h); return { w, h }; }

/**
 * One frame. `imgs`: drawable images (ImageBitmap / canvas / img), `preset` an id, `t` seconds, `opts`: { beats,
 * caption, dur (10) }.
 */
export function drawFrame(ctx, W, H, imgs, preset, t, { beats = [], caption = '', dur = 10 } = {}) {
  const n = imgs.length; ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#0b0b10'; ctx.fillRect(0, 0, W, H);
  if (!n) { ctx.restore(); return; }
  const { i, p, len } = slotAt(t, n, dur); const img = imgs[i]; const prev = imgs[(i - 1 + n) % n]; const fadeIn = Math.min(0.6, len * 0.3);
  const since = t - i * len;
  switch (preset) {
    case 'slide': {
      if (i > 0) cover(ctx, prev, 0, 0, W, H);
      const x = i > 0 ? (1 - easeOut(since / 0.5)) * W : 0; ctx.save(); ctx.translate(x, 0); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 30; cover(ctx, img, 0, 0, W, H, 1.02 + 0.04 * p); ctx.restore();
      break;
    }
    case 'beatzoom': {
      const { since: sb } = sinceBeat(t, beats); const punch = 1 + 0.08 * Math.exp(-sb * 7);
      cover(ctx, img, 0, 0, W, H, (1.04 + 0.06 * p) * punch);
      break;
    }
    case 'flash': {
      const { since: sb, k } = sinceBeat(t, beats); const pic = imgs[k % n]; cover(ctx, pic, 0, 0, W, H, 1.06 - 0.04 * clamp(sb / 0.5));
      const a = Math.exp(-sb * 10) * 0.85; if (a > 0.01) { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(0, 0, W, H); }
      break;
    }
    case 'spin': {
      if (i > 0) { ctx.globalAlpha = 1 - clamp(since / 0.6); cover(ctx, prev, 0, 0, W, H); ctx.globalAlpha = 1; }
      const q = easeBack(since / 0.8); ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate((1 - clamp(since / 0.8)) * -Math.PI / 2); ctx.scale(0.3 + 0.7 * q, 0.3 + 0.7 * q); ctx.translate(-W / 2, -H / 2);
      ctx.globalAlpha = clamp(since / 0.3); cover(ctx, img, 0, 0, W, H, 1 + 0.05 * p); ctx.restore();
      break;
    }
    case 'polaroid': {
      ctx.fillStyle = '#e9e4da'; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.25; cover(ctx, img, 0, 0, W, H, 1.2); ctx.globalAlpha = 1;
      for (let k = 0; k <= i; k++) {
        const s = k === i ? clamp(since / 0.7) : 1; const e = easeOut(s); const rot = ((k * 37) % 13 - 6) * (Math.PI / 180);
        const pw = Math.min(W, H) * 0.72; const ph = pw * 1.18; const y = H / 2 - (1 - e) * H * 0.9;
        ctx.save(); ctx.translate(W / 2 + ((k * 53) % 40 - 20) * (W / 720), y); ctx.rotate(rot * e); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
        ctx.fillStyle = '#fff'; ctx.fillRect(-pw / 2, -ph / 2, pw, ph); ctx.shadowColor = 'transparent';
        const m = pw * 0.06; ctx.beginPath(); ctx.rect(-pw / 2 + m, -ph / 2 + m, pw - 2 * m, pw - 2 * m); ctx.clip(); cover(ctx, imgs[k], -pw / 2 + m, -ph / 2 + m, pw - 2 * m, pw - 2 * m); ctx.restore();
      }
      break;
    }
    case 'carousel': {
      const cw = W * 0.78; const gap = W * 0.06; const pos = (t / dur) * (n - 1) * (cw + gap);
      for (let k = 0; k < n; k++) {
        const x = W / 2 - cw / 2 + k * (cw + gap) - pos; if (x > W || x + cw < 0) continue;
        const centre = 1 - Math.min(1, Math.abs(x + cw / 2 - W / 2) / W); const s = 0.86 + 0.14 * centre;
        ctx.save(); ctx.translate(x + cw / 2, H / 2); ctx.scale(s, s); ctx.globalAlpha = 0.5 + 0.5 * centre;
        ctx.beginPath(); const ch = H * 0.7; const r = 28; ctx.roundRect?.(-cw / 2, -ch / 2, cw, ch, r) ?? ctx.rect(-cw / 2, -ch / 2, cw, ch); ctx.clip(); cover(ctx, imgs[k], -cw / 2, -ch / 2, cw, ch); ctx.restore();
      }
      break;
    }
    case 'float': {
      cover(ctx, img, 0, 0, W, H, 1.12 + 0.03 * Math.sin(t * 1.3), 0.015 * Math.sin(t * 0.9), 0.015 * Math.cos(t * 0.7));
      if (i > 0 && since < fadeIn * 1.5) { ctx.globalAlpha = 1 - since / (fadeIn * 1.5); cover(ctx, prev, 0, 0, W, H, 1.15); ctx.globalAlpha = 1; }
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(255,240,220,0)'); g.addColorStop(1, 'rgba(20,10,40,.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.12 + 0.05 * Math.sin(t * 2); ctx.fillStyle = '#ffe9c7'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      break;
    }
    case 'kenburns': default: {
      const z = (k, q) => (k % 2 ? 1.18 - 0.14 * q : 1.04 + 0.14 * q); const pan = (k, q) => ((k % 3) - 1) * 0.04 * (q - 0.5);
      if (i > 0 && since < fadeIn) { cover(ctx, prev, 0, 0, W, H, z(i - 1, 1 + since / len), pan(i - 1, 1)); ctx.globalAlpha = since / fadeIn; }
      cover(ctx, img, 0, 0, W, H, z(i, p), pan(i, p), pan(i + 1, p) * 0.6); ctx.globalAlpha = 1;
      break;
    }
  }
  if (caption) {
    const size = Math.round(Math.min(W, H) * 0.07); ctx.font = `800 ${size}px system-ui, -apple-system, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const words = caption.split(/\s+/); const lines = []; let line = '';
    for (const w of words) { const tryL = line ? `${line} ${w}` : w; if (ctx.measureText(tryL).width > W * 0.86 && line) { lines.push(line); line = w; } else line = tryL; }
    if (line) lines.push(line);
    const a = clamp(t / 0.5) * clamp((dur - t) / 0.4); ctx.globalAlpha = a; const y0 = H * 0.86 - (lines.length - 1) * size * 1.15;
    lines.slice(0, 3).forEach((l, k) => { ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineJoin = 'round'; ctx.strokeText(l, W / 2, y0 + k * size * 1.15); ctx.fillStyle = '#fff'; ctx.fillText(l, W / 2, y0 + k * size * 1.15); });
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
