// Events (`npm run test:web`): ticket search with Ticketmaster and SeatGeek stood in for, prices compared, saved, Calendar, your teams.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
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


const TM = { _embedded: { events: [{ id: 'A1', name: 'Taylor Swift | The Eras Tour', url: 'https://www.ticketmaster.com/event/A1', dates: { start: { localDate: '2027-06-03', localTime: '19:00:00' } }, priceRanges: [{ currency: 'USD', min: 89.5, max: 449.5 }], classifications: [{ segment: { name: 'Music' } }], _embedded: { venues: [{ name: 'Empower Field', city: { name: 'Denver' }, state: { stateCode: 'CO' } }] } }] } };
const SG = { events: [{ id: 9, title: 'Taylor Swift', datetime_local: '2027-06-03T19:00:00', url: 'https://seatgeek.com/taylor-swift-tickets/9', type: 'concert', venue: { name: 'Empower Field', city: 'Denver', state: 'CO' }, stats: { lowest_price: 120, listing_count: 1832 }, performers: [] },
  { id: 11, title: 'Taylor Swift Tribute Night', datetime_local: '2027-03-01T20:00:00', url: 'https://seatgeek.com/x/11', type: 'concert', venue: { name: 'Bluebird', city: 'Denver', state: 'CO' }, stats: { lowest_price: 25 }, performers: [] }] };
async function open({ keys = null, sports = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const asked = []; await context.route(/^https:\/\//, (r) => {
    const u = new URL(r.request().url()); asked.push(u);
    const j = (b, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (u.hostname === 'app.ticketmaster.com') return u.searchParams.get('apikey') === 'TMKEY' ? j(TM) : j({ fault: {} }, 401);
    if (u.hostname === 'api.seatgeek.com') return u.searchParams.get('client_id') === 'SGID' ? j(SG) : j({ status: 403 }, 403);
    return r.abort();
  });
  await context.addInitScript(([k, s]) => { if (k) localStorage.setItem('cc.events.keys', JSON.stringify(k)); if (s) localStorage.setItem('cc.updates.sports', JSON.stringify(s)); }, [keys, sports]);
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}${BASE}index.html#/events`); await page.locator('.ev').waitFor();
  return { context, page, errors, asked };
}

test('Events without keys: asks for them (kept on the phone), and still links every site\'s search for what you typed', async () => {
  const { context, page, errors, asked } = await open();
  assert.ok(await page.getByLabel('Ticketmaster API key').count() && await page.getByLabel('SeatGeek client ID').count());
  await page.getByLabel('Search events').fill('Taylor Swift'); await page.getByLabel('City').fill('Denver'); await page.getByRole('button', { name: 'Find tickets' }).click();
  const links = page.locator('.ev-site'); await links.first().waitFor(); assert.equal(await links.count(), 6);
  assert.equal(await links.filter({ hasText: 'StubHub' }).getAttribute('href'), 'https://www.stubhub.com/secure/search?q=Taylor%20Swift%20Denver');
  assert.equal(asked.filter((u) => /ticketmaster|seatgeek/.test(u.hostname)).length, 0, 'no API asked without keys');
  // Keys saved on this phone, not with the rest (not synced).
  await page.getByLabel('Ticketmaster API key').fill('TMKEY'); await page.getByLabel('SeatGeek client ID').fill('SGID'); await page.getByRole('button', { name: 'Save keys' }).click();
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('cc.events.keys'))), { tm: 'TMKEY', sg: 'SGID' });
  assert.ok(!(await page.evaluate(() => localStorage.getItem('cc.events') ?? '')).includes('TMKEY'));
  assert.deepEqual(errors, []); await context.close();
});

test('Events with keys: one event from both sites, the best price first; compare all-in with prices you checked; save; Calendar', async () => {
  const { context, page, errors } = await open({ keys: { tm: 'TMKEY', sg: 'SGID' } });
  await page.getByLabel('Search events').fill('Taylor Swift'); await page.getByRole('button', { name: 'Concerts' }).click(); await page.getByRole('button', { name: 'Find tickets' }).click();
  await page.locator('.ev-card').first().waitFor();
  assert.match(await page.locator('.card h3').first().textContent(), /2 events/);
  const eras = page.locator('.ev-card', { hasText: 'Eras Tour' });
  assert.match(await eras.textContent(), /Ticketmaster \$89\.50.*SeatGeek \$120.*from\$89\.50/);
  await eras.click(); await page.locator('.ev-event').waitFor();
  assert.match(await page.locator('.ev-best').textContent(), /Ticketmaster: \$111\.88 a ticket.*\$223\.76 for 2, all-in.*\$76\.24 less than SeatGeek/);
  assert.equal(await page.locator('.ev-cmp li', { hasText: 'SeatGeek' }).getByRole('link').getAttribute('href'), 'https://seatgeek.com/taylor-swift-tickets/9');
  assert.match(await page.locator('.ev-cmp li', { hasText: 'TickPick' }).getByRole('link', { name: 'Check price' }).getAttribute('href'), /^https:\/\/www\.tickpick\.com\/search\?q=Taylor%20Swift/);
  // A price seen on TickPick (all-in) beats them.
  await page.getByLabel('Price on TickPick').fill('99'); await page.getByLabel('Price on TickPick').press('Tab');
  await page.locator('.ev-best', { hasText: 'TickPick: $99 a ticket' }).waitFor();
  await page.getByLabel('How many tickets').selectOption('4'); await page.locator('.ev-best', { hasText: '$396 for 4' }).waitFor();
  await page.getByRole('button', { name: 'Save' }).click(); await page.getByRole('button', { name: 'Add to Calendar' }).click();
  await page.getByRole('status').filter({ hasText: 'Added to Calendar' }).waitFor();
  const cal = await page.evaluate(() => new Promise((ok) => { const r = indexedDB.open('app'); r.onsuccess = () => { try { const t = r.result.transaction(r.result.objectStoreNames[0]).objectStore(r.result.objectStoreNames[0]).get('calendar.events'); t.onsuccess = () => ok(t.result); t.onerror = () => ok(null); } catch { ok(null); } }; r.onerror = () => ok(null); }));
  if (cal) assert.ok(cal.some((e) => e.title === 'Taylor Swift | The Eras Tour' && e.date === '2027-06-03' && e.start === '19:00'));
  await page.getByRole('tab', { name: /Saved/ }).click();
  assert.match(await page.locator('.ev-card').textContent(), /best\$99TickPick/);
  assert.deepEqual(errors, []); await context.close();
});

test('Events: your teams\' next games from Sports, a tap to their tickets', async () => {
  const soon = new Date(Date.now() + 5 * 86400000).toISOString();
  const { context, page, errors, asked } = await open({ keys: { tm: 'TMKEY', sg: '' }, sports: { 'nba:den': { games: [{ id: 'g1', date: soon, state: 'pre', home: { name: 'Denver Nuggets' }, away: { name: 'Los Angeles Lakers' } }] } } });
  const row = page.locator('.ev-teams li', { hasText: 'Los Angeles Lakers at Denver Nuggets' }); await row.waitFor();
  await row.getByRole('button', { name: 'Tickets' }).click(); await page.locator('.ev-card').first().waitFor();
  const tm = asked.find((u) => u.hostname === 'app.ticketmaster.com'); assert.equal(tm.searchParams.get('keyword'), 'Los Angeles Lakers Denver Nuggets'); assert.equal(tm.searchParams.get('classificationName'), 'Sports');
  assert.deepEqual(errors, []); await context.close();
});
