// The assistant: 🎙️ at the top of every screen (or ⌘/Ctrl + K). Say (or type) an app and/or what to do: "open
// notes", "start world countries trivia", "change status in law school to accepted at Santa Clara", "set a timer for
// 10 minutes", "add milk and eggs to my grocery list", "what's 18 percent of 64", "show Japan on the map", several at
// once with "then". It works out what you mean (assistant-core.js) from everything in Command (your apps, your
// schools, World's games and places, Settings' cards) and does it; when it isn't sure, it asks which you meant, or for a few more words.
import { el, store } from './dom.js';
import { plan, fmtDur } from './assistant-core.js';
import { setIntent } from './intents.js';
import * as speech from './assistant-speech.js';

const SETTINGS_CARDS = [['home', 'Edit Home Screen'], ['dock', 'Dock'], ['reminders', 'Reminders'], ['background', 'Background'], ['storage', 'Storage'], ['diagnostics', 'Diagnostics'], ['suggest', 'Suggest Improvements']].map(([id, title]) => ({ id, title }));
const ALIASES = { lawschool: ['law school', 'law', 'schools', 'applications'], world: ['travel', 'world', 'world map', 'map', 'globe', 'my places', 'pins'], worldtrivia: ['world trivia', 'trivia', 'geography', 'quiz'], gta: ['gta', 'gta 6', 'gta vi', 'grand theft auto', 'leonida', 'vice city'], minecraft: ['minecraft'], mapart: ['map art', 'map art builder', 'pixel art'], garage: ['garage', 'car', 'my car', 'vehicle'], parking: ['parking', 'park', 'where to park', 'parking near'], calculator: ['calculator', 'calc'], clock: ['clock', 'timer', 'stopwatch', 'world clock', 'alarm'], units: ['units', 'converter', 'convert', 'currency', 'time zones'], notes: ['notes', 'note', 'grocery', 'grocery list', 'shopping list'], files: ['files', 'photo editor', 'editor'], weather: ['weather', 'forecast'], sports: ['sports', 'scores', 'games today'], calendar: ['calendar', 'events', 'schedule'], settings: ['settings', 'preferences'], storage: ['storage'], rap: ['rap', 'lyrics', 'rhymes'], draw: ['draw', 'drawing', 'sketch'] };

let APPS = []; let remount = () => {};
/** Set up: the 🎙️ button, ⌘/Ctrl + K. `apps`: the registry; `again()`: the open app mounted again (after its data changed). */
export function startAssistant({ apps, again }) {
  APPS = apps; remount = again;
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openAssistant({ listen: false }); } });
}

// ---- what's in Command now, for understanding what's said ----
async function context() {
  const apps = APPS.filter((a) => a.href?.startsWith('#/') || a.load).map((a) => ({ id: a.id, name: a.name, names: [a.name, ...(ALIASES[a.id] ?? [])], hash: a.href?.startsWith('#/') ? a.href : `#/${a.id}` }));
  const schools = (store.json('cc.lawschool', null)?.schools ?? []).map((s) => ({ id: s.id, name: s.name }));
  let games = []; let places = [];
  try {
    const { GAMES, game } = await import('../apps/world/world-core.js'); const { COUNTRIES } = await import('../apps/world/world-data.js');
    games = GAMES.map((id) => { const g = game(id); const n = g.name.toLowerCase(); return { id, name: g.name, names: [n, n.replace(/ of the world$/, ''), id.replace(/-/g, ' '), ...(id.endsWith('-capitals') ? [n.replace(' capitals', '') + ' capital cities', n.replace(/^(\w+)/, (c) => ({ europe: 'european', asia: 'asian', africa: 'african' })[c.toLowerCase()] ?? c) ] : [])] }; });
    places = COUNTRIES.map((c) => ({ name: c.name, lon: c.latlng?.[1] ?? c.cap?.[0], lat: c.latlng?.[0] ?? c.cap?.[1] }));
  } catch { /* World not here */ }
  return { apps, schools, games, cards: SETTINGS_CARDS, places };
}

// ---- the panel ----
let dlg = null;
function panel() {
  if (dlg) return dlg;
  dlg = el('dialog', { class: 'asst', 'aria-labelledby': 'asst-title' });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { cur?.stop?.(); cur = null; });
  document.body.append(dlg); return dlg;
}
let cur = null; // (the recording in progress)
/** Open the assistant (listening at once, unless `listen` is false). */
export async function openAssistant({ listen = true, text = '' } = {}) {
  const d = panel();
  const input = el('input', { type: 'text', class: 'asst-input', placeholder: 'Say or type what to do…', 'aria-label': 'What to do', value: text, enterkeyhint: 'go', autocomplete: 'off' });
  const mic = el('button', { type: 'button', class: 'asst-mic', 'aria-label': 'Speak', text: '🎙️' });
  const level = el('span', { class: 'asst-level', 'aria-hidden': 'true' });
  const status = el('p', { class: 'small muted asst-status', role: 'status', 'aria-live': 'polite' });
  const results = el('div', { class: 'asst-results' });
  const go = () => { const t = input.value.trim(); if (t) run(t, results, status); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  mic.addEventListener('click', () => (cur ? cur.stop() : listenNow(input, mic, level, status, go)));
  const examples = ['open notes', 'start world countries trivia', 'set a timer for 10 minutes', 'add milk to my grocery list', 'show Japan on the map', 'what is 18 percent of 64'];
  const engineSel = el('select', { 'aria-label': 'How speech is heard' }, el('option', { value: 'device', text: 'On this device (private)' }), speech.browserSpeech() ? el('option', { value: 'browser', text: 'The browser\'s (faster; may go to Apple/Google)' }) : null);
  engineSel.value = speech.engine(); engineSel.addEventListener('change', () => speech.setEngine(engineSel.value));
  const speak = el('input', { type: 'checkbox', checked: store.get('cc.assistant.speak') !== 'off' ? true : null, 'aria-label': 'Answer out loud' }); speak.addEventListener('change', () => store.set('cc.assistant.speak', speak.checked ? 'on' : 'off'));
  d.replaceChildren(el('div', { class: 'asst-box' },
    el('div', { class: 'asst-head' }, el('h2', { id: 'asst-title', text: '🎙️ Assistant' }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', text: '✕', onclick: () => d.close() })),
    el('div', { class: 'asst-row' }, mic, level, input, el('button', { type: 'button', class: 'btn primary', text: 'Go', onclick: go })),
    status, results,
    el('div', { class: 'asst-try' }, el('span', { class: 'small muted', text: 'Try: ' }), examples.map((x) => el('button', { type: 'button', class: 'chip asst-chip', text: x, onclick: () => { input.value = x; go(); } }))),
    el('details', { class: 'asst-opts' }, el('summary', { class: 'small', text: '⚙ Listening' }), el('label', { class: 'field' }, el('span', { text: 'Speech heard' }), engineSel), el('label', { class: 'check' }, speak, el('span', { class: 'small', text: 'Answer out loud (the device\'s own voice)' })))));
  if (!d.open) d.showModal();
  if (text) go(); else if (listen) listenNow(input, mic, level, status, go); else input.focus();
}

async function listenNow(input, mic, level, status, go) {
  try {
    // (Your voice set up first (Settings → Voice): required before it listens; typing works without it.)
    const vp = await import('./voice-profile.js'); const { corrected } = await import('./voice-features.js');
    if (!(await vp.ready())) {
      const box = el('div', { class: 'asst-ask' }, el('p', { class: 'small', text: 'Before the assistant listens, set up your voice: a few phrases said once, kept on this device encrypted. Typing works now.' }),
        el('div', { class: 'row wrap' }, el('a', { class: 'btn primary small-btn', href: '#/settings/voice', text: '🎙️ Set up my voice', onclick: () => dlg?.close() }), el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Type instead', onclick: () => { box.remove(); input.focus(); } })));
      status.textContent = ''; status.after(box); return;
    }
    const fixes = (await vp.profile())?.fixes ?? {};
    if (speech.engine() === 'browser') {
      mic.classList.add('on'); status.textContent = 'Listening…';
      cur = speech.listenBrowser({ onPartial: (t) => { input.value = t; } });
      const t = await cur.done; cur = null; mic.classList.remove('on'); input.value = corrected(t || input.value, fixes); if (input.value.trim()) go(); else status.textContent = 'Didn\'t catch that: try again, or type it.';
      return;
    }
    // (On this device: the speech model, downloaded once (asked first).)
    if (!(await speech.deviceReady())) {
      const ok = await askDownload(status); if (!ok) { status.textContent = 'Type what to do instead (or choose the browser\'s speech in ⚙ Listening).'; input.focus(); return; }
    }
    const loadP = speech.loadDevice(true, (p) => { status.textContent = `Getting the speech model ready… ${Math.round(p * 100)}%`; });
    mic.classList.add('on'); status.textContent = 'Listening… (tap 🎙️ to stop)';
    cur = speech.record({ onLevel: (v) => { level.style.setProperty('--lvl', v.toFixed(2)); } });
    const audio = await cur.done; cur = null; mic.classList.remove('on'); level.style.setProperty('--lvl', '0');
    if (audio.length < 16000 * 0.3) { status.textContent = 'Didn\'t hear anything: try again, or type it.'; return; }
    status.textContent = 'Working out what you said…';
    // (Your voice? And does it sound like one of your setup phrases?)
    const chk = await vp.check(audio);
    if (vp.onlyMe() && !chk.you) { status.textContent = 'That didn\'t sound like you, so nothing was done (Settings → Voice: Answer only my voice).'; return; }
    await loadP;
    let t = corrected((await speech.hear(new Float32Array(audio))).replace(/^[\s.]+|[\s.]+$/g, ''), fixes);
    if (!t || /^\[.*\]$|^\(.*\)$/.test(t)) t = '';
    // (Not sure what the model heard: the setup phrase it sounds like, if it's close.)
    if (chk.phrase && (!t || !plan(t, await context()).every((x) => x.sure))) { status.textContent = `Sounded like your “${chk.phrase}”.`; t = chk.phrase; }
    if (!t) { status.textContent = 'Didn\'t catch that: try again, or type it.'; return; }
    input.value = t; go();
  } catch (e) { cur = null; mic.classList.remove('on'); status.textContent = /Permission|NotAllowed|denied/i.test(e.message) ? 'The microphone isn\'t allowed: allow it for this site, or type what to do.' : `Couldn't listen (${e.message}). Type what to do instead.`; }
}
function askDownload(status) {
  return new Promise((resolve) => {
    const box = el('div', { class: 'asst-ask' }, el('p', { class: 'small', text: `To understand speech on this device (nothing you say leaves it), a small speech model (${speech.MODEL_SIZE}) is downloaded once.` }),
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary small-btn', text: 'Download it', onclick: () => { box.remove(); resolve(true); } }), el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Type instead', onclick: () => { box.remove(); resolve(false); } })));
    status.after(box);
  });
}

// ---- understood, then done (or asked) ----
let closing = 0;
async function run(text, results, status) {
  clearTimeout(closing); // (A new request: the last one's closing called off.)
  status.textContent = 'Working out what to do…';
  const steps = plan(text, await context());
  results.replaceChildren(); status.textContent = '';
  for (const step of steps) {
    const row = el('div', { class: 'asst-step' }, el('p', { class: 'small muted', text: `“${step.text}”` }));
    results.append(row);
    let choice = step.sure ? step.candidates[0] : await choose(step, row);
    if (!choice) { row.append(el('p', { class: 'small', text: 'Skipped.' })); continue; }
    if (choice.retry) { await run(choice.retry, results, status); return; }
    const out = el('p', { class: 'asst-done', text: `… ${choice.label}` }); row.append(out);
    try { const said = await act(choice.action, row); out.textContent = `✓ ${said ?? choice.label}`; out.classList.add('ok'); speech.say(said ?? choice.label.replace(/^Open /, 'Opening ')); }
    catch (e) { out.textContent = `✗ ${e.message}`; out.classList.add('bad'); }
  }
  // (Done, and something opened: out of the way after a moment.)
  if (steps.length && [...results.querySelectorAll('.asst-done.ok')].length === steps.length && steps.some((s) => s.candidates[0]?.action.kind !== 'calc')) closing = setTimeout(() => { if (results.isConnected && !results.querySelector('.asst-choose, .asst-lock')) dlg?.close(); }, 900);
}
/** Not sure: the likely ones to tap, or a few more words. → the candidate, { retry: text }, or null. */
function choose(step, row) {
  return new Promise((resolve) => {
    const more = el('input', { type: 'text', placeholder: 'Or say it another way…', 'aria-label': 'Say it another way' });
    const box = el('div', { class: 'asst-choose', role: 'group', 'aria-label': 'Which did you mean?' },
      el('p', { class: 'small', text: step.candidates.length ? 'Which did you mean?' : 'I\'m not sure what to do with that. Say it another way:' }),
      step.candidates.slice(0, 5).map((c) => el('button', { type: 'button', class: 'btn small-btn asst-opt', text: c.label, onclick: () => { box.remove(); resolve(c); } })),
      el('form', { class: 'asst-more', onsubmit: (e) => { e.preventDefault(); if (!more.value.trim()) return; box.remove(); resolve({ retry: more.value.trim() }); } }, more, el('button', { type: 'submit', class: 'btn small-btn', text: 'Go' })),
      el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Skip', onclick: () => { box.remove(); resolve(null); } }));
    row.append(box); (box.querySelector('.asst-opt') ?? more).focus();
  });
}

// ---- the actions ----
const go = (hash) => { if (location.hash === hash || (hash === '#/' && !location.hash)) remount(); else location.hash = hash; };
/** Do it. → what to say it did (or nothing: its label). */
async function act(a, row) {
  switch (a.kind) {
    case 'open': go(a.hash); return null;
    case 'go': go(a.hash); return null;
    case 'trivia': setIntent('worldtrivia', { trivia: a.game, start: a.start }); go('#/worldtrivia'); return null;
    case 'map': setIntent('world', { map: [a.lon, a.lat], place: a.place }); go('#/world'); return `Showing ${a.place} on the map`;
    case 'law-status': {
      const d = store.json('cc.lawschool', null); const s = d?.schools?.find((x) => x.id === a.school); if (!s) throw new Error('That school isn\'t in Law School.');
      s.status = a.status; store.set('cc.lawschool', JSON.stringify(d)); setIntent('lawschool', { pick: s.id }); go('#/lawschool');
      return `${s.name}: ${({ 'not-submitted': 'not submitted', review: 'under review', waitlist: 'waitlisted' })[a.status] ?? a.status}`;
    }
    case 'law-add': setIntent('lawschool', { add: { name: a.name, state: a.state } }); go('#/lawschool'); return `Adding ${a.name} in Law School: pick its state and tap Add`;
    case 'timer': store.set('cc.clock.timer', JSON.stringify({ end: Date.now() + a.seconds * 1000, total: a.seconds })); store.set('cc.clock.tab', 'timer'); (await import('./reminders.js')).remindersChanged(); go('#/clock'); return `Timer set for ${fmtDur(a.seconds)}`;
    case 'timer-cancel': store.set('cc.clock.timer', 'null'); (await import('./reminders.js')).remindersChanged(); go('#/clock'); return 'Timer cancelled';
    case 'stopwatch': {
      const sw = store.json('cc.clock.stopwatch', null) ?? { start: 0, before: 0, laps: [] };
      if (a.run && !sw.start) sw.start = Date.now(); if (!a.run && sw.start) { sw.before += Date.now() - sw.start; sw.start = 0; }
      store.set('cc.clock.stopwatch', JSON.stringify(sw)); store.set('cc.clock.tab', 'stopwatch'); go('#/clock'); return a.run ? 'Stopwatch started' : 'Stopwatch stopped';
    }
    case 'calc': { const v = a.value.toLocaleString('en-US', { maximumFractionDigits: 8 }); row.append(el('p', { class: 'asst-answer', text: v })); return `That's ${v}`; }
    case 'grocery': {
      const { idb } = await import('./idb.js'); const { makeItem } = await import('../apps/notes/notes-core.js');
      const data = { items: [], catalog: [], ...((await idb.get('grocery.v1')) ?? {}) };
      for (const t of a.items) { const it = makeItem(t, data.catalog); if (!data.items.some((x) => !x.done && x.name.toLowerCase() === it.name.toLowerCase())) data.items.push(it); }
      await idb.set('grocery.v1', data); go('#/notes/grocery'); return `Added ${a.items.join(' and ')} to your grocery list`;
    }
    case 'note': {
      const { idb } = await import('./idb.js'); const list = (await idb.get('notes.v1'))?.notes ?? []; const now = Date.now(); const text = a.text.charAt(0).toUpperCase() + a.text.slice(1);
      list.push({ id: crypto.randomUUID(), title: text.length > 48 ? `${text.slice(0, 45)}…` : text, body: text, checklist: null, photos: [], memos: [], pinned: false, created: now, updated: now });
      await idb.set('notes.v1', { notes: list }); go('#/notes'); return 'Note saved';
    }
    case 'fill': {
      const g = store.json('cc.garage', null); const v = g?.vehicles?.find((x) => x.id === g.current) ?? g?.vehicles?.[0]; if (!v) throw new Error('Open Garage once first.');
      const { newFill } = await import('../apps/garage/garage-core.js'); const f = newFill({ miles: a.miles ?? v.miles, gallons: a.gallons ?? 0, cost: a.cost ?? 0 });
      (v.fuel ??= []).push(f); if (f.miles > v.miles) v.miles = f.miles; store.set('cc.garage', JSON.stringify(g)); setIntent('garage', { tab: 'costs' }); go('#/garage'); return 'Fill-up logged';
    }
    case 'bill': {
      const { newBill, dayKey } = await import('../apps/bills/bills-core.js'); const data = { bills: [], removed: [], ...(store.json('cc.bills', null) ?? {}) };
      const b = newBill({ name: a.name, amount: a.amount, freq: a.freq, kind: a.sub ? 'sub' : 'bill', due: dayKey() }); data.bills.push(b);
      store.set('cc.bills', JSON.stringify(data)); setIntent('bills', { action: 'open', id: b.id }); go('#/bills'); return `Added ${a.name} to Bills: set its due date there`;
    }
    case 'focus': setIntent('focus', { action: 'start', minutes: a.minutes, task: a.task }); go('#/focus'); return `Focus${a.minutes ? ` for ${a.minutes} minutes` : ''} started`;
    case 'meal': {
      const m = await import('../apps/meals/meals-core.js'); const s = m.loadMeals(store.json(m.KEY, null)); const day = a.when === 'tomorrow' ? m.addDays(m.dayKey(), 1) : m.dayKey();
      const r = (store.json('cc.recipes', null)?.recipes ?? []).find((x) => x.title.toLowerCase() === a.text.toLowerCase()) ?? (store.json('cc.recipes', null)?.recipes ?? []).find((x) => x.title.toLowerCase().includes(a.text.toLowerCase()));
      m.slotsOf(s, day, a.meal).push(m.newSlot({ recipe: r?.id ?? null, text: r ? '' : a.text.replace(/\b\w/, (c) => c.toUpperCase()), servings: s.people })); s.edited = Date.now();
      store.set(m.KEY, JSON.stringify(s)); go('#/meals'); return `${r?.title ?? a.text} planned for ${a.meal}${a.when === 'tomorrow' ? ' tomorrow' : ''}`;
    }
    case 'reminders': { const r = await import('./reminders.js'); if (a.on) await r.turnOn(); else await r.turnOff(); return a.on ? 'Reminders are on' : 'Reminders are off'; }
    case 'settings': go(`#/settings/${a.card}`); return null;
    default: throw new Error('I can\'t do that yet.');
  }
}
