// Browser test for the Updates app: home screen -> Updates, Weather and Sports tabs with the Weather
// Service, Open-Meteo and ESPN mocked (shapes from test/fixtures/updates.js), at a fixed time.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { NOW, iso, ev, pointJson, alertsJson, hourlyJson, dailyJson, gridJson, airJson, scheduleJson, scoreboardJson, summaryJson, DEN } from '../fixtures/updates.js';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
let server; let browser; let origin;

before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = path.startsWith(BASE) ? path.slice(BASE.length) || 'index.html' : null;
    try { res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(await readFile(join(WEB, rel))); } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

async function mockApis(context, extra = {}) {
  const seen = [];
  const json = (body) => (route) => { seen.push(route.request().url()); return route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } }); };
  await context.route('https://api.weather.gov/points/**', json(pointJson));
  await context.route('https://api.weather.gov/alerts/active**', json(alertsJson));
  await context.route('https://api.weather.gov/gridpoints/BOU/58,61/forecast/hourly', json(hourlyJson));
  await context.route('https://api.weather.gov/gridpoints/BOU/58,61/forecast', json(dailyJson));
  await context.route('https://api.weather.gov/gridpoints/BOU/58,61', json(gridJson));
  await context.route('https://air-quality-api.open-meteo.com/**', json(airJson));
  await context.route('https://api.zippopotam.us/us/80401', json({ 'post code': '80401', places: [{ 'place name': 'Golden', 'state abbreviation': 'CO', latitude: '39.73', longitude: '-105.21' }] }));
  await context.route('https://site.api.espn.com/apis/site/v2/sports/*/*/teams/*/schedule', json(scheduleJson));
  await context.route('https://site.api.espn.com/apis/v2/sports/football/nfl/standings', json({ children: [{ name: 'AFC', standings: { entries: [{ team: DEN }] } }, { name: 'NFC', children: [{ standings: { entries: [{ team: { id: '9', abbreviation: 'GB', displayName: 'Green Bay Packers' } }] } }] }] }));
  for (const [pattern, body] of Object.entries(extra)) await context.route(pattern, json(body));
  return seen;
}

async function openApp(context, hash = '') {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.setFixedTime(NOW);
  await page.goto(`${origin}${BASE}${hash}`);
  return { page, errors };
}

test('Weather (its own app): alerts, heads-ups (freeze, wind, air quality), hourly and 7-day; ZIP change', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Denver' });
  const seen = await mockApis(context);
  const { page, errors } = await openApp(context);
  // The Updates card on the home screen, then its Weather tab.
  await page.click('.updates-head');
  await page.click('.upd-hub-tabs >> text=Weather');
  await page.waitForSelector('.upd-now');
  assert.equal(await page.textContent('#title'), 'Updates');
  assert.equal(await page.locator('.upd-tabs').count(), 0, 'no tabs: Sports is an app of its own');
  assert.match(await page.textContent('.upd-loc strong'), /Lakewood, CO · 80214/);
  assert.match(await page.textContent('.upd-now'), /45°[\s\S]*Mostly Cloudy[\s\S]*Air quality 62 · Moderate/);
  const text = await page.textContent('.upd-pane:not([hidden])');
  assert.match(text, /Weather Service alerts \(1\)/);
  assert.match(text, /Winter Storm Warning/);
  assert.match(text, /Hard freeze: low 24°F tonight/);
  assert.match(text, /Damaging wind: gusts to 62 mph tomorrow/);
  assert.match(text, /Air quality tomorrow: Unhealthy \(AQI 155\)/);
  assert.match(text, /Not set up yet/);
  assert.equal(await page.locator('.upd-hour').count(), 24);
  // Alert details open on tap.
  await page.click('.upd-alert summary >> text=Winter Storm Warning');
  assert.match(await page.textContent('details.upd-alert[open]'), /What to do: If you must travel/);
  assert.ok(seen.some((u) => u.includes('/alerts/active?point=39.7436,-105.0617')));

  // Change ZIP: looks it up, then asks the Weather Service for the new point.
  await page.getByRole('button', { name: 'Change' }).click();
  await page.fill('.upd-zip input', '80401');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForFunction(() => /Golden, CO · 80401/.test(document.querySelector('.upd-loc strong')?.textContent ?? ''));
  await page.waitForFunction(() => document.querySelector('.upd-now'));
  assert.ok(seen.some((u) => u.includes('/points/39.7300,-105.2100')));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Sports (its own app): Denver teams by default with next game, line, last result; add and remove teams', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Denver' });
  await mockApis(context);
  const { page, errors } = await openApp(context, '#/sports');
  await page.waitForSelector('.upd-team');
  await page.waitForFunction(() => !document.querySelector('.upd-pane:not([hidden])')?.textContent.includes('Loading…'));
  assert.equal(await page.locator('.upd-team').count(), 4);
  const first = await page.textContent('.upd-team');
  assert.match(first, /Denver Broncos/);
  assert.match(first, /5-2 · 1st in AFC West/);
  assert.match(first, /Next: Today 4:30 PM vs Chiefs · CBS · DEN -3\.5/);
  assert.match(first, /Last: W 24–17 vs Raiders/);

  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'NFL', exact: true }).click();
  await page.getByRole('button', { name: 'Green Bay Packers' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.upd-team').length === 5);
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('cc.updates.teams'))).at(-1), { league: 'nfl', team: '9', name: 'Green Bay Packers' });
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Remove' }).first().click();
  assert.equal(await page.locator('.upd-team').count(), 4);

  // Sports still opens on its own (#/sports, back to Updates), and as the Updates page's tab.
  assert.equal(await page.textContent('#title'), 'Sports');
  assert.equal(await page.getAttribute('#view-app .back', 'href'), '#/updates');
  await page.goto(`${origin}${BASE}#/updates/sports`);
  await page.waitForSelector('.upd-hub-tabs [aria-selected=true] >> text=Sports');
  await page.waitForSelector('.upd-team');
  await page.click('.upd-hub-tabs >> text=Weather');
  await page.waitForFunction(() => location.hash === '#/updates/weather');
  await page.waitForSelector('.upd-now');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Sports (its own app): a calendar of the games, week by default with today highlighted; day and month views; local college football from the ZIP', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Denver' });
  await mockApis(context);
  // ESPN's college football teams; each FBS team near Lakewood gets its own schedule.
  const college = (id, abbr, name, short, color) => ({ id, abbreviation: abbr, displayName: name, shortDisplayName: short, color });
  const CU = college('38', 'COLO', 'Colorado Buffaloes', 'Colorado', 'cfb87c');
  const UTAH = college('254', 'UTAH', 'Utah Utes', 'Utah', 'cc0000');
  const CFB = [CU, college('2005', 'AF', 'Air Force Falcons', 'Air Force', '003087'), college('36', 'CSU', 'Colorado State Rams', 'Colorado St', '1e4d2b'), college('2751', 'WYO', 'Wyoming Cowboys', 'Wyoming', '492f24'), college('333', 'ALA', 'Alabama Crimson Tide', 'Alabama', '9e1b32')];
  await context.route('https://site.api.espn.com/apis/v2/sports/football/college-football/standings', (r) => r.fulfill({ json: { children: [{ name: 'Big 12', standings: { entries: CFB.slice(0, 1).concat(CFB.slice(4)).map((team) => ({ team })) } }, { name: 'Mountain West', standings: { entries: CFB.slice(1, 4).map((team) => ({ team })) } }] }, headers: { 'access-control-allow-origin': '*' } }));
  await context.route('https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams/*/schedule', (r) => {
    const id = r.request().url().split('/teams/')[1].split('/')[0];
    const t = CFB.find((x) => x.id === id);
    const events = id === '38' ? [ev('cfb1', iso(4), 'pre', CU, UTAH, null, null)] : [];
    return r.fulfill({ json: { team: { ...t, recordSummary: '6-1' }, events }, headers: { 'access-control-allow-origin': '*' } });
  });
  const { page, errors } = await openApp(context, '#/sports');
  await page.waitForSelector('.cal');
  await page.waitForFunction(() => /Utah/.test(document.querySelector('.cal-today')?.textContent ?? ''));

  // Week view by default, as a list focused on today (Saturday Oct 17): the week before above it,
  // grayed and fading; the next two weeks below; scrolled so today is at the top.
  assert.equal(await page.textContent('.cal-views [aria-selected=true]'), 'Week');
  assert.equal(await page.textContent('.cal-title'), 'This week');
  assert.equal(await page.locator('.cal-day').count(), 21);
  assert.equal(await page.getAttribute('.cal-day.cal-focus', 'data-day'), '2026-10-17');
  assert.equal(await page.locator('.cal-day.cal-past').count(), 7);
  assert.equal(await page.locator('.cal-day.cal-future').count(), 13);
  const today = await page.textContent('.cal-day.cal-today');
  assert.match(today, /Sat\s*17\s*Oct\s*Today/);
  assert.match(today, /4:30 PM[\s\S]*vs Chiefs/, 'the Broncos game');
  assert.match(today, /6:00 PM[\s\S]*vs Utah[\s\S]*local/, 'and the local college game');
  assert.equal((today.match(/vs Chiefs/g) ?? []).length, 1, 'a game shows once');
  assert.match(await page.textContent('.cal-day[data-day="2026-10-16"]'), /W 24–17[\s\S]*vs Raiders/, 'yesterday\'s result');
  await page.waitForFunction(() => { const b = document.querySelector('.cal-agenda'); const f = b?.querySelector('.cal-focus'); return b && b.scrollTop > 0 && Math.abs(f.getBoundingClientRect().top - b.getBoundingClientRect().top) < 8; }, null, { polling: 100 });
  const look = await page.evaluate(() => ['2026-10-16', '2026-10-10', '2026-10-17', '2026-10-18'].map((d) => { const cs = getComputedStyle(document.querySelector(`.cal-day[data-day="${d}"]`)); return [+cs.opacity, cs.filter]; }));
  assert.ok(look[0][0] < 1 && /grayscale/.test(look[0][1]), 'yesterday grayed');
  assert.ok(look[1][0] < look[0][0], 'older days fade more');
  assert.equal(look[2][0], 1, 'today in full');
  assert.ok(look[3][0] < 1 && look[3][0] > look[0][0], 'the days ahead softer, but clearer than the past');
  assert.equal(await page.isDisabled('.cal-nav >> text=Today'), true);
  // Next week: focused a week on, today still in the list above it.
  await page.getByRole('button', { name: 'Next' }).click();
  assert.equal(await page.textContent('.cal-title'), 'Around Oct 24');
  assert.equal(await page.getAttribute('.cal-day.cal-focus', 'data-day'), '2026-10-24');
  assert.match(await page.textContent('.cal-list'), /@ Raiders/);
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  assert.equal(await page.textContent('.cal-title'), 'This week');

  // Month: today's cell highlighted; a day opens in Day view with the details.
  await page.getByRole('tab', { name: 'Month' }).click();
  assert.equal(await page.textContent('.cal-title'), 'October 2026');
  assert.equal(await page.locator('.cal-cell').count(), 35);
  assert.match(await page.getAttribute('.cal-cell.cal-today', 'aria-label'), /Saturday, October 17, today, 2 items/);
  assert.ok(await page.locator('.cal-chip').count() >= 4);
  await page.click('.cal-cell.cal-today');
  assert.equal(await page.textContent('.cal-views [aria-selected=true]'), 'Day');
  const day = await page.textContent('.cal-list');
  assert.match(day, /Line: DEN -3\.5, O\/U 44\.5/);
  assert.match(day, /Empower Field at Mile High/);
  // The view picked is remembered.
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('cc.updates.sportsView'))).view, 'day');

  // Local college football: FBS teams near the Weather ZIP (Lakewood), nearest first; Alabama isn't local.
  const local = await page.$$eval('.upd-local', (els) => els.map((e) => e.querySelector('strong').textContent));
  assert.deepEqual(local, ['Colorado Buffaloes', 'Air Force Falcons', 'Colorado State Rams', 'Wyoming Cowboys']);
  assert.match(await page.textContent('.upd-local'), /College football · 6-1 · 2\d mi away/);
  assert.match(await page.textContent('.upd-pane:not([hidden])'), /within 150 miles of Lakewood, CO \(80214\)/);
  // Turned off: gone from the list and the calendar.
  await page.click('.upd-local-head .chip');
  await page.waitForFunction(() => !document.querySelector('.upd-local'));
  assert.doesNotMatch(await page.textContent('.cal-list'), /Utah/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Sports (its own app): 📊 Update stats pulls live scores and stats on request; a live game stands out and fits', async () => {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, timezoneId: 'America/Denver' });
  const seen = await mockApis(context, {
    'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard': scoreboardJson,
    'https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=402': summaryJson,
  });
  await context.route('https://site.api.espn.com/apis/site/v2/sports/*/*/scoreboard', (r) => r.fulfill({ json: { events: [] }, headers: { 'access-control-allow-origin': '*' } }));
  await context.route('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard', (r) => { seen.push(r.request().url()); return r.fulfill({ json: scoreboardJson, headers: { 'access-control-allow-origin': '*' } }); });
  const { page, errors } = await openApp(context, '#/sports');
  await page.waitForFunction(() => /vs Chiefs/.test(document.querySelector('.cal-today')?.textContent ?? ''));
  // Not live yet: no live stats or box score asked for until the button (the scoreboards are read only for
  // the primetime games, and their scores don't go into your teams' games until then).
  assert.ok(!seen.some((u) => u.includes('/summary')));
  assert.equal(await page.locator('.upd-game.upd-live').count(), 0);

  await page.getByRole('button', { name: 'Update stats' }).click();
  await page.waitForSelector('.upd-game.upd-live');
  await page.waitForFunction(() => /Updated/.test(document.querySelector('.upd-stats-note')?.textContent ?? ''));
  assert.match(await page.textContent('.upd-stats-note'), /Updated \d+:\d\d [AP]M · 1 live · stats for 1 game \(1 with box score\)/);
  assert.ok(seen.some((u) => u.includes('/nfl/summary?event=402')));
  const card = page.locator('.upd-game.upd-live');
  const text = await card.textContent();
  assert.match(text, /LIVE[\s\S]*3rd 5:12/);
  assert.match(await card.locator('.upd-score').getAttribute('aria-label'), /DEN 14, KC 10/);
  // The live game's stats open by themselves: situation, last play, win chance, leaders, team stats.
  const st = await card.locator('.upd-stats').textContent();
  assert.match(st, /DEN ball · 3rd & 4 at KC 38/);
  assert.match(st, /Last play: B\.Nix pass short right/);
  assert.match(st, /Win chance: KC 32% · DEN 68%/);
  // Leaders side by side: each team's under its own name, a row a stat.
  const passing = card.locator('.upd-lead-row', { hasText: 'Passing' });
  assert.match(await passing.locator('.upd-lead-cell.away').textContent(), /P\. Mahomes\s*150 YDS/);
  assert.match(await passing.locator('.upd-lead-cell.home').textContent(), /B\. Nix\s*181 YDS/);
  assert.match(await card.locator('.upd-lead-row', { hasText: 'Rushing' }).locator('.upd-lead-cell.home').textContent(), /J\. Williams/);
  assert.match(st, /Total Yards\s*214\s*261/);
  // Color-coded: a red-tinted card with a red edge.
  const look = await card.evaluate((e) => { const cs = getComputedStyle(e); return { bg: cs.backgroundColor, edge: cs.borderLeftColor }; });
  assert.equal(look.edge, 'rgb(220, 38, 38)');
  assert.notEqual(look.bg, 'rgb(255, 255, 255)');
  // Everything fits the card: the status column stays narrow, the score and 📊 inside the right edge.
  const fit = await card.evaluate((e) => {
    const box = e.getBoundingClientRect();
    const r = (s) => e.querySelector(s).getBoundingClientRect();
    return { right: box.right, side: r('.upd-side').right, status: r('.upd-status').width, what: r('.cal-what').width, overflow: e.scrollWidth - e.clientWidth, page: document.documentElement.scrollWidth - innerWidth };
  });
  assert.ok(fit.side <= fit.right, 'score column inside the card');
  assert.ok(fit.status <= 80, `status column narrow (${fit.status})`);
  assert.ok(fit.what >= 100, `room left for the teams (${fit.what})`);
  assert.ok(fit.overflow <= 0 && fit.page <= 0, 'no sideways overflow');
  // 📊 folds the stats away and back.
  await card.getByRole('button', { name: 'Stats: DEN vs KC' }).click();
  assert.equal(await card.locator('.upd-stats').count(), 0);
  await card.getByRole('button', { name: 'Stats: DEN vs KC' }).click();
  await page.waitForSelector('.upd-game.upd-live .upd-stats >> text=Win chance');
  // Month view: the live game's chip in red.
  await page.getByRole('tab', { name: 'Month' }).click();
  assert.match(await page.textContent('.cal-chip.upd-live-chip'), /● DEN vs KC/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('📺 Primetime: nationally televised NFL and NBA games, whoever plays, in Sports\' games (not on the home screen\'s Updates card: that\'s your local games)', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Denver' });
  await mockApis(context);
  const T = (id, abbr, name, short) => ({ id, abbreviation: abbr, displayName: name, shortDisplayName: short, color: '003594' });
  const at = (h) => new Date(NOW + h * 3600e3).toISOString();
  const g = (id, home, away, tv) => ({ id, date: at(3), shortName: `${away.abbreviation} @ ${home.abbreviation}`, competitions: [{ status: { type: { state: 'pre', shortDetail: '8:15 PM' } }, broadcasts: [{ market: tv ? 'national' : 'home', names: [tv ?? 'KTLA'] }], competitors: [{ homeAway: 'home', team: home }, { homeAway: 'away', team: away }] }] });
  await context.route('https://site.api.espn.com/apis/site/v2/sports/*/*/scoreboard', (r) => r.fulfill({ json: { events: [] }, headers: { 'access-control-allow-origin': '*' } }));
  await context.route('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard', (r) => r.fulfill({ json: { events: [g('7001', T('14', 'LAR', 'Los Angeles Rams', 'Rams'), T('9', 'GB', 'Green Bay Packers', 'Packers'), 'NBC')] }, headers: { 'access-control-allow-origin': '*' } }));
  await context.route('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard', (r) => r.fulfill({ json: { events: [g('8001', T('13', 'LAL', 'Los Angeles Lakers', 'Lakers'), T('2', 'BOS', 'Boston Celtics', 'Celtics'), 'ESPN'), g('8002', T('20', 'PHI', 'Philadelphia 76ers', '76ers'), T('3', 'NO', 'New Orleans Pelicans', 'Pelicans'), null)] }, headers: { 'access-control-allow-origin': '*' } }));
  const { page, errors } = await openApp(context, '#/sports');
  await page.locator('.upd-prime').first().waitFor();
  const today = await page.locator('.cal-today').textContent();
  assert.match(today, /Packers[\s\S]*📺 Primetime · NFL/); assert.match(today, /Celtics[\s\S]*📺 Primetime · NBA/);
  assert.doesNotMatch(today, /Pelicans/, 'a local-TV game: not primetime');
  // The home screen's Updates card: your local teams only, not other teams' primetime games.
  await page.goto(page.url().replace(/#.*$/, '#/'));
  const card = page.locator('.updates-card'); await card.waitFor();
  assert.doesNotMatch(await card.textContent(), /GB @ LAR|BOS @ LAL/);
  assert.deepEqual(errors, []);
  await context.close();
});
