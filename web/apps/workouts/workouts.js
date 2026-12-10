// Workouts (Productivity): log today's sets (an exercise, reps, a weight); 🏆 when one beats your best. A rest timer
// (1:00, 1:30, 2:00, 3:00) between sets, with a buzz and a beep when it's up. Past workouts, your bests for each
// exercise, and a chart of each exercise's best estimated one-rep max over time. Kept on this phone (and your other
// devices, with your layout). workouts-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { emptyLog, e1rm, newSet, bestsFor, newBests, progressOf, volumeOf, exerciseOrder, clock } from './workouts-core.js';

css(new URL('./workouts.css', import.meta.url));
export const KEY = 'cc.workouts';
const dayKey = (t) => new Date(t).toLocaleDateString('en-CA');

export function mount(host) {
  const log = { ...emptyLog(), ...(store.json(KEY, null) ?? {}) };
  const save = () => { log.edited = Date.now(); store.set(KEY, JSON.stringify(log)); };
  let tab = 'today'; let ex = exerciseOrder(log)[0]; let chartEx = null; let rest = null; let tick = 0; let note = '';
  const root = el('div', { class: 'wo' }); host.append(root);
  const today = () => log.sessions.find((s) => dayKey(s.at) === dayKey(Date.now()));
  const u = () => log.unit;

  function restBox() {
    const left = rest ? rest.end - Date.now() : 0;
    return el('section', { class: `card wo-rest${rest && left <= 0 ? ' done' : ''}`, 'aria-label': 'Rest timer' },
      el('div', { class: 'card-head' }, el('h3', { text: '⏱ Rest' }), rest ? el('span', { class: 'wo-resttime', 'aria-live': 'off', text: left > 0 ? clock(left) : 'Go!' }) : null),
      el('div', { class: 'chips' }, [60, 90, 120, 180].map((sec) => el('button', { type: 'button', class: 'chip', text: clock(sec * 1000), onclick: () => startRest(sec) })),
        rest ? el('button', { type: 'button', class: 'chip', text: '✕ Stop', onclick: () => { rest = null; clearInterval(tick); draw(); } }) : null));
  }
  function startRest(sec) {
    rest = { end: Date.now() + sec * 1000, rang: false }; clearInterval(tick);
    tick = setInterval(() => {
      const t = root.querySelector('.wo-resttime'); const left = rest ? rest.end - Date.now() : 0;
      if (t) t.textContent = left > 0 ? clock(left) : 'Go!';
      if (rest && left <= 0 && !rest.rang) { rest.rang = true; clearInterval(tick); try { navigator.vibrate?.([200, 100, 200]); } catch { /* none */ } beep(); draw(); }
    }, 250);
    draw();
  }
  function beep() { try { const a = new AudioContext(); const o = a.createOscillator(); const g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(0.2, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.6); o.start(); o.stop(a.currentTime + 0.6); } catch { /* no sound */ } }

  function todayTab() {
    const s = today(); const list = exerciseOrder(log);
    const pick = el('select', { 'aria-label': 'Exercise', onchange: (e) => { if (e.target.value === '+') { const n = prompt('A new exercise:')?.trim(); if (n) { if (!log.exercises.includes(n)) log.exercises.push(n); save(); ex = n; } draw(); return; } ex = e.target.value; draw(); } },
      list.map((x) => el('option', { value: x, text: x, selected: x === ex })), el('option', { value: '+', text: '＋ New exercise…' }));
    const last = s?.sets.filter((x) => x.ex === ex).at(-1) ?? log.sessions.flatMap((z) => z.sets).filter((x) => x.ex === ex).at(-1);
    const reps = el('input', { type: 'number', min: '1', inputmode: 'numeric', value: last ? String(last.reps) : '', 'aria-label': 'Reps', placeholder: 'reps' });
    const w = el('input', { type: 'number', min: '0', step: '0.5', inputmode: 'decimal', value: last ? String(last.w) : '', 'aria-label': `Weight (${u()})`, placeholder: u() });
    const b = bestsFor(log.sessions, ex);
    const add = () => {
      const set = newSet(ex, reps.value, w.value); if (!set) { note = 'Type the reps (and the weight, or 0).'; draw(); return; }
      const before = bestsFor(log.sessions, ex); let sess = today(); if (!sess) { sess = { id: `w${Date.now().toString(36)}`, at: Date.now(), sets: [] }; log.sessions.push(sess); }
      const won = newBests(set, before); sess.sets.push({ ...set, pr: won.length ? won : undefined }); save(); record('workouts:set'); if (won.length) record('workouts:best');
      note = won.length ? `🏆 New best: ${won.includes('heaviest') ? `heaviest ${ex} (${set.w} ${u()})` : set.w ? `${ex}, estimated max ${e1rm(set)} ${u()}` : `${set.reps} ${ex}`}!` : `Set added: ${set.reps} × ${set.w} ${u()}.`;
      draw();
    };
    [reps, w].forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }));
    const groups = new Map(); for (const [i, x] of (s?.sets ?? []).entries()) { if (!groups.has(x.ex)) groups.set(x.ex, []); groups.get(x.ex).push([i, x]); }
    return [
      el('section', { class: 'card wo-add', 'aria-label': 'Add a set' },
        el('label', { class: 'field' }, el('span', { text: 'Exercise' }), pick),
        b ? el('p', { class: 'small muted', text: `Your best: ${b.heaviest ? `${b.heaviest} ${u()} heaviest · ` : ''}estimated max ${b.best}${b.heaviest ? ` ${u()}` : ''}` }) : el('p', { class: 'small muted', text: 'Your first time logging this one.' }),
        el('div', { class: 'wo-addrow' }, reps, el('span', { 'aria-hidden': 'true', text: '×' }), w, el('button', { type: 'button', class: 'btn primary', text: 'Add set', onclick: add })),
        el('p', { class: `small wo-note${note.startsWith('🏆') ? ' pr' : ''}`, 'aria-live': 'polite', text: note })),
      restBox(),
      el('section', { class: 'card', 'aria-label': "Today's workout" },
        el('h2', { text: s ? `Today · ${s.sets.length} set${s.sets.length === 1 ? '' : 's'}${volumeOf(s) ? ` · ${volumeOf(s).toLocaleString()} ${u()} lifted` : ''}` : 'Today' }),
        s?.sets.length ? [...groups].map(([name, sets]) => el('div', { class: 'wo-group' }, el('h3', { text: name }),
          el('ol', { class: 'wo-sets' }, sets.map(([i, x]) => el('li', {}, el('span', { text: `${x.reps} × ${x.w} ${u()}${x.pr ? ' 🏆' : ''}` }),
            el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove set ${x.reps} × ${x.w} of ${name}`, text: '✕', onclick: () => { s.sets.splice(i, 1); if (!s.sets.length) log.sessions = log.sessions.filter((z) => z !== s); save(); draw(); } }))))))
          : el('p', { class: 'small muted', text: 'No sets yet today.' }))];
  }

  function chart(points) {
    const W = 300; const H = 120; const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'wo-chart'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Best estimated max by workout: ${points.map((p) => p.best).join(', ')}`);
    if (points.length < 2) return svg;
    const min = Math.min(...points.map((p) => p.best)); const max = Math.max(...points.map((p) => p.best)); const span = max - min || 1;
    const xy = points.map((p, i) => [8 + (i / (points.length - 1)) * (W - 16), H - 10 - ((p.best - min) / span) * (H - 24)]);
    const line = document.createElementNS(svg.namespaceURI, 'polyline'); line.setAttribute('points', xy.map((p) => p.join(',')).join(' ')); svg.append(line);
    for (const [x, y] of xy) { const c = document.createElementNS(svg.namespaceURI, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 3.5); svg.append(c); }
    return svg;
  }
  function progressTab() {
    const used = exerciseOrder(log).filter((x) => log.sessions.some((s) => s.sets.some((y) => y.ex === x)));
    chartEx = used.includes(chartEx) ? chartEx : used[0];
    if (!used.length) return [el('section', { class: 'card' }, el('p', { class: 'small muted', text: 'Log a few workouts and your progress shows here.' }))];
    const pts = progressOf(log.sessions, chartEx); const b = bestsFor(log.sessions, chartEx);
    return [el('section', { class: 'card', 'aria-label': 'Progress' },
      el('label', { class: 'field' }, el('span', { text: 'Exercise' }), el('select', { 'aria-label': 'Exercise to chart', onchange: (e) => { chartEx = e.target.value; draw(); } }, used.map((x) => el('option', { value: x, text: x, selected: x === chartEx })))),
      el('p', { class: 'small muted', text: `${pts.length} workout${pts.length === 1 ? '' : 's'} · best estimated max ${b.best}${b.heaviest ? ` ${u()} · heaviest ${b.heaviest} ${u()}` : ''} · most reps ${b.reps}` }),
      pts.length > 1 ? chart(pts) : el('p', { class: 'small muted', text: 'One more workout with it and its chart shows.' })),
    el('section', { class: 'card', 'aria-label': 'Bests' }, el('h2', { text: '🏆 Bests' }), el('ul', { class: 'wo-bests' }, used.map((x) => { const bb = bestsFor(log.sessions, x); return el('li', {}, el('span', { text: x }), el('strong', { text: bb.heaviest ? `${bb.heaviest} ${u()} · ~${bb.best}` : `${bb.reps} reps` })); })))];
  }
  function historyTab() {
    const list = [...log.sessions].sort((a, b) => b.at - a.at);
    return [el('section', { class: 'card', 'aria-label': 'History' }, el('h2', { text: `Workouts · ${list.length}` }),
      list.length ? el('ul', { class: 'wo-history' }, list.map((s) => el('li', {}, el('strong', { text: new Date(s.at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) }),
        el('span', { class: 'small muted', text: `${[...new Set(s.sets.map((x) => x.ex))].join(', ')} · ${s.sets.length} sets${volumeOf(s) ? ` · ${volumeOf(s).toLocaleString()} ${u()}` : ''}` })))) : el('p', { class: 'small muted', text: 'None yet.' }),
      el('div', { class: 'row wrap wo-unit' }, el('span', { class: 'small muted', text: 'Weights in' }),
        el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Weight unit' }, ['lb', 'kg'].map((x) => el('button', { type: 'button', role: 'radio', class: `seg${log.unit === x ? ' active' : ''}`, 'aria-checked': String(log.unit === x), text: x, onclick: () => { log.unit = x; save(); draw(); } })))))];
  }
  function draw() {
    fill(root, el('div', { class: 'segmented wo-tabs', role: 'tablist' }, [['today', '💪 Today'], ['progress', '📈 Progress'], ['history', '🗓 History']].map(([id, t]) => el('button', { type: 'button', role: 'tab', class: `seg${tab === id ? ' active' : ''}`, 'aria-selected': String(tab === id), text: t, onclick: () => { tab = id; note = ''; draw(); } }))),
      ...(tab === 'progress' ? progressTab() : tab === 'history' ? historyTab() : todayTab()));
  }
  const onLayout = () => { const f = store.json(KEY, null); if (f) { Object.assign(log, f); draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => { clearInterval(tick); window.removeEventListener('cc-layout', onLayout); };
}
