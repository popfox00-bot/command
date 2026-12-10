// Recipes (Productivity): your recipes, kept on this phone. Each with
// its servings (− + scales every quantity), ingredients to tick off, steps, and notes. 👩‍🍳 Cook shows one step at a
// time in big type with the screen kept on. 📋 Paste a recipe reads one from text. 🛒 Shopping finds where to buy
// its ingredients (Shopping, with them filled in). recipes-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { setIntent, takeIntent } from '../../lib/intents.js';
import { money, newEntry, emptyBudget } from '../budget/budget-core.js';
import { parseRecipeText, scaleLine, itemName, newRecipe, findRecipes, recipeCost, costPerServing, learnPrices, suggestPrice, PRICES_KEY } from './recipes-core.js';

css(new URL('./recipes.css', import.meta.url));
export const KEY = 'cc.recipes';

export function mount(host) {
  const data = { recipes: [], removed: [], ...(store.json(KEY, null) ?? {}) };
  const save = (r) => { if (r) r.edited = Date.now(); store.set(KEY, JSON.stringify(data)); };
  let view = { name: 'list' }; let q = ''; let lock = null;
  const root = el('div', { class: 'rc' }); host.append(root);
  const go = (v) => { view = v; releaseLock(); draw(); window.scrollTo?.(0, 0); };
  const byId = (id) => data.recipes.find((r) => r.id === id);
  const releaseLock = () => { lock?.release?.().catch(() => {}); lock = null; };
  // (From the Meal Planner or Search: one recipe's page.)
  { const it = takeIntent('recipes'); const r = it?.action === 'open' && byId(it.id); if (r) view = { name: 'view', id: r.id, serves: r.servings }; }
  /** A cooked meal's cost into Budget, under Groceries. */
  const toBudget = (amount, note) => {
    const b = { ...emptyBudget(), ...(store.json('cc.budget', null) ?? {}) }; const e = newEntry({ amount, cat: b.cats.some((c) => c.id === 'groceries') ? 'groceries' : b.cats[0]?.id ?? 'other', note }); if (!e) return false;
    b.entries = [...(b.entries ?? []), e]; b.edited = Date.now(); store.set('cc.budget', JSON.stringify(b)); record('budget:entry'); return true;
  };

  function listView() {
    const search = el('input', { type: 'search', class: 'rc-search', value: q, 'aria-label': 'Search recipes', placeholder: 'Search recipes or ingredients' });
    const results = el('ul', { class: 'rc-list' });
    const paint = () => { const list = findRecipes(data.recipes, q); fill(results, list.length ? list.map((r) => el('li', {}, el('button', { type: 'button', class: 'rc-row', onclick: () => go({ name: 'view', id: r.id, serves: r.servings }) },
      el('strong', { text: r.title }), el('span', { class: 'small muted', text: `${r.ingredients.length} ingredient${r.ingredients.length === 1 ? '' : 's'} · ${r.steps.length} step${r.steps.length === 1 ? '' : 's'} · serves ${r.servings}` }))))
      : [el('li', { class: 'muted small', text: data.recipes.length ? 'No recipes match.' : 'No recipes yet: add one, or paste one in.' })]); };
    search.addEventListener('input', () => { q = search.value; paint(); });
    fill(root, el('section', { class: 'card rc-top' }, el('div', { class: 'row wrap' },
      el('button', { type: 'button', class: 'btn primary', text: '＋ New recipe', onclick: () => { const r = newRecipe(); data.recipes.push(r); save(r); go({ name: 'edit', id: r.id, fresh: true }); } }),
      el('button', { type: 'button', class: 'btn', text: '📋 Paste a recipe', onclick: () => go({ name: 'paste' }) })), search),
    el('section', { class: 'card' }, el('h2', { text: `Recipes${data.recipes.length ? ` · ${data.recipes.length}` : ''}` }), results));
    paint();
  }

  function pasteView() {
    const box = el('textarea', { rows: 12, class: 'rc-paste', 'aria-label': 'The recipe, pasted', placeholder: 'Pad Thai\nServes 2\n\nIngredients\n200 g rice noodles\n2 eggs\n\nMethod\n1. Soak the noodles…' });
    const msg = el('p', { class: 'small warn-text', role: 'alert' });
    fill(root, el('section', { class: 'card rc-form' }, el('button', { type: 'button', class: 'linkish', text: '‹ Recipes', onclick: () => go({ name: 'list' }) }),
      el('h2', { text: '📋 Paste a recipe' }), el('p', { class: 'small muted', text: 'Its title on the first line; "Ingredients" and "Method" (or Directions, Steps) as headings. You can fix anything after.' }), box, msg,
      el('button', { type: 'button', class: 'btn primary', text: 'Read it', onclick: () => {
        if (!box.value.trim()) { msg.textContent = 'Paste a recipe first.'; return; }
        const p = parseRecipeText(box.value); const r = newRecipe(p); data.recipes.push(r); save(r); go({ name: 'edit', id: r.id, fresh: true, read: true });
      } })));
    box.focus();
  }

  function recipeView(r) {
    const k = view.serves / r.servings; const got = new Set(view.got ?? []);
    const serves = el('span', { class: 'rc-serves', 'aria-live': 'polite', text: `Serves ${view.serves}` });
    const set = (n) => { view.serves = Math.max(1, Math.min(99, n)); draw(); };
    fill(root, el('section', { class: 'card rc-recipe', 'aria-label': 'Recipe' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Recipes', onclick: () => go({ name: 'list' }) }),
      el('h2', { class: 'rc-title', text: r.title }),
      el('div', { class: 'rc-servebar' }, el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Fewer servings', text: '−', onclick: () => set(view.serves - 1) }), serves,
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'More servings', text: '+', onclick: () => set(view.serves + 1) }),
        view.serves !== r.servings ? el('button', { type: 'button', class: 'linkish small', text: `(as written: ${r.servings})`, onclick: () => set(r.servings) }) : null),
      (() => { const c = recipeCost(r); const cps = costPerServing(r); return el('p', { class: 'small rc-cost' }, c ? `💲 ≈ ${money(cps)} a serving · ${money(Math.round(cps * view.serves * 100) / 100)} for ${view.serves}${c.priced < c.lines ? ` (${c.lines - c.priced} ingredient${c.lines - c.priced === 1 ? '' : 's'} without a price)` : ''} ` : '', el('button', { type: 'button', class: 'linkish small', text: c ? 'Prices' : '💲 Add prices to see what it costs', onclick: () => go({ name: 'prices', id: r.id, serves: view.serves }) })); })(),
      view.cooked ? (() => { const cps = costPerServing(r); const amt = cps != null ? Math.round(cps * view.serves * 100) / 100 : null; return el('div', { class: 'rc-cooked', role: 'status' }, el('span', { text: '✓ Cooked! ' }), amt ? el('button', { type: 'button', class: 'btn small-btn', text: `Log ${money(amt)} to Budget`, onclick: (e) => { if (toBudget(amt, `🍲 ${r.title}`)) { e.target.replaceWith(el('span', { class: 'small', text: `${money(amt)} logged under Groceries.` })); } } }) : null); })() : null,
      el('div', { class: 'row wrap' },
        r.steps.length ? el('button', { type: 'button', class: 'btn primary', text: '👩‍🍳 Cook', onclick: () => go({ name: 'cook', id: r.id, step: 0, serves: view.serves }) }) : null,
        r.ingredients.length ? el('button', { type: 'button', class: 'btn', text: '🛒 Where to buy', onclick: () => { const items = [...new Set(r.ingredients.map(itemName).filter(Boolean))]; setIntent('shopping', { q: items.join(', '), mode: 'ingredients' }); location.hash = '#/shopping'; } }) : null,
        el('button', { type: 'button', class: 'btn', text: '📅 Plan it', onclick: () => { setIntent('meals', { action: 'add', recipe: r.id, servings: view.serves }); location.hash = '#/meals'; } }),
        el('button', { type: 'button', class: 'btn ghost', text: 'Edit', onclick: () => go({ name: 'edit', id: r.id }) })),
      el('h3', { text: 'Ingredients' }),
      r.ingredients.length ? el('ul', { class: 'rc-ings' }, r.ingredients.map((line, i) => el('li', { class: got.has(i) ? 'got' : '' }, el('label', {}, el('input', { type: 'checkbox', checked: got.has(i), onchange: (e) => { if (e.target.checked) got.add(i); else got.delete(i); view.got = [...got]; draw(); } }), ` ${scaleLine(line, k)}`)))) : el('p', { class: 'small muted', text: 'None yet.' }),
      el('h3', { text: 'Steps' }),
      r.steps.length ? el('ol', { class: 'rc-steps' }, r.steps.map((s) => el('li', { text: s }))) : el('p', { class: 'small muted', text: 'None yet.' }),
      r.notes ? [el('h3', { text: 'Notes' }), el('p', { class: 'rc-notes', text: r.notes })] : null));
  }

  function editView(r) {
    const title = el('input', { type: 'text', value: r.title, maxlength: '80', 'aria-label': 'Title' });
    const servings = el('input', { type: 'number', min: '1', max: '99', inputmode: 'numeric', value: String(r.servings), 'aria-label': 'Servings' });
    const ings = el('textarea', { rows: 8, 'aria-label': 'Ingredients, one a line', placeholder: '2 cups flour\n1 tsp salt' }); ings.value = r.ingredients.join('\n');
    const steps = el('textarea', { rows: 8, 'aria-label': 'Steps, one a line', placeholder: 'Mix the dry things.\nAdd the milk.' }); steps.value = r.steps.join('\n');
    const notes = el('textarea', { rows: 3, 'aria-label': 'Notes' }); notes.value = r.notes;
    const tags = el('input', { type: 'text', value: (r.tags ?? []).join(', '), 'aria-label': 'Tags', placeholder: 'dinner, quick' });
    const lines = (t) => t.value.split('\n').map((x) => x.trim().replace(/^[-*•]\s*/, '')).filter(Boolean);
    const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
    fill(root, el('section', { class: 'card rc-form', 'aria-label': 'Edit recipe' },
      el('h2', { text: view.read ? 'Check what was read' : view.fresh ? 'New recipe' : 'Edit recipe' }),
      field('Title', title), field('Servings', servings), field('Ingredients (one a line)', ings), field('Steps (one a line)', steps), field('Notes', notes), field('Tags', tags),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn primary', text: 'Save', onclick: () => {
          const was = new Map(r.ingredients.map((l, i) => [l, r.costs?.[i] ?? null])); r.costs = lines(ings).map((l) => was.get(l) ?? null);
          Object.assign(r, { title: title.value.trim() || 'Untitled recipe', servings: Math.max(1, Math.min(99, Math.round(Number(servings.value)) || 4)), ingredients: lines(ings), steps: lines(steps).map((s) => s.replace(/^(?:step\s*)?\d+[.):]\s*/i, '')), notes: notes.value.trim(), tags: tags.value.split(',').map((x) => x.trim()).filter(Boolean) });
          save(r); go({ name: 'view', id: r.id, serves: r.servings });
        } }),
        el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: () => { if (view.fresh && !r.ingredients.length && !r.steps.length && r.title === 'New recipe') { data.recipes = data.recipes.filter((x) => x !== r); save(); go({ name: 'list' }); } else go(view.fresh ? { name: 'list' } : { name: 'view', id: r.id, serves: r.servings }); } }),
        view.fresh ? null : el('button', { type: 'button', class: 'btn ghost rc-danger', text: 'Delete recipe', onclick: () => { if (!confirm(`Delete ${r.title}?`)) return; data.recipes = data.recipes.filter((x) => x !== r); (data.removed ??= []).push(r.id); save(); go({ name: 'list' }); } }))));
    title.focus();
  }

  function cookView(r) {
    const i = Math.max(0, Math.min(r.steps.length - 1, view.step)); const k = view.serves / r.servings;
    // (The screen kept on while cooking, where the phone allows it.)
    if (!lock && navigator.wakeLock?.request) navigator.wakeLock.request('screen').then((l) => { if (view.name === 'cook') lock = l; else l.release(); }).catch(() => {});
    const ingsOpen = !!view.ings;
    fill(root, el('section', { class: 'card rc-cook', 'aria-label': 'Cooking' },
      el('div', { class: 'card-head' }, el('strong', { text: `👩‍🍳 ${r.title}` }), el('button', { type: 'button', class: 'btn small-btn', text: 'Done', onclick: () => go({ name: 'view', id: r.id, serves: view.serves }) })),
      el('p', { class: 'rc-stepno', text: `Step ${i + 1} of ${r.steps.length}` }),
      el('div', { class: 'rc-progress', 'aria-hidden': 'true' }, el('span', { style: { width: `${Math.round(((i + 1) / r.steps.length) * 100)}%` } })),
      el('p', { class: 'rc-bigstep', 'aria-live': 'polite', text: r.steps[i] }),
      el('div', { class: 'rc-cooknav' },
        el('button', { type: 'button', class: 'btn', text: '‹ Back', disabled: i === 0, onclick: () => { view.step = i - 1; draw(); } }),
        i < r.steps.length - 1 ? el('button', { type: 'button', class: 'btn primary', text: 'Next ›', onclick: () => { view.step = i + 1; draw(); } }) : el('button', { type: 'button', class: 'btn primary', text: '✓ Finished', onclick: () => { record('recipes:cook'); go({ name: 'view', id: r.id, serves: view.serves, cooked: true }); } })),
      el('button', { type: 'button', class: 'linkish', 'aria-expanded': String(ingsOpen), text: ingsOpen ? '▾ Ingredients' : '▸ Ingredients', onclick: () => { view.ings = !ingsOpen; draw(); } }),
      ingsOpen ? el('ul', { class: 'rc-ings' }, r.ingredients.map((l) => el('li', { text: scaleLine(l, k) }))) : null));
  }

  function pricesView(r) {
    const book = store.json(PRICES_KEY, null) ?? {};
    const inputs = r.ingredients.map((line, i) => { const sug = suggestPrice(book, line); return { line, sug, input: el('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', class: 'rc-price', value: r.costs?.[i] > 0 ? String(r.costs[i]) : '', placeholder: sug ? String(sug.price) : '$', 'aria-label': `Price of ${line}` }) }; });
    fill(root, el('section', { class: 'card rc-form', 'aria-label': 'Prices' },
      el('button', { type: 'button', class: 'linkish', text: `‹ ${r.title}`, onclick: () => go({ name: 'view', id: r.id, serves: view.serves }) }),
      el('h2', { text: '💲 What it costs' }), el('p', { class: 'small muted', text: `What each ingredient costs you for the amount written (serves ${r.servings}). Prices are remembered by ingredient, and suggested in your other recipes.` }),
      el('ul', { class: 'rc-prices' }, inputs.map(({ line, sug, input }) => el('li', {}, el('span', {}, line, sug && !(Number(input.value) > 0) ? el('button', { type: 'button', class: 'linkish small', text: ` use $${sug.price}${sug.line !== line ? ` (for ${sug.line})` : ''}`, onclick: () => { input.value = String(sug.price); } }) : null), input))),
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: 'Save prices', onclick: () => {
        r.costs = inputs.map(({ input }) => (Number(input.value) > 0 ? Math.round(Number(input.value) * 100) / 100 : null));
        store.set(PRICES_KEY, JSON.stringify(learnPrices(book, r))); save(r); go({ name: 'view', id: r.id, serves: view.serves });
      } }), el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: () => go({ name: 'view', id: r.id, serves: view.serves }) }))));
  }

  function draw() {
    const r = view.id ? byId(view.id) : null;
    if (view.name !== 'list' && view.name !== 'paste' && !r) { view = { name: 'list' }; }
    if (view.name === 'paste') pasteView(); else if (view.name === 'view') recipeView(r); else if (view.name === 'edit') editView(r); else if (view.name === 'cook') cookView(r); else if (view.name === 'prices') pricesView(r); else listView();
  }
  const onLayout = () => { const fresh = store.json(KEY, null); if (fresh?.recipes) { data.recipes = fresh.recipes; data.removed = fresh.removed ?? []; if (view.name === 'list') draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => { releaseLock(); window.removeEventListener('cc-layout', onLayout); };
}
