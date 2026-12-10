// Law School → 1L Study (study/study-core.js, study/content.js, law-settings.js's backup): XP and ranks, the streak
// (Denver days, freezes), the Daily Docket (the same all day), Leitner flashcards, quizzes and mastery, briefs, the
// phase plan, badges, two devices merged (a reset wins), and the content's own consistency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../web/apps/lawschool/study/study-core.js';
import { MODULES, ALL_CARDS, CASES, DRILLS, CHECK_IDS, BOOKS } from '../web/apps/lawschool/study/content.js';

const at = (day, h = 12) => Date.parse(`${day}T${String(h).padStart(2, '0')}:00:00-07:00`); // (Denver, winter)

test('XP and ranks: Pre-Law → Partner, the bar to the next; quiz XP by score', () => {
  assert.deepEqual(S.LEVELS.map((l) => l[0]), ['Pre-Law', '0L', 'Summer Associate', '1L', 'Law Review', 'Clerk', 'Partner']);
  assert.deepEqual([S.levelOf(0).name, S.levelOf(149).name, S.levelOf(150).name, S.levelOf(100000).name], ['Pre-Law', 'Pre-Law', '0L', 'Partner']);
  const l = S.levelOf(325); assert.equal(l.next, 'Summer Associate'); assert.ok(Math.abs(l.pct - 0.5) < 1e-9);
  assert.equal(S.levelOf(99999).pct, 1); assert.deepEqual([S.quizXp(0), S.quizXp(0.5), S.quizXp(1)], [10, 15, 20]);
  const st = S.blankStudy(); S.earn(st, 'brief', { xp: S.XP.brief, now: at('2026-12-09') }); S.earn(st, 'quizzes', { xp: 15, now: at('2026-12-10') });
  assert.equal(S.totalXp(st), 55); assert.equal(st.days['2026-12-09'].brief, 1);
});

test('days are Denver days: 11 pm in Denver is still that day (already the next day in UTC)', () => {
  assert.equal(S.dayIn(Date.parse('2026-12-10T05:30:00Z')), '2026-12-09');
  assert.equal(S.dayIn(Date.parse('2026-12-10T07:30:00Z')), '2026-12-10');
  assert.equal(S.addDays('2026-12-31', 1), '2027-01-01'); assert.equal(S.daysUntil('2027-08-15', '2026-12-09'), 249);
});

test('the streak: days in a row; today not yet studied doesn\'t break it; a freeze for every 7 days (2 at most) covers a missed day', () => {
  const st = S.blankStudy(); const study = (day) => S.earn(st, 'read', { xp: 5, now: at(day) });
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) study(d);
  assert.deepEqual(S.streakOf(st, '2026-12-04'), { current: 3, best: 3, freezes: 0, frozen: [] }, 'today (the 4th) not yet');
  assert.equal(S.streakOf(st, '2026-12-05').current, 0, 'a missed day with no freeze: back to 0');
  for (let i = 4; i <= 7; i++) study(`2026-12-0${i}`); // (seven in a row: a freeze)
  assert.equal(S.streakOf(st, '2026-12-08').freezes, 1);
  study('2026-12-09'); // (the 8th missed: the freeze covers it)
  const s = S.streakOf(st, '2026-12-09'); assert.equal(s.current, 8); assert.deepEqual(s.frozen, ['2026-12-08']); assert.equal(s.freezes, 0);
  const long = S.blankStudy(); for (let i = 0; i < 30; i++) S.earn(long, 'read', { xp: 5, now: at(S.addDays('2026-11-01', i)) });
  assert.equal(S.streakOf(long, '2026-11-30').freezes, S.FREEZE_MAX, 'two banked at most');
});

test('the Daily Docket: three quests, the same all day (seeded by the date), different on other days; progress counted; the bonus once', () => {
  const subjects = [{ id: 'torts', title: 'Torts' }, { id: 'contracts', title: 'Contracts' }];
  const st = S.blankStudy(); const d1 = S.docketFor(st, '2027-03-02', subjects, { phase: 'mar' });
  assert.equal(d1.length, 3); assert.deepEqual(S.docketFor(S.blankStudy(), '2027-03-02', subjects, { phase: 'mar' }), d1, 'the same docket all day');
  assert.equal(new Set(d1.map((q) => q.id)).size, 3); assert.ok(d1.some((q) => q.id === 'quiz80'), 'a quiz quest');
  const days = new Set(Array.from({ length: 10 }, (_, i) => S.docketFor(st, S.addDays('2027-03-01', i), subjects, { phase: 'mar' }).map((q) => q.text).join('|')));
  assert.ok(days.size > 3, 'varies by day');
  // Clear them all: the bonus, once.
  const now = at('2027-03-02'); const q = d1.find((x) => x.id === 'quiz80');
  for (const x of d1) {
    if (x.id === 'quiz80') S.earn(st, 'quiz80', { subject: q.subject, now });
    else if (x.id.startsWith('cards')) S.earn(st, 'cards', { n: 30, now });
    else S.earn(st, { brief1: 'brief', quiz2: 'quizzes', drill1: 'drill', check2: 'check', read1: 'read', chapter1: 'chapter' }[x.id], { n: 2, xp: 1, now });
  }
  assert.ok(S.docketFor(st, '2027-03-02', subjects, { phase: 'mar' }).every((x) => x.cleared));
  assert.equal(S.settleDocket(st, subjects, now, 'mar'), S.XP.docket); assert.equal(S.settleDocket(st, subjects, now, 'mar'), 0, 'once a day');
});

test('flashcards: new and due cards first; known ones come back later, missed ones now; learned at box 3', () => {
  const st = S.blankStudy(); const cards = ALL_CARDS.slice(0, 4); const now = at('2026-12-09');
  assert.equal(S.dueCards(st, cards, now).length, 4);
  S.reviewCard(st, cards[0].id, true, now); S.reviewCard(st, cards[1].id, false, now);
  const due = S.dueCards(st, cards, now).map((c) => c.id);
  assert.ok(!due.includes(cards[0].id), 'known: later'); assert.equal(due[0], cards[1].id, 'missed: due now, first');
  assert.ok(S.dueCards(st, cards, now + 2 * 86400000).some((c) => c.id === cards[0].id), 'due again later');
  for (let i = 0; i < 3; i++) S.reviewCard(st, cards[2].id, true, now + i * 40 * 86400000);
  assert.equal(S.learnedCount(st, cards), 1);
});

test('quizzes: average of the last three; mastered at 90%+ over three; accuracy by subject', () => {
  const st = S.blankStudy();
  S.recordQuiz(st, 'torts', 5, 6); S.recordQuiz(st, 'torts', 6, 6);
  assert.equal(S.mastered(st, 'torts'), false, 'only two taken');
  S.recordQuiz(st, 'torts', 6, 6); assert.equal(S.mastered(st, 'torts'), true);
  S.recordQuiz(st, 'torts', 2, 6); assert.equal(S.mastered(st, 'torts'), false, 'the last three now average 78%');
  assert.deepEqual(S.accuracy(st).map((a) => [a.module, a.right, a.total]), [['torts', 19, 24]]);
});

test('briefs: searched across every field; writing drills count words', () => {
  const a = { ...S.newBrief('Alice Corp. v. CLS Bank'), rule: 'abstract idea on a generic computer', upd: 2 }; const b = { ...S.newBrief('eBay v. MercExchange'), holding: 'four-factor test', upd: 3 };
  assert.deepEqual(S.searchBriefs([a, b], 'generic').map((x) => x.title), ['Alice Corp. v. CLS Bank']);
  assert.deepEqual(S.searchBriefs([a, b], '').map((x) => x.title), ['eBay v. MercExchange', 'Alice Corp. v. CLS Bank'], 'latest first');
  assert.equal(S.wordCount('The court\'s order — granted in part.'), 6); assert.equal(S.wordCount(''), 0);
  for (const d of DRILLS) assert.ok(d.target < S.wordCount(d.text) * 0.75, `${d.id}: a real cut to make`);
});

test('the phase plan: Dec–Feb orientation, Mar–May core subjects, Jun–Jul writing, Aug readiness; this phase\'s modules exist', () => {
  assert.deepEqual(['2026-12-09', '2027-02-28', '2027-03-01', '2027-07-31', '2027-08-01', '2026-10-01'].map((d) => S.phaseOf(d).id), ['dec', 'dec', 'mar', 'jun', 'aug', 'dec']);
  for (const p of S.PHASES) for (const id of p[4]) assert.ok(MODULES.some((m) => m.id === id), id);
});

test('badges: earned once, when their test passes', () => {
  const st = S.blankStudy(); const facts = { streak: { best: 7 }, modules: [], books: BOOKS.map((b) => b.id), learned: 0, checklist: CHECK_IDS };
  st.briefs.push(S.newBrief('x'));
  assert.deepEqual(S.awardBadges(st, facts, 5).sort(), ['brief1', 'streak7']); assert.deepEqual(S.awardBadges(st, facts, 6), [], 'once');
  for (const id of CHECK_IDS) st.checks[id] = 1; assert.deepEqual(S.awardBadges(st, facts, 7), ['ready']);
});

test('two devices merged: both days\' work kept (the higher counts), cards by the latest review, briefs by the latest edit, ticks from both; a reset wins over older progress', () => {
  const a = S.blankStudy(); const b = S.blankStudy(); const now = at('2026-12-09');
  S.earn(a, 'cards', { n: 10, xp: 5, now }); S.earn(b, 'brief', { xp: 40, now }); S.earn(b, 'read', { xp: 5, now: at('2026-12-08') });
  a.cards['x:0'] = { box: 2, due: 1, seen: 3, last: 10 }; b.cards['x:0'] = { box: 4, due: 2, seen: 5, last: 20 };
  const br = S.newBrief('Erie'); a.briefs.push({ ...br, upd: 1, rule: 'old' }); b.briefs.push({ ...br, upd: 9, rule: 'new' });
  a.checks['money:fafsa'] = 5; b.checks['life:notice'] = 6; a.settings = { ...a.settings, orientation: '2027-08-20', upd: 50 };
  const m = S.mergeStudy(a, b);
  assert.equal(m.days['2026-12-09'].cards, 10); assert.equal(m.days['2026-12-09'].brief, 1); assert.equal(m.days['2026-12-09'].xp, 40, 'the higher of the two that day');
  assert.equal(m.days['2026-12-08'].read, 1); assert.equal(m.cards['x:0'].box, 4); assert.equal(m.briefs.length, 1); assert.equal(m.briefs[0].rule, 'new');
  assert.deepEqual(Object.keys(m.checks).sort(), ['life:notice', 'money:fafsa']); assert.equal(m.settings.orientation, '2027-08-20');
  assert.deepEqual(S.mergeStudy(b, a).cards, m.cards, 'the same either way round');
  const reset = S.resetStudy(a, 100); assert.equal(S.totalXp(reset), 0); assert.equal(reset.settings.orientation, '2027-08-20', 'settings kept');
  const after = S.mergeStudy(b, reset); assert.equal(S.totalXp(after), 0, 'the reset wins'); assert.equal(after.briefs.length, 0);
  assert.equal(S.migrateStudy({ days: { '2026-12-01': { xp: 3 } } }).schemaVersion, S.STUDY_SCHEMA);
});

test('the content: unique card ids, every quiz answer one of its choices with an explanation, cases with free links, checklist ids unique', () => {
  assert.equal(new Set(ALL_CARDS.map((c) => c.id)).size, ALL_CARDS.length); assert.ok(ALL_CARDS.length >= 90);
  assert.equal(new Set(MODULES.map((m) => m.id)).size, MODULES.length);
  for (const m of MODULES) { assert.ok(m.overview.length > 200, m.id); assert.ok(m.concepts.length >= 4, m.id); for (const q of m.quiz) { assert.ok(q.answer >= 0 && q.answer < q.choices.length, q.q); assert.ok(q.why.length > 10, q.q); } }
  for (const id of ['alice', 'warhol', 'ebay']) assert.ok(CASES.some((c) => c.id === id), id);
  for (const c of CASES) { assert.match(c.links.justia, /^https:\/\/supreme\.justia\.com\/cases\/federal\/us\/\d+\/\d+\/$/); assert.match(c.links.lii, /^https:\/\/www\.law\.cornell\.edu\/supremecourt\/text\/\d+\/\d+$/); assert.ok(c.cite.includes(`${c.links.justia.split('/')[6]} U.S. ${c.links.justia.split('/')[7]}`), `${c.id}: link matches its citation`); }
  assert.equal(new Set(CHECK_IDS).size, CHECK_IDS.length);
});

test('backup files: made with everything, read back checked and summarized; others refused', async () => {
  const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  m.set('cc.lawschool', JSON.stringify({ schools: [{ id: 's1', name: 'Yale', state: 'CT', status: 'accepted' }] }));
  const st = S.blankStudy(); S.earn(st, 'brief', { xp: 40 }); st.briefs.push(S.newBrief('Erie')); m.set(S.STUDY_KEY, JSON.stringify(st));
  const { backupOf, readBackup } = await import('../web/apps/lawschool/law-settings.js');
  const file = JSON.stringify(backupOf());
  const back = readBackup(file); assert.equal(back.tracker.schools[0].status, 'admitted'); assert.equal(back.summary, '1 school and study progress (40 XP, 1 brief)');
  assert.equal(readBackup(JSON.stringify(backupOf({ study: false }))).study, null);
  assert.throws(() => readBackup('nope'), /JSON/); assert.throws(() => readBackup('{"format":"other"}'), /Law School backup/);
  delete globalThis.localStorage;
});

test('contrast in every theme: text and muted text on the background and cards, and the toast\'s text, at 4.5:1 or more; no text on the tint', async () => {
  await import('../web/theme.js'); const T = globalThis.ccTheme; const { readFileSync } = await import('node:fs');
  const bgs = T.PRESETS.map((p) => p.bg); for (let i = 0; i < 4096; i += 37) { const h = i.toString(16).padStart(3, '0'); bgs.push(`#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`); }
  for (const bg of bgs) {
    const v = T.palette(bg).vars; const c = (a, b) => T.contrast(T.parse(v[a]), T.parse(v[b]));
    for (const [a, b] of [['--text', '--surface'], ['--surface', '--text'], ['--muted', '--surface'], ['--muted', '--bg'], ['--text', '--bg']]) assert.ok(c(a, b) >= 4.5, `${bg}: ${a} on ${b} ${c(a, b).toFixed(2)}`);
  }
  const css = readFileSync(new URL('../web/apps/lawschool/lawschool.css', import.meta.url), 'utf8') + readFileSync(new URL('../web/apps/lawschool/study/study.css', import.meta.url), 'utf8');
  // (The tint only behind bars and the map's states, where there's no text, or overridden in Law School.)
  const tinted = [...css.matchAll(/([^{}]+)\{[^}]*background: var\(--idle-bg\)/g)].map((m) => m[1].trim().split('\n').pop());
  for (const sel of tinted) assert.ok(/ls-bar|law-state|law-dl|law-facts > div|law-chip/.test(sel) && !/\.ls-(stat|quest|back|why|orig|badge|choice)/.test(sel), `text on the tint: ${sel}`);
  assert.doesNotMatch(css.replace(/\.law-body button:disabled[^}]*}/, ''), /opacity:\s*0?\.\d/, 'no faded states (the one opacity: 1 undoes the app-wide fade)');
});
