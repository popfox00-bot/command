// Video Shorts' music: original tracks made on the phone by this code (Web Audio synthesis: drums from noise and
// swept sines, chords from detuned oscillators, plucks, bass), so every one is free to use anywhere, with nothing
// licensed or downloaded. Each track is rendered for exactly as long as the video, with its beat times (for
// animations that move to the music), and fades out at the end. Your own audio files are trimmed the same way.

/** The tracks: [id, name, mood, bpm]. */
export const TRACKS = [
  ['upbeat', 'Sunny Pop', 'Upbeat, bright', 118], ['lofi', 'Lo-fi Café', 'Chill, mellow', 84], ['cinematic', 'Big Reveal', 'Cinematic, building', 90],
  ['electro', 'Neon Drive', 'Electronic, driving', 126], ['acoustic', 'Morning Walk', 'Acoustic, happy', 104], ['ambient', 'Drift', 'Calm, dreamy', 70],
  ['hiphop', 'Block Party', 'Hip-hop beat', 92], ['none', 'No music', 'Silent', 120],
];
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
// Chord progressions (MIDI notes), one chord a bar.
const PROG = {
  upbeat: [[60, 64, 67], [67, 71, 74], [69, 72, 76], [65, 69, 72]], lofi: [[62, 65, 69, 72], [67, 71, 74, 77], [60, 64, 67, 71], [57, 60, 64, 67]],
  cinematic: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], electro: [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
  acoustic: [[67, 71, 74], [62, 66, 69], [64, 67, 71], [60, 64, 67]], ambient: [[60, 67, 71, 76], [57, 64, 67, 72], [65, 69, 72, 76], [62, 67, 69, 74]],
  hiphop: [[57, 60, 64, 67], [62, 65, 69, 72], [53, 57, 60, 64], [52, 55, 59, 62]],
};

/** Beat times (seconds) for a tempo over a length. */
export const beatsOf = (bpm, seconds) => { const out = []; for (let t = 0; t < seconds - 1e-6; t += 60 / bpm) out.push(Math.round(t * 1000) / 1000); return out; };

/**
 * A track rendered: `id` from TRACKS, `seconds` long. → { buffer (AudioBuffer, stereo 44.1 kHz), beats: [s], bpm }.
 * Needs OfflineAudioContext (every modern browser).
 */
export async function renderTrack(id, seconds = 10, sr = 44100) {
  const [, , , bpm] = TRACKS.find((t) => t[0] === id) ?? TRACKS[0];
  const Ctx = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  const ctx = new Ctx(2, Math.ceil(seconds * sr), sr);
  const beats = beatsOf(bpm, seconds);
  if (id === 'none') return { buffer: await ctx.startRendering(), beats, bpm };
  const master = ctx.createGain(); master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  // (The end: a fade over the last second.)
  master.gain.setValueAtTime(0.8, Math.max(0, seconds - 1.2)); master.gain.linearRampToValueAtTime(0.0001, seconds);
  const noise = (() => { const b = ctx.createBuffer(1, sr, sr); const d = b.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } return b; })();
  const env = (g, t, a, peak, d, end = 0.0001) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); };
  const out = (node, pan = 0) => { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p).connect(master); };
  const kick = (t, v = 1) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); env(g, t, 0.003, 0.9 * v, 0.28); o.connect(g); out(g); o.start(t); o.stop(t + 0.35); };
  const snare = (t, v = 1) => { const n = ctx.createBufferSource(); n.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7; const g = ctx.createGain(); env(g, t, 0.002, 0.45 * v, 0.18); n.connect(f).connect(g); out(g); n.start(t, Math.random() * 0.5); n.stop(t + 0.25);
    const o = ctx.createOscillator(); const og = ctx.createGain(); o.frequency.value = 190; env(og, t, 0.002, 0.25 * v, 0.08); o.connect(og); out(og); o.start(t); o.stop(t + 0.12); };
  const hat = (t, v = 1, open = false) => { const n = ctx.createBufferSource(); n.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); env(g, t, 0.001, 0.16 * v, open ? 0.22 : 0.05); n.connect(f).connect(g); out(g, 0.25); n.start(t, Math.random() * 0.5); n.stop(t + 0.3); };
  const pad = (notes, t, dur, { type = 'sawtooth', cut = 1800, vol = 0.07, attack = 0.4 } = {}) => {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + dur - 0.15); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    f.connect(g); out(g);
    for (const m of notes) for (const det of [-7, 7]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.05); }
  };
  const pluck = (m, t, { vol = 0.18, decay = 0.6, type = 'triangle', pan = 0 } = {}) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(m); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(600, t + decay); const g = ctx.createGain(); env(g, t, 0.004, vol, decay); o.connect(f).connect(g); out(g, pan); o.start(t); o.stop(t + decay + 0.05); };
  const bass = (m, t, dur, { vol = 0.28, type = 'sine' } = {}) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(m - 24); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(f).connect(g); out(g); o.start(t); o.stop(t + dur + 0.02); };
  const beat = 60 / bpm; const bar = beat * 4; const prog = PROG[id] ?? PROG.upbeat;
  for (let b = 0, t = 0; t < seconds; b++, t += bar) {
    const ch = prog[b % prog.length]; const root = ch[0];
    switch (id) {
      case 'upbeat':
        pad(ch, t, bar, { type: 'triangle', cut: 2600, vol: 0.06, attack: 0.05 });
        for (let k = 0; k < 4; k++) { kick(t + k * beat); if (k % 2) snare(t + k * beat, 0.8); hat(t + k * beat + beat / 2, 0.8); bass(root, t + k * beat, beat * 0.9); }
        for (let k = 0; k < 8; k++) pluck(ch[k % ch.length] + 12, t + (k * beat) / 2, { vol: 0.08, decay: 0.25, pan: k % 2 ? 0.3 : -0.3 });
        break;
      case 'lofi':
        pad(ch, t, bar, { type: 'triangle', cut: 900, vol: 0.09, attack: 0.08 });
        kick(t, 0.8); kick(t + beat * 2.5, 0.6); snare(t + beat, 0.5); snare(t + beat * 3, 0.5);
        for (let k = 0; k < 8; k++) hat(t + (k * beat) / 2 + (k % 2 ? beat * 0.08 : 0), 0.5);
        bass(root, t, beat * 1.8, { vol: 0.25 }); bass(ch[2], t + beat * 2, beat * 1.8, { vol: 0.22 });
        break;
      case 'cinematic':
        pad(ch, t, bar, { cut: 600 + 300 * b, vol: 0.06 + 0.012 * b, attack: 1.2 }); bass(root, t, bar, { vol: 0.3, type: 'triangle' });
        if (b >= 1) { kick(t, 1); kick(t + beat * 2, 0.7); }
        if (b >= 2) for (let k = 0; k < 4; k++) pluck(ch[k % ch.length] + 12, t + k * beat, { vol: 0.12, decay: 0.9, type: 'sine' });
        break;
      case 'electro':
        pad(ch, t, bar, { cut: 1400, vol: 0.045, attack: 0.02 });
        for (let k = 0; k < 4; k++) { kick(t + k * beat); hat(t + k * beat + beat / 2, 1, true); if (k % 2) snare(t + k * beat, 0.7); }
        for (let k = 0; k < 16; k++) pluck(ch[k % ch.length] + (k % 8 >= 4 ? 12 : 0), t + (k * beat) / 4, { vol: 0.07, decay: 0.12, type: 'sawtooth', pan: Math.sin(k) * 0.4 });
        for (let k = 0; k < 8; k++) bass(root, t + (k * beat) / 2, beat * 0.4, { vol: 0.22, type: 'sawtooth' });
        break;
      case 'acoustic':
        for (let k = 0; k < 8; k++) pluck([ch[0], ch[1], ch[2], ch[1] + 12][k % 4], t + (k * beat) / 2, { vol: 0.16, decay: 0.9, pan: -0.2 });
        bass(root, t, beat * 1.9, { vol: 0.2 }); bass(ch[2], t + beat * 2, beat * 1.9, { vol: 0.18 });
        hat(t + beat, 0.4); hat(t + beat * 3, 0.4); kick(t, 0.5); kick(t + beat * 2, 0.4);
        break;
      case 'ambient':
        pad(ch, t, bar + 0.6, { type: 'sine', cut: 2000, vol: 0.07, attack: 1.6 }); pad([ch[0] + 12], t, bar, { type: 'triangle', cut: 1200, vol: 0.03, attack: 2 });
        for (let k = 0; k < 3; k++) pluck(ch[(k * 2) % ch.length] + 12, t + k * beat * 1.33, { vol: 0.06, decay: 2, type: 'sine', pan: k - 1 });
        break;
      case 'hiphop':
        pad(ch, t, bar, { type: 'triangle', cut: 1100, vol: 0.06, attack: 0.03 });
        kick(t, 1); kick(t + beat * 1.75, 0.8); kick(t + beat * 2.5, 0.9); snare(t + beat, 1); snare(t + beat * 3, 1);
        for (let k = 0; k < 8; k++) hat(t + (k * beat) / 2, k % 2 ? 0.5 : 0.8);
        bass(root, t, beat * 1.5, { vol: 0.32 }); bass(root, t + beat * 2.5, beat, { vol: 0.28 });
        break;
      default: break;
    }
  }
  return { buffer: await ctx.startRendering(), beats, bpm };
}

/**
 * Your own audio file, for the video: `seconds` of it from `start` (seconds), stereo, faded in briefly and out over
 * the last second. → { buffer, beats: [] (unknown), duration (of the whole file) }.
 */
export async function trimAudio(arrayBuffer, start = 0, seconds = 10, sr = 44100) {
  const Ctx = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  const probe = new Ctx(2, 1, sr);
  const src = await new Promise((res, rej) => { const p = probe.decodeAudioData(arrayBuffer.slice(0), res, rej); p?.then?.(res, rej); });
  const from = Math.max(0, Math.min(start, Math.max(0, src.duration - 1)));
  const ctx = new Ctx(2, Math.ceil(seconds * sr), sr); const n = ctx.createBufferSource(); n.buffer = src; const g = ctx.createGain();
  g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(1, 0.05); g.gain.setValueAtTime(1, Math.max(0.05, seconds - 1)); g.gain.linearRampToValueAtTime(0.0001, seconds);
  n.connect(g).connect(ctx.destination); n.start(0, from);
  return { buffer: await ctx.startRendering(), beats: [], duration: src.duration };
}
