# Working on Command

## Suggested improvements and behavior pack requests

Settings → **Suggest Improvements** and Minecraft → **Behavior Packs** keep the owner's ideas on the phone. The
owner shares them by tapping **📋 Copy all** and pasting the text into the session (one line each:
`- [ ] date (id): the text`). When they do, list them back, and **always ask before writing anything** for
them: never change code for one without the owner's go-ahead in that session.

## Storage

Command shares its origin (popfox00-bot.github.io) with other sites. `web/ns.js` loads first on every page and
puts `command:` in front of every localStorage/sessionStorage key and IndexedDB name; the service worker names
its caches `cmd-…` (and only ever deletes its own). Any new page of its own (an `index.html` under `web/apps/`)
loads `ns.js` first too.

## Shipping

Deploys go out by merging to `main` (GitHub Pages). Each update: a new entry at the top of
`web/version.js`, the README kept current, `npm run precache`, then `npm test`, `npm run check`,
`npm run typecheck`, `npm run secret-scan` and `npm run test:web` all passing before a PR.
