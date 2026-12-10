// Language (Productivity): 🔁 Translate between English, Spanish and Romanian on this device (each direction's model
// downloaded once, after asking; then it works offline and nothing you translate leaves the phone), and 📚 Learn any
// of the three from either of the others: topics of words and phrases, practice (choose the meaning, choose the word,
// type it, hear it), spaced review, your own saved words, grammar notes, and your progress. language-core.js has the
// rules; language-course.js the words.
import { takeIntent } from '../../lib/intents.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { LANGS, langName, voiceLang, MODELS, MODEL_MB, route, sentences, check, review, dueCards, learned, streak, choicesFor, xpFor, sessionBonus, levelOf, GOALS, goalStreak, useFreezes, weeksOf, BADGES } from './language-core.js';
import { record } from '../../lib/activity-mod.js';
import { TOPICS, CARDS, NOTES, show } from './language-course.js';

css(new URL('./language.css', import.meta.url));
export const KEY = 'cc.language'; const HISTORY = 'cc.language.history';
const today = () => new Date().toLocaleDateString('en-CA');

// ---- the translator's worker (one, kept while the app's open) ----
let worker = null; let seq = 0; const waiting = new Map();
function ask(msg, onProgress) {
  worker ??= (() => { const w = new Worker(new URL('./translate-worker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { const p = waiting.get(e.data.id); if (!p) return; if (e.data.type === 'progress') { p.onProgress?.(e.data); return; } waiting.delete(e.data.id); if (e.data.type === 'error') p.reject(new Error(e.data.error)); else p.resolve(e.data); }; return w; })();
  const id = ++seq; return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject, onProgress }); worker.postMessage({ id, ...msg }); });
}
/** Whether a model's files are on this device (the browser's cache, where Transformers.js keeps them). */
async function onDevice(model) { try { const c = await caches.open('transformers-cache'); const keys = await c.keys(); return keys.some((r) => r.url.includes(`/${model}/resolve/`) && /encoder_model/.test(r.url)) && keys.some((r) => r.url.includes(`/${model}/resolve/`) && /decoder_model/.test(r.url)); } catch { return false; } }
async function removeModel(model) { try { const c = await caches.open('transformers-cache'); for (const r of await c.keys()) if (r.url.includes(`/${model}/resolve/`)) await c.delete(r); } catch { /* none */ } }

/** Say something in a language, with this device's voice for it (if it has one). → whether it could. */
function say(text, lang) {
  try { const s = globalThis.speechSynthesis; if (!s) return false; const v = s.getVoices().find((x) => x.lang?.toLowerCase().startsWith(lang)); if (!v) return false; s.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang || voiceLang(lang); u.rate = 0.9; s.speak(u); return true; } catch { return false; }
}
const hasVoice = (lang) => { try { return !!globalThis.speechSynthesis?.getVoices().some((x) => x.lang?.toLowerCase().startsWith(lang)); } catch { return false; } };

export function mount(host) {
  const st = { from: 'en', to: 'es', speak: 'en', learn: 'es', srs: {}, days: [], words: [], xp: 0, log: {}, goal: 50, freezes: 0, frozen: [], perfect: 0, badges: [], ...(store.json(KEY, null) ?? {}) };
  const save = () => store.set(KEY, JSON.stringify(st));
  // (Missed days since the goal streak's last day: covered by streak freezes when there are enough.)
  { const f = useFreezes(st); if (f.used.length) { st.freezes = f.freezes; st.frozen = f.frozen; save(); } }
  const dayLog = () => (st.log[today()] ??= { xp: 0, answers: 0, right: 0, sessions: 0 });
  const stats = () => ({ total: st.xp, best: Math.max(0, ...Object.values(st.log).map((d) => d.xp || 0)), goalStreak: goalStreak(st.log, st.goal, st.frozen), dayStreak: streak(st.days), learned: Object.values(st.srs).filter(learned).length, perfect: st.perfect, days: st.days.length, words: st.words.length });
  /** XP earned: the total, today's log, the activity log (for Game of Life), the daily goal (and a freeze each 7 days of it), new badges. → notes to show. */
  function gain(n) {
    const notes = []; const before = levelOf(st.xp).level; const d = dayLog(); const had = d.xp;
    if (n > 0) { st.xp += n; d.xp += n; record('language:xp', n); }
    if (n > 0 && had < st.goal && d.xp >= st.goal) { record('language:goal'); const g = goalStreak(st.log, st.goal, st.frozen); notes.push(`🎯 Daily goal reached! ${g} day${g === 1 ? '' : 's'} in a row.`); if (g % 7 === 0 && st.freezes < 2) { st.freezes++; notes.push('🧊 You earned a streak freeze.'); } }
    const after = levelOf(st.xp).level; if (after > before) notes.push(`⬆ Level ${after}!`);
    const s2 = stats(); for (const b of BADGES) if (!st.badges.includes(b.id) && b.test(s2)) { st.badges.push(b.id); notes.push(`${b.icon} New badge: ${b.name}`); }
    return notes;
  }
  let tab = takeIntent('language')?.action === 'learn' ? 'learn' : 'translate'; let view = { name: 'home' }; let session = null; let alive = true;
  let input = ''; let output = ''; let modelsOpen = false; let busy = ''; let err = ''; const ready = new Map();
  const root = el('div', { class: 'lg' }); host.append(root);
  try { globalThis.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (alive) draw(); }); } catch { /* none */ }
  const pill = (code, on, onclick) => el('button', { type: 'button', class: `lg-pill${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick }, `${LANGS.find((l) => l[0] === code)[2]} ${langName(code)}`);

  // ---- 🔁 Translate ----
  async function refreshReady() { for (const m of Object.values(MODELS)) ready.set(m, await onDevice(m)); if (alive && tab === 'translate') draw(); }
  async function translate() {
    const text = input.trim(); if (!text || busy) return; err = '';
    const steps = route(st.from, st.to); const missing = steps.filter(([, , m]) => !ready.get(m));
    if (missing.length) { err = ''; draw(); return; }
    busy = 'Translating…'; draw();
    try {
      let lines = sentences(text, st.from);
      for (const [f, , m] of steps) { const r = await ask({ type: 'translate', model: m, lines }); lines = r.lines; if (f !== st.from) { /* (through English) */ } }
      output = lines.map((p) => p.join(' ')).join('\n'); record('language:translate');
      const h = store.json(HISTORY, []) ?? []; store.set(HISTORY, JSON.stringify([{ from: st.from, to: st.to, src: text.slice(0, 400), dst: output.slice(0, 400), at: Date.now() }, ...h.filter((x) => x.src !== text)].slice(0, 20)));
    } catch (e) { err = `Couldn't translate: ${e.message}`; }
    busy = ''; if (alive) draw();
  }
  async function download(model) {
    busy = `Downloading… 0%`; draw(); const files = new Map();
    try {
      await ask({ type: 'load', model, download: true }, (p) => { files.set(p.file, [p.loaded, p.total]); const [l, t] = [...files.values()].reduce((a, [x, y]) => [a[0] + (x || 0), a[1] + (y || 0)], [0, 0]); busy = `Downloading… ${t ? Math.round((l / t) * 100) : 0}%`; const n = root.querySelector('.lg-busy'); if (n) n.textContent = busy; });
      ready.set(model, true); busy = '';
    } catch (e) { busy = ''; err = navigator.onLine === false ? 'You\'re offline: the download needs a connection, once.' : `Couldn't download: ${e.message}`; }
    if (alive) draw();
  }
  function translateTab() {
    const steps = route(st.from, st.to); const missing = steps.filter(([, , m]) => !ready.get(m)); const through = steps.length > 1;
    const box = el('textarea', { class: 'lg-in', rows: 4, 'aria-label': `Text in ${langName(st.from)}`, placeholder: `Type in ${langName(st.from)}…` }); box.value = input;
    box.addEventListener('input', () => { input = box.value; });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); translate(); } });
    const history = store.json(HISTORY, []) ?? [];
    return [
      el('section', { class: 'card lg-tr' },
        el('div', { class: 'lg-pairs' }, el('div', { class: 'lg-pillrow', role: 'group', 'aria-label': 'From' }, LANGS.map(([c]) => pill(c, st.from === c, () => { if (c === st.to) st.to = st.from; st.from = c; save(); output = ''; draw(); }))),
          el('button', { type: 'button', class: 'icon-btn lg-swap', 'aria-label': 'Swap languages', text: '⇅', onclick: () => { [st.from, st.to] = [st.to, st.from]; if (output) { input = output; output = ''; } save(); draw(); } }),
          el('div', { class: 'lg-pillrow', role: 'group', 'aria-label': 'To' }, LANGS.map(([c]) => pill(c, st.to === c, () => { if (c === st.from) st.from = st.to; st.to = c; save(); output = ''; draw(); })))),
        box,
        missing.length ? el('div', { class: 'lg-need' }, el('p', { text: `To translate ${langName(st.from)} → ${langName(st.to)} offline, this phone needs ${missing.length === 1 ? 'its model' : 'two models'} (about ${MODEL_MB * missing.length} MB, downloaded once from Hugging Face, then kept here).${through ? ' Spanish ↔ Romanian goes through English.' : ''} What you translate never leaves the phone.` }),
          missing.map(([f, t, m]) => el('button', { type: 'button', class: 'btn primary', disabled: !!busy, text: `⬇ Download ${langName(f)} → ${langName(t)} (${MODEL_MB} MB)`, onclick: () => download(m) })))
          : el('button', { type: 'button', class: 'btn primary', disabled: !!busy, text: '🔁 Translate', onclick: translate }),
        busy ? el('p', { class: 'small lg-busy', role: 'status', text: busy }) : null,
        err ? el('p', { class: 'small warn-text', role: 'alert', text: err }) : null,
        output ? el('div', { class: 'lg-out', 'aria-label': `In ${langName(st.to)}` }, el('p', { class: 'lg-outtext', text: output }),
          el('div', { class: 'row wrap' },
            hasVoice(st.to) ? el('button', { type: 'button', class: 'btn small-btn', text: '🔊 Hear it', onclick: () => say(output, st.to) }) : null,
            el('button', { type: 'button', class: 'btn small-btn', text: '📋 Copy', onclick: async () => { try { await navigator.clipboard.writeText(output); } catch { /* not allowed */ } } }),
            input.trim().split(/\s+/).length <= 6 ? el('button', { type: 'button', class: 'btn small-btn', text: '⭐ Save to learn', onclick: () => { st.words = [{ id: `w${Date.now().toString(36)}`, from: st.from, to: st.to, src: input.trim(), dst: output, at: Date.now() }, ...st.words.filter((w) => !(w.src === input.trim() && w.to === st.to))].slice(0, 300); save(); err = ''; busy = ''; draw(); root.querySelector('.lg-saved')?.removeAttribute('hidden'); } }) : null),
          el('p', { class: 'small lg-saved', hidden: !st.words.some((w) => w.src === input.trim() && w.to === st.to), text: '⭐ Saved: practise it in Learn → My words.' })) : null,
        steps.length && !missing.length ? el('p', { class: 'small muted', text: `✓ Offline: ${langName(st.from)} → ${langName(st.to)} runs on this phone${through ? ' (through English)' : ''}.` }) : null),
      history.length ? el('section', { class: 'card', 'aria-label': 'Recent translations' }, el('h3', { text: 'Recent' }), el('ul', { class: 'lg-hist' }, history.slice(0, 8).map((h) => el('li', {}, el('button', { type: 'button', onclick: () => { st.from = h.from; st.to = h.to; input = h.src; output = h.dst; save(); draw(); } }, el('span', { class: 'small muted', text: `${langName(h.from)} → ${langName(h.to)}` }), el('span', { text: h.src }), el('strong', { text: h.dst }))))),
        el('button', { type: 'button', class: 'linkish small', text: 'Clear recent', onclick: () => { store.set(HISTORY, '[]'); draw(); } })) : null,
      el('details', { class: 'card lg-models', open: modelsOpen ? true : null, ontoggle: (e) => { modelsOpen = e.currentTarget.open; } }, el('summary', { text: '⬇ Offline languages on this phone' }),
        el('ul', {}, Object.entries(MODELS).map(([pair, m]) => { const [f, t] = pair.split('-'); return el('li', {}, el('span', { text: `${langName(f)} → ${langName(t)}` }), ready.get(m) ? el('span', { class: 'small', text: `✓ ${MODEL_MB} MB` }) : el('span', { class: 'small muted', text: 'Not downloaded' }),
          ready.get(m) ? el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Remove', onclick: async () => { await removeModel(m); ready.set(m, false); draw(); } }) : el('button', { type: 'button', class: 'btn small-btn', disabled: !!busy, text: 'Download', onclick: () => download(m) })); })),
        el('p', { class: 'small muted', text: 'Opus-MT translation models (Helsinki-NLP), run in the browser. Romanian → English uses the Romance-languages model.' })),
    ];
  }

  // ---- 📚 Learn ----
  const cardKey = (c) => `${st.learn}:${c.key}`;
  const progressOf = (topic) => { const cs = CARDS.filter((c) => c.topic === topic); return { total: cs.length, learned: cs.filter((c) => learned(st.srs[cardKey(c)])).length }; };
  const practised = () => { if (!st.days.includes(today())) { st.days = [...st.days, today()].slice(-400); } };
  function startSession(cards, title) {
    const voice = hasVoice(st.learn); const kinds = ['meaning', 'word', 'type', ...(voice ? ['listen'] : [])];
    const qs = cards.slice(0, 10).map((c, i) => ({ card: c, kind: kinds[i % kinds.length] }));
    session = { title, qs, i: 0, right: 0, answered: null, combo: 0, xp: 0, review: title === 'Review', notes: [] }; view = { name: 'session' }; draw();
  }
  function answer(result, given = '') {
    const q = session.qs[session.i]; if (session.answered) return; const ok = result !== 'wrong';
    st.srs[cardKey(q.card)] = review(st.srs[cardKey(q.card)], ok); practised();
    const xp = xpFor({ kind: q.kind, result, combo: session.combo, streakDays: streak(st.days) }); session.combo = ok ? session.combo + 1 : 0;
    const d = dayLog(); d.answers++; if (ok) d.right++;
    const notes = gain(xp); session.notes.push(...notes); session.xp += xp; save();
    session.answered = { ok, given, xp, combo: session.combo, notes }; if (ok) session.right++; draw();
  }
  function finish() {
    const bonus = sessionBonus({ right: session.right, total: session.qs.length, review: session.review }); dayLog().sessions++;
    if (session.right === session.qs.length) st.perfect++; record('language:lesson');
    const notes = gain(bonus); save();
    view = { name: 'result', right: session.right, total: session.qs.length, title: session.title, xp: session.xp + bonus, bonus, notes: [...session.notes, ...notes] }; session = null;
  }
  function sessionView() {
    const q = session.qs[session.i]; const c = q.card; const known = show(c, st.speak); const target = show(c, st.learn); const a = session.answered;
    if (!q) return [];
    const pool = (lang) => CARDS.filter((x) => x.topic === c.topic).map((x) => show(x, lang));
    let body;
    if (q.kind === 'meaning' || q.kind === 'listen') {
      const opts = session.opts ??= choicesFor(known, pool(st.speak));
      body = [q.kind === 'listen' ? el('div', { class: 'lg-prompt' }, el('button', { type: 'button', class: 'btn primary lg-hear', text: '🔊 Hear it again', onclick: () => say(target, st.learn) }), el('p', { class: 'small muted', text: `What does it mean in ${langName(st.speak)}?` }))
        : el('div', { class: 'lg-prompt' }, el('p', { class: 'small muted', text: `What does this mean?` }), el('p', { class: 'lg-big', lang: st.learn, text: target })),
      el('div', { class: 'lg-choices' }, opts.map((o) => el('button', { type: 'button', class: `lg-choice${a ? (o === known ? ' right' : o === a.given ? ' wrong' : '') : ''}`, disabled: !!a, onclick: () => answer(o === known ? 'right' : 'wrong', o) }, o)))];
      if (q.kind === 'listen' && !a && !session.spoke) { session.spoke = true; setTimeout(() => say(target, st.learn), 200); }
    } else if (q.kind === 'word') {
      const opts = session.opts ??= choicesFor(target, pool(st.learn));
      body = [el('div', { class: 'lg-prompt' }, el('p', { class: 'small muted', text: `How do you say it in ${langName(st.learn)}?` }), el('p', { class: 'lg-big', text: known })),
        el('div', { class: 'lg-choices' }, opts.map((o) => el('button', { type: 'button', lang: st.learn, class: `lg-choice${a ? (o === target ? ' right' : o === a.given ? ' wrong' : '') : ''}`, disabled: !!a, onclick: () => answer(o === target ? 'right' : 'wrong', o) }, o)))];
    } else {
      const box = el('input', { type: 'text', class: 'lg-type', lang: st.learn, autocapitalize: 'none', autocomplete: 'off', spellcheck: false, 'aria-label': `In ${langName(st.learn)}`, placeholder: `In ${langName(st.learn)}…`, disabled: !!a });
      const go = () => { const r = check(box.value, c[st.learn]); session.accent = r === 'accent'; answer(r, box.value); };
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      body = [el('div', { class: 'lg-prompt' }, el('p', { class: 'small muted', text: `Type it in ${langName(st.learn)}` }), el('p', { class: 'lg-big', text: known })), el('div', { class: 'lg-typerow' }, box, el('button', { type: 'button', class: 'btn primary', text: 'Check', disabled: !!a, onclick: go })),
        el('div', { class: 'lg-letters' }, (st.learn === 'es' ? ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'] : st.learn === 'ro' ? ['ă', 'â', 'î', 'ș', 'ț'] : []).map((ch) => el('button', { type: 'button', class: 'lg-letter', text: ch, disabled: !!a, onclick: () => { box.value += ch; box.focus(); } })))];
      if (!a) requestAnimationFrame(() => root.querySelector('.lg-type')?.focus());
    }
    const done = session.i >= session.qs.length - 1;
    return [el('section', { class: 'card lg-session', 'aria-label': 'Practice' },
      el('div', { class: 'card-head' }, el('strong', { text: session.title }), el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Stop', onclick: () => { session = null; view = { name: 'home' }; draw(); } })),
      el('div', { class: 'lg-bar', 'aria-hidden': 'true' }, el('span', { style: { width: `${Math.round((session.i / session.qs.length) * 100)}%` } })),
      el('p', { class: 'small muted lg-sessxp', text: `${session.xp} XP this practice${session.combo >= 2 ? ` · 🔥 ${session.combo} in a row` : ''}` }),
      ...body,
      a ? el('div', { class: `lg-feedback ${a.ok ? 'ok' : 'no'}`, role: 'status' }, el('div', { class: 'lg-fbhead' }, el('strong', { text: a.ok ? (session.accent ? '✓ Right, but watch the accents' : '✓ Right!') : '✗ Not quite' }), a.xp ? el('span', { class: 'lg-xpgain', text: `+${a.xp} XP` }) : null, a.combo >= 2 ? el('span', { class: 'lg-combo', text: `🔥 ×${a.combo}` }) : null),
        a.notes.length ? el('div', { class: 'lg-notes' }, a.notes.map((n) => el('p', { class: 'lg-note-pop', text: n }))) : null,
        !a.ok && q.kind === 'type' && a.given.trim() ? el('p', { class: 'small muted', text: `You wrote: ${a.given.trim()}` }) : null,
        el('p', {}, el('span', { lang: st.learn, text: target }), ` = ${known}`), hasVoice(st.learn) ? el('button', { type: 'button', class: 'btn small-btn', text: '🔊', 'aria-label': 'Hear it', onclick: () => say(target, st.learn) }) : null,
        el('button', { type: 'button', class: 'btn primary', text: done ? 'Finish' : 'Next ›', onclick: () => { if (done) { finish(); } else { session.i++; session.answered = null; session.opts = null; session.spoke = false; session.accent = false; } draw(); } })) : null)];
  }
  function learnHome() {
    const due = dueCards(st.srs).filter((k) => k.startsWith(`${st.learn}:`)); const totalLearned = CARDS.filter((c) => learned(st.srs[cardKey(c)])).length;
    return [
      el('section', { class: 'card lg-pairsel' },
        el('h3', { text: 'I speak' }), el('div', { class: 'lg-pillrow' }, LANGS.map(([c]) => pill(c, st.speak === c, () => { if (c === st.learn) st.learn = st.speak; st.speak = c; save(); draw(); }))),
        el('h3', { text: 'I\'m learning' }), el('div', { class: 'lg-pillrow' }, LANGS.map(([c]) => pill(c, st.learn === c, () => { if (c === st.speak) st.speak = st.learn; st.learn = c; save(); draw(); })))),
      todayCard(),
      el('section', { class: 'card lg-stats', 'aria-label': 'Progress' },
        el('div', { class: 'lg-stat' }, el('strong', { text: `🔥 ${streak(st.days)}` }), el('span', { class: 'small muted', text: 'day streak' })),
        el('div', { class: 'lg-stat' }, el('strong', { text: `${totalLearned}/${CARDS.length}` }), el('span', { class: 'small muted', text: 'learned' })),
        el('div', { class: 'lg-stat' }, el('strong', { text: String(due.length) }), el('span', { class: 'small muted', text: 'to review' })),
        due.length ? el('button', { type: 'button', class: 'btn primary lg-review', text: `🔁 Review ${Math.min(10, due.length)}`, onclick: () => startSession(due.map((k) => CARDS.find((c) => cardKey(c) === k)).filter(Boolean), 'Review') }) : null),
      el('section', { class: 'card', 'aria-label': 'Topics' }, el('h2', { text: `${langName(st.learn)} topics` }),
        el('div', { class: 'lg-topics' }, TOPICS.map((t) => { const p = progressOf(t.id); return el('button', { type: 'button', class: 'lg-topic', 'aria-label': `${t.name}: ${p.learned} of ${p.total} learned`, onclick: () => { view = { name: 'topic', id: t.id }; draw(); } },
          el('span', { class: 'lg-ticon', 'aria-hidden': 'true', text: t.icon }), el('strong', { text: t.name }), el('span', { class: 'lg-tbar', 'aria-hidden': 'true' }, el('span', { style: { width: `${Math.round((p.learned / p.total) * 100)}%` } })), el('small', { class: 'muted', text: `${p.learned}/${p.total}` })); }))),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn', text: `⭐ My words (${st.words.filter((w) => w.to === st.learn || w.from === st.learn).length})`, onclick: () => { view = { name: 'mine' }; draw(); } }),
        el('button', { type: 'button', class: 'btn', text: `📖 ${langName(st.learn)} notes`, onclick: () => { view = { name: 'notes' }; draw(); } }),
        el('button', { type: 'button', class: 'btn', text: '📅 Daily tracker', onclick: () => { view = { name: 'tracker' }; draw(); } })),
      !hasVoice(st.learn) ? el('p', { class: 'small muted', text: `This device has no ${langName(st.learn)} voice, so listening practice is left out. Add one in your phone's settings (Accessibility → Spoken content → Voices) to hear words.` }) : null,
    ];
  }
  function todayCard() {
    const lv = levelOf(st.xp); const d = st.log[today()] ?? { xp: 0 }; const pct = Math.min(100, Math.round((d.xp / st.goal) * 100)); const g = goalStreak(st.log, st.goal, st.frozen);
    const ring = el('div', { class: `lg-ring${pct >= 100 ? ' done' : ''}`, role: 'img', 'aria-label': `Today ${d.xp} of ${st.goal} XP` }, el('strong', { text: pct >= 100 ? '✓' : String(d.xp) }), el('small', { text: `/${st.goal} XP` }));
    ring.style.setProperty('--p', `${pct * 3.6}deg`);
    return el('section', { class: 'card lg-today', 'aria-label': 'Today' }, ring,
      el('div', { class: 'lg-todayinfo' }, el('strong', { text: pct >= 100 ? 'Daily goal done 🎯' : `${st.goal - d.xp} XP to today's goal` }),
        el('span', { class: 'small muted', text: `🎯 ${g} day${g === 1 ? '' : 's'} goal streak${st.freezes ? ` · 🧊 ${st.freezes} freeze${st.freezes === 1 ? '' : 's'}` : ''}` }),
        el('div', { class: 'lg-goalline' }, el('span', { class: 'small', text: `Level ${lv.level}` }), el('span', { class: 'lg-tbar lg-lvbar', 'aria-label': `Level ${lv.level}: ${lv.into} of ${lv.need} XP` }, el('span', { style: { width: `${lv.pct}%` } })), el('span', { class: 'small muted', text: `${st.xp} XP` }))));
  }
  function trackerView() {
    const grid = weeksOf(Date.now(), 6); const pick = view.day ?? today(); const pd = st.log[pick]; const fz = new Set(st.frozen);
    const week = grid.at(-2).concat(grid.at(-1)).filter(Boolean).slice(-7); const maxW = Math.max(st.goal, ...week.map((k) => st.log[k]?.xp ?? 0));
    const all = Object.values(st.log); const answers = all.reduce((a, x) => a + (x.answers || 0), 0); const right = all.reduce((a, x) => a + (x.right || 0), 0);
    const s2 = stats(); const metDays = Object.values(st.log).filter((x) => x.xp >= st.goal).length;
    return [el('section', { class: 'card lg-tracker', 'aria-label': 'Daily tracker' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Topics', onclick: () => { view = { name: 'home' }; draw(); } }),
      el('h2', { text: '📅 Daily tracker' }),
      el('div', { class: 'lg-cal', role: 'grid', 'aria-label': 'XP each day, last six weeks' },
        ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => el('span', { class: 'lg-dow', 'aria-hidden': 'true', text: x })),
        grid.flat().map((k) => { if (!k) return el('span', { class: 'lg-day empty' }); const x = st.log[k]?.xp ?? 0; const lvl = x >= st.goal ? 4 : x >= st.goal * 0.6 ? 3 : x >= st.goal * 0.3 ? 2 : x > 0 ? 1 : 0;
          return el('button', { type: 'button', class: `lg-day l${lvl}${k === today() ? ' today' : ''}${k === pick ? ' sel' : ''}${fz.has(k) ? ' frozen' : ''}`, 'aria-label': `${k}: ${x} XP${fz.has(k) ? ', frozen' : ''}`, onclick: () => { view.day = k; draw(); } }, fz.has(k) ? '🧊' : x >= st.goal ? '✓' : String(Number(k.slice(8)))); })),
      el('div', { class: 'lg-daydetail', role: 'status' }, el('strong', { text: new Date(`${pick}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) }),
        pd ? el('span', { text: `${pd.xp} XP${pd.xp >= st.goal ? ' · 🎯 goal met' : ''} · ${pd.sessions} practice${pd.sessions === 1 ? '' : 's'} · ${pd.right}/${pd.answers} right` }) : el('span', { class: 'muted', text: fz.has(pick) ? '🧊 A streak freeze kept your streak.' : 'No practice.' })),
      el('h3', { text: 'Last 7 days' }),
      el('div', { class: 'lg-week', 'aria-hidden': 'true' }, week.map((k) => { const x = st.log[k]?.xp ?? 0; return el('div', { class: 'lg-wcol' }, el('small', { text: x ? String(x) : '' }), el('span', { class: `lg-wbar${x >= st.goal ? ' met' : ''}`, style: { height: `${Math.round((x / maxW) * 100)}%` } }), el('small', { class: 'muted', text: new Date(`${k}T12:00`).toLocaleDateString([], { weekday: 'narrow' }) })); })),
      el('div', { class: 'lg-stats lg-stats4' },
        el('div', { class: 'lg-stat' }, el('strong', { text: String(st.xp) }), el('span', { class: 'small muted', text: 'XP in all' })),
        el('div', { class: 'lg-stat' }, el('strong', { text: String(s2.best) }), el('span', { class: 'small muted', text: 'best day' })),
        el('div', { class: 'lg-stat' }, el('strong', { text: String(metDays) }), el('span', { class: 'small muted', text: 'goals met' })),
        el('div', { class: 'lg-stat' }, el('strong', { text: answers ? `${Math.round((right / answers) * 100)}%` : '–' }), el('span', { class: 'small muted', text: 'right' }))),
      el('h3', { text: 'Daily goal' }),
      el('div', { class: 'lg-goals', role: 'group', 'aria-label': 'Daily goal' }, GOALS.map(([n, name]) => el('button', { type: 'button', class: `lg-pill${st.goal === n ? ' on' : ''}`, 'aria-pressed': String(st.goal === n), onclick: () => { st.goal = n; save(); draw(); } }, `${name} · ${n} XP`))),
      el('p', { class: 'small muted', text: 'XP: choosing 10, listening 12, typing 15 (12 with a missing accent), +2 for each answer in a row right (up to +10), ×1.1 on a 3-day streak, ×1.25 on 7, ×1.5 on 30. A flawless practice +20, nine in ten +10, a review +5. Each 7 days in a row of your goal earns a 🧊 freeze (up to 2), which covers a missed day.' })),
      el('section', { class: 'card', 'aria-label': 'Badges' }, el('h3', { text: `🏅 Badges ${st.badges.length}/${BADGES.length}` }),
        el('div', { class: 'lg-badges' }, BADGES.map((b) => { const got = st.badges.includes(b.id); return el('div', { class: `lg-badge${got ? ' got' : ''}`, title: b.how }, el('span', { class: 'lg-bicon', text: got ? b.icon : '🔒' }), el('strong', { text: b.name }), el('small', { class: 'muted', text: b.how })); })))];
  }
  function topicView(id) {
    const t = TOPICS.find((x) => x.id === id); const cs = CARDS.filter((c) => c.topic === id); const voice = hasVoice(st.learn);
    const order = [...cs].sort((a, b) => (st.srs[cardKey(a)]?.box ?? 0) - (st.srs[cardKey(b)]?.box ?? 0));
    return [el('section', { class: 'card', 'aria-label': 'Topic' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Topics', onclick: () => { view = { name: 'home' }; draw(); } }),
      el('h2', { text: `${t.icon} ${t.name}` }),
      el('button', { type: 'button', class: 'btn primary', text: '▶ Practise', onclick: () => startSession(order, t.name) }),
      el('ul', { class: 'lg-words' }, cs.map((c) => { const s = st.srs[cardKey(c)]; return el('li', { class: learned(s) ? 'learned' : '' },
        el('span', { class: 'lg-w', lang: st.learn, text: c[st.learn].replace(/ \/ /g, ' · ') }), el('span', { class: 'small muted', text: c[st.speak].replace(/ \/ /g, ' · ') }),
        voice ? el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Hear ${show(c, st.learn)}`, text: '🔊', onclick: () => say(show(c, st.learn), st.learn) }) : el('span'),
        el('span', { class: 'lg-box', title: s ? `Box ${s.box} of 5` : 'Not practised yet', text: s ? '●'.repeat(s.box) + '○'.repeat(5 - s.box) : '○○○○○' })); })))];
  }
  function mineView() {
    const list = st.words.filter((w) => w.to === st.learn || w.from === st.learn); const flip = view.flip ?? -1;
    return [el('section', { class: 'card', 'aria-label': 'My words' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Topics', onclick: () => { view = { name: 'home' }; draw(); } }),
      el('h2', { text: '⭐ My words' }), el('p', { class: 'small muted', text: `Saved from the translator, in ${langName(st.learn)}. Tap one to see its meaning.` }),
      list.length ? el('ul', { class: 'lg-mine' }, list.map((w, i) => { const tgt = w.to === st.learn ? w.dst : w.src; const mean = w.to === st.learn ? w.src : w.dst; return el('li', {},
        el('button', { type: 'button', class: 'lg-flip', 'aria-expanded': String(flip === i), onclick: () => { view.flip = flip === i ? -1 : i; draw(); } }, el('strong', { lang: st.learn, text: tgt }), flip === i ? el('span', { class: 'small muted', text: mean }) : el('span', { class: 'small muted', text: 'Tap to see' })),
        hasVoice(st.learn) ? el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Hear ${tgt}`, text: '🔊', onclick: () => say(tgt, st.learn) }) : null,
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${tgt}`, text: '✕', onclick: () => { st.words = st.words.filter((x) => x !== w); save(); draw(); } })); }))
        : el('p', { class: 'small muted', text: 'None yet: translate a word or short phrase, then ⭐ Save to learn.' }))];
  }
  function notesView() {
    return [el('section', { class: 'card', 'aria-label': 'Notes' }, el('button', { type: 'button', class: 'linkish', text: '‹ Topics', onclick: () => { view = { name: 'home' }; draw(); } }),
      el('h2', { text: `📖 ${langName(st.learn)}: the basics` }), (NOTES[st.learn] ?? []).map(([h, p]) => el('div', { class: 'lg-note' }, el('h3', { text: h }), el('p', { text: p }))))];
  }
  function resultView() {
    const pct = Math.round((view.right / view.total) * 100);
    const lv = levelOf(st.xp); const d = dayLog();
    return [el('section', { class: 'card lg-result', 'aria-label': 'Result' }, el('p', { class: 'lg-big', text: pct === 100 ? '🎉' : pct >= 70 ? '👏' : '💪' }), el('h2', { text: `${view.right} of ${view.total} right` }),
      el('p', { class: 'lg-xptotal', text: `+${view.xp} XP` }), view.bonus ? el('p', { class: 'small', text: `including a +${view.bonus} bonus${view.right === view.total ? ' for a flawless practice' : ''}` }) : null,
      ...(view.notes ?? []).map((n) => el('p', { class: 'lg-note-pop', text: n })),
      el('div', { class: 'lg-goalline' }, el('span', { text: `Today ${d.xp}/${st.goal} XP` }), el('span', { class: 'lg-tbar' }, el('span', { style: { width: `${Math.min(100, Math.round((d.xp / st.goal) * 100))}%` } }))),
      el('div', { class: 'lg-goalline' }, el('span', { text: `Level ${lv.level}: ${lv.into}/${lv.need}` }), el('span', { class: 'lg-tbar lg-lvbar' }, el('span', { style: { width: `${lv.pct}%` } }))),
      el('p', { class: 'small muted', text: 'Words you missed come back sooner; the ones you knew, later.' }), el('button', { type: 'button', class: 'btn primary', text: 'Done', onclick: () => { view = { name: 'home' }; draw(); } }))];
  }

  function draw() {
    const learnBody = view.name === 'session' && session ? sessionView() : view.name === 'topic' ? topicView(view.id) : view.name === 'mine' ? mineView() : view.name === 'notes' ? notesView() : view.name === 'result' ? resultView() : view.name === 'tracker' ? trackerView() : learnHome();
    fill(root, el('div', { class: 'segmented lg-tabs', role: 'tablist' }, [['translate', '🔁 Translate'], ['learn', '📚 Learn']].map(([id, t]) => el('button', { type: 'button', role: 'tab', class: `seg${tab === id ? ' active' : ''}`, 'aria-selected': String(tab === id), text: t, onclick: () => { tab = id; draw(); } }))),
      ...(tab === 'learn' ? learnBody : translateTab()));
  }
  draw(); refreshReady();
  return () => { alive = false; try { globalThis.speechSynthesis?.cancel(); } catch { /* none */ } };
}
