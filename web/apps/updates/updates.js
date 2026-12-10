// Weather (NWS alerts and forecast, air quality) and Sports (a calendar of your teams' games, with
// live scores and results, plus college football near your ZIP): two apps on the home screen
// (web/apps/weather, web/apps/sports), each mounting its own part of this module with `only`. Both load
// straight from public sources on the phone; no setup needed. Push notifications for the same things
// come from the weather-alerts and sports jobs. Routes: #/weather, #/sports.

import { leagueBadge } from '../../lib/league.js';
import { css, el, store, about } from '../../lib/dom.js';
import * as W from './weather-core.js';
import * as S from './sports-core.js';
import { nearbyColleges } from './college-sites.js';
import { nationalTv, isPrimetime } from './sports-feed-core.js';
import { calendarView, byDay, dayKey } from '../../lib/calendar.js';

css(new URL('./updates.css', import.meta.url));

const PLACE_KEY = 'cc.updates.place';
const WEATHER_CACHE = 'cc.updates.weather';
const TEAMS_KEY = 'cc.updates.teams';
const SPORTS_CACHE = 'cc.updates.sports';
const SPORTS_VIEW_KEY = 'cc.updates.sportsView';
const LOCAL_CFB_KEY = 'cc.updates.localCfb';
const CFB_LIST_KEY = 'cc.updates.cfbTeams';
const TZ = 'America/Denver';

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/geo+json, application/json' }, cache: 'no-store', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

/** mount(host, { only }): the Weather app (`only: 'weather'`) or the Sports app (`only: 'sports'`). */
export function mount(host, { only = 'weather' } = {}) {
  const panes = { weather: el('section', { class: 'upd-pane' }), sports: el('section', { class: 'upd-pane' }) };
  host.append(panes[only]);
  const timers = [];
  let active = null;

  function show() {
    const id = only;
    for (const [k, p] of Object.entries(panes)) p.hidden = k !== id;
    if (active !== id) { active = id; (id === 'weather' ? weather : sports).load(); }
  }

  // =====================================================================
  // Weather
  // =====================================================================

  const weather = (() => {
    const pane = panes.weather;
    let place = { ...W.DEFAULT_PLACE, ...store.json(PLACE_KEY, {}) };
    let loading = false;

    function savePlace(p) { place = p; store.set(PLACE_KEY, JSON.stringify(p)); }

    function locationBar(status) {
      const form = el('form', { class: 'upd-zip', hidden: true },
        el('input', { name: 'zip', inputmode: 'numeric', pattern: '\\d{5}', maxlength: 5, placeholder: 'ZIP code', value: place.zip ?? '', 'aria-label': 'ZIP code' }),
        el('button', { class: 'btn small-btn primary', text: 'Save' }),
        el('button', { type: 'button', class: 'btn small-btn', text: '📍 Here', onclick: useHere }));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const zip = form.zip.value.trim();
        if (!/^\d{5}$/.test(zip)) { form.zip.focus(); return; }
        try {
          const p = W.parseZip(await getJson(W.urls.zip(zip)));
          if (!p) throw new Error('ZIP not found');
          savePlace({ ...p });
          load(true);
        } catch (err) { status.textContent = `Couldn't look up ${zip}: ${err.message}`; }
      });
      return el('div', { class: 'upd-loc' },
        el('div', { class: 'row space' },
          el('strong', { text: `📍 ${place.name}${place.zip ? ` · ${place.zip}` : ''}` }),
          el('div', { class: 'row' },
            el('button', { class: 'btn small-btn ghost', text: 'Change', onclick: () => { form.hidden = !form.hidden; if (!form.hidden) form.zip.focus(); } }),
            el('button', { class: 'btn small-btn ghost', text: '⟳', 'aria-label': 'Refresh weather', onclick: () => load(true) }))),
        form, status);
    }

    function useHere() {
      navigator.geolocation?.getCurrentPosition(async (pos) => {
        const lat = +pos.coords.latitude.toFixed(4); const lon = +pos.coords.longitude.toFixed(4);
        let name = 'Current location';
        try { name = W.parsePoint(await getJson(W.urls.points(lat, lon)))?.city || name; } catch { /* keep generic name */ }
        savePlace({ zip: '', lat, lon, name });
        load(true);
      }, () => {}, { timeout: 15000 });
    }

    async function load(force = false) {
      const cached = store.json(WEATHER_CACHE, null);
      const fresh = cached && cached.lat === place.lat && cached.lon === place.lon;
      if (fresh) render(cached, { stale: true });
      else pane.replaceChildren(locationBar(el('p', { class: 'muted small', text: 'Loading the forecast…' })));
      if (loading || (!force && fresh && Date.now() - cached.at < 5 * 60_000)) { if (fresh) render(cached); return; }
      loading = true;
      const errors = [];
      const soft = (p, what) => p.catch((err) => { errors.push(`${what}: ${err.message}`); return null; });
      try {
        let point = place.point;
        if (!point || point.lat !== place.lat || point.lon !== place.lon) {
          const pt = W.parsePoint(await getJson(W.urls.points(place.lat, place.lon)));
          if (!pt) throw new Error('The Weather Service has no forecast for this place (US only).');
          point = { ...pt, lat: place.lat, lon: place.lon };
          savePlace({ ...place, point });
        }
        const [alerts, hourly, daily, grid, air] = await Promise.all([
          soft(getJson(W.urls.alerts(place.lat, place.lon)), 'Alerts'),
          soft(getJson(point.hourly), 'Hourly forecast'),
          soft(getJson(point.forecast), '7-day forecast'),
          soft(getJson(point.grid), 'Wind gusts'),
          soft(getJson(W.urls.airQuality(place.lat, place.lon, point.timeZone || TZ)), 'Air quality'),
        ]);
        const data = {
          at: Date.now(), lat: place.lat, lon: place.lon, tz: point.timeZone || TZ,
          alerts: alerts ? W.parseAlerts(alerts) : (fresh ? cached.alerts : []),
          hourly: hourly ? W.parsePeriods(hourly) : (fresh ? cached.hourly : []),
          daily: daily ? W.parsePeriods(daily) : (fresh ? cached.daily : []),
          gusts: grid ? W.parseGusts(grid) : (fresh ? cached.gusts : []),
          air: air ? W.parseAirQuality(air) : (fresh ? cached.air : null),
          errors,
        };
        store.set(WEATHER_CACHE, JSON.stringify(data));
        render(data);
      } catch (err) {
        // (Said plainly: offline, or the weather service didn't answer; with a way to try again.)
        const why = navigator.onLine === false || /failed to fetch|network|load failed/i.test(err.message) ? 'You\'re offline, or the weather service didn\'t answer.' : err.message;
        if (fresh) render(cached, { error: `Couldn't refresh: ${why}` });
        else pane.replaceChildren(locationBar(el('div', { class: 'upd-offline' }, el('p', { class: 'bad-text small', text: `Couldn't load the weather. ${why}` }),
          el('button', { type: 'button', class: 'btn small-btn', text: '⟳ Try again', onclick: () => load(true) }))));
      } finally { loading = false; }
    }

    function render(d, { stale = false, error = '' } = {}) {
      const now = Date.now();
      const status = el('p', { class: `small ${error ? 'bad-text' : 'muted'}`, text: error || `${stale ? 'Refreshing… · ' : ''}Updated ${ago(d.at)}${d.errors?.length ? ` · missing: ${d.errors.join('; ')}` : ''}` });
      const conditions = W.assess({ alerts: d.alerts, hourly: d.hourly, gusts: d.gusts, air: d.air, now, timeZone: d.tz, lat: d.lat, lon: d.lon });
      const nowP = d.hourly.find((p) => Date.parse(p.end) > now) ?? d.hourly[0];
      const aqiNow = d.air?.now?.aqi;
      const lvl = W.aqiLevel(aqiNow);
      const kids = [locationBar(status)];

      // Now
      if (nowP) {
        kids.push(el('section', { class: 'card upd-now' },
          el('div', { class: 'upd-now-main' },
            el('span', { class: 'upd-now-icon', 'aria-hidden': 'true', text: W.weatherEmoji(nowP.short, nowP.isDaytime) }),
            el('span', { class: 'upd-now-temp', text: `${nowP.tempF}°` }),
            el('span', { class: 'upd-now-text' }, el('strong', { text: nowP.short }), el('span', { class: 'muted small', text: [nowP.wind && `Wind ${nowP.wind}`, nowP.precip != null && `${nowP.precip}% precip`].filter(Boolean).join(' · ') }))),
          lvl != null ? el('div', { class: 'upd-aqi' },
            el('span', { class: 'upd-aqi-dot', style: { background: W.AQI_LEVELS[lvl].color } }),
            el('span', { text: `Air quality ${aqiNow} · ${W.AQI_LEVELS[lvl].name}` })) : null));
      }

      // Alerts and heads-ups
      const nws = conditions.filter((c) => c.kind === 'nws');
      const heads = conditions.filter((c) => c.kind !== 'nws');
      kids.push(el('h3', { text: nws.length ? `⚠️ Weather Service alerts (${nws.length})` : 'Weather Service alerts' }));
      if (!nws.length) kids.push(el('p', { class: 'muted small', text: 'No active alerts for this area.' }));
      for (const c of nws) {
        const a = d.alerts.find((x) => `nws:${x.key}` === c.key);
        kids.push(el('details', { class: `upd-alert ${c.level}` },
          el('summary', {}, el('strong', { text: c.title }), el('span', { class: 'small', text: c.detail })),
          a?.end ? el('p', { class: 'small muted', text: `Until ${W.localTime(a.end, d.tz, true)} · ${a.sender}` }) : null,
          a?.description ? el('p', { class: 'small upd-pre', text: a.description }) : null,
          a?.instruction ? el('p', { class: 'small upd-pre' }, el('strong', { text: 'What to do: ' }), a.instruction) : null));
      }
      kids.push(el('h3', { text: 'Heads-up (next 36 hours)' }));
      if (!heads.length) kids.push(el('p', { class: 'muted small', text: 'No freeze, strong wind or poor air quality expected.' }));
      for (const c of heads) {
        kids.push(el('div', { class: `upd-alert ${c.level}` },
          el('strong', { text: `${W.KIND_EMOJI[c.kind]} ${c.title}` }), el('span', { class: 'small', text: c.detail })));
      }

      // Hourly
      const hours = d.hourly.filter((p) => Date.parse(p.end) > now).slice(0, 24);
      if (hours.length) {
        const gustAt = (t) => d.gusts.find((g) => Math.abs(g.time - Date.parse(t)) < 1_800_000)?.mph;
        kids.push(el('h3', { text: 'Next 24 hours' }), el('div', { class: 'upd-hours' }, ...hours.map((p) => el('div', { class: 'upd-hour' },
          el('span', { class: 'small muted', text: W.localTime(p.start, d.tz).replace(':00', '') }),
          el('span', { 'aria-hidden': 'true', text: W.weatherEmoji(p.short, p.isDaytime) }),
          el('strong', { text: `${p.tempF}°` }),
          el('span', { class: 'small muted', text: p.precip ? `${p.precip}%` : ' ' }),
          el('span', { class: 'small muted', text: gustAt(p.start) ? `💨${gustAt(p.start)}` : ' ' })))));
      }

      // 7-day
      if (d.daily.length) {
        const rows = [];
        for (let i = 0; i < d.daily.length; i++) {
          const p = d.daily[i];
          const night = !p.isDaytime ? p : d.daily[i + 1] && !d.daily[i + 1].isDaytime ? d.daily[i + 1] : null;
          if (!p.isDaytime && i > 0) continue;
          rows.push(el('details', { class: 'upd-day' },
            el('summary', {},
              el('span', { class: 'upd-day-name', text: p.isDaytime ? p.name : 'Tonight' }),
              el('span', { 'aria-hidden': 'true', text: W.weatherEmoji(p.short, p.isDaytime) }),
              el('span', { class: 'upd-day-short small', text: p.short }),
              el('span', { class: 'upd-day-temps' }, p.isDaytime ? el('strong', { text: `${p.tempF}°` }) : null, night ? el('span', { class: 'muted', text: ` ${night.tempF}°` }) : null)),
            el('p', { class: 'small', text: p.detail }), night && night !== p ? el('p', { class: 'small muted', text: `${night.name}: ${night.detail}` }) : null));
          if (night === d.daily[i + 1]) i++;
        }
        kids.push(el('h3', { text: '7-day forecast' }), el('div', { class: 'upd-days' }, ...rows));
      }

      kids.push(el('div', { class: 'row wrap' },
        el('a', { class: 'btn small-btn', href: W.urls.page(d.lat, d.lon), target: '_blank', rel: 'noopener noreferrer', text: 'NWS forecast page' }),
        el('a', { class: 'btn small-btn', href: 'https://radar.weather.gov/', target: '_blank', rel: 'noopener noreferrer', text: 'Radar' }),
        el('a', { class: 'btn small-btn', href: 'https://www.airnow.gov/', target: '_blank', rel: 'noopener noreferrer', text: 'AirNow' })));
      kids.push(pushNote('weather-alerts', 'Push alerts for these (Weather Service alerts, freezes, wind, air quality) come from the weather-alerts job.'));
      kids.push(about('Sources: National Weather Service (alerts, forecast, gusts) and Open-Meteo (U.S. AQI, CAMS model). Air quality is a model estimate; AirNow has the official monitor readings.'));
      pane.replaceChildren(...kids.filter(Boolean));
    }

    return { load };
  })();

  // =====================================================================
  // Sports
  // =====================================================================

  const sports = (() => {
    const pane = panes.sports;
    let teams = store.json(TEAMS_KEY, null) ?? S.DEFAULT_TEAMS;
    let editing = false;
    let data = store.json(SPORTS_CACHE, {}); // "league:team" -> { at, team, games, error }
    let timer = 0;
    // Live stats (📊 Update stats, or a game's 📊): game id → { situation, leaders, teams, winProb, at }.
    const stats = {}; const open = new Set(); let statsNote = ''; let updating = false;
    // The calendar: week by default (the view you pick is remembered), starting on today.
    let cal = { view: 'week', ...store.json(SPORTS_VIEW_KEY, {}), anchor: dayKey() };
    const focusId = decodeURIComponent(/^#\/(?:updates\/)?sports\/([^/?#]+)/.exec(location.hash || '')?.[1] ?? '') || null; let focusSeen = false;
    if (!['day', 'week', 'month'].includes(cal.view)) cal.view = 'week';
    // College football in the local market (near the ZIP picked in Weather), on unless turned off.
    let localOn = store.get(LOCAL_CFB_KEY) !== 'off';
    let local = []; // [{ league: 'ncaaf', team, name, local: true, miles }]
    let localNote = '';
    const keyOf = (t) => `${t.league}:${t.team}`;
    const saveTeams = () => store.set(TEAMS_KEY, JSON.stringify(teams));
    const place = () => ({ ...W.DEFAULT_PLACE, ...store.json(PLACE_KEY, {}) });
    const followed = () => [...teams, ...(localOn ? local.filter((l) => !teams.some((t) => t.league === 'ncaaf' && String(t.team) === String(l.team))) : [])];

    async function loadTeam(t) {
      const sched = await getJson(S.urls.schedule(t.league, t.team));
      return { at: Date.now(), team: S.parseScheduleTeam(sched), games: S.parseSchedule(sched) };
    }

    /** The FBS teams near the Weather ZIP, from ESPN's college football team list (kept for a week). */
    async function findLocal() {
      if (!localOn) { local = []; return; }
      let cached = store.json(CFB_LIST_KEY, null);
      if (!cached || Date.now() - cached.at > 7 * 86_400_000) {
        try { cached = { at: Date.now(), list: S.parseTeamList(await getJson(S.urls.teams('ncaaf'))) }; store.set(CFB_LIST_KEY, JSON.stringify(cached)); } catch (err) { if (!cached) { localNote = `Couldn't load the college teams: ${err.message}`; return; } }
      }
      const p = place();
      local = nearbyColleges(cached.list, p).map((t) => ({ league: 'ncaaf', team: t.id, name: t.name, local: true, miles: t.miles }));
      localNote = local.length ? '' : 'No FBS teams found near this ZIP.';
    }

    // (📺 Primetime: the nationally televised NFL and NBA games, whoever plays, from the leagues' scoreboards:
    // in the games here, and (kept with the teams' games) on the home screen's Updates card.)
    const PRIME = 'prime:national';
    async function loadPrime(force) {
      const was = data[PRIME]; if (!force && was && Date.now() - was.at < (was.games?.some((g) => g.state === 'in') ? 45_000 : 10 * 60_000)) return;
      const games = [];
      await Promise.all(['nfl', 'nba'].map(async (league) => {
        try {
          for (const ev of (await getJson(S.urls.scoreboard(league)))?.events ?? []) {
            const comp = ev.competitions?.[0]; const g = S.parseGame(ev); if (!g || !comp) continue;
            const tv = nationalTv(comp); if (!isPrimetime(league, tv, g.date)) continue;
            if (Date.parse(g.date) < Date.now() - 36 * 3600_000) continue;
            games.push({ ...g, tv, league, primetime: true });
          }
        } catch { /* that league next time */ }
      }));
      data[PRIME] = { at: Date.now(), games: games.sort((a, b) => Date.parse(a.date) - Date.parse(b.date)) };
    }

    async function load(force = false) {
      render();
      await findLocal();
      await loadPrime(force);
      render();
      const all = followed();
      const stale = all.filter((t) => force || !data[keyOf(t)] || Date.now() - data[keyOf(t)].at > (hasLive() ? 45_000 : 5 * 60_000));
      await Promise.all(stale.map(async (t) => {
        try { data[keyOf(t)] = await loadTeam(t); } catch (err) { data[keyOf(t)] = { ...(data[keyOf(t)] ?? {}), at: Date.now(), error: err.message }; }
        render();
      }));
      try { store.set(SPORTS_CACHE, JSON.stringify(data)); } catch { /* quota: fine, it's a cache */ }
      schedule();
    }
    const hasLive = () => followed().some((t) => data[keyOf(t)]?.games?.some((g) => g.state === 'in'));
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => { if (!pane.hidden && document.visibilityState === 'visible') load(); else schedule(); }, hasLive() ? 45_000 : 5 * 60_000);
    }
    timers.push(() => clearTimeout(timer));

    /**
     * 📊 Update stats: every team's games again, the live scoreboards of their leagues (fresh scores,
     * clock, situation, leaders, team stats), and each live game's full summary (box score, win
     * probability) where ESPN lets the app read it.
     */
    async function updateStats() {
      if (updating) return;
      updating = true; statsNote = 'Updating…'; render();
      await load(true);
      const leagues = [...new Set(followed().map((t) => t.league))];
      const today = dayKey();
      let n = 0; let summaries = 0;
      await Promise.all(leagues.map(async (league) => {
        // Only the leagues with a game live or today.
        const games = followed().filter((t) => t.league === league).flatMap((t) => data[keyOf(t)]?.games ?? []);
        if (!games.some((g) => g.state === 'in' || dayKey(g.date) === today)) return;
        try {
          const board = S.parseScoreboard(await getJson(S.urls.scoreboard(league)));
          for (const [id, st] of board) {
            if (!games.some((g) => g.id === id)) continue;
            // The scoreboard is the freshest score: into the schedules too.
            for (const t of followed()) { const d = data[keyOf(t)]; const k = d?.games?.findIndex((g) => g.id === id) ?? -1; if (k >= 0) d.games[k] = { ...d.games[k], ...st.game, link: d.games[k].link ?? st.game.link }; }
            stats[id] = { ...stats[id], ...st, league };
            if (st.game.state === 'in') open.add(id);
            n++;
          }
        } catch { /* a league's scoreboard unreachable: its games keep their schedule scores */ }
        // The live games now (the scoreboard may have just started one), each once.
        const liveNow = [...new Map(followed().filter((t) => t.league === league).flatMap((t) => data[keyOf(t)]?.games ?? []).filter((g) => g.state === 'in').map((g) => [g.id, g])).values()];
        await Promise.all(liveNow.map(async (g) => {
          try { const sum = S.parseSummary(await getJson(S.urls.summary(league, g.id))); stats[g.id] = { ...stats[g.id], ...sum, leaders: sum.leaders.length ? sum.leaders : stats[g.id]?.leaders ?? [], teams: sum.teams.length ? sum.teams : stats[g.id]?.teams ?? [], league }; summaries++; } catch { /* the scoreboard's stats will do */ }
        }));
      }));
      updating = false;
      const live = new Set(followed().flatMap((t) => data[keyOf(t)]?.games ?? []).filter((g) => g.state === 'in').map((g) => g.id)).size;
      statsNote = `Updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${live ? ` · ${live} live` : ''}${n ? ` · stats for ${n} game${n === 1 ? '' : 's'}` : live ? '' : ' · no game live or today'}${summaries ? ` (${summaries} with box score)` : ''}.`;
      render();
    }
    /** One game's stats on demand (its 📊): the summary, else its league's scoreboard. */
    async function gameStats(g, t) {
      if (open.has(g.id) && stats[g.id]) { open.delete(g.id); render(); return; }
      open.add(g.id); stats[g.id] = { ...stats[g.id], loading: true }; render();
      try { stats[g.id] = { ...S.parseSummary(await getJson(S.urls.summary(t.league, g.id))), league: t.league }; } catch {
        try { const st = S.parseScoreboard(await getJson(S.urls.scoreboard(t.league))).get(g.id); stats[g.id] = st ? { ...st, league: t.league } : { error: 'No stats for this game yet.' }; } catch (err) { stats[g.id] = { error: `Couldn't load stats: ${err.message}` }; }
      }
      render();
    }
    /** The stats under a game: the situation and last play, win probability, top performers, key team stats. */
    function statsBlock(g, t) {
      const st = stats[g.id];
      if (!st || !open.has(g.id)) return null;
      if (st.loading) return el('div', { class: 'upd-stats muted small', text: 'Loading stats…' });
      if (st.error) return el('div', { class: 'upd-stats small bad-text', text: st.error });
      const sport = S.LEAGUES[t.league]?.sport;
      const rows = S.statRows(st.teams ?? [], sport, 4);
      const awayAbbr = g.away?.abbr ?? ''; const homeAbbr = g.home?.abbr ?? '';
      const lead = S.leaderRows(st.leaders, awayAbbr, homeAbbr, sport);
      const line = S.lineScore(st.teams, sport);
      // (A leader: the value big, the name under it; a dash where that team has none.)
      // (A leader: their headshot (or their initials), their name, and the value with its numbers bold.)
      const initials = (who) => String(who ?? '').split(/[\s.]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
      const cell = (v, side) => el('div', { class: `upd-lead-cell ${side}` },
        v ? (v.photo ? el('img', { class: 'upd-lead-pic', src: v.photo, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.replaceWith(el('span', { class: 'upd-lead-pic upd-lead-init', 'aria-hidden': 'true', text: initials(v.who) })) }) : el('span', { class: 'upd-lead-pic upd-lead-init', 'aria-hidden': 'true', text: initials(v.who) })) : null,
        v ? el('span', { class: 'upd-lead-who', text: v.who }) : el('span', { class: 'muted', text: '—' }),
        v ? el('span', { class: 'upd-lead-val' }, ...S.valueParts(v.value).flatMap(([n, w]) => [n ? el('strong', { text: n }) : null, w ? el('span', { class: 'muted', text: w }) : null]).filter(Boolean)) : null);
      return el('div', { class: 'upd-stats' },
        st.situation?.text || st.situation?.possession ? el('p', { class: 'small', text: [st.situation.possession && `🏈 ${st.situation.possession} ball`, st.situation.text].filter(Boolean).join(' · ') }) : null,
        st.situation?.lastPlay ? el('p', { class: 'small muted', text: `Last play: ${st.situation.lastPlay}` }) : null,
        st.winProb ? el('p', { class: 'small', text: `Win chance: ${awayAbbr} ${st.winProb.away}% · ${homeAbbr} ${st.winProb.home}%` }) : null,
        // The score by period (a box score's line), then the game's leaders side by side, then team stats.
        line ? el('table', { class: 'upd-line small', 'aria-label': 'Score by period' },
          el('thead', {}, el('tr', {}, el('th', { text: '' }), ...line.periods.map((p) => el('th', { text: p })), el('th', { class: 'upd-line-t', text: 'T' }))),
          el('tbody', {}, ...[line.away, line.home].map((side) => el('tr', {}, el('th', { text: side.abbr }), ...line.periods.map((_, i) => el('td', { text: side.lines[i] ?? '' })), el('td', { class: 'upd-line-t', text: side.score ?? '' }))))) : null,
        lead.length ? el('div', { class: 'upd-lead', 'aria-label': g.completed ? 'Game leaders' : 'Leaders' },
          el('div', { class: 'upd-lead-head small muted' }, el('span', { text: awayAbbr }), el('span', { text: homeAbbr })),
          ...lead.map((r) => el('div', { class: `upd-lead-row${r.overall ? ' upd-lead-one' : ''}` },
            el('div', { class: 'upd-lead-stat', text: r.label }),
            el('div', { class: 'upd-lead-pair' }, ...(r.overall ? [cell({ ...r.overall, who: `${r.overall.team ? `${r.overall.team} ` : ''}${r.overall.who}` }, 'one')] : [cell(r.away, 'away'), cell(r.home, 'home')]))))) : null,
        rows.length ? el('table', { class: 'upd-stat-table small' },
          el('thead', {}, el('tr', {}, el('th', { text: 'Team stats' }), el('th', { text: awayAbbr }), el('th', { text: homeAbbr }))),
          el('tbody', {}, ...rows.map((r) => el('tr', {}, el('th', { text: r.label }), el('td', { text: r.away }), el('td', { text: r.home }))))) : null,
        !st.situation?.text && !lead.length && !rows.length && !st.winProb && !line ? el('p', { class: 'small muted', text: 'No stats for this game yet.' }) : null,
        el('p', { class: 'muted small', text: `Stats as of ${new Date(st.at ?? Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` }));
    }

    /** Every followed team's games, once each (a game between two of them shows once), by day. */
    function gamesByDay() { return byDay(gamesFlat(), (x) => dayKey(x.g.date)); }
    function gamesFlat() {
      const seen = new Set(); const list = [];
      for (const t of followed()) {
        const d = data[keyOf(t)];
        for (const g of d?.games ?? []) {
          const k = g.id; // ESPN game ids are unique across leagues
          if (seen.has(k)) continue;
          seen.add(k);
          list.push({ g, t, info: d.team });
        }
      }
      for (const g of data[PRIME]?.games ?? []) if (!seen.has(g.id)) { seen.add(g.id); list.push({ g, t: { league: g.league, team: g.home?.id ?? '', prime: true }, info: null }); }
      list.sort((a, b) => Date.parse(a.g.date) - Date.parse(b.g.date));
      return list;
    }

    function gameItem({ g, t, info }, view) {
      const { us, them, at } = S.perspective(g, info?.id ?? t.team);
      const color = info?.color ?? us.color ?? '#555';
      const badge = el('span', { class: 'upd-badge', style: { background: color, color: info?.alt && info.alt.toLowerCase() !== color.toLowerCase() ? info.alt : '#fff' }, text: us.abbr || info?.abbr || String(t.team).toUpperCase() });
      const live = g.state === 'in';
      if (view === 'month') return el('span', { class: `cal-chip${live ? ' upd-live-chip' : ''}`, style: { background: live ? '#dc2626' : color }, text: `${live ? '● ' : ''}${us.abbr} ${at} ${them.abbr}` });
      const done = g.state === 'post' || g.completed;
      // The status column stays narrow: LIVE and the clock, the result, or the start time.
      const status = live ? [el('strong', { class: 'upd-live-tag', text: 'LIVE' }), el('span', { class: 'upd-clock', text: g.detail })]
        : [el('span', { text: done ? (S.result(g, info?.id ?? t.team) || 'Final') : /postponed|canceled|cancelled/i.test(g.detail) ? g.detail : new Date(g.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) })];
      // The score in its own column: our side, then theirs, one under the other.
      const scoreRow = (side, lead) => el('span', { class: `upd-score-row${lead ? ' lead' : ''}` }, el('span', { text: side.abbr }), el('b', { text: side.score ?? '0' }));
      const ahead = (x, y) => parseFloat(x.score ?? 0) > parseFloat(y.score ?? 0);
      const score = live || (done && us.score != null) ? el('span', { class: 'upd-score', 'aria-label': `${us.abbr} ${us.score ?? 0}, ${them.abbr} ${them.score ?? 0}` }, scoreRow(us, ahead(us, them)), scoreRow(them, ahead(them, us))) : null;
      const extra = view === 'day' ? [g.tv && `📺 ${g.tv}`, !done && g.odds?.details && `Line: ${g.odds.details}${g.odds.overUnder ? `, O/U ${g.odds.overUnder}` : ''}`, g.venue && `📍 ${g.venue}`].filter(Boolean) : [g.tv && `📺 ${g.tv}`].filter(Boolean);
      const statsBtn = live || done ? el('button', { type: 'button', class: `btn small-btn ghost upd-stats-btn${open.has(g.id) ? ' active' : ''}`, 'aria-label': `Stats: ${us.abbr} ${at} ${them.abbr}`, text: '📊', onclick: () => gameStats(g, t) }) : null;
      // (Its league's badge in the top right corner.)
      const lb = leagueBadge(t.league ?? g.league, { small: true }); lb?.classList.add('corner');
      return el('div', { class: `cal-item upd-game has-league${live ? ' upd-live' : ''}${done ? ' upd-done' : ''}${g.id === focusId ? ' upd-focus' : ''}`, 'data-game': g.id, 'data-league': t.league ?? g.league ?? '', style: { borderLeftColor: live ? '#dc2626' : color } }, lb,
        el('span', { class: 'cal-time small upd-status' }, ...status),
        el('span', { class: 'cal-what' },
          el('span', { class: 'upd-game-head' }, badge, el('strong', { text: `${at} ${them.short || them.name || them.abbr}` }), t.local ? el('span', { class: 'muted small', text: 'local' }) : null, t.prime || g.primetime ? el('span', { class: 'upd-prime small', text: `📺 Primetime · ${t.league === 'nba' ? 'NBA' : 'NFL'}` }) : null),
          extra.length ? el('span', { class: 'muted small', text: extra.join(' · ') }) : null,
          view === 'day' && g.link ? el('a', { class: 'small', href: g.link, target: '_blank', rel: 'noopener noreferrer', text: 'ESPN ›' }) : null),
        el('span', { class: 'upd-side' }, score, statsBtn),
        statsBlock(g, t));
    }

    function teamCard(t) {
      const d = data[keyOf(t)];
      const info = d?.team;
      const color = info?.color ?? '#555';
      const now = Date.now();
      const pick = d?.games ? S.pickGames(d.games, now) : {};
      const lines = [];
      if (pick.live) lines.push(el('p', { class: 'upd-live', text: `🔴 ${S.gameLine(pick.live, info?.id ?? t.team, now, TZ)}` }));
      if (pick.next && pick.next !== pick.live) lines.push(el('p', { class: 'small', text: `Next: ${S.gameLine(pick.next, info?.id ?? t.team, now, TZ)}` }));
      if (pick.last) lines.push(el('p', { class: 'small muted', text: `Last: ${S.gameLine(pick.last, info?.id ?? t.team, now, TZ)}` }));
      if (d && !d.games?.length && !d.error) lines.push(el('p', { class: 'small muted', text: 'No games scheduled right now (off-season?).' }));
      if (d?.error) lines.push(el('p', { class: 'small bad-text', text: `Couldn't refresh: ${d.error}` }));
      if (!d) lines.push(el('p', { class: 'small muted', text: 'Loading…' }));
      const sub = [S.LEAGUES[t.league]?.name, info?.record, info?.standing, t.local ? `${t.miles} mi away` : ''].filter(Boolean).join(' · ');
      const lb = leagueBadge(t.league); lb?.classList.add('corner');
      return el('article', { class: `card upd-team has-league${t.local ? ' upd-local' : ''}`, 'data-league': t.league, style: { borderLeftColor: color } }, lb,
        el('div', { class: 'card-head' },
          el('div', { class: 'upd-team-head' },
            el('span', { class: 'upd-badge', style: { background: color, color: info?.alt && info.alt.toLowerCase() !== color.toLowerCase() ? info.alt : '#fff' }, text: info?.abbr ?? String(t.team).toUpperCase() }),
            el('span', {}, el('strong', { text: info?.name ?? t.name ?? t.team }), el('span', { class: 'muted small', text: sub }))),
          editing && !t.local ? el('button', { class: 'btn small-btn ghost', text: 'Remove', onclick: () => { teams = teams.filter((x) => keyOf(x) !== keyOf(t)); saveTeams(); render(); } }) : null),
        ...lines);
    }

    async function addPicker(box, league) {
      box.replaceChildren(el('p', { class: 'muted small', text: 'Loading teams…' }));
      try {
        const list = S.parseTeamList(await getJson(S.urls.teams(league)));
        const filter = el('input', { type: 'search', placeholder: `Search ${S.LEAGUES[league].name} teams`, 'aria-label': 'Search teams' });
        const ul = el('div', { class: 'upd-team-list' });
        const draw = () => ul.replaceChildren(...list.filter((t) => t.name.toLowerCase().includes(filter.value.toLowerCase())).slice(0, 60).map((t) => el('button', {
          class: 'chip', disabled: teams.some((x) => x.league === league && (x.team === t.id || x.team.toLowerCase() === t.abbr.toLowerCase())),
          text: t.name, onclick: () => { teams.push({ league, team: t.id, name: t.name }); saveTeams(); editing = false; load(); },
        })));
        filter.addEventListener('input', draw);
        draw();
        box.replaceChildren(filter, ul);
      } catch (err) { box.replaceChildren(el('p', { class: 'bad-text small', text: `Couldn't load teams: ${err.message}` })); }
    }

    function render() {
      // (Opened on one game (a game tapped on the home screen, #/sports/<id>): its day shown, it picked out
      // and scrolled to, its stats open if it's on or over. Once.)
      if (focusId && !focusSeen) {
        const hit = gamesFlat().find((x) => String(x.g.id) === focusId);
        if (hit) {
          focusSeen = true; cal = { ...cal, view: 'day', anchor: dayKey(hit.g.date) };
          if ((hit.g.state === 'in' || hit.g.state === 'post' || hit.g.completed) && !open.has(hit.g.id)) setTimeout(() => gameStats(hit.g, hit.t));
          requestAnimationFrame(() => pane.querySelector(`[data-game="${CSS.escape(focusId)}"]`)?.scrollIntoView({ block: 'center' }));
        }
      }
      const kids = [
        el('div', { class: 'row space' },
          el('h3', { text: 'Games' }),
          el('button', { class: 'btn small-btn', text: updating ? 'Updating…' : '📊 Update stats', disabled: updating, 'aria-label': 'Update stats', onclick: updateStats })),
        statsNote ? el('p', { class: 'muted small upd-stats-note', 'aria-live': 'polite', text: statsNote }) : null,
        calendarView({
          state: cal, items: gamesByDay(), renderItem: gameItem, label: 'Games', empty: 'No games', agenda: true,
          onChange: (next) => { cal = next; store.set(SPORTS_VIEW_KEY, JSON.stringify({ view: cal.view })); render(); },
        }),
        el('div', { class: 'row space' },
          el('h3', { text: 'My teams' }),
          el('button', { class: 'btn small-btn ghost', text: editing ? 'Done' : 'Edit', onclick: () => { editing = !editing; render(); } })),
      ];
      if (editing) {
        const box = el('div', { class: 'upd-add' });
        kids.push(el('div', { class: 'card' },
          el('strong', { text: 'Add a team' }),
          el('div', { class: 'chips' }, ...Object.entries(S.LEAGUES).map(([k, L]) => el('button', { class: 'chip', text: L.name, onclick: () => addPicker(box, k) }))),
          box,
          el('button', { class: 'btn small-btn ghost', text: 'Reset to Denver teams', onclick: () => { teams = [...S.DEFAULT_TEAMS]; saveTeams(); load(); } })));
      }
      if (!teams.length) kids.push(el('p', { class: 'muted small', text: 'No teams yet. Tap Edit to add some.' }));
      kids.push(...teams.map(teamCard));
      // Local college football.
      const p = place();
      const toggle = el('button', { class: `chip${localOn ? ' active' : ''}`, 'aria-pressed': String(localOn), text: localOn ? 'On' : 'Off', onclick: () => { localOn = !localOn; store.set(LOCAL_CFB_KEY, localOn ? 'on' : 'off'); load(); } });
      kids.push(el('div', { class: 'row space upd-local-head' },
        el('h3', { text: '🏈 Local college football' }), toggle));
      kids.push(el('p', { class: 'muted small', text: `FBS teams within 150 miles of ${p.name}${p.zip ? ` (${p.zip})` : ''}. Change the ZIP in Weather.` }));
      if (localOn) {
        if (localNote) kids.push(el('p', { class: 'muted small', text: localNote }));
        kids.push(...local.filter((l) => !teams.some((t) => t.league === 'ncaaf' && String(t.team) === String(l.team))).map(teamCard));
      }
      kids.push(pushNote('sports', 'Push updates (final scores, game-day reminders with TV and line) come from the sports job, for the teams set in its settings.'));
      kids.push(el('p', { class: 'muted small', text: 'Scores, schedules and lines from ESPN\'s public data. Lines are for information only.' }));
      pane.replaceChildren(...kids.filter(Boolean));
    }

    return { load };
  })();

  // ---------- push status ----------

  function pushNote(jobId, text) {
    const url = (store.get('cc.workerUrl') || window.CC_CONFIG?.workerUrl || '').replace(/\/+$/, '');
    const token = store.get('cc.apiToken');
    const box = el('div', { class: 'card upd-push' }, el('strong', { text: '🔔 Push notifications' }), el('span', { class: 'small', text }));
    if (!url || !token) {
      box.append(el('span', { class: 'small muted', text: 'Not set up yet: pushes need the one-time cloud setup (ntfy, Worker, GitHub). Everything on this screen works without it.' }), el('a', { class: 'btn small-btn', href: '#/jobs', text: 'Jobs & setup' }));
      return box;
    }
    const status = el('span', { class: 'small muted', text: 'Checking…' });
    box.append(status, el('a', { class: 'btn small-btn', href: '#/jobs', text: 'Open Jobs' }));
    fetch(`${url}/api/jobs`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' }).then((r) => r.json()).then(({ jobs }) => {
      const j = jobs?.find((x) => x.id === jobId);
      status.textContent = !j ? 'This job hasn\'t reported in yet (it appears after its first run).'
        : `${j.enabled ? 'On' : 'Off'} · last run ${j.lastRun ? `${new Date(j.lastRun.startedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (${j.lastRun.status})` : 'never'}`;
    }).catch(() => { status.textContent = 'Couldn\'t reach your Worker.'; });
    return box;
  }

  const onVisible = () => { if (document.visibilityState === 'visible' && active) (active === 'weather' ? weather : sports).load(); };
  document.addEventListener('visibilitychange', onVisible);
  show();
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    for (const t of timers) t();
  };
}
