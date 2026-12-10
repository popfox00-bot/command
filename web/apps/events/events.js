// Events (Creativity): find tickets for concerts, games, shows and comedy, and the best deal across ticket sites.
// Search by artist, team or event (and city, and kind); with your own free Ticketmaster and SeatGeek keys (kept on
// this phone) results come live with their prices, the same event from both put together, the cheapest first.
// Each event compares every site all-in (fees estimated where a site's prices leave them out): the sites' own
// prices, and the ones you check on StubHub, Vivid Seats, TickPick or Gametime and type in. Save events to watch;
// add one to Calendar. Your teams' next games (from Sports) are a tap away. events-core.js has the rules.
import { takeIntent } from '../../lib/intents.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { icon } from '../../lib/icon.js';
import { SITES, siteOf, CATEGORIES, tmUrl, sgUrl, tmEvents, sgEvents, merge, best, compare, searchWords, teamGames, dayKey } from './events-core.js';

css(new URL('./events.css', import.meta.url));
const KEY = 'cc.events'; const KEYS = 'cc.events.keys';
const money = (n) => (n == null ? '—' : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`);
const when = (g) => { const d = new Date(`${g.date}T${g.time || '12:00'}`); return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}${g.time ? ` · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`; };

export function mount(host) {
  const st = { q: '', city: '', cat: '', qty: 2, feePct: 25, saved: [], ...(store.json(KEY, null) ?? {}) };
  const keys = { tm: '', sg: '', ...(store.json(KEYS, null) ?? {}) };
  const save = () => store.set(KEY, JSON.stringify(st));
  const intent = takeIntent('events'); let tab = intent?.action === 'saved' ? 'saved' : 'find'; let within = null;
  // (From a Travel trip: events in its first stop's city on its dates.)
  if (intent?.action === 'trip' && intent.city) { st.q = ''; st.city = intent.city; within = { from: intent.from || '', to: intent.to || '' }; } let results = null; let busy = ''; let notes = []; let open = null; let alive = true; let showKeys = false;
  const root = el('div', { class: 'ev' }); host.append(root);
  const live = () => !!(keys.tm || keys.sg);

  async function search() {
    const q = st.q.trim(); if (!q && !st.city.trim() && !st.cat) return; busy = 'Searching…'; notes = []; results = null; open = null; draw();
    const args = { q, city: st.city.trim(), category: st.cat, from: within?.from && within.from > dayKey() ? within.from : dayKey() }; const lists = [];
    const get = async (name, url, parse) => { try { const r = await fetch(url, { credentials: 'omit' }); if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'the key wasn\'t accepted' : `it answered ${r.status}`); lists.push(parse(await r.json())); } catch (e) { notes.push(`${name}: ${navigator.onLine === false ? 'you\'re offline' : e.message.includes('Failed to fetch') ? 'couldn\'t reach it' : e.message}`); } };
    await Promise.all([keys.tm ? get('Ticketmaster', tmUrl({ key: keys.tm, ...args }), tmEvents) : null, keys.sg ? get('SeatGeek', sgUrl({ key: keys.sg, ...args }), sgEvents) : null]);
    results = merge(lists); if (within?.to) results = results.filter((g) => !g.date || g.date <= within.to); busy = ''; save(); if (alive) draw();
  }
  const savedOf = (g) => st.saved.find((s) => s.event.key === g.key);
  // (Saving keeps the prices you already checked for it.)
  function toggleSave(g) { const s = savedOf(g); const { mine = {}, ...event } = g; st.saved = s ? st.saved.filter((x) => x !== s) : [{ event, mine, at: Date.now() }, ...st.saved].slice(0, 100); if (s) open = { ...s.event, mine: s.mine }; save(); draw(); }
  async function toCalendar(g) {
    const list = (await idb.get('calendar.events').catch(() => null)) ?? []; const id = `ev-${g.key}`;
    if (!list.some((e) => e.id === id)) list.push({ id, title: g.name, date: g.date, allDay: !g.time, start: g.time || '', end: '', location: [g.venue, g.city].filter(Boolean).join(', '), notes: 'From Events', color: '#ff2d55', repeat: 'none', until: '' });
    await idb.set('calendar.events', list); notes = [`Added to Calendar: ${g.name}, ${when(g)}.`]; draw();
  }

  // ---- cards ----
  function card(g) {
    const b = best(g); const sv = savedOf(g); const pic = g.image ? el('img', { class: 'ev-pic', src: g.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : el('span', { class: 'ev-pic ev-nopic', 'aria-hidden': 'true' }, icon('ticket', { size: 26 }));
    return el('li', {}, el('button', { type: 'button', class: 'ev-card', onclick: () => { open = g; draw(); window.scrollTo?.(0, 0); } }, pic,
      el('span', { class: 'ev-text' }, el('strong', { text: g.name }), el('span', { class: 'small muted', text: when(g) }), el('span', { class: 'small muted', text: [g.venue, g.city].filter(Boolean).join(' · ') }),
        el('span', { class: 'ev-offers' }, g.offers.map((o) => el('span', { class: `ev-chip${b && o.site === b.site ? ' best' : ''}`, text: `${siteOf(o.site)?.name}${o.min ? ` ${money(o.min)}` : ''}` })))),
      el('span', { class: 'ev-price' }, b ? [el('small', { text: 'from' }), el('strong', { text: money(b.price) })] : el('small', { class: 'muted', text: 'Prices on the sites' }), sv ? el('span', { class: 'ev-saved', 'aria-label': 'Saved' }, icon('star', { size: 14 })) : null)));
  }
  function keysCard() {
    const tm = el('input', { type: 'text', value: keys.tm, autocomplete: 'off', spellcheck: false, 'aria-label': 'Ticketmaster API key', placeholder: 'Consumer Key' });
    const sg = el('input', { type: 'text', value: keys.sg, autocomplete: 'off', spellcheck: false, 'aria-label': 'SeatGeek client ID', placeholder: 'Client ID' });
    return el('section', { class: 'card ev-keys', 'aria-label': 'Live prices' },
      el('h3', { text: 'Live prices from Ticketmaster and SeatGeek' }),
      el('p', { class: 'small muted', text: 'Both give free keys for personal use, made in a minute. They\'re kept on this phone only (not in Command\'s code, not synced) and used only to search their own sites.' }),
      el('label', { class: 'field' }, el('span', {}, 'Ticketmaster API key · ', el('a', { href: 'https://developer.ticketmaster.com/products-and-docs/apis/getting-started/', target: '_blank', rel: 'noopener noreferrer', text: 'get one' })), tm),
      el('label', { class: 'field' }, el('span', {}, 'SeatGeek client ID · ', el('a', { href: 'https://seatgeek.com/account/develop', target: '_blank', rel: 'noopener noreferrer', text: 'get one' })), sg),
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Save keys', onclick: () => { keys.tm = tm.value.trim(); keys.sg = sg.value.trim(); store.set(KEYS, JSON.stringify(keys)); showKeys = false; notes = ['Keys saved on this phone.']; draw(); } }),
        live() ? el('button', { type: 'button', class: 'btn ghost', text: 'Remove keys', onclick: () => { keys.tm = ''; keys.sg = ''; store.set(KEYS, JSON.stringify(keys)); draw(); } }) : null));
  }
  function findView() {
    const q = el('input', { type: 'search', class: 'ev-q', value: st.q, placeholder: 'Artist, team, show or event', 'aria-label': 'Search events', enterkeyhint: 'search' });
    const city = el('input', { type: 'text', class: 'ev-city', value: st.city, placeholder: 'City (optional)', 'aria-label': 'City' });
    const go = () => { if (st.city !== city.value || q.value) within = null; st.q = q.value; st.city = city.value; search(); };
    for (const n of [q, city]) n.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const teams = teamGames(store.json('cc.updates.sports', {}));
    return [
      el('section', { class: 'card ev-search' }, el('div', { class: 'ev-searchrow' }, icon('search', { size: 18, cls: 'ev-searchic' }), q), city,
        el('div', { class: 'ev-cats', role: 'group', 'aria-label': 'Kind' }, CATEGORIES.map(([id, label]) => el('button', { type: 'button', class: `ev-cat${st.cat === id ? ' on' : ''}`, 'aria-pressed': String(st.cat === id), text: label, onclick: () => { st.cat = id; save(); draw(); } }))),
        el('button', { type: 'button', class: 'btn primary ev-go', disabled: !!busy, onclick: go }, icon('search', { size: 16 }), ' Find tickets')),
      !live() || showKeys ? keysCard() : el('p', { class: 'small muted ev-keyline' }, `Live prices: ${[keys.tm ? 'Ticketmaster' : '', keys.sg ? 'SeatGeek' : ''].filter(Boolean).join(' and ')} · `, el('button', { type: 'button', class: 'linkish small', text: 'Keys', onclick: () => { showKeys = true; draw(); } })),
      busy ? el('p', { class: 'small', role: 'status', text: busy }) : null,
      notes.length ? el('p', { class: 'small warn-text', role: 'status', text: notes.join(' · ') }) : null,
      results ? el('section', { class: 'card', 'aria-label': 'Events found' }, el('h3', { text: results.length ? `${results.length} event${results.length === 1 ? '' : 's'}` : 'No events found' }),
        results.length ? el('ul', { class: 'ev-list' }, results.map(card)) : null) : null,
      (st.q.trim() && (!live() || results)) ? el('section', { class: 'card', 'aria-label': 'Search each site' }, el('h3', { text: `Search each site for "${st.q.trim()}"` }),
        el('div', { class: 'ev-sites' }, SITES.map((s) => el('a', { class: 'ev-site', href: s.search([st.q.trim(), st.city.trim()].filter(Boolean).join(' ')), target: '_blank', rel: 'noopener noreferrer' }, el('strong', { text: s.name }), el('span', { class: 'small muted', text: s.prices === 'all-in' ? 'prices all-in' : 'fees at checkout' }))))) : null,
      teams.length ? el('section', { class: 'card', 'aria-label': 'Your teams' }, el('h3', { text: 'Your teams\' next games' }),
        el('ul', { class: 'ev-teams' }, teams.slice(0, 8).map((t) => el('li', {}, el('span', {}, el('strong', { text: t.name }), el('span', { class: 'small muted', text: when(t) })),
          el('button', { type: 'button', class: 'btn small-btn', onclick: () => { st.q = t.home && t.away ? `${t.away} ${t.home}` : t.name; st.cat = 'sports'; open = null; tab = 'find'; search(); } }, icon('ticket', { size: 14 }), ' Tickets'))))) : null,
    ];
  }
  function eventView(g) {
    const sv = savedOf(g); const mine = sv?.mine ?? (g.mine ??= {}); const rows = compare(g, mine, { qty: st.qty, feePct: st.feePct }); const top = rows[0];
    const setMine = (site, patch) => { mine[site] = { ...(mine[site] ?? {}), ...patch }; if (!mine[site].price) delete mine[site]; save(); draw(); };
    return [el('section', { class: 'card ev-event', 'aria-label': 'Event' },
      el('button', { type: 'button', class: 'linkish', onclick: () => { open = null; draw(); } }, icon('chevron-left', { size: 16 }), ' Back'),
      g.image ? el('img', { class: 'ev-hero', src: g.image, alt: '', referrerpolicy: 'no-referrer' }) : null,
      el('h2', { text: g.name }), el('p', { class: 'small muted', text: `${when(g)}${g.venue ? ` · ${g.venue}` : ''}${g.city ? `, ${g.city}` : ''}` }),
      g.onSale && Date.parse(g.onSale) > Date.now() ? el('p', { class: 'small ev-onsale', text: `On sale ${new Date(g.onSale).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` }) : null,
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: `btn small-btn${sv ? ' primary' : ''}`, onclick: () => toggleSave(g) }, icon('star', { size: 14 }), sv ? ' Saved' : ' Save'),
        el('button', { type: 'button', class: 'btn small-btn', onclick: () => toCalendar(g) }, icon('calendar-clock', { size: 14 }), ' Add to Calendar')),
      notes.length ? el('p', { class: 'small', role: 'status', text: notes.join(' · ') }) : null,
      el('h3', { text: 'Best deal' }),
      top ? el('div', { class: 'ev-best' }, el('strong', { text: `${siteOf(top.site).name}: ${money(top.each)} a ticket` }), el('span', { class: 'small', text: `${money(top.total)} for ${st.qty}, all-in${rows[1] ? ` · ${money(Math.round((rows[1].total - top.total) * 100) / 100)} less than ${siteOf(rows[1].site).name}` : ''}` }), el('span', { class: 'small muted', text: top.how }))
        : el('p', { class: 'small muted', text: 'No prices yet: check the sites below and type what you see.' }),
      el('div', { class: 'ev-opts' }, el('label', { class: 'field' }, el('span', { text: 'Tickets' }), el('select', { 'aria-label': 'How many tickets', onchange: (e) => { st.qty = Number(e.target.value); save(); draw(); } }, [1, 2, 3, 4, 5, 6, 8].map((n) => el('option', { value: String(n), selected: st.qty === n }, String(n))))),
        el('label', { class: 'field' }, el('span', { text: 'Fees where not included' }), el('select', { 'aria-label': 'Fee estimate', onchange: (e) => { st.feePct = Number(e.target.value); save(); draw(); } }, [0, 15, 20, 25, 30, 35].map((n) => el('option', { value: String(n), selected: st.feePct === n }, `${n}%`))))),
      el('h3', { text: 'Every site' }),
      el('ul', { class: 'ev-cmp' }, SITES.map((s) => { const o = g.offers?.find((x) => x.site === s.id); const r = rows.find((x) => x.site === s.id); const m = mine[s.id];
        const price = el('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', value: m?.price ?? '', placeholder: 'Price seen', 'aria-label': `Price on ${s.name}` });
        price.addEventListener('change', () => setMine(s.id, { price: Number(price.value) || 0 }));
        return el('li', { class: top && r && r.site === top.site ? 'best' : '' },
          el('div', { class: 'ev-cmphead' }, el('strong', { text: s.name }), el('span', { class: 'small muted', text: s.prices === 'all-in' ? 'all-in prices' : 'fees at checkout' }),
            r ? el('span', { class: 'ev-cmpprice' }, el('strong', { text: money(r.each) }), el('small', { class: 'muted', text: r.mine ? 'yours' : 'from' })) : el('span', { class: 'small muted', text: '—' })),
          el('div', { class: 'ev-cmprow' }, el('a', { class: 'btn small-btn', href: o?.url || s.search(searchWords(g)), target: '_blank', rel: 'noopener noreferrer' }, o?.url ? 'Open event' : 'Check price'),
            price, s.prices === 'plus fees' ? el('label', { class: 'small ev-allin' }, el('input', { type: 'checkbox', checked: m?.allIn ? true : null, 'aria-label': `${s.name} price includes fees`, onchange: (e) => setMine(s.id, { allIn: e.target.checked }) }), ' incl. fees') : null)); })),
      el('p', { class: 'small muted', text: 'Sites\' own prices are their lowest listed ("from"); fees are estimated where a site adds them at checkout. Type the price you see on each site (for the seats you want) to compare like for like.' }))];
  }
  function savedView() {
    if (!st.saved.length) return [el('section', { class: 'card' }, el('p', { class: 'muted', text: 'Save an event (★) to watch it here, with the prices you checked.' }))];
    return [el('section', { class: 'card', 'aria-label': 'Saved events' }, el('h3', { text: 'Saved' }), el('ul', { class: 'ev-list' }, [...st.saved].sort((a, b) => a.event.date.localeCompare(b.event.date)).map((s) => {
      const r = compare(s.event, s.mine, { qty: st.qty, feePct: st.feePct })[0]; const n = card(s.event);
      if (r) n.querySelector('.ev-price').replaceChildren(el('small', { text: 'best' }), el('strong', { text: money(r.each) }), el('small', { class: 'muted', text: siteOf(r.site).name }));
      n.querySelector('.ev-card').onclick = () => { open = s.event; draw(); }; return n; })))];
  }
  function draw() {
    fill(root,
      el('div', { class: 'segmented ev-tabs', role: 'tablist' }, [['find', 'Find'], ['saved', `Saved${st.saved.length ? ` (${st.saved.length})` : ''}`]].map(([id, label]) => el('button', { type: 'button', role: 'tab', class: `seg${tab === id ? ' active' : ''}`, 'aria-selected': String(tab === id), text: label, onclick: () => { tab = id; open = null; draw(); } }))),
      ...(open ? eventView(savedOf(open)?.event ?? open) : tab === 'saved' ? savedView() : findView()));
  }
  draw();
  if (within && live()) search();
  return () => { alive = false; };
}
