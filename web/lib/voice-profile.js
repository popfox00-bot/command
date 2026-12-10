// Your voice, for the assistant: the setup phrases you said (Settings → Voice), kept on this device only and
// encrypted (AES-GCM, with a key the browser keeps and won't hand out: lib/idb). From them: your voiceprint (to answer
// only you, if you turn that on), each phrase's pattern (a command said like one of them is known even when the
// speech model isn't sure), and the words the model mishears for you (put right before a command is worked out).
import { idb } from './idb.js';
import { store } from './dom.js';
import { mfcc, trimSilence, normalized, voiceprint, likeness, dtw, misheard } from './voice-features.js';

const KEY = 'voice.key'; const DATA = 'voice.profile'; const ONLY_ME = 'cc.voice.onlyme';
/** What to say in setup: each a kind of command. */
export const PHRASES = ['Open notes', 'Start world countries trivia', 'Change status in law school to accepted', 'Set a timer for five minutes', 'Add milk to my grocery list', 'Open the calculator', 'Show Japan on the map', 'Open settings', 'What is twelve times four', 'Go home'];
export const onlyMe = () => store.get(ONLY_ME) === 'on';
export const setOnlyMe = (on) => store.set(ONLY_ME, on ? 'on' : 'off');

async function key() {
  let k = await idb.get(KEY);
  if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await idb.set(KEY, k); }
  return k;
}
async function seal(obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(obj))); return { v: 1, iv, data }; }
async function unseal(rec) { if (!rec?.data) return null; const k = await idb.get(KEY); if (!k) return null; try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, k, rec.data))); } catch { return null; } }

let cache = null;
/** The profile (decrypted, on this device): { phrases: [{ text, heard, rows, audio }], print, fixes, sameMin, dtwMax, at } or null. */
export async function profile() { if (cache) return cache; cache = await unseal(await idb.get(DATA)); return cache; }
export const ready = async () => !!(await profile())?.phrases?.length;
/** Forget it all (the key too). */
export async function forget() { cache = null; await idb.del(DATA); await idb.del(KEY); }

const toI16 = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767))); return Array.from(o); };
/** One setup phrase's recording turned into what's kept: its pattern, its voice, what the model heard. */
export function take(text, audio16k, heard) {
  const speech = trimSilence(audio16k); const rows = mfcc(speech);
  return { text, heard: heard ?? '', rows: normalized(rows), print: voiceprint([rows]), audio: toI16(speech), secs: Math.round((speech.length / 16000) * 10) / 10 };
}
/** All the phrases kept (encrypted): the voiceprint, how alike your own phrases are, how far apart different ones are, the words to put right. */
export async function save(phrases) {
  const all = phrases.map((p) => p.print); const print = all[0].map((_, i) => all.reduce((s, x) => s + x[i], 0) / all.length);
  const sameMin = Math.min(...all.map((x) => likeness(x, print)));
  let dtwMin = Infinity; for (let i = 0; i < phrases.length; i++) for (let j = i + 1; j < phrases.length; j++) dtwMin = Math.min(dtwMin, dtw(phrases[i].rows, phrases[j].rows));
  // (Only a word that's none of the phrases' own words, so a real word is never "corrected" into another.)
  const own = new Set(PHRASES.join(' ').toLowerCase().split(/\W+/)); const fixes = {};
  for (const p of phrases) for (const [h, m] of Object.entries(misheard(p.text, p.heard))) if (!own.has(h) && h.length > 2) fixes[h] = m;
  const prof = { phrases: phrases.map(({ print: _p, ...rest }) => rest), print, sameMin, dtwMax: Number.isFinite(dtwMin) ? dtwMin * 0.8 : 0, fixes, at: Date.now() };
  await idb.set(DATA, await seal(prof)); cache = prof; return prof;
}
/**
 * A command's recording checked against your voice: { you (it sounds like you), likeness, phrase (the setup phrase it
 * sounds like, when close enough), distance }.
 */
export async function check(audio16k) {
  const p = await profile(); if (!p) return null;
  const rows = mfcc(trimSilence(audio16k)); const lk = likeness(voiceprint([rows]), p.print);
  const n = normalized(rows); let best = null;
  for (const ph of p.phrases) { const d = dtw(n, ph.rows); if (!best || d < best.distance) best = { phrase: ph.text, distance: d }; }
  return { you: lk >= Math.min(0.97, p.sameMin - 0.04), likeness: Math.round(lk * 1000) / 1000, phrase: best && best.distance <= p.dtwMax ? best.phrase : null, distance: best?.distance ?? Infinity };
}
