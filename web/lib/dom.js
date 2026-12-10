// Small DOM helpers shared by the app shell, the jobs dashboard and the tools.

export const $ = (sel, root = document) => root.querySelector(sel);

export const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  json: (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
};

/** el('button', { class: 'btn', text: 'Go', onclick }, ...children). Text is always set via textContent. */
/** node.replaceChildren(...kids), skipping null/false/undefined (which replaceChildren would show as text). */
// An app's own style sheet (most of an app's styles are kept with it, not in styles.css): added once, the first time
// the app opens. The app opens once its sheets are in (app.js waits for cssReady()), so nothing shows unstyled.
const sheets = new Map();
/** Adds a style sheet to the page once; → a promise, settled when it has loaded (or failed to). */
export function css(url) {
  const href = String(url);
  if (typeof document === 'undefined') return Promise.resolve();
  if (!sheets.has(href)) {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = href;
    sheets.set(href, new Promise((done) => { link.onload = () => done(); link.onerror = () => done(); }));
    document.head.append(link);
  }
  return sheets.get(href);
}
/** Settles when every style sheet added so far has loaded. */
export const cssReady = () => Promise.all(sheets.values());

export function fill(node, ...kids) {
  node.replaceChildren(...kids.flat(Infinity).filter((c) => c != null && c !== false));
  return node;
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    // Inline style attributes are blocked by the page's CSP; set styles through the CSSOM instead.
    else if (k === 'style') Object.assign(node.style, v);
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  // (Lists inside lists, at any depth, are spread out: never shown as "[object HTMLElement]".)
  for (const c of children.flat(Infinity)) if (c != null && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
}

export function safeLink(url, text) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' || u.protocol === 'http:') return el('a', { href: u.toString(), target: '_blank', rel: 'noopener noreferrer', text });
  } catch { /* fall through */ }
  return el('span', { text });
}

/**
 * Details that aren't needed to use something (how it works, privacy, sources), folded away behind
 * a small "ⓘ About" so the screen shows only what's used. @param {string} text @param {string} [label]
 */
export function about(text, label = 'ⓘ About') {
  return el('details', { class: 'about' }, el('summary', { text: label }), el('p', { text }));
}
