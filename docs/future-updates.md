# Future updates (saved, not built yet)

Requests the owner asked to keep for later. Nothing here is built until the owner says go.

## Saved 2026-12-10 (found while making Command 1.0)

### AI models: a cache of Command's own
- The downloaded AI models (Language's translations, the assistant's speech, Video Editor's 2D → 3D) are kept in the
  browser's `transformers-cache`, which every site on popfox00-bot.github.io shares. So removing a language model in
  Command removes it for another site there too, and the other way round.
- Fix: give Transformers.js a cache name of Command's own (`env.cacheKey`, set in each worker that loads it, and in
  `web/apps/language/language.js`, `web/lib/assistant-speech.js` and `web/tools/video/video-ops.js`, which look in the cache).

### WorldAtlas: its own sync
- WorldAtlas (`web/apps/worldatlas/`, the minecraft repository's build) still has its own sync to an Apps Script,
  with a key typed into a hidden field. It's the first world's only.
- To decide: keep it, or take it out of the build (in the minecraft repository, then copied here again).

### Tests to add
- WorldAtlas → 🌍 Worlds → 💾 Backups: save all worlds as files, then restore one (its markers back), in
  `test/browser/worldatlas-tutorials.e2e.js`.
- Map Art Builder → 🕘 Recent codes: a copied code remembered on this device, then deleted (the browser half; the
  unit test is `test/mapcode-recent.test.js`).

### Tidy names (optional)
- Storage keys inside the app still start `cc.` and its events `cc-` (`cc.home.order`, `cc-activity`…), and the pages of
  their own load a `cc-frame.css`. They're Command's own (web/ns.js keeps them apart), but could be renamed to
  `cmd.` with a one-time move of what's already saved.
