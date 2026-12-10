// Meal Planner's rules, apart from the screen: a week of meals (breakfast, lunch and dinner each day: your recipes,
// or anything typed), one grocery list for the week from the planned recipes (scaled to the servings planned, the
// same ingredient put together), leftovers (a meal made for more than eat it lasts a few days, and can be planned
// in), and what the week costs from Recipes' prices. Kept as cc.meals:
// { people, days: { "YYYY-MM-DD": { breakfast: [slot], lunch: [slot], dinner: [slot] } }, leftovers: [...] }.
import { scaleLine, itemName } from '../recipes/recipes-core.js';

export const KEY = 'cc.meals';
export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']];
export const KEEP_DAYS = 3; // (how long leftovers last)
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const at = (k) => Date.parse(`${k}T12:00:00`);
export const addDays = (k, n) => dayKey(at(k) + n * DAY);
const uid = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const round2 = (n) => Math.round(n * 100) / 100;

export function loadMeals(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return { people: Math.max(1, Math.min(20, Number(s.people) || 2)), days: s.days && typeof s.days === 'object' ? s.days : {}, leftovers: Array.isArray(s.leftovers) ? s.leftovers : [], edited: s.edited ?? 0 };
}
/** The Monday of the week a day is in. */
export function weekStart(k = dayKey()) { const d = new Date(at(k)); const back = (d.getDay() + 6) % 7; return addDays(k, -back); }
/** The 7 days from a Monday. */
export const weekDays = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));
/** A planned meal: a recipe (by id) or something typed, for `servings`; or a leftover. */
export const newSlot = ({ recipe = null, text = '', servings = 2, leftover = null } = {}) => ({ id: uid(), recipe, text: String(text).trim().slice(0, 80), servings: Math.max(1, Math.min(50, Math.round(Number(servings) || 1))), leftover, cooked: false });
/** A day's meal list (made if missing). */
export function slotsOf(s, day, meal) { const d = (s.days[day] ??= {}); return (d[meal] ??= []); }
/** A slot's name: its recipe's title, the leftover's, or what was typed. */
export const slotName = (slot, recipes = []) => (slot.recipe ? recipes.find((r) => r.id === slot.recipe)?.title ?? 'A recipe no longer here' : slot.text || 'Meal');

/**
 * A planned meal made: marked cooked; made for more than `people`, the rest kept as a leftover until KEEP_DAYS on.
 * A leftover planned in is used up by the servings eaten. → the leftover made, or null.
 */
export function cook(s, day, slot, recipes = [], now = Date.now()) {
  slot.cooked = true; slot.cookedAt = now;
  if (slot.leftover) { const l = s.leftovers.find((x) => x.id === slot.leftover); if (l) { l.servings = Math.max(0, l.servings - slot.servings); if (!l.servings) s.leftovers = s.leftovers.filter((x) => x !== l); } return null; }
  const extra = slot.servings - s.people; if (extra < 1) return null;
  const l = { id: uid(), name: slotName(slot, recipes), recipe: slot.recipe, servings: extra, made: day, until: addDays(day, KEEP_DAYS) };
  s.leftovers.push(l); return l;
}
/** Leftovers still good on a day (the rest are gone), soonest to go first. */
export const goodLeftovers = (s, day = dayKey()) => s.leftovers.filter((l) => l.until >= day && l.servings > 0).sort((a, b) => a.until.localeCompare(b.until));
/** Leftovers past their day: dropped. → how many. */
export function dropOld(s, day = dayKey()) { const n = s.leftovers.length; s.leftovers = s.leftovers.filter((l) => l.until >= day && l.servings > 0); return n - s.leftovers.length; }

/** The planned (not yet cooked) recipe meals from `from` to `to` (days, both counted): [{ day, meal, slot, recipe }]. */
export function plannedRecipes(s, recipes, from, to) {
  const out = [];
  for (const [day, d] of Object.entries(s.days)) if (day >= from && day <= to) for (const [meal] of MEALS) for (const slot of d[meal] ?? []) {
    const r = slot.recipe && !slot.cooked && !slot.leftover ? recipes.find((x) => x.id === slot.recipe) : null; if (r) out.push({ day, meal, slot, recipe: r });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
/**
 * One grocery list for those meals: each ingredient (by its plain name) with every amount needed, scaled to the
 * servings planned, and which recipes want it. → [{ name, amounts: [line], recipes: [title] }], by name.
 */
export function groceryFor(planned) {
  const by = new Map();
  for (const { slot, recipe } of planned) {
    const k = slot.servings / (recipe.servings || 1);
    for (const line of recipe.ingredients) {
      const name = itemName(line); if (!name) continue;
      const g = by.get(name) ?? { name, amounts: [], recipes: [] }; by.set(name, g);
      g.amounts.push(scaleLine(line, k)); if (!g.recipes.includes(recipe.title)) g.recipes.push(recipe.title);
    }
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}
/** What the week's planned recipes cost (Recipes' prices): { total, priced, unpriced }. */
export function costFor(planned, costPerServing) {
  let total = 0; let priced = 0; let unpriced = 0;
  for (const { slot, recipe } of planned) { const c = costPerServing(recipe); if (c == null) unpriced++; else { priced++; total += c * slot.servings; } }
  return { total: round2(total), priced, unpriced };
}
/** How many meals are planned in the days given. */
export const countPlanned = (s, days) => days.reduce((n, d) => n + MEALS.reduce((m, [meal]) => m + (s.days[d]?.[meal]?.length ?? 0), 0), 0);
/** Tonight's dinner (or the next meal planned today): its name, or null. */
export function nextMeal(s, recipes = [], now = Date.now()) {
  const d = s.days[dayKey(now)]; if (!d) return null;
  const h = new Date(now).getHours(); const order = h < 10 ? ['breakfast', 'lunch', 'dinner'] : h < 15 ? ['lunch', 'dinner'] : ['dinner'];
  for (const meal of order) { const slot = (d[meal] ?? []).find((x) => !x.cooked); if (slot) return { meal, name: slotName(slot, recipes) }; }
  return null;
}
/** Days older than `keep` weeks are let go. */
export function prune(s, today = dayKey(), keep = 8) { const cut = addDays(today, -7 * keep); for (const k of Object.keys(s.days)) if (k < cut) delete s.days[k]; }
