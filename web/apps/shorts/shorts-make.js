// Making the short: every frame drawn (shorts-anim.js) and encoded on the phone. MP4 (H.264 with AAC sound, through
// Mediabunny and the browser's own encoders, as Video Editor does), made faster than real time; or a GIF (no sound;
// gifenc, MIT), smaller and lower frame-rate. Both are checked for the right length before they're offered.
import { drawFrame } from './shorts-anim.js';
import { mb, ensureAac, videoSupport } from '../../tools/video/video-ops.js';

export { videoSupport };
const canceled = () => Object.assign(new Error('Stopped.'), { name: 'AbortError' });

/** The MP4: `imgs` drawn by `preset` over `dur` seconds at `fps`, `audio` (an AudioBuffer, or null). → Blob. */
export async function makeMp4({ imgs, preset, W, H, audio, beats, caption, dur = 10, fps = 30, onProgress = () => {}, signal } = {}) {
  const M = await mb(); if (audio) await ensureAac();
  if (!(await M.canEncodeVideo('avc', { width: W, height: H }))) throw new Error(`This phone can't encode H.264 at ${W}×${H}: try another shape.`);
  const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
  const canvas = new OffscreenCanvas(W, H); const ctx = canvas.getContext('2d');
  const vs = new M.CanvasSource(canvas, { codec: 'avc', bitrate: M.QUALITY_HIGH }); output.addVideoTrack(vs, { frameRate: fps });
  const as = audio ? new M.AudioBufferSource({ codec: 'aac', bitrate: M.QUALITY_HIGH }) : null; if (as) output.addAudioTrack(as);
  await output.start();
  const frames = Math.round(dur * fps);
  for (let f = 0; f < frames; f++) {
    if (signal?.aborted) { await output.cancel(); throw canceled(); }
    const t = f / fps; drawFrame(ctx, W, H, imgs, preset, t, { beats, caption, dur });
    await vs.add(t, 1 / fps); if (f % 10 === 0) onProgress(f / frames * (as ? 0.9 : 1));
  }
  if (as) await as.add(audio);
  vs.close(); as?.close(); await output.finalize(); onProgress(1);
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}

/** The GIF: `width` px wide (the shape kept), `fps` frames a second, a 256-colour palette for each frame. → Blob. */
export async function makeGif({ imgs, preset, W, H, beats, caption, dur = 10, fps = 12, width = 400, onProgress = () => {}, signal } = {}) {
  const G = await import('../../vendor/gifenc/gifenc.esm.js');
  const w = Math.round(Math.min(width, W) / 2) * 2; const h = Math.round((w * H) / W / 2) * 2;
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const gif = G.GIFEncoder(); const frames = Math.round(dur * fps); const delay = Math.round(1000 / fps);
  for (let f = 0; f < frames; f++) {
    if (signal?.aborted) throw canceled();
    drawFrame(ctx, w, h, imgs, preset, f / fps, { beats, caption, dur });
    const { data } = ctx.getImageData(0, 0, w, h); const palette = G.quantize(data, 256); const index = G.applyPalette(data, palette);
    gif.writeFrame(index, w, h, { palette, delay });
    onProgress((f + 1) / frames);
    if (f % 6 === 5) await new Promise((r) => setTimeout(r, 0)); // (the screen stays responsive)
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

/** A photo file as an image the canvas can draw, at most `max` px on its long side (big phone photos made light). */
export async function loadImage(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); if (k >= 1) return bmp;
  const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k)) : Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  return typeof c.transferToImageBitmap === 'function' ? c.transferToImageBitmap() : c;
}
