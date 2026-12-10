// Each app's look: a banner along its top (the app's icon on its colour, its name and what it's for) and a backdrop
// behind it that belongs to it: Notes a legal pad, Units a blueprint, the Garage a workshop's pegboard, Law School a
// library… (scenes.css). Drawn in CSS, nothing downloaded.
import { css } from './dom.js';
import { icon } from './icon.js';
import { LOOK, lookOf } from './app-look.js';

css(new URL('./scenes.css', import.meta.url));

/** The scenes: { tag (what it's for) }. The banner shows the app's own icon and colour (lib/app-look.js). */
export const SCENES = {
  notes: { tag: 'Notes, checklists and the grocery list' },
  files: { tag: 'Photo Editor · Convert · PDF · Scan' },
  draw: { tag: 'Sketch, paint and design' },
  units: { tag: 'Units · Currency · Time zones' },
  clock: { tag: 'World clock · Timer · Stopwatch' },
  calculator: { tag: 'Standard calculator' },
  garage: { tag: 'Your vehicles · Maintenance · 3D parts' },
  lawschool: { tag: 'Applications · 1L Study' },
  world: { tag: 'Map · Globe · Your places' },
  worldtrivia: { tag: 'Countries · Capitals · Flags · States' },
  gta: { tag: 'Leonida map · Places · Story / Free roam' },
  recipes: { tag: 'Scale · Cook step by step' },
  budget: { tag: 'Monthly spending by category' },
  workouts: { tag: 'Sets · Rest timer · Bests' },
  bills: { tag: 'Bills · Subscriptions · Due dates' },
  focus: { tag: 'One thing at a time' },
  playlist: { tag: 'Songs in the order they flow' },
  funfacts: { tag: 'Swipe for something new' },
  shorts: { tag: 'Photos into a 10-second video' },
  flashcards: { tag: 'Study smarter, a card at a time' },
  meals: { tag: 'The week\'s meals · One grocery list' },
  inventory: { tag: 'What you own · Warranties' },
  mcbehavior: { tag: 'Requests for your behavior pack' },
  mcpacks: { tag: 'Build packs · Draw your own · Java and Bedrock' },
  events: { tag: 'Tickets · Compare prices across sites' },
  language: { tag: 'Translate offline · Learn' },
  plants: { tag: 'Watering · Care log' },
  checklists: { tag: 'Lists to use again' },
  dailygrid: { tag: 'A picture puzzle a day' },
  wordladder: { tag: 'One letter at a time' },
  quicktap: { tag: 'Reaction time' },
  fortnite: { tag: 'Map · Weapons · Loadouts' },
  parking: { tag: 'Parking near a place · Rates' },
  shopping: { tag: 'Where to buy anything · Where to eat' },
  storage: { tag: 'Everything on this device' },
  settings: { tag: 'Home screen · Dock · Reminders · Voice' },
  rap: { tag: 'Write · Rhymes · Saved songs' },
  minecraft: { tag: 'Map art · Design · WorldAtlas' },
  calendar: { tag: 'Your days, weeks and months' },
  weather: { tag: 'Forecast · Radar · Alerts' },
  sports: { tag: 'Scores · Games today · Your teams' },
};
// (Apps inside others, and other names, sharing a scene.)
const ALIAS = { mcdesign: 'minecraft', mapart: 'minecraft', updates: null };

/** The scene for a place in the app: `id` an app, `hash` (for Updates, its tab: Calendar, Weather or Sports). → its key, or null. */
export function sceneKey(id, hash = '') {
  if (id === 'updates') { const tab = String(hash).split('/')[2] || 'calendar'; return SCENES[tab] ? tab : 'calendar'; }
  const k = id in ALIAS ? ALIAS[id] : id; return k && SCENES[k] ? k : null;
}
/** The banner for a scene: the app's icon on its colour (lib/app-look.js), its name and what it's for (an element, or null). */
export function banner(key, name, id = key) {
  const s = SCENES[key]; if (!s) return null; const { glyph, color } = lookOf(LOOK[id] ? id : key);
  const b = document.createElement('div'); b.className = `scene-banner scene-banner-${key}`; b.setAttribute('aria-hidden', 'true'); b.style.setProperty('--scene-tint', color);
  b.innerHTML = '<span class="scene-art"></span><span class="scene-text"><strong></strong><span></span></span>';
  b.querySelector('.scene-art').append(icon(glyph, { size: 30, stroke: 1.6 }));
  b.querySelector('strong').textContent = name; b.querySelector('.scene-text span').textContent = s.tag;
  return b;
}
