// Video Shorts (Creativity): a 10-second video or GIF from your photos. Pick photos (in order), a shape (story,
// square or wide), an animation and music (original tracks made on the phone by the app, free to use anywhere, or a
// file of your own with the 10 seconds you choose), add a caption if you like, preview it, then make an MP4 (with the
// music) or a GIF. Everything happens on the phone. shorts-anim.js draws it; shorts-audio.js makes the music;
// shorts-make.js encodes it.
import { css, el, fill, store } from '../../lib/dom.js';
import { icon } from '../../lib/icon.js';
import { canShareFiles, shareFiles, downloadBlob, formatBytes } from '../../lib/files.js';
import { PRESETS, SIZES, drawFrame } from './shorts-anim.js';
import { TRACKS, renderTrack, trimAudio, beatsOf } from './shorts-audio.js';

css(new URL('./shorts.css', import.meta.url));
const KEY = 'cc.shorts';
const DUR = 10;

export function mount(host) {
  const prefs = { preset: 'kenburns', size: '9:16', track: 'upbeat', caption: '', ...(store.json(KEY, null) ?? {}) };
  const keep = () => store.set(KEY, JSON.stringify(prefs));
  const photos = []; // [{ name, img, url }]
  let own = null; // { name, data (ArrayBuffer), duration, start }
  const tracks = new Map(); // id → { buffer, beats }
  let playing = null; let raf = 0; let busy = ''; let result = null; let abort = null; let msg = '';
  const root = el('div', { class: 'sh' }); host.append(root);
  const size = () => SIZES.find((s) => s[0] === prefs.size) ?? SIZES[0];

  async function music() {
    if (prefs.track === 'own' && own) { const key = `own:${own.start}`; if (!tracks.has(key)) tracks.set(key, await trimAudio(own.data, own.start, DUR)); return tracks.get(key); }
    const id = prefs.track === 'own' ? 'none' : prefs.track;
    if (!tracks.has(id)) tracks.set(id, await renderTrack(id, DUR));
    return tracks.get(id);
  }

  // ---------- the preview: the animation, with the music ----------
  const canvas = el('canvas', { class: 'sh-canvas', 'aria-label': 'Preview' });
  function sizeCanvas() { const [, , W, H] = size(); const k = Math.min(1, 300 / Math.max(W, H)) * (globalThis.devicePixelRatio > 1 ? 2 : 1); canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); canvas.dataset.shape = prefs.size; }
  const still = (t = 1.2) => { const ctx = canvas.getContext('2d'); const m = tracks.get(prefs.track === 'own' && own ? `own:${own.start}` : prefs.track); drawFrame(ctx, canvas.width, canvas.height, photos.map((p) => p.img), prefs.preset, t, { beats: m?.beats ?? beatsOf(120, DUR), caption: prefs.caption }); };
  function stop() { cancelAnimationFrame(raf); raf = 0; try { playing?.src.stop(); } catch { /* already */ } playing?.ctx.close().catch(() => {}); playing = null; drawControls(); }
  async function play() {
    if (!photos.length) return; stop();
    const m = await music(); const ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); const src = ctx.createBufferSource(); src.buffer = m.buffer; src.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.05; src.start(t0); playing = { ctx, src }; drawControls();
    const tick = () => { const t = ctx.currentTime - t0; if (t >= DUR) { stop(); still(); return; } drawFrame(canvas.getContext('2d'), canvas.width, canvas.height, photos.map((p) => p.img), prefs.preset, Math.max(0, t), { beats: m.beats, caption: prefs.caption }); raf = requestAnimationFrame(tick); };
    tick();
  }
  const controls = el('div', { class: 'sh-play' });
  function drawControls() {
    fill(controls, el('button', { type: 'button', class: 'btn primary', disabled: !photos.length ? true : null, onclick: () => (playing ? stop() : play()) }, icon(playing ? 'pause' : 'play', { size: 18 }), playing ? ' Stop' : ' Preview with music'));
  }

  // ---------- making it ----------
  async function make(kind) {
    if (!photos.length) { msg = 'Add a photo first.'; draw(); return; }
    stop(); abort = new AbortController(); busy = kind === 'gif' ? 'Making the GIF…' : 'Making the video…'; result = null; draw();
    const [, , W, H] = size(); const onProgress = (p) => { const b = root.querySelector('.sh-progress'); if (b) { b.value = p; b.textContent = `${Math.round(p * 100)}%`; } };
    try {
      const M = await import('./shorts-make.js'); const m = await music(); const imgs = photos.map((p) => p.img);
      let blob;
      if (kind === 'gif') blob = await M.makeGif({ imgs, preset: prefs.preset, W, H, beats: m.beats, caption: prefs.caption, onProgress, signal: abort.signal });
      else {
        const sup = await M.videoSupport(); if (!sup.ok) throw new Error(`${sup.why} A GIF still works.`);
        blob = await M.makeMp4({ imgs, preset: prefs.preset, W, H, audio: prefs.track === 'none' ? null : m.buffer, beats: m.beats, caption: prefs.caption, onProgress, signal: abort.signal });
      }
      const name = `Short ${new Date().toLocaleDateString('en-CA')}.${kind === 'gif' ? 'gif' : 'mp4'}`;
      result?.url && URL.revokeObjectURL(result.url); result = { kind, blob, name, url: URL.createObjectURL(blob) }; msg = '';
    } catch (e) { msg = e.name === 'AbortError' ? 'Stopped.' : `Couldn't make it: ${e.message}`; }
    busy = ''; abort = null; draw();
  }

  // ---------- the screen ----------
  function photosCard() {
    const pick = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
      const files = [...pick.files]; pick.value = ''; if (!files.length) return; busy = 'Loading photos…'; draw();
      const { loadImage } = await import('./shorts-make.js');
      for (const f of files.slice(0, 20 - photos.length)) { try { photos.push({ name: f.name, img: await loadImage(f), url: URL.createObjectURL(f) }); } catch { msg = `${f.name} couldn't be read.`; } }
      busy = ''; draw();
    } });
    const move = (k, d) => { const j = k + d; if (j < 0 || j >= photos.length) return; [photos[k], photos[j]] = [photos[j], photos[k]]; draw(); };
    return el('section', { class: 'card sh-photos', 'aria-label': 'Photos' },
      el('div', { class: 'card-head' }, el('h2', { text: `Photos${photos.length ? ` · ${photos.length}` : ''}` }), pick, el('button', { type: 'button', class: 'btn small-btn primary', text: '＋ Add photos', onclick: () => pick.click() })),
      photos.length ? el('ol', { class: 'sh-thumbs' }, photos.map((p, k) => el('li', {}, el('img', { src: p.url, alt: p.name }),
        el('div', { class: 'sh-thumb-acts' }, el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${p.name} earlier`, disabled: k === 0 ? true : null, onclick: () => move(k, -1) }, icon('chevron-left', { size: 14 })),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${p.name}`, onclick: () => { URL.revokeObjectURL(p.url); photos.splice(k, 1); draw(); } }, icon('x', { size: 14 })),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Move ${p.name} later`, disabled: k === photos.length - 1 ? true : null, onclick: () => move(k, 1) }, icon('chevron-right', { size: 14 })))))) :
        el('p', { class: 'small muted', text: 'Add one or more photos (up to 20). Each gets an equal share of the 10 seconds, in the order shown.' }));
  }
  function choices(label, list, cur, set, sub = null) {
    return el('div', { class: 'sh-choices', role: 'radiogroup', 'aria-label': label }, list.map(([id, name, note]) => el('button', { type: 'button', role: 'radio', class: `sh-choice${cur === id ? ' on' : ''}`, 'aria-checked': String(cur === id), onclick: () => set(id) }, el('strong', { text: name }), sub !== false && note ? el('span', { class: 'small muted', text: note }) : null)));
  }
  function musicCard() {
    const file = el('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav,.aac,.ogg', hidden: true, onchange: async () => {
      const f = file.files[0]; file.value = ''; if (!f) return; busy = 'Reading the audio…'; draw();
      try { const data = await f.arrayBuffer(); const t = await trimAudio(data, 0, DUR); own = { name: f.name, data, duration: t.duration, start: 0 }; tracks.set('own:0', t); prefs.track = 'own'; keep(); msg = ''; } catch (e) { msg = `That audio couldn't be read (${e.message}).`; }
      busy = ''; draw();
    } });
    const start = own ? el('input', { type: 'range', min: '0', max: String(Math.max(0, Math.floor(own.duration - DUR))), step: '1', value: String(own.start), 'aria-label': 'Start the music at' }) : null;
    start?.addEventListener('change', () => { own.start = Number(start.value); draw(); });
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    return el('section', { class: 'card', 'aria-label': 'Music' }, el('h2', { text: 'Music' }),
      choices('Music', [...TRACKS.map(([id, name, mood]) => [id, name, mood]), ...(own ? [['own', own.name.replace(/\.[^.]+$/, ''), 'Your file']] : [])], prefs.track, (id) => { prefs.track = id; keep(); stop(); draw(); }),
      own && prefs.track === 'own' ? el('label', { class: 'field' }, el('span', { text: `Use ${fmt(own.start)}–${fmt(own.start + DUR)} of ${fmt(own.duration)}` }), start) : null,
      el('div', { class: 'row wrap' }, file, el('button', { type: 'button', class: 'btn small-btn', text: '🎵 Use my own audio', onclick: () => file.click() })),
      el('p', { class: 'small muted', text: 'The tracks are made by this app on your phone: original music, free to use anywhere. With your own audio, use music you have the rights to share.' }));
  }
  function draw() {
    sizeCanvas();
    fill(root,
      photosCard(),
      el('section', { class: 'card sh-stage', 'aria-label': 'Preview' }, el('div', { class: 'sh-canvas-wrap' }, canvas), controls),
      el('section', { class: 'card', 'aria-label': 'Shape' }, el('h2', { text: 'Shape' }), choices('Shape', SIZES.map(([id, name]) => [id, name]), prefs.size, (id) => { prefs.size = id; keep(); draw(); }, false)),
      el('section', { class: 'card', 'aria-label': 'Animation' }, el('h2', { text: 'Animation' }), choices('Animation', PRESETS, prefs.preset, (id) => { prefs.preset = id; keep(); draw(); if (photos.length) play(); })),
      musicCard(),
      el('section', { class: 'card', 'aria-label': 'Caption' }, el('label', { class: 'field' }, el('span', { text: 'Caption (optional)' }), (() => { const i = el('input', { type: 'text', maxlength: '80', value: prefs.caption, placeholder: 'Summer 2026 ☀️' }); i.addEventListener('input', () => { prefs.caption = i.value; keep(); if (!playing) still(); }); return i; })())),
      el('section', { class: 'card sh-make', 'aria-label': 'Make it' },
        busy ? [el('p', { class: 'sh-busy', role: 'status', text: busy }), busy.startsWith('Making') ? el('progress', { class: 'sh-progress', max: '1', value: '0' }) : null, abort ? el('button', { type: 'button', class: 'btn ghost small-btn', text: 'Stop', onclick: () => abort?.abort() }) : null]
          : el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', disabled: !photos.length ? true : null, onclick: () => make('mp4') }, icon('clapperboard', { size: 18 }), ' Make 10 s video'), el('button', { type: 'button', class: 'btn', disabled: !photos.length ? true : null, onclick: () => make('gif') }, icon('image', { size: 18 }), ' Make GIF')),
        msg ? el('p', { class: 'small sh-msg', role: 'status', text: msg }) : null,
        result ? el('div', { class: 'sh-result' },
          result.kind === 'gif' ? el('img', { src: result.url, alt: 'Your GIF', class: 'sh-out' }) : el('video', { src: result.url, controls: true, playsinline: true, class: 'sh-out' }),
          el('p', { class: 'small muted', text: `${result.name} · ${formatBytes(result.blob.size)}` }),
          el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Save / Share', onclick: async () => { const f = new File([result.blob], result.name, { type: result.blob.type }); if (canShareFiles([f])) { try { await shareFiles([f], result.name); } catch { /* closed */ } } else downloadBlob(result.blob, result.name); } }),
            el('button', { type: 'button', class: 'btn ghost', text: 'Download', onclick: () => downloadBlob(result.blob, result.name) }))) : null));
    drawControls(); if (photos.length && !playing) { music().then(() => { if (!playing) still(); }).catch(() => {}); still(); }
  }
  draw();
  return () => { stop(); for (const p of photos) URL.revokeObjectURL(p.url); if (result?.url) URL.revokeObjectURL(result.url); abort?.abort(); };
}
