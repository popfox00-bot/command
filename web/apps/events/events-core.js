// Events' rules, apart from the screen: the ticket sites (each one's search, and whether its prices include fees),
// reading Ticketmaster's and SeatGeek's answers into one shape, the same event found on both put together, the best
// price, prices you check on the other sites compared all-in, and your teams' next games (from Sports).

/** [id, name, search link for words, its listed prices: 'all-in' (fees included) or 'plus fees'] */
export const SITES = [
  ['ticketmaster', 'Ticketmaster', (q) => `https://www.ticketmaster.com/search?q=${encodeURIComponent(q)}`, 'plus fees'],
  ['seatgeek', 'SeatGeek', (q) => `https://seatgeek.com/search?search=${encodeURIComponent(q)}`, 'plus fees'],
  ['stubhub', 'StubHub', (q) => `https://www.stubhub.com/secure/search?q=${encodeURIComponent(q)}`, 'plus fees'],
  ['vividseats', 'Vivid Seats', (q) => `https://www.vividseats.com/search?searchTerm=${encodeURIComponent(q)}`, 'plus fees'],
  ['tickpick', 'TickPick', (q) => `https://www.tickpick.com/search?q=${encodeURIComponent(q)}`, 'all-in'],
  ['gametime', 'Gametime', (q) => `https://gametime.co/search?q=${encodeURIComponent(q)}`, 'all-in'],
].map(([id, name, search, prices]) => ({ id, name, search, prices }));
export const siteOf = (id) => SITES.find((s) => s.id === id);
export const CATEGORIES = [['', 'All'], ['music', 'Concerts'], ['sports', 'Sports'], ['theater', 'Theater'], ['comedy', 'Comedy'], ['family', 'Family']];

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v) * 100) / 100 : null);

// ---- the APIs (each with your own free key, kept on this phone) ----
/** Ticketmaster's Discovery API search link. `category`: one of CATEGORIES' ids. */
export function tmUrl({ key, q = '', city = '', category = '', from = '', size = 30 }) {
  const seg = { music: 'Music', sports: 'Sports', theater: 'Arts & Theatre', comedy: 'Arts & Theatre', family: 'Family' }[category];
  const p = new URLSearchParams({ apikey: key, size: String(size), sort: 'date,asc', countryCode: 'US' });
  if (q || category === 'comedy') p.set('keyword', [q, category === 'comedy' ? 'comedy' : ''].filter(Boolean).join(' '));
  if (city) p.set('city', city); if (seg) p.set('classificationName', seg);
  if (from) p.set('startDateTime', `${from}T00:00:00Z`);
  return `https://app.ticketmaster.com/discovery/v2/events.json?${p}`;
}
/** Ticketmaster's answer → events: { id, source, name, date, time, at, venue, city, url, image, min, max, category, onSale }. */
export function tmEvents(json) {
  return (json?._embedded?.events ?? []).map((e) => {
    const v = e._embedded?.venues?.[0] ?? {}; const pr = (e.priceRanges ?? []).filter((r) => (r.currency ?? 'USD') === 'USD');
    const img = [...(e.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0)).find((i) => (i.ratio ?? '') === '16_9') ?? e.images?.[0];
    const seg = e.classifications?.[0]?.segment?.name ?? '';
    return { id: `tm:${e.id}`, source: 'ticketmaster', name: e.name ?? '', date: e.dates?.start?.localDate ?? '', time: e.dates?.start?.localTime?.slice(0, 5) ?? '', at: Date.parse(e.dates?.start?.dateTime ?? '') || null,
      venue: v.name ?? '', city: [v.city?.name, v.state?.stateCode].filter(Boolean).join(', '), url: e.url ?? '', image: img?.url ?? '',
      min: num(Math.min(...pr.map((r) => r.min).filter((x) => x > 0))), max: num(Math.max(...pr.map((r) => r.max).filter((x) => x > 0))),
      category: /music/i.test(seg) ? 'music' : /sport/i.test(seg) ? 'sports' : /theat|arts/i.test(seg) ? 'theater' : /family/i.test(seg) ? 'family' : '',
      onSale: e.sales?.public?.startDateTime ?? '' };
  });
}
/** SeatGeek's search link. */
export function sgUrl({ key, q = '', city = '', category = '', from = '', size = 30 }) {
  const p = new URLSearchParams({ client_id: key, per_page: String(size), sort: 'datetime_local.asc' });
  if (q) p.set('q', q); if (city) p.set('venue.city', city);
  const type = { music: 'concert', sports: 'sports', theater: 'theater', comedy: 'comedy', family: 'family' }[category];
  if (type) p.set('taxonomies.name', type); if (from) p.set('datetime_local.gte', from);
  return `https://api.seatgeek.com/2/events?${p}`;
}
/** SeatGeek's answer → events (as tmEvents; `avg`, `count`: its listings). */
export function sgEvents(json) {
  return (json?.events ?? []).map((e) => {
    const [d, t] = String(e.datetime_local ?? '').split('T'); const st = e.stats ?? {}; const type = e.type ?? '';
    return { id: `sg:${e.id}`, source: 'seatgeek', name: e.title ?? e.short_title ?? '', date: d ?? '', time: e.time_tbd ? '' : (t ?? '').slice(0, 5), at: Date.parse(e.datetime_utc ? `${e.datetime_utc}Z` : '') || null,
      venue: e.venue?.name ?? '', city: [e.venue?.city, e.venue?.state].filter(Boolean).join(', '), url: e.url ?? '', image: e.performers?.find((p) => p.image)?.image ?? '',
      min: num(st.lowest_price), max: num(st.highest_price), avg: num(st.average_price), count: st.listing_count ?? null,
      category: /concert|music/.test(type) ? 'music' : /theater|broadway/.test(type) ? 'theater' : /comedy/.test(type) ? 'comedy' : /family/.test(type) ? 'family' : (e.taxonomies ?? []).some((x) => x.name === 'sports') ? 'sports' : '', onSale: '' };
  });
}

// ---- the same event on several sites ----
const words = (s) => String(s).toLowerCase().replace(/&/g, ' and ').replace(/\b(the|at|vs|v|feat|ft|with|tour|presents|live|in|concert)\b/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
/** How alike two names are (0..1: the share of the shorter's words in the other). */
export function alike(a, b) { const x = new Set(words(a)); const y = new Set(words(b)); if (!x.size || !y.size) return 0; const [s, l] = x.size <= y.size ? [x, y] : [y, x]; let n = 0; for (const w of s) if (l.has(w)) n++; return n / s.size; }
/** Events from every source put together: one per real event (same day, alike name or same venue), each with its offers by site, the best first. */
export function merge(lists) {
  const out = [];
  for (const e of lists.flat()) {
    const same = out.find((g) => g.date === e.date && (alike(g.name, e.name) >= 0.6 || (alike(g.venue, e.venue) >= 0.8 && alike(g.name, e.name) >= 0.34)));
    const offer = { site: e.source, min: e.min, max: e.max, url: e.url, count: e.count ?? null };
    if (same) { same.offers.push(offer); same.image ||= e.image; same.time ||= e.time; same.onSale ||= e.onSale; same.category ||= e.category; }
    else out.push({ key: `${e.date}|${words(e.name).slice(0, 4).join('-')}`, name: e.name, date: e.date, time: e.time, at: e.at, venue: e.venue, city: e.city, image: e.image, category: e.category, onSale: e.onSale, offers: [offer] });
  }
  for (const g of out) g.offers.sort((a, b) => (a.min ?? Infinity) - (b.min ?? Infinity));
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
}
/** The best price found for an event: { site, price } or null. */
export const best = (g) => { const o = g.offers.find((x) => x.min); return o ? { site: o.site, price: o.min } : null; };

// ---- comparing what you checked ----
/** A price you saw → all-in a ticket: plus fees (a %, or a sum per ticket) unless the site's prices are all-in. */
export function allIn({ price, feePct = 0, fee = 0 }, site) {
  const p = num(price); if (!p) return null; if (siteOf(site)?.prices === 'all-in') return p;
  return Math.round((p * (1 + (Number(feePct) || 0) / 100) + (Number(fee) || 0)) * 100) / 100;
}
/** Every price for an event (the sites' own, and yours) ranked all-in: [{ site, each, total, how, mine }], cheapest first. */
export function compare(g, mine = {}, { qty = 2, feePct = 25 } = {}) {
  const rows = [];
  for (const s of SITES) {
    const m = mine[s.id]; const o = g?.offers?.find((x) => x.site === s.id);
    if (m?.price) { const each = allIn({ price: m.price, feePct: m.allIn ? 0 : feePct }, s.id); rows.push({ site: s.id, each, total: Math.round(each * qty * 100) / 100, how: m.allIn || s.prices === 'all-in' ? 'all-in, as you saw it' : `yours + ${feePct}% fees (est.)`, mine: true }); }
    else if (o?.min) { const each = allIn({ price: o.min, feePct }, s.id); rows.push({ site: s.id, each, total: Math.round(each * qty * 100) / 100, how: s.prices === 'all-in' ? 'from, all-in' : `from $${o.min} + ${feePct}% fees (est.)`, mine: false }); }
  }
  return rows.sort((a, b) => a.each - b.each);
}
/** What to search the sites for: the event's name, city and day ("Taylor Swift Denver 2027-06-03"). */
export const searchWords = (g) => [g.name, String(g.city ?? '').split(',')[0], g.date].filter(Boolean).join(' ');

/** Your teams' next games from what Sports last loaded (not other teams' TV games): [{ id, name, date, time, at, venue, home, away }]. */
export function teamGames(cache = {}, now = Date.now(), days = 60) {
  const seen = new Map();
  for (const [k, v] of Object.entries(cache ?? {})) {
    if (k === 'prime:national') continue;
    for (const g of v?.games ?? []) {
      const at = Date.parse(g?.date ?? ''); if (!g?.id || !at || g.primetime || g.completed || g.state === 'post' || at < now || at > now + days * 86400000) continue;
      const nm = (s) => s?.name || s?.short || s?.abbr || ''; const d = new Date(at);
      seen.set(g.id, { id: `team:${g.id}`, name: `${nm(g.away)} at ${nm(g.home)}`, date: dayKey(at), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, at, venue: g.venue ?? '', home: nm(g.home), away: nm(g.away), league: k.split(':')[0] });
    }
  }
  return [...seen.values()].sort((a, b) => a.at - b.at);
}
