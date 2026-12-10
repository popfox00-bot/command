// Drawing the app's icons: icon(name) makes one (a line icon from lib/icons.js, in the text colour), appIcon(app) an
// app's tile (its icon in white on its own colour, from lib/app-look.js). No inline styles: the colour is a CSS
// custom property, so this works under the app's strict Content Security Policy.
import { ICONS } from './icons.js';
import { lookOf } from './app-look.js';

const NS = 'http://www.w3.org/2000/svg';
/** An icon (an <svg>), `size` px square, drawn in currentColor. Decorative unless given a `label`. */
export function icon(name, { size = 24, stroke = 1.75, cls = '', label = '' } = {}) {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': stroke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: `ic${cls ? ` ${cls}` : ''}` })) s.setAttribute(k, String(v));
  if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] ?? ICONS['layout-grid'];
  return s;
}
/** An app's tile: its icon on its colour (`cls`: more classes, e.g. 'dock-icon'). `app`: { id } (or an id). */
export function appIcon(app, cls = '') {
  const id = typeof app === 'string' ? app : app.id; const { glyph, color } = lookOf(id);
  const n = document.createElement('span'); n.className = `app-icon app-glyph${cls ? ` ${cls}` : ''}`; n.setAttribute('aria-hidden', 'true');
  n.style.setProperty('--app', color); n.append(icon(glyph)); return n;
}
/** An app's colour (for its banner and accents). */
export const appColor = (id) => lookOf(id).color;
