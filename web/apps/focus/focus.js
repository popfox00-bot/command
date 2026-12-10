// Focus (Productivity): a focus timer the Pomodoro way. Pick a task (your own, each optionally tied to an app such as
// Law School or Language), start, and focus until the ring runs out; then a break (a long one after every fourth).
// Today's minutes, the last 7 days, your streak and where your time went. Each session counts in Game of Life
// ("Focus for 50 minutes"), and while one runs the Live strip counts it down anywhere in the app. focus-core.js has
// the rules. Kept on this phone.
import { css, el, fill, store } from '../../lib/dom.js';
import { record } from '../../lib/activity-mod.js';
import { remindersChanged } from '../../lib/reminders.js';
import { takeIntent } from '../../lib/intents.js';
import { KEY, PHASES, loadFocus, newTask, start, pause, resume, finish, catchUp, leftOf, progressOf, minutesOn, sessionsOn, week, streak, byTask, fmtMin } from './focus-core.js';

css(new URL('./focus.css', import.meta.url));
const pad = (n) => String(n).padStart(2, '0');
const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
// (Apps a task can be done in.)
const TASK_APPS = [['', 'No app'], ['lawschool', 'Law School'], ['language', 'Language'], ['notes', 'Notes'], ['draw', 'Draw'], ['files', 'Files'], ['recipes', 'Recipes'], ['workouts', 'Workouts'], ['budget', 'Budget'], ['bills', 'Bills'], ['checklists', 'Checklists'], ['calendar', 'Calendar']];
const appName = (id) => TASK_APPS.find(([a]) => a === id)?.[1] ?? '';

export function mount(host) {
  const s = loadFocus(store.json(KEY, null));
  const save = () => { store.set(KEY, JSON.stringify(s)); remindersChanged(); };
  let msg = ''; let after = null; let showSettings = false;
  const counted = (logged) => { if (logged) { record('focus:min', logged.min); record('focus:session'); } };
  { const r = catchUp(s); if (r) { counted(r.logged); after = r; msg = r.logged ? `✓ ${fmtMin(r.logged.min)} focused while you were away.` : ''; save(); } }
  // (From Search or a shortcut: "focus 25 minutes on law school".)
  { const it = takeIntent('focus'); if (it?.action === 'start') { let task = it.task ? s.tasks.find((t) => t.name.toLowerCase() === String(it.task).toLowerCase()) : null; if (it.task && !task) { task = newTask(it.task); s.tasks.push(task); } start(s, 'focus', { task: task?.id ?? null, minutes: it.minutes || undefined }); after = null; save(); } }
  const root = el('div', { class: 'fc' }); host.append(root);
  const taskOf = (id) => s.tasks.find((t) => t.id === id) ?? null;

  function chime() {
    if (!s.settings.sound) return;
    try { const ctx = new AudioContext(); [0, 0.25, 0.5].forEach((d, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = [660, 880, 990][i]; g.gain.setValueAtTime(0.0001, ctx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.4); o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.45); }); setTimeout(() => ctx.close().catch(() => {}), 1500); } catch { /* no sound here */ }
    navigator.vibrate?.([200, 100, 200]);
  }
  const done = (early = false) => {
    const was = s.run?.phase; const r = finish(s, Date.now(), { early }); counted(r.logged); after = r; save();
    msg = r.logged ? `✓ ${fmtMin(r.logged.min)} of focus${r.logged.task && taskOf(r.logged.task) ? ` on ${taskOf(r.logged.task).name}` : ''}. ${r.next === 'long' ? 'Time for a long break.' : 'Time for a break.'}` : was === 'focus' ? 'Stopped (under a minute isn\'t counted).' : 'Break over: ready to focus?';
    draw();
  };

  // ---- the ring: the time left, drawn as it runs ----
  const R = 88; const C = 2 * Math.PI * R;
  const ringFg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  function ring() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('class', 'fc-ring'); svg.setAttribute('aria-hidden', 'true');
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); for (const [k, v] of [['cx', 100], ['cy', 100], ['r', R], ['class', 'fc-ring-bg']]) bg.setAttribute(k, v);
    for (const [k, v] of [['cx', 100], ['cy', 100], ['r', R], ['class', 'fc-ring-fg'], ['stroke-dasharray', String(C)], ['transform', 'rotate(-90 100 100)']]) ringFg.setAttribute(k, v);
    svg.append(bg, ringFg); return svg;
  }
  const timeText = el('strong', { class: 'fc-time', 'aria-live': 'off' });
  const tick = () => {
    const run = s.run; const left = run ? leftOf(run) : s.settings.focus * 60000;
    timeText.textContent = clock(left); ringFg.setAttribute('stroke-dashoffset', String(C * (run ? progressOf(run) : 0)));
    if (run?.end && run.end <= Date.now()) { chime(); done(false); }
  };
  const iv = setInterval(tick, 1000);

  function timerCard() {
    const run = s.run; const phase = run?.phase ?? after?.next ?? 'focus';
    const taskSel = el('select', { 'aria-label': 'Task', disabled: run?.phase === 'focus' ? true : null }, el('option', { value: '', text: 'No task' }), s.tasks.map((t) => el('option', { value: t.id, text: t.name + (t.app ? ` · ${appName(t.app)}` : ''), selected: (run?.task ?? s.lastTask) === t.id })));
    taskSel.addEventListener('change', () => { s.lastTask = taskSel.value || null; if (s.run) s.run.task = s.lastTask; save(); draw(); });
    const cur = taskOf(run?.task ?? s.lastTask);
    const btn = (text, onclick, cls = '') => el('button', { type: 'button', class: `btn ${cls}`, text, onclick });
    return el('section', { class: `card fc-timer fc-${phase}`, 'aria-label': 'Timer' },
      el('div', { class: 'fc-phase' }, el('span', { class: 'fc-phase-name', text: run ? PHASES[run.phase] + (run.end ? '' : ' · paused') : after ? `Next: ${PHASES[after.next]}` : 'Ready' }),
        el('span', { class: 'fc-dots', 'aria-label': `Session ${(s.round % s.settings.every) + 1} of ${s.settings.every}` }, Array.from({ length: s.settings.every }, (_, i) => el('span', { class: i < s.round % s.settings.every ? 'on' : '' })))),
      el('div', { class: 'fc-dial' }, ring(), el('div', { class: 'fc-dial-in' }, timeText, el('span', { class: 'small muted', text: cur ? cur.name : run?.phase && run.phase !== 'focus' ? 'Rest your eyes' : 'Focus' }))),
      el('label', { class: 'field fc-task' }, el('span', { text: 'Working on' }), taskSel),
      el('div', { class: 'row wrap fc-btns' },
        !run ? btn(`▶ Start ${phase === 'focus' ? `${s.settings.focus} min focus` : `${s.settings[phase]} min break`}`, () => { start(s, phase, { task: phase === 'focus' ? s.lastTask ?? null : null }); after = null; msg = ''; save(); draw(); }, 'primary') : null,
        run?.end ? btn('Pause', () => { pause(s); save(); draw(); }) : null,
        run && !run.end ? btn('Resume', () => { resume(s); save(); draw(); }, 'primary') : null,
        run ? btn(run.phase === 'focus' ? 'Finish now' : 'Skip break', () => done(true)) : null,
        run?.phase === 'focus' ? btn('Stop', () => { if (!confirm('Stop without counting this session?')) return; s.run = null; save(); msg = 'Stopped.'; draw(); }, 'ghost') : null,
        !run && after && after.next !== 'focus' ? btn('Skip break', () => { after = { next: 'focus', logged: null }; draw(); }, 'ghost') : null),
      msg ? el('p', { class: 'small fc-msg', role: 'status', text: msg }) : null,
      !run && after?.logged && cur?.app ? el('a', { class: 'btn small-btn', href: `#/${cur.app}`, text: `Open ${appName(cur.app)} ›` }) : run?.phase === 'focus' && cur?.app ? el('a', { class: 'linkish small', href: `#/${cur.app}`, text: `Open ${appName(cur.app)} › (the timer keeps going)` }) : null);
  }

  function statsCard() {
    const w = week(s.log); const max = Math.max(30, ...w.map((d) => d.min)); const tasks = byTask(s.log);
    return el('section', { class: 'card fc-stats', 'aria-label': 'Your focus' },
      el('div', { class: 'fc-tiles' },
        el('div', { class: 'fc-tile' }, el('span', { class: 'small muted', text: 'Today' }), el('strong', { text: fmtMin(minutesOn(s.log)) }), el('span', { class: 'small muted', text: `${sessionsOn(s.log)} session${sessionsOn(s.log) === 1 ? '' : 's'}` })),
        el('div', { class: 'fc-tile' }, el('span', { class: 'small muted', text: 'This week' }), el('strong', { text: fmtMin(w.reduce((t, d) => t + d.min, 0)) })),
        el('div', { class: 'fc-tile' }, el('span', { class: 'small muted', text: 'Streak' }), el('strong', { text: `${streak(s.log)} day${streak(s.log) === 1 ? '' : 's'}` }))),
      el('div', { class: 'fc-week', role: 'img', 'aria-label': `Last 7 days: ${w.map((d) => `${d.min} min`).join(', ')}` }, w.map((d) => el('div', { class: 'fc-bar' }, el('span', { class: 'fc-bar-fill', style: { height: `${Math.round((d.min / max) * 100)}%` } }), el('small', { text: d.label })))),
      tasks.length ? el('ul', { class: 'fc-bytask', 'aria-label': 'By task, last 7 days' }, tasks.map((x) => el('li', {}, el('span', { text: taskOf(x.task)?.name ?? 'No task' }), el('strong', { text: fmtMin(x.min) })))) : el('p', { class: 'small muted', text: 'Focus sessions you finish show here.' }));
  }

  function tasksCard() {
    const name = el('input', { type: 'text', maxlength: '60', placeholder: 'A task (Study torts, Spanish, Taxes…)', 'aria-label': 'New task' });
    const app = el('select', { 'aria-label': 'Done in' }, TASK_APPS.map(([id, n]) => el('option', { value: id, text: id ? `in ${n}` : n })));
    return el('section', { class: 'card fc-tasks', 'aria-label': 'Tasks' }, el('h2', { text: 'Tasks' }),
      s.tasks.length ? el('ul', { class: 'fc-tasklist' }, s.tasks.map((t) => el('li', {}, el('span', {}, el('strong', { text: t.name }), t.app ? el('span', { class: 'small muted', text: ` · ${appName(t.app)}` }) : null),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${t.name}`, text: '✕', onclick: () => { s.tasks = s.tasks.filter((x) => x !== t); s.removed.push(t.id); save(); draw(); } })))) : null,
      el('form', { class: 'row wrap fc-addtask', onsubmit: (e) => { e.preventDefault(); if (!name.value.trim()) return; const t = newTask(name.value, app.value); s.tasks.push(t); s.lastTask = t.id; save(); draw(); } }, name, app, el('button', { type: 'submit', class: 'btn', text: '＋ Add' })));
  }

  function settingsCard() {
    const num = (k, label, max) => { const i = el('input', { type: 'number', min: '1', max: String(max), value: String(s.settings[k]), 'aria-label': label }); i.addEventListener('change', () => { s.settings = loadFocus({ settings: { ...s.settings, [k]: i.value } }).settings; save(); draw(); }); return el('label', { class: 'field' }, el('span', { text: label }), i); };
    const sound = el('input', { type: 'checkbox', checked: s.settings.sound ? true : null, 'aria-label': 'Chime at the end' }); sound.addEventListener('change', () => { s.settings.sound = sound.checked; save(); });
    return el('details', { class: 'card fc-settings', open: showSettings ? true : null, ontoggle: (e) => { showSettings = e.target.open; } }, el('summary', { text: 'Timer settings' }),
      el('div', { class: 'fc-setgrid' }, num('focus', 'Focus (min)', 180), num('short', 'Short break (min)', 60), num('long', 'Long break (min)', 90), num('every', 'Long break after', 12)),
      el('label', { class: 'row' }, sound, ' Chime and vibrate at the end'),
      el('p', { class: 'small muted', text: 'With reminders on (Settings → 🔔), you\'re told when a session or break ends even with the app closed.' }));
  }

  function draw() { fill(root, timerCard(), statsCard(), tasksCard(), settingsCard()); tick(); }
  draw();
  return () => clearInterval(iv);
}
