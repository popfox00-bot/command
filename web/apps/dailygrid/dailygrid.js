// Daily Grid (Games): a picture puzzle, a new one each day in three sizes (5×5, 8×8, 10×10), the same for everyone.
// The numbers beside each row and above each column are its runs of filled squares, in order. Tap a square to fill
// it; with ✕ picked, tap to cross out the ones you know are empty. A line glows when it matches. Solved: the time,
// your streak of days. 🎲 Practice gives a new random one. dailygrid-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { daily, cluesOf, picture, matching, solved, streak, today, seedOf } from './dailygrid-core.js';

css(new URL('./dailygrid.css', import.meta.url));
const KEY = 'cc.dailygrid';
const clock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function mount(host) {
  const kept = { size: 5, solved: {}, best: {}, progress: {}, ...(store.json(KEY, null) ?? {}) };
  const keep = () => store.set(KEY, JSON.stringify(kept));
  let size = kept.size; let tool = 1; let practice = null; let puzzle; let marks; let started; let timer = 0; let done = false;
  const root = el('div', { class: 'dg' }); host.append(root);

  function load() {
    clearInterval(timer);
    puzzle = practice ? { size, key: `practice:${practice}`, clues: cluesOf(picture(size, practice)) } : daily(size);
    const saved = !practice && kept.progress[puzzle.key];
    marks = saved?.marks ?? Array.from({ length: size }, () => Array(size).fill(0)); started = Date.now() - (saved?.ms ?? 0);
    done = !practice && !!kept.solved[puzzle.key]; if (!done) timer = setInterval(() => { const t = root.querySelector('.dg-time'); if (t) t.textContent = clock(Date.now() - started); }, 500);
    draw();
  }
  function tap(r, c) {
    if (done) return;
    marks[r][c] = marks[r][c] === tool ? 0 : tool;
    if (!practice) { kept.progress = { [puzzle.key]: { marks, ms: Date.now() - started } }; keep(); }
    if (solved(marks, puzzle.clues)) {
      done = true; clearInterval(timer); const ms = Date.now() - started;
      if (!practice) { if (!kept.solved[puzzle.key]) record('dailygrid:solve'); kept.solved[puzzle.key] = ms; kept.best[size] = Math.min(kept.best[size] ?? Infinity, ms); delete kept.progress[puzzle.key]; keep(); }
      puzzle.time = ms;
    }
    draw();
  }
  function draw() {
    const m = matching(marks, puzzle.clues); const n = puzzle.size; const maxR = Math.max(...puzzle.clues.rows.map((x) => x.length)); const maxC = Math.max(...puzzle.clues.cols.map((x) => x.length));
    const days = Object.keys(kept.solved).filter((k) => k.endsWith(`:${size}`)).map((k) => k.split(':')[0]);
    const time = done ? (practice ? puzzle.time : kept.solved[puzzle.key]) : Date.now() - started;
    const board = el('div', { class: `dg-board n${n}${done ? ' done' : ''}`, role: 'grid', 'aria-label': `${n} by ${n} puzzle` });
    board.style.gridTemplateColumns = `auto repeat(${n}, 1fr)`;
    board.append(el('span', { class: 'dg-corner' }));
    puzzle.clues.cols.forEach((cl, c) => board.append(el('span', { class: `dg-clue col${m.cols[c] ? ' ok' : ''}`, 'aria-label': `Column ${c + 1}: ${cl.join(' ')}` }, ...Array(maxC - cl.length).fill(null).map(() => el('i')), ...cl.map((x) => el('b', { text: String(x) })))));
    for (let r = 0; r < n; r++) {
      board.append(el('span', { class: `dg-clue row${m.rows[r] ? ' ok' : ''}`, 'aria-label': `Row ${r + 1}: ${puzzle.clues.rows[r].join(' ')}` }, ...puzzle.clues.rows[r].map((x) => el('b', { text: String(x) }))));
      for (let c = 0; c < n; c++) { const v = marks[r][c]; board.append(el('button', { type: 'button', class: `dg-cell v${v}${(c + 1) % 5 === 0 && c < n - 1 ? ' rb' : ''}${(r + 1) % 5 === 0 && r < n - 1 ? ' bb' : ''}`, role: 'gridcell', 'aria-label': `Row ${r + 1}, column ${c + 1}: ${v === 1 ? 'filled' : v === 2 ? 'crossed out' : 'empty'}`, onclick: () => tap(r, c) }, v === 2 ? '✕' : '')); }
    }
    board.style.setProperty('--clue-w', `${Math.max(1, maxR) * 1.1 + 0.6}em`);
    fill(root,
      el('section', { class: 'card dg-top' },
        el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Size' }, [5, 8, 10].map((s) => el('button', { type: 'button', role: 'radio', class: `seg${size === s ? ' active' : ''}`, 'aria-checked': String(size === s), text: `${s}×${s}`, onclick: () => { size = s; kept.size = s; keep(); load(); } }))),
        el('div', { class: 'dg-status' },
          el('strong', { text: practice ? '🎲 Practice' : `Today · ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}` }),
          el('span', { class: 'dg-time', 'aria-live': 'off', text: clock(time) }),
          practice ? null : el('span', { class: 'small muted', text: `🔥 ${streak(days)} day streak${kept.best[size] ? ` · best ${clock(kept.best[size])}` : ''}` }))),
      done ? el('p', { class: 'dg-win', role: 'status', text: `✓ Solved in ${clock(time)}!${practice ? '' : ' Come back tomorrow for a new one.'}` }) : null,
      el('div', { class: 'dg-wrap' }, board),
      el('div', { class: 'dg-tools' },
        el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Tap to' }, [[1, '■ Fill'], [2, '✕ Cross out']].map(([v, t]) => el('button', { type: 'button', role: 'radio', class: `seg${tool === v ? ' active' : ''}`, 'aria-checked': String(tool === v), text: t, onclick: () => { tool = v; draw(); } }))),
        el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Clear', disabled: done, onclick: () => { if (!confirm('Clear the grid?')) return; marks = marks.map((row) => row.map(() => 0)); if (!practice) { delete kept.progress[puzzle.key]; keep(); } draw(); } }),
        practice ? el('button', { type: 'button', class: 'btn small-btn', text: '📅 Today\'s', onclick: () => { practice = null; load(); } }) : null,
        el('button', { type: 'button', class: 'btn small-btn', text: '🎲 Practice', onclick: () => { practice = seedOf(`${Date.now()}${Math.random()}`); load(); } })),
      el('p', { class: 'small muted', text: 'Each number is a run of filled squares in that row or column, in order, with at least one empty square between runs.' }));
  }
  load();
  return () => clearInterval(timer);
}
