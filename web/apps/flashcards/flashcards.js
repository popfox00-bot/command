// Flash Cards (Productivity): decks to study. Make cards by hand (a front and a back, a picture on either side), or
// bring your own study material: a CSV or spreadsheet export, a Quizlet or Anki export (tab-separated), pasted lines
// ("term - definition"), a photo of your notes (read on the phone), or a deck file someone shared. Study a card at a
// time (tap to flip; "Got it" sends it further away, "Again" brings it back: spaced repetition), or take a multiple
// choice quiz; either side first. Share a deck as a file or CSV. Kept on this phone. flashcards-core.js has the rules.
import { css, el, fill, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { icon } from '../../lib/icon.js';
import { record } from '../../lib/activity-mod.js';
import { canShareFiles, shareFiles, downloadBlob } from '../../lib/files.js';
import { newDeck, newCard, parseCards, parseDeckFile, deckFile, deckCsv, review, dueCards, stats, choicesFor, shuffled } from './flashcards-core.js';

css(new URL('./flashcards.css', import.meta.url));
export const KEY = 'cc.flashcards';
const imgKey = (id, side) => `flash.img.${id}.${side}`;

/** A picture made light (at most 1000 px) for a card. */
async function shrink(file, max = 1000) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}

export function mount(host) {
  const data = { decks: [], removed: [], ...(store.json(KEY, null) ?? {}) };
  const save = () => { store.set(KEY, JSON.stringify(data)); };
  let view = { name: 'home' }; let msg = ''; const urls = new Map();
  const root = el('div', { class: 'fc2' }); host.append(root);
  const deckOf = (id) => data.decks.find((d) => d.id === id);
  const go = (v) => { view = v; msg = ''; draw(); window.scrollTo?.(0, 0); };
  const pic = (card, side) => { const has = side === 'front' ? card.imgF : card.imgB; if (!has) return null; const k = imgKey(card.id, side); const node = el('img', { class: 'fc2-img', alt: '' }); if (urls.has(k)) node.src = urls.get(k); else idb.get(k).then((b) => { if (b) { const u = URL.createObjectURL(b); urls.set(k, u); node.src = u; } }); return node; };

  // ---------- decks ----------
  function homeView() {
    const name = el('input', { type: 'text', maxlength: '60', placeholder: 'New deck name (Spanish verbs, Bio exam…)', 'aria-label': 'New deck name' });
    return [
      el('section', { class: 'card', 'aria-label': 'Decks' },
        el('div', { class: 'card-head' }, el('h2', { text: `Decks${data.decks.length ? ` · ${data.decks.length}` : ''}` }), el('button', { type: 'button', class: 'btn small-btn', text: '⬆ Import', onclick: () => go({ name: 'import' }) })),
        data.decks.length ? el('ul', { class: 'fc2-decks' }, data.decks.map((d) => { const s = stats(d); return el('li', {}, el('button', { type: 'button', class: 'fc2-deck', onclick: () => go({ name: 'deck', id: d.id }) },
          el('strong', { text: d.name }), el('span', { class: 'small muted', text: `${s.total} card${s.total === 1 ? '' : 's'} · ${s.learned} learned` }),
          s.due + s.fresh ? el('span', { class: 'fc2-due', text: `${s.due + s.fresh} to study` }) : el('span', { class: 'fc2-done small', text: 'All caught up' }))); }))
          : el('p', { class: 'small muted', text: 'Make a deck, or import your study material: a spreadsheet (CSV), a Quizlet or Anki export, a list of "term - definition" lines, or a photo of your notes.' }),
        el('form', { class: 'row wrap fc2-new', onsubmit: (e) => { e.preventDefault(); const d = newDeck(name.value || 'New deck'); data.decks.push(d); save(); go({ name: 'deck', id: d.id, adding: true }); } }, name, el('button', { type: 'submit', class: 'btn primary', text: '＋ New deck' }))),
    ];
  }

  // ---------- one deck ----------
  function deckView(d) {
    const s = stats(d); const front = el('textarea', { rows: 2, maxlength: '500', placeholder: 'Front (term, question)', 'aria-label': 'Front' }); const back = el('textarea', { rows: 2, maxlength: '1000', placeholder: 'Back (definition, answer)', 'aria-label': 'Back' });
    const files = { front: null, back: null };
    const picker = (side) => { const i = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { files[side] = i.files[0] ?? null; lbl.textContent = files[side] ? `🖼 ${files[side].name}` : `🖼 Picture on the ${side}`; } }); const lbl = el('button', { type: 'button', class: 'btn small-btn ghost', text: `🖼 Picture on the ${side}`, onclick: () => i.click() }); return [i, lbl]; };
    const exportAs = async (kind) => { const name = `${d.name}.${kind === 'csv' ? 'csv' : 'json'}`; const blob = new Blob([kind === 'csv' ? deckCsv(d) : deckFile(d)], { type: kind === 'csv' ? 'text/csv' : 'application/json' }); const f = new File([blob], name, { type: blob.type }); if (canShareFiles([f])) { try { await shareFiles([f], d.name); } catch { /* closed */ } } else downloadBlob(blob, name); };
    return [
      el('section', { class: 'card fc2-head', 'aria-label': d.name },
        el('button', { type: 'button', class: 'linkish', text: '‹ Decks', onclick: () => go({ name: 'home' }) }),
        el('div', { class: 'card-head' }, (() => { const i = el('input', { type: 'text', class: 'fc2-name', value: d.name, maxlength: '60', 'aria-label': 'Deck name' }); i.addEventListener('change', () => { d.name = i.value.trim() || d.name; d.edited = Date.now(); save(); }); return i; })()),
        el('div', { class: 'fc2-tiles' }, ...[['Cards', s.total], ['Learned', s.learned], ['To study', s.due + s.fresh]].map(([k, v]) => el('div', { class: 'fc2-tile' }, el('strong', { text: String(v) }), el('span', { class: 'small muted', text: k })))),
        el('div', { class: 'row wrap' },
          el('button', { type: 'button', class: 'btn primary', disabled: !s.total ? true : null, text: '📚 Study', onclick: () => go({ name: 'study', id: d.id, queue: (dueCards(d).length ? dueCards(d) : shuffled(d.cards)).map((c) => c.id), at: 0, flip: false, reverse: !!view.reverse, done: 0, got: 0 }) }),
          el('button', { type: 'button', class: 'btn', disabled: s.total < 2 ? true : null, text: '✅ Quiz', onclick: () => go({ name: 'quiz', id: d.id, queue: shuffled(d.cards).slice(0, 20).map((c) => c.id), at: 0, score: 0, picked: null, reverse: !!view.reverse }) }),
          el('label', { class: 'row small' }, (() => { const c = el('input', { type: 'checkbox', checked: view.reverse ? true : null, 'aria-label': 'Back first' }); c.addEventListener('change', () => { view.reverse = c.checked; }); return c; })(), ' Back first')),
        msg ? el('p', { class: 'small fc2-msg', role: 'status', text: msg }) : null),
      el('section', { class: 'card', 'aria-label': 'Add a card' }, el('h3', { text: 'Add a card' }), front, back,
        el('div', { class: 'row wrap' }, ...picker('front'), ...picker('back')),
        el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Add card', onclick: async () => {
          if (!front.value.trim() && !files.front) { front.focus(); return; }
          const c = newCard(front.value, back.value);
          for (const side of ['front', 'back']) if (files[side]) { await idb.set(imgKey(c.id, side), await shrink(files[side])); c[side === 'front' ? 'imgF' : 'imgB'] = true; }
          d.cards.push(c); d.edited = Date.now(); save(); msg = 'Card added.'; view.adding = true; draw(); root.querySelector('[aria-label="Front"]')?.focus();
        } }), el('button', { type: 'button', class: 'btn ghost', text: '⬆ Import into this deck', onclick: () => go({ name: 'import', into: d.id }) }))),
      d.cards.length ? el('section', { class: 'card', 'aria-label': 'Cards' }, el('h3', { text: `Cards · ${d.cards.length}` }),
        el('ul', { class: 'fc2-cards' }, d.cards.map((c) => el('li', {}, el('div', { class: 'fc2-cardtext' }, el('strong', { text: c.front || '(picture)' }), el('span', { class: 'small muted', text: c.back })),
          el('span', { class: `small fc2-box b${Math.min(c.box ?? 0, 5)}`, title: 'How well you know it', text: c.seen ? '●'.repeat(Math.min(5, c.box)) || '○' : 'new' }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${c.front}`, text: '✕', onclick: async () => { d.cards = d.cards.filter((x) => x !== c); for (const sd of ['front', 'back']) await idb.del(imgKey(c.id, sd)); save(); draw(); } }))))) : null,
      el('section', { class: 'card', 'aria-label': 'Share' }, el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn small-btn', disabled: !d.cards.length ? true : null, text: 'Share deck file', onclick: () => exportAs('json') }),
        el('button', { type: 'button', class: 'btn small-btn', disabled: !d.cards.length ? true : null, text: 'Save as CSV', onclick: () => exportAs('csv') }),
        el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Reset progress', onclick: () => { if (!confirm('Start this deck over (every card new again)?')) return; d.cards = d.cards.map((c) => ({ ...c, box: 0, due: 0, seen: 0, right: 0, wrong: 0 })); save(); draw(); } }),
        el('button', { type: 'button', class: 'btn small-btn ghost fc2-danger', text: 'Delete deck', onclick: async () => { if (!confirm(`Delete ${d.name}?`)) return; for (const c of d.cards) for (const sd of ['front', 'back']) await idb.del(imgKey(c.id, sd)); data.decks = data.decks.filter((x) => x !== d); data.removed.push(d.id); save(); go({ name: 'home' }); } }))),
    ];
  }

  // ---------- studying: flip, then Got it or Again ----------
  function studyView(d) {
    const c = d.cards.find((x) => x.id === view.queue[view.at]);
    if (!c) return [el('section', { class: 'card fc2-finish', 'aria-label': 'Done' }, el('h2', { text: '🎉 Done for now' }), el('p', { text: `${view.done} card${view.done === 1 ? '' : 's'} studied · ${view.got} known.` }), el('p', { class: 'small muted', text: 'Cards you missed come back now; the ones you knew come back in a day, then 2, 4, 8, 16 and 32 days as you keep getting them.' }), el('button', { type: 'button', class: 'btn primary', text: 'Back to the deck', onclick: () => go({ name: 'deck', id: d.id }) }))];
    const [a, b] = view.reverse ? ['back', 'front'] : ['front', 'back'];
    const answer = (right) => {
      const i = d.cards.indexOf(c); d.cards[i] = review(c, right); save(); record('flashcards:review'); view.done++; if (right) view.got++;
      if (!right) view.queue.push(c.id); // (missed: again before the end)
      view.at++; view.flip = false; draw();
    };
    return [el('section', { class: 'fc2-study', 'aria-label': 'Study' },
      el('div', { class: 'row space' }, el('button', { type: 'button', class: 'linkish', text: `‹ ${d.name}`, onclick: () => go({ name: 'deck', id: d.id }) }), el('span', { class: 'small muted', text: `${view.at + 1} of ${view.queue.length}` })),
      el('button', { type: 'button', class: `fc2-flip${view.flip ? ' flipped' : ''}`, 'aria-label': view.flip ? `Answer: ${c[b]}` : `Card: ${c[a]}. Tap to see the answer`, onclick: () => { view.flip = !view.flip; draw(); } },
        el('div', { class: 'fc2-face fc2-front' }, el('span', { class: 'fc2-side small', text: view.reverse ? 'Back' : 'Front' }), pic(c, a), el('p', { class: 'fc2-face-text', text: c[a] }), el('span', { class: 'small muted', text: 'Tap to flip' })),
        el('div', { class: 'fc2-face fc2-back' }, el('span', { class: 'fc2-side small', text: view.reverse ? 'Front' : 'Back' }), pic(c, b), el('p', { class: 'fc2-face-text', text: c[b] || '(no answer written)' }))),
      view.flip ? el('div', { class: 'fc2-answer' }, el('button', { type: 'button', class: 'btn fc2-again', onclick: () => answer(false) }, icon('rotate-ccw', { size: 18 }), ' Again'), el('button', { type: 'button', class: 'btn primary fc2-got', onclick: () => answer(true) }, icon('check', { size: 18 }), ' Got it'))
        : el('div', { class: 'fc2-answer' }, el('button', { type: 'button', class: 'btn primary', text: 'Show answer', onclick: () => { view.flip = true; draw(); } })))];
  }

  // ---------- a quiz: four choices ----------
  function quizView(d) {
    const c = d.cards.find((x) => x.id === view.queue[view.at]);
    if (!c) return [el('section', { class: 'card fc2-finish', 'aria-label': 'Quiz done' }, el('h2', { text: `${view.score} / ${view.queue.length}` }), el('p', { text: view.score === view.queue.length ? 'Perfect!' : view.score / view.queue.length >= 0.7 ? 'Nice work.' : 'Keep studying: the ones you missed come up first next time.' }), el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Again', onclick: () => go({ ...view, queue: shuffled(d.cards).slice(0, 20).map((x) => x.id), at: 0, score: 0, picked: null }) }), el('button', { type: 'button', class: 'btn ghost', text: 'Back to the deck', onclick: () => go({ name: 'deck', id: d.id }) })))];
    const [a, b] = view.reverse ? ['back', 'front'] : ['front', 'back'];
    view.choices ??= {}; const ch = (view.choices[c.id] ??= choicesFor(c, d, b));
    const pick = (x) => { if (view.picked != null) return; view.picked = x; const right = x === c[b]; if (right) view.score++; const i = d.cards.indexOf(c); d.cards[i] = review(c, right); save(); record('flashcards:review'); draw(); };
    return [el('section', { class: 'fc2-study', 'aria-label': 'Quiz' },
      el('div', { class: 'row space' }, el('button', { type: 'button', class: 'linkish', text: `‹ ${d.name}`, onclick: () => go({ name: 'deck', id: d.id }) }), el('span', { class: 'small muted', text: `${view.at + 1} of ${view.queue.length} · ${view.score} right` })),
      el('div', { class: 'fc2-q' }, pic(c, a), el('p', { class: 'fc2-face-text', text: c[a] })),
      el('div', { class: 'fc2-choices' }, ch.map((x) => el('button', { type: 'button', class: `fc2-choice${view.picked != null ? (x === c[b] ? ' right' : x === view.picked ? ' wrong' : '') : ''}`, disabled: view.picked != null ? true : null, text: x, onclick: () => pick(x) }))),
      view.picked != null ? el('button', { type: 'button', class: 'btn primary', text: view.at + 1 < view.queue.length ? 'Next ›' : 'See score', onclick: () => { view.at++; view.picked = null; draw(); } }) : null)];
  }

  // ---------- importing study material ----------
  function importView() {
    const into = view.into ? deckOf(view.into) : null;
    const box = el('textarea', { rows: 6, class: 'fc2-paste', 'aria-label': 'Study material', placeholder: 'Paste cards, one a line:\nmitochondria - the powerhouse of the cell\nhola: hello\n\nor tab-separated (Quizlet, Anki), or CSV' }); if (view.text) box.value = view.text;
    const file = el('input', { type: 'file', accept: '.csv,.tsv,.txt,.json,text/*,application/json', hidden: true, onchange: async () => {
      const f = file.files[0]; file.value = ''; if (!f) return; const text = await f.text(); const deck = parseDeckFile(text);
      if (deck) { view.found = deck.cards.map((c) => ({ ...c, keep: true })); view.deckName = deck.name; } else { view.found = parseCards(text).map((c) => ({ ...c, keep: true })); view.deckName = f.name.replace(/\.[^.]+$/, ''); }
      msg = view.found.length ? `Found ${view.found.length} cards in ${f.name}.` : `No cards found in ${f.name}.`; draw();
    } });
    const photo = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const f = photo.files[0]; photo.value = ''; if (!f) return; msg = 'Reading your notes on the phone…'; draw();
      try { const { textFromImage } = await import('../rap/rap-import.js'); const text = await textFromImage(f, (p) => { const s = root.querySelector('.fc2-msg'); if (s) s.textContent = `Reading your notes… ${Math.round(p * 100)}%`; }); view.text = text; view.found = parseCards(text).map((c) => ({ ...c, keep: true })); view.deckName = 'Notes'; msg = view.found.length ? `Read ${view.found.length} cards from the photo: check them below (the text is in the box above to fix).` : 'Couldn\'t find term–definition pairs: the text read is in the box to fix.'; } catch (e) { msg = `Couldn't read it: ${e.message}`; }
      draw();
    } });
    const found = view.found ?? [];
    return [el('section', { class: 'card', 'aria-label': 'Import' },
      el('button', { type: 'button', class: 'linkish', text: into ? `‹ ${into.name}` : '‹ Decks', onclick: () => go(into ? { name: 'deck', id: into.id } : { name: 'home' }) }),
      el('h2', { text: into ? `Import into ${into.name}` : 'Import study material' }), box,
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Read pasted text', onclick: () => { view.text = box.value; view.found = parseCards(box.value).map((c) => ({ ...c, keep: true })); msg = view.found.length ? `Found ${view.found.length} cards.` : 'No cards found: one a line, like "term - definition".'; draw(); } }),
        file, el('button', { type: 'button', class: 'btn', text: '📄 A file (CSV, TXT, deck)', onclick: () => file.click() }),
        photo, el('button', { type: 'button', class: 'btn', text: '📷 Photo of notes', onclick: () => photo.click() })),
      el('p', { class: 'small muted', text: 'Works with spreadsheets saved as CSV (front, back), Quizlet exports (tab between term and definition), Anki notes exported as text, a deck file shared from this app, or lines like "term - definition" or "term: definition".' }),
      msg ? el('p', { class: 'small fc2-msg', role: 'status', text: msg }) : null),
      found.length ? el('section', { class: 'card', 'aria-label': 'Cards found' }, el('h3', { text: `Cards found · ${found.filter((c) => c.keep).length}` }),
        el('ul', { class: 'fc2-found' }, found.slice(0, 500).map((c) => el('li', {}, el('input', { type: 'checkbox', checked: c.keep ? true : null, 'aria-label': `Keep ${c.front}`, onchange: (e) => { c.keep = e.target.checked; } }),
          el('input', { type: 'text', value: c.front, 'aria-label': 'Front', onchange: (e) => { c.front = e.target.value; } }), el('input', { type: 'text', value: c.back, 'aria-label': 'Back', onchange: (e) => { c.back = e.target.value; } })))),
        el('button', { type: 'button', class: 'btn primary', text: into ? `Add to ${into.name}` : 'Make the deck', onclick: () => {
          const keep = found.filter((c) => c.keep && c.front.trim()); if (!keep.length) return;
          const d = into ?? newDeck(view.deckName || 'Imported deck'); if (!into) data.decks.push(d);
          const have = new Set(d.cards.map((c) => c.front.toLowerCase())); let n = 0;
          for (const c of keep) if (!have.has(c.front.toLowerCase())) { d.cards.push(newCard(c.front, c.back)); have.add(c.front.toLowerCase()); n++; }
          d.edited = Date.now(); save(); go({ name: 'deck', id: d.id }); msg = `Added ${n} card${n === 1 ? '' : 's'}${keep.length > n ? ` (${keep.length - n} already there)` : ''}.`; draw();
        } })) : null];
  }

  function draw() {
    const d = view.id ? deckOf(view.id) : null; if (['deck', 'study', 'quiz'].includes(view.name) && !d) view = { name: 'home' };
    fill(root, ...(view.name === 'deck' ? deckView(d) : view.name === 'study' ? studyView(d) : view.name === 'quiz' ? quizView(d) : view.name === 'import' ? importView() : homeView()));
  }
  const onLayout = () => { const f = store.json(KEY, null); if (f?.decks && view.name === 'home') { data.decks = f.decks; data.removed = f.removed ?? []; draw(); } };
  addEventListener('cc-layout', onLayout);
  draw();
  return () => { removeEventListener('cc-layout', onLayout); for (const u of urls.values()) URL.revokeObjectURL(u); };
}
