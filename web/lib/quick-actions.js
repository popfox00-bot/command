// Long-press menus on app icons, like the iPhone's Haptic Touch: each app's shortcuts (New note, Add bill, Timer…),
// then Edit Home Screen and Hide. A shortcut opens the app with a one-time request it acts on (lib/intents.js).
import { setIntent } from './intents.js';
import { store } from './dom.js';

/** id → [[label, icon (lib/icons.js), do it]]: `go(hash)` opens it. */
export const QUICK = {
  notes: [['New note', 'notebook-pen', (go) => { setIntent('notes', { action: 'note' }); go('#/notes'); }], ['New checklist', 'list-checks', (go) => { setIntent('notes', { action: 'checklist' }); go('#/notes'); }], ['Grocery list', 'shopping-cart', (go) => go('#/notes/grocery')]],
  calendar: [['New event', 'calendar-clock', (go) => { setIntent('calendar', { action: 'event' }); go('#/calendar'); }]],
  bills: [['Add a bill', 'receipt', (go) => { setIntent('bills', { action: 'add' }); go('#/bills'); }]],
  inventory: [['Add a thing', 'package', (go) => { setIntent('inventory', { action: 'add' }); go('#/inventory'); }]],
  clock: [['Timer', 'timer', (go) => { store.set('cc.clock.tab', 'timer'); go('#/clock'); }], ['Stopwatch', 'clock', (go) => { store.set('cc.clock.tab', 'stopwatch'); go('#/clock'); }]],
  language: [['Translate', 'languages', (go) => go('#/language')], ['Practise', 'sprout', (go) => { setIntent('language', { action: 'learn' }); go('#/language'); }]],
  events: [['Find tickets', 'search', (go) => go('#/events')], ['Saved events', 'star', (go) => { setIntent('events', { action: 'saved' }); go('#/events'); }]],
  focus: [['Start focusing', 'target', (go) => { setIntent('focus', { action: 'start' }); go('#/focus'); }]],
  meals: [['Plan tonight', 'utensils', (go) => { setIntent('meals', { action: 'add', meal: 'dinner' }); go('#/meals'); }], ['Grocery list for the week', 'shopping-cart', (go) => { setIntent('meals', { action: 'grocery' }); go('#/meals'); }]],
  recipes: [['Meal Planner', 'utensils', (go) => go('#/meals')]],
  weather: [['Forecast', 'cloud-sun', (go) => go('#/updates/weather')]],
};
export const quickFor = (id) => QUICK[id] ?? [];
