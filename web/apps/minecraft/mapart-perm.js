// Map Art Builder → 🔑 the permanent Map Art add-on: installed once, it builds any picture from its code, so no new
// file per picture. /mapart:build CODE (or each piece of a long one, in any order) builds it where you stand,
// /mapart:status says which pieces are in, /mapart:clear forgets them, and /manual gives the same instruction book
// as every Map Art add-on. Its script reads codes with mapcode.js itself (the same file Command writes them
// with). Fixed ids, so downloading it again updates it instead of adding a second one.
import { makeZip } from './mapart-core.js';
import { manualStructure, MANUAL_FUNCTION, STRUCTURE, STRUCTURE_FILE, SERVER_VERSION } from './mapart-manual.js';
import { CODE_VERSION } from './mapcode.js';

export const PERM_NAME = 'Map Art (codes)';
export const PERM_FILE = 'MapArt_codes.mcaddon';
const IDS = { header: '00c7bddd-b7cc-460d-b826-1949989e914e', data: '643c4ddf-5bf8-4962-b31d-6e9f23860d2e', script: 'e9555a68-b8fc-4512-9aad-746b068c98bb' };

/** The add-on's script (scripts/main.js; it imports ./mapcode.js beside it). */
export const PERM_SCRIPT = `// Map Art (codes): builds a picture from its Command code. /mapart:build CODE, /mapart:status, /mapart:clear, /manual.
import { world, system, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus } from '@minecraft/server';
import { parsePiece, tagMatches, codeToArt } from './mapcode.js';

const OK = CustomCommandStatus.Success; const NO = CustomCommandStatus.Failure;
const playerOf = (origin) => origin.sourceEntity ?? origin.initiator;
// (Pieces typed so far, each player's: { tag, n, got: { i: text } }, kept in the world.)
const keyOf = (p) => 'mapart:pieces:' + p.id;
const mem = new Map();
function loadPieces(p) {
  if (!mem.has(p.id)) { let v = null; try { const s = world.getDynamicProperty(keyOf(p)); if (typeof s === 'string') v = JSON.parse(s); } catch (e) { v = null; } mem.set(p.id, v); }
  return mem.get(p.id);
}
function savePieces(p, v) { mem.set(p.id, v); system.run(() => { try { world.setDynamicProperty(keyOf(p), v ? JSON.stringify(v) : undefined); } catch (e) { /* (kept for this session) */ } }); }
const missingOf = (st) => { const m = []; for (let i = 1; i <= st.n; i++) if (!(i in st.got)) m.push(i); return m; };

function build(origin, code) {
  const p = playerOf(origin); if (!p) return { status: NO, message: 'Run /mapart:build as a player.' };
  let piece; try { piece = parsePiece(code); } catch (e) { return { status: NO, message: String(e.message || e) }; }
  let text = piece.text; let tag = '';
  if (piece.n > 1) {
    let st = loadPieces(p); if (!st || st.tag !== piece.tag || st.n !== piece.n) st = { tag: piece.tag, n: piece.n, got: {} };
    st.got[piece.i] = piece.text; const miss = missingOf(st);
    if (miss.length) { savePieces(p, st); return { status: OK, message: 'Map Art: piece ' + piece.i + ' of ' + piece.n + ' in. Still to paste: ' + miss.join(', ') + '.' }; }
    text = ''; for (let i = 1; i <= st.n; i++) text += st.got[i]; tag = st.tag;
  }
  let art; try { art = codeToArt(text); } catch (e) { return { status: NO, message: 'Map Art: ' + String(e.message || e) }; }
  if (tag && !tagMatches(art.check, tag)) return { status: NO, message: 'Map Art: those pieces don\\'t make one code. /mapart:clear, then paste them again.' };
  if (tag) savePieces(p, null);
  const n = art.w * art.scale * art.h * art.scale;
  system.run(() => start(p, art));
  return { status: OK, message: 'Map Art: building ' + art.w * art.scale + ' x ' + art.h * art.scale + (art.wall ? ' (a wall)' : '') + ', up to ' + n + ' blocks. Stay close until it says done.' };
}

function start(p, art) {
  const dim = p.dimension; const loc = p.location; const k = art.scale;
  const px = Math.floor(loc.x); const py = Math.floor(loc.y); const pz = Math.floor(loc.z);
  const W = art.w * k; const H = art.h * k;
  const x0 = px - Math.floor(W / 2);
  const z0 = art.wall ? pz - 4 : pz - Math.floor(H / 2);
  const range = dim.heightRange ?? { min: -64, max: 320 };
  const yLow = art.wall ? py : py - (art.support ? 1 : 0); const yHigh = art.wall ? py + H - 1 : py;
  if (yLow < range.min || yHigh >= range.max) { p.sendMessage('Map Art: it would go outside the world (Y ' + yLow + ' to ' + yHigh + '). Move and try again.'); return; }
  // (Ticking areas keep the far parts loaded while it builds; removed after.)
  const D = art.wall ? 1 : H; const areas = [];
  for (let ax = 0; ax < W; ax += 128) for (let az = 0; az < D; az += 128) areas.push([x0 + ax, z0 + az, x0 + Math.min(W, ax + 128) - 1, z0 + Math.min(D, az + 128) - 1]);
  const names = areas.map((_, i) => 'mapart_code_' + (i + 1));
  const cmd = (c) => { try { dim.runCommand(c); } catch (e) { /* (an area that wasn't there, or the limit) */ } };
  for (let i = 1; i <= 4; i++) cmd('tickingarea remove mapart_code_' + i);
  areas.forEach((a, i) => cmd('tickingarea add ' + a[0] + ' ' + py + ' ' + a[1] + ' ' + a[2] + ' ' + py + ' ' + a[3] + ' ' + names[i] + ' true'));
  const place = (x, y, z, id) => { try { const b = dim.getBlock({ x, y, z }); if (!b) return false; b.setType(id); return true; } catch (e) { return false; } };
  system.runJob((function* () {
    const total = art.cells.length * k * k; let done = 0; let shown = 0; let later = [];
    for (let r = 0; r < art.h; r++) for (let c = 0; c < art.w; c++) {
      const id = art.blocks[art.cells[r * art.w + c]];
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
        done++;
        if (id === 'minecraft:air') continue;
        const x = x0 + c * k + a;
        if (art.wall) { const y = py + H - 1 - (r * k + b); if (!place(x, y, z0, id)) later.push([x, y, z0, id]); } else {
          const z = z0 + r * k + b;
          if (art.support && !place(x, py - 1, z, 'minecraft:stone')) later.push([x, py - 1, z, 'minecraft:stone']);
          if (!place(x, py, z, id)) later.push([x, py, z, id]);
        }
        const pct = Math.floor((done * 100) / total); if (pct >= shown + 25 && pct < 100) { shown = pct - (pct % 25); p.sendMessage('Map Art: ' + shown + '%'); }
        yield;
      }
    }
    // (Parts still loading: tried again for up to 30 seconds.)
    for (let tries = 0; later.length && tries < 600; tries++) { const t = system.currentTick; while (system.currentTick === t) yield; later = later.filter((q) => !place(q[0], q[1], q[2], q[3])); }
    for (const nm of names) cmd('tickingarea remove ' + nm);
    p.sendMessage(later.length ? 'Map Art: done, but ' + later.length + ' blocks were too far to load. Stand nearer the middle and run the same code again.' : 'Map Art: done!');
  })());
}

system.beforeEvents.startup.subscribe(({ customCommandRegistry: reg }) => {
  const add = (def, fn) => { try { reg.registerCommand({ permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false, ...def }, fn); } catch (e) { /* (already there) */ } };
  add({ name: 'mapart:build', description: 'Build a picture from its Map Art code (or one piece of a long code)', mandatoryParameters: [{ name: 'code', type: CustomCommandParamType.String }] }, (origin, code) => build(origin, code));
  add({ name: 'mapart:status', description: 'Which pieces of a Map Art code are in' }, (origin) => {
    const p = playerOf(origin); const st = p && loadPieces(p);
    if (!st) return { status: OK, message: 'Map Art: no pieces waiting. Paste a code with /mapart:build CODE.' };
    const miss = missingOf(st); return { status: OK, message: 'Map Art: ' + (st.n - miss.length) + ' of ' + st.n + ' pieces in. Still to paste: ' + miss.join(', ') + '.' };
  });
  add({ name: 'mapart:clear', description: 'Forget the Map Art code pieces pasted so far' }, (origin) => { const p = playerOf(origin); if (p) savePieces(p, null); return { status: OK, message: 'Map Art: pieces cleared.' }; });
  add({ name: 'mapart:manual', description: 'Get the Map Art instruction book' }, (origin) => {
    const p = playerOf(origin); if (!p) return { status: NO, message: 'Run /manual as a player.' };
    system.run(() => { try { p.runCommand('structure load ${STRUCTURE} ~ ~ ~'); } catch (e) { console.warn('Map Art manual: ' + e); } });
    return { status: OK, message: 'Here is the Map Art manual: pick up the book at your feet.' };
  });
});
`;

/** The permanent add-on: { zip, name }. `codecSource`: the text of mapcode.js (shipped as scripts/mapcode.js). */
export function permanentAddon(codecSource) {
  if (!/export function codeToArt|export const codeToArt/.test(codecSource)) throw new Error('The code reader is missing.');
  const enc = new TextEncoder(); const folder = 'MapArt_codes/';
  const manifest = {
    format_version: 2,
    header: { name: PERM_NAME, description: 'Builds pictures from Command\'s Map Art codes: /mapart:build CODE. Type /manual for the instruction book.', uuid: IDS.header, version: [1, CODE_VERSION, 0], min_engine_version: [1, 21, 0] },
    modules: [{ type: 'data', uuid: IDS.data, version: [1, CODE_VERSION, 0] }, { type: 'script', language: 'javascript', uuid: IDS.script, version: [1, CODE_VERSION, 0], entry: 'scripts/main.js' }],
    dependencies: [{ module_name: '@minecraft/server', version: SERVER_VERSION }],
  };
  const files = [
    { name: `${folder}manifest.json`, data: enc.encode(JSON.stringify(manifest, null, 2)) },
    { name: `${folder}scripts/main.js`, data: enc.encode(PERM_SCRIPT) },
    { name: `${folder}scripts/mapcode.js`, data: enc.encode(codecSource) },
    { name: folder + STRUCTURE_FILE, data: manualStructure() },
    { name: `${folder}functions/manual.mcfunction`, data: enc.encode(MANUAL_FUNCTION) },
  ];
  return { zip: makeZip(files), name: PERM_FILE };
}
