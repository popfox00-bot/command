// Law School (`npm run test:web`): the upgrade from the first version (kept, backed up), the dashboard, decision fields,
// the admitted comparison; 1L Study (docket, quiz, flashcards, a brief, a drill, readiness, stats); Settings (backup, reset).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const WEB = resolve(import.meta.dirname, '../../web');
const BASE = '/command/web/';
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let server; let browser; let origin;
before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = path.startsWith(BASE) ? path.slice(BASE.length) || 'index.html' : null;
    try { res.writeHead(200, { 'content-type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(await readFile(join(WEB, rel))); } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
});
after(async () => { await browser?.close(); server?.close(); });

const OLD = { schools: [
  { id: 's1', name: 'Yale Law School', state: 'CT', lon: -72.93, lat: 41.31, status: 'accepted', notes: 'n', stats: {}, deadlines: [{ id: 'd1', label: 'Seat deposit', date: '2099-04-15' }] },
  { id: 's2', name: 'University of Colorado Law School', state: 'CO', lon: -105.27, lat: 40.01, status: 'pending', stats: {} },
  { id: 's3', name: 'Stanford Law School', state: 'CA', lon: -122.17, lat: 37.42, status: 'denied', stats: {} },
] };
async function open(seed = OLD) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  await context.route(/^https:\/\//, (r) => r.abort());
  await context.addInitScript((d) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); if (d) localStorage.setItem('cc.lawschool', JSON.stringify(d)); } }, seed);
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
}

test('Law School tracker: the first version\'s data upgraded in place (backed up), the dashboard, a decision\'s fields, a key date, the admitted schools compared', async () => {
  const { context, page, errors } = await open();
  await page.goto(`${origin}${BASE}index.html#/lawschool`);
  const dash = page.getByRole('region', { name: 'Dashboard' }); await dash.waitFor();
  assert.match(await dash.textContent(), /2decisions in1still waiting1admitted.*Seat deposit.*Yale Law School/);
  const kept = await page.evaluate(() => [JSON.parse(localStorage.getItem('cc.lawschool')), JSON.parse(localStorage.getItem('cc.lawschool.v1-backup'))]);
  assert.equal(kept[0].schemaVersion, 2); assert.deepEqual(kept[0].schools.map((s) => s.status), ['admitted', 'submitted', 'denied']); assert.equal(kept[0].schools[0].notes, 'n');
  assert.equal(kept[1].schools[0].status, 'accepted', 'the first version kept as it was');
  // A key date (an LSAT retake) shows in Coming up.
  await dash.getByRole('button', { name: /Key dates/ }).click();
  await dash.getByLabel('Key date name').fill('LSAT retake'); await dash.getByLabel('Key date', { exact: true }).fill('2099-01-09'); await dash.getByRole('button', { name: 'Add key date' }).click();
  await page.getByRole('region', { name: 'Dashboard' }).getByText('LSAT retake', { exact: true }).first().waitFor();
  // A school's decision: its status (9 to pick from), date, scholarship, deposit deadline, program notes.
  await page.getByRole('button', { name: 'University of Colorado Law School, Submitted' }).click();
  const card = page.getByRole('region', { name: 'University of Colorado Law School' }); await card.waitFor();
  assert.equal(await card.getByRole('group', { name: 'Result' }).getByRole('button').count(), 9);
  await card.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'Admitted' }).click();
  await page.getByText('University of Colorado Law School: Admitted.').waitFor();
  const card2 = page.getByRole('region', { name: 'University of Colorado Law School' });
  assert.match(await card2.getByLabel('University of Colorado Law School Decision date').inputValue(), /^\d{4}-\d\d-\d\d$/, 'the decision date filled in');
  await card2.getByLabel('University of Colorado Law School Scholarship ($ a year)').fill('45000'); await card2.getByLabel('University of Colorado Law School Scholarship ($ a year)').press('Tab');
  await card2.getByLabel('University of Colorado Law School seat deposit deadline').fill('2099-05-01'); await card2.getByLabel('University of Colorado Law School seat deposit deadline').dispatchEvent('change');
  await card2.getByLabel('University of Colorado Law School IP and tech program notes').fill('Silicon Flatirons'); await card2.getByLabel('University of Colorado Law School IP and tech program notes').press('Tab');
  // Compared: the biggest scholarship first.
  await page.getByRole('button', { name: '‹ All states' }).click();
  await page.getByRole('tab', { name: 'Compare (2)' }).click();
  const cmp = page.getByRole('region', { name: 'Admitted schools compared' }); await cmp.waitFor();
  assert.deepEqual(await cmp.locator('.law-cmp h3').allTextContents(), ['University of Colorado Law School', 'Yale Law School']);
  assert.match(await cmp.locator('.law-cmp').first().textContent(), /Scholarship \(a year\)\$45,000.*Seat deposit by.*2099/);
  assert.equal(await cmp.getByLabel('University of Colorado Law School IP and tech program notes').inputValue(), 'Silicon Flatirons');
  assert.deepEqual(errors, []); await context.close();
});

test('1L Study: the docket (the same after a reload), a quiz all right (XP, the docket\'s quiz quest), flashcards, a case brief (saved, searched), a writing drill, a readiness tick, stats and badges', async () => {
  const { context, page, errors } = await open();
  await page.goto(`${origin}${BASE}index.html#/lawschool`); await page.getByRole('tab', { name: '1L Study' }).click();
  const docket = page.getByRole('region', { name: 'Daily Docket' }); await docket.waitFor();
  const quests = await docket.locator('.ls-quest-text > span:first-child').allTextContents(); assert.equal(quests.length, 3);
  await page.reload(); await page.getByRole('region', { name: 'Daily Docket' }).waitFor();
  assert.deepEqual(await page.getByRole('region', { name: 'Daily Docket' }).locator('.ls-quest-text > span:first-child').allTextContents(), quests, 'the same docket after a reload');
  assert.match(page.url(), /#\/lawschool\/study$/);
  // A module's key concepts: each term and its explanation (not "[object HTMLElement]").
  await page.getByRole('button', { name: /How Law School Works/ }).first().click();
  await page.getByText('Key concepts').waitFor(); assert.equal(await page.locator('.ls-concepts dt').count(), 8); assert.doesNotMatch(await page.locator('.ls-concepts').textContent(), /\[object/);
  await page.locator('.ls-back').click();
  // The docket's quiz: answered all right.
  await page.getByRole('region', { name: 'Daily Docket' }).getByRole('button', { name: /^Go: Score 80%/ }).click();
  const quiz = page.locator('.ls-quiz'); await quiz.waitFor();
  const answers = await page.evaluate(async () => { const { MODULES } = await import('./apps/lawschool/study/content.js'); return Object.fromEntries(MODULES.flatMap((m) => m.quiz.map((q) => [q.q, q.choices[q.answer]]))); });
  for (let i = 0; i < 10; i++) {
    if (!(await page.locator('.ls-quiz').count())) break;
    const q = await page.locator('.ls-q').textContent(); await page.locator('.ls-choice', { hasText: answers[q] }).first().click();
    assert.equal(await page.locator('.ls-choice.right').count(), 1); assert.equal(await page.locator('.ls-choice[aria-disabled=true]').count() > 0, true, 'answered: no more taps, still full strength');
    await page.getByRole('button', { name: /Next question|See your score/ }).click();
  }
  await page.getByText(/right \(100%\)/).waitFor();
  await page.locator('.ls-toast', { hasText: '+20 XP' }).waitFor();
  // Flashcards: a few reviewed.
  await page.getByRole('button', { name: '‹ ' + (await page.locator('.ls-back').textContent()).replace('‹ ', '') }).click();
  await page.getByRole('button', { name: /^Flashcards \(/ }).click();
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: 'Show answer' }).click(); await page.getByRole('button', { name: i === 1 ? '✕ Didn\'t know' : '✓ Knew it' }).click(); }
  // A case brief, from the case list: saved (+40 XP), found by search.
  await page.getByRole('tab', { name: '1L Study' }).click(); await page.getByRole('tab', { name: 'Tracker' }).click(); await page.getByRole('tab', { name: '1L Study' }).click();
  await page.getByRole('button', { name: /Cases to brief/ }).click();
  const alice = page.locator('.ls-case', { hasText: 'Alice Corp. v. CLS Bank International' });
  assert.equal(await alice.getByRole('link', { name: 'Justia' }).getAttribute('href'), 'https://supreme.justia.com/cases/federal/us/573/208/');
  await alice.getByRole('button', { name: 'Brief this case' }).click();
  await page.getByLabel('Rule').fill('An abstract idea on a generic computer is not patent-eligible.'); await page.getByLabel('Issue').fill('Is intermediated settlement on a computer patentable?');
  await page.getByRole('button', { name: /Save brief/ }).click();
  await page.locator('.ls-toast', { hasText: '+40 XP' }).waitFor();
  await page.getByLabel('Search briefs').fill('generic computer'); assert.equal(await page.locator('.ls-briefs .ls-row').count(), 1);
  await page.getByLabel('Search briefs').fill('negligence'); await page.getByText('No brief matches that.').waitFor();
  // A writing drill: over the target refused, under it done.
  await page.locator('.ls-back').click(); await page.getByRole('button', { name: /Writing drills/ }).click(); await page.getByRole('button', { name: /^Drill 1/ }).click();
  await page.getByLabel('Your rewrite').fill('In order to make a determination as to whether the contract is enforceable, it is necessary for the court to engage.');
  await page.getByRole('button', { name: 'Done' }).click(); await page.locator('.ls-toast', { hasText: 'over the target' }).waitFor();
  await page.getByLabel('Your rewrite').fill('To decide whether the contract is enforceable, the court examines the parties\' conduct.');
  assert.match(await page.locator('.ls-count-line').textContent(), /^1[0-4] \/ 14 words$/);
  await page.getByRole('button', { name: 'Done' }).click(); await page.locator('.ls-toast', { hasText: '+25 XP' }).waitFor();
  // Readiness: a tick (+10 XP).
  await page.locator('.ls-back').click(); await page.getByRole('button', { name: /Readiness checklist/ }).click();
  await page.getByRole('checkbox', { name: /Give notice at work/ }).check(); await page.locator('.ls-toast', { hasText: '+10 XP' }).waitFor();
  // Home: the streak started, XP added up, the quiz quest done; stats and badges.
  await page.locator('.ls-back').click();
  const head = page.getByRole('region', { name: 'Your rank and streak' }); assert.match(await head.textContent(), /🔥 1/);
  const xp = Number((await head.locator('.ls-rank > span:last-child').textContent()).replace(/\D/g, '')); assert.ok(xp >= 20 + 40 + 25 + 10, `${xp} XP`); // (quiz, brief, drill, tick; the flashcard session was left part way, so no session XP)
  assert.match(await page.getByRole('region', { name: 'Daily Docket' }).locator('.ls-quest', { hasText: 'Score 80%' }).textContent(), /Done/);
  await page.getByRole('button', { name: /^📈|Stats/ }).last().click(); await page.getByText('Quiz accuracy by subject').waitFor();
  assert.match(await page.locator('.ls-acc').textContent(), /100%/);
  await page.locator('.ls-back').click(); await page.getByRole('button', { name: /Badges/ }).click();
  assert.match(await page.locator('.ls-badge.got').first().textContent(), /First Brief|Docket Cleared|Plain English/);
  const [kept, tracker] = await page.evaluate(() => [JSON.parse(localStorage.getItem('cc.lawschool.study')), JSON.parse(localStorage.getItem('cc.lawschool'))]);
  assert.equal(kept.schemaVersion, 1); assert.equal(kept.briefs.length, 1); assert.equal(tracker.schools.length, 3, 'the tracker untouched');
  assert.deepEqual(errors, []); await context.close();
});

test('Law School settings: export a backup, reset study progress (typed RESET; the tracker untouched), import the backup back', async () => {
  const { context, page, errors } = await open();
  await page.addInitScript(() => { if (!localStorage.getItem('cc.lawschool.study')) localStorage.setItem('cc.lawschool.study', JSON.stringify({ schemaVersion: 1, days: { '2026-12-01': { xp: 120, brief: 1 } }, briefs: [{ id: 'b1', title: 'Erie', facts: '', procedure: '', issue: '', holding: '', reasoning: '', rule: 'state law', notes: '', at: 1, upd: 1 }] })); });
  await page.goto(`${origin}${BASE}index.html#/lawschool/settings`);
  await page.getByRole('region', { name: 'Appearance' }).waitFor();
  // Appearance: dark, then back to the system's.
  await page.getByRole('radio', { name: 'Dark' }).click(); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await page.getByRole('radio', { name: 'System' }).click(); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme ?? null), null);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export everything' }).click()]);
  const backup = JSON.parse(readFileSync(await dl.path(), 'utf8')); assert.equal(backup.format, 'command-lawschool'); assert.equal(backup.tracker.schools.length, 3); assert.equal(backup.study.briefs.length, 1);
  // Reset: refused without RESET typed; then done.
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Reset study progress' }).click(); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cc.lawschool.study')).briefs.length), 1, 'not without RESET');
  await page.getByLabel('Type RESET to confirm').fill('RESET'); await page.getByRole('button', { name: 'Reset study progress' }).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('cc.lawschool.study')).briefs.length === 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cc.lawschool')).schools.length), 3, 'the tracker untouched');
  // Import the backup: back as it was.
  await page.getByLabel('Backup file to import').setInputFiles({ name: 'law.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByText(/Restored 3 schools and study progress \(120 XP, 1 brief\)/).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cc.lawschool.study')).briefs[0].title), 'Erie');
  await page.getByLabel('Backup file to import').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"nope"}') });
  await page.getByText('That isn\'t a Law School backup (made with Export in this tab).').waitFor();
  assert.deepEqual(errors, []); await context.close();
});
