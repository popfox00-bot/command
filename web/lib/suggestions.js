// Settings → Suggest Improvements: notes for future updates of the app, written any time (offline too) and
// kept on this phone. "Copy all" puts the whole list on the clipboard as plain text (a line each).
// `notebook()` makes another list like it (Minecraft → Behavior Packs keeps its own).

import { store } from './dom.js';

/**
 * A list of notes kept on this phone, copied out as one Markdown text.
 * { key, title (its heading), where (where in the app it's written) } → { KEY, list, add, remove, toMarkdown }.
 */
export function notebook({ key, title, where, prefix = 's' }) {
  /** [{ id, text, at (ms) }], oldest first. */
  const list = () => { const v = store.json(key, []); return Array.isArray(v) ? v.filter((s) => s && typeof s.text === 'string') : []; };
  const save = (v) => store.set(key, JSON.stringify(v));
  /** One more (trimmed; nothing for an empty note). Returns the list. */
  function add(text, now = Date.now()) {
    const t = String(text ?? '').trim(); if (!t) return list();
    const v = [...list(), { id: `${prefix}${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: t, at: now }];
    save(v); return v;
  }
  function remove(id) { const v = list().filter((s) => s.id !== id); save(v); return v; }
  /** The whole list as text: a heading, then a line each (date, then the note). */
  function toMarkdown(items = list(), now = new Date()) {
    const day = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    return [
      `# ${title}`,
      '',
      `Written in the app (${where}). Copied ${now.toISOString()}.`,
      '',
      ...(items.length ? items.map((s) => `- [ ] ${day(s.at)} (${s.id}): ${s.text.replace(/\s*\n\s*/g, ' / ')}`) : ['(none)']),
      '',
    ].join('\n');
  }
  return { KEY: key, list, add, remove, toMarkdown };
}

const S = notebook({ key: 'cc.suggestions', title: 'Command: suggested improvements', where: 'Settings → Suggest Improvements' });
export const { KEY, list, add, remove, toMarkdown } = S;
