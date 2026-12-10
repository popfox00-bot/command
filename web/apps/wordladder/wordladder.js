// Word Ladder (Games): from one four-letter word to another, changing a letter at a time, every step a real word.
// A new ladder each day, the same for everyone; the fewest steps it can be done in shown. 💡 Hint gives the next
// word on a shortest way from where you are; ↩ takes back a step; Give up shows a way. 🎲 Practice: a new one.
// The word list is the Rap app's (common English words). wordladder-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { readWords, dailyPuzzle, makePuzzle, shortestPath, stepProblem } from './wordladder-core.js';
import { today, seedOf, streak } from '../dailygrid/dailygrid-core.js';

css(new URL('./wordladder.css', import.meta.url));
const KEY = 'cc.wordladder';
let wordsP = null;
const loadWords = () => (wordsP ??= fetch(new URL('./words4.txt', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.text(); }).then(readWords));

export function mount(host) {
  const kept = { solved: {}, progress: {}, ...(store.json(KEY, null) ?? {}) };
  const keep = () => store.set(KEY, JSON.stringify(kept));
  let words = null; let p = null; let steps = []; let practice = false; let msg = ''; let gaveUp = false; let hints = 0;
  const root = el('div', { class: 'wl' }); host.append(root);
  fill(root, el('p', { class: 'muted', text: 'Loading the words…' }));
  const day = today();

  function start(isPractice) {
    practice = isPractice; gaveUp = false; msg = ''; hints = 0;
    p = practice ? makePuzzle(words, seedOf(`${Date.now()}${Math.random()}`)) : dailyPuzzle(words, day);
    const saved = !practice && kept.progress[day]; steps = saved?.steps ?? [p.start]; hints = saved?.hints ?? 0;
    if (!practice && kept.solved[day]) { steps = kept.solved[day].steps; hints = kept.solved[day].hints ?? 0; }
    draw();
  }
  const finished = () => steps.at(-1) === p.end;
  const save = () => { if (practice) return; if (finished()) { if (!kept.solved[day]) record('wordladder:solve'); kept.solved[day] = { steps, hints }; delete kept.progress[day]; } else kept.progress = { [day]: { steps, hints } }; keep(); };
  function play(raw) {
    const w = raw.trim().toLowerCase(); const last = steps.at(-1);
    const why = stepProblem(w, last, words.all); if (why) { msg = why; draw(); return false; }
    if (steps.includes(w)) { msg = `${w.toUpperCase()} is already on your ladder.`; draw(); return false; }
    steps.push(w); msg = finished() ? '' : ''; save(); draw(); return true;
  }
  function draw() {
    const done = finished(); const used = steps.length - 1; const days = Object.keys(kept.solved);
    const input = el('input', { type: 'text', class: 'wl-in', maxlength: '4', autocapitalize: 'none', autocomplete: 'off', spellcheck: false, enterkeyhint: 'go', 'aria-label': 'Next word', placeholder: '····' });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (play(input.value)) root.querySelector('.wl-in')?.focus(); else root.querySelector('.wl-in')?.select(); } });
    const letters = (w, prev) => el('span', { class: 'wl-word' }, [...w].map((ch, i) => el('span', { class: `wl-l${prev && prev[i] !== ch ? ' new' : ''}`, text: ch.toUpperCase() })));
    const way = gaveUp ? shortestPath(steps.at(-1), p.end, words.all) : null;
    fill(root,
      el('section', { class: 'card wl-top' },
        el('div', { class: 'wl-ends' }, letters(p.start), el('span', { class: 'wl-arrow', 'aria-hidden': 'true', text: '→' }), letters(p.end)),
        el('p', { class: 'small muted', text: `${practice ? '🎲 Practice' : `Today · 🔥 ${streak(days)} day streak`} · can be done in ${p.best} steps` })),
      done ? el('p', { class: 'wl-win', role: 'status', text: `✓ Done in ${used} step${used === 1 ? '' : 's'}${used === p.best ? ' (the fewest!)' : ` (fewest: ${p.best})`}${hints ? ` with ${hints} hint${hints === 1 ? '' : 's'}` : ''}.` }) : null,
      el('section', { class: 'card', 'aria-label': 'Your ladder' },
        el('ol', { class: 'wl-ladder' }, steps.map((w, i) => el('li', { class: w === p.end ? 'end' : '' }, letters(w, steps[i - 1])))),
        !done && !gaveUp ? el('div', { class: 'wl-play' }, input, el('button', { type: 'button', class: 'btn primary', text: 'Go', onclick: () => play(input.value) })) : null,
        msg ? el('p', { class: 'small warn-text', role: 'alert', text: msg }) : null,
        way ? el('p', { class: 'small', text: `A way: ${way.map((w) => w.toUpperCase()).join(' → ')}` }) : null,
        el('div', { class: 'row wrap' },
          !done && !gaveUp ? el('button', { type: 'button', class: 'btn small-btn', text: '💡 Hint', onclick: () => { const w2 = shortestPath(steps.at(-1), p.end, words.all); if (w2?.[1]) { hints++; msg = `Try ${w2[1].toUpperCase()}.`; save(); draw(); } } }) : null,
          !done && steps.length > 1 && !gaveUp ? el('button', { type: 'button', class: 'btn small-btn ghost', text: '↩ Back a step', onclick: () => { steps.pop(); msg = ''; save(); draw(); } }) : null,
          !done && !gaveUp ? el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Give up', onclick: () => { gaveUp = true; draw(); } }) : null,
          practice ? el('button', { type: 'button', class: 'btn small-btn', text: '📅 Today\'s', onclick: () => start(false) }) : null,
          el('button', { type: 'button', class: 'btn small-btn', text: '🎲 Practice', onclick: () => start(true) }))));
    if (!done && !gaveUp) root.querySelector('.wl-in')?.focus({ preventScroll: true });
  }
  loadWords().then((w) => { words = w; start(false); }).catch(() => fill(root, el('p', { class: 'warn-text', text: 'Couldn\'t load the word list. Try again.' })));
  return () => {};
}
