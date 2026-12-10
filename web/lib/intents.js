// What the assistant asks an app to do when it opens (or opens again): kept for a moment in this tab's session
// storage, taken once by the app it's for. `setIntent('world', { trivia: 'flags', start: true })`; in World's mount:
// `takeIntent('world')`.
const KEY = 'cc.intent';
export function setIntent(app, data) { try { sessionStorage.setItem(KEY, JSON.stringify({ app, data, at: Date.now() })); } catch { /* private mode */ } }
/** The intent for `app` (and gone), if one was set in the last minute. */
export function takeIntent(app) {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (!v || v.app !== app || Date.now() - v.at > 60_000) return null;
    sessionStorage.removeItem(KEY); return v.data;
  } catch { return null; }
}
