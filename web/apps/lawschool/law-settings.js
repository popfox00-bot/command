// Law School → Settings: appearance (the app-wide theme: the system's light or dark, light, dark, or any colour you
// pick; text colours worked out from it), backup and restore (one JSON file with the tracker and your study progress,
// checked and summarized before anything is replaced, with what was there kept aside first), resetting study progress
// (typed confirmation; the tracker is never touched), the orientation date, and the daily study reminder.
import { el, fill, store } from '../../lib/dom.js';
import { downloadBlob } from '../../lib/files.js';
import { remindersChanged, settings as reminderSettings } from '../../lib/reminders.js';
import { KEY, migrate, loadTracker } from './lawschool-core.js';
import { STUDY_KEY, migrateStudy, resetStudy, totalXp } from './study/study-core.js';

export const FORMAT = 'command-lawschool';
const ASIDE = 'cc.lawschool.before-import'; // (what was there before the last import, kept in case)

/** The backup file's contents: { format, version, at, tracker, study } (either part can be left out). */
export function backupOf({ tracker = true, study = true } = {}, now = Date.now()) {
  return { format: FORMAT, version: 1, at: new Date(now).toISOString(), ...(tracker ? { tracker: loadTracker(store) } : {}), ...(study ? { study: migrateStudy(store.json(STUDY_KEY, null)) } : {}) };
}
/** A backup file read and checked: { tracker, study, summary } or throws with what's wrong. */
export function readBackup(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('That isn\'t a JSON file.'); }
  if (j?.format !== FORMAT) throw new Error('That isn\'t a Law School backup (made with Export in this tab).');
  if (!j.tracker && !j.study) throw new Error('That backup has nothing in it.');
  const tracker = j.tracker ? migrate(j.tracker) : null; const study = j.study ? migrateStudy(j.study) : null;
  const summary = [tracker ? `${tracker.schools.length} school${tracker.schools.length === 1 ? '' : 's'}` : null, study ? `study progress (${totalXp(study).toLocaleString('en-US')} XP, ${study.briefs.length} brief${study.briefs.length === 1 ? '' : 's'})` : null].filter(Boolean).join(' and ');
  return { tracker, study, summary, at: j.at ?? '' };
}

export function mount(host) {
  const theme = globalThis.ccTheme; const root = el('div', { class: 'law-set' }); host.append(root);
  const note = el('p', { class: 'small', role: 'status', 'aria-live': 'polite' });
  function draw() {
    const cur = theme?.load?.() ?? null; const study = migrateStudy(store.json(STUDY_KEY, null));
    const lightBg = '#ffffff'; const darkBg = '#1c1c1e';
    const mode = !cur ? 'system' : cur.bg === lightBg ? 'light' : cur.bg === darkBg ? 'dark' : 'custom';
    const setTheme = (s) => { theme?.save?.(s); draw(); };
    const picker = el('input', { type: 'color', value: cur?.bg ?? '#0f2a4a', 'aria-label': 'Custom background colour', oninput: (e) => setTheme({ bg: e.target.value }) });
    const file = el('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': 'Backup file to import' });
    file.addEventListener('change', async () => {
      const f = file.files?.[0]; file.value = ''; if (!f) return;
      try {
        const b = readBackup(await f.text());
        if (!confirm(`Replace with this backup${b.at ? ` from ${new Date(b.at).toLocaleString()}` : ''}: ${b.summary}? What's here now is kept aside first.`)) return;
        store.set(ASIDE, JSON.stringify({ at: Date.now(), tracker: store.json(KEY, null), study: store.json(STUDY_KEY, null) }));
        if (b.tracker) store.set(KEY, JSON.stringify(b.tracker));
        if (b.study) store.set(STUDY_KEY, JSON.stringify({ ...b.study, resetAt: Date.now() })); // (so it wins over older copies when synced)
        remindersChanged(); note.textContent = `Restored ${b.summary}.`;
      } catch (e) { note.textContent = e.message; }
      draw();
    });
    const exp = (opts, name) => () => { const blob = new Blob([JSON.stringify(backupOf(opts), null, 1)], { type: 'application/json' }); downloadBlob(blob, `${name}-${new Date().toISOString().slice(0, 10)}.json`); note.textContent = 'Backup saved.'; };
    const rem = study.settings.reminder; const remOn = el('input', { type: 'checkbox', checked: rem.on ? true : null, 'aria-label': 'Daily study reminder' });
    const hour = el('select', { 'aria-label': 'Reminder time' }, Array.from({ length: 17 }, (_, i) => i + 6).map((h) => el('option', { value: String(h), selected: rem.hour === h ? true : null, text: new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }) })));
    const saveSettings = (patch) => { const s = migrateStudy(store.json(STUDY_KEY, null)); s.settings = { ...s.settings, ...patch, upd: Date.now() }; store.set(STUDY_KEY, JSON.stringify(s)); remindersChanged(); draw(); };
    remOn.addEventListener('change', () => saveSettings({ reminder: { on: remOn.checked, hour: Number(hour.value) } }));
    hour.addEventListener('change', () => saveSettings({ reminder: { on: remOn.checked, hour: Number(hour.value) } }));
    const orient = el('input', { type: 'date', value: study.settings.orientation, 'aria-label': 'Orientation date' }); orient.addEventListener('change', () => { if (orient.value) saveSettings({ orientation: orient.value }); });
    const typed = el('input', { type: 'text', placeholder: 'Type RESET', 'aria-label': 'Type RESET to confirm', autocomplete: 'off' });
    fill(root,
      el('section', { class: 'card law-set-card', 'aria-label': 'Appearance' }, el('h2', { text: 'Appearance' }),
        el('div', { class: 'segmented law-theme', role: 'radiogroup', 'aria-label': 'Theme' }, [['system', 'System'], ['light', 'Light'], ['dark', 'Dark'], ['custom', 'Custom']].map(([id, label]) => el('button', { type: 'button', role: 'radio', class: `seg${mode === id ? ' active' : ''}`, 'aria-checked': String(mode === id), text: label, onclick: () => setTheme(id === 'system' ? null : id === 'light' ? { bg: lightBg } : id === 'dark' ? { bg: darkBg } : { bg: picker.value }) }))),
        mode === 'custom' ? el('label', { class: 'field law-pick' }, el('span', { text: 'Background colour' }), picker) : null,
        el('p', { class: 'small muted', text: 'For all of Command (the same as Settings → Background). Text colours are worked out from the background so they always read clearly.' })),
      el('section', { class: 'card law-set-card', 'aria-label': 'Backup and restore' }, el('h2', { text: 'Backup and restore' }),
        el('p', { class: 'small muted', text: 'A JSON file of your applications and your study progress.' }),
        el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Export everything', onclick: exp({}, 'law-school') }), el('button', { type: 'button', class: 'btn', text: 'Tracker only', onclick: exp({ study: false }, 'law-school-tracker') }), el('button', { type: 'button', class: 'btn', text: 'Study only', onclick: exp({ tracker: false }, 'law-school-study') })),
        file, el('button', { type: 'button', class: 'btn', text: 'Import a backup…', onclick: () => file.click() }), note),
      el('section', { class: 'card law-set-card', 'aria-label': '1L Study' }, el('h2', { text: '1L Study' }),
        el('label', { class: 'field' }, el('span', { text: 'Orientation date (the countdown)' }), orient),
        el('label', { class: 'law-set-check' }, remOn, el('span', { text: ' Remind me to study each day (only on days I haven\'t yet)' })),
        el('label', { class: 'field' }, el('span', { text: 'At' }), hour),
        reminderSettings().on ? null : el('p', { class: 'small muted' }, 'Reminders are off for Command: turn them on in ', el('a', { href: '#/settings/reminders', text: 'Settings → Reminders' }), '.')),
      el('section', { class: 'card law-set-card', 'aria-label': 'Reset study progress' }, el('h2', { text: 'Reset study progress' }),
        el('p', { class: 'small', text: 'Clears XP, streak, flashcard progress, quizzes, briefs, drills, prep book notes, readiness ticks and badges. Your applications in Tracker aren\'t touched. Export first if you might want it back.' }),
        typed, el('button', { type: 'button', class: 'btn danger', text: 'Reset study progress', onclick: () => {
          if (typed.value.trim() !== 'RESET') { note.textContent = ''; typed.focus(); typed.setAttribute('aria-invalid', 'true'); return; }
          store.set(ASIDE, JSON.stringify({ at: Date.now(), study: store.json(STUDY_KEY, null) }));
          store.set(STUDY_KEY, JSON.stringify(resetStudy(migrateStudy(store.json(STUDY_KEY, null))))); remindersChanged(); typed.value = '';
          alert('Study progress reset.'); draw();
        } })));
  }
  draw();
  return () => {};
}
