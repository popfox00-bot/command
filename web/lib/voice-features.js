// What makes a voice and a phrase recognizable, worked out from the sound (no page, so it can be tested): MFCCs (the
// sound's spectrum on the mel scale, as speech recognizers describe it), a voiceprint (their average shape over your
// speech: whether it sounds like you), a phrase compared with one you recorded (dynamic time warping: the same words
// said faster or slower still line up), and what the speech model misheard in your setup phrases (to correct later).

const RATE = 16000; const FRAME = 400; const HOP = 160; const NFFT = 512; const NMEL = 26; const NCEP = 13;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len; const wr = Math.cos(a); const wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1; let ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j]; const ui = im[i + j]; const vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci; const vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
const mel = (f) => 2595 * Math.log10(1 + f / 700); const unmel = (m) => 700 * (10 ** (m / 2595) - 1);
let bank = null;
function filterBank() {
  if (bank) return bank;
  const lo = mel(20); const hi = mel(RATE / 2); const pts = Array.from({ length: NMEL + 2 }, (_, i) => Math.floor(((NFFT + 1) * unmel(lo + ((hi - lo) * i) / (NMEL + 1))) / RATE));
  bank = Array.from({ length: NMEL }, (_, m) => { const f = new Float32Array(NFFT / 2 + 1); for (let k = pts[m]; k < pts[m + 1]; k++) f[k] = (k - pts[m]) / Math.max(1, pts[m + 1] - pts[m]); for (let k = pts[m + 1]; k < pts[m + 2]; k++) f[k] = (pts[m + 2] - k) / Math.max(1, pts[m + 2] - pts[m + 1]); return f; });
  return bank;
}
const hamming = Float32Array.from({ length: FRAME }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));

/** The speech part of a recording (16 kHz): quiet at either end cut off. */
export function trimSilence(x) {
  const n = Math.floor(x.length / HOP); if (n < 3) return x;
  const e = Array.from({ length: n }, (_, i) => { let s = 0; for (let k = i * HOP; k < Math.min(x.length, i * HOP + HOP); k++) s += x[k] * x[k]; return Math.sqrt(s / HOP); });
  const top = Math.max(...e); if (top < 1e-4) return x.subarray(0, 0);
  const on = e.map((v) => v > Math.max(0.008, top * 0.08)); const a = on.indexOf(true); const b = on.lastIndexOf(true);
  return x.subarray(Math.max(0, (a - 3) * HOP), Math.min(x.length, (b + 4) * HOP));
}
/** MFCCs, a row of 13 for each 10 ms of sound (25 ms windows): row[0] the loudness, then the spectrum's shape. */
export function mfcc(x) {
  const out = []; const fb = filterBank(); const re = new Float32Array(NFFT); const im = new Float32Array(NFFT);
  for (let start = 0; start + FRAME <= x.length; start += HOP) {
    re.fill(0); im.fill(0); let prev = start ? x[start - 1] : 0;
    for (let i = 0; i < FRAME; i++) { const v = x[start + i]; re[i] = (v - 0.97 * prev) * hamming[i]; prev = v; }
    fft(re, im);
    const pow = new Float32Array(NFFT / 2 + 1); for (let k = 0; k <= NFFT / 2; k++) pow[k] = (re[k] * re[k] + im[k] * im[k]) / NFFT;
    const logm = fb.map((f) => { let s = 0; for (let k = 0; k < f.length; k++) s += f[k] * pow[k]; return Math.log(s + 1e-10); });
    const c = new Float32Array(NCEP); for (let j = 0; j < NCEP; j++) { let s = 0; for (let m = 0; m < NMEL; m++) s += logm[m] * Math.cos((Math.PI * j * (m + 0.5)) / NMEL); c[j] = s; }
    out.push(c);
  }
  return out;
}
/** Rows with their average taken away (the room and microphone mostly cancel out), every other one (for speed). */
export function normalized(rows) {
  if (!rows.length) return [];
  const mean = new Float32Array(NCEP); for (const r of rows) for (let j = 0; j < NCEP; j++) mean[j] += r[j] / rows.length;
  return rows.filter((_, i) => i % 2 === 0).map((r) => Array.from(r, (v, j) => Math.round((v - mean[j]) * 100) / 100));
}
/** A voiceprint: the spectrum's average shape and spread over the speech (loudness left out). */
export function voiceprint(rowsList) {
  const rows = rowsList.flat(); if (!rows.length) return null;
  const mean = new Array(NCEP - 1).fill(0); const sq = new Array(NCEP - 1).fill(0);
  for (const r of rows) for (let j = 1; j < NCEP; j++) { mean[j - 1] += r[j] / rows.length; sq[j - 1] += (r[j] * r[j]) / rows.length; }
  return [...mean, ...sq.map((s, j) => Math.sqrt(Math.max(0, s - mean[j] ** 2)))].map((v) => Math.round(v * 1000) / 1000);
}
/** How alike two voiceprints are, −1…1. */
export function likeness(a, b) {
  if (!a || !b) return 0; let ab = 0; let aa = 0; let bb = 0;
  for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return ab / Math.sqrt(aa * bb || 1);
}
/** How far apart two phrases' (normalized) rows are, the same words said at another pace lining up: lower is closer. */
export function dtw(a, b) {
  const n = a.length; const m = b.length; if (!n || !m) return Infinity;
  const d = (x, y) => { let s = 0; for (let j = 1; j < x.length; j++) { const t = x[j] - y[j]; s += t * t; } return Math.sqrt(s); };
  let prev = new Float64Array(m + 1).fill(Infinity); prev[0] = 0;
  for (let i = 1; i <= n; i++) { const cur = new Float64Array(m + 1).fill(Infinity); for (let j = 1; j <= m; j++) cur[j] = d(a[i - 1], b[j - 1]) + Math.min(prev[j], cur[j - 1], prev[j - 1]); prev = cur; }
  return prev[m] / (n + m);
}

const words = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
/**
 * What the speech model heard instead of what was said, word for word (lined up, a word left out or put in allowed):
 * → { heard: meant } for each word it got wrong.
 */
export function misheard(meant, heard) {
  const a = words(meant); const b = words(heard); const n = a.length; const m = b.length;
  const D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  const out = {}; let i = n; let j = m;
  while (i > 0 && j > 0) {
    if (D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { if (a[i - 1] !== b[j - 1] && b[j - 1].length > 1) out[b[j - 1]] = a[i - 1]; i--; j--; }
    else if (D[i][j] === D[i - 1][j] + 1) i--; else j--;
  }
  return out;
}
/** Words the model mishears for you put right ("lost cool" → "law school": each word it got wrong in your setup). */
export function corrected(text, fixes) {
  if (!fixes || !Object.keys(fixes).length) return text;
  return String(text).split(/(\s+)/).map((w) => { const k = w.toLowerCase().replace(/[^a-z0-9']/g, ''); return fixes[k] ? fixes[k] : w; }).join('');
}
