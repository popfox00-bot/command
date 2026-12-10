// Map Art Builder → 🕘 Recent codes: each code copied is remembered on this device (its commands, the picture's name
// and the date it was uploaded, never the picture itself). As text (toText): a few lines about it, then each
// command on its own line, so it can be read anywhere.

import { store } from '../../lib/dom.js';

export const KEY = 'cc.mapart.codes';
const MAX = 100;
const CMD = '/mapart:build ';

/** [{ id, name, at (uploaded, ms), saved (ms), pieces: [command text], info, file (its text's file name) }], newest first. */
export const list = () => { const v = store.json(KEY, []); return Array.isArray(v) ? v.filter((e) => e && Array.isArray(e.pieces) && e.pieces.length) : []; };
const keep = (v) => { try { store.set(KEY, JSON.stringify(v.slice(0, MAX))); } catch { /* full: kept as it was */ } };
const pad = (n) => String(n).padStart(2, '0');
const stamp = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`; };
const tidy = (s) => String(s ?? '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Map art';
/** Its file's name: "<name> <upload date and time> <its own short tag>.txt" (the tag: two codes of one upload, say
 * Standard and Large, don't get the same name). */
export const fileName = (e) => `${tidy(e.name)} ${stamp(e.at)} ${String(e.id ?? '').slice(-4)}.txt`;

/**
 * A code remembered (or, if the same commands are already there, that one moved to the top). `e`: { name, at,
 * pieces (the commands), info (a line about it: size, kinds, placement) }. → the entry.
 */
export function remember(e, now = Date.now()) {
  const pieces = e.pieces.map((p) => (p.startsWith(CMD) ? p : CMD + p)); const sig = pieces.join('\n');
  const v = list(); const had = v.find((x) => x.pieces.join('\n') === sig);
  if (had) { keep([had, ...v.filter((x) => x !== had)]); return had; }
  const entry = { id: `c${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: tidy(e.name), at: e.at ?? now, saved: now, pieces, info: String(e.info ?? '') };
  entry.file = fileName(entry);
  keep([entry, ...v]); return entry;
}
/** The entry with these commands, if it's been saved (null if not). */
export function find(pieces) { const sig = pieces.map((p) => (p.startsWith(CMD) ? p : CMD + p)).join('\n'); return list().find((x) => x.pieces.join('\n') === sig) ?? null; }
/** One forgotten here. → the entry (or null). */
export function forget(id) { const v = list(); const e = v.find((x) => x.id === id) ?? null; keep(v.filter((x) => x.id !== id)); return e; }

/** An entry as its file's text. */
export function toText(e) {
  const d = new Date(e.at);
  return [`Map Art code: ${e.name}`, `Uploaded: ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`, e.info ? `About: ${e.info}` : null,
    `Paste ${e.pieces.length === 1 ? 'this command' : `each of these ${e.pieces.length} commands (any order)`} into Minecraft's chat, with the Map Art (codes) add-on on the world:`, '', ...e.pieces, ''].filter((x) => x !== null).join('\n');
}
/** A file's text read back: { name, at, info, pieces } (null if it has no commands). */
export function fromText(text, file = '') {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim());
  const pieces = lines.filter((l) => l.startsWith(CMD)); if (!pieces.length) return null;
  const name = lines.find((l) => l.startsWith('Map Art code: '))?.slice(14) || tidy(file);
  const m = lines.find((l) => l.startsWith('Uploaded: '))?.match(/(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/);
  const at = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : Date.now();
  return { name, at, info: lines.find((l) => l.startsWith('About: '))?.slice(7) ?? '', pieces };
}

/** One deleted. → the entry (or null). */
export const remove = (id) => forget(id);
