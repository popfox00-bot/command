// What sits on the home screen above the apps: today's weather and your teams' games at a glance (from
// what Weather and Sports last loaded, kept on the phone: Home makes no requests of its own). And Recent
// edits (unfinished work, newest first, each opening its app, which offers to continue), shown in the
// apps they belong to (Files and its Photo Editor), not on the home screen.

import { appIcon } from './icon.js';
import { leagueBadge } from './league.js';
import { el, store } from './dom.js';
import { idb } from './idb.js';

const WEATHER_CACHE = 'cc.updates.weather';
const SPORTS_CACHE = 'cc.updates.sports';
const PLACE_KEY = 'cc.updates.place';
const DEFAULT_PLACE_NAME = 'Lakewood, CO';

const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayOf = (iso) => {
  const d = new Date(iso); const t = new Date(); const k = (x) => x.toDateString();
  const tomorrow = new Date(t.getTime() + 86_400_000);
  return k(d) === k(t) ? 'Today' : k(d) === k(tomorrow) ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
};

/** A short summary of the weather Weather last loaded: { place, now, sky, high, low, rain, fog, alerts, at } or null. */
export function weatherSummary(data = store.json(WEATHER_CACHE, null), place = store.json(PLACE_KEY, {})) {
  if (!data?.hourly?.length && !data?.daily?.length) return null;
  const now = Date.now();
  const hour = (data.hourly ?? []).find((p) => Date.parse(p.end) > now) ?? data.hourly?.[0] ?? null;
  // (Today's high and low: the day's period and the night after it.)
  const day = (data.daily ?? []).find((p) => p.isDaytime && Date.parse(p.end) > now) ?? null;
  const night = (data.daily ?? []).find((p) => !p.isDaytime && Date.parse(p.end) > now) ?? null;
  // (The period going on now, for fog it opens with ("Patchy Fog then Sunny") that the hour's words may leave out.)
  const cur = (data.daily ?? []).find((p) => Date.parse(p.start) <= now && Date.parse(p.end) > now) ?? null;
  const fogNow = /fog|haze|smoke|mist/i.test(String(cur?.short ?? '').split(/\bthen\b/i)[0]);
  return {
    place: place?.name || DEFAULT_PLACE_NAME,
    now: hour?.tempF ?? day?.tempF ?? null, sky: hour?.short ?? day?.short ?? '',
    high: day?.tempF ?? null, low: night?.tempF ?? null, rain: hour?.precip ?? null,
    fog: fogNow || /fog|haze|smoke|mist/i.test(hour?.short ?? ''), alerts: (data.alerts ?? []).length, alert: data.alerts?.[0]?.event ?? data.alerts?.[0]?.headline ?? null, at: data.at,
  };
}

/** The forecast periods ahead (after the one going on now) from what Weather last loaded: [{ name, tempF, short, precip }]. */
export function weatherAhead(data = store.json(WEATHER_CACHE, null), now = Date.now()) {
  return (data?.daily ?? []).filter((p) => Date.parse(p.start) > now).slice(0, 4).map((p) => ({ name: p.name, tempF: p.tempF ?? null, short: p.short ?? '', precip: p.precip ?? null }));
}

/**
 * The game to show from what Sports last loaded: a live one first, else the next one coming up, else the
 * latest result (within two days). { game, live, at } or null.
 */
export function gameSummary(data = store.json(SPORTS_CACHE, {})) {
  const games = []; let at = 0;
  for (const [key, v] of Object.entries(data ?? {})) { if (!v?.games || key === PRIME_KEY) continue; at = Math.max(at, v.at ?? 0); for (const g of v.games) if (!g.primetime) games.push({ league: key.split(':')[0], ...g }); }
  if (!games.length) return null;
  const now = Date.now();
  const seen = new Map(); for (const g of games) seen.set(g.id, g);
  const all = [...seen.values()];
  const live = all.filter((g) => g.state === 'in');
  if (live.length) return { game: live[0], live: true, more: live.length - 1, at };
  const next = all.filter((g) => g.state === 'pre' && Date.parse(g.date) > now - 3 * 3600_000).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
  const last = all.filter((g) => g.completed && now - Date.parse(g.date) < 2 * 86_400_000).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  if (last && (!next || Date.parse(next.date) - now > 12 * 3600_000)) return { game: last, live: false, at };
  return next ? { game: next, live: false, at } : last ? { game: last, live: false, at } : null;
}

/** Where Sports keeps the nationally televised games (not your teams': kept off the home screen). */
const PRIME_KEY = 'prime:national';
/**
 * Every game today of your local teams (the teams Sports follows and the local college teams), from what it last
 * loaded; not the nationally televised primetime games of other teams. Once each, live ones first, then by
 * start time: [{ game, live, done }], each with its TV channel or streaming service (game.tv) when known.
 */
export function todayGames(data = store.json(SPORTS_CACHE, {}), now = new Date()) {
  const k = (d) => new Date(d).toDateString(); const today = k(now);
  const seen = new Map();
  for (const [key, v] of Object.entries(data ?? {})) { if (key === PRIME_KEY) continue; for (const g of v?.games ?? []) if (g?.id && g.date && k(g.date) === today && !g.primetime) seen.set(g.id, { league: key.split(':')[0], ...seen.get(g.id), ...g }); }
  return [...seen.values()].map((game) => ({ game, live: game.state === 'in', done: game.state === 'post' || !!game.completed }))
    .sort((a, b) => (b.live - a.live) || Date.parse(a.game.date) - Date.parse(b.game.date));
}

/** The two at-a-glance cards (weather, games), each opening its app. */
export function glanceCards() {
  const w = weatherSummary(); const g = gameSummary();
  const weather = el('a', { class: 'glance card', href: '#/weather', 'aria-label': 'Weather' },
    el('span', { class: 'glance-head small muted' }, el('span', { text: 'Weather' }), w ? el('span', { text: w.place }) : null),
    w ? el('span', { class: 'glance-main' }, el('strong', { class: 'glance-big', text: w.now != null ? `${w.now}°` : '—' }), el('span', { class: 'small', text: w.sky })) : el('span', { class: 'small muted', text: 'Open Weather to see your forecast here.' }),
    w ? el('span', { class: 'small muted', text: [w.high != null ? `H ${w.high}°` : null, w.low != null ? `L ${w.low}°` : null, w.rain ? `${w.rain}% rain` : null].filter(Boolean).join(' · ') || ago(w.at) }) : null,
    w?.alerts ? el('span', { class: 'glance-alert small', text: `⚠️ ${w.alert ?? 'Alert'}${w.alerts > 1 ? ` +${w.alerts - 1}` : ''}` }) : null);
  const side = (s) => (s ? `${s.abbr || s.short}${s.score != null ? ` ${s.score}` : ''}` : '');
  let line = 'Open Sports to see your teams here.'; let sub = '';
  if (g) {
    const { game } = g;
    line = `${side(game.away)}  @  ${side(game.home)}`;
    sub = g.live ? `🔴 ${game.detail || 'Live'}${g.more ? ` · +${g.more} live` : ''}` : game.completed ? `Final · ${dayOf(game.date)}` : `${dayOf(game.date)} ${timeOf(game.date)}${game.tv ? ` · ${game.tv}` : ''}`;
  }
  const sports = el('a', { class: `glance card${g?.live ? ' live' : ''}`, href: '#/sports', 'aria-label': 'Sports' },
    el('span', { class: 'glance-head small muted' }, el('span', { text: 'Sports' }), g ? el('span', { text: g.live ? 'Live' : g.game.completed ? 'Latest' : 'Next' }) : null),
    el('strong', { class: g ? 'glance-game' : 'small muted', text: line }),
    sub ? el('span', { class: 'small muted', text: sub }) : null);
  return el('div', { class: 'glance-row' }, weather, sports);
}

/** The next thing on the calendar (today first, then the coming two weeks): { title, when, day } or null. */
export async function nextEvent(now = new Date()) {
  const { normalizeEvent, upcoming, when } = await import('../apps/calendar/calendar-core.js');
  const { dayKey } = await import('./calendar.js');
  const list = ((await idb.get('calendar.events')) ?? []).map(normalizeEvent).filter(Boolean);
  if (!list.length) return null;
  const today = dayKey(now); const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  // (Today's that are over aren't next: all-day ones, and timed ones still to come or going on.)
  const next = upcoming(list, today, 14).find(({ event, date }) => date > today || event.allDay || (event.end || event.start || '') >= hhmm);
  if (!next) return null;
  return { title: next.event.title || 'Untitled', when: when(next.event), day: dayOf(`${next.date}T12:00:00`) };
}

let lastEvent = null;
/**
 * The home screen's Updates card: one card with a line of each of Calendar, Weather and Sports (the next
 * event, the weather now, your next or live game), each opening its tab of the Updates page.
 */
export function updatesCard() {
  const w = weatherSummary(); const g = gameSummary();
  const tabOf = { Calendar: 'calendar', Weather: 'weather', Sports: 'sports' };
  const row = (icon, name, main, sub, cls = '') => el('a', { class: `upd-prev ${cls}`, href: `#/updates/${tabOf[name.split(' ·')[0]] ?? ''}`, 'aria-label': `${name.split(' ·')[0]}: ${main}` },
    el('span', { class: 'upd-prev-icon', 'aria-hidden': 'true' }, appIcon(icon, 'upd-mini')),
    el('span', { class: 'upd-prev-text' }, el('span', { class: 'small muted', text: name }), el('strong', { class: 'upd-prev-main', text: main }), sub ? el('span', { class: 'small muted', text: sub }) : null));
  // (The last event read, shown at once when the card's drawn again, so it doesn't flash "Nothing coming up" while
  // Calendar's events are read again.)
  const calRow = (e) => (e ? row('calendar', 'Calendar', e.title, `${e.day} · ${e.when}`) : row('calendar', 'Calendar', 'Nothing coming up', 'Tap to add an event'));
  let cal = calRow(lastEvent);
  const weather = row('weather', w ? `Weather · ${w.place}` : 'Weather',
    w ? `${w.now != null ? `${w.now}° ` : ''}${w.sky}`.trim() || '—' : 'Open to see your forecast',
    w ? [w.high != null ? `H ${w.high}°` : null, w.low != null ? `L ${w.low}°` : null, w.alerts ? `⚠️ ${w.alert ?? 'Alert'}` : null].filter(Boolean).join(' · ') : '', w?.alerts ? 'alert' : '');
  const side = (x) => (x ? `${x.abbr || x.short}${x.score != null ? ` ${x.score}` : ''}` : '');
  // Sports: every game today, a line each (the card grows with them), each opening that game; with none
  // today, the next (or the last) one.
  const today = todayGames();
  let sports;
  if (today.length) {
    const live = today.some((x) => x.live);
    sports = el('div', { class: `upd-prev upd-prev-games${live ? ' live' : ''}` },
      el('a', { class: 'upd-prev-icon', href: '#/updates/sports', 'aria-label': 'Sports' }, appIcon('sports', 'upd-mini')),
      el('span', { class: 'upd-prev-text' },
        el('a', { class: 'small muted upd-prev-label', href: '#/updates/sports', text: `Sports · ${today.length === 1 ? 'today' : `${today.length} games today`}${live ? ' · Live' : ''}` }),
        el('span', { class: `upd-games${today.length > 4 ? ' many' : ''}` }, ...today.map(({ game, live: on, done }) => el('a', { class: `upd-game-line has-league${on ? ' live' : ''}`, href: `#/updates/sports/${encodeURIComponent(game.id)}`, 'aria-label': `${game.away?.abbr ?? ''} at ${game.home?.abbr ?? ''}: open this game` },
          corner(game.league), el('strong', { class: 'upd-game-teams', text: `${side(game.away)} @ ${side(game.home)}` }),
          el('span', { class: 'small muted upd-game-when', text: `${on ? `🔴 ${game.detail || 'Live'}` : done ? 'Final' : timeOf(game.date)}${game.tv && !done ? ` · 📺 ${game.tv}` : ''}` }))))));
  } else {
    let line = 'Open to see your teams'; let sub = '';
    if (g) { const { game } = g; line = `${side(game.away)} @ ${side(game.home)}`; sub = (g.live ? `🔴 ${game.detail || 'Live'}` : game.completed ? `Final · ${dayOf(game.date)}` : `${dayOf(game.date)} ${timeOf(game.date)}`) + (game.tv && !game.completed ? ` · 📺 ${game.tv}` : ''); }
    sports = row('sports', g?.live ? 'Sports · Live' : 'Sports', line, sub, g?.live ? 'live' : '');
    if (g?.game?.id) sports.href = `#/updates/sports/${encodeURIComponent(g.game.id)}`;
  }
  // (Each line opens its own tab of the Updates page; the heading, the page as it was left.)
  const card = el('div', { class: 'card updates-card', role: 'group', 'aria-label': 'Updates' },
    el('a', { class: 'updates-head', href: '#/updates', 'aria-label': 'Open Updates' }, el('strong', { text: 'Updates' }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })),
    cal, weather, sports);
  nextEvent().then((e) => { const was = JSON.stringify(lastEvent); lastEvent = e ?? null; if (JSON.stringify(lastEvent) !== was) { const n = calRow(lastEvent); cal.replaceWith(n); cal = n; } }).catch(() => {});
  return card;
}

/** A league's badge for a card's corner (or nothing). */
function corner(league) { const b = leagueBadge(league, { small: true }); b?.classList.add('corner'); return b; }

/** Unfinished work kept by the editors: [{ key, name, icon, href, at, blob? }] newest first. */
export async function recentEdits() {
  const SESSIONS = [
    ['editor.session', 'Photo Editor', '🖼️', '#/files/photo', (v) => v.blob],
    ['collage.session', 'Collage', '🧩', '#/files/collage', (v) => v.images?.[0]?.blob],
    ['scan.session', 'Scan', '📷', '#/files/scan', (v) => v.pages?.[0]?.blob],
    ['pdfwrite.session', 'PDF', '📄', '#/files/pdf', () => null],
  ];
  const out = [];
  for (const [key, name, icon, href, pic] of SESSIONS) {
    const v = await idb.get(key);
    if (!v || !v.savedAt) continue;
    const b = pic(v);
    out.push({ key, name, icon, href, at: v.savedAt, blob: b instanceof Blob && /^image\//.test(b.type || 'image/') ? b : null, file: v.name ?? null });
  }
  // (The drawing worked on last.)
  const draws = await idb.get('draw.list');
  if (Array.isArray(draws) && draws.length) {
    const d = [...draws].sort((a, b) => b.updated - a.updated)[0];
    const thumb = await idb.get(`draw.thumb.${d.id}`);
    out.push({ key: `draw.${d.id}`, name: 'Draw', icon: '✏️', href: '#/draw', at: d.updated, blob: thumb instanceof Blob ? thumb : null, thumb: typeof thumb === 'string' ? thumb : null, file: d.name });
  }
  return out.filter((r) => Date.now() - r.at < 30 * 86_400_000).sort((a, b) => b.at - a.at).slice(0, 6);
}

/**
 * The Recent edits strip (null when there's nothing unfinished), of the editors whose link `only` accepts
 * (all without it). URLs made for its pictures are kept in `urls` to free later.
 */
export async function recentStrip(urls, only = null) {
  const list = (await recentEdits()).filter((r) => !only || only(r.href));
  if (!list.length) return null;
  return el('section', { class: 'recent', 'aria-label': 'Recent edits' },
    el('h2', { class: 'small muted recent-title', text: 'Recent edits' }),
    el('div', { class: 'recent-row' }, ...list.map((r) => {
      let src = r.thumb ?? null;
      if (!src && r.blob) { src = URL.createObjectURL(r.blob); urls.push(src); }
      return el('a', { class: 'recent-item', href: r.href, 'aria-label': `Continue in ${r.name}` },
        src ? el('img', { class: 'recent-pic', src, alt: '' }) : appIcon(r.href.replace(/^#\//, '').split(/[/?]/)[0], 'recent-pic recent-icon'),
        el('span', { class: 'recent-name small', text: r.name }),
        el('span', { class: 'recent-when small muted', text: ago(r.at) }));
    })));
}

/**
 * A Recent edits strip kept in `host` (an app's page), of the editors whose link `only` accepts: drawn now
 * and again with refresh(); its pictures' URLs freed each time.
 */
export function recentIn(host, only) {
  let urls = []; let run = 0;
  const box = el('div', { class: 'recent-in' });
  host.append(box);
  async function refresh() {
    const me = ++run; const fresh = [];
    let strip = null; try { strip = await recentStrip(fresh, only); } catch { strip = null; }
    if (me !== run) { for (const u of fresh) URL.revokeObjectURL(u); return; }
    for (const u of urls) URL.revokeObjectURL(u);
    urls = fresh; box.replaceChildren(...(strip ? [strip] : []));
  }
  refresh();
  return { box, refresh };
}
