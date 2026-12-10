// On a computer (a wide window and a mouse): a desk, all on the one screen. Three monitors on it, each its own part
// of Command (Productivity, Creativity, Games, as the home screen groups them, your moves included), each with
// its own app open at once: an app opens on a monitor showing its group (◀ ▶ change a monitor's group; a box in its
// corner merges it with another). Behind them a window: the sky as it is now where you are (its colour from the sun's
// height, day and night) and the weather outside (desk-sky.js). On the wall car keys on a hook (Garage); on the desk a
// clock (Clock), a calculator (Calculator), a desk calendar (today, and what's coming up from Calendar) and a phone on
// a stand (Sports: today's games, live scores); each opens its app on the monitor nearest it.
// What the phone's Updates card shows is on the desk itself: the weather in the window, events on the calendar, games
// on the phone. The Dock along the bottom and every app work as on the phone.
import { appIcon } from './icon.js';
import { css, el, fill, store } from './dom.js';
import { skyWindow } from './desk-sky.js';
import { leagueBadge } from './league.js';

const STATE = 'cc.desk'; // (session: each monitor's app and category, which monitors are merged)
/**
 * About how wide each app needs to be to show without squeezing (CSS px); others ~360 (phone-sized): ‹ Apps is big
 * while an app fits its monitor, and ⛶ full screen is picked out when it doesn't.
 */
export const NEED = { world: 720, gta: 720, worldtrivia: 640, lawschool: 720, garage: 640, draw: 820, files: 760, calendar: 720, minecraft: 620, mapart: 640, mcdesign: 640, tradedesk: 900, inkling: 820, games: 440, sports: 620, weather: 560, updates: 620 };
/** Apps that live on the desk itself (not on a monitor's apps): each opens on the monitor nearest its object. */
export const DESK_APPS = { garage: 'keys', parking: 'keys', calculator: 'calc', clock: 'clock', sports: 'phone', weather: 'window', calendar: 'cal' };
/** The desk object an app (or an Updates tab) belongs to, or ''. */
export const objectOf = (id, hash = '') => (id === 'updates' ? DESK_APPS[String(hash).split('/')[2] || 'calendar'] ?? '' : DESK_APPS[id] ?? '');
/**
 * Merging monitors with their checkboxes: the first one ticked waits (`pending`); ticking another merges the two (and
 * any between them) into one, showing the first one's app. Ticking the merged one's box again separates them; with
 * two merged, the third can be ticked and then the merged one, to merge all three (the third's app shown).
 * → { span: [first, last] | null, owner, pending }.
 */
export function mergeStep(state, i) {
  const { span, owner, pending } = state;
  if (pending === i) return { span, owner, pending: null };
  if (pending != null) { const a = Math.min(pending, i); const b = Math.max(pending, i); const sp = span ? [Math.min(a, span[0]), Math.max(b, span[1])] : [a, b]; return { span: sp, owner: pending, pending: null }; }
  if (span && i === owner) return { span: null, owner: null, pending: null };
  return { span, owner, pending: i };
}
export const isDeskWidth = () => typeof matchMedia === 'function' && matchMedia('(min-width: 1400px) and (pointer: fine)').matches;

/**
 * The desk. `o`: { apps, categories: [[id, name]], catOf(id), homeApps(), mountInto(host, app, id),
 * weather() (Weather's summary, or null), ahead() (Weather's next periods: [{ name, tempF, short, precip }]),
 * games() (Sports: { today: [{ game, live, done }], next: { game, live } or null }), events() (→ Promise of Calendar's events) }. → { route(app, hash), screens } or null.
 */
export function startDesk(o) {
  if (!isDeskWidth()) return null;
  document.body.classList.add('desk-on');
  // (What the desk used to note of its use (the monitors chosen) is no longer kept: what's there is erased.)
  import('./idb.js').then(({ idb }) => idb.del('desk.usage')).catch(() => {});
  const cats = o.categories;
  const read = () => { try { return { screens: [null, null, null], cats: [0, 1, 2], span: null, owner: null, ...(JSON.parse(sessionStorage.getItem(STATE)) ?? {}) }; } catch { return { screens: [null, null, null], cats: [0, 1, 2], span: null, owner: null }; } };
  const keep = (s) => { try { sessionStorage.setItem(STATE, JSON.stringify(s)); } catch { /* private mode */ } };
  const st = read(); st.cats = (st.cats ?? [0, 1, 2]).map((c, i) => (Number.isInteger(c) && c >= 0 && c < cats.length ? c : i % cats.length));
  const root = el('section', { id: 'desk', class: 'desk', 'aria-label': 'Desk' });
  // (Its own styles, only on a computer: shown once they're in.)
  root.style.visibility = 'hidden'; css(new URL('./desk.css', import.meta.url)).then(() => { root.style.visibility = ''; });
  document.querySelector('#view-app').after(root);

  // ---- the window, behind the monitors ----
  const place = () => { const pl = store.json('cc.updates.place', null) ?? {}; return { lat: Number(pl.lat ?? 39.7436), lon: Number(pl.lon ?? -105.0617), name: pl.name || 'Lakewood, CO' }; };
  const weatherNow = () => { try { return o.weather() ?? null; } catch { return null; } };
  // (Over the sky, Weather's news: now, today's high and low, rain, any alert, and the periods ahead.)
  const sky = el('canvas', { class: 'desk-sky', 'aria-hidden': 'true' }); const label = el('span', { class: 'desk-window-label' });
  const facts = el('span', { class: 'desk-window-facts' }); const alert = el('span', { class: 'desk-window-alert', hidden: true }); const ahead = el('span', { class: 'desk-window-ahead' });
  const win = el('a', { class: 'desk-window', href: '#/updates/weather', 'data-object': 'window' }, sky, el('span', { class: 'desk-window-bars', 'aria-hidden': 'true' }), el('span', { class: 'desk-window-news' }, el('span', { class: 'desk-window-line' }, label, facts, alert), ahead));
  root.append(win);
  skyWindow(sky, () => { const w = weatherNow(); return { ...place(), sky: `${w?.sky ?? ''}${w?.fog && !/fog|haze|smoke|mist/i.test(w?.sky ?? '') ? ' patchy fog' : ''}` }; });
  const drawLabel = () => {
    const w = weatherNow(); label.textContent = w ? `${w.now != null ? `${w.now}° ` : ''}${w.sky || ''}${w.fog && !/fog|haze|smoke|mist/i.test(w.sky || '') ? ', patchy fog' : ''} · ${w.place}` : `${place().name} · tap for the forecast`;
    facts.textContent = w ? [w.high != null ? `H ${w.high}°` : null, w.low != null ? `L ${w.low}°` : null, w.rain ? `${w.rain}% rain` : null].filter(Boolean).join(' · ') : ''; facts.hidden = !facts.textContent;
    alert.textContent = w?.alerts ? `⚠️ ${w.alert ?? 'Weather alert'}${w.alerts > 1 ? ` +${w.alerts - 1}` : ''}` : ''; alert.hidden = !w?.alerts;
    let next = []; try { next = (o.ahead?.() ?? []).slice(0, 4); } catch { next = []; }
    ahead.replaceChildren(...next.map((p) => el('span', { class: 'desk-ahead' }, el('strong', { text: p.name }), ` ${p.tempF != null ? `${p.tempF}°` : ''} ${p.short || ''}${p.precip ? ` · ${p.precip}%` : ''}`)));
    win.setAttribute('aria-label', `The window: ${[label.textContent, facts.textContent, alert.textContent, ...next.map((p) => `${p.name} ${p.tempF ?? ''}° ${p.short || ''}`)].filter(Boolean).join('. ')} (opens Weather)`);
  };
  drawLabel(); setInterval(drawLabel, 60_000); addEventListener('storage', (e) => { if (/^cc\.updates\./.test(e.key ?? '')) drawLabel(); });

  // ---- the monitors: side by side, touching; each with its category (◀ ▶ to change it) and a box to merge it ----
  const row = el('div', { class: 'desk-monitors' }); root.append(row);
  let pending = null;
  const screens = [0, 1, 2].map((i) => {
    const host = el('div', { class: 'dscreen-host' });
    const title = el('span', { class: 'dscreen-app' }); const back = el('a', { class: 'dscreen-back', href: '#/', text: '‹' });
    const name = el('strong', { class: 'dscreen-name' });
    const mon = el('div', { class: 'dmon', 'data-monitor': String(i + 1) });
    const prev = el('button', { type: 'button', class: 'dscreen-arrow', 'aria-label': `Monitor ${i + 1}: the category before`, text: '◀', onclick: () => shuffle(i, -1) });
    const next = el('button', { type: 'button', class: 'dscreen-arrow', 'aria-label': `Monitor ${i + 1}: the next category`, text: '▶', onclick: () => shuffle(i, 1) });
    const merge = el('input', { type: 'checkbox', class: 'dscreen-merge', title: 'Merge with another monitor: tick this one, then the other', 'aria-label': `Merge monitor ${i + 1} with another`, onchange: () => onMerge(i) });
    const full = el('button', { type: 'button', class: 'icon-btn dscreen-full', 'aria-label': `Full screen: the app on monitor ${i + 1}`, title: 'Full screen', text: '⛶', hidden: true, onclick: () => { const s = screens[i]; const app = s.mounted && o.apps.find((a) => a.id === s.mounted.id); if (app) fullScreen(app, st.screens[i]?.startsWith('page:') ? null : st.screens[i], i); } });
    const node = el('section', { class: 'dscreen', 'data-screen': String(i + 1) },
      el('header', { class: 'dscreen-head' }, back, prev, name, next, title, el('span', { class: 'grow' }), full, el('label', { class: 'dscreen-merge-wrap' }, merge)), host);
    back.addEventListener('click', (e) => { e.preventDefault(); close(i); });
    mon.append(el('div', { class: 'dmon-bezel' }, node, el('span', { class: 'dmon-led', 'aria-hidden': 'true' })), el('span', { class: 'dmon-neck', 'aria-hidden': 'true' }), el('span', { class: 'dmon-foot', 'aria-hidden': 'true' }));
    row.append(mon);
    return { i, node, host, title, back, name, full, merge, mon, mounted: null, get cat() { return cats[st.cats[i]]; } };
  });
  const drawNames = () => { for (const s of screens) { const [, nm] = s.cat; s.name.textContent = nm; s.node.setAttribute('aria-label', `Monitor ${s.i + 1}: ${nm}`); s.back.setAttribute('aria-label', `${nm}: its apps`); } };
  /** Monitor i shows another category (its app, if any, closed): ◀ ▶. */
  function shuffle(i, step) {
    st.cats[i] = (st.cats[i] + step + cats.length) % cats.length; keep(st); drawNames();
    if (screens[i].mounted) close(i); else launcher(screens[i]);
  }

  // ---- merged monitors: the first ticked shows its app as wide as all of them; the others out of the way ----
  function onMerge(i) {
    const r = mergeStep({ span: st.span, owner: st.owner, pending }, i);
    st.span = r.span; st.owner = r.owner; st.auto = false; pending = r.pending; keep(st); applySpan();
  }
  /**
   * An app wider than one monitor (its NEED) opens across two by itself: merged with a neighbour showing no app (the
   * right one first). Undone when it closes or a narrower app takes its place. Monitors merged by hand are left alone.
   */
  function autoFit(i, app) {
    if (st.span && !st.auto) return;
    const single = visibleScreens().reduce((t, x) => t + x.node.getBoundingClientRect().width, 0) / screens.length; if (!single) return;
    const wide = needOf(app) > single + 8;
    if (st.span) {
      const inside = i >= st.span[0] && i <= st.span[1];
      if (inside && wide) { if (st.owner !== i) { st.owner = i; keep(st); applySpan(); } return; }
      if (!inside && !wide) return;
      unAuto(); if (!wide) return;
    }
    if (!wide) return;
    const n = [i + 1, i - 1].find((k) => k >= 0 && k < screens.length && !st.screens[k]); if (n == null) return;
    st.span = [Math.min(i, n), Math.max(i, n)]; st.owner = i; st.auto = true; pending = null; keep(st); applySpan();
  }
  function unAuto() { if (!st.auto) return; st.span = null; st.owner = null; st.auto = false; keep(st); applySpan(); }
  function applySpan() {
    const sp = st.span; const owner = sp ? st.owner : -1;
    for (const x of screens) {
      const inSpan = sp && x.i >= sp[0] && x.i <= sp[1];
      x.mon.hidden = !!inSpan && x.i !== owner; x.mon.style.flexGrow = inSpan && x.i === owner ? String(sp[1] - sp[0] + 1) : '';
      x.mon.classList.toggle('joined', !!inSpan && x.i === owner);
      x.merge.checked = x.i === pending || (!!inSpan && x.i === owner);
      x.mon.classList.toggle('merge-waiting', x.i === pending);
      x.merge.title = x.i === owner && sp ? 'Merged: untick to separate' : x.i === pending ? 'Now tick the monitor to merge with' : 'Merge with another monitor: tick this one, then the other';
    }
    root.classList.toggle('merge-picking', pending != null);
    const visible = screens.filter((x) => !x.mon.hidden);
    for (const x of screens) { x.mon.classList.toggle('first', x === visible[0]); x.mon.classList.toggle('last', x === visible.at(-1)); }
    for (const x of screens) fitMark(x);
    clearTimeout(fitT); fitT = setTimeout(() => { for (const x of screens) fitMark(x); }, 320); // (once the monitors have grown)
  }
  let fitT = 0;
  // (Whether the app on a monitor fits it: then ‹ back is big; if not, ⛶ full screen stands out.)
  function fitMark(x) {
    const app = x.mounted && o.apps.find((a) => a.id === x.mounted.id); x.full.hidden = !app;
    if (!app) { x.node.classList.remove('fits', 'squeezed'); return; }
    const fits = needOf(app) <= x.node.getBoundingClientRect().width + 8;
    x.node.classList.toggle('fits', fits); x.node.classList.toggle('squeezed', !fits); x.full.classList.toggle('primary', !fits);
  }
  const needOf = (app) => NEED[app.id] ?? NEED[app.parent] ?? 360;
  addEventListener('resize', () => { for (const x of screens) fitMark(x); });

  // ---- full screen: the app over the whole desk, a page of its own; ‹ Desk back ----
  const fullBox = el('section', { class: 'desk-full', 'aria-label': 'Full screen', hidden: true });
  root.append(fullBox); let fullOff = null;
  async function fullScreen(app, hash, fromScreen = null) {
    if (fromScreen != null) { const s = screens[fromScreen]; s.mounted?.unmount?.(); s.mounted = null; st.screens[fromScreen] = null; launcher(s); }
    fullOff?.(); fullOff = null;
    const host = el('div', { class: 'desk-full-host' });
    fill(fullBox, el('header', { class: 'desk-full-head' }, el('button', { type: 'button', class: 'btn desk-full-back', text: '‹ Desk', onclick: () => exitFull() }), el('strong', { text: app.name })), host);
    fullBox.dataset.app = app.id; fullBox.hidden = false; root.classList.add('full-on'); st.full = hash ?? `page:${app.id}`; keep(st);
    if (!hash) { host.append(el('iframe', { class: 'dscreen-frame', src: app.href, title: app.name, allow: 'fullscreen; clipboard-write; autoplay' })); fullOff = () => {}; }
    else { const m = await o.mountInto(host, app, app.id); fullOff = () => m?.unmount?.(); }
    document.title = `${app.name} · Command`;
  }
  function exitFull(go = true) {
    if (fullBox.hidden) return; fullOff?.(); fullOff = null; fill(fullBox); fullBox.hidden = true; root.classList.remove('full-on'); st.full = null; keep(st);
    if (go && location.hash !== '#/') location.hash = '#/';
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !fullBox.hidden && !document.querySelector('dialog[open]')) exitFull(); });

  // ---- a monitor's apps (its category's; the desk's own apps are on the desk), each opened right there ----
  function launcher(s) {
    const apps = o.homeApps().filter((a) => o.catOf(a.id) === s.cat[0] && !DESK_APPS[a.id]);
    const tile = (a) => el('a', { class: 'app-tile', href: a.href, 'data-app': a.id, 'aria-label': a.name, onclick: (e) => { e.preventDefault(); target = { id: a.id, i: s.i }; if (!a.href.startsWith('#/')) { target = null; page(s.i, a); } else if (location.hash === a.href) route(a, a.href); else location.hash = a.href; } }, appIcon(a), el('span', { class: 'app-name', text: a.name }));
    s.host.replaceChildren(el('div', { class: 'dscreen-home' }, el('div', { class: 'dscreen-grid' }, apps.map(tile))));
    s.title.textContent = ''; s.back.hidden = true; s.node.classList.remove('has-app'); delete s.node.dataset.scene;
  }
  function close(i) { if (st.auto && st.span && i >= st.span[0] && i <= st.span[1]) unAuto(); const s = screens[i]; s.mounted?.unmount?.(); s.mounted = null; st.screens[i] = null; keep(st); launcher(s); fitMark(s); }
  const visibleScreens = () => screens.filter((x) => !x.mon.hidden);
  /** The monitor nearest a desk object (by where they are across the desk). */
  function nearestTo(obj) {
    const node = root.querySelector(`[data-object="${obj}"]`); const r = node?.getBoundingClientRect(); if (!r || !r.width) return null;
    const cx = r.left + r.width / 2; let best = null; let bd = Infinity;
    for (const x of visibleScreens()) { const m = x.mon.getBoundingClientRect(); const d = Math.abs(m.left + m.width / 2 - cx); if (d < bd) { bd = d; best = x.i; } }
    return best;
  }
  /**
   * The monitor an app opens on: a desk app's, the one nearest its object; else one showing its category (that
   * category switched onto the last one used, if none is).
   */
  let lastUsed = 0;
  function screenOf(app, hash) {
    const obj = objectOf(app.id, hash); if (obj) { const n = nearestTo(obj); if (n != null) return n; }
    let a = app; for (let k = 0; k < 4 && a && !o.catOf(a.id) && a.parent; k++) a = o.apps.find((x) => x.id === a.parent);
    const c = a ? o.catOf(a.id) : null; const ci = cats.findIndex(([id]) => id === c);
    if (ci < 0) return visibleScreens().some((x) => x.i === lastUsed) ? lastUsed : visibleScreens()[0].i;
    const showing = visibleScreens().find((x) => st.cats[x.i] === ci); if (showing) return showing.i;
    const i = visibleScreens().some((x) => x.i === lastUsed) ? lastUsed : visibleScreens()[0].i;
    st.cats[i] = ci; keep(st); drawNames(); return i;
  }
  function page(i, app) {
    autoFit(i, app); const s = screens[i]; s.mounted?.unmount?.(); s.node.classList.add('has-app');
    s.host.replaceChildren(el('iframe', { class: 'dscreen-frame', src: app.href, title: app.name, allow: 'fullscreen; clipboard-write; autoplay' }));
    s.mounted = { id: app.id, unmount: null }; s.title.textContent = app.name; s.back.hidden = false; st.screens[i] = `page:${app.id}`; keep(st); fitMark(s); lastUsed = i;
  }
  async function open(i, app, hash) {
    const s = screens[i]; lastUsed = i;
    if (s.mounted?.id !== app.id) { s.mounted?.unmount?.(); s.mounted = null; s.node.classList.add('has-app'); const m = await o.mountInto(s.host, app, app.id); if (m.stale) return; s.mounted = m; }
    s.title.textContent = app.name; s.back.hidden = false; st.screens[i] = hash; keep(st); fitMark(s);
    // (Its look inside the monitor: its backdrop.)
    import('./scenes.js').then((m) => { const k = m.sceneKey(app.id, hash); if (k) s.node.dataset.scene = k; else delete s.node.dataset.scene; }).catch(() => {});
    for (const x of screens) x.node.classList.toggle('current', x === s);
    document.title = `${app.name} · Command`;
  }
  // (Monitor i shows the app: if it's hidden inside merged monitors, it becomes the one shown.)
  const show = (i) => { if (st.span && i >= st.span[0] && i <= st.span[1] && st.owner !== i) { st.owner = i; keep(st); applySpan(); } };
  function restore(i) { const h = st.screens[i]; if (h?.startsWith('page:')) { const pa = o.apps.find((a) => a.id === h.slice(5)); if (pa) { page(i, pa); return; } } const id = h?.split('/')[1]; const app = o.apps.find((a) => a.id === id && a.load); if (app) open(i, app, h); else launcher(screens[i]); }

  // ---- the desk: keys on a hook (Garage), a phone on its stand (Sports), the clock (Clock), a calculator, the calendar ----
  root.append(deskKeys(), el('div', { class: 'desk-top', 'aria-label': 'On the desk' }, deskPhone(o), deskClock(), deskCalc(), deskCalendar(o)));
  // (A desk object tapped: its app opens on the monitor nearest it.)
  let target = null;
  root.addEventListener('click', (e) => {
    const a = e.target.closest?.('[data-object] a, a[data-object]'); if (!a) return;
    const obj = a.closest('[data-object]').dataset.object; const n = nearestTo(obj); const href = a.getAttribute('href');
    if (n == null || !href?.startsWith('#/')) return;
    e.preventDefault(); const app = o.apps.find((x) => x.id === href.split('/')[1]); target = app ? { id: app.id, i: n } : null;
    if (location.hash === href && app) route(app, href); else location.hash = href;
  });

  drawNames();
  for (const s of screens) launcher(s);
  for (const s of screens) if (st.screens[s.i]) restore(s.i);
  applySpan();
  if (st.full && !st.full.startsWith('page:')) { const id = st.full.split('/')[1]; const fa = o.apps.find((a) => a.id === id && a.load); if (fa) fullScreen(fa, st.full); }
  /** Show `app` on its monitor (or, with none, every monitor's apps): true when handled here. */
  async function route(app, hash) {
    if (!app) { if (hash === '#/' || hash === '' || hash === '#') { exitFull(false); for (const s of screens) close(s.i); } return true; }
    if (!fullBox.hidden) { if (fullBox.dataset.app === app.id) return true; exitFull(false); }
    const i = target?.id === app.id ? target.i : screenOf(app, hash); target = null;
    show(i); autoFit(i, app); await open(i, app, hash); return true;
  }
  return { screens, route };
}

// ---- the desk clock: the time; tapped, the Clock app (world clock, timer, stopwatch) on the nearest monitor ----
const two = (n) => String(n).padStart(2, '0');
const day = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
function deskClock() {
  const face = el('span', { class: 'aclock-time', 'aria-live': 'off' }); const ampm = el('span', { class: 'aclock-ampm' });
  const btn = el('a', { class: 'aclock', href: '#/clock', 'aria-label': 'Clock' }, el('span', { class: 'aclock-screen' }, face, ampm));
  const draw = () => { const d = new Date(); const h = d.getHours() % 12 || 12; face.textContent = `${h}:${two(d.getMinutes())}`; ampm.textContent = d.getHours() < 12 ? 'AM' : 'PM'; btn.setAttribute('aria-label', `Clock: ${h}:${two(d.getMinutes())} ${ampm.textContent} (opens Clock)`); };
  draw(); setInterval(draw, 1000);
  return el('div', { class: 'desk-item desk-clock', 'data-object': 'clock' }, btn);
}

// ---- keys on a hook on the wall (Garage), and a calculator on the desk (Calculator) ----
function deskKeys() {
  const svg = `<svg viewBox="18 0 44 100" aria-hidden="true"><rect x="22" y="2" width="36" height="12" rx="3" fill="#8a6d3b"/><circle cx="30" cy="8" r="2" fill="#5c4422"/><circle cx="50" cy="8" r="2" fill="#5c4422"/><path d="M40 14v10" stroke="#9aa0a8" stroke-width="3"/><path d="M40 24a5 5 0 1 1 0 .1" fill="none" stroke="#9aa0a8" stroke-width="3"/><circle cx="40" cy="36" r="9" fill="none" stroke="#c9ccd2" stroke-width="3"/><g transform="rotate(-14 34 44)"><rect x="26" y="42" width="16" height="22" rx="7" fill="#2b2d42"/><circle cx="34" cy="50" r="2.4" fill="#e5484d"/><circle cx="34" cy="57" r="2.4" fill="#adb5bd"/><path d="M32 64h4v30l-2 4-2-4z" fill="#c9ccd2"/><path d="M36 74h4M36 80h3M36 86h4" stroke="#c9ccd2" stroke-width="2"/></g><g transform="rotate(16 46 44)"><path d="M44 44h7a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-7z" fill="#d4a017"/><path d="M47 60h3v28l-1.5 3-1.5-3z" fill="#d4a017"/><path d="M50 70h3M50 76h2M50 82h3" stroke="#d4a017" stroke-width="2"/></g></svg>`;
  // (Tapped: Garage or Parking, each opening on the nearest monitor.)
  const menu = el('div', { class: 'dkeys-menu', role: 'menu', 'aria-label': 'Open', hidden: true },
    el('a', { class: 'dkeys-pick', role: 'menuitem', href: '#/garage' }, el('span', { 'aria-hidden': 'true', text: '🚗' }), ' Garage'),
    el('a', { class: 'dkeys-pick', role: 'menuitem', href: '#/parking' }, el('span', { 'aria-hidden': 'true', text: '🅿️' }), ' Parking'));
  const btn = el('button', { type: 'button', class: 'dkeys', 'aria-label': 'Car keys on a hook (Garage or Parking)', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }); btn.innerHTML = svg;
  const shut = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', () => { menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('a').focus(); });
  menu.addEventListener('click', () => setTimeout(shut));
  document.addEventListener('pointerdown', (e) => { if (!box.contains(e.target)) shut(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { shut(); btn.focus(); } });
  const box = el('div', { class: 'desk-keys', 'data-object': 'keys' }, btn, menu);
  return box;
}
function deskCalc() {
  const keys = Array.from({ length: 20 }, (_, k) => `<rect x="${9 + (k % 4) * 17}" y="${40 + Math.floor(k / 4) * 15}" width="14" height="11" rx="2.5" fill="${k % 4 === 3 ? '#f59f00' : k < 4 ? '#868e96' : '#495057'}"/><rect x="${9 + (k % 4) * 17}" y="${49 + Math.floor(k / 4) * 15}" width="14" height="2" rx="1" fill="rgb(0 0 0 / .35)"/>`).join('');
  const a = el('a', { class: 'dcalc', href: '#/calculator', 'aria-label': 'Calculator (opens Calculator)' });
  // (Lying flat on the desk: seen at an angle, a little turned, its shadow under it.)
  a.innerHTML = `<svg viewBox="0 0 84 124" aria-hidden="true"><rect x="2" y="6" width="80" height="116" rx="9" fill="#0d0f12"/><rect x="2" y="2" width="80" height="116" rx="9" fill="#25292e"/><rect x="2" y="2" width="80" height="116" rx="9" fill="none" stroke="#3a3f46" stroke-width="1.5"/><rect x="9" y="9" width="66" height="24" rx="3" fill="#a7c957"/><rect x="9" y="9" width="66" height="7" rx="3" fill="rgb(255 255 255 / .18)"/><text x="70" y="28" text-anchor="end" font-size="15" font-family="monospace" fill="#1b2d0f">0</text>${keys}</svg>`;
  return el('div', { class: 'desk-item desk-calc', 'data-object': 'calc' }, el('span', { class: 'dcalc-shadow', 'aria-hidden': 'true' }), a);
}

// ---- the desk calendar: the month, today's date and day; below them what's coming up from Calendar ----
function deskCalendar(o) {
  const month = el('span', { class: 'dcal-month' }); const num = el('span', { class: 'dcal-day' }); const wd = el('span', { class: 'dcal-weekday' }); const next = el('ul', { class: 'dcal-next' });
  const card = el('a', { class: 'dcal', href: '#/updates/calendar', 'aria-label': 'Desk calendar (opens Calendar)' }, el('span', { class: 'dcal-rings', 'aria-hidden': 'true' }), month, num, wd, next);
  let shown = '';
  const draw = async () => {
    const d = new Date(); const key = day(d);
    if (shown !== key) { shown = key; month.textContent = d.toLocaleDateString([], { month: 'long' }); num.textContent = String(d.getDate()); wd.textContent = d.toLocaleDateString([], { weekday: 'long' }); }
    let evs = [];
    try { evs = (await o.events()).filter((x) => x.at >= Date.now() - 3600_000).slice(0, 4); } catch { evs = []; }
    next.replaceChildren(...evs.map((n) => el('li', { class: 'dcal-ev' }, el('strong', { text: n.title || 'Untitled' }), n.when ? el('span', { text: n.when }) : null)));
    next.hidden = !evs.length; evs = evs.map((n) => `${n.title || 'Untitled'}${n.when ? ` · ${n.when}` : ''}`);
    card.setAttribute('aria-label', `Desk calendar: ${wd.textContent}, ${month.textContent} ${num.textContent}. ${evs.length ? `Coming up: ${evs.join('; ')}` : 'Nothing coming up'} (opens Calendar)`);
  };
  draw(); setInterval(draw, 60_000);
  return el('div', { class: 'desk-item desk-cal', 'data-object': 'cal' }, card);
}

// ---- the phone on its stand: Sports (today's games of your teams, live ones first; else the next or latest) ----
const side = (x) => (x ? `${x.abbr || x.short || ''}${x.score != null ? ` ${x.score}` : ''}` : '');
const clockOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** The lines the phone shows: [{ id, teams, when, live }] and its heading. */
export function phoneLines(g) {
  if (g?.today?.length) return { head: g.today.some((x) => x.live) ? 'Live' : 'Today', lines: g.today.map(({ game, live, done }) => ({ id: game.id, league: game.league ?? '', teams: `${side(game.away)} @ ${side(game.home)}`, when: `${live ? `🔴 ${game.detail || 'Live'}` : done ? 'Final' : clockOf(game.date)}${game.tv && !done ? ` · 📺 ${game.tv}` : ''}`, live })) };
  const n = g?.next; if (!n?.game) return { head: 'No games', lines: [] };
  const { game } = n; const d = new Date(game.date); const dd = d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return { head: n.live ? 'Live' : game.completed ? 'Latest' : 'Next', lines: [{ id: game.id, league: game.league ?? '', teams: `${side(game.away)} @ ${side(game.home)}`, when: n.live ? `🔴 ${game.detail || 'Live'}${game.tv ? ` · 📺 ${game.tv}` : ''}` : game.completed ? `Final · ${dd}` : `${dd} ${clockOf(game.date)}${game.tv ? ` · 📺 ${game.tv}` : ''}`, live: !!n.live }] };
}
const cornerBadge = (league) => { const b = leagueBadge(league, { small: true }); b?.classList.add('corner'); return b; };
function deskPhone(o) {
  const head = el('span', { class: 'dphone-head' }); const list = el('span', { class: 'dphone-list' });
  const phone = el('div', { class: 'dphone', role: 'group' }, el('span', { class: 'dphone-notch', 'aria-hidden': 'true' }), el('span', { class: 'dphone-screen' }, el('a', { class: 'dphone-top', href: '#/updates/sports' }, el('span', { 'aria-hidden': 'true', text: '🏆' }), head), list));
  const draw = () => {
    let g = null; try { g = o.games?.() ?? null; } catch { g = null; }
    const { head: h, lines } = phoneLines(g); head.textContent = `Sports · ${h}`;
    list.replaceChildren(...(lines.length ? lines.map((x) => el('a', { class: `dphone-game has-league${x.live ? ' live' : ''}`, href: x.id ? `#/updates/sports/${encodeURIComponent(x.id)}` : '#/updates/sports' }, cornerBadge(x.league), el('strong', { text: x.teams }), el('span', { text: x.when })))
      : [el('a', { class: 'dphone-empty', href: '#/updates/sports', text: 'Open Sports to see your teams here' })]));
    phone.classList.toggle('live', lines.some((x) => x.live));
    phone.setAttribute('aria-label', `Phone: Sports · ${h}. ${lines.map((x) => `${x.teams}, ${x.when}`).join('; ') || 'no games'}`);
  };
  draw(); setInterval(draw, 30_000); addEventListener('storage', (e) => { if (/^cc\.updates\./.test(e.key ?? '')) draw(); });
  return el('div', { class: 'desk-item desk-phone', 'data-object': 'phone' }, phone, el('span', { class: 'dphone-stand', 'aria-hidden': 'true' }));
}
