// Clean line icons in place of emojis in the app's own words: a button, tab, heading, menu item or message that
// starts with an emoji ("📅 Add to Calendar", "✓ Paid", "🔒 Lock") shows the matching line icon (lib/emoji-map.js)
// instead, in the text's own colour. The emoji stays in the text, only hidden from sight, so what the element says
// (to a screen reader, a search, a test) is unchanged. Buttons that are just a symbol (✕, ＋, ⭐) get the icon too.
// Not touched: what you type, fields, anything inside [data-keep-emoji], and emojis that
// aren't in the map. A decorative emoji on its own (a span hidden from screen readers) becomes its icon too. Settings → Appearance → "Emojis instead of icons" turns it off.
import { store } from './dom.js';
import { icon } from './icon.js';
import { EMOJI_ICONS } from './emoji-map.js';

export const OFF_KEY = 'cc.ui.emoji';
export const iconsOn = () => store.get(OFF_KEY) !== 'on';
const KEYS = Object.keys(EMOJI_ICONS).sort((a, b) => b.length - a.length);
const TARGETS = 'span[aria-hidden="true"], button, a.btn, a.linkish, [role="tab"], [role="menuitem"], [role="option"], h1, h2, h3, h4, summary, legend, .field > span, .badge, .seg, .chip, [role="status"], [role="alert"], .card-head > strong, .small-btn';
const SKIP = 'input, textarea, select, [contenteditable], [data-keep-emoji], .so, .emo-sr';
// (An icon-only symbol counts on its own only in these.)
const ALONE = 'button, a.btn, .icon-btn, [role="tab"], [role="menuitem"], span[aria-hidden="true"]';

/** The map's emoji a text starts with (and whether it's all the text): { emoji, name, rest } or null. */
export function leading(text) {
  const t = String(text ?? '').replace(/^\s+/, '');
  for (const k of KEYS) if (t.startsWith(k)) { const after = t.slice(k.length).replace(/^️/, ''); if (!after.trim() || /^\s/.test(after)) return { emoji: t.slice(0, t.length - after.length), name: EMOJI_ICONS[k], rest: after }; }
  return null;
}

function swap(elm) {
  if (elm.dataset.emo || elm.closest(SKIP)) return;
  const first = [...elm.childNodes].find((n) => n.nodeType !== 3 || n.textContent.trim()); if (!first || first.nodeType !== 3) return;
  const hit = leading(first.textContent); if (!hit) return;
  if (!hit.rest.trim() && (elm.childNodes.length > 1 || !elm.matches(ALONE))) return;
  elm.dataset.emo = '1';
  const pre = first.textContent.slice(0, first.textContent.indexOf(hit.emoji));
  const sr = document.createElement('span'); sr.className = 'emo-sr'; sr.textContent = hit.emoji;
  const ic = icon(hit.name, { size: 16, stroke: 2, cls: `emo-ic${hit.rest.trim() ? '' : ' alone'}` });
  first.textContent = hit.rest;
  elm.insertBefore(sr, first); elm.insertBefore(ic, sr); if (pre) elm.insertBefore(document.createTextNode(pre), ic);
}
/** Swap in icons under `root` (it too). */
export function decorate(root) {
  if (!iconsOn() || !root?.querySelectorAll) return;
  if (root.matches?.(TARGETS)) swap(root);
  for (const e of root.querySelectorAll(TARGETS)) swap(e);
}
let obs = null;
/** Keep swapping as the app draws (before the screen paints). */
export function startEmojiIcons(root = document.body) {
  if (obs || !iconsOn() || typeof MutationObserver !== 'function') return;
  decorate(root);
  obs = new MutationObserver((list) => {
    for (const m of list) {
      for (const n of m.addedNodes) if (n.nodeType === 1) decorate(n);
      // (A button's text set again, its icon gone with the old text: swapped again.)
      const t = m.target; if (t.nodeType !== 1 || !t.matches(TARGETS)) continue;
      if (t.dataset.emo && !t.querySelector(':scope > .emo-sr')) delete t.dataset.emo;
      swap(t);
    }
  });
  obs.observe(root, { childList: true, subtree: true });
}
