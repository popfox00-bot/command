// Flash Cards' rules, apart from the screen: decks of cards (a front and a back, each with an optional picture), read
// from what you bring (a spreadsheet saved as CSV, a tab-separated export from Quizlet or Anki, typed or pasted lines
// "term - definition", the text read off a photo of your notes, or a deck file shared from this app), spaced
// repetition (a card you know comes back later and later, one you miss comes back now), and quiz choices.

const DAY = 86400000;
export const BOX_DAYS = [0, 1, 2, 4, 8, 16, 32];
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const clean = (s) => String(s ?? '').replace(/\r/g, '').trim();

export const newDeck = (name = 'New deck') => ({ id: uid('d'), name: clean(name).slice(0, 60) || 'New deck', cards: [], added: Date.now(), edited: Date.now() });
export const newCard = (front = '', back = '', extra = {}) => ({ id: uid('c'), front: clean(front).slice(0, 500), back: clean(back).slice(0, 1000), box: 0, due: 0, seen: 0, right: 0, wrong: 0, ...extra });

/** A CSV line split into fields (quotes, doubled quotes and commas inside quotes handled); `sep` a single character. */
export function splitCsv(text, sep = ',') {
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (ch === '"') q = false; else f += ch; continue; }
    if (ch === '"' && !f) q = true; else if (ch === sep) { row.push(f); f = ''; } else if (ch === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (ch !== '\r') f += ch;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

/**
 * Cards from text: tab-separated (Quizlet's and Anki's exports), CSV (a spreadsheet; a first row of "front, back" or
 * "term, definition" is a header), or one card a line split at " - ", " – ", " — ", ": " or "=". Lines that don't
 * split are paired: a term line, then its definition. → [{ front, back }].
 */
export function parseCards(text) {
  const t = String(text ?? '').replace(/\r\n?/g, '\n').trim(); if (!t) return [];
  const lines = t.split('\n').filter((l) => l.trim());
  const share = (re) => lines.filter((l) => re.test(l)).length / lines.length;
  let pairs;
  if (share(/\t/) >= 0.6) pairs = splitCsv(t, '\t').map((r) => [r[0], r.slice(1).join(' ')]);
  else if (share(/^("[^"]*"|[^,]+),/) >= 0.8 && !lines.some((l) => / [-–—] |: /.test(l) && !/,/.test(l))) pairs = splitCsv(t, ',').map((r) => [r[0], r.slice(1).join(', ')]);
  else {
    pairs = []; let pending = null;
    for (const raw of lines) {
      const l = raw.replace(/^\s*(?:\d{1,3}[.)]|[-*•])\s+/, '');
      const m = l.match(/^(.+?)\s+[-–—]\s+(.+)$/) ?? l.match(/^([^:]{1,80}):\s+(.+)$/) ?? l.match(/^(.+?)\s*=\s*(.+)$/);
      if (m) { if (pending) { pairs.push([pending, '']); pending = null; } pairs.push([m[1], m[2]]); } else if (pending) { pairs.push([pending, l]); pending = null; } else pending = l;
    }
    if (pending) pairs.push([pending, '']);
  }
  const header = (p) => /^(front|term|word|question|q)$/i.test(clean(p[0])) && /^(back|definition|meaning|answer|a)$/i.test(clean(p[1]));
  return pairs.filter((p, i) => clean(p[0]) && !(i === 0 && header(p))).map(([f, b]) => ({ front: clean(f), back: clean(b) }));
}

/** A deck shared from this app (JSON), or a bare list of { front, back }. → { name, cards: [{ front, back }] } or null. */
export function parseDeckFile(text) {
  try {
    const j = JSON.parse(text); const list = Array.isArray(j) ? j : j?.cards; if (!Array.isArray(list)) return null;
    const cards = list.map((c) => ({ front: clean(c.front ?? c.term ?? c.question), back: clean(c.back ?? c.definition ?? c.answer) })).filter((c) => c.front);
    return cards.length ? { name: clean(j.name) || 'Imported deck', cards } : null;
  } catch { return null; }
}
/** A deck as a file to share (no pictures, no progress). */
export const deckFile = (deck) => JSON.stringify({ app: 'Command Flash Cards', version: 1, name: deck.name, cards: deck.cards.map((c) => ({ front: c.front, back: c.back })) }, null, 1);
/** A deck as CSV (opens in any spreadsheet, imports into Quizlet and Anki). */
export const deckCsv = (deck) => ['front,back', ...deck.cards.map((c) => [c.front, c.back].map((x) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(','))].join('\n');

/** A card after an answer: up a box (later and later) if known, back to the first (now) if not. */
export function review(card, right, now = Date.now()) {
  const box = right ? Math.min(BOX_DAYS.length - 1, (card.box ?? 0) + 1) : 1;
  return { ...card, box, due: now + (right ? BOX_DAYS[box] * DAY : 0), seen: (card.seen ?? 0) + 1, right: (card.right ?? 0) + (right ? 1 : 0), wrong: (card.wrong ?? 0) + (right ? 0 : 1), last: now };
}
/** Cards to study now: never seen, or due, the most overdue first, then new ones in order. */
export const dueCards = (deck, now = Date.now()) => [...deck.cards.filter((c) => c.seen && c.due <= now).sort((a, b) => a.due - b.due), ...deck.cards.filter((c) => !c.seen)];
/** "Learned": answered right enough times to be in box 3 or higher. */
export const learned = (c) => (c.box ?? 0) >= 3;
/** A deck's numbers: { total, learned, due, fresh }. */
export function stats(deck, now = Date.now()) { return { total: deck.cards.length, learned: deck.cards.filter(learned).length, due: deck.cards.filter((c) => c.seen && c.due <= now).length, fresh: deck.cards.filter((c) => !c.seen).length }; }

/** Four choices for a card (its answer and three others from the deck), in a random order. */
export function choicesFor(card, deck, side = 'back', rand = Math.random) {
  const others = [...new Set(deck.cards.filter((c) => c.id !== card.id).map((c) => c[side]).filter((x) => x && x !== card[side]))];
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const out = [card[side], ...others.slice(0, 3)];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/** A list shuffled (a copy). */
export const shuffled = (list, rand = Math.random) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
