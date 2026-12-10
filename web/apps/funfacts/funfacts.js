// Fun Facts (Creativity): more than 2,000 cards to swipe through, one short fact each, in 19 categories. Swipe left
// for the next card and right to go back (or the arrows, or ← → on a keyboard); ♥ (or a double tap) keeps one in
// Favorites. Categories narrows the deck to the ones you pick; Shuffle mixes it (and stays mixed the same way until
// you shuffle again). Where you were is kept. Everything is on the phone; favourites go with your layout to your other
// devices. funfacts-core.js has the rules; data/ the cards.
import { css, el, fill, store } from '../../lib/dom.js';
import { icon } from '../../lib/icon.js';
import { CATEGORIES, catOf, deck, counts, view, indexOf, toggleFav, loadState } from './funfacts-core.js';

css(new URL('./funfacts.css', import.meta.url));
export const KEY = 'cc.funfacts';

export function mount(host) {
  const s = loadState(store.json(KEY, null));
  const cards = deck(); const n = counts(cards);
  const save = () => { store.set(KEY, JSON.stringify(s)); };
  let list = []; let i = 0; let picking = false; let msg = '';
  const root = el('div', { class: 'ff' }); host.append(root);
  const rebuild = (keepId = s.at) => { list = view(cards, { cats: s.cats, favs: s.mode === 'favs' ? s.favs : null, shuffle: s.shuffle, seed: s.seed }); i = indexOf(list, keepId); };
  const go = (to) => { if (!list.length) return; i = (to + list.length) % list.length; s.at = list[i].id; s.seen++; save(); drawCard(); };
  const fav = (id) => { s.favs = toggleFav(s.favs, id); save(); if (s.mode === 'favs') { const keep = list[i + 1]?.id ?? list[i - 1]?.id; rebuild(keep); } drawTop(); drawCard(); };

  // ---------- the top: all or favourites, categories, shuffle ----------
  const top = el('div', { class: 'ff-top' });
  function drawTop() {
    const picked = s.cats.length;
    fill(top,
      el('div', { class: 'segmented ff-mode', role: 'tablist', 'aria-label': 'Which cards' }, [['all', `All facts`], ['favs', `Favorites${s.favs.length ? ` · ${s.favs.length}` : ''}`]].map(([id, t]) => el('button', { type: 'button', role: 'tab', class: `seg${s.mode === id ? ' active' : ''}`, 'aria-selected': String(s.mode === id), text: t, onclick: () => { if (s.mode === id) return; s.mode = id; save(); rebuild(null); drawTop(); drawCard(); } }))),
      el('div', { class: 'ff-tools' },
        s.mode === 'all' ? el('button', { type: 'button', class: `btn small-btn ff-catbtn${picked ? ' on' : ''}`, 'aria-expanded': String(picking), onclick: () => { picking = !picking; drawTop(); } }, icon('layout-grid', { size: 16 }), picked ? ` Categories · ${picked}` : ' Categories') : null,
        el('button', { type: 'button', class: `btn small-btn ff-shuf${s.shuffle ? ' on' : ''}`, 'aria-pressed': String(s.shuffle), title: s.shuffle ? 'Shuffled: tap to reshuffle, hold for in order' : 'In order: tap to shuffle', onclick: () => { s.seed = Math.floor(Math.random() * 2 ** 31); s.shuffle = true; save(); rebuild(null); msg = 'Shuffled.'; drawTop(); drawCard(); } }, icon('shuffle', { size: 16 }), s.shuffle ? ' Shuffle' : ' Shuffle'),
        s.shuffle ? el('button', { type: 'button', class: 'linkish small', text: 'In order', onclick: () => { s.shuffle = false; save(); rebuild(list[i]?.id); msg = ''; drawTop(); drawCard(); } }) : null),
      picking && s.mode === 'all' ? el('div', { class: 'ff-cats', role: 'group', 'aria-label': 'Categories' },
        el('button', { type: 'button', class: `ff-chip${picked ? '' : ' on'}`, 'aria-pressed': String(!picked), onclick: () => { s.cats = []; save(); rebuild(list[i]?.id); drawTop(); drawCard(); } }, `All · ${cards.length.toLocaleString('en-US')}`),
        CATEGORIES.map(([id, name, ic, color]) => { const on = s.cats.includes(id); const b = el('button', { type: 'button', class: `ff-chip${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: () => { s.cats = on ? s.cats.filter((c) => c !== id) : [...s.cats, id]; save(); rebuild(list[i]?.id); drawTop(); drawCard(); } }, icon(ic, { size: 15 }), ` ${name} · ${n.get(id) ?? 0}`); b.style.setProperty('--cat', color); return b; })) : null);
  }

  // ---------- the card: swiped, tapped, favourited ----------
  const stage = el('div', { class: 'ff-stage' });
  const below = el('div', { class: 'ff-below' });
  function cardEl(c, k, back = false) {
    const [, name, ic, color] = catOf(c.c); const isFav = s.favs.includes(c.id);
    const node = el('article', { class: `ff-card${back ? ' back' : ''}`, 'aria-label': back ? null : `${name}: card ${k + 1} of ${list.length}`, 'aria-hidden': back ? 'true' : null },
      el('div', { class: 'ff-card-head' }, el('span', { class: 'ff-cat' }, icon(ic, { size: 16 }), ` ${name}`), c.flag ? el('span', { class: 'ff-flag', 'aria-hidden': 'true', 'data-keep-emoji': '', text: c.flag }) : null),
      el('p', { class: 'ff-text', text: c.t }),
      back ? null : el('div', { class: 'ff-card-foot' },
        el('span', { class: 'small ff-count', text: `${(k + 1).toLocaleString('en-US')} of ${list.length.toLocaleString('en-US')}` }),
        el('button', { type: 'button', class: 'icon-btn ff-copy', 'aria-label': 'Copy this fact', onclick: (e) => { e.stopPropagation(); navigator.clipboard?.writeText(c.t).then(() => { msg = 'Copied.'; drawBelow(); }).catch(() => {}); } }, icon('copy', { size: 18 })),
        el('button', { type: 'button', class: `icon-btn ff-heart${isFav ? ' on' : ''}`, 'aria-pressed': String(isFav), 'aria-label': isFav ? 'Remove from favorites' : 'Add to favorites', onclick: (e) => { e.stopPropagation(); fav(c.id); } }, icon('heart', { size: 20 }))));
    node.style.setProperty('--cat', color);
    return node;
  }
  function drawCard() {
    if (!list.length) {
      fill(stage, el('div', { class: 'ff-empty' }, el('p', { text: s.mode === 'favs' ? 'No favorites yet. Tap ♥ on a fact you like to keep it here.' : 'No cards in these categories.' }), s.mode === 'favs' ? el('button', { type: 'button', class: 'btn', text: 'Back to all facts', onclick: () => { s.mode = 'all'; save(); rebuild(null); drawTop(); drawCard(); } }) : null));
      drawBelow(); return;
    }
    if (!s.at || list[i]?.id !== s.at) { s.at = list[i].id; save(); }
    const front = cardEl(list[i], i); const next = list.length > 1 ? cardEl(list[(i + 1) % list.length], i + 1, true) : null;
    fill(stage, next, front); swipe(front); drawBelow();
  }
  function drawBelow() {
    fill(below,
      el('div', { class: 'ff-nav' },
        el('button', { type: 'button', class: 'btn ff-prev', 'aria-label': 'Previous fact', disabled: list.length < 2 ? true : null, onclick: () => go(i - 1) }, icon('chevron-left', { size: 20 })),
        el('span', { class: 'small muted', text: msg || 'Swipe for the next fact' }),
        el('button', { type: 'button', class: 'btn primary ff-next', 'aria-label': 'Next fact', disabled: list.length < 2 ? true : null, onclick: () => go(i + 1) }, icon('chevron-right', { size: 20 }))),
      s.mode === 'favs' && list.length ? el('details', { class: 'card ff-favlist' }, el('summary', { text: `All ${s.favs.length} favorites` }),
        el('ol', {}, list.map((c, k) => el('li', {}, el('button', { type: 'button', class: 'linkish ff-favitem', text: c.t, onclick: () => go(k) }))))) : null);
    msg = '';
  }
  // (A drag across the card: it follows the finger, and past a third of a card's width it flies off to the next.)
  function swipe(card) {
    let x0 = null; let dx = 0; let t0 = 0; let lastTap = 0;
    card.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; x0 = e.clientX; dx = 0; t0 = Date.now(); card.setPointerCapture?.(e.pointerId); card.classList.add('drag'); });
    card.addEventListener('pointermove', (e) => { if (x0 == null) return; dx = e.clientX - x0; card.style.setProperty('--dx', `${dx}px`); card.style.setProperty('--rot', `${dx / 22}deg`); });
    const end = () => {
      if (x0 == null) return; x0 = null; card.classList.remove('drag');
      const w = card.offsetWidth || 300;
      if (Math.abs(dx) > w / 3 || (Math.abs(dx) > 40 && Date.now() - t0 < 250)) {
        const dir = dx < 0 ? 1 : -1; card.classList.add('fly'); card.style.setProperty('--dx', `${-dir * w * 1.4}px`); card.style.setProperty('--rot', `${-dir * 18}deg`);
        setTimeout(() => go(i + dir), 180);
      } else {
        card.style.setProperty('--dx', '0px'); card.style.setProperty('--rot', '0deg');
        if (Math.abs(dx) < 6) { const now = Date.now(); if (now - lastTap < 320) { fav(list[i].id); lastTap = 0; } else lastTap = now; }
      }
    };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
  }
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea, select') || !root.isConnected) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); } else if (e.key.toLowerCase() === 'f' && list[i]) fav(list[i].id);
  };
  addEventListener('keydown', onKey);
  const onLayout = () => { const f = loadState(store.json(KEY, null)); s.favs = f.favs; drawTop(); };
  addEventListener('cc-layout', onLayout);
  rebuild(); fill(root, top, stage, below); drawTop(); drawCard();
  return () => { removeEventListener('keydown', onKey); removeEventListener('cc-layout', onLayout); };
}
