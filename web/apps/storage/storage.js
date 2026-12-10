// Storage (Productivity): all of the app's storage in one place, with pie charts.
// - On this device: everything the app keeps (your notes, drawings, photos…, its files for
//   offline use, the browser's own share), as a pie and a list (each with its items, the largest first, and
//   Clear where it can safely go), against the most this browser allows; the small-settings store against its
//   own ~5 MB; whether the phone may clear it.
// - The limits in the app, explained with the numbers.
// Sizes over 1,000 MB are shown in GB.

import { css, el } from '../../lib/dom.js';
import { usage, clearGroup, bar, human, APP_LIMITS } from '../../lib/storage-usage.js';
import { slices, pct, itemName } from './storage-core.js';

css(new URL('./storage.css', import.meta.url));

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v)); for (const c of kids) if (c) n.append(c); return n; };
const COLORS = 8;
/** localStorage's own limit in most browsers (per site). */
const LS_LIMIT = 5 * 1024 * 1024;

/** A donut chart of `parts` ([{ name, bytes }]), its total in the middle, with a legend. */
function pie(parts, { title, centerLabel = 'in all', min } = {}) {
  const sl = slices(parts, min != null ? { min } : undefined);
  const total = sl.reduce((a, s) => a + s.bytes, 0);
  const R = 70; const C = 2 * Math.PI * R;
  const chart = svg('svg', { viewBox: '0 0 200 200', class: 'stg-pie', role: 'img', 'aria-label': `${title}: ${sl.map((s) => `${s.name} ${human(s.bytes)} (${pct(s.share)})`).join(', ')}` });
  chart.append(svg('circle', { cx: 100, cy: 100, r: R, class: 'stg-pie-track' }));
  sl.forEach((s, i) => {
    // (Too thin to draw (a sliver under a pixel or two): in the legend only.)
    const len = s.share * C - (sl.length > 1 ? 1.2 : 0); if (len < 1.5) return;
    chart.append(svg('circle', { cx: 100, cy: 100, r: R, class: `stg-pie-slice stg-c${i % COLORS}`, 'stroke-dasharray': `${len} ${C - len}`, 'stroke-dashoffset': -s.start * C, transform: 'rotate(-90 100 100)' }, svg('title', {}, document.createTextNode(`${s.name}: ${human(s.bytes)} (${pct(s.share)})`))));
  });
  chart.append(svg('text', { x: 100, y: 98, class: 'stg-pie-total', 'text-anchor': 'middle' }, document.createTextNode(human(total))));
  chart.append(svg('text', { x: 100, y: 120, class: 'stg-pie-sub', 'text-anchor': 'middle' }, document.createTextNode(centerLabel)));
  const legend = el('ul', { class: 'stg-legend' }, sl.map((s, i) => el('li', {},
    el('span', { class: `stg-dot stg-bg${i % COLORS}`, 'aria-hidden': 'true' }),
    el('span', { class: 'stg-legend-name', text: s.name, title: s.others ? s.others.join(', ') : undefined }),
    el('span', { class: 'stg-legend-size', text: `${human(s.bytes)} · ${pct(s.share)}` }))));
  return el('div', { class: 'stg-pie-wrap' }, chart, legend);
}

/** The size of the app's files kept for offline use (its caches), or null where it can't be read. */
async function offlineFiles() {
  if (!globalThis.caches) return null;
  try {
    let n = 0;
    for (const name of await caches.keys()) {
      const c = await caches.open(name);
      for (const req of await c.keys()) {
        const res = await c.match(req); if (!res) continue;
        const len = Number(res.headers.get('content-length'));
        n += Number.isFinite(len) && len > 0 ? len : (await res.clone().blob()).size;
      }
    }
    return n;
  } catch { return null; }
}

export function mount(host) {
  const device = el('section', { class: 'card stg-card' }, el('h2', { text: '📱 On this device' }), el('p', { class: 'small muted', text: 'Working it out…' }));
  let alive = true;

  async function drawDevice() {
    const rows = await usage();
    const [est, persisted, offline] = await Promise.all([
      navigator.storage?.estimate?.().catch(() => null) ?? null,
      navigator.storage?.persisted?.().catch(() => null) ?? null,
      offlineFiles(),
    ]);
    if (!alive) return;
    const mine = rows.reduce((a, r) => a + r.bytes, 0);
    const counted = mine + (offline ?? 0);
    // (What the browser counts beyond what's read here: its own bookkeeping, the models run on the phone.)
    const rest = est?.usage ? Math.max(0, est.usage - counted) : 0;
    const used = Math.max(est?.usage ?? 0, counted);
    const parts = [...rows.map((r) => ({ name: r.name, bytes: r.bytes })), ...(offline ? [{ name: 'App files for offline use', bytes: offline }] : []), ...(rest > 1024 ? [{ name: 'Browser\'s own (indexes, models run on the phone)', bytes: rest }] : [])];
    const lsBytes = rows.flatMap((r) => r.keys).filter((k) => k.where === 'ls').reduce((a, k) => a + k.bytes, 0);
    const list = el('ul', { class: 'stg-list' }, [...rows].sort((a, b) => b.bytes - a.bytes).map((r) => {
      const top = [...r.keys].sort((a, b) => b.bytes - a.bytes).slice(0, 8);
      return el('li', { class: 'stg-row' },
        el('details', {},
          el('summary', {}, el('span', { class: 'stg-row-name', text: r.name }), el('span', { class: 'stg-row-size', text: `${human(r.bytes)} · ${r.keys.length} item${r.keys.length === 1 ? '' : 's'}` })),
          el('ul', { class: 'stg-items' }, top.map((k) => el('li', {}, el('span', { text: itemName(k.key) }), el('span', { class: 'stg-row-size', text: human(k.bytes) })))),
          r.keys.length > top.length ? el('p', { class: 'small muted', text: `…and ${r.keys.length - top.length} more.` }) : null,
          r.clear ? el('button', { type: 'button', class: 'btn small', text: `Clear ${r.name}`, onclick: async () => { if (!confirm(`Clear ${r.name}? ${r.what}`)) return; await clearGroup(r); drawDevice(); } }) : el('p', { class: 'small muted', text: 'Your own work: deleted only from its own app.' })));
    }));
    device.replaceChildren(
      el('h2', { text: '📱 On this device' }),
      pie(parts, { title: 'On this device', centerLabel: 'on this device' }),
      est?.quota ? bar(used, est.quota, 'Used of what this browser allows') : el('p', { class: 'small muted', text: `${human(used)} kept on this device (this browser doesn't say its limit).` }),
      est?.quota ? el('p', { class: 'small muted', text: `The most this browser lets the app keep is ${human(est.quota)}: it depends on the phone's free space, and grows as the phone has more free.` }) : null,
      bar(lsBytes, LS_LIMIT, 'Small settings store (about 5 MB at most)'),
      el('p', { class: 'small muted', text: 'Settings, lists and small things are kept apart, in a store most browsers limit to about 5 MB; photos, videos and drawings go in the big one above.' }),
      persisted != null ? el('p', { class: 'small' }, persisted ? '🛡️ Protected: the phone won\'t clear the app\'s data to free space.' : el('span', {}, '⚠️ The phone may clear the app\'s data when it\'s low on space. ', el('button', { type: 'button', class: 'btn small', text: 'Protect it', onclick: async () => { let ok = false; try { ok = await navigator.storage.persist(); } catch { ok = false; } if (!ok) alert('The browser didn\'t allow it. On iPhone, adding the app to the Home Screen and using it often keeps its data.'); drawDevice(); } }))) : null,
      el('h3', { class: 'stg-h', text: 'What\'s in it' }),
      el('p', { class: 'small muted', text: 'Tap one for its largest items.' }),
      list);
  }

  const appLimits = el('section', { class: 'card stg-card' },
    el('h2', { text: '📏 Limits in the app' }),
    el('ul', { class: 'stg-explain' }, APP_LIMITS.map(([what, lim]) => el('li', {}, el('strong', { text: `${what}: ` }), lim))));

  host.append(el('div', { class: 'stg' }, device, appLimits));
  drawDevice();
  return () => { alive = false; };
}
