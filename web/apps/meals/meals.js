// Meal Planner (Productivity): the week's meals. Each day's breakfast, lunch and dinner from your Recipes (scaled to
// the servings you plan), anything typed ("Tacos out"), or leftovers. 🛒 One grocery list for the week's recipes,
// the same ingredient put together, into Notes' grocery list in a tap. ✓ Cooked counts in Game of Life; made for more
// people than eat, the rest becomes leftovers for a few days. With prices in Recipes, what the week costs. Kept on
// this phone. meals-core.js has the rules.
import { css, el, fill, store } from '../../lib/dom.js';
import { record } from '../../lib/activity-mod.js';
import { takeIntent, setIntent } from '../../lib/intents.js';
import { money } from '../budget/budget-core.js';
import { costPerServing } from '../recipes/recipes-core.js';
import { KEY, MEALS, loadMeals, dayKey, addDays, weekStart, weekDays, newSlot, slotsOf, slotName, cook, goodLeftovers, dropOld, plannedRecipes, groceryFor, costFor, prune } from './meals-core.js';

css(new URL('./meals.css', import.meta.url));
const dayName = (k, o = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(`${k}T12:00`).toLocaleDateString([], o);

export function mount(host) {
  const s = loadMeals(store.json(KEY, null));
  const recipes = () => store.json('cc.recipes', null)?.recipes ?? [];
  const save = () => { s.edited = Date.now(); store.set(KEY, JSON.stringify(s)); };
  if (dropOld(s)) save(); prune(s);
  let start = weekStart(); let adding = null; let tab = 'week'; let msg = '';
  { const it = takeIntent('meals'); if (it?.action === 'grocery') tab = 'grocery'; if (it?.action === 'add') adding = { day: it.day ?? dayKey(), meal: it.meal ?? 'dinner', recipe: it.recipe ?? '', servings: it.servings ?? null }; }
  const root = el('div', { class: 'ml' }); host.append(root);

  function slotRow(day, meal, slot) {
    const r = slot.recipe ? recipes().find((x) => x.id === slot.recipe) : null; const cps = r ? costPerServing(r) : null;
    return el('li', { class: `ml-slot${slot.cooked ? ' cooked' : ''}` },
      r ? el('a', { class: 'ml-name', href: '#/recipes', onclick: () => setIntent('recipes', { action: 'open', id: slot.recipe }), text: slotName(slot, recipes()) }) : el('span', { class: 'ml-name', text: slot.leftover ? `♻️ ${slotName(slot, recipes())}` : slotName(slot, recipes()) }),
      el('span', { class: 'small muted', text: `${slot.servings} serving${slot.servings === 1 ? '' : 's'}${cps != null ? ` · ${money(cps * slot.servings)}` : ''}` }),
      slot.cooked ? el('span', { class: 'small ml-done', text: '✓ Cooked' }) : el('button', { type: 'button', class: 'btn small-btn', 'aria-label': `Cooked ${slotName(slot, recipes())}`, text: '✓', onclick: () => {
        const l = cook(s, day, slot, recipes()); record('meals:cook'); if (slot.recipe) record('recipes:cook'); save();
        msg = l ? `✓ Cooked. ${l.servings} serving${l.servings === 1 ? '' : 's'} left over, good until ${dayName(l.until, { weekday: 'long' })}.` : '✓ Cooked.'; draw();
      } }),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${slotName(slot, recipes())}`, text: '✕', onclick: () => { const list = slotsOf(s, day, meal); list.splice(list.indexOf(slot), 1); save(); draw(); } }));
  }

  function addForm(day, meal) {
    const rs = recipes(); const left = goodLeftovers(s, day);
    const pick = el('select', { 'aria-label': 'Recipe' }, el('option', { value: '', text: rs.length ? 'Choose a recipe…' : 'No recipes yet' }), rs.map((r) => el('option', { value: r.id, text: r.title })),
      left.length ? el('optgroup', { label: 'Leftovers' }, left.map((l) => el('option', { value: `left:${l.id}`, text: `♻️ ${l.name} (${l.servings} left)` }))) : null);
    const text = el('input', { type: 'text', maxlength: '80', placeholder: 'Or type a meal (Pizza night, Eat out…)', 'aria-label': 'Meal' });
    const serv = el('input', { type: 'number', min: '1', max: '50', value: String(adding?.servings || s.people), 'aria-label': 'Servings', class: 'ml-serv' });
    if (adding?.recipe) pick.value = adding.recipe;
    pick.addEventListener('change', () => { const l = pick.value.startsWith('left:') && left.find((x) => `left:${x.id}` === pick.value); if (l) serv.value = String(Math.min(l.servings, s.people)); });
    return el('form', { class: 'ml-add', 'aria-label': `Add to ${MEALS.find(([m]) => m === meal)[1]}`, onsubmit: (e) => {
      e.preventDefault(); const l = pick.value.startsWith('left:') ? left.find((x) => `left:${x.id}` === pick.value) : null;
      if (!pick.value && !text.value.trim()) { text.focus(); return; }
      slotsOf(s, day, meal).push(l ? newSlot({ text: l.name, recipe: l.recipe, leftover: l.id, servings: serv.value }) : newSlot({ recipe: pick.value || null, text: pick.value ? '' : text.value, servings: serv.value }));
      adding = null; save(); draw();
    } }, pick, text, el('label', { class: 'ml-servl' }, el('span', { class: 'small muted', text: 'Servings' }), serv), el('div', { class: 'row' }, el('button', { type: 'submit', class: 'btn primary small-btn', text: 'Add' }), el('button', { type: 'button', class: 'btn ghost small-btn', text: 'Cancel', onclick: () => { adding = null; draw(); } })));
  }

  function weekView() {
    const days = weekDays(start); const today = dayKey();
    const planned = plannedRecipes(s, recipes(), days[0], days[6]); const cost = costFor(planned, costPerServing);
    return [
      el('section', { class: 'card ml-head' },
        el('div', { class: 'ml-weeknav' }, el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Week before', text: '‹', onclick: () => { start = addDays(start, -7); draw(); } }),
          el('strong', { text: `${dayName(days[0], { month: 'short', day: 'numeric' })} – ${dayName(days[6], { month: 'short', day: 'numeric' })}` }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next week', text: '›', onclick: () => { start = addDays(start, 7); draw(); } }),
          start !== weekStart() ? el('button', { type: 'button', class: 'linkish small', text: 'This week', onclick: () => { start = weekStart(); draw(); } }) : null),
        el('div', { class: 'ml-sum' },
          el('span', { class: 'small', text: `${planned.length} recipe meal${planned.length === 1 ? '' : 's'} to cook` }),
          cost.priced ? el('span', { class: 'small', text: `≈ ${money(cost.total)} for the week${cost.unpriced ? ` (${cost.unpriced} without prices)` : ''}` }) : planned.length ? el('span', { class: 'small muted', text: 'Add prices in Recipes to see what it costs.' }) : null,
          el('label', { class: 'ml-people' }, el('span', { class: 'small muted', text: 'People' }), (() => { const i = el('input', { type: 'number', min: '1', max: '20', value: String(s.people), 'aria-label': 'People eating' }); i.addEventListener('change', () => { s.people = Math.max(1, Math.min(20, Number(i.value) || 1)); save(); draw(); }); return i; })())),
        msg ? el('p', { class: 'small ml-msg', role: 'status', text: msg }) : null),
      ...days.map((day) => el('section', { class: `card ml-day${day === today ? ' today' : ''}${day < today ? ' past' : ''}`, 'aria-label': dayName(day, { weekday: 'long', month: 'long', day: 'numeric' }) },
        el('h3', { class: 'ml-dayname', text: `${day === today ? 'Today · ' : ''}${dayName(day)}` }),
        MEALS.map(([meal, label]) => { const list = s.days[day]?.[meal] ?? []; const open = adding?.day === day && adding.meal === meal;
          return el('div', { class: 'ml-meal' }, el('div', { class: 'ml-mealhead' }, el('span', { class: 'ml-meallabel', text: label }), open ? null : el('button', { type: 'button', class: 'linkish small', 'aria-label': `Add ${label.toLowerCase()} on ${dayName(day, { weekday: 'long' })}`, text: '＋', onclick: () => { adding = { day, meal }; draw(); } })),
            list.length ? el('ul', { class: 'ml-slots' }, list.map((slot) => slotRow(day, meal, slot))) : null, open ? addForm(day, meal) : null); }))),
    ];
  }

  function groceryView() {
    const today = dayKey(); const to = addDays(weekStart(today), 6 + (new Date().getDay() === 0 ? 7 : 0));
    const planned = plannedRecipes(s, recipes(), today, to); const list = groceryFor(planned);
    return [el('section', { class: 'card ml-grocery', 'aria-label': 'Grocery list for the week' },
      el('h2', { text: '🛒 For the meals ahead' }), el('p', { class: 'small muted', text: `From today to ${dayName(to, { weekday: 'long' })}: ${planned.length} recipe meal${planned.length === 1 ? '' : 's'}, scaled to the servings planned.` }),
      list.length ? [el('ul', { class: 'ml-glist' }, list.map((g) => el('li', {}, el('strong', { text: g.name }), el('span', { class: 'small', text: g.amounts.join(' + ') }), el('span', { class: 'small muted', text: g.recipes.join(', ') })))),
        el('button', { type: 'button', class: 'btn primary', text: `Add ${list.length} to the grocery list`, onclick: async () => {
          const { idb } = await import('../../lib/idb.js'); const { makeItem } = await import('../notes/notes-core.js');
          const data = { items: [], catalog: [], ...((await idb.get('grocery.v1')) ?? {}) }; let n = 0;
          for (const g of list) { const it = makeItem(g.name, data.catalog); if (!data.items.some((x) => !x.done && x.name.toLowerCase() === it.name.toLowerCase())) { data.items.push(it); n++; } }
          await idb.set('grocery.v1', data); if (n) record('notes:grocery', n); msg = n ? `✓ Added ${n} to your grocery list (Notes).` : 'They\'re all on your grocery list already.'; draw();
        } }), el('a', { class: 'btn ghost', href: '#/notes/grocery', text: 'Open the grocery list' })]
        : el('p', { class: 'small muted', text: 'Plan recipes for the days ahead and their ingredients show here.' }),
      msg ? el('p', { class: 'small ml-msg', role: 'status', text: msg }) : null)];
  }

  function leftoversView() {
    const left = goodLeftovers(s);
    return [el('section', { class: 'card', 'aria-label': 'Leftovers' }, el('h2', { text: '♻️ Leftovers' }),
      left.length ? el('ul', { class: 'ml-left' }, left.map((l) => el('li', {}, el('span', {}, el('strong', { text: l.name }), el('span', { class: 'small muted', text: ` · ${l.servings} serving${l.servings === 1 ? '' : 's'} · good until ${dayName(l.until, { weekday: 'short', month: 'short', day: 'numeric' })}` })),
        el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn small-btn', text: 'Tonight', 'aria-label': `Have ${l.name} tonight`, onclick: () => { slotsOf(s, dayKey(), 'dinner').push(newSlot({ text: l.name, recipe: l.recipe, leftover: l.id, servings: Math.min(l.servings, s.people) })); save(); msg = `${l.name} planned for tonight.`; tab = 'week'; start = weekStart(); draw(); } }),
          el('button', { type: 'button', class: 'btn ghost small-btn', text: 'Gone', 'aria-label': `${l.name} is gone`, onclick: () => { s.leftovers = s.leftovers.filter((x) => x !== l); save(); draw(); } }))))) : el('p', { class: 'small muted', text: `None. Plan a meal for more servings than people (${s.people}) and the rest shows here after you cook it, good for ${3} days.` }))];
  }

  function draw() {
    fill(root, el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Meal Planner' }, [['week', 'Week'], ['grocery', 'Grocery list'], ['left', `Leftovers${goodLeftovers(s).length ? ` (${goodLeftovers(s).length})` : ''}`]].map(([id, t]) => el('button', { type: 'button', role: 'tab', class: `seg${tab === id ? ' active' : ''}`, 'aria-selected': String(tab === id), text: t, onclick: () => { tab = id; msg = ''; draw(); } }))),
      ...(tab === 'grocery' ? groceryView() : tab === 'left' ? leftoversView() : weekView()));
  }
  const onLayout = () => { const f = loadMeals(store.json(KEY, null)); if (f.edited > s.edited) { Object.assign(s, f); draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => window.removeEventListener('cc-layout', onLayout);
}
