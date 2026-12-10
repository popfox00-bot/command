// The assistant's understanding (assistant-core.js): what's said → the actions it could mean, scored; sure or not;
// several at once; loose matching for what a phone mishears; sums worked out without eval.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, understand, sum, plain, wordSim } from '../web/lib/assistant-core.js';

const ctx = {
  apps: [['world', 'World'], ['lawschool', 'Law School'], ['garage', 'Garage'], ['notes', 'Notes'], ['clock', 'Clock'], ['calculator', 'Calculator'], ['weather', 'Weather'], ['minecraft', 'Minecraft'], ['settings', 'Settings'], ['rap', 'Rap']].map(([id, name]) => ({ id, name, names: [name] })),
  schools: [{ id: 's1', name: 'Santa Clara University School of Law' }, { id: 's2', name: 'DU Sturm Law' }, { id: 's3', name: 'Yale Law School' }, { id: 's4', name: 'CU Boulder' }],
  games: [{ id: 'countries', name: 'Countries of the world', names: ['countries'] }, { id: 'flags', name: 'Flags of the world', names: ['flags'] }, { id: 'europe-capitals', name: 'Europe capitals', names: ['europe capitals', 'european capitals'] }],
  cards: [{ id: 'reminders', title: 'Reminders' }, { id: 'background', title: 'Background' }],
  places: [{ name: 'Japan', lon: 138, lat: 36 }, { name: 'Kenya', lon: 38, lat: 0 }],
};
const top = (q) => { const p = plan(q, ctx); return p.map((x) => ({ sure: x.sure, action: x.candidates[0]?.action })); };

test('the examples asked for: trivia, an app, a Law School result', () => {
  assert.deepEqual(top('start world countries trivia'), [{ sure: true, action: { kind: 'trivia', game: 'countries', start: true } }]);
  assert.deepEqual(top('open garage'), [{ sure: true, action: { kind: 'open', app: 'garage', hash: '#/garage' } }]);
  assert.deepEqual(top('change status in law school to accepted at Santa Clara'), [{ sure: true, action: { kind: 'law-status', school: 's1', status: 'admitted' } }]);
  assert.deepEqual(top('mark cu boulder as waitlisted')[0].action, { kind: 'law-status', school: 's4', status: 'waitlist' });
  assert.deepEqual(top('I got into Yale')[0].action, { kind: 'law-status', school: 's3', status: 'admitted' });
});

test('more actions: timer, stopwatch, sums, notes, groceries, fill-ups, reminders, the map, Settings', () => {
  assert.deepEqual(top('set a timer for five minutes')[0].action, { kind: 'timer', seconds: 300 });
  assert.deepEqual(top('timer for 1 hour and 30 minutes')[0].action, { kind: 'timer', seconds: 5400 });
  assert.deepEqual(top('start the stopwatch')[0].action, { kind: 'stopwatch', run: true });
  assert.equal(top('what is 12 times 4 plus 3')[0].action.value, 51);
  assert.deepEqual(top('add milk and eggs to my grocery list')[0].action, { kind: 'grocery', items: ['milk', 'eggs'] });
  assert.deepEqual(top('new note call mom tomorrow')[0].action, { kind: 'note', text: 'call mom tomorrow' });
  assert.deepEqual(top('log a fill up 12 gallons 45 dollars at 95000 miles')[0].action, { kind: 'fill', gallons: 12, cost: 45, miles: 95000 });
  assert.deepEqual(top('turn on reminders')[0].action, { kind: 'reminders', on: true });
  assert.equal(top('show japan on the map')[0].action.place, 'Japan');
  assert.deepEqual(top('open reminders settings'), [{ sure: true, action: { kind: 'settings', card: 'reminders' } }]);
});

test('several at once; misheard words; not sure → asked', () => {
  const p = top('open world then start flags trivia'); assert.equal(p.length, 2); assert.equal(p[0].action.app, 'world'); assert.equal(p[1].action.game, 'flags'); assert.ok(p.every((x) => x.sure));
  assert.equal(top('open calculater')[0].action.app, 'calculator');
  assert.equal(top('play european capitals')[0].action.game, 'europe-capitals');
  const unsure = plan('open', ctx)[0]; assert.equal(unsure.sure, false);
  const vague = plan('something about the weather and minecraft', ctx)[0]; assert.equal(vague.sure, false); assert.ok(vague.candidates.length >= 2);
});

test('the pieces: plain text, word likeness, sums (no eval)', () => {
  assert.equal(plain('Set a timer for twenty-five minutes!'), 'set a timer for 25 minutes');
  assert.ok(wordSim('calculator', 'calculater') > 0.6); assert.equal(wordSim('cat', 'car'), 0);
  assert.equal(sum('18 percent of 64'), 11.52); assert.equal(sum('2 plus 3 times 4'), 14); assert.equal(sum('10 divided by 4'), 2.5);
  assert.equal(sum('open garage'), null); assert.equal(sum('alert(1)'), null); assert.equal(understand('', ctx).length, 0);
});
