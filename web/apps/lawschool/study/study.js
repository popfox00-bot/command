// Law School → 1L Study: the screens. Home (your rank and streak, the Daily Docket, flashcards due, where you left off,
// the countdown and this phase's modules), the modules (overview, key concepts, flashcards, quiz, practice tasks),
// case briefs (saved, searchable), the case list (free links to Justia, Cornell LII and Oyez), writing drills, the prep
// books, the readiness checklists, and stats and badges. Progress is kept apart from the tracker (study-core.js).
import { css, el, fill, store } from '../../../lib/dom.js';
import { MODULES, GROUPS, ALL_CARDS, moduleById, CASES, DRILLS, BOOKS, CHECKLISTS, CHECK_IDS } from './content.js';
import {
  STUDY_KEY, XP, migrateStudy, earn, quizXp, totalXp, levelOf, streakOf, docketFor, settleDocket, dueCards, reviewCard, learnedCount,
  recordQuiz, quizAverage, mastered, accuracy, BRIEF_FIELDS, newBrief, searchBriefs, wordCount, phaseOf, daysUntil, BADGES, awardBadges,
  xpSeries, heatmap, dayIn, FREEZE_MAX,
} from './study-core.js';

css(new URL('./study.css', import.meta.url));

const QUIZZED = MODULES.filter((m) => m.quiz.length);
/** The modules to quiz on for the docket now: this phase's, or the core subjects in August. */
const subjectsFor = (phase) => { const ids = phase.modules.length ? phase.modules : ['contracts', 'torts', 'property', 'civpro', 'crimlaw', 'conlaw']; return QUIZZED.filter((m) => ids.includes(m.id)).map((m) => ({ id: m.id, title: m.title })); };
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function mount(host) {
  const st = migrateStudy(store.json(STUDY_KEY, null));
  let view = { name: 'home' }; let toastTimer = 0;
  const root = el('div', { class: 'ls' }); const toastEl = el('p', { class: 'ls-toast', role: 'status', 'aria-live': 'polite', hidden: true });
  host.append(root, toastEl);
  const save = () => { store.set(STUDY_KEY, JSON.stringify(st)); };
  const toast = (t) => { toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200); };
  const go = (v) => { view = v; draw(); try { window.scrollTo(0, 0); } catch { /* tests */ } };
  const facts = () => ({ streak: streakOf(st), modules: MODULES.map((m) => m.id), books: BOOKS.map((b) => b.id), learned: learnedCount(st, ALL_CARDS), checklist: CHECK_IDS });
  /** Something earned: the docket's bonus and new badges checked, saved, and said. */
  function earned(kind, opts = {}, note = '') {
    const before = levelOf(totalXp(st)).index; const phase = phaseOf();
    const xp = earn(st, kind, opts); const bonus = settleDocket(st, subjectsFor(phase), Date.now(), phase.id); const badges = awardBadges(st, facts());
    save(); const after = levelOf(totalXp(st));
    const bits = [note, xp ? `+${xp} XP` : '', bonus ? `Docket cleared! +${bonus} XP` : '', after.index > before ? `New rank: ${after.name}` : '', ...badges.map((id) => `Badge: ${BADGES.find((b) => b[0] === id)[1]}`)].filter(Boolean);
    if (bits.length) toast(bits.join(' · '));
  }
  const back = (to = { name: 'home' }, label = '1L Study') => el('button', { type: 'button', class: 'linkish ls-back', text: `‹ ${label}`, onclick: () => go(to) });
  const bar = (pct, label) => el('div', { class: 'ls-bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct * 100)) }, el('span', { style: { width: `${Math.max(0, Math.min(100, pct * 100))}%` } }));

  // ---- home ----
  function home() {
    const xp = totalXp(st); const lv = levelOf(xp); const sk = streakOf(st); const phase = phaseOf(); const today = dayIn();
    const docket = docketFor(st, today, subjectsFor(phase), { phase: phase.id }); const due = dueCards(st, ALL_CARDS); const seenDue = due.filter((c) => st.cards[c.id]?.seen).length;
    const last = st.last && moduleById(st.last.module); const days = daysUntil(st.settings.orientation, today);
    return [
      el('section', { class: 'card ls-head', 'aria-label': 'Your rank and streak' },
        el('div', { class: 'ls-head-row' },
          el('div', { class: 'ls-rank' }, el('span', { class: 'small muted', text: 'Rank' }), el('strong', { text: lv.name }), el('span', { class: 'small', text: `${xp.toLocaleString('en-US')} XP` })),
          el('div', { class: 'ls-streak', 'aria-label': `Streak: ${plural(sk.current, 'day')}, ${plural(sk.freezes, 'freeze')} banked` }, el('strong', { text: `🔥 ${sk.current}` }), el('span', { class: 'small', text: `day streak · ❄ ${sk.freezes}/${FREEZE_MAX}` }))),
        bar(lv.pct, 'Progress to the next rank'),
        el('p', { class: 'small muted', text: lv.next ? `${(lv.to - xp).toLocaleString('en-US')} XP to ${lv.next}` : 'Top rank reached.' })),
      el('section', { class: 'card ls-docket', 'aria-label': 'Daily Docket' },
        el('div', { class: 'card-head' }, el('h2', { text: 'Daily Docket' }), st.days[today]?.docket ? el('span', { class: 'ls-pill ls-done', text: '✓ Cleared' }) : el('span', { class: 'small muted', text: `+${XP.docket} XP for all three` })),
        el('ul', { class: 'ls-quests' }, docket.map((q) => el('li', { class: `ls-quest${q.cleared ? ' done' : ''}` }, el('span', { class: 'ls-check', 'aria-hidden': 'true', text: q.cleared ? '✓' : '' }), el('span', { class: 'ls-quest-text' }, el('span', { text: q.text }), el('span', { class: 'small muted', text: q.cleared ? 'Done' : `${q.done} of ${q.of}` })),
          q.cleared ? null : el('button', { type: 'button', class: 'btn small-btn', text: 'Go', 'aria-label': `Go: ${q.text}`, onclick: () => goQuest(q) }))))),
      el('section', { class: 'card ls-due' },
        el('div', { class: 'card-head' }, el('h2', { text: 'Flashcards' }), el('span', { class: 'small muted', text: `${learnedCount(st, ALL_CARDS)} of ${ALL_CARDS.length} learned` })),
        el('p', { text: seenDue ? `${plural(seenDue, 'card')} due today, plus new ones to learn.` : `Nothing due: ${plural(due.length, 'new card')} to learn.` }),
        el('button', { type: 'button', class: 'btn primary', disabled: !due.length, text: 'Review flashcards', onclick: () => go({ name: 'cards', list: due.slice(0, 20).map((c) => c.id), from: { name: 'home' } }) })),
      last ? el('section', { class: 'card ls-continue' }, el('h2', { text: 'Continue' }), el('button', { type: 'button', class: 'ls-row', onclick: () => go({ name: 'module', id: last.id }) }, el('span', { class: 'ls-ico', 'aria-hidden': 'true', text: last.icon }), el('span', { text: last.title }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }))) : null,
      el('section', { class: 'card ls-phase', 'aria-label': 'Countdown and phase' },
        el('div', { class: 'ls-count' }, el('strong', { text: days > 0 ? String(days) : days === 0 ? 'Today' : '✓' }), el('span', { class: 'small', text: days > 0 ? `days to orientation (${new Date(`${st.settings.orientation}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})` : days === 0 ? 'Orientation day' : 'Orientation has passed' })),
        el('h3', { class: 'ls-sub', text: `Now: ${phase.title}` }), el('p', { class: 'small', text: phase.what }),
        phase.modules.length ? el('div', { class: 'ls-chips' }, phase.modules.map((id) => moduleById(id)).filter(Boolean).map((m) => el('button', { type: 'button', class: `ls-chip${mastered(st, m.id) ? ' mastered' : ''}`, text: `${m.icon} ${m.title}${mastered(st, m.id) ? ' ✓' : ''}`, onclick: () => go({ name: 'module', id: m.id }) })))
          : el('button', { type: 'button', class: 'btn', text: 'Open the readiness checklist', onclick: () => go({ name: 'ready' }) })),
      library(),
    ];
  }
  function goQuest(q) {
    if (q.id.startsWith('cards')) { const due = dueCards(st, ALL_CARDS); go({ name: 'cards', list: due.slice(0, 20).map((c) => c.id), from: { name: 'home' } }); }
    else if (q.id === 'brief1') go({ name: 'cases' });
    else if (q.id === 'quiz80' && q.subject) go({ name: 'quiz', id: q.subject });
    else if (q.id === 'quiz2') go({ name: 'module', id: QUIZZED[Math.floor(Math.random() * QUIZZED.length)].id });
    else if (q.id === 'drill1') go({ name: 'drills' });
    else if (q.id === 'check2') go({ name: 'ready' });
    else if (q.id === 'chapter1') go({ name: 'books' });
    else { const m = MODULES.find((x) => !st.read[x.id]) ?? MODULES[0]; go({ name: 'module', id: m.id }); }
  }
  function library() {
    const tool = (icon, label, sub, v) => el('button', { type: 'button', class: 'ls-row', onclick: () => go(v) }, el('span', { class: 'ls-ico', 'aria-hidden': 'true', text: icon }), el('span', { class: 'ls-row-text' }, el('span', { text: label }), el('span', { class: 'small muted', text: sub })), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
    return [
      ...GROUPS.map(([g, title]) => el('section', { class: 'card ls-lib' }, el('h2', { text: title }),
        el('div', { class: 'ls-list' }, MODULES.filter((m) => m.group === g).map((m) => { const q = quizAverage(st, m.id); return tool(m.icon, `${m.title}${mastered(st, m.id) ? ' ✓' : ''}`, q.avg == null ? `${m.cards.length} cards · ${m.quiz.length} questions` : `Quiz average ${Math.round(q.avg * 100)}%${mastered(st, m.id) ? ' · mastered' : ''}`, { name: 'module', id: m.id }); }),
          g === 'skills' ? [tool('📂', 'My briefs', plural(st.briefs.length, 'brief'), { name: 'briefs' }), tool('⚖️', 'Cases to brief', `${CASES.length} cases, free links`, { name: 'cases' }), tool('✂️', 'Writing drills', `${Object.keys(st.drills).length} of ${DRILLS.length} done`, { name: 'drills' }), tool('📚', 'Prep books', `${BOOKS.length} books`, { name: 'books' })] : null))),
      el('section', { class: 'card ls-lib' }, el('h2', { text: 'Readiness and progress' }), el('div', { class: 'ls-list' },
        tool('🧳', 'Readiness checklist', `${CHECK_IDS.filter((id) => st.checks[id]).length} of ${CHECK_IDS.length} done`, { name: 'ready' }),
        tool('📈', 'Stats', 'XP, accuracy, streak calendar', { name: 'stats' }),
        tool('🏅', 'Badges', `${Object.keys(st.badges).length} of ${BADGES.length} earned`, { name: 'badges' }))),
    ];
  }

  // ---- a module ----
  function moduleView(id) {
    const m = moduleById(id); if (!m) return home();
    st.last = { module: m.id, at: Date.now() }; save();
    const q = quizAverage(st, m.id); const due = dueCards(st, ALL_CARDS.filter((c) => c.module === m.id));
    return [back(),
      el('section', { class: 'card ls-mod' },
        el('h2', { text: `${m.icon} ${m.title}` }),
        el('p', { text: m.overview }),
        st.read[m.id] ? el('p', { class: 'small muted', text: '✓ Read' }) : el('button', { type: 'button', class: 'btn', text: `I've read this (+${XP.read} XP)`, onclick: () => { st.read[m.id] = Date.now(); earned('read', { xp: XP.read }); draw(); } })),
      el('section', { class: 'card' }, el('h3', { class: 'ls-sub', text: 'Key concepts' }), el('dl', { class: 'ls-concepts' }, m.concepts.flatMap(([t, d]) => [el('dt', { text: t }), el('dd', { text: d })]))),
      el('section', { class: 'card ls-mod-actions' },
        el('button', { type: 'button', class: 'btn primary', text: `Flashcards (${due.length} to review)`, disabled: !due.length, onclick: () => go({ name: 'cards', list: due.map((c) => c.id), from: { name: 'module', id: m.id } }) }),
        el('button', { type: 'button', class: 'btn primary', text: `Quiz (${m.quiz.length} questions)`, onclick: () => go({ name: 'quiz', id: m.id }) }),
        el('p', { class: 'small muted', text: q.avg == null ? 'No quiz taken yet. Mastered: a 90%+ average over your last 3 quizzes.' : `Quiz average (last 3): ${Math.round(q.avg * 100)}% · ${plural(q.tries, 'quiz')} taken${mastered(st, m.id) ? ' · ✓ mastered' : ''}` })),
      m.tasks.length ? el('section', { class: 'card' }, el('h3', { class: 'ls-sub', text: 'Practice' }), el('ol', { class: 'ls-tasks' }, m.tasks.map((t) => el('li', { text: t })))) : null];
  }

  // ---- flashcards ----
  function cardsView(v) {
    const list = v.list.map((id) => ALL_CARDS.find((c) => c.id === id)).filter(Boolean); const i = v.i ?? 0;
    if (i >= list.length) {
      return [back(v.from, 'Back'), el('section', { class: 'card ls-done-card' }, el('h2', { text: 'Session done' }), el('p', { text: `${plural(v.reviewed ?? 0, 'card')} reviewed · ${v.right ?? 0} known.` }), el('button', { type: 'button', class: 'btn primary', text: 'Back', onclick: () => go(v.from) }))];
    }
    const c = list[i]; const m = moduleById(c.module);
    const answer = (right) => {
      reviewCard(st, c.id, right); earn(st, 'cards', { xp: 0 });
      const next = { ...v, i: i + 1, show: false, reviewed: (v.reviewed ?? 0) + 1, right: (v.right ?? 0) + (right ? 1 : 0) };
      if (next.i >= list.length) { earned('cards', { xp: XP.cards, n: 0 }, 'Flashcards done'); } else save();
      go(next);
    };
    return [back(v.from, 'Back'),
      el('section', { class: 'card ls-flash', 'aria-label': 'Flashcard' },
        el('div', { class: 'card-head' }, el('span', { class: 'small muted', text: `${m?.icon ?? ''} ${m?.title ?? ''}` }), el('span', { class: 'small muted', text: `${i + 1} of ${list.length}` })),
        el('p', { class: 'ls-front', text: c.front }),
        v.show ? [el('p', { class: 'ls-back', text: c.back }),
          el('div', { class: 'ls-answer' }, el('button', { type: 'button', class: 'btn', text: '✕ Didn\'t know', onclick: () => answer(false) }), el('button', { type: 'button', class: 'btn primary', text: '✓ Knew it', onclick: () => answer(true) }))]
          : el('button', { type: 'button', class: 'btn primary block', text: 'Show answer', onclick: () => go({ ...v, show: true }) }))];
  }

  // ---- a quiz ----
  function quizView(v) {
    const m = moduleById(v.id); if (!m) return home();
    const order = v.order ?? shuffle(m.quiz.map((_, k) => k)); const i = v.i ?? 0; const right = v.right ?? 0;
    if (!v.order) { view = { ...v, order }; }
    if (i >= order.length) {
      const score = right / order.length;
      if (!v.recorded) {
        recordQuiz(st, m.id, right, order.length);
        if (score >= 0.8) earn(st, 'quiz80', { subject: m.id });
        earned('quizzes', { xp: quizXp(score) }, `Quiz: ${Math.round(score * 100)}%`); view = { ...view, recorded: true };
      }
      return [back({ name: 'module', id: m.id }, m.title), el('section', { class: 'card ls-done-card' }, el('h2', { text: `${right} of ${order.length} right (${Math.round(score * 100)}%)` }),
        el('p', { class: 'small', text: mastered(st, m.id) ? `✓ ${m.title} mastered.` : 'Mastered at a 90%+ average over your last 3 quizzes.' }),
        el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Take it again', onclick: () => go({ name: 'quiz', id: m.id }) }), el('button', { type: 'button', class: 'btn', text: 'Back to the module', onclick: () => go({ name: 'module', id: m.id }) })))];
    }
    const q = m.quiz[order[i]]; const picked = v.picked;
    return [back({ name: 'module', id: m.id }, m.title),
      el('section', { class: 'card ls-quiz', 'aria-label': `${m.title} quiz` },
        el('div', { class: 'card-head' }, el('span', { class: 'small muted', text: `${m.icon} ${m.title}` }), el('span', { class: 'small muted', text: `${i + 1} of ${order.length}` })),
        el('p', { class: 'ls-q', text: q.q }),
        el('div', { class: 'ls-choices', role: 'group', 'aria-label': 'Choices' }, q.choices.map((c, k) => {
          const state = picked == null ? '' : k === q.answer ? ' right' : k === picked ? ' wrong' : '';
          // (Answered: the choices stay at full strength, marked ✓ and ✕, and take no more taps.)
          return el('button', { type: 'button', class: `ls-choice${state}`, 'aria-disabled': picked != null ? 'true' : null, 'aria-pressed': String(picked === k), onclick: () => { if (picked == null) go({ ...view, picked: k, right: right + (k === q.answer ? 1 : 0) }); } },
            el('span', { class: 'ls-mark', 'aria-hidden': 'true', text: picked == null ? String.fromCharCode(65 + k) : k === q.answer ? '✓' : k === picked ? '✕' : String.fromCharCode(65 + k) }), el('span', { text: c }));
        })),
        picked != null ? [el('p', { class: `ls-why ${picked === q.answer ? 'right' : 'wrong'}`, role: 'status' }, el('strong', { text: picked === q.answer ? 'Right. ' : 'Not quite. ' }), q.why),
          el('button', { type: 'button', class: 'btn primary block', text: i + 1 < order.length ? 'Next question' : 'See your score', onclick: () => go({ ...view, i: i + 1, picked: null }) })] : null)];
  }

  // ---- briefs and cases ----
  function briefsView(v) {
    const search = el('input', { type: 'search', placeholder: 'Search your briefs', 'aria-label': 'Search briefs', value: v.q ?? '' });
    search.addEventListener('input', () => { const pos = search.selectionStart; view = { ...v, q: search.value }; draw(); const s = root.querySelector('input[type=search]'); s?.focus(); s?.setSelectionRange(pos, pos); });
    const list = searchBriefs(st.briefs, v.q ?? '');
    return [back(),
      el('section', { class: 'card ls-briefs' }, el('div', { class: 'card-head' }, el('h2', { text: 'My briefs' }), el('button', { type: 'button', class: 'btn small-btn primary', text: '＋ New brief', onclick: () => go({ name: 'brief', id: null, from: { name: 'briefs' } }) })),
        search,
        list.length ? el('div', { class: 'ls-list' }, list.map((b) => el('button', { type: 'button', class: 'ls-row', onclick: () => go({ name: 'brief', id: b.id, from: { name: 'briefs' } }) }, el('span', { class: 'ls-row-text' }, el('span', { text: b.title || 'Untitled brief' }), el('span', { class: 'small muted', text: (b.rule || b.holding || b.issue || '').slice(0, 90) || 'No rule yet' })), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }))))
          : el('p', { class: 'small muted', text: st.briefs.length ? 'No brief matches that.' : 'No briefs yet. Start from Cases to brief, or ＋ New brief.' }))];
  }
  function briefView(v) {
    const existing = v.id ? st.briefs.find((b) => b.id === v.id) : null; const cs = v.caseId ? CASES.find((c) => c.id === v.caseId) : null;
    const b = existing ? { ...existing } : newBrief(cs ? `${cs.name}, ${cs.cite}` : '', cs?.id ?? null);
    const inputs = {}; const title = el('input', { type: 'text', value: b.title, 'aria-label': 'Case', placeholder: 'Case name and citation' });
    return [back(v.from, 'Back'),
      el('form', { class: 'card ls-brief', 'aria-label': 'Case brief', onsubmit: (e) => {
        e.preventDefault(); if (!title.value.trim()) { title.focus(); return; }
        Object.assign(b, { title: title.value.trim().slice(0, 200), upd: Date.now() }); for (const [k] of BRIEF_FIELDS) b[k] = inputs[k].value;
        const i = st.briefs.findIndex((x) => x.id === b.id);
        if (i >= 0) { st.briefs[i] = b; save(); toast('Brief saved'); } else { st.briefs.push(b); earned('brief', { xp: XP.brief }, 'Brief saved'); }
        go({ name: 'briefs' });
      } },
      el('h2', { text: existing ? 'Edit brief' : 'New brief' }),
      el('label', { class: 'field' }, el('span', { text: 'Case' }), title),
      cs ? el('p', { class: 'small' }, 'Read it free: ', ...linksOf(cs)) : null,
      BRIEF_FIELDS.map(([k, label]) => { inputs[k] = el('textarea', { rows: k === 'facts' || k === 'reasoning' ? '4' : '2', 'aria-label': label }); inputs[k].value = b[k] ?? ''; return el('label', { class: 'field' }, el('span', { text: label }), inputs[k]); }),
      el('div', { class: 'row wrap' }, el('button', { type: 'submit', class: 'btn primary', text: existing ? 'Save' : `Save brief (+${XP.brief} XP)` }),
        existing ? el('button', { type: 'button', class: 'btn ghost', text: 'Delete', onclick: () => { if (!confirm('Delete this brief?')) return; st.briefs = st.briefs.filter((x) => x.id !== b.id); save(); go({ name: 'briefs' }); } }) : null))];
  }
  const linksOf = (c) => [['Justia', c.links.justia], ['Cornell LII', c.links.lii], ['Oyez', c.links.oyez]].filter(([, u]) => u).flatMap(([n, u], i) => [i ? ' · ' : '', el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', text: n })]);
  function casesView() {
    return [back(),
      el('section', { class: 'card' }, el('h2', { text: 'Cases to brief' }), el('p', { class: 'small muted', text: 'Real decisions, summarized briefly here; read the opinions free at the links. Start with the IP cases.' })),
      ...CASES.map((c) => { const done = st.briefs.some((b) => b.caseId === c.id); return el('section', { class: 'card ls-case' },
        el('div', { class: 'card-head' }, el('h3', { text: c.name }), done ? el('span', { class: 'ls-pill ls-done', text: '✓ Briefed' }) : null),
        el('p', { class: 'small muted', text: `${c.cite} · ${c.topic}` }), el('p', { class: 'small', text: c.summary }),
        el('p', { class: 'small' }, ...linksOf(c)),
        el('button', { type: 'button', class: 'btn small-btn', text: done ? 'Brief it again' : 'Brief this case', onclick: () => go({ name: 'brief', id: null, caseId: c.id, from: { name: 'cases' } }) })); })];
  }

  // ---- writing drills ----
  function drillsView() {
    return [back(), el('section', { class: 'card' }, el('h2', { text: 'Writing drills' }), el('p', { class: 'small muted', text: 'Rewrite each sentence shorter and clearer, at or under its target word count. Plain-English principles: active verbs, everyday words, no padding.' }),
      el('div', { class: 'ls-list' }, DRILLS.map((d, i) => el('button', { type: 'button', class: 'ls-row', onclick: () => go({ name: 'drill', id: d.id }) }, el('span', { class: 'ls-row-text' }, el('span', { text: `Drill ${i + 1}${st.drills[d.id] ? ' ✓' : ''}` }), el('span', { class: 'small muted', text: `${wordCount(d.text)} words → ${d.target} or fewer` })), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })))))];
  }
  function drillView(id) {
    const d = DRILLS.find((x) => x.id === id); if (!d) return drillsView();
    const box = el('textarea', { rows: '4', 'aria-label': 'Your rewrite', placeholder: 'Your shorter version…' }); box.value = st.drills[id]?.text ?? '';
    const count = el('p', { class: 'ls-count-line', role: 'status', 'aria-live': 'polite' });
    const upd = () => { const n = wordCount(box.value); count.textContent = `${n} / ${d.target} words`; count.classList.toggle('over', n > d.target); count.classList.toggle('ok', n > 0 && n <= d.target); };
    box.addEventListener('input', upd); upd();
    return [back({ name: 'drills' }, 'Writing drills'),
      el('section', { class: 'card ls-drill' }, el('h2', { text: 'Make it shorter' }), el('blockquote', { class: 'ls-orig', text: d.text }), el('p', { class: 'small muted', text: `${wordCount(d.text)} words. Target: ${d.target} or fewer.` }),
        box, count, el('details', {}, el('summary', { text: 'Hint' }), el('p', { class: 'small', text: d.hint })),
        el('button', { type: 'button', class: 'btn primary', text: 'Done', onclick: () => {
          const n = wordCount(box.value); if (n < 3) { toast('Write your version first.'); return; } if (n > d.target) { toast(`${n - d.target} over the target: trim a little more.`); return; }
          const first = !st.drills[id]; st.drills[id] = { at: st.drills[id]?.at ?? Date.now(), words: n, text: box.value.slice(0, 600) };
          if (first) earned('drill', { xp: XP.drill }, 'Drill done'); else { save(); toast('Saved'); }
          go({ name: 'drills' });
        } }))];
  }

  // ---- prep books ----
  function booksView() {
    return [back(), ...BOOKS.map((bk) => {
      const rec = st.books[bk.id] ?? (st.books[bk.id] = { chapters: [], notes: '', upd: 0 }); const done = rec.chapters.filter((c) => c.done).length;
      const add = el('input', { type: 'text', placeholder: 'Chapter title', 'aria-label': `Add a chapter to ${bk.title}` });
      const notes = el('textarea', { rows: '3', 'aria-label': `Notes on ${bk.title}`, placeholder: 'Notes' }); notes.value = rec.notes ?? ''; notes.addEventListener('change', () => { rec.notes = notes.value; rec.upd = Date.now(); save(); });
      return el('section', { class: 'card ls-book', 'aria-label': bk.title },
        el('h2', { text: bk.title }), el('p', { class: 'small muted', text: `${bk.authors}. ${bk.about}` }),
        rec.chapters.length ? [bar(done / rec.chapters.length, `${bk.title} progress`), el('p', { class: 'small', text: `${done} of ${rec.chapters.length} chapters` })] : null,
        el('ul', { class: 'ls-checks' }, rec.chapters.map((c) => el('li', {}, el('label', { class: 'ls-checkrow' }, el('input', { type: 'checkbox', checked: c.done ? true : null, onchange: (e) => { const first = !c.doneOnce; c.done = e.target.checked; c.at = Date.now(); if (c.done && first) { c.doneOnce = true; earned('chapter', { xp: XP.chapter }, 'Chapter done'); } else save(); draw(); } }), el('span', { text: c.title }))))),
        el('form', { class: 'ls-add', onsubmit: (e) => { e.preventDefault(); const t = add.value.trim(); if (!t) return; rec.chapters.push({ id: `c${Date.now().toString(36)}${rec.chapters.length}`, title: t.slice(0, 120), done: false, at: Date.now() }); rec.upd = Date.now(); save(); draw(); } }, add, el('button', { type: 'submit', class: 'btn small-btn', text: 'Add chapter' })),
        notes);
    })];
  }

  // ---- readiness ----
  function readyView() {
    return [back(), el('section', { class: 'card' }, el('h2', { text: 'Readiness checklist' }), el('p', { class: 'small muted', text: `${CHECK_IDS.filter((id) => st.checks[id]).length} of ${CHECK_IDS.length} done · +${XP.checklist} XP for each, the first time.` })),
      ...CHECKLISTS.map((c) => el('section', { class: 'card' }, el('h3', { class: 'ls-sub', text: c.title }), el('ul', { class: 'ls-checks' }, c.items.map(([id, text]) => { const key = `${c.id}:${id}`; return el('li', {}, el('label', { class: 'ls-checkrow' }, el('input', { type: 'checkbox', checked: st.checks[key] ? true : null, onchange: (e) => {
        if (e.target.checked) { const first = !st.checks[`${key}:once`]; st.checks[key] = Date.now(); if (first) { st.checks[`${key}:once`] = Date.now(); earned('check', { xp: XP.checklist }); } else save(); } else { delete st.checks[key]; save(); }
        draw();
      } }), el('span', { text: text }))); }))))];
  }

  // ---- stats and badges ----
  function statsView() {
    const series = xpSeries(st); const max = Math.max(10, ...series.map((d) => d.xp)); const sk = streakOf(st); const acc = accuracy(st);
    const W = 300; const H = 90; const bw = W / series.length;
    const chart = el('div', { class: 'ls-chart', role: 'img', 'aria-label': `XP each day, the last 30 days: ${series.reduce((t, d) => t + d.xp, 0)} XP in all` });
    chart.innerHTML = `<svg viewBox="0 0 ${W} ${H + 14}" preserveAspectRatio="none" aria-hidden="true">${series.map((d, i) => `<rect x="${(i * bw + 1).toFixed(1)}" y="${(H - (d.xp / max) * H).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${((d.xp / max) * H).toFixed(1)}" rx="1.5" fill="currentColor"><title>${d.day}: ${d.xp} XP</title></rect>`).join('')}<line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="currentColor" stroke-width=".5"/></svg>`;
    const heat = heatmap(st);
    return [back(),
      el('section', { class: 'card' }, el('h2', { text: 'Stats' }),
        el('div', { class: 'ls-stat-row' }, [['Total XP', totalXp(st).toLocaleString('en-US')], ['Current streak', plural(sk.current, 'day')], ['Best streak', plural(sk.best, 'day')], ['Cards learned', String(learnedCount(st, ALL_CARDS))], ['Briefs', String(st.briefs.length)], ['Drills', String(Object.keys(st.drills).length)]].map(([k, v]) => el('div', { class: 'ls-stat' }, el('span', { class: 'small muted', text: k }), el('strong', { text: v }))))),
      el('section', { class: 'card' }, el('h3', { class: 'ls-sub', text: 'XP, the last 30 days' }), chart),
      el('section', { class: 'card' }, el('h3', { class: 'ls-sub', text: 'Quiz accuracy by subject' }),
        acc.length ? el('ul', { class: 'ls-acc' }, acc.map((a) => { const m = moduleById(a.module); return el('li', {}, el('span', { text: m?.title ?? a.module }), bar(a.pct, `${m?.title} accuracy`), el('span', { class: 'small', text: `${Math.round(a.pct * 100)}% (${a.right}/${a.total})` })); })) : el('p', { class: 'small muted', text: 'Take a quiz to see your accuracy here.' })),
      el('section', { class: 'card' }, el('h3', { class: 'ls-sub', text: 'Streak calendar (12 weeks)' }),
        el('div', { class: 'ls-heat', role: 'img', 'aria-label': `Days studied in the last 12 weeks: ${heat.flat().filter((d) => d?.xp).length}` }, heat.map((wk) => el('div', { class: 'ls-heat-col' }, wk.map((d) => el('span', { class: `ls-heat-cell${!d ? ' none' : d.xp ? ' on' : d.frozen ? ' frozen' : ''}`, title: d ? `${d.day}: ${d.xp} XP${d.frozen ? ' (freeze used)' : ''}` : '', text: d?.frozen ? '❄' : '' }))))),
        el('p', { class: 'small muted', text: 'Filled: studied. ❄: a streak freeze covered it. Outlined: not studied.' }))];
  }
  function badgesView() {
    return [back(), el('section', { class: 'card' }, el('h2', { text: 'Badges' }), el('ul', { class: 'ls-badges' }, BADGES.map(([id, name, what]) => { const got = st.badges[id]; return el('li', { class: `ls-badge${got ? ' got' : ''}` }, el('span', { class: 'ls-badge-ico', 'aria-hidden': 'true', text: got ? '🏅' : '🔒' }), el('span', { class: 'ls-row-text' }, el('strong', { text: name }), el('span', { class: 'small', text: got ? `${what} · ${new Date(got).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : what }))); })))];
  }

  function draw() {
    const v = view;
    fill(root, ...[].concat(v.name === 'module' ? moduleView(v.id) : v.name === 'cards' ? cardsView(v) : v.name === 'quiz' ? quizView(v) : v.name === 'briefs' ? briefsView(v) : v.name === 'brief' ? briefView(v) : v.name === 'cases' ? casesView() : v.name === 'drills' ? drillsView() : v.name === 'drill' ? drillView(v.id) : v.name === 'books' ? booksView() : v.name === 'ready' ? readyView() : v.name === 'stats' ? statsView() : v.name === 'badges' ? badgesView() : home()));
  }
  // (Badges earned elsewhere, e.g. on another device: noted the first time it opens.)
  if (awardBadges(st, facts()).length) save();
  draw();
  return () => clearTimeout(toastTimer);
}
