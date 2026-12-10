// Apps on the home screen, by category (Updates, Productivity, Creativity; their order can be changed in
// Settings). Jobs is built into the shell and
// opened from Settings; other apps load on first open. Files holds others: Photo Editor (with Collage
// and Cutout), Video Editor, Convert, PDF and Scan (documents, and QR codes): all on this phone, offline.
// Games is Fox Games, a self-contained page of its own (web/apps/games/fox/). Trade Desk is the LHS
// fantasy football trade analyzer, likewise a page of its own (web/apps/tradedesk/, copied from the
// tradedesk repository with a ‹ Home link added and its own service worker left out). WorldAtlas (the
// Minecraft world map) too: web/apps/worldatlas/ is the minecraft repository's build, with a ‹ Home link;
// and Laundry Timer (web/apps/laundrytimer/) and Inkling (web/apps/inkling/, its browser version: your own
// Anthropic key in its settings), copied from their repositories with a ‹ Home link. Games played in the
// app go into Fox Games; WorldAtlas stays its own app (a Minecraft companion, not a game played here).
// Storage (Productivity) shows all of the app's storage on this device, with pie charts.
export const APPS = [
  { id: 'calendar', name: 'Calendar', icon: '📅', tint: 'red', note: 'Your events', href: '#/calendar', cat: 'updates', home: false, parent: 'updates', load: () => import('./calendar/calendar.js') },
  { id: 'weather', name: 'Weather', icon: '⛅', tint: 'amber', note: 'Alerts · Forecast', href: '#/weather', cat: 'updates', home: false, parent: 'updates', load: () => import('./weather/weather.js') },
  { id: 'sports', name: 'Sports', icon: '🏆', tint: 'green', note: 'Your teams · Live scores', href: '#/sports', cat: 'updates', home: false, parent: 'updates', load: () => import('./sports/sports.js') },
  { id: 'notes', name: 'Notes', icon: '📝', tint: 'green', note: 'Notes · Grocery list', href: '#/notes', cat: 'productivity', load: () => import('./notes/notes.js') },
  { id: 'files', name: 'Files', icon: '🗂️', tint: 'blue', note: 'Photos · Video · Convert · PDF · Scan', href: '#/files', cat: 'productivity', load: () => import('../tools/studio/studio.js') },
  { id: 'draw', name: 'Draw', icon: '✏️', tint: 'pink', note: 'Sketch and design', href: '#/draw', cat: 'productivity', load: () => import('../tools/draw/draw.js') },
  { id: 'units', name: 'Units', icon: '📐', tint: 'teal', note: 'Units · Currency', href: '#/units', cat: 'productivity', load: () => import('./units/units.js') },
  { id: 'clock', name: 'Clock', icon: '🕐', tint: 'blue', note: 'World clock · Timer · Stopwatch', href: '#/clock', cat: 'productivity', load: () => import('./clock/clock.js') },
  { id: 'calculator', name: 'Calculator', icon: '🧮', tint: 'amber', note: 'Standard', href: '#/calculator', cat: 'productivity', load: () => import('./calculator/calculator.js') },
  { id: 'garage', name: 'Garage', icon: '🚗', tint: 'gray', note: 'Vehicles · Maintenance · 3D parts', href: '#/garage', cat: 'productivity', load: () => import('./garage/garage.js') },
  { id: 'parking', name: 'Parking', icon: '🅿️', tint: 'blue', note: 'Parking near a place · Rates', href: '#/parking', cat: 'productivity', load: () => import('./parking/parking.js') },
  { id: 'lawschool', name: 'Law School', icon: '⚖️', tint: 'blue', note: 'Applications on a map', href: '#/lawschool', cat: 'productivity', load: () => import('./lawschool/lawschool.js') },
  // Travel was World: its map, pins, photos and notes (it keeps the id and #/world, so your pins and home spot stay).
  { id: 'world', name: 'Travel', icon: '✈️', tint: 'teal', note: 'Map · Globe · Your places', href: '#/world', cat: 'productivity', load: () => import('./world/world.js') },
  { id: 'storage', name: 'Storage', icon: '💾', tint: 'slate', note: 'Everything on this device', href: '#/storage', cat: 'productivity', load: () => import('./storage/storage.js') },
  { id: 'laundrytimer', name: 'Laundry Timer', icon: '🧺', tint: 'blue', note: 'Washer · Dryer', href: 'apps/laundrytimer/index.html', cat: 'productivity' },
  { id: 'recipes', name: 'Recipes', icon: '🍲', tint: 'amber', note: 'Scale · Cook step by step', href: '#/recipes', cat: 'productivity', load: () => import('./recipes/recipes.js') },
  { id: 'budget', name: 'Budget', icon: '💰', tint: 'green', note: 'Monthly spending by category', href: '#/budget', cat: 'productivity', load: () => import('./budget/budget.js') },
  { id: 'workouts', name: 'Workouts', icon: '🏋️', tint: 'red', note: 'Sets · Rest timer · Bests', href: '#/workouts', cat: 'productivity', load: () => import('./workouts/workouts.js') },
  { id: 'plants', name: 'Plants', icon: '🪴', tint: 'green', note: 'Watering · Care log', href: '#/plants', cat: 'productivity', load: () => import('./plants/plants.js') },
  { id: 'focus', name: 'Focus', icon: '🎯', tint: 'purple', note: 'Focus timer · Breaks · Streak', href: '#/focus', cat: 'productivity', load: () => import('./focus/focus.js') },
  { id: 'meals', name: 'Meal Planner', icon: '🥗', tint: 'green', note: 'Week of meals · Grocery list · Leftovers', href: '#/meals', cat: 'productivity', load: () => import('./meals/meals.js') },
  { id: 'flashcards', name: 'Flash Cards', icon: '🗂️', tint: 'blue', note: 'Study decks · Import notes', href: '#/flashcards', cat: 'productivity', load: () => import('./flashcards/flashcards.js') },
  { id: 'checklists', name: 'Checklists', icon: '✅', tint: 'teal', note: 'Lists to use again', href: '#/checklists', cat: 'productivity', load: () => import('./checklists/checklists.js') },
  // Game of Life (Habit Ledger): copied from the gameoflife repository (2026-12-07); kept and changed only here now.
  { id: 'gameoflife', name: 'Game of Life', icon: '🌱', tint: 'green', note: 'Habits · Streaks · Points', href: 'apps/gameoflife/index.html', cat: 'productivity' },
  { id: 'bills', name: 'Bills', icon: '🧾', tint: 'amber', note: 'Bills · Subscriptions · Due dates', href: '#/bills', cat: 'productivity', load: () => import('./bills/bills.js') },
  { id: 'inventory', name: 'Inventory', icon: '📦', tint: 'slate', note: 'What you own · Warranties', href: '#/inventory', cat: 'productivity', load: () => import('./inventory/inventory.js') },
  { id: 'language', name: 'Language', icon: '🗣️', tint: 'blue', note: 'Translate offline · Learn', href: '#/language', cat: 'productivity', load: () => import('./language/language.js') },
  { id: 'rap', name: 'Rap', icon: '🎤', tint: 'purple', note: 'Write · Rhymes · Saved Songs', href: '#/rap', cat: 'creativity', load: () => import('./rap/rap.js') },
  { id: 'shopping', name: 'Shopping', icon: '🛒', tint: 'teal', note: 'Where to buy anything · Where to eat', href: '#/shopping', cat: 'creativity', load: () => import('./shopping/shopping.js') },
  { id: 'events', name: 'Events', icon: '🎟️', tint: 'pink', note: 'Tickets · Compare prices', href: '#/events', cat: 'creativity', load: () => import('./events/events.js') },
  { id: 'playlist', name: 'Playlist', icon: '🎶', tint: 'purple', note: 'Order songs for listening', href: '#/playlist', cat: 'creativity', load: () => import('./playlist/playlist.js') },
  { id: 'funfacts', name: 'Fun Facts', icon: '💡', tint: 'amber', note: '2,000+ facts to swipe', href: '#/funfacts', cat: 'creativity', load: () => import('./funfacts/funfacts.js') },
  { id: 'shorts', name: 'Video Shorts', icon: '🎬', tint: 'pink', note: '10 s videos and GIFs from photos', href: '#/shorts', cat: 'creativity', load: () => import('./shorts/shorts.js') },
  { id: 'inkling', name: 'Inkling', icon: '🖍️', tint: 'ink', note: 'Sketch it · Search it', href: 'apps/inkling/index.html', cat: 'creativity' },
  { id: 'games', name: 'Games', icon: '🦊', tint: 'fox', note: 'Fox Games', href: 'apps/games/fox/index.html', cat: 'games' },
  // Fox Games' games, each an app of its own too (they open straight into the game; Basketball Draft is only here).
  { id: 'bballdraft', name: 'Basketball Draft', icon: '🏀', tint: 'amber', note: 'Random roster draft', href: 'apps/games/fox/index.html#play=bballdraft', cat: 'games' },
  { id: 'fox-chess', name: 'Best Move', icon: '♟️', tint: 'slate', note: 'A chess puzzle a day', href: 'apps/games/fox/index.html#play=chess', cat: 'games' },
  { id: 'fox-checkers', name: 'Checkers', icon: '🔴', tint: 'red', note: 'Checkers', href: 'apps/games/fox/index.html#play=checkers', cat: 'games' },
  { id: 'fox-roadgame', name: 'That One Ad', icon: '🚗', tint: 'teal', note: 'The road game', href: 'apps/games/fox/index.html#play=roadgame', cat: 'games' },
  { id: 'fox-spellingbee', name: 'Spelling Bee', icon: '🐝', tint: 'amber', note: 'Words from seven letters', href: 'apps/games/fox/index.html#play=spellingbee', cat: 'games' },
  { id: 'fox-dailyfive', name: 'Daily Word', icon: '🔤', tint: 'green', note: 'A five-letter word a day', href: 'apps/games/fox/index.html#play=dailyfive', cat: 'games' },
  { id: 'fox-solitaire', name: 'Solitaire', icon: '🃏', tint: 'green', note: 'Klondike', href: 'apps/games/fox/index.html#play=solitaire', cat: 'games' },
  { id: 'fox-tilematch', name: 'Tile Match', icon: '🀄', tint: 'purple', note: 'Match the tiles', href: 'apps/games/fox/index.html#play=tilematch', cat: 'games' },
  { id: 'fox-blackjack', name: 'Blackjack', icon: '♠️', tint: 'ink', note: 'Beat the dealer', href: 'apps/games/fox/index.html#play=blackjack', cat: 'games' },
  // World's Trivia, an app of its own in Games.
  { id: 'dailygrid', name: 'Daily Grid', icon: '🧩', tint: 'ink', note: 'A picture puzzle a day', href: '#/dailygrid', cat: 'games', load: () => import('./dailygrid/dailygrid.js') },
  { id: 'wordladder', name: 'Word Ladder', icon: '🪜', tint: 'purple', note: 'One letter at a time', href: '#/wordladder', cat: 'games', load: () => import('./wordladder/wordladder.js') },
  { id: 'quicktap', name: 'Quick Tap', icon: '⚡', tint: 'blue', note: 'Reaction time', href: '#/quicktap', cat: 'games', load: () => import('./quicktap/quicktap.js') },
  { id: 'worldtrivia', name: 'World Trivia', icon: '🏆', tint: 'amber', note: 'Countries · Capitals · Flags · States', href: '#/worldtrivia', cat: 'games', load: () => import('./world/trivia.js') },
  // A map of GTA VI's Leonida, like WorldAtlas for a Minecraft world.
  { id: 'gta', name: 'GTA', icon: '🌴', tint: 'pink', note: 'Leonida map · Places · Story / Free roam', href: '#/gta', cat: 'games', load: () => import('./gta/gta.js') },
  { id: 'fortnite', name: 'Fortnite', icon: '🪂', tint: 'purple', note: 'Map · Weapons · Loadouts', href: '#/fortnite', cat: 'games', load: () => import('./fortnite/fortnite.js') },
  // Minecraft: an app of three. WorldAtlas (the world map, a page of its own: the minecraft repository's build), Farms
  // (farm designs: 3D layers, supply lists: a page of its own beside it) and Design (a photo made into block art).
  { id: 'minecraft', name: 'Minecraft', icon: '⛏️', tint: 'green', note: 'WorldAtlas · Farms · Design · Map Art · Packs', href: '#/minecraft', cat: 'games', load: () => import('./minecraft/minecraft.js') },
  { id: 'worldatlas', name: 'WorldAtlas', icon: '🗺️', tint: 'green', note: 'Your world\'s map', href: 'apps/worldatlas/index.html', parent: 'minecraft', home: false },
  { id: 'farms', name: 'Farms', icon: '🌾', tint: 'amber', note: 'Farm designs in 3D · Supply lists', href: 'apps/worldatlas/tutorials/index.html', parent: 'minecraft', home: false },
  { id: 'mcdesign', name: 'Design', icon: '🎨', tint: 'pink', note: 'A photo made into block art', href: '#/mcdesign', parent: 'minecraft', home: false, load: () => import('./minecraft/design.js') },
  { id: 'mcpacks', name: 'Resource Packs', icon: '🎨', tint: 'green', note: 'Build packs · Draw your own · Popular packs', href: '#/mcpacks', parent: 'minecraft', home: false, load: () => import('./minecraft/packs.js') },
  { id: 'mcbehavior', name: 'Behavior Packs', icon: '📜', tint: 'amber', note: 'Requests for behavior pack changes', href: '#/mcbehavior', parent: 'minecraft', home: false, load: () => import('./minecraft/behavior.js') },
  { id: 'mapart', name: 'Map Art Builder', icon: '🧱', tint: 'blue', note: 'Block art into a Bedrock add-on', href: '#/mapart', parent: 'minecraft', home: false, load: () => import('./minecraft/mapart.js') },
  { id: 'tradedesk', name: 'Trade Desk', icon: '🏈', tint: 'blue', note: 'LHS fantasy trades', href: 'apps/tradedesk/index.html', cat: 'creativity' },
  // Settings: the ⚙ at the top right of the home screen, not a tile.
  { id: 'settings', name: 'Settings', icon: '⚙️', tint: 'gray', note: 'Home screen · Colors · Jobs', href: '#/settings', home: false, load: () => import('./settings/settings.js') },
  // Updates: Calendar, Weather and Sports together (the home screen's Updates card opens it).
  { id: 'updates', name: 'Updates', icon: '📰', tint: 'amber', note: 'Calendar · Weather · Sports', href: '#/updates', home: false, load: () => import('./updates-hub/updates-hub.js') },
  // Not on the home screen: opened from Settings.
  { id: 'jobs', name: 'Jobs', icon: '⏱', tint: 'slate', note: 'Background runs & settings', href: '#/jobs', home: false },
];

/**
 * The home screen's categories, in order: Updates (one card of previews, opening the Updates page),
 * Productivity, Creativity and Games (tiles).
 */
export const CATEGORIES = [
  { id: 'updates', name: 'Updates' },
  { id: 'productivity', name: 'Productivity' },
  { id: 'creativity', name: 'Creativity' },
  { id: 'games', name: 'Games' },
];

/** Files' own apps (routes #/files/<tab>; each lists the tabs that are part of it). */
export const FILES_APPS = [
  { id: 'photo', name: 'Photo Editor', icon: '🖼️', tint: 'blue', note: 'Edit · Collage · Cutout', tabs: ['photo', 'collage', 'cutout'] },
  { id: 'video', name: 'Video Editor', icon: '🎬', tint: 'purple', note: 'Edit · 2D → 3D · Frame', tabs: ['video', 'video3d', 'videoframe'] },
  { id: 'convert', name: 'Convert', icon: '🔁', tint: 'green', note: 'Photos and PDFs', tabs: ['convert'] },
  { id: 'pdf', name: 'PDF', icon: '📄', tint: 'red', note: 'Write · Sign', tabs: ['pdf'] },
  { id: 'scan', name: 'Scan', icon: '📷', tint: 'ink', note: 'Documents · QR codes', tabs: ['scan', 'qr'] },
];

/** The apps inside an app (Minecraft's, Updates'), for its page of them. */
export const childrenOf = (id) => APPS.filter((a) => a.parent === id);

export const HOME_ORDER_KEY = 'cc.home.order';
/** The apps hidden from the home screen (Settings → Edit Home Screen): their ids. */
export const HOME_HIDDEN_KEY = 'cc.home.hidden';
/** Apps moved to another category on the home screen (long press → drag): { appId: categoryId }. */
export const HOME_CATS_KEY = 'cc.home.cats';
/** An app's home-screen category: where you moved it, else its own. */
export const catOf = (app, moved = null) => (moved && typeof moved === 'object' && CATEGORIES.some((c) => c.id === moved[app.id] && c.id !== 'updates') ? moved[app.id] : app.cat ?? 'productivity');
/** Whether `id` is hidden, by the list kept (`hidden`: an array of ids, or anything else for none). */
export const isHidden = (id, hidden) => Array.isArray(hidden) && hidden.includes(id);
/** The apps on the home screen, in the order you set in Settings (apps added later go at the end). */
export function homeApps(order = null) {
  const list = APPS.filter((a) => a.home !== false);
  if (!Array.isArray(order)) return list;
  // (Updates became Weather and Sports: they take its place. QR went into Files → Scan.)
  // (WorldAtlas went into Minecraft: it takes its place.)
  order = order.flatMap((id) => (id === 'updates' ? ['weather', 'sports'] : id === 'qr' ? [] : id === 'worldatlas' ? ['minecraft'] : [id]));
  order = order.filter((id, i) => order.indexOf(id) === i);
  const pos = new Map(order.map((id, i) => [id, i]));
  return [...list].sort((a, b) => (pos.get(a.id) ?? 1e9 + list.indexOf(a)) - (pos.get(b.id) ?? 1e9 + list.indexOf(b)));
}

/**
 * Old links (bookmarks, autosaved hashes, links in shared notes) to where things are now: the Tools
 * hub became separate apps, the Editor became Files.
 */
export function redirect(hash) {
  if (hash === '#/tools' || hash === '#/tools/') return '#/';
  // Packages is gone: its old links open Updates.
  if (/^#\/(updates\/)?packages(\/.*)?$/.test(hash)) return '#/updates';
  // World became Travel (#/world still) and World Trivia: #/travel opens Travel.
  if (/^#\/travel(\/.*)?$/.test(hash)) return '#/world';
  if (hash === '#/tools/convert') return '#/files/convert';
  // QR was an app of its own; it's part of Files → Scan now.
  if (/^#\/(tools\/)?qr(\/.*)?$/.test(hash)) return '#/files/qr';
  // (#/updates is the Updates page again: Calendar, Weather and Sports together.)
  // The Editor became Files (its photo editor: Files → Photo Editor).
  const m = /^#\/tools\/editor(\/.*)?$/.exec(hash);
  if (m) return m[1] && m[1] !== '/' ? `#/files${m[1]}` : '#/files/photo';
  const d = /^#\/tools\/draw(\/.*)?$/.exec(hash);
  if (d) return `#/draw${d[1] ?? ''}`;
  return null;
}
