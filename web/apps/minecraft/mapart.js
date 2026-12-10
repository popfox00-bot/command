// Minecraft → Map Art Builder: block art (a photo, a block map or 3D model, or a design sent from 🎨 Design) into
// Minecraft Bedrock, two ways:
//  🔑 Code: a short code to type in the game; the permanent Map Art (codes) add-on, installed once, builds it
//     (mapcode.js, mapcode-prep.js, mapart-perm.js). Flat pictures and walls.
//  📦 Add-on file: an add-on for this picture (.mcaddon; mapart-core.js), for anything, 3D models and big art too.
// 🕘 Recent codes: each code copied is remembered (never the picture) on this device (mapcode-recent.js). All on
// this device, offline.
import { css, el, fill, store } from '../../lib/dom.js';
import { downloadBlob, shareFiles, canShareFiles } from '../../lib/files.js';
import { parseInput, buildAddon, planSize, gridFromPixels, PALETTE, COLOR_OF, baseName, slug } from './mapart-core.js';
import { GROUPS } from './design-core.js';
import { bedrockId } from './design-3d.js';
import { takeHandOff } from './mapart-handoff.js';
import { codeFor, COLOR_LIMITS, CLEANUPS } from './mapcode-prep.js';
import { permanentAddon, PERM_FILE } from './mapart-perm.js';
import * as recent from './mapcode-recent.js';

css(new URL('./mapart.css', import.meta.url));

const KEY = 'cc.mapart.options';
const DEFAULTS = { tab: 'code', name: 'sunset', orient: 'flat', scale: 1, support: true, ax: '', ay: '', az: '', width: 128, fam: 'concrete,wool,terracotta', colors: 0, clean: 'off', style: 'compact', piece: 450 };
// (Preview colours: the Builder's own, Design's blocks, a few more; anything else a colour from its name.)
const KNOWN = { 'minecraft:stone': [125, 125, 125], 'minecraft:glass': [200, 225, 230], 'minecraft:dirt': [134, 96, 67], 'minecraft:grass_block': [110, 150, 70], 'minecraft:oak_log': [110, 85, 50], 'minecraft:oak_planks': [162, 130, 78], 'minecraft:oak_leaves': [60, 110, 40], 'minecraft:gold_block': [246, 208, 61], 'minecraft:cobblestone': [120, 120, 120], 'minecraft:sand': [219, 207, 163], 'minecraft:snow': [240, 250, 250], 'minecraft:water': [50, 90, 200], 'minecraft:deepslate': [80, 80, 83] };
for (const g of GROUPS) for (const [id, , hex] of g.blocks) { const n = bedrockId(id); if (!COLOR_OF[n] && !KNOWN[n]) KNOWN[n] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); }
const hashColor = (n) => { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) | 0; return [h & 255, (h >> 8) & 255, (h >> 16) & 255]; };
const colorOf = (key) => { const n = baseName(key); return COLOR_OF[n] || KNOWN[n] || hashColor(n); };

/** The sample: a little sunset, 32 × 32. */
function sample2d() {
  const g = [];
  for (let y = 0; y < 32; y++) {
    const r = [];
    for (let x = 0; x < 32; x++) {
      let b; const dx = x - 16; const dy = y - 19; const sun = dx * dx + dy * dy < 49;
      if (y >= 22) { b = (x + y) % 5 === 0 && y < 26 ? 'light_blue_concrete' : (y < 27 ? 'cyan_concrete' : 'blue_concrete'); if (Math.abs(dx) < 6 - (y - 22) && y < 27 && (x % 2 === 0)) b = 'yellow_concrete'; } else if (sun) b = dy < -3 ? 'yellow_concrete' : 'orange_concrete';
      else b = y < 5 ? 'purple_concrete' : y < 10 ? 'magenta_wool' : y < 15 ? 'pink_concrete' : y < 19 ? 'orange_wool' : 'red_terracotta';
      if ((y === 6 && x > 3 && x < 11) || (y === 7 && x > 5 && x < 13) || (y === 11 && x > 19 && x < 29)) b = 'white_wool';
      r.push(b);
    }
    g.push(r);
  }
  return JSON.stringify(g);
}

export function mount(host) {
  const o = { ...DEFAULTS, ...store.json(KEY, {}) }; const save = () => store.set(KEY, JSON.stringify(o));
  let src = null; let label = ''; let view = 'top'; let lastImg = null; let pasting = false; let code = null; let srcName = ''; let srcAt = 0; const opened = {};
  const cv = el('canvas', { class: 'mab-cv', width: 32, height: 32, 'aria-label': 'Preview of the art in blocks' }); const ctx = cv.getContext('2d');
  const msg = el('p', { class: 'small', role: 'status', id: 'mab-msg' });
  const setMsg = (t, kind = '') => { msg.textContent = t; msg.className = `small${kind === 'err' ? ' mab-err' : kind === 'ok' ? ' mab-ok' : ''}`; };
  const txt = el('textarea', { class: 'mab-txt', spellcheck: 'false', 'aria-label': 'Block map or 3D model', placeholder: '[["white_concrete","red_wool"], …] or a .mapart3d.json' });
  const fileMap = el('input', { type: 'file', accept: '.json,.csv,.tsv,.txt,application/json,text/*', class: 'visually-hidden', id: 'mab-file', 'aria-label': 'Open a block list file' });
  const fileImg = el('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', id: 'mab-photo', 'aria-label': 'Upload a photo' });
  const top = el('div', { class: 'mab-source' }); const view_ = el('div', { class: 'mab-preview' }); const how = el('div', { class: 'mab-how' });
  host.append(el('div', { class: 'mab' }, top, view_, how, helpBox(), fileMap, fileImg));

  // ---- the art in ----
  function fromText(t, lbl, name = lbl) {
    srcName = name || 'Map art'; srcAt = Date.now();
    try { src = parseInput(t); label = lbl || (src.kind === '3d' ? 'Your 3D model' : 'Your block map'); setMsg(''); } catch (e) { setMsg(e.message, 'err'); }
    render();
  }
  function fromImage() {
    if (!lastImg) return;
    const W = Math.max(8, Math.min(1024, Math.round(o.width) || 128)); const H = Math.max(1, Math.round((lastImg.height * W) / lastImg.width));
    if (H > 2048) { setMsg(`That photo would be ${H} blocks tall. Make it narrower.`, 'err'); return; }
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(lastImg, 0, 0, W, H);
    const pal = PALETTE.filter((p) => o.fam.split(',').includes(p.family));
    src = { kind: '2d', grid: gridFromPixels(x.getImageData(0, 0, W, H).data, W, H, pal) }; label = 'Your photo'; setMsg(''); render();
  }
  fileMap.addEventListener('change', () => { const f = fileMap.files[0]; fileMap.value = ''; if (!f) return; if (/^image\//.test(f.type)) { loadImg(f); return; } lastImg = null; f.text().then((t) => { txt.value = t.length > 200000 ? '' : t; fromText(t, f.name, f.name); }); });
  fileImg.addEventListener('change', () => { const f = fileImg.files[0]; fileImg.value = ''; if (f) loadImg(f); });
  function loadImg(f) { createImageBitmap(f).then((bmp) => { lastImg = bmp; pasting = false; srcName = f.name || 'Photo'; srcAt = Date.now(); fromImage(); }).catch(() => setMsg('That photo couldn\'t be read.', 'err')); }
  let tm; txt.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { lastImg = null; fromText(txt.value, 'Pasted'); }, 350); });

  const sel = (lbl, key, choices, { num = false, after = render } = {}) => { const s = el('select', { 'aria-label': lbl }, choices.map(([v, t]) => el('option', { value: String(v), text: t, selected: String(o[key]) === String(v) }))); s.addEventListener('change', () => { o[key] = num ? Number(s.value) : s.value; save(); after(); }); return el('label', { class: 'field' }, el('span', { text: lbl }), s); };
  const check = (lbl, key) => { const c = el('input', { type: 'checkbox', checked: o[key] }); c.addEventListener('change', () => { o[key] = c.checked; save(); render(); }); return el('label', { class: 'check' }, c, el('span', { text: lbl })); };

  function drawSource() {
    fill(top,
      el('button', { type: 'button', class: 'btn primary block mab-upload', text: lastImg ? '🖼 Upload another photo' : '🖼 Upload a photo', onclick: () => fileImg.click() }),
      el('div', { class: 'mab-src-btns' },
        el('button', { type: 'button', class: 'btn', text: '📂 File', onclick: () => fileMap.click() }),
        el('button', { type: 'button', class: `btn${pasting ? ' active' : ''}`, text: '📋 Paste', 'aria-pressed': String(pasting), onclick: () => { pasting = !pasting; render(); if (pasting) txt.focus(); } }),
        el('a', { class: 'btn ghost', href: '#/mcdesign', text: '🎨 Design' })),
      pasting ? el('div', { class: 'mab-paste' }, txt, el('p', { class: 'small muted', text: 'A block map (a grid of block names, x,y lists, CSV) or a 3D model (Design\'s .mapart3d.json, x,y,z lists).' })) : null,
      lastImg ? el('div', { class: 'mcd-row' },
        sel('Width in blocks', 'width', [32, 48, 64, 96, 128, 192, 256].map((n) => [n, `${n}${n === 128 ? ' (one map)' : ''}`]), { num: true, after: fromImage }),
        sel('Blocks', 'fam', [['concrete,wool,terracotta', 'Concrete, wool, terracotta'], ['concrete', 'Concrete'], ['wool', 'Wool'], ['concrete,terracotta', 'Concrete, terracotta']], { after: fromImage })) : null);
  }

  // ---- the preview: a block map as it is; a 3D model from the top, front (from the south) or side (from the east) ----
  function draw2d(g) {
    const h = g.length; const w = g[0].length; cv.width = w; cv.height = h; const im = ctx.createImageData(w, h); const kinds = new Set(); let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const b = g[y][x]; if (!b) continue; kinds.add(b); n++; const [r, gg, bl] = colorOf(b); const i = (y * w + x) * 4; im.data[i] = r; im.data[i + 1] = gg; im.data[i + 2] = bl; im.data[i + 3] = 255; }
    ctx.putImageData(im, 0, 0); return { w, h, n, kinds: kinds.size };
  }
  function draw3d(m) {
    let W; let H; let cell; let depth;
    if (view === 'top') { W = m.w; H = m.d; cell = (i) => m.zs[i] * W + m.xs[i]; depth = (i) => m.ys[i]; } else if (view === 'front') { W = m.w; H = m.hgt; cell = (i) => (H - 1 - m.ys[i]) * W + m.xs[i]; depth = (i) => m.zs[i]; } else { W = m.d; H = m.hgt; cell = (i) => (H - 1 - m.ys[i]) * W + (W - 1 - m.zs[i]); depth = (i) => m.xs[i]; }
    const zb = new Int32Array(W * H).fill(-1); const who = new Int32Array(W * H);
    for (let i = 0; i < m.count; i++) { const c = cell(i); const dp = depth(i); if (dp > zb[c]) { zb[c] = dp; who[c] = m.ps[i]; } }
    const range = view === 'top' ? m.hgt : view === 'front' ? m.d : m.w; cv.width = W; cv.height = H; const im = ctx.createImageData(W, H); const cols = m.palette.map(colorOf);
    for (let c = 0; c < W * H; c++) { if (zb[c] < 0) continue; const f = range > 1 ? 0.5 + (0.5 * zb[c]) / (range - 1) : 1; const [r, g, b] = cols[who[c]]; const i = c * 4; im.data[i] = r * f; im.data[i + 1] = g * f; im.data[i + 2] = b * f; im.data[i + 3] = 255; }
    ctx.putImageData(im, 0, 0); return { w: m.w, h: m.d, hgt: m.hgt, n: m.count, kinds: m.palette.length };
  }

  function render() {
    drawSource();
    const is3d = src?.kind === '3d';
    // (On 🔑 Code the picture is shown as the code will build it: fewer kinds, cleaned up.)
    code = null;
    if (src && !is3d && o.tab === 'code') {
      try { code = codeFor(src.grid, { colors: o.colors, clean: o.clean, colorOf, wall: o.orient === 'wall', support: o.support, scale: o.scale, style: o.style, max: o.piece }); } catch (e) { code = { error: e.message }; }
    }
    let info = null;
    if (src) { info = is3d ? draw3d(src.model) : draw2d(code?.grid ?? src.grid); const k = Math.max(1, Math.floor(480 / Math.max(cv.width, cv.height))); cv.style.width = `${cv.width * k}px`; }
    fill(view_,
      src ? el('div', { class: 'mab-view' }, el('span', { class: 'mab-tag', text: label }), cv) : el('div', { class: 'mab-view mab-empty' }, el('p', { class: 'muted', text: 'Choose a photo, open or paste a block map, or send a design from 🎨 Design.' })),
      is3d ? el('div', { class: 'segmented', role: 'group', 'aria-label': '3D view' }, [['top', 'Top'], ['front', 'Front'], ['side', 'Side']].map(([v, t]) => el('button', { type: 'button', class: `seg${view === v ? ' active' : ''}`, 'aria-pressed': String(view === v), text: t, onclick: () => { view = v; render(); } }))) : null,
      info ? el('p', { class: 'mab-stats', 'aria-label': 'The art' }, is3d ? `${info.w} × ${info.hgt} × ${info.h} (wide × tall × deep) · ${info.n.toLocaleString()} blocks · ${info.kinds} kinds` : `${info.w} × ${info.h} · ${info.n.toLocaleString()} blocks · ${info.kinds} kinds`) : null,
      src ? null : el('button', { type: 'button', class: 'sp-link', text: 'Try a sample', onclick: () => { lastImg = null; txt.value = sample2d(); o.name = 'sunset'; save(); fromText(txt.value, 'Sample', 'Sunset sample'); } }));
    fill(how,
      el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'How to get it into Minecraft' }, [['code', '🔑 Code'], ['file', '📦 Add-on file']].map(([v, t]) => el('button', { type: 'button', role: 'tab', class: `seg${o.tab === v ? ' active' : ''}`, 'aria-selected': String(o.tab === v), text: t, onclick: () => { o.tab = v; save(); render(); } }))),
      o.tab === 'code' ? codePanel(is3d) : filePanel(is3d),
      msg);
  }

  // ---- 🔑 Code ----
  // (Code options and More options stay as you left them, whatever redraws the panel meanwhile: the element's own
  // state first, as it changes the moment it's tapped.)
  const isOpen = (k) => opened[`${k}El`]?.open ?? !!opened[k];
  const keepEl = (k, d) => { opened[`${k}El`] = d; return d; };
  function codePanel(is3d) {
    const intro = el('p', { class: 'small muted', text: 'Install the Map Art (codes) add-on once; after that, copy a code here and type it in the game. No new file for each picture.' });
    const getAddon = el('button', { type: 'button', class: 'btn ghost', text: '⬇️ Get the Map Art (codes) add-on (once)', onclick: savePermanent });
    if (is3d) return el('div', { class: 'mab-panel' }, intro, el('p', { class: 'mab-err small', text: 'Codes are for flat pictures and walls. For a 3D model, use 📦 Add-on file.' }), getAddon);
    const settings = el('div', { class: 'mcd-row' },
      sel('Placement', 'orient', [['flat', 'Flat on the ground'], ['wall', 'Standing wall']]),
      sel('Size', 'scale', [1, 2, 3, 4].map((n) => [n, n === 1 ? '1 block a pixel' : `${n} × ${n} blocks a pixel`]), { num: true }),
      sel('Kinds of block', 'colors', COLOR_LIMITS.map((n) => [n, n ? `At most ${n}` : 'All']), { num: true }),
      sel('Clean-up', 'clean', CLEANUPS));
    const more = el('details', { class: 'mab-more', open: isOpen('code'), ontoggle: (ev) => { opened.code = ev.target.open; } }, el('summary', { text: 'Code options' }),
      o.orient === 'flat' ? check('Stone layer underneath', 'support') : null,
      el('div', { class: 'mcd-row' },
        sel('Characters', 'style', [['compact', 'Compact (Chinese characters)'], ['plain', 'Plain (letters and numbers)']]),
        sel('Piece length', 'piece', [[450, 'Long (450)'], [250, 'Medium (250)'], [120, 'Short (120)']], { num: true })),
      el('p', { class: 'small muted', text: 'Compact codes are about 2.5 times shorter. If the game won\'t take a piece (cut off, or "damaged"), choose Plain or a shorter piece length.' }));
    keepEl('code', more);
    let result;
    if (!src) result = null;
    else if (code?.error) result = el('p', { class: 'mab-err small', text: code.error });
    else if (code && !code.code) result = el('p', { class: 'mab-err small', text: `Codes can't name ${code.missing.slice(0, 3).join(', ')}${code.missing.length > 3 ? '…' : ''}. Use 📦 Add-on file.` });
    else if (code) {
      const c = code.code; const n = c.pieces.length;
      result = el('div', { class: 'mab-code' },
        el('p', { class: 'mab-code-sum', 'aria-label': 'Code size' }, el('strong', { text: n === 1 ? '1 command' : `${n} commands` }), ` · ${c.text.length.toLocaleString()} characters · ${code.kinds} kinds`),
        saveBar(c),
        n > 1 ? el('p', { class: 'small muted', text: 'Type each one in the game, in any order: it builds when the last is in.' }) : null,
        el('ol', { class: 'mab-pieces' }, c.pieces.map((p, i) => {
          const cmd = `/mapart:build ${p}`;
          return el('li', {}, el('code', { class: 'mab-cmd', text: cmd }), el('button', { type: 'button', class: 'btn', text: n === 1 ? '📋 Copy' : `📋 Copy ${i + 1}`, 'aria-label': `Copy command ${i + 1}`, onclick: () => { keepCode(c); copy(cmd, n === 1 ? 'Copied: paste it into Minecraft\'s chat.' : `Copied ${i + 1} of ${n}: paste it into Minecraft's chat.`); } }));
        })),
        el('p', { class: 'small muted', text: `It builds ${o.orient === 'wall' ? 'as a wall 4 blocks north of you (face north)' : 'flat, centred where you stand'}. Fewer kinds of block or more clean-up makes the code shorter.` }));
    }
    return el('div', { class: 'mab-panel' }, intro, settings, result, more, getAddon, recentBox());
  }

  // ---- 🕘 Recent codes ----
  function keepCode(c) {
    const info = `${code.grid[0].length} × ${code.grid.length} · ${code.kinds} kinds · ${o.orient === 'wall' ? 'wall' : 'flat'}${o.scale > 1 ? ` · ${o.scale}× size` : ''}`;
    const had = recent.find(c.pieces); const e = recent.remember({ name: srcName || label || 'Map art', at: srcAt || Date.now(), pieces: c.pieces, info });
    if (!had) render();
    return e;
  }
  /** 💾 Save Recent: all of this code's commands kept at once (on this device), and whether they are. */
  function saveBar(c) {
    const e = recent.find(c.pieces);
    let state; let text;
    if (!e) { state = 'none'; text = 'Not saved yet.'; } else { state = 'local'; text = '💾 Saved on this device.'; }
    return el('div', { class: 'mab-save' },
      el('button', { type: 'button', class: `btn${e ? '' : ' primary'}`, text: e ? '✓ Saved' : '💾 Save Recent', 'aria-label': 'Save Recent', onclick: () => { keepCode(c); setMsg(pieceCount(c) === 1 ? 'Saved to Recent codes.' : `All ${pieceCount(c)} commands saved to Recent codes.`, 'ok'); render(); } }),
      el('p', { class: `small mab-save-${state}`, role: 'status', 'aria-label': 'Save status', text }));
  }
  const pieceCount = (c) => c.pieces.length;
  function recentBox() {
    const all = recent.list();
    const when = (ms) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    return el('details', { class: 'mab-more mab-recent', open: true },
      el('summary', { text: `🕘 Recent codes${all.length ? ` (${all.length})` : ''}` }),
      el('p', { class: 'small muted', text: 'Each code you copy is kept here, on this device (not the picture).' }),
      all.length ? el('ul', { class: 'mab-recent-list' }, all.map((e) => el('li', {},
        el('details', {},
          el('summary', {}, el('strong', { text: e.name }), el('span', { class: 'small muted', text: ` · ${when(e.at)} · ${e.pieces.length === 1 ? '1 command' : `${e.pieces.length} commands`}` })),
          e.info ? el('p', { class: 'small muted', text: e.info }) : null,
          el('ol', { class: 'mab-pieces' }, e.pieces.map((cmd, i) => el('li', {}, el('code', { class: 'mab-cmd', text: cmd }), el('button', { type: 'button', class: 'btn', text: e.pieces.length === 1 ? '📋 Copy' : `📋 Copy ${i + 1}`, 'aria-label': `Copy ${e.name} command ${i + 1}`, onclick: () => copy(cmd, `Copied${e.pieces.length > 1 ? ` ${i + 1} of ${e.pieces.length}` : ''}: paste it into Minecraft's chat.`) })))),
          el('button', { type: 'button', class: 'sp-link', text: '🗑 Delete', 'aria-label': `Delete ${e.name}`, onclick: async () => { if (!confirm(`Delete the code for "${e.name}"?`)) return; recent.remove(e.id); render(); } }))))) : el('p', { class: 'small muted', text: 'None yet: copy a code and it shows here.' }));
  }
  function copy(t, done) { (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => setMsg(done, 'ok'), () => setMsg('Copying isn\'t allowed here: press and hold the command to copy it.', 'err')); }
  async function savePermanent() {
    setMsg('Making the add-on…');
    try {
      const res = await fetch(new URL('./mapcode.js', import.meta.url)); if (!res.ok) throw new Error('the code reader isn\'t available offline yet');
      const { zip } = permanentAddon(await res.text()); saveFile(zip, PERM_FILE, `Saved ${PERM_FILE}. Open it with Minecraft, activate Map Art (codes) on your world (with cheats on), then type a code.`);
    } catch (e) { setMsg(`Couldn't make it: ${e.message}`, 'err'); }
  }
  function saveFile(bytes, filename, done) {
    const f = new File([bytes], filename, { type: 'application/octet-stream' });
    if (canShareFiles([f])) shareFiles([f], filename).then(() => setMsg(done, 'ok'), () => { downloadBlob(f, filename); setMsg(done, 'ok'); }); else { downloadBlob(f, filename); setMsg(done, 'ok'); }
  }

  // ---- 📦 Add-on file ----
  const anchor = () => { const v = [o.ax, o.ay, o.az].map((x) => String(x ?? '').trim()); if (v.every((x) => x === '')) return null; if (v.some((x) => x === '' || !Number.isFinite(+x))) return 'partial'; return { x: Math.round(+v[0]), y: Math.round(+v[1]), z: Math.round(+v[2]) }; };
  function filePanel(is3d) {
    const flat = !is3d && o.orient === 'flat'; const sup = flat && o.support; const name = slug(o.name);
    const pl = src ? planSize(src, o.scale, o.orient, sup) : null;
    const cmds = !pl || pl.parts === 1 ? [`/function mapart/${name}`] : Array.from({ length: pl.parts }, (_, i) => `/function mapart/${name}/part${i + 1}`); cmds.push(`/function mapart/${name}/done`);
    const a = anchor(); let warn = ''; let block = !src;
    if (pl?.errs.length) { warn = pl.errs[0]; block = true; } else if (a === 'partial') { warn = 'Fill in all three anchor coordinates, or none.'; block = true; } else if (a && pl) { const yl = a.y - (sup ? 1 : 0); const yh = yl + pl.hgt - 1; if (yl < -64 || yh > 319) { warn = `At anchor Y ${a.y} it would reach Y ${yl} to ${yh}; the world is −64 to 319.`; block = true; } } else if (pl && pl.parts > 1) warn = `It builds in ${pl.parts} parts: fill in anchor coordinates (More options) so every part lands in place.`;
    const inp = (lbl, key, attrs = {}) => { const i = el('input', { value: String(o[key] ?? ''), 'aria-label': lbl, ...attrs }); i.addEventListener('change', () => { o[key] = i.value; save(); render(); }); return i; };
    return el('div', { class: 'mab-panel' },
      el('p', { class: 'small muted', text: 'An add-on for this picture: open it with Minecraft and run its command. Works for anything, 3D models and big art too.' }),
      el('div', { class: 'mcd-row' },
        el('label', { class: 'field' }, el('span', { text: 'Art name' }), inp('Art name', 'name', { type: 'text', maxlength: '32', autocomplete: 'off' })),
        is3d ? null : sel('Placement', 'orient', [['flat', 'Flat on the ground'], ['wall', 'Standing wall']]),
        sel('Size', 'scale', [1, 2, 3, 4, 5, 6, 8].map((n) => [n, n === 1 ? '1 block a pixel' : `${n} × ${n} blocks a pixel`]), { num: true })),
      keepEl('file', el('details', { class: 'mab-more', open: isOpen('file'), ontoggle: (ev) => { opened.file = ev.target.open; } }, el('summary', { text: 'More options' }),
        flat ? check('Stone layer underneath', 'support') : null,
        el('fieldset', { class: 'mab-xyz' }, el('legend', { text: 'Anchor coordinates' }),
          el('div', { class: 'mab-xyz-row' }, ['ax', 'ay', 'az'].map((k) => inp(`Anchor ${k[1].toUpperCase()}`, k, { type: 'number', inputmode: 'numeric', placeholder: k[1].toUpperCase() }))),
          el('p', { class: 'small muted', text: 'Blank: it builds around where you stand. With X Y Z, its north-west corner (a wall: west-bottom corner) goes exactly there, wherever you run each part from.' })))),
      pl ? el('p', { class: 'mab-stats', 'aria-label': 'The add-on' }, `${pl.blocks.toLocaleString()} blocks · ${pl.parts === 1 ? '1 command' : `${pl.parts} parts`}`) : null,
      warn ? el('p', { class: `small${block ? ' mab-err' : ''}`, text: warn }) : null,
      el('button', { type: 'button', class: 'btn primary', text: '⬇️ Make the add-on', disabled: block, onclick: makeFile }),
      el('div', {}, el('strong', { text: 'Then in the game' }), el('pre', { class: 'mab-cmds', 'aria-label': 'Commands to run' }, cmds.join('\n'))));
  }
  async function iconBytes() {
    const s = 128; const c = document.createElement('canvas'); c.width = s; c.height = s; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    const k = Math.min(s / cv.width, s / cv.height); x.drawImage(cv, (s - cv.width * k) / 2, (s - cv.height * k) / 2, cv.width * k, cv.height * k);
    const b = await new Promise((r) => c.toBlob(r, 'image/png')); return b ? new Uint8Array(await b.arrayBuffer()) : null;
  }
  async function makeFile() {
    if (!src) return;
    setMsg('Making the add-on…'); await new Promise((r) => setTimeout(r, 30));
    let r;
    try { const a = anchor(); r = buildAddon(src, { name: o.name.trim() || 'art', orient: o.orient, support: o.support && o.orient === 'flat', scale: o.scale, anchor: a && a !== 'partial' ? a : null, icon: await iconBytes() }); } catch (e) { setMsg(`Couldn't make it: ${e.message}`, 'err'); return; }
    saveFile(r.zip, `MapArt_${r.name}.mcaddon`, `Saved MapArt_${r.name}.mcaddon (${(r.zip.length / 1048576).toFixed(1)} MB). Open it with Minecraft; if it ends in .zip, rename it to .mcaddon first.`);
  }

  function helpBox() {
    return el('details', { class: 'mab-help' }, el('summary', { text: 'How to use it in Minecraft' }),
      el('h4', { text: '🔑 Codes' }),
      el('ol', { class: 'mab-steps small' },
        el('li', { text: 'Once: ⬇️ Get the Map Art (codes) add-on, open it with Minecraft (iPhone: Share → Minecraft), then edit your world → Behavior Packs → activate Map Art (codes), and turn on Cheats.' }),
        el('li', { text: 'Each picture: 📋 Copy its command here, paste it in the game\'s chat and send. A long code comes as several commands: send each, in any order.' }),
        el('li', { text: '/mapart:status says which pieces are in; /mapart:clear starts again. Stand where it should go: flat art is centred on you, a wall goes 4 blocks north.' })),
      el('h4', { text: '📦 Add-on files' }),
      el('ol', { class: 'mab-steps small' },
        el('li', { text: '⬇️ Make the add-on, open it with Minecraft, then activate its Map Art pack on your world (Cheats on).' }),
        el('li', { text: 'Run its command (/function mapart/NAME). Big art comes in parts: run each, then …/done.' })),
      el('p', { class: 'small muted', text: 'Either way, /manual gives a book with every command. "Unknown command": the pack isn\'t active on that world, or the world was open while you imported it (reopen it). Consoles can\'t import add-ons.' }));
  }

  // (From Design, or nothing yet.)
  const sent = takeHandOff();
  if (sent) { o.name = sent.name || o.name; save(); txt.value = sent.text.length > 200000 ? '' : sent.text; fromText(sent.text, sent.label, sent.name); } else render();
  return () => {};
}
