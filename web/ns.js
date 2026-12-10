// Command's own storage. Command shares its web address's origin (popfox00-bot.github.io) with other sites, and
// the browser keeps localStorage, sessionStorage and IndexedDB per origin, not per site. So every key and every
// database name Command uses gets "command:" in front of it here, before anything else on the page runs: what
// Command keeps is its own, and nothing kept by another site on the origin is read, changed or cleared by it.
// Loaded first on every page of the app (index.html and each page of its own, as a plain script). The service
// worker, which can't load it, names its database the same way (sw.js).
(() => {
  'use strict';
  const P = 'command:';
  const S = globalThis.Storage?.prototype;
  if (!S || S.getItem.ns === P) return;
  const get = S.getItem; const set = S.setItem; const rem = S.removeItem; const key = S.key;
  const len = Object.getOwnPropertyDescriptor(S, 'length').get;
  /** This store's own keys (raw, with the prefix). */
  const own = (st) => { const out = []; const n = len.call(st); for (let i = 0; i < n; i++) { const k = key.call(st, i); if (k != null && k.startsWith(P)) out.push(k); } return out; };
  const getItem = function (k) { return get.call(this, P + k); };
  getItem.ns = P;
  S.getItem = getItem;
  S.setItem = function (k, v) { return set.call(this, P + k, v); };
  S.removeItem = function (k) { return rem.call(this, P + k); };
  S.key = function (i) { const k = own(this)[i]; return k == null ? null : k.slice(P.length); };
  S.clear = function () { for (const k of own(this)) rem.call(this, k); };
  Object.defineProperty(S, 'length', { configurable: true, enumerable: true, get() { return own(this).length; } });

  const F = globalThis.IDBFactory?.prototype;
  if (F) {
    const open = F.open; const del = F.deleteDatabase; const dbs = F.databases;
    F.open = function (name, version) { return version === undefined ? open.call(this, P + name) : open.call(this, P + name, version); };
    F.deleteDatabase = function (name) { return del.call(this, P + name); };
    if (dbs) F.databases = async function () { return (await dbs.call(this)).filter((d) => d.name?.startsWith(P)).map((d) => ({ ...d, name: d.name.slice(P.length) })); };
  }
})();
