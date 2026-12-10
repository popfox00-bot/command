// The assistant's listening: the microphone recorded until you stop talking (or tap again), then turned into text
// on this device by a small speech model (assistant-asr-worker.js, downloaded once, asked first). Or, if you choose it
// in the assistant's ⚙, the browser's own speech recognition (quicker, but the browser may send the sound to Apple or
// Google to do it). Typing always works too.
import { store } from './dom.js';

export const SPEECH_KEY = 'cc.assistant.speech'; // 'device' | 'browser'
export const engine = () => (store.get(SPEECH_KEY) === 'browser' && browserSpeech() ? 'browser' : 'device');
export const setEngine = (e) => store.set(SPEECH_KEY, e);
export const browserSpeech = () => globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;
export const MODEL = 'onnx-community/whisper-tiny.en';
export const MODEL_SIZE = 'about 40 MB';

/** Whether the on-device speech model is downloaded already. */
export async function deviceReady() {
  try { const c = await caches.open('transformers-cache'); return (await c.keys()).some((r) => r.url.includes(MODEL) && /encoder_model/.test(r.url)); } catch { return false; }
}

let worker = null; let seq = 0; const pending = new Map();
function w() {
  if (worker) return worker;
  worker = new Worker(new URL('./assistant-asr-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => { const p = pending.get(e.data?.id); if (!p) return; if (e.data.type === 'progress') p.progress?.(e.data); else { pending.delete(e.data.id); if (e.data.type === 'error') p.reject(new Error(e.data.error)); else p.resolve(e.data); } };
  worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(e.message || 'The speech worker stopped.')); pending.clear(); worker = null; };
  return worker;
}
const ask = (msg, progress, transfer = []) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject, progress }); w().postMessage({ id, ...msg }, transfer); });
/** The speech model loaded (downloaded the first time, when `download`): `onProgress(0…1)`. */
export async function loadDevice(download, onProgress = () => {}) {
  const files = new Map();
  await ask({ type: 'load', download }, (p) => { if (p.total) files.set(p.file, [p.loaded, p.total]); let a = 0; let b = 0; for (const [l, t] of files.values()) { a += l; b += t; } if (b) onProgress(a / b); });
}
/** The text in a recording (16 kHz mono samples). */
export async function hear(audio) { return (await ask({ type: 'hear', audio }, null, [audio.buffer])).text; }

/**
 * The microphone recorded: stops by itself a moment after you stop talking (or after `maxMs`), or when `stop()` is
 * called. `onLevel(0…1)` as it hears. → { done: Promise<Float32Array (16 kHz)>, stop }.
 */
export function record({ onLevel = () => {}, maxMs = 10000, silenceMs = 1300 } = {}) {
  let stopFn = () => {};
  const done = (async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); await ctx.resume?.();
    const src = ctx.createMediaStreamSource(stream); const proc = ctx.createScriptProcessor(4096, 1, 1); const chunks = [];
    let heard = false; let quietSince = 0; const t0 = performance.now();
    return await new Promise((resolve) => {
      const finish = async () => {
        proc.disconnect(); src.disconnect(); for (const tr of stream.getTracks()) tr.stop();
        const len = chunks.reduce((n, c) => n + c.length, 0); const all = new Float32Array(len); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
        const rate = ctx.sampleRate; await ctx.close().catch(() => {});
        resolve(await resample(all, rate, 16000));
      };
      stopFn = () => { stopFn = () => {}; finish(); };
      proc.onaudioprocess = (e) => {
        const d = e.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d));
        let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * d[i]; const rms = Math.sqrt(s / (d.length / 4)); onLevel(Math.min(1, rms * 8));
        const now = performance.now();
        if (rms > 0.02) { heard = true; quietSince = 0; } else if (heard) { quietSince ||= now; if (now - quietSince > silenceMs) stopFn(); }
        if (now - t0 > maxMs) stopFn();
      };
      src.connect(proc); proc.connect(ctx.destination);
    });
  })();
  return { done, stop: () => stopFn() };
}
async function resample(data, from, to) {
  if (from === to || !data.length) return data;
  try {
    const off = new OfflineAudioContext(1, Math.ceil((data.length * to) / from), to);
    const buf = off.createBuffer(1, data.length, from); buf.copyToChannel(data, 0);
    const s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
    return (await off.startRendering()).getChannelData(0).slice();
  } catch {
    const out = new Float32Array(Math.floor((data.length * to) / from)); const k = from / to; for (let i = 0; i < out.length; i++) out[i] = data[Math.floor(i * k)]; return out;
  }
}

/** The browser's own recognition (when chosen): `onPartial(text)` as it goes. → { done: Promise<text>, stop }. */
export function listenBrowser({ onPartial = () => {} } = {}) {
  const R = browserSpeech(); const r = new R(); r.lang = navigator.language || 'en-US'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
  let final = '';
  const done = new Promise((resolve, reject) => {
    r.onresult = (e) => { let t = ''; for (const res of e.results) t += res[0].transcript; final = t; onPartial(t); };
    r.onerror = (e) => (e.error === 'no-speech' || e.error === 'aborted' ? resolve(final) : reject(new Error(e.error === 'not-allowed' ? 'The microphone isn\'t allowed for this site.' : `Speech recognition: ${e.error}`)));
    r.onend = () => resolve(final);
  });
  r.start();
  return { done, stop: () => { try { r.stop(); } catch { /* ended */ } } };
}

/** Say something back (the device's own voices: nothing sent anywhere). */
export function say(text) {
  try { if (!globalThis.speechSynthesis || store.get('cc.assistant.speak') === 'off') return; const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no voice */ }
}
