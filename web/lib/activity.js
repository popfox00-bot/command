// What you did in each app, day by day, on this phone only, so a Game of Life habit can be a goal in another app
// ("Earn 50 Language XP", "Log 10 workout sets", "Water your plants", "Spend 20 minutes in Notes"). Apps record
// their actions here; opens and minutes come from the home screen's use counting (lib/usage.js). Kept 400 days.
// A plain script, so the Game of Life page (a classic script) can load it too: everything is on globalThis.ccActivity.
// Stored as { "2026-12-07": { "language:xp": 120, "open:notes": 2, "ms:notes": 600000 } }.
(function () {
  const KEY = 'cc.activity'; const KEEP_DAYS = 400;
  const pad = (n) => String(n).padStart(2, '0');
  const dayOf = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const read = () => { try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
  /** Something done in an app: `kind` ("language:xp", "workouts:set", "open:notes"…) by `n` (default 1). */
  function record(kind, n = 1, at = Date.now()) {
    if (!kind || !(n > 0)) return; const all = read(); const d = dayOf(at); const day = all[d] ?? (all[d] = {});
    day[kind] = Math.round(((day[kind] ?? 0) + n) * 1000) / 1000;
    const cut = dayOf(at - KEEP_DAYS * 86400000); for (const k of Object.keys(all)) if (k < cut) delete all[k];
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(all)); } catch { /* full or private mode */ }
    try { globalThis.dispatchEvent?.(new CustomEvent('cc-activity', { detail: { kind, n } })); } catch { /* no events here */ }
  }
  /** How much of `kind` on a day ("YYYY-MM-DD"), in the goal's unit (minutes for "ms:" kinds). */
  function count(kind, day = dayOf(), all = read()) { const v = all[day]?.[kind] ?? 0; return kind.startsWith('ms:') ? Math.floor(v / 60000) : v; }

  // What a habit can be linked to: [kind, app id, its name in the list, the habit's name ({n} the target, {s} plural), unit, a usual target, points].
  const LIST = [
    ['language:xp', 'language', 'Earn XP', 'Earn {n} XP in Language', 'XP', 50, 30],
    ['language:goal', 'language', 'Reach the daily goal', 'Reach the Language daily goal', 'goal', 1, 30],
    ['language:lesson', 'language', 'Finish practices', 'Finish {n} Language practice{s}', 'practices', 1, 20],
    ['language:translate', 'language', 'Translate', 'Translate {n} thing{s} in Language', 'translations', 1, 10],
    ['workouts:set', 'workouts', 'Log sets', 'Log {n} workout set{s}', 'sets', 10, 50],
    ['workouts:best', 'workouts', 'Set a new best', 'Set {n} new best{s} in Workouts', 'bests', 1, 30],
    ['recipes:cook', 'recipes', 'Cook a recipe', 'Cook {n} recipe{s}', 'recipes', 1, 20],
    ['budget:entry', 'budget', 'Log spending', 'Log {n} spending entr{ies} in Budget', 'entries', 1, 15],
    ['plants:water', 'plants', 'Water plants', 'Water {n} plant{s}', 'plants', 1, 10],
    ['plants:care', 'plants', 'Feed, repot, prune or mist', 'Care for plants {n} time{s}', 'times', 1, 10],
    ['checklists:item', 'checklists', 'Tick off items', 'Tick off {n} checklist item{s}', 'items', 5, 15],
    ['checklists:done', 'checklists', 'Finish a checklist', 'Finish {n} checklist{s}', 'checklists', 1, 20],
    ['bills:paid', 'bills', 'Mark bills paid', 'Pay {n} bill{s}', 'bills', 1, 15],
    ['inventory:add', 'inventory', 'Add things', 'Add {n} thing{s} to Inventory', 'things', 1, 10],
    ['notes:grocery', 'notes', 'Add to the grocery list', 'Add {n} thing{s} to the grocery list', 'items', 1, 10],
    ['calendar:event', 'calendar', 'Add events', 'Add {n} event{s} to Calendar', 'events', 1, 10],
    ['dailygrid:solve', 'dailygrid', 'Solve today\'s puzzle', 'Solve today\'s Daily Grid', 'puzzle', 1, 15],
    ['wordladder:solve', 'wordladder', 'Finish today\'s ladder', 'Finish today\'s Word Ladder', 'puzzle', 1, 15],
    ['quicktap:play', 'quicktap', 'Play games', 'Play {n} game{s} of Quick Tap', 'games', 1, 10],
    ['garage:log', 'garage', 'Log a fill-up or expense', 'Log {n} fill-up{s} or expense{s} in Garage', 'entries', 1, 10],
    ['travel:pin', 'world', 'Add places', 'Add {n} place{s} in Travel', 'places', 1, 10],
    ['focus:min', 'focus', 'Focus for minutes', 'Focus for {n} minute{s}', 'minutes', 50, 40],
    ['focus:session', 'focus', 'Finish focus sessions', 'Finish {n} focus session{s}', 'sessions', 2, 30],
    ['flashcards:review', 'flashcards', 'Study flash cards', 'Study {n} flash card{s}', 'cards', 20, 30],
    ['meals:cook', 'meals', 'Cook a planned meal', 'Cook {n} planned meal{s}', 'meals', 1, 20],
  ].map(([kind, app, name, label, unit, target, points]) => ({ kind, app, name, label, unit, target, points }));
  /** Everything a habit can link to: the actions above, then opening and time in each app (`apps`: [{ id, name }]). */
  function choices(apps = []) {
    return [...LIST, ...apps.flatMap((a) => [
      { kind: `open:${a.id}`, app: a.id, name: 'Open it', label: `Open ${a.name}`, unit: 'opens', target: 1, points: 10 },
      { kind: `ms:${a.id}`, app: a.id, name: 'Spend time in it', label: `Spend {n} minute{s} in ${a.name}`, unit: 'minutes', target: 15, points: 20 },
    ])];
  }
  /** A link's words with its target: "Earn 50 XP in Language", "Cook 1 recipe", "Log 2 spending entries in Budget". */
  const labelFor = (c, n) => c.label.replace('{n}', String(n)).replace(/\{s\}/g, n === 1 ? '' : 's').replace('{ies}', n === 1 ? 'y' : 'ies');
  globalThis.ccActivity = { KEY, dayOf, read, record, count, LIST, choices, labelFor };
})();
