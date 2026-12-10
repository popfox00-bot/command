# Command

A personal web app for the phone (and a three-screen desk on a computer): a home screen of apps for everyday
tools, updates, creativity and games. It is an installable PWA that works offline, keeps everything on the
device, and is served by GitHub Pages at **https://popfox00-bot.github.io/command/**.

## Install on an iPhone

Open **https://popfox00-bot.github.io/command/** in Safari, then Share → **Add to Home Screen**. It opens full
screen, works offline after the first visit, and updates itself in the background (a small banner offers the
new version; Settings → **Update to Latest Version** checks at once).

## The apps

The home screen is in categories, each a heading over its tiles (long-press any app to edit: drag apps
between categories, hide them with ✕, make folders, put one in the Dock with ⭐). The **Updates** card at the top
holds Calendar, Weather and Sports.

- **Updates**: **Calendar** (day, week and month; repeating events; reminders), **Weather** (forecast, radar,
  alerts) and **Sports** (your teams' games on a calendar with live scores and stats, or, switched at the top,
  **📰 Feed**: every NBA, NFL, MLB, NHL and college football game as a card in the teams' colors, live and final,
  with the stat leaders; filtered by league or by 📍 area, refreshed by itself, kept for offline).
- **Productivity**: Notes (and a grocery list), **Files** (Photo Editor with Collage and Cutout, Video Editor with
  2D → 3D and Phone Frame, Convert, PDF, and Scan with documents and QR codes), Draw, Units, Clock, Calculator,
  Garage, Parking, Law School, Travel, Storage, Laundry Timer, Recipes, Budget, Workouts, Plants, Focus, Meal
  Planner, Flash Cards, Checklists, Game of Life, Bills, Inventory and Language.
- **Creativity**: Rap, Shopping, Events, Playlist, Fun Facts, Video Shorts, Inkling and Trade Desk.
- **Games**: Fox Games (and each of its games), Daily Grid, Word Ladder, Quick Tap, World Trivia, GTA, Fortnite
  and **Minecraft** (WorldAtlas, Farms, Design, Map Art Builder, Resource Packs and Behavior Packs).

Across the app:

- **Spotlight**: pull down on Home (or press `/`) to search apps, your notes, bills, inventory and settings, and
  do sums.
- **Assistant** (🎙️ at the top, or ⌘/Ctrl + K): say or type what to do ("start world countries trivia", "set a
  timer for 10 minutes", "add milk to my grocery list", "show Japan on the map"). Speech is understood on the
  device after Settings → Voice is set up once.
- **The Dock**: Home in the middle and four Favorites, on every screen; each app can have it shown or tucked
  away.
- **Reminders** (Settings → Reminders): Garage maintenance, Law School deadlines, the Clock timer, parking
  meters, plants to water, bills due and warranties ending, as notifications or on the home screen. Nothing is sent anywhere.
- **Settings**: Edit Home Screen, Dock, Background, Storage, Reminders, Voice, Diagnostics and **Suggest
  Improvements** (ideas for future updates, kept on the phone; 📋 Copy all puts them on the clipboard as text).
  Minecraft → Behavior Packs keeps its own list of requests the same way.
- **On a computer** (a wide window with a mouse): three monitors on a desk, each showing an app, with a desk
  calendar, clock, calculator and a window with the live sky.

## Privacy and storage

Everything you make is kept on the device: in the browser's storage for this site. Online parts (weather,
scores, maps, translations' first download, the AI models' first download) only fetch public data, and say so
when there's no connection.

Command shares its web address's origin (popfox00-bot.github.io) with other sites. Browsers keep storage per
origin, so `web/ns.js` (the first script on every page) gives every localStorage key, sessionStorage key and
IndexedDB name Command uses a `command:` prefix, and the service worker's caches are named `cmd-…`. What
Command keeps is its own: nothing another site keeps on the same origin is read, changed or cleared by it.

## Development

The app is plain ES modules in `web/` (no build step); `web/sw.js` is the service worker, with its precache list
written by `npm run precache`. The background jobs (`src/`, run by GitHub Actions, optional) and the Cloudflare
Worker (`worker/`, optional) are described in their folders.

```sh
npm install
npm run precache    # the service worker's file list and version-now.js
npm test            # unit tests
npm run check       # syntax of every file
npm run typecheck
npm run secret-scan
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chromium npm run test:web   # browser tests (Playwright)
```

Serve the repository root (for example `npx serve .`) and open `/web/`; GitHub Pages serves the root, whose
`index.html` forwards to `web/`.

## Shipping

Deploys go out by merging to `main` (GitHub Pages). Each update: a new entry at the top of `web/version.js`,
this README kept current, `npm run precache`, then `npm test`, `npm run check`, `npm run typecheck`,
`npm run secret-scan` and `npm run test:web` all passing before a pull request.

## Credits

Libraries are vendored in `web/vendor/`, each with its license: pdf.js, pdf-lib, libwebp (jSquash), ZXing-C++
(zxing-wasm), uqr, Tesseract.js, face-api (the tiny face detector, for keeping people in frame), MediaPipe's
people segmenter, Transformers.js, mediabunny, gifenc, d3 and topojson. Map data: Natural Earth (public domain)
and us-atlas (US Census Bureau boundaries). Scores and schedules: ESPN's public scoreboards. Weather:
the US National Weather Service and Open-Meteo.
