// Hearing a stretch of a song (its first or last 20 seconds), on the phone, no network: mono samples in, its sound
// summed up out. Tempo from the beat (spectral flux, a comb over 1-4 beats); key from the notes heard (spectral peaks
// 80-1000 Hz into a chromagram, against Temperley's key profiles: on real previews it lands on the key or a neighbour
// on the Camelot wheel); loudness (RMS in dB); vocals estimated from the main pitch gliding between notes, as voices
// do and pianos, guitars and most synths don't (an estimate, not a separation: tuned on real previews); brightness (the spectral
// centroid); and how much it fades in or out. Pure: Float32Array samples (any rate; 11025 Hz is plenty) → Features.

const FRAME = 2048; const HOP = 512;

/** In-place radix-2 FFT of re/im (length a power of two). */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len; const wr = Math.cos(ang); const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1; let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k; const b = a + len / 2; const tr = re[b] * cr - im[b] * ci; const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

const MAJOR = [0.748, 0.06, 0.488, 0.082, 0.67, 0.46, 0.096, 0.715, 0.104, 0.366, 0.057, 0.4];
const MINOR = [0.712, 0.084, 0.474, 0.618, 0.049, 0.46, 0.105, 0.747, 0.404, 0.067, 0.133, 0.33];
const corr = (a, b) => { const ma = a.reduce((s, x) => s + x, 0) / a.length; const mb = b.reduce((s, x) => s + x, 0) / b.length; let n = 0; let da = 0; let db = 0; for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return da && db ? n / Math.sqrt(da * db) : 0; };
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/** The key of a 12-bin chroma: { key (0-11, C=0), mode, strength (correlation) }. */
export function keyOf(chroma) {
  let best = { key: null, mode: 'major', strength: -1 };
  for (let k = 0; k < 12; k++) for (const [mode, prof] of [['major', MAJOR], ['minor', MINOR]]) {
    const rot = prof.map((_, i) => prof[(i - k + 12) % 12]); const r = corr(chroma, rot); if (r > best.strength) best = { key: k, mode, strength: r };
  }
  return best;
}

/** Beats per minute from an onset envelope (one value a hop): autocorrelation peak in 60-180 BPM, leaning to 85-160. */
export function tempoOf(env, sr) {
  const fps = sr / HOP; const n = env.length; if (n < fps * 4) return null;
  const mean = env.reduce((s, x) => s + x, 0) / n; const e = env.map((x) => x - mean);
  const ac = (lag) => { const l0 = Math.floor(lag); const f = lag - l0; let s = 0; for (let i = 0; i + l0 + 1 < n; i++) s += e[i] * (e[i + l0] * (1 - f) + e[i + l0 + 1] * f); return s / (n - l0); };
  let best = null;
  // (A comb: the beat lines up again at 2, 3 and 4 beats on, which pins its length far better than one beat does.)
  for (let bpm = 60; bpm <= 180; bpm += 0.25) {
    const lag = (60 / bpm) * fps; let score = 0; let k = 1;
    for (; k <= 4 && lag * k < n / 2; k++) score += ac(lag * k);
    score /= k - 1; if (!best || score > best.score) best = { bpm, score };
  }
  if (!best || best.score <= 0) return null;
  let bpm = best.bpm; while (bpm < 80) bpm *= 2; while (bpm > 165) bpm /= 2;
  return Math.round(bpm * 10) / 10;
}

/**
 * A stretch of a song heard: `samples` mono at `sr`; `at`: 'start' (how much it fades in) or 'end' (fades out).
 * → { bpm, key, mode, keyStrength, energy, vocal, bright, fade, db }.
 */
export function analyze(samples, sr, at = 'start') {
  const n = samples.length; const frames = Math.max(0, Math.floor((n - FRAME) / HOP) + 1);
  if (frames < 8) return null;
  const win = new Float32Array(FRAME); for (let i = 0; i < FRAME; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1));
  const re = new Float32Array(FRAME); const im = new Float32Array(FRAME); const half = FRAME / 2; const binHz = sr / FRAME;
  let prev = new Float32Array(half); const flux = new Float32Array(frames); const rms = new Float32Array(frames); const voiceEnv = new Float32Array(frames);
  const chroma = new Float64Array(12); let centroidSum = 0; let centroidW = 0; let voiceShare = 0; let shareN = 0;
  const pcOf = new Int8Array(half).fill(-1); const peaksAt = [];
  for (let b = 1; b < half; b++) { const f = b * binHz; if (f >= 80 && f <= 1000) pcOf[b] = ((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12; }
  const v0 = Math.ceil(250 / binHz); const v1 = Math.floor(3500 / binHz);
  for (let fr = 0; fr < frames; fr++) {
    const o = fr * HOP; let sq = 0;
    for (let i = 0; i < FRAME; i++) { const x = samples[o + i] ?? 0; sq += x * x; re[i] = x * win[i]; im[i] = 0; }
    rms[fr] = Math.sqrt(sq / FRAME);
    fft(re, im);
    const mag = new Float32Array(half); let tot = 0; let voice = 0; let fl = 0; let cen = 0;
    for (let b = 1; b < half; b++) {
      const m = Math.hypot(re[b], im[b]); mag[b] = m; tot += m; cen += m * b; if (b >= v0 && b <= v1) voice += m;
      const d = Math.log1p(m) - Math.log1p(prev[b]); if (d > 0) fl += d;
      if (pcOf[b] >= 0 && b > 1 && b < half - 1) peaksAt.push(b);
    }
    for (const pb of peaksAt) if (mag[pb] > mag[pb - 1] && mag[pb] >= mag[pb + 1]) chroma[pcOf[pb]] += mag[pb]; peaksAt.length = 0;
    flux[fr] = fl; voiceEnv[fr] = voice; prev = mag;
    if (tot > 1e-6) { centroidSum += cen / tot; centroidW++; voiceShare += voice / tot; shareN++; }
  }
  const bpm = tempoOf(Array.from(flux), sr);
  const k = keyOf(Array.from(chroma));
  // Loudness: the louder frames' RMS in dB, −45 dB → 0 … −8 dB → 1.
  const sorted = Array.from(rms).sort((a, b) => a - b); const loud = sorted[Math.floor(sorted.length * 0.75)] || 1e-9;
  const db = 20 * Math.log10(loud + 1e-9); const energy = clamp((db + 45) / 37);
  const vocal = vocalOf(samples, sr);
  const bright = centroidW ? clamp((centroidSum / centroidW) * binHz / 4000) : null;
  // Fading: the first (or last) 3 seconds against the loud part of the rest.
  const fps = sr / HOP; const k3 = Math.min(frames - 1, Math.round(3 * fps)); const part = at === 'end' ? Array.from(rms.slice(frames - k3)) : Array.from(rms.slice(0, k3));
  const edge = part.reduce((s, x) => s + x, 0) / (part.length || 1);
  const fade = loud > 1e-6 ? clamp(1 - (edge / loud) * 1.1) : 0;
  return { bpm, key: k.key, mode: k.mode, keyStrength: Math.round(k.strength * 100) / 100, energy: Math.round(energy * 100) / 100, vocal: Math.round(vocal * 100) / 100, bright: bright == null ? null : Math.round(bright * 100) / 100, fade: Math.round(fade * 100) / 100, db: Math.round(db * 10) / 10 };
}

/**
 * How likely a voice is singing (0-1): the strongest pitch 100-800 Hz frame by frame (a harmonic sum over a
 * quarter-tone grid), then how often it glides between frames (8-70 cents a frame) against how often it holds dead
 * steady. Voices bend and slide; keys, plucked strings and most synths step and hold.
 */
export function vocalOf(samples, sr) {
  const N = 2048; const H = Math.round((256 * sr) / 11025); const frames = Math.floor((samples.length - N) / H) + 1; if (frames < 20) return null;
  const f0s = Array.from({ length: 144 }, (_, i) => 100 * 2 ** (i / 48)); const binHz = sr / N; const half = N / 2;
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const re = new Float32Array(N); const im = new Float32Array(N); const L = new Float32Array(half);
  const pitch = new Float32Array(frames); const voiced = new Uint8Array(frames); const sal = new Float32Array(f0s.length);
  for (let fr = 0; fr < frames; fr++) {
    const o = fr * H; for (let i = 0; i < N; i++) { re[i] = (samples[o + i] ?? 0) * win[i]; im[i] = 0; }
    fft(re, im); for (let b = 0; b < half; b++) L[b] = Math.log1p(Math.hypot(re[b], im[b]));
    let best = 0; let sum = 0; let sq = 0;
    for (let k = 0; k < f0s.length; k++) {
      let v = 0; let w = 1;
      for (let h = 1; h <= 5; h++, w *= 0.8) { const b = (f0s[k] * h) / binHz; if (b >= half - 1) break; const b0 = Math.floor(b); const a = b - b0; v += (L[b0] * (1 - a) + L[b0 + 1] * a) * w; }
      sal[k] = v; sum += v; sq += v * v; if (v > sal[best]) best = k;
    }
    const mean = sum / f0s.length; const sd = Math.sqrt(Math.max(1e-12, sq / f0s.length - mean * mean));
    const med = Array.from(sal).sort((a, b) => a - b)[f0s.length >> 1];
    voiced[fr] = (sal[best] - med) / sd > 3 ? 1 : 0; pitch[fr] = f0s[best];
  }
  let pairs = 0; let glide = 0; let steady = 0;
  for (let fr = 1; fr < frames; fr++) {
    if (!voiced[fr] || !voiced[fr - 1]) continue; pairs++;
    const dc = Math.abs(1200 * Math.log2(pitch[fr] / pitch[fr - 1])); if (dc > 8 && dc < 70) glide++; if (dc < 4) steady++;
  }
  if (pairs < 10) return 0;
  const score = (glide / pairs) * 4 + (0.85 - steady / pairs) * 3;
  return Math.round(clamp((score - 0.3) / 0.5) * 100) / 100;
}

/** The first and last `secs` seconds of a song's samples (the whole of a short one counts as both). */
export function edges(samples, sr, secs = 20) {
  const k = Math.round(secs * sr);
  if (samples.length <= k * 1.5) return { start: samples, end: samples, whole: true };
  return { start: samples.subarray(0, k), end: samples.subarray(samples.length - k), whole: false };
}
