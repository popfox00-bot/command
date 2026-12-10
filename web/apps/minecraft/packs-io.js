// Resource Packs' shared pieces: Mojang's sample files (fetched once, then kept on the phone), PNGs out of a canvas,
// and a pack's icon.
import { SAMPLES } from './packs-core.js';

export const CACHE = 'cmd.mc-textures';
/** A file from Mojang's samples (kept on the phone after the first time, for building offline). */
export async function sample(path) {
  const url = SAMPLES + path; let c = null; try { c = await caches.open(CACHE); const hit = await c.match(url); if (hit) return hit; } catch { /* no cache here */ }
  const res = await fetch(url, { credentials: 'omit' }); if (!res.ok) throw new Error(`Mojang's ${path} (${res.status})`);
  try { await c?.put(url, res.clone()); } catch { /* full */ } return res;
}
export async function texture(path) { const blob = await (await sample(`textures/${path}.png`)).blob(); return createImageBitmap(blob); }
export const png = (canvas) => new Promise((ok) => canvas.toBlob((b) => ok(b), 'image/png'));
export const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
export const enc = (t) => new TextEncoder().encode(t);

/** The pack's icon: an isometric block in the pack's colour, on a dark tile. */
export async function packIcon(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 128, 128); bg.addColorStop(0, '#1f2937'); bg.addColorStop(1, '#0b1220'); g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
  const face = (pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
  face([[64, 22], [104, 44], [64, 66], [24, 44]], color); face([[24, 44], [64, 66], [64, 110], [24, 88]], `color-mix(in srgb, ${color} 70%, #000)`); face([[104, 44], [64, 66], [64, 110], [104, 88]], `color-mix(in srgb, ${color} 50%, #000)`);
  return bytes(await png(c));
}

