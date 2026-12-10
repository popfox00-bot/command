// Synthetic phone screenshots for Auto-Crop and the pill remover: a feed (status bar, banner, header, media, dots,
// action bar, caption, next post, tab bar) painted with known coordinates, and Instagram-style overlay buttons and
// the carousel counter pill to put on the media.
// ---------- a tiny painter ----------

export function canvas(w, h, color) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = color[0]; px[i * 4 + 1] = color[1]; px[i * 4 + 2] = color[2]; px[i * 4 + 3] = 255; }
  return { px, w, h };
}
export function rect(img, x0, y0, x1, y1, paint) {
  for (let y = Math.max(0, y0); y < Math.min(img.h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(img.w, x1); x++) {
    const c = typeof paint === 'function' ? paint(x, y) : paint;
    const i = (y * img.w + x) * 4; img.px[i] = c[0]; img.px[i + 1] = c[1]; img.px[i + 2] = c[2];
  }
}
export function circle(img, cx, cy, r, color) { rect(img, cx - r, cy - r, cx + r, cy + r, (x, y) => ((x - cx) ** 2 + (y - cy) ** 2 <= r * r ? color : null) ?? pixel(img, x, y)); }
function roundRect(img, x0, y0, x1, y1, r, paint) {
  rect(img, x0, y0, x1, y1, (x, y) => {
    const cx = x < x0 + r ? x0 + r : x >= x1 - r ? x1 - r - 1 : x; const cy = y < y0 + r ? y0 + r : y >= y1 - r ? y1 - r - 1 : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r ? (typeof paint === 'function' ? paint(x, y) : paint) : pixel(img, x, y);
  });
}
const pixel = (img, x, y) => { const i = (y * img.w + x) * 4; return [img.px[i], img.px[i + 1], img.px[i + 2]]; };
/** A line of "text": glyph-sized blocks with letter and word gaps. */
function text(img, x0, y0, x1, size, color) { for (let x = x0, k = 0; x < x1; k++) { const word = 4 + (k % 4); for (let c = 0; c < word && x < x1; c++, x += Math.round(size * 0.7)) rect(img, x, y0, x + Math.round(size * 0.5), y0 + size, color); x += size; } }
// Deterministic noise and textures.
export const noise = (x, y, k) => ((((x * 73856093) ^ (y * 19349663) ^ (k * 83492791)) >>> 0) % 1000) / 1000;
export const textured = (x, y) => [110 + 70 * Math.sin(x / 37) + 30 * noise(x, y, 0), 120 + 60 * Math.cos(y / 53) + 30 * noise(x, y, 1), 90 + 80 * Math.sin((x + y) / 71) + 30 * noise(x, y, 2)];
const gradient = (y0, y1) => (x, y) => { const t = (y - y0) / (y1 - y0); return [60 + 150 * t, 140 - 60 * t, 200 - 120 * t]; };

export const DARK = [13, 17, 23]; // #0d1117
export const W = 1179; export const H = 2556;

/**
 * A feed screenshot, iPhone size. Media at [mx0, mx1) × [my0, my1) painted with `paint`.
 * Everything else is app chrome: status bar, "Try Muse" banner, account header, carousel dots,
 * action bar with counts, caption and timestamp, the next post's header and media, a floating tab bar.
 */
export function feed({ chrome = DARK, ink = [235, 235, 235], my0 = 445, my1 = 1918, mx0 = 0, mx1 = W, paint = textured, card = 0, tabBar = true, nextPost = true } = {}) {
  const img = canvas(W, H, chrome);
  text(img, 140, 45, 260, 36, ink); rect(img, 940, 50, 1100, 80, ink);                       // status bar
  roundRect(img, 98, 110, 1082, 210, 30, [79, 91, 230]); text(img, 480, 145, 700, 30, [255, 255, 255]); // "Try Muse"
  // As in the app, the header sits a fixed distance above the media and the action bar a fixed
  // distance below it, whatever the media's size.
  const a = my1 + 102;
  circle(img, 80, my0 - 75, 48, [200, 170, 90]); text(img, 160, my0 - 93, 400, 36, ink);    // header
  for (const y of [my0 - 87, my0 - 75, my0 - 63]) rect(img, 1080, y, 1140, y + 6, ink);
  if (card) roundRect(img, mx0, my0, mx1, my1, card, paint); else rect(img, mx0, my0, mx1, my1, paint); // media
  for (const x of [570, 600, 630]) circle(img, x, my1 + 47, 8, x === 570 ? [88, 101, 242] : [90, 90, 90]); // dots
  for (const x of [40, 250, 400, 550]) { roundRect(img, x, a, x + 56, a + 56, 14, ink); text(img, x + 70, a + 12, x + 120, 34, ink); }
  roundRect(img, 1100, a, 1148, a + 56, 6, ink);                                              // action bar
  text(img, 36, a + 110, 900, 34, ink); text(img, 36, a + 175, 220, 28, [130, 130, 130]);  // caption, time
  if (nextPost) { circle(img, 80, a + 350, 40, [70, 110, 220]); text(img, 150, a + 332, 420, 34, ink); rect(img, 30, a + 430, 780, H, [242, 242, 242]); rect(img, 800, a + 430, W, H, [180, 160, 140]); }
  if (tabBar) { roundRect(img, 150, 2330, 1030, 2470, 70, [36, 38, 46]); for (const x of [230, 400, 570, 740, 910]) roundRect(img, x - 28, 2372, x + 28, 2428, 10, [220, 220, 220]); }
  return img;
}

/** An Instagram-style button: a 60% black disc with a white symbol (a speaker, or a person). */
export function button(cx, cy, r, kind) {
  return (x, y, under) => {
    const d = Math.hypot(x - cx, y - cy);
    if (d > r + 0.5) return under;
    const k = Math.max(0, Math.min(1, r + 0.5 - d));
    const dx = (x - cx) / r; const dy = (y - cy) / r;
    const symbol = kind === 'mute'
      ? (dx > -0.45 && dx < -0.1 && Math.abs(dy) < 0.22) || (dx >= -0.1 && dx < 0.15 && Math.abs(dy) < 0.22 + (dx + 0.1) * 1.4) || Math.abs(dx - dy * 0.9) < 0.06
      : Math.hypot(dx, dy + 0.18) < 0.2 || (dy > 0.1 && dy < 0.4 && Math.abs(dx) < 0.38 - (0.4 - dy) * 0.4);
    const c = symbol ? [255, 255, 255] : under.map((v) => v * 0.4);
    return under.map((v, i) => v * (1 - k) + c[i] * k);
  };
}

/** An Instagram-style counter pill ("2/5") at the top right: 60% black, round ends, white digits. */
export const pill = (x0, y0, pw, ph) => (x, y, under) => {
  const r = ph / 2; const cy = y0 + r; const qx = Math.min(x0 + pw - r, Math.max(x0 + r, x)); const d = Math.hypot(x - qx, y - cy);
  if (d > r + 0.5) return under;
  const k = Math.max(0, Math.min(1, r + 0.5 - d));
  const u = (x - x0) / pw; const v = (y - y0) / ph;
  const text = v > 0.3 && v < 0.7 && ((u > 0.3 && u < 0.36) || (u > 0.45 && u < 0.5 && Math.abs(v - 0.5) < 0.2) || (u > 0.6 && u < 0.7 && (v < 0.36 || Math.abs(v - 0.5) < 0.04 || v > 0.64 || u > 0.66)));
  const c = text ? [255, 255, 255] : under.map((t) => t * 0.4);
  return under.map((t, i) => t * (1 - k) + c[i] * k);
};

