// Quick Tap (Games): how quick are you? Tap to start; wait for green; tap the moment it turns. Five rounds, then your
// average (and how it rates), your best average and your last few. Tap too soon and that round starts again.
// quicktap-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { ROUNDS, waitMs, rate, average, keepResult } from './quicktap-core.js';

css(new URL('./quicktap.css', import.meta.url));
const KEY = 'cc.quicktap';

export function mount(host) {
  let kept = store.json(KEY, null) ?? { best: 0, history: [] };
  let phase = 'idle'; let times = []; let goAt = 0; let timer = 0; let last = null;
  const root = el('div', { class: 'qt' }); host.append(root);
  const pad = el('button', { type: 'button', class: 'qt-pad', 'aria-live': 'assertive' });
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  pad.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(); } });
  function arm() { phase = 'wait'; clearTimeout(timer); timer = setTimeout(() => { phase = 'go'; goAt = performance.now(); paint(); }, waitMs()); paint(); }
  function press() {
    if (phase === 'idle' || phase === 'done') { times = []; last = null; arm(); return; }
    if (phase === 'wait') { clearTimeout(timer); phase = 'early'; paint(); return; }
    if (phase === 'early') { arm(); return; }
    if (phase === 'go') {
      const ms = performance.now() - goAt; times.push(ms); last = ms;
      if (times.length >= ROUNDS) { const avg = average(times); kept = keepResult(kept, avg); store.set(KEY, JSON.stringify(kept)); record('quicktap:play'); phase = 'done'; paint(); return; }
      phase = 'between'; paint(); clearTimeout(timer); timer = setTimeout(arm, 700);
    }
  }
  function paint() {
    const avg = average(times);
    const T = { idle: ['Tap to start', 'Tap the moment it turns green.'], wait: ['Wait for green…', ''], go: ['TAP!', ''], early: ['Too soon!', 'Tap to try that round again.'], between: [last ? rate(last).text : '', `Round ${times.length} of ${ROUNDS}`], done: [`${avg} ms`, `${rate(avg).rating} · tap to play again`] }[phase];
    pad.className = `qt-pad ${phase}`; fill(pad, el('strong', { text: T[0] }), T[1] ? el('span', { text: T[1] }) : null);
    pad.setAttribute('aria-label', `${T[0]}${T[1] ? `. ${T[1]}` : ''}`);
    fill(stats, el('div', { class: 'qt-rounds', 'aria-label': 'This game' }, Array.from({ length: ROUNDS }, (_, i) => el('span', { class: `qt-round${times[i] ? ' on' : ''}`, text: times[i] ? `${Math.round(times[i])}` : '·' }))),
      el('p', { class: 'small muted', text: `${kept.best ? `🏆 Best average ${kept.best} ms` : 'No best yet'}${kept.history.length ? ` · last: ${kept.history.slice(0, 5).map((h) => h.avg).join(', ')}` : ''}` }));
  }
  const stats = el('section', { class: 'card qt-stats' });
  fill(root, pad, stats); paint();
  return () => clearTimeout(timer);
}
