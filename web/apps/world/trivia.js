// World Trivia (Games): name every country of the world, every US state capital, each continent's capitals, the flags,
// the US states, or tap the country (or a landmark's country) asked for: 15 minutes each. Each one you get fills in on
// the map (a small green burst); the maps zoom but stay flat (⤢ the whole map again), and your best scores and times
// are kept. (Its maps and rules are World's, shared with Travel: world-core.js, world-map.js.)
import { css, el, fill, store } from '../../lib/dom.js';
import { COUNTRIES } from './world-data.js';
import { SCORES_KEY, GAMES, game, play, tapPlay, flagOf, clock, record, norm } from './world-core.js';
import { worldMap, load, STATE_CODES, VIEWS } from './world-map.js';
import { takeIntent } from '../../lib/intents.js';

css(new URL('./world.css', import.meta.url));

const byId = new Map(COUNTRIES.map((c) => [c.id, c])); const byIso = new Map(COUNTRIES.map((c) => [c.iso2, c]));
const countryOf = (f) => (f ? byId.get(f.id) ?? COUNTRIES.find((c) => norm(c.name) === norm(f.properties?.name)) ?? null : null);
const GREEN = '#2fb344'; const MISSED = '#e5484d';
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export function mount(host) {
  let scores = store.json(SCORES_KEY, {}) ?? {};
  let gameId = 'countries'; let run = null; let result = null; let timer = 0; let tmap = null;
  const msg = el('p', { class: 'small', role: 'status' });
  const root = el('div', { class: 'world world-trivia-app' }); const pane = el('div', { class: 'world-slot' }); root.append(pane, msg); host.append(root);
  let small = new Set(); // (countries too small to see: a dot for each)
  load('geo/countries.json', 'countries').then(async (w) => { const { geoArea } = await import('../../vendor/d3/d3-geo.min.mjs'); small = new Set(w.features.filter((f) => geoArea(f) < 0.0004).map((f) => countryOf(f)?.iso2).filter(Boolean)); const have = new Set(w.features.map((f) => countryOf(f)?.iso2)); for (const c of COUNTRIES) if (!have.has(c.iso2)) small.add(c.iso2); }).catch(() => {});
  function triviaPane() {
    const g = game(gameId); const best = (id) => scores[id]?.[0];
    const picker = el('div', { class: 'world-games', role: 'list' }, GAMES.map((id) => { const x = game(id); const b = best(id); return el('button', { type: 'button', role: 'listitem', class: `world-game${id === gameId ? ' active' : ''}`, disabled: !!run, onclick: () => { gameId = id; result = null; render(); } }, el('strong', { text: x.name }), el('span', { class: 'small muted', text: b ? `Best ${b.score}/${b.total} · ${clock(b.ms)}` : `${x.items.length} to find` })); }));
    const canvas = el('canvas', { class: 'world-map', role: 'img', 'aria-label': `${g.name} map` });
    const found = run?.found ?? new Set(); const over = !run && result?.gameId === gameId; const reveal = over ? result.found : null;
    tmap?.destroy(); tmap = worldMap(canvas, {
      region: g.region === 'us' ? 'us' : 'world', flat: true, view: g.region === 'us' ? undefined : (VIEWS[g.region] ?? VIEWS.world),
      fill: (f, k) => {
        if (g.region === 'us') { const code = STATE_CODES[f.id]; if (found.has(code) || reveal?.has(code)) return k.mix(GREEN, 0.4); return null; }
        const c = countryOf(f); if (!c) return null;
        if (g.kind === 'countries' || g.kind === 'flags' || g.kind === 'find') { if (found.has(c.iso2) || reveal?.has(c.iso2)) return GREEN; if (run?.missed?.has(c.iso2) || (over && result.missed?.has(c.iso2))) return k.mix(MISSED, 0.6); if (over && g.kind !== 'find') return k.mix(MISSED, 0.45); return null; }
        if (g.kind === 'landmarks') return null;
        return g.region === c.continent ? (found.has(c.iso2) || reveal?.has(c.iso2) ? k.mix(GREEN, 0.4) : k.mix(k.colors.primary, 0.12)) : null;
      },
      dots: () => {
        const got = (k) => found.has(k) || reveal?.has(k);
        if (g.kind === 'landmarks') { const miss = run?.missed ?? result?.missed ?? new Set(); return g.items.filter((i) => got(i.key) || miss.has(i.key)).map((i) => ({ at: i.at, color: got(i.key) ? GREEN : MISSED, label: `${i.emoji} ${i.label}` })); }
        if (g.kind === 'states') return [];
        if (g.kind !== 'capitals') return g.items.filter((i) => small.has(i.iso2) && (got(i.key) || over)).map((i) => { const c = byIso.get(i.iso2); return { at: c.latlng ? [c.latlng[1], c.latlng[0]] : c.cap, color: got(i.key) ? GREEN : MISSED, r: 3.5 }; });
        return g.items.filter((i) => got(i.key) || over).map((i) => ({ at: i.at, color: got(i.key) ? GREEN : MISSED, label: i.label }));
      },
      // (Find the country, Landmarks: a tap is the answer.)
      onTap: g.tap ? (h) => { if (!run?.guess) return; const iso = countryOf(h.country)?.iso2 ?? null; const r = run.guess(iso); if (!r) return; const it = r.item;
        if (r.right) { msg.textContent = `✓ ${it.label}`; tmap.burst(it.at ?? [h.lon, h.lat]); count.firstChild.textContent = String(run.found.size); count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); }
        else msg.textContent = r.revealed ? `✗ ${it.label} was ${g.kind === 'landmarks' ? `in ${byIso.get(it.iso2)?.name ?? it.iso2}` : 'there (in red)'}.` : `✗ Not there${countryOf(h.country) ? ` (that's ${countryOf(h.country).name})` : ''}: ${3 - r.tries} more tr${3 - r.tries === 1 ? 'y' : 'ies'}.`;
        if (r.revealed && it.at) tmap.burst(it.at);
        drawAsk(); tmap.draw(); if (run.done) finish(); } : null,
    });
    const ask = el('div', { class: 'world-ask', 'aria-live': 'polite' });
    const drawAsk = () => { const it = run?.current; fill(ask, it ? [el('span', { class: 'small muted', text: `${run.index + 1} of ${g.items.length} · tap ` }), el('strong', { text: g.kind === 'landmarks' ? `${it.emoji} ${it.label}` : it.label }), el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Skip', onclick: () => { const sk = run.skip(); msg.textContent = `Skipped ${sk.label}.`; drawAsk(); tmap.draw(); if (run.done) finish(); } })] : []); };
    // (Flags of the world: every flag, each named once you've typed its country.)
    const flags = g.kind === 'flags' ? el('div', { class: 'world-flags', 'aria-label': 'Flags' }, g.items.map((i) => { const got = found.has(i.key) || reveal?.has(i.key); return el('div', { class: `world-flag${got ? ' got' : over ? ' miss' : ''}`, 'data-iso': i.iso2 }, el('span', { class: 'world-flag-emoji', 'aria-hidden': 'true', text: flagOf(i.iso2) }), el('span', { class: 'world-flag-name', text: got || over ? i.label : '?' })); })) : null;
    const count = el('div', { class: 'world-count', 'aria-live': 'polite', 'aria-label': 'Found' }, el('strong', { text: String(found.size) }), ` / ${g.items.length}`);
    const time = el('div', { class: 'world-clock', 'aria-label': 'Time left', text: clock(run ? run.left() : 15 * 60 * 1000) });
    const what = g.kind === 'capitals' ? 'capital' : g.kind === 'states' ? 'state' : 'country';
    const input = g.tap ? null : el('input', { type: 'text', class: 'world-answer', 'aria-label': `Type a ${what}`, placeholder: run ? `Type a ${what}…` : 'Press Start', disabled: !run, autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
    // (A new one is taken the moment it's typed and the box cleared: "Niger" goes in at once; one found already
    // doesn't stop you typing on, so "Nigeria" can follow. Enter on one found already says so and clears.)
    const tryIt = (enter) => {
      if (!run) return; const r = run.answer(input.value); if (!r) return;
      if (r.again) { if (enter) { input.value = ''; msg.textContent = `${r.again.label}: already found.`; } return; }
      input.value = '';
      count.firstChild.textContent = String(run.found.size); if (flags) { const fl = flags.querySelector(`[data-iso="${r.item.iso2}"]`); if (fl) { fl.classList.add('got'); fl.lastChild.textContent = r.item.label; fl.scrollIntoView({ block: 'nearest' }); } }
      msg.textContent = g.kind !== 'capitals' ? `✓ ${r.item.label}` : `✓ ${r.item.label}${r.item.country ? ` (${r.item.country})` : ''}`;
      const at = r.item.at ?? (() => { const c = byIso.get(r.item.iso2); const f = c && (tmap.countryAt(c.latlng ? [c.latlng[1], c.latlng[0]] : c.cap)); return f && countryOf(f)?.iso2 === c.iso2 ? tmap.centroid(f) : c?.latlng ? [c.latlng[1], c.latlng[0]] : c?.cap; })();
      tmap.draw(); if (at) tmap.burst(at); count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop');
      if (run.done) finish();
    };
    input?.addEventListener('input', () => tryIt(false)); input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tryIt(true); } });
    if (g.tap) drawAsk();
    if (run) { clearInterval(timer); timer = setInterval(() => { if (!run) return; const l = run.left(); time.textContent = clock(l); time.classList.toggle('low', l < 60000); if (l <= 0) finish(); }, 250); setTimeout(() => input?.focus(), 0); }
    const list = scores[gameId] ?? [];
    return el('div', { class: 'world-trivia' },
      el('section', { class: 'card', 'aria-label': 'Games' }, el('p', { class: 'small muted', text: 'How many can you name in 15 minutes? Pick a game.' }), picker),
      el('section', { class: 'card world-play', 'aria-label': g.name },
        el('div', { class: 'world-bar' }, el('div', {}, el('h2', { text: g.name }), el('p', { class: 'small muted', text: { countries: 'Name every country in 15 minutes. Any spelling of its name works (UK, Ivory Coast, DRC…).', flags: 'Every flag in the world: type its country to name it (any spelling works).', find: 'A country is named: tap it on the map. Three wrong and it\'s shown, then the next.', states: 'Name all 50 US states in 15 minutes.', landmarks: 'A famous place is named: tap the country it\'s in. Three wrong and it\'s shown.' }[g.kind] ?? `Name every capital${g.region === 'us' ? ' of the 50 states' : ` in ${g.region}`} in 15 minutes.` })), time),
        el('div', { class: 'world-bar' }, count,
          run ? el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Give up', onclick: () => finish() }) : el('button', { type: 'button', class: 'btn primary', text: over ? 'Play again' : 'Start', onclick: () => { run = g.tap ? tapPlay(g) : play(g); result = null; msg.textContent = 'Go!'; render(); } })),
        g.tap ? ask : input,
        flags,
        el('div', { class: 'world-stage' }, canvas,
          el('div', { class: 'world-tools' }, el('button', { type: 'button', class: 'btn small-btn ghost', text: '⤢ Whole map', 'aria-label': 'Reset zoom', onclick: () => tmap.reset() }), el('span', { class: 'grow' }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom out', text: '−', onclick: () => tmap.zoomBy(1 / 1.8) }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Zoom in', text: '+', onclick: () => tmap.zoomBy(1.8) }))),
        over ? el('p', { class: 'world-result', text: `${result.isBest ? '🏆 New best! ' : ''}You found ${result.score} of ${result.total} in ${clock(result.ms)}.${result.score < result.total ? ' The ones you missed are in red.' : ''}` }) : null,
        over && result.score < result.total ? el('details', {}, el('summary', { text: `Missed (${result.total - result.score})` }), el('p', { class: 'small', text: g.items.filter((i) => !result.found.has(i.key)).map((i) => (i.country ? `${i.label} (${i.country})` : g.kind === 'landmarks' ? `${i.label} (${byIso.get(i.iso2)?.name ?? i.iso2})` : i.label)).join(', ') })) : null),
      el('section', { class: 'card', 'aria-label': 'High scores' }, el('h2', { text: 'High scores' }),
        list.length ? el('ol', { class: 'world-scores' }, list.map((s) => el('li', {}, el('strong', { text: `${s.score}/${s.total}` }), el('span', { text: clock(s.ms) }), el('span', { class: 'small muted', text: day(s.at) })))) : el('p', { class: 'small muted', text: 'No games yet.' })));
  }
  function finish() {
    if (!run) return; clearInterval(timer); const g = run.game; const r = run.end(); const found = new Set(run.found); const missed = new Set(run.missed ?? []); run = null;
    const k = record(scores, g.id, r); scores = k.scores; store.set(SCORES_KEY, JSON.stringify(scores));
    result = { ...r, gameId: g.id, found, missed, isBest: k.isBest }; msg.textContent = `Time! ${r.score} of ${r.total}.`; render();
  }
  function render() { fill(pane, triviaPane()); }
  // (From the assistant: a game, started.)
  const intent = takeIntent('worldtrivia');
  if (intent?.trivia && GAMES.includes(intent.trivia)) { gameId = intent.trivia; if (intent.start) { const g = game(gameId); run = g.tap ? tapPlay(g) : play(g); msg.textContent = 'Go!'; } }
  render();
  return () => { clearInterval(timer); tmap?.destroy(); };
}
