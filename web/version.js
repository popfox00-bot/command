// The app's version and what changed in each, newest first: shown small at the top right of the home
// screen (tap it for this list). One version per update that went out (the number counts them).
// Add an entry at the top with each update.

/** @type {{ v: string, date: string, notes: string }[]} */
export const HISTORY = [
  { v: '1.0', date: '2026-12-10', notes: 'Command, the first version: a home screen of apps for everyday tools, updates, creativity and games, kept on this device and working offline. Productivity: Notes, Files (Photo Editor with Collage and Cutout, Video Editor, Convert, PDF, Scan), Draw, Units, Clock, Calculator, Garage, Parking, Law School, Travel, Storage, Laundry Timer, Recipes, Budget, Workouts, Plants, Focus, Meal Planner, Flash Cards, Checklists, Game of Life, Bills, Inventory and Language. Creativity: Rap, Shopping, Events, Playlist, Fun Facts, Video Shorts, Inkling and Trade Desk. Games: Fox Games, Daily Grid, Word Ladder, Quick Tap, World Trivia, GTA, Fortnite and Minecraft. Updates: Calendar, Weather and Sports, where 📰 Feed (at the top of Sports) shows every NBA, NFL, MLB, NHL and college football game as a card in the teams\' colours, live and final, with the stat leaders. Spotlight, the Assistant, the Dock, Reminders and, on a computer, a three-monitor desk. Everything Command keeps is its own, apart from any other site on the same web address.' },
];

/** The version running now. */
export const VERSION = HISTORY[0].v;
