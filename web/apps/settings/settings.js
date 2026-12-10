// Settings: app-wide preferences, kept on this phone. Edit Home Screen (the order of the apps, and which are
// hidden), the
// background color (a preset or any color; text, cards and borders follow it so everything stays
// readable, see web/theme.js), Storage (what's kept on the
// phone, how much room it takes, and clearing what can go), Diagnostics, and the way into Jobs.
// Route: #/settings (#/settings/storage and the like: that card opened).

import { WIDGETS, KEY as WIDGETS_KEY } from '../../lib/widgets-core.js';
import { appIcon } from '../../lib/icon.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { APPS, homeApps, HOME_ORDER_KEY, HOME_HIDDEN_KEY, HOME_CATS_KEY, isHidden } from '../index.js';
import { sortByUse, setSortByUse, usageList, resetUsage, timeText } from '../../lib/usage.js';
import { dockFavorites, dockChoices, setFavorite, dockIcon, dockTucked, setDockTucked } from '../../lib/dock.js';
import { snapshot, clearErrors, onDiag } from '../../lib/diag.js';
import { storageSettings } from '../../lib/storage-usage.js';
import { VERSION } from '../../version-now.js';
import { updateToLatest } from '../../lib/update.js';
import { dragHandle, sortable, moved } from '../../lib/drag-sort.js';

css(new URL('./settings.css', import.meta.url));

export function mount(host) {
  const theme = globalThis.ccTheme;
  const current = () => theme.load()?.bg ?? null;

  const swatch = (bg, name) => el('button', {
    type: 'button', class: 'st-swatch', 'aria-label': `Background ${name}`, title: name,
    onclick: () => { theme.save(bg ? { bg } : null); render(); },
  }, el('span', { class: 'st-chip', 'data-bg': bg ?? 'system' }), el('span', { class: 'st-name small', text: name }));

  const custom = el('input', { type: 'color', class: 'st-color', 'aria-label': 'Custom background color' });
  custom.addEventListener('input', () => { theme.save({ bg: custom.value }); render(); });
  const status = el('p', { class: 'small muted', 'aria-live': 'polite' });
  const grid = el('div', { class: 'st-grid' }, swatch(null, 'System'), ...theme.PRESETS.map((p) => swatch(p.bg, p.name)));

  function render() {
    const bg = current();
    for (const b of grid.children) {
      const chip = b.querySelector('.st-chip');
      const v = chip.dataset.bg;
      // Swatch colors go through the CSSOM: inline style attributes are blocked by the page's CSP.
      chip.style.background = v === 'system' ? 'linear-gradient(135deg, #f6f7f9 50%, #0f1115 50%)' : v;
      b.setAttribute('aria-pressed', String(v === (bg ?? 'system')));
    }
    custom.value = bg ?? (matchMedia('(prefers-color-scheme: dark)').matches ? '#0f1115' : '#f6f7f9');
    const preset = theme.PRESETS.find((p) => p.bg === bg);
    status.textContent = bg ? `Background: ${preset ? preset.name : bg.toUpperCase()}. Text and cards adjust to stay readable.` : 'Background: follows the phone\'s light or dark mode.';
  }


  // ---------- Edit Home Screen ----------
  const homeList = el('ol', { class: 'st-home', 'aria-label': 'Home screen order' });
  const homeNote = el('p', { class: 'small muted', 'aria-live': 'polite' });
  function drawHome() {
    const apps = homeApps(store.json(HOME_ORDER_KEY, null));
    // (Drag a row by its ☰ to move it; each app stays in its part of the home screen.)
    // (Each with a switch: shown on the home screen, or hidden there, still here to show again.)
    const hidden = store.json(HOME_HIDDEN_KEY, []);
    const setShown = (id, show) => {
      const now = Array.isArray(store.json(HOME_HIDDEN_KEY, [])) ? store.json(HOME_HIDDEN_KEY, []) : [];
      store.set(HOME_HIDDEN_KEY, JSON.stringify(show ? now.filter((x) => x !== id) : [...new Set([...now, id])]));
      drawHome();
      homeList.querySelector(`[data-id="${id}"] .st-home-show`)?.focus();
    };
    homeList.replaceChildren(...apps.map((a) => {
      const off = isHidden(a.id, hidden);
      return el('li', { class: `st-home-row${off ? ' st-home-hidden' : ''}`, 'data-id': a.id },
        appIcon(a, 'st-home-icon'),
        el('span', { class: 'st-home-text' }, el('strong', { class: 'st-home-name', text: a.name }), off ? el('span', { class: 'small muted', text: 'Hidden from the home screen' }) : null),
        el('button', { type: 'button', class: 'st-home-show', role: 'switch', 'aria-checked': String(!off), 'aria-label': `Show ${a.name} on the home screen`, onclick: () => setShown(a.id, off) }, el('span', { class: 'st-switch-knob', 'aria-hidden': 'true' })),
        dragHandle(a.name));
    }));
    homeNote.textContent = Array.isArray(hidden) && hidden.length ? `${hidden.length} hidden.` : '';
    sortable(homeList, (from, to) => {
      const ids = moved(homeApps(store.json(HOME_ORDER_KEY, null)).map((a) => a.id), from, to);
      store.set(HOME_ORDER_KEY, JSON.stringify(ids)); setSortByUse(false); drawUsage?.();
      drawHome();
    });
  }
  drawHome();

  // ---------- Diagnostics ----------
  // What's loaded on this phone (the face finders, the face-part maps, the upscaler), how long the last
  // face swap took, step by step, and anything that went wrong where the app carried on without it.
  const diagBody = el('div', { class: 'st-diag' });
  function drawDiag() {
    const d = snapshot();
    const when = (t) => new Date(t).toLocaleString();
    diagBody.replaceChildren(
      el('h3', { class: 'small', text: 'Loaded' }),
      d.models.length ? el('ul', { class: 'st-diag-list small' }, ...d.models.map((m) => el('li', { text: `${m.status === 'ready' ? '✅' : m.status === 'failed' ? '⚠️' : '⏳'} ${m.name}${m.ms != null ? `: ${m.ms} ms` : ''}${m.error ? ` (${m.error})` : ''}` })))
        : el('p', { class: 'small muted', text: 'Nothing yet: they load the first time they\'re needed (open the Photo Editor and remove a person, say).' }),
      el('h3', { class: 'small', text: 'How long it took' }),
      d.timings.length ? el('div', {}, ...d.timings.map((t) => el('div', { class: 'st-diag-timing' },
        el('p', { class: 'small', text: `${t.what} (${when(t.at)}): ${Object.values(t.steps).reduce((a, b) => a + b, 0)} ms` }),
        el('ul', { class: 'st-diag-list small muted' }, ...Object.entries(t.steps).map(([k, v]) => el('li', { text: `${k}: ${v} ms` }))))))
        : el('p', { class: 'small muted', text: 'Nothing timed yet (a face swap is).' }),
      el('h3', { class: 'small', text: 'Problems' }),
      d.errors.length ? el('ul', { class: 'st-diag-list small' }, ...d.errors.slice().reverse().map((e) => el('li', { text: `${when(e.at)}: ${e.where}: ${e.message}` })))
        : el('p', { class: 'small muted', text: 'None.' }),
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'btn', text: 'Copy report', onclick: async (ev) => { const b = ev.currentTarget; try { await navigator.clipboard.writeText(JSON.stringify({ app: location.href.split('#')[0], ua: navigator.userAgent, ...snapshot() }, null, 2)); b.textContent = 'Copied'; } catch { b.textContent = 'Couldn\'t copy'; } } }),
        d.errors.length ? el('button', { type: 'button', class: 'btn', text: 'Clear problems', onclick: () => clearErrors() }) : null));
  }
  drawDiag();
  const stop = onDiag(drawDiag);
  // (Stop listening once Settings is closed.)
  const gone = new MutationObserver(() => { if (!host.isConnected || !host.contains(diagBody)) { stop(); gone.disconnect(); } });
  gone.observe(document.body, { childList: true, subtree: true });

  // ---------- Update to the latest version ----------
  // Asks for the newest version now (instead of waiting for the app to notice by itself); when there is
  // one, it's put in and the app reloads on it. Nothing on the phone (notes, edits, settings) is lost.
  const updNote = el('p', { class: 'small muted', 'aria-live': 'polite', text: `This is v${VERSION}.` });
  const updBtn = el('button', { type: 'button', class: 'btn primary block', text: 'Update to Latest Version' });
  updBtn.addEventListener('click', async () => {
    updBtn.disabled = true;
    await updateToLatest((t) => { updNote.textContent = t; });
    updBtn.disabled = false;
  });

  // 🔔 Reminders: Garage maintenance coming due, Law School deadlines, the Clock timer (lib/reminders.js).
  function remindersBody() {
    const box = el('div', { class: 'st-rem' });
    const draw = async () => {
      const r = await import('../../lib/reminders.js'); const s = r.settings();
      const perm = globalThis.Notification ? Notification.permission : 'unsupported';
      const note = el('p', { class: 'small muted', 'aria-live': 'polite' });
      const sw = (key, label) => { const c = el('input', { type: 'checkbox', checked: s[key] ? true : null, 'aria-label': label }); c.addEventListener('change', () => { r.setSettings({ [key]: c.checked }); }); return el('label', { class: 'switch-row' }, c, el('span', { text: label })); };
      const ahead = el('select', { 'aria-label': 'Remind me before a deadline' }, [0, 1, 3, 7, 14].map((d) => el('option', { value: String(d), text: d ? `${d} day${d > 1 ? 's' : ''} before` : 'Only on the day', selected: Number(s.ahead) === d ? true : null })));
      ahead.addEventListener('change', () => r.setSettings({ ahead: Number(ahead.value) }));
      box.replaceChildren(
        el('p', { class: 'small muted', text: 'From the apps themselves, nothing sent anywhere: Garage maintenance coming due (or overdue), deadlines you add to a school in Law School, the Clock timer when it\'s done, a parking meter running out (10 minutes before, and when it does), plants due for water (that morning), bills coming due and free trials ending, and warranties ending (a month and a week ahead). Shown when Command opens or comes back, right on time while it\'s open, and now and then in the background on Android with the app installed. Without notifications, they\'re listed on the home screen.' }),
        s.on
          ? el('div', { class: 'row wrap' }, el('span', { class: 'badge ok', text: perm === 'granted' ? '🔔 On: notifications' : '🔔 On: on the home screen' }), el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Turn off', onclick: async () => { await r.turnOff(); draw(); } }),
            el('button', { type: 'button', class: 'btn small-btn', text: 'Send a test', onclick: async () => { const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => null); if (perm === 'granted' && reg?.showNotification) { await reg.showNotification('🔔 Command', { body: 'Reminders work on this device.', tag: 'test', icon: 'icons/icon-192.png' }); note.textContent = 'Sent.'; } else note.textContent = perm === 'denied' ? 'Notifications are blocked for this site: allow them in your browser\'s or phone\'s settings.' : 'Notifications aren\'t on here: reminders show on the home screen.'; } }))
          : el('button', { type: 'button', class: 'btn primary', text: '🔔 Turn on reminders', onclick: async () => { const p2 = await r.turnOn(); note.textContent = p2 === 'granted' ? 'On.' : 'On: shown on the home screen (notifications not allowed).'; draw(); } }),
        sw('garage', '🚗 Garage maintenance'), sw('lawschool', '⚖️ Law School deadlines'), sw('clock', '⏲️ Clock timer'), sw('parking', '🅿️ Parking meter'), sw('plants', '🪴 Plants to water'), sw('bills', '🧾 Bills due and free trials ending'), sw('inventory', '📦 Warranties ending'),
        el('label', { class: 'field' }, el('span', { text: 'Deadlines: remind me' }), ahead),
        note);
    };
    draw(); return box;
  }

  // 🎙️ Voice: the setup phrases the assistant needs before it listens (lib/voice-profile.js): said once, kept on this
  // device encrypted; your voiceprint, each phrase's pattern, and what the speech model mishears for you.
  function voiceBody() {
    const box = el('div', { class: 'st-voice' });
    const draw = async () => {
      const vp = await import('../../lib/voice-profile.js'); const p = await vp.profile();
      const only = el('input', { type: 'checkbox', checked: vp.onlyMe() ? true : null, 'aria-label': 'Answer only my voice' }); only.addEventListener('change', () => vp.setOnlyMe(only.checked));
      box.replaceChildren(
        el('p', { class: 'small muted', text: 'Before the assistant listens, say a few phrases once. They\'re kept on this device only, encrypted, and never sent anywhere: from them it learns your voice, how you say its commands, and the words the speech model mishears for you.' }),
        p ? el('div', { class: 'st-voice-done' }, el('span', { class: 'badge ok', text: `✓ Set up · ${p.phrases.length} phrases · ${new Date(p.at).toLocaleDateString()}` }),
              Object.keys(p.fixes ?? {}).length ? el('p', { class: 'small muted', text: `Mishearings it puts right: ${Object.entries(p.fixes).slice(0, 6).map(([h, m]) => `"${h}" → "${m}"`).join(', ')}` }) : null,
              el('label', { class: 'switch-row' }, only, el('span', { text: 'Answer only my voice' })),
              el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn small-btn', text: 'Redo the setup', onclick: () => setup(vp) }), el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Delete my voice data', onclick: async () => { if (!confirm('Delete your voice setup? The assistant will ask for it again before listening.')) return; await vp.forget(); draw(); } })))
          : el('button', { type: 'button', class: 'btn primary', text: '🎙️ Set up my voice', onclick: () => setup(vp) }));
    };
    async function setup(vp) {
      const sp = await import('../../lib/assistant-speech.js');
      const got = new Array(vp.PHRASES.length).fill(null); const note = el('p', { class: 'small', role: 'status', 'aria-live': 'polite' });
      const list = el('ol', { class: 'st-voice-list' });
      const save = el('button', { type: 'button', class: 'btn primary', text: 'Save my voice', disabled: true, onclick: async () => { save.disabled = true; note.textContent = 'Saving (encrypted)…'; await vp.save(got); note.textContent = 'Saved.'; draw(); } });
      let ready = false;
      const row = (text, i) => {
        const state = el('span', { class: 'small muted', text: 'Not yet' }); const btn = el('button', { type: 'button', class: 'btn small-btn', text: '🎙️ Say it', 'aria-label': `Say: ${text}` });
        btn.addEventListener('click', async () => {
          try {
            if (!ready) {
              if (!(await sp.deviceReady()) && !confirm(`The speech model (${sp.MODEL_SIZE}) is downloaded once to hear you on this device. Download it?`)) return;
              note.textContent = 'Getting the speech model ready…'; await sp.loadDevice(true, (f) => { note.textContent = `Getting the speech model ready… ${Math.round(f * 100)}%`; }); ready = true;
            }
            for (const b of list.querySelectorAll('button')) b.disabled = true; btn.textContent = '● Listening…'; note.textContent = `Say: "${text}"`;
            const audio = await sp.record({}).done; btn.textContent = '…';
            if (audio.length < 16000 * 0.4) { note.textContent = 'Didn\'t hear that: try again, a little closer.'; return; }
            const heard = await sp.hear(new Float32Array(audio)); got[i] = vp.take(text, audio, heard);
            state.textContent = `✓ Heard "${heard || '…'}"`; state.classList.remove('muted'); note.textContent = '';
          } catch (e) { note.textContent = /Permission|NotAllowed/i.test(e.message) ? 'The microphone isn\'t allowed for this site.' : `Couldn't record (${e.message}).`; }
          finally { for (const b of list.querySelectorAll('button')) b.disabled = false; btn.textContent = got[i] ? '🎙️ Again' : '🎙️ Say it'; save.disabled = got.some((g) => !g); }
        });
        return el('li', { class: 'st-voice-row' }, el('strong', { text: `“${text}”` }), state, btn);
      };
      list.replaceChildren(...vp.PHRASES.map(row));
      box.replaceChildren(el('p', { class: 'small', text: 'Tap 🎙️ beside each phrase and say it in your normal voice; it stops by itself when you do.' }), list, note, el('div', { class: 'row' }, save, el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: () => draw() })));
    }
    draw(); return box;
  }

  // Every card after App version: folded until tapped, in the order you set (drag one by its ☰), kept on
  // this phone. App version stays first and open.
  const ORDER_KEY = 'cc.settings.order';
  // (📊 Most used first, or your own order; what's been counted; Reset: lib/usage.js.)
  const usageBox = el('div', { class: 'st-usage' });
  const drawUsage = () => {
    const on = sortByUse(); const list = usageList(); const name = (id) => APPS.find((a) => a.id === id);
    fill(usageBox,
      el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Home screen order' }, [[true, '📊 Most used first'], [false, '✋ My order']].map(([v, t]) => el('button', { type: 'button', role: 'radio', class: `seg${on === v ? ' active' : ''}`, 'aria-checked': String(on === v), text: t, onclick: () => { setSortByUse(v); drawUsage(); } }))),
      el('p', { class: 'small muted', text: on ? 'Each category puts the apps you open most, and spend the most time in, first. An open counts after 5 seconds in the app; time counts only while it\'s on screen and you\'re using it (not idle for 90 seconds, not in the background). Counted on this phone only. Dragging an app into place switches to your own order.' : 'Your own order, as dragged below (or on the home screen).' }),
      list.length ? el('ol', { class: 'st-usage-list', 'aria-label': 'Most used apps' }, list.slice(0, 10).map((u) => el('li', {}, el('span', { class: 'st-dock-name' }, appIcon(u.id, 'st-mini-icon'), name(u.id)?.name ?? u.id), el('span', { class: 'small muted', text: `${u.opens} open${u.opens === 1 ? '' : 's'}${u.ms ? ` · ${timeText(u.ms)}` : ''}` })))) : el('p', { class: 'small muted', text: 'Nothing counted yet.' }),
      list.length ? el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Reset what\'s been counted', onclick: () => { if (!confirm('Forget how much each app has been used?')) return; resetUsage(); drawUsage(); } }) : null);
  };
  drawUsage();
  const homeBody = el('div', {},
    usageBox,
    el('p', { class: 'small muted', text: 'The order of the apps on the home screen (drag ☰), and which show there (the switch). Saved on this phone only.' }),
    homeList, homeNote,
    el('label', { class: 'st-check' }, (() => { const c = el('input', { type: 'checkbox', checked: store.get('cc.home.badges.off') !== '1' ? true : null, 'aria-label': 'Badges on app icons' }); c.addEventListener('change', () => store.set('cc.home.badges.off', c.checked ? '0' : '1')); return c; })(), ' Badges on app icons (bills due, plants to water, unread mail…)'),
    el('label', { class: 'st-check' }, (() => { const c = el('input', { type: 'checkbox', checked: store.get('cc.ui.emoji') !== 'on' ? true : null, 'aria-label': 'Line icons instead of emojis' }); c.addEventListener('change', () => { store.set('cc.ui.emoji', c.checked ? 'off' : 'on'); location.reload(); }); return c; })(), ' Line icons instead of emojis on buttons, tabs and headings (reloads)'),
    el('fieldset', { class: 'st-widgets' }, el('legend', { class: 'small', text: 'Widgets on Home (each shows only when it has something)' }), WIDGETS.map(([id, name]) => el('label', { class: 'st-check' }, (() => { const off = () => store.json(WIDGETS_KEY, null)?.off ?? []; const c = el('input', { type: 'checkbox', checked: off().includes(id) ? null : true, 'aria-label': `Widget: ${name}` }); c.addEventListener('change', () => { const now = off().filter((x) => x !== id); store.set(WIDGETS_KEY, JSON.stringify({ off: c.checked ? now : [...now, id] })); }); return c; })(), ` ${name}`))),
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn', text: 'Reset to default order', onclick: () => { try { localStorage.removeItem(HOME_ORDER_KEY); localStorage.removeItem(HOME_CATS_KEY); localStorage.removeItem('cc.home.folders'); } catch { /* private mode */ } drawHome(); } }), el('button', { type: 'button', class: 'btn', text: 'Show all', onclick: () => { try { localStorage.removeItem(HOME_HIDDEN_KEY); } catch { /* private mode */ } drawHome(); } })));
  const bgBody = el('div', {},
    el('p', { class: 'small muted', text: 'Used across the whole app. Saved on this phone only.' }),
    grid,
    el('label', { class: 'st-custom' }, 'Custom color', custom),
    status,
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn', text: 'Reset to default', onclick: () => { theme.save(null); render(); } })));
  const inner = (section) => { section.classList.remove('card'); section.classList.add('st-inner'); return section; };
  const diagSection = el('div', {},
    el('p', { class: 'small muted', text: 'What\'s loaded, how long things took, and anything that went wrong. Kept on this phone only; Copy report to share it.' }),
    diagBody);
  const jobsLink = () => el('a', { class: 'st-link st-link-inner', href: '#/jobs' },
    el('span', { class: 'app-icon st-home-icon tint-slate', 'aria-hidden': 'true', text: '⏱' }),
    el('span', { class: 'st-link-text' }, el('strong', { text: 'Jobs' }), el('span', { class: 'small muted', text: 'Background runs, push notifications and their setup' })),
    el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
  // ---------- Suggest Improvements ----------
  // Notes for future updates, written any time (offline too), kept on this phone; Copy all gives them as text.
  const sugBox = el('textarea', { class: 'st-sug-text', rows: '3', placeholder: 'What would make the app better?', 'aria-label': 'Suggestion' });
  const sugList = el('ul', { class: 'st-sug-list' });
  const sugNote = el('p', { class: 'small muted', 'aria-live': 'polite' });
  async function copySuggestions() {
    const S = await import('../../lib/suggestions.js');
    try { await navigator.clipboard.writeText(S.toMarkdown()); sugNote.textContent = 'Copied: all of them, as text.'; } catch { sugNote.textContent = 'Couldn\'t copy here.'; }
  }
  async function drawSuggestions() {
    const S = await import('../../lib/suggestions.js');
    const items = S.list();
    sugList.replaceChildren(...[...items].reverse().map((q) => el('li', { class: 'st-sug-row' },
      el('span', { class: 'st-sug-body' }, el('span', { text: q.text }), el('span', { class: 'small muted', text: `${new Date(q.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}` })),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete suggestion: ${q.text.slice(0, 40)}`, text: '✕', onclick: async () => { S.remove(q.id); await drawSuggestions(); } }))));
    if (!items.length) sugList.replaceChildren(el('li', { class: 'small muted', text: 'None yet.' }));
  }
  const sugBody = el('div', {},
    el('p', { class: 'small muted', text: 'Ideas and fixes for future updates. Saved on this phone (works offline); Copy all puts the list on the clipboard as text, for the next time the app is worked on.' }),
    sugBox,
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn primary', text: 'Save suggestion', onclick: async () => { const text = sugBox.value; if (!text.trim()) return; sugBox.value = ''; const S = await import('../../lib/suggestions.js'); S.add(text); await drawSuggestions(); } }), el('button', { type: 'button', class: 'btn', text: '📋 Copy all', onclick: copySuggestions })),
    sugNote, sugList);
  drawSuggestions();

  // (Dock: its four Favorites, each a choice of app; the same as holding one down in the Dock.)
  const dockBody = el('div', {});
  function drawDock() {
    const fav = dockFavorites(APPS, undefined, 8); const choices = dockChoices(APPS);
    const slot = (i, label) => {
      const sel = el('select', { class: 'st-dock-sel', 'aria-label': label }, choices.map((a) => el('option', { value: a.id, text: a.name })));
      sel.value = fav[i] ?? '';
      sel.addEventListener('change', () => { setFavorite(APPS, i, sel.value); window.dispatchEvent(new Event('cc-dock')); drawDock(); });
      const a = APPS.find((x) => x.id === fav[i]);
      return el('label', { class: 'st-dock-slot' }, a ? dockIcon(a) : null, el('span', { class: 'small', text: label }), sel);
    };
    dockBody.replaceChildren(
      el('p', { class: 'small muted', text: 'The bar along the bottom: Home in the middle, and your four Favorites, two each side, one tap away. You can also hold one down in the Dock to change it.' }),
      el('div', { class: 'st-dock' }, slot(0, 'Left 1'), slot(1, 'Left 2'), slot(2, 'Right 1'), slot(3, 'Right 2')),
      el('h3', { class: 'small st-dock-h', text: 'On a computer, two more each side' }),
      el('div', { class: 'st-dock' }, slot(4, 'Far left 1'), slot(5, 'Far left 2'), slot(6, 'Far right 1'), slot(7, 'Far right 2')),
      el('h3', { class: 'small st-dock-h', text: 'Show the Dock in…' }),
      el('p', { class: 'small muted', text: 'Tucked away, it\'s a small Command logo at the bottom left: tap it to open the Dock, and again to close it (each app remembers).' }),
      el('div', { class: 'st-dock-modes' }, [{ id: '', name: 'Home screen', icon: '🏠' }, ...APPS.filter((a) => a.load && a.id !== 'jobs')].map((a) => {
        const sel = el('select', { 'aria-label': `Dock in ${a.name}` }, el('option', { value: 'shown', text: 'Shown' }), el('option', { value: 'tucked', text: 'Tucked away' }));
        sel.value = dockTucked(a.id) ? 'tucked' : 'shown';
        sel.addEventListener('change', () => { setDockTucked(a.id, sel.value === 'tucked'); window.dispatchEvent(new Event('cc-dock')); });
        return el('label', { class: 'st-dock-mode' }, el('span', { class: 'st-dock-name' }, appIcon(a, 'st-mini-icon'), a.name), sel);
      })));
  }
  drawDock();
  const onDock = () => { if (!host.isConnected) { window.removeEventListener('cc-dock', onDock); window.removeEventListener('cc-dock-mode', onDock); return; } drawDock(); };
  window.addEventListener('cc-dock', onDock); window.addEventListener('cc-dock-mode', onDock);

  const SECTIONS = [
    { id: 'home', title: 'Edit Home Screen', body: () => homeBody },
    { id: 'dock', title: 'Dock', body: () => dockBody },
    { id: 'background', title: 'Background', body: () => bgBody },
    { id: 'storage', title: 'Storage', body: () => inner(storageSettings()) },
    { id: 'reminders', title: 'Reminders', body: () => remindersBody() },
    { id: 'voice', title: 'Voice', body: () => voiceBody() },
    { id: 'diagnostics', title: 'Diagnostics', body: () => diagSection },
    { id: 'suggest', title: 'Suggest Improvements', body: () => sugBody },
    { id: 'jobs', title: 'Jobs', link: true },
  ];
  // (#/settings/<card>, from a link elsewhere: that card opened.)
  const built = new Map(); const openNow = new Set([(location.hash || '').split('/')[2] ?? ''].filter(Boolean));
  const orderNow = () => { const saved = store.json(ORDER_KEY, null); const ids = SECTIONS.map((q) => q.id); const o = Array.isArray(saved) ? saved.filter((id) => ids.includes(id)) : []; return [...o, ...ids.filter((id) => !o.includes(id))]; };
  const list = el('div', { class: 'st-sections' });
  function drawSections() {
    // (Which are open, as they are now: a card opened a moment ago may not have said so yet.)
    for (const d of list.querySelectorAll('details.st-fold[data-id]')) { if (d.open) openNow.add(d.dataset.id); else openNow.delete(d.dataset.id); }
    const order = orderNow();
    list.replaceChildren(...order.map((id) => {
      const q = SECTIONS.find((x) => x.id === id);
      if (q.link) return el('div', { class: 'card st-fold st-linkcard', 'data-id': id }, jobsLink(), dragHandle(q.title));
      // (Each card's contents built once and moved, not rebuilt: what's typed in it stays.)
      if (!built.has(id)) built.set(id, q.body());
      const d = el('details', { class: 'card st-fold', 'data-id': id, open: openNow.has(id) ? true : null },
        el('summary', {}, el('h2', { text: q.title }), dragHandle(q.title)), built.get(id));
      d.addEventListener('toggle', () => { if (d.open) openNow.add(id); else openNow.delete(id); });
      return d;
    }));
    sortable(list, (from, to) => { store.set(ORDER_KEY, JSON.stringify(moved(orderNow(), from, to))); drawSections(); });
  }
  drawSections();

  host.append(el('div', { class: 'st' },
    el('section', { class: 'card' },
      el('h2', { text: 'App version' }),
      updBtn, updNote),
    list));
  const linked = list.querySelector('details[open]');
  if (linked) requestAnimationFrame(() => linked.scrollIntoView({ block: 'start' }));
  render();
}
