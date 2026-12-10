// Home screen folders, like the iPhone's: while editing, an app held over another becomes a folder of the two (held
// over a folder, it goes in). A folder sits where its first app would, in that app's category, shows its first four
// apps as a 2×2 icon, and opens to its apps four at a time. One left with a single app is just that app again.
// Stored as { id: { name, apps: [ids] } } (synced with your layout).
import { store } from './dom.js';

export const FOLDERS_KEY = 'cc.home.folders';
export const readFolders = () => { const v = store.json(FOLDERS_KEY, null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
export const writeFolders = (f) => store.set(FOLDERS_KEY, JSON.stringify(tidy(f)));

/** Folders checked: only known app ids, each in one folder only, none with fewer than two (`known`: ids that exist). */
export function tidy(folders, known = null) {
  const out = {}; const seen = new Set();
  for (const [id, f] of Object.entries(folders ?? {})) {
    const apps = (Array.isArray(f?.apps) ? f.apps : []).filter((a) => typeof a === 'string' && !seen.has(a) && (!known || known.has(a)));
    if (apps.length < 2) continue; apps.forEach((a) => seen.add(a));
    out[id] = { name: String(f.name ?? '').trim().slice(0, 30) || 'Folder', apps };
  }
  return out;
}
/** The folder an app is in: its id, or null. */
export const folderOf = (folders, appId) => Object.keys(folders).find((id) => folders[id].apps.includes(appId)) ?? null;

/** A name for a new folder from its first two apps' category ("Productivity", "Games") or their names. */
export function nameFor(a, b, catName = '') { return catName || `${a.name} & ${b.name}`.slice(0, 30); }
let n = 0;
/** `dragged` held over `target`: a new folder of the two (target first), or `dragged` added to target's folder. → { folders, id }. */
export function drop(folders, { target, dragged, name = 'Folder' }) {
  const next = JSON.parse(JSON.stringify(folders));
  for (const f of Object.values(next)) f.apps = f.apps.filter((x) => x !== dragged);
  const into = folderOf(next, target) ?? (next[target] ? target : null);
  if (into) { next[into].apps.push(dragged); return { folders: tidy(next), id: into }; }
  const id = `f${Date.now().toString(36)}${(n++).toString(36)}`; next[id] = { name, apps: [target, dragged] };
  return { folders: tidy(next), id };
}
/** An app taken out of its folder (a folder left with one app is no more). */
export function takeOut(folders, appId) {
  const next = JSON.parse(JSON.stringify(folders)); for (const f of Object.values(next)) f.apps = f.apps.filter((x) => x !== appId);
  return tidy(next);
}
export const rename = (folders, id, name) => (folders[id] ? tidy({ ...folders, [id]: { ...folders[id], name } }) : folders);

/**
 * A category's tiles in order, with folders in: [{ app } | { folder: id, name, apps: [app…] }]. `apps`: the
 * category's apps in home order (shown ones only); a folder takes the place of its first app here; its apps in the
 * folder's own order (only those shown).
 */
export function plan(apps, folders) {
  const out = []; const placed = new Set(); const shown = new Map(apps.map((a) => [a.id, a]));
  for (const a of apps) {
    const fid = folderOf(folders, a.id);
    if (!fid) { out.push({ app: a }); continue; }
    if (placed.has(fid)) continue; placed.add(fid);
    const members = folders[fid].apps.map((id) => shown.get(id)).filter(Boolean);
    if (members.length >= 2) out.push({ folder: fid, name: folders[fid].name, apps: members }); else out.push({ app: members[0] ?? a });
  }
  return out;
}
/** Pages of four for an open folder: [[app×≤4], …]. */
export const pages = (list, per = 4) => Array.from({ length: Math.max(1, Math.ceil(list.length / per)) }, (_, i) => list.slice(i * per, i * per + per));
