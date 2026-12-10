// Video Shorts' timing and music, and Flash Cards' imports, spaced repetition and quiz choices (no screen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, SIZES, slotAt, sinceBeat, easeOut } from '../web/apps/shorts/shorts-anim.js';
import { TRACKS, beatsOf } from '../web/apps/shorts/shorts-audio.js';
import { parseCards, parseDeckFile, deckFile, deckCsv, splitCsv, newDeck, newCard, review, dueCards, stats, choicesFor, BOX_DAYS } from '../web/apps/flashcards/flashcards-core.js';

test('Video Shorts: each photo gets an equal share of the 10 s; beats on the tempo; presets, shapes and tracks', () => {
  assert.deepEqual(slotAt(0, 4), { i: 0, p: 0, start: 0, len: 2.5 }); assert.equal(slotAt(9.99, 4).i, 3); assert.equal(slotAt(5, 4).i, 2); assert.equal(slotAt(3, 1).i, 0);
  assert.deepEqual(beatsOf(120, 2), [0, 0.5, 1, 1.5]); assert.equal(beatsOf(118, 10).length, 20);
  assert.deepEqual(sinceBeat(1.2, [0, 0.5, 1, 1.5]), { since: 1.2 - 1, k: 2 });
  assert.equal(easeOut(0), 0); assert.equal(easeOut(1), 1); assert.ok(easeOut(0.5) > 0.5);
  assert.ok(PRESETS.length >= 8 && SIZES.length === 3 && TRACKS.length >= 7);
  for (const [, , w, h] of SIZES) assert.ok(w % 2 === 0 && h % 2 === 0, 'even sizes for H.264');
});

test('Flash Cards: cards from tab-separated (Quizlet, Anki), CSV with quotes and a header, and typed lines', () => {
  assert.deepEqual(parseCards('hola\thello\nadiós\tgoodbye'), [{ front: 'hola', back: 'hello' }, { front: 'adiós', back: 'goodbye' }]);
  assert.deepEqual(parseCards('term,definition\n"mitochondria","the powerhouse, of the cell"\natom,smallest unit'), [{ front: 'mitochondria', back: 'the powerhouse, of the cell' }, { front: 'atom', back: 'smallest unit' }]);
  assert.deepEqual(parseCards('1. photosynthesis - plants making food from light\nH2O: water\nCa = calcium'), [{ front: 'photosynthesis', back: 'plants making food from light' }, { front: 'H2O', back: 'water' }, { front: 'Ca', back: 'calcium' }]);
  assert.deepEqual(parseCards('Mitosis\nCell division into two\nMeiosis\nDivision into four sex cells'), [{ front: 'Mitosis', back: 'Cell division into two' }, { front: 'Meiosis', back: 'Division into four sex cells' }], 'a term line, then its definition');
  assert.deepEqual(splitCsv('a,"b ""c""",d\n1,2,3'), [['a', 'b "c"', 'd'], ['1', '2', '3']]); assert.deepEqual(parseCards(''), []);
});

test('Flash Cards: a deck file and CSV round-trip; spaced repetition; what to study; quiz choices', () => {
  const d = newDeck('Bio'); d.cards.push(newCard('atom', 'smallest unit'), newCard('cell', 'basic unit of life, "the" building block'), newCard('gene', 'unit of heredity'), newCard('DNA', 'genetic code'));
  const back = parseDeckFile(deckFile(d)); assert.equal(back.name, 'Bio'); assert.deepEqual(back.cards.map((c) => c.front), ['atom', 'cell', 'gene', 'DNA']);
  assert.deepEqual(parseCards(deckCsv(d)).map((c) => c.back), d.cards.map((c) => c.back), 'CSV round-trip, quotes and all');
  assert.equal(parseDeckFile('not json'), null); assert.equal(parseDeckFile('{"cards":[{"term":"a","definition":"b"}]}').cards[0].back, 'b');
  const now = 1e12; let c = review(d.cards[0], true, now); assert.equal(c.box, 1); assert.equal(c.due, now + BOX_DAYS[1] * 86400000);
  c = review(review(c, true, now), true, now); assert.equal(c.box, 3); c = review(c, false, now); assert.equal(c.box, 1); assert.equal(c.due, now); assert.equal(c.wrong, 1);
  d.cards[0] = review(d.cards[0], false, now - 1); d.cards[1] = review(d.cards[1], true, now);
  assert.deepEqual(dueCards(d, now).map((x) => x.front), ['atom', 'gene', 'DNA'], 'due first, then new; known ones later');
  assert.deepEqual(stats(d, now), { total: 4, learned: 0, due: 1, fresh: 2 });
  const ch = choicesFor(d.cards[2], d, 'back', () => 0.3); assert.equal(ch.length, 4); assert.ok(ch.includes('unit of heredity')); assert.equal(new Set(ch).size, 4);
});
