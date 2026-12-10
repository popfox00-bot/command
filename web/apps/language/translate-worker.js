// Language's translator, on this device: Opus-MT models (English ↔ Spanish, English ↔ Romanian) run by Transformers.js
// (vendor/transformers) in this worker. Each is downloaded from Hugging Face once (asked first), then kept by the
// browser: what you translate is translated here and never leaves the device. The network is fenced in as for
// The AI guard (lib/ai-guard.js): the app's own files, the model's own files only while it's being downloaded, else nothing.
// Messages: { id, type: 'load', model, download } → progress…, ready | error;
//           { id, type: 'translate', model, lines: [[sentence…]] } → done { lines } | error.
import { guardedFetch, fenceWorker } from '../../lib/ai-guard.js';

let current = ''; let remote = false;
const fence = { origin: self.location.origin, model: () => current, remote: () => remote };
self.fetch = guardedFetch(self.fetch.bind(self), fence);
fenceWorker(self, fence);
const tfP = import('../../vendor/transformers/transformers.min.js').then((tf) => {
  tf.env.allowLocalModels = false; tf.env.useBrowserCache = true;
  tf.env.backends.onnx.wasm.wasmPaths = new URL('../../vendor/transformers/', import.meta.url).href;
  tf.env.backends.onnx.wasm.numThreads = 1;
  return tf;
});
const pipes = new Map();
async function load(id, model, download) {
  if (pipes.has(model)) return pipes.get(model);
  current = model; remote = !!download; const tf = await tfP;
  const p = tf.pipeline('translation', model, { dtype: 'q8', device: 'wasm', progress_callback: (x) => { if (x.status === 'progress') postMessage({ id, type: 'progress', file: x.file, loaded: x.loaded, total: x.total }); } });
  try { const pipe = await p; pipes.set(model, pipe); return pipe; } finally { remote = false; }
}
self.onmessage = async (e) => {
  const { id, type, model } = e.data ?? {};
  try {
    if (type === 'load') { await load(id, model, e.data.download); postMessage({ id, type: 'ready' }); return; }
    if (type === 'translate') {
      const pipe = await load(id, model, false); const out = [];
      for (const para of e.data.lines) {
        if (!para.length) { out.push([]); continue; }
        const r = await pipe(para, { max_new_tokens: 256 }); out.push((Array.isArray(r) ? r : [r]).map((x) => String(x.translation_text ?? '').trim()));
      }
      postMessage({ id, type: 'done', lines: out });
    }
  } catch (err) { postMessage({ id, type: 'error', error: String(err?.message ?? err) }); }
};
