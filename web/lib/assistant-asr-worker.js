// The assistant's ears, on this device: speech to text by a small speech model (Whisper tiny, English, ~40 MB) run
// by Transformers.js (vendor/transformers) in this worker. Downloaded from Hugging Face once (asked first), then kept
// by the browser: what you say is turned into text here and never leaves the device. The network is fenced in as for
// The AI guard (lib/ai-guard.js): the app's own files, the model's own files only while it's being downloaded, else nothing.
// Messages: { id, type: 'load', download } → progress…, ready | error; { id, type: 'hear', audio (Float32Array, 16 kHz) } → text | error.
import { guardedFetch, fenceWorker } from './ai-guard.js';

export const MODEL = 'onnx-community/whisper-tiny.en';
let remote = false;
const fence = { origin: self.location.origin, model: () => MODEL, remote: () => remote };
self.fetch = guardedFetch(self.fetch.bind(self), fence);
fenceWorker(self, fence);
const tfP = import('../vendor/transformers/transformers.min.js').then((tf) => {
  tf.env.allowLocalModels = false; tf.env.useBrowserCache = true;
  tf.env.backends.onnx.wasm.wasmPaths = new URL('../vendor/transformers/', import.meta.url).href;
  tf.env.backends.onnx.wasm.numThreads = 1;
  return tf;
});
let asr = null; let loading = null;
async function load(id, download) {
  remote = !!download; const tf = await tfP;
  loading ??= tf.pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm', progress_callback: (p) => { if (p.status === 'progress') postMessage({ id, type: 'progress', file: p.file, loaded: p.loaded, total: p.total }); } });
  try { asr = await loading; } catch (e) { loading = null; remote = false; throw e; }
  remote = false; return asr;
}
self.onmessage = async (e) => {
  const { id, type } = e.data ?? {};
  try {
    if (type === 'load') { await load(id, e.data.download); postMessage({ id, type: 'ready' }); return; }
    if (type === 'hear') { const a = asr ?? await load(id, false); const out = await a(e.data.audio, { language: undefined, return_timestamps: false }); postMessage({ id, type: 'text', text: String(out?.text ?? '').trim() }); }
  } catch (err) { postMessage({ id, type: 'error', error: String(err?.message ?? err) }); }
};
