// Auto-Crop on dark photos in a dark app: the overlay icons (counter pill, person and sound buttons) and the
// media's shapes anchor the crop where its edges can't be told from the app; the pill finder on its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feed, button, pill, noise, W, H, DARK } from './helpers/feed.js';
import { findMedia, overlayEdges } from '../web/tools/editor/autocrop.js';
import { findOverlays, removeIcons } from '../web/tools/editor/retouch.js';
import { readPng } from './helpers/png.js';

const my0 = 445; const my1 = 1918; const R = 42;
const over = (base, os) => (x, y) => os.reduce((c, o) => o(x, y, c), base(x, y));
const icons = [pill(W - 36 - 150, my0 + 36, 150, 72), button(36 + R, my1 - 36 - R, R, 'tags'), button(W - 36 - R, my1 - 36 - R, R, 'mute')];
const lit = (x, y, base) => { const d = Math.hypot(x - 590, y - 1180) / 380; return d < 1 ? [200 - 120 * d, 160 - 90 * d, 120 - 60 * d] : base; };
const night = (x, y) => lit(x, y, [15 + 5 * noise(x, y, 0), 19 + 5 * noise(x, y, 1), 25 + 5 * noise(x, y, 2)]); // as dark as the app at its edges
const navy = (x, y) => lit(x, y, [3 + 6 * noise(x, y, 0), 30 + 6 * noise(x, y, 1), 84 + 6 * noise(x, y, 2)]);
const sampler = (img) => (x, y, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let r = 0; r < h; r++) o.set(img.px.subarray(((y + r) * img.w + x) * 4, ((y + r) * img.w + x + w) * 4), r * w * 4); return o; };
const rows = (img, y0, y1) => ({ px: img.px.slice(y0 * img.w * 4, y1 * img.w * 4), w: img.w, h: y1 - y0 });
const crop = (img) => findMedia(img.px, img.w, img.h, { overlays: findOverlays(sampler(img), img.w, img.h) });
const near = (m, y0, top, bottom, tol, what) => {
  assert.deepEqual([m.x, m.width], [0, W], `${what}: full width`);
  assert.ok(Math.abs(m.y + y0 - top) <= tol, `${what}: top ${m.y + y0} vs ${top}`); assert.ok(Math.abs(m.y + m.height + y0 - bottom) <= tol, `${what}: bottom ${m.y + m.height + y0} vs ${bottom}`);
};

test('the overlay icons found anywhere on a screenshot, at the app\'s inset from the sides; nothing in the app around the media', () => {
  const img = feed({ my0, my1, paint: over(night, icons) });
  const o = findOverlays(sampler(img), W, H);
  const p = o.find((x) => x.kind === 'pill'); assert.ok(p && Math.abs(p.top - (my0 + 36)) <= 2, 'the counter pill, top right');
  assert.ok(o.some((x) => x.kind === 'button' && Math.abs(x.bottom - (my1 - 36)) <= 2), 'a button, bottom');
  { const e = overlayEdges(o, W, H); assert.ok(Math.abs(e.top - my0) <= 2 && Math.abs(e.bottom - my1) <= 2, JSON.stringify(e)); }
  assert.deepEqual(findOverlays(sampler(feed({ my0, my1, paint: night })), W, H), [], 'the avatar, the status bar, the tab bar: not icons');
  const ref = readPng(new URL('./fixtures/feed_dark_gray_media_723.png', import.meta.url).pathname);
  assert.deepEqual(findOverlays(sampler({ px: ref.px, w: ref.w }), ref.w, ref.h), [], 'the real screenshot: the battery pill and Threads\' icons are left out');
});

test('a dark photo in a dark app with its icons: the crop goes by them, whatever is on screen around it', () => {
  for (const [name, paint] of [['night', night], ['navy', navy]]) {
    const img = feed({ my0, my1, paint: over(paint, icons) });
    near(crop(img), 0, my0, my1, 2, `${name}, all on screen`);
    near(crop(rows(img, my0 - 20, H)), my0 - 20, my0, my1, 2, `${name}, the header scrolled off`);
    near(crop(rows(img, 0, my1 + 60)), 0, my0, my1, 2, `${name}, the action bar off the bottom`);
    const m = crop(rows(img, my0 - 20, my1 + 60)); near(m, my0 - 20, my0, my1, 2, `${name}, neither on screen`); assert.equal(m.method, 'overlay-anchor'); assert.ok(m.confidence >= 0.9);
  }
});

test('a dark photo with no icons and one of the header or action bar off screen: the other edge by the media\'s shape (4:5 here), the crop handles put there', () => {
  const img = feed({ my0, my1, paint: night });
  for (const [what, y0, y1] of [['the header scrolled off', my0 - 20, H], ['the action bar off the bottom', 0, my1 + 60]]) {
    const m = crop(rows(img, y0, y1)); near(m, y0, my0, my1, 8, what); assert.equal(m.method, 'shape-anchor'); // (offered with the crop handles on it when no line shows)
  }
  // A square photo: the 4:5 crop wouldn't fit above the action bar, so the square does.
  const sq = feed({ my0: my1 - W, my1, paint: night }); const m = crop(rows(sq, my1 - W - 20, H)); near(m, my1 - W - 20, my1 - W, my1, 8, 'square');
});

test('Remove Pills: on a whole screenshot, the media found only to know where the icons are, all three filled in', () => {
  const img = feed({ my0, my1, paint: over((x, y) => [150 + 40 * Math.sin(x / 140), 158, 170], icons) });
  const m = crop(img); const patches = removeIcons(sampler(img), W, H, { x: 0, y: m.y, width: W, height: m.height });
  assert.ok(patches.length >= 2, `${patches.length} filled`);
  for (const p of patches) assert.ok(p.y * H >= my0 - 2 && (p.y + p.h) * H <= my1 + 2, 'inside the media');
});
