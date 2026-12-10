// Command addition to WorldAtlas: several named worlds, each with its own seed, markers (saved
// coordinates), categories and settings, none shared. WorldAtlas (built from the minecraft repository, otherwise
// unchanged) keeps everything in one IndexedDB database, "worldatlas"; this script runs before it and points it at
// the chosen world's own database (the first world keeps "worldatlas", so nothing already there moves). A new
// world's database is made with its seed before WorldAtlas opens it, so it starts on that seed with no markers.
// The worlds are in WorldAtlas's ⚙ Settings, at the top (🌍 Worlds): open, add, rename, delete. Settings' version
// list is shown as the Bedrock versions each generator matches. WorldAtlas's own sync (its Apps Script) stays with
// the first world: it keeps one document, so another world syncing there would mix the two. Instead each world
// can be saved as a backup file (<name>.worldatlas.json, WorldAtlas's own export format, so its Import takes it
// too) and restored from one on any device.
(() => {
  'use strict';
  const REG = 'cc.worldatlas.worlds'; const CUR = 'cc.worldatlas.world'; const MAIN_DB = 'worldatlas'; const DEFAULT_SEED = '-2829401596156382806';
  const read = () => { try { const v = JSON.parse(localStorage.getItem(REG)); if (Array.isArray(v) && v.some((w) => w.id === 'main')) return v; } catch { /* fresh */ } return [{ id: 'main', name: 'My world', db: MAIN_DB }]; };
  const write = (v) => { try { localStorage.setItem(REG, JSON.stringify(v)); } catch { /* private mode */ } };
  write(read());
  let current = read().find((w) => w.id === localStorage.getItem(CUR)) ?? read()[0];
  const realOpen = indexedDB.open.bind(indexedDB);

  // ---- WorldAtlas opens the chosen world's database (its markers, categories and settings only) ----
  indexedDB.open = (name, version) => realOpen(name === MAIN_DB ? current.db : name, version);
  // (Its sync is the first world's only.)
  if (current.id !== 'main') {
    const realFetch = window.fetch.bind(window);
    window.fetch = (input, init) => { const u = String(input?.url ?? input); return /^https:\/\/script\.google(usercontent)?\.com\//.test(u) ? Promise.reject(new Error(`Sync is for your first world (${read()[0].name}) only.`)) : realFetch(input, init); };
  }

  // ---- seeds (64-bit, kept as decimal text, as WorldAtlas reads them) ----
  function normalizeSeed(input) {
    const s = String(input ?? '').trim().replace(/^<|>$/g, '').trim();
    if (!/^-?\d+$/.test(s)) return null;
    let v = BigInt(s); if (v < -(1n << 63n) || v >= 1n << 64n) return null;
    if (v >= 1n << 63n) v -= 1n << 64n; return v.toString();
  }
  const randomSeed = () => { const b = new BigUint64Array(1); crypto.getRandomValues(b); return normalizeSeed(String(b[0])); };

  // ---- a world's database ----
  function openRaw(db) {
    return new Promise((ok, no) => {
      const r = realOpen(db, 1);
      r.onupgradeneeded = () => { const d = r.result; for (const s of ['markers', 'categories', 'kv', 'tiles']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, s === 'markers' || s === 'categories' ? { keyPath: 'id' } : undefined); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  }
  async function makeWorld(db, seed, mc) {
    const d = await openRaw(db); const tx = d.transaction('kv', 'readwrite'); const kv = tx.objectStore('kv');
    kv.put({ seed, mc, sharedUpdatedAt: new Date().toISOString() }, 'settings'); kv.put({ markers: {}, categories: {} }, 'tombstones'); kv.put(true, 'initialized');
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); d.close();
  }
  async function infoOf(w) {
    try {
      const d = await openRaw(w.db);
      const get = (store, key) => new Promise((ok) => { const r = key === undefined ? d.transaction(store).objectStore(store).count() : d.transaction(store).objectStore(store).get(key); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
      const [s, n] = [await get('kv', 'settings'), await get('markers')]; d.close();
      return { seed: s?.seed ?? (w.id === 'main' ? DEFAULT_SEED : w.seed ?? ''), markers: n ?? 0 };
    } catch { return { seed: w.seed ?? '', markers: 0 }; }
  }
  const removeDb = (db) => new Promise((ok) => { const r = indexedDB.deleteDatabase(db); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
  /** A world's database made if this device doesn't have it yet. */
  async function ensureWorld(w) {
    if (w.id === 'main') return;
    const d = await openRaw(w.db); const has = await new Promise((ok) => { const r = d.transaction('kv').objectStore('kv').get('initialized'); r.onsuccess = () => ok(!!r.result); r.onerror = () => ok(false); }); d.close();
    if (!has) await makeWorld(w.db, w.seed ?? DEFAULT_SEED, w.mc ?? 0);
  }
  const go = async (w) => { try { await ensureWorld(w); } catch { /* WorldAtlas makes it then */ } localStorage.setItem(CUR, w.id); location.reload(); };

  // ---- 💾 backup files ----
  const backupName = (w) => `${w.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'World'}.worldatlas.json`;
  async function readWorld(w) {
    const d = await openRaw(w.db);
    const all = (store) => new Promise((ok) => { const r = d.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result ?? []); r.onerror = () => ok([]); });
    const settings = await new Promise((ok) => { const r = d.transaction('kv').objectStore('kv').get('settings'); r.onsuccess = () => ok(r.result ?? {}); r.onerror = () => ok({}); });
    const out = { format: 'worldatlas', version: 1, exportedAt: new Date().toISOString(), world: { name: w.name }, settings: { ...settings, seed: settings.seed ?? w.seed ?? DEFAULT_SEED, mc: settings.mc ?? w.mc ?? 0 }, categories: await all('categories'), markers: await all('markers') };
    delete out.settings.view; delete out.settings.measure; d.close(); return out;
  }
  async function writeWorld(db, data) {
    const d = await openRaw(db); const tx = d.transaction(['markers', 'categories', 'kv'], 'readwrite');
    const m = tx.objectStore('markers'); const c = tx.objectStore('categories'); const kv = tx.objectStore('kv'); m.clear(); c.clear();
    for (const x of data.markers ?? []) if (x?.id) m.put(x);
    for (const x of data.categories ?? []) if (x?.id) c.put(x);
    kv.put({ ...(data.settings ?? {}), sharedUpdatedAt: new Date().toISOString() }, 'settings'); kv.put({ markers: {}, categories: {} }, 'tombstones'); kv.put(true, 'initialized');
    await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); d.close();
  }
  async function backUpAll(note) {
    note('Saving…');
    try {
      for (const w of read()) {
        const data = await readWorld(w); const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = backupName(w); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      note('💾 Saved a backup file for each world.');
    } catch (e) { note(`Couldn't save: ${e?.message ?? e}`); }
  }
  async function restore(f, box) {
    let data; try { data = JSON.parse(await f.text()); } catch (e) { drawWorlds(box, `Couldn't read it: ${e?.message ?? e}`); return; }
    if (data?.format !== 'worldatlas' || !Array.isArray(data.markers)) { drawWorlds(box, 'That isn\'t a WorldAtlas backup.'); return; }
    const name = String(data.world?.name ?? f.name.replace(/\.worldatlas\.json$/i, '')).slice(0, 40); const list = read(); let w = list.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (w && !confirm(`Replace "${w.name}"'s markers and settings with this backup (${data.markers.length} marker${data.markers.length === 1 ? '' : 's'})?`)) return;
    if (!w) { const id = `w${Date.now().toString(36)}`; w = { id, name, db: `${MAIN_DB}-${id}`, seed: data.settings?.seed ?? DEFAULT_SEED, mc: data.settings?.mc ?? 0 }; write([...list, w]); }
    await writeWorld(w.db, data);
    if (w.id === current.id) location.reload(); else drawWorlds(box, `Restored ${w.name} (${data.markers.length} marker${data.markers.length === 1 ? '' : 's'}).`);
  }

  // ---- the Bedrock versions each generator matches (WorldAtlas lists them by Java version) ----
  const BEDROCK = { 0: 'Bedrock 1.21.50 and newer', 27: 'Bedrock 1.21.40–1.21.44', 26: 'Bedrock 1.21.0–1.21.31', 25: 'Bedrock 1.20', 24: 'Bedrock 1.19.50–1.19.83', 23: 'Bedrock 1.19.0–1.19.41', 22: 'Bedrock 1.18' };
  const VERSIONS = [[0, BEDROCK[0]], [27, BEDROCK[27]], [26, BEDROCK[26]], [25, BEDROCK[25]], [24, BEDROCK[24]], [23, BEDROCK[23]], [22, BEDROCK[22]]];

  // ---- 🌍 Worlds, in Settings ----
  const h = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) n.append(c); return n; };
  async function drawWorlds(box, note = '') {
    const list = read(); const info = await Promise.all(list.map(infoOf));
    const name = h('input', { type: 'text', maxlength: '40', placeholder: 'Name', 'aria-label': 'New world name', autocomplete: 'off' });
    const seed = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'Seed (a number)', 'aria-label': 'New world seed', autocomplete: 'off', spellcheck: 'false' });
    const ver = h('select', { 'aria-label': 'New world version' }, VERSIONS.map(([mc, label]) => h('option', { value: String(mc), text: label })));
    const msg = h('p', { class: 'cc-worlds-msg', role: 'status', text: note });
    const say = (t) => { msg.textContent = t; };
    const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Backup file' });
    pick.addEventListener('change', () => { const f = pick.files?.[0]; if (f) restore(f, box); });
    const backupBox = h('div', { class: 'cc-worlds-backup' },
      h('strong', { text: '💾 Backups' }),
      h('p', { class: 'hint', text: 'Each world\'s markers, categories and settings, as a file on this device, to keep or restore on any device.' }),
      h('div', { class: 'cc-worlds-acts' },
        h('button', { type: 'button', text: '💾 Save all worlds', onclick: () => backUpAll(say) }),
        h('button', { type: 'button', text: '⬆ Restore from a file…', onclick: () => pick.click() })),
      pick);
    box.replaceChildren(
      h('h3', { text: '🌍 Worlds' }),
      h('p', { class: 'hint', text: 'Each world has its own seed, markers (saved coordinates) and settings; nothing is shared between them. Your first world keeps sync.' }),
      h('ul', { class: 'cc-worlds-list' }, list.map((w, i) => h('li', { class: w.id === current.id ? 'on' : '' },
        h('div', { class: 'cc-worlds-what' }, h('strong', { text: w.name }), h('span', { text: `Seed ${info[i].seed || '?'} · ${info[i].markers} marker${info[i].markers === 1 ? '' : 's'}${w.id === current.id ? ' · open now' : ''}` })),
        h('div', { class: 'cc-worlds-acts' },
          w.id === current.id ? null : h('button', { type: 'button', class: 'primary', text: 'Open', 'aria-label': `Open ${w.name}`, onclick: () => go(w) }),
          h('button', { type: 'button', text: 'Rename', 'aria-label': `Rename ${w.name}`, onclick: () => { const n = prompt('World name', w.name); if (!n || !n.trim()) return; const v = read(); const x = v.find((y) => y.id === w.id); if (x) x.name = n.trim().slice(0, 40); write(v); if (w.id === current.id) { current = x; title(); } drawWorlds(box); } }),
          w.id === 'main' || w.id === current.id ? null : h('button', { type: 'button', class: 'danger', text: 'Delete', 'aria-label': `Delete ${w.name}`, onclick: async () => { if (!confirm(`Delete "${w.name}" and all its markers? This can't be undone.`)) return; write(read().filter((y) => y.id !== w.id)); await removeDb(w.db); drawWorlds(box, `Deleted ${w.name}.`); } }))))),
      h('form', { class: 'cc-worlds-new', onsubmit: async (e) => {
        e.preventDefault(); const n = name.value.trim(); const s = normalizeSeed(seed.value);
        if (!n) { msg.textContent = 'Give the world a name.'; name.focus(); return; }
        if (!s) { msg.textContent = 'Enter its seed: a number (in Minecraft: pause → Settings → Game → Seed), or tap 🎲.'; seed.focus(); return; }
        if (read().some((w) => w.name.toLowerCase() === n.toLowerCase())) { msg.textContent = 'There\'s already a world with that name.'; return; }
        const id = `w${Date.now().toString(36)}`; const w = { id, name: n.slice(0, 40), db: `${MAIN_DB}-${id}`, seed: s, mc: Number(ver.value) };
        try { await makeWorld(w.db, s, Number(ver.value)); } catch (err) { msg.textContent = `Couldn't make it: ${err?.message ?? err}`; return; }
        write([...read(), w]); go(w);
      } },
      h('strong', { text: '+ New world' }), name,
      h('div', { class: 'cc-worlds-seed' }, seed, h('button', { type: 'button', 'aria-label': 'Random seed', title: 'Random seed', text: '🎲', onclick: () => { seed.value = randomSeed(); } })),
      ver,
      h('button', { type: 'submit', class: 'primary', text: 'Add and open' })),
      backupBox,
      msg);
  }
  /** WorldAtlas's Settings, when it opens: 🌍 Worlds first, the versions as Bedrock's, sync noted as the first world's. */
  function intoSettings(settings) {
    if (settings.dataset.ccWorlds) return; settings.dataset.ccWorlds = '1';
    const box = h('section', { class: 'cc-worlds', 'aria-label': 'Worlds' }); settings.prepend(box); drawWorlds(box);
    for (const sel of settings.querySelectorAll('select')) {
      if (![...sel.options].some((o) => /Java 1\.1[89]|Java 1\.2/.test(o.textContent))) continue;
      for (const o of sel.options) if (BEDROCK[o.value] != null) o.textContent = BEDROCK[o.value];
      const label = sel.closest('label, .field')?.querySelector('span'); if (label && /Generator version/.test(label.textContent)) label.textContent = 'Minecraft version (Bedrock)';
    }
    for (const p of settings.querySelectorAll('p.hint')) if (/^Biomes: Java-parity generator/.test(p.textContent)) p.textContent = 'Biomes: Bedrock and Java have made the same Overworld from a seed since 1.18, so this map matches your Bedrock world (generated with cubiomes). The Nether and End maps differ, so they aren\'t shown. Structures are predicted experimentally (the castle button), trusted only as far as they match your finds.';
    if (current.id !== 'main') { const sync = [...settings.querySelectorAll('h3')].find((x) => /Sync/.test(x.textContent)); sync?.after(h('p', { class: 'hint cc-worlds-sync', text: `Sync is for your first world (${read()[0].name}) only: ${current.name} is kept on this device.` })); }
  }
  const title = () => { document.title = `${current.name} · WorldAtlas`; };
  function watch() {
    title();
    for (const s of document.querySelectorAll('.settings')) intoSettings(s);
    new MutationObserver(() => { for (const s of document.querySelectorAll('.settings:not([data-cc-worlds])')) intoSettings(s); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
