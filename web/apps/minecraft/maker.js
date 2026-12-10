// Resource Packs → Make your own: a photo of yours as a block, an item or a painting. Pick what to replace (each
// with Mojang's own texture beside it), choose a photo, and it opens in the photo editor already in the right shape
// (square, or the painting's own) to drag, pinch, resize, turn and filter. Then pick how many pixels per block, with
// pixel-art colours if you like and, for items, cut to the item's own outline. What you make is kept on this phone and
// built into one pack (Java .zip or Bedrock .mcpack). maker-core.js has the rules.
// Or Build from scratch: drawn a pixel at a time on a grid the size of the real thing (pixel-editor.js).
import { el, fill } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { icon } from '../../lib/icon.js';
import { createZip } from '../../lib/zip.js';
import { downloadBlob, canShareFiles, shareFiles } from '../../lib/files.js';
import { texture, png, bytes, enc, packIcon } from './packs-io.js';
import { javaMeta, bedrockManifest, JAVA_RANGE } from './packs-core.js';
import { TARGETS, RESOLUTIONS, ATLAS, ratioOf, sizeOf, findTargets, posterize, maskBy, atlasRect, filesFor } from './maker-core.js';

const KEY = 'cc.mctex'; // [{ id, key, photo: { buf, type }, res, pixel, mask, at }]
const KINDS = [['block', 'Blocks'], ['item', 'Items'], ['painting', 'Paintings']];

/** A made texture drawn at its size: the edited photo scaled down, pixel-art colours, an item's outline. → a canvas. */
export async function render(m, t) {
  const { w, h } = sizeOf(t, m.res); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  const bmp = await createImageBitmap(new Blob([m.photo.buf], { type: m.photo.type }));
  // (A drawing keeps its pixels sharp; a photo is scaled down smoothly.)
  g.imageSmoothingEnabled = !m.drawn; g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h); bmp.close?.();
  const img = g.getImageData(0, 0, w, h);
  if (m.pixel) posterize(img, 6);
  if (t.kind === 'item' && m.mask) {
    const v = await texture(t.bedrock); const s = document.createElement('canvas'); s.width = w; s.height = h; const sg = s.getContext('2d', { willReadFrequently: true });
    sg.imageSmoothingEnabled = false; sg.drawImage(v, 0, 0, w, h); maskBy(img, sg.getImageData(0, 0, w, h));
  }
  g.putImageData(img, 0, 0); return c;
}

/** Mojang's own picture for a target (a block's or item's, an animated strip's first frame; a painting cut from the atlas). → a canvas. */
export async function vanilla(t) {
  if (t.kind === 'painting') { const b = await texture(ATLAS); const r = atlasRect(t, b.width / 256); const c = document.createElement('canvas'); c.width = r.w; c.height = r.h; c.getContext('2d').drawImage(b, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); return c; }
  const b = await texture(t.bedrock); const c = document.createElement('canvas'); c.width = b.width; c.height = Math.min(b.height, b.width); c.getContext('2d').drawImage(b, 0, 0); return c;
}

/** The pack of everything made, for an edition: { blob, file, count }. */
export async function buildMade(made, edition, name = 'My textures') {
  const { files: list, atlas } = filesFor(made, edition); const files = []; const java = edition === 'java';
  for (const f of list) files.push({ name: f.path, bytes: await bytes(await png(await render(f.made, f.target))) });
  if (atlas.length) {
    // (Bedrock keeps every painting in one picture: Mojang's, scaled up to the finest one made, each of yours pasted in its place.)
    const scale = Math.max(1, ...atlas.map((a) => a.made.res / 16)); const kz = await texture(ATLAS);
    const c = document.createElement('canvas'); c.width = c.height = 256 * scale; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(kz, 0, 0, c.width, c.height);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (const a of atlas) { const r = atlasRect(a.target, scale); g.imageSmoothingEnabled = !a.made.drawn; g.drawImage(await render(a.made, a.target), r.x, r.y, r.w, r.h); } // (a drawing scaled up stays sharp)
    files.push({ name: `textures/${ATLAS}.png`, bytes: await bytes(await png(c)) });
  }
  const desc = `${made.length} texture${made.length === 1 ? '' : 's'} from my photos. Made with Command.`;
  files.push(java ? { name: 'pack.mcmeta', bytes: enc(javaMeta(desc)) } : { name: 'manifest.json', bytes: enc(bedrockManifest(name, desc)) });
  files.push({ name: java ? 'pack.png' : 'pack_icon.png', bytes: await packIcon('#c2410c') });
  const file = `${name.replace(/[^\w +-]+/g, '').trim() || 'My textures'}${java ? '.zip' : '.mcpack'}`;
  return { blob: new Blob([createZip(files)], { type: java ? 'application/zip' : 'application/octet-stream' }), file, count: made.length, edition };
}

/** The tab: `edition()` the chosen edition ('java' or 'bedrock'). → its element (it redraws itself). */
export function makerView({ edition }) {
  const box = el('div', { class: 'mk' }); let made = []; let kind = 'block'; let q = ''; let pick = null; let draft = null; let busy = ''; let err = ''; let built = null; let name = 'My textures';
  const thumbs = new Map(); const urls = []; const url = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
  const keep = () => idb.set(KEY, made).catch(() => {});
  idb.get(KEY).then((v) => { made = Array.isArray(v) ? v : []; draw(); }).catch(() => draw());
  const thumb = (t) => { const n = el('span', { class: `mk-thumb${t.kind === 'painting' ? ' wide' : ''}`, 'aria-hidden': 'true' });
    const mine = made.find((m) => m.key === t.key);
    const set = (u) => { n.style.setProperty('--tex', `url("${u}")`); };
    if (mine) { if (!thumbs.has(`m:${mine.id}`)) thumbs.set(`m:${mine.id}`, render(mine, t).then((c) => png(c)).then(url)); thumbs.get(`m:${mine.id}`).then(set).catch(() => {}); }
    else if (!thumbs.has(t.key)) {
      thumbs.set(t.key, vanilla(t).then((c) => png(c)).then(url));
    }
    if (!mine) thumbs.get(t.key)?.then(set).catch(() => {});
    return n; };

  async function choose(file) {
    if (!file || !pick) return; err = ''; busy = 'Opening the photo editor…'; draw();
    try {
      const { editPhoto } = await import('../../lib/photo-fit.js'); const r = ratioOf(pick);
      const out = await editPhoto(file, { title: `Your ${pick.name}`, shapes: [[pick.kind === 'painting' ? `${pick.w}×${pick.h} painting` : 'Square', r]], shape: r, maxEdge: 1024, hint: `Drag the frame over what to use; pinch or slide to zoom; turn and filter it. It's made ${pick.kind === 'painting' ? `${pick.w} × ${pick.h} blocks` : 'square'} after.` });
      if (out) draft = { id: `t${Date.now().toString(36)}`, key: pick.key, photo: { buf: await out.arrayBuffer(), type: out.type || 'image/jpeg' }, res: pick.kind === 'painting' ? 64 : 32, pixel: false, mask: pick.kind === 'item', at: Date.now() };
    } catch (e) { err = `Couldn't open it: ${e.message}`; }
    busy = ''; draw();
  }
  // Build from scratch: the grid (a block or item 16 × 16, or 32; a painting 16 a block), from the drawing so far if there is one.
  async function build(from) {
    if (!pick) return; err = ''; const t = pick;
    try {
      const { drawPixels } = await import('./pixel-editor.js'); const res = from?.drawn ? from.res : 16; const { w, h } = sizeOf(t, res);
      const start = from?.drawn ? await createImageBitmap(new Blob([from.photo.buf], { type: from.photo.type })) : null;
      const out = await drawPixels({ title: `Draw your ${t.name}`, width: w, height: h, start, base: () => vanilla(t), sizes: t.kind === 'painting' ? null : [16, 32], tiled: t.kind === 'block' });
      start?.close?.();
      if (out && pick === t) draft = { id: `t${Date.now().toString(36)}`, key: t.key, photo: { buf: await out.blob.arrayBuffer(), type: 'image/png' }, res: t.kind === 'painting' ? out.width / t.w : out.width, pixel: false, mask: false, drawn: true, at: Date.now() };
    } catch (e) { err = `Couldn't open the grid: ${e.message}`; }
    draw();
  }
  function pickerView() {
    const list = findTargets(q, kind);
    const search = el('input', { type: 'search', class: 'mk-search', value: q, placeholder: `Find a ${kind}`, 'aria-label': 'Find what to replace' });
    search.addEventListener('input', () => { q = search.value; const pos = search.selectionStart; draw(); const s = box.querySelector('.mk-search'); s?.focus(); s?.setSelectionRange(pos, pos); });
    return [
      el('div', { class: 'segmented mk-kinds', role: 'tablist', 'aria-label': 'What to replace' }, KINDS.map(([id, label]) => el('button', { type: 'button', role: 'tab', class: `seg${kind === id ? ' active' : ''}`, 'aria-selected': String(kind === id), text: label, onclick: () => { kind = id; q = ''; draw(); } }))),
      search,
      el('div', { class: `mk-grid${kind === 'painting' ? ' paintings' : ''}` }, list.map((t) => el('button', { type: 'button', class: `mk-target${made.some((m) => m.key === t.key) ? ' done' : ''}`, 'aria-label': `${t.name}${made.some((m) => m.key === t.key) ? ' (made)' : ''}`, onclick: () => { pick = t; draft = null; err = ''; draw(); } },
        thumb(t), el('span', { class: 'mk-tname', text: t.name }), t.kind === 'painting' ? el('span', { class: 'small muted', text: `${t.w}×${t.h}` }) : null))),
    ];
  }
  // (The preview: a block as an isometric cube, an item big and sharp, a painting in its frame.)
  async function preview(cv) {
    const t = pick; const m = draft; if (!m) return; const tex = await render(m, t); if (!box.contains(cv)) return;
    const W = cv.width; const H = cv.height; const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false;
    if (t.kind === 'block') {
      const w = tex.width; const S = 92; const k = S / w; const cx = W / 2; const top = (H - 2 * S) / 2 + 6;
      const face = (a, b, c, d, e, f, shade) => { g.setTransform(a, b, c, d, e, f); g.drawImage(tex, 0, 0); if (shade) { g.fillStyle = `rgb(0 0 0 / ${shade})`; g.fillRect(0, 0, w, w); } };
      face(k, k / 2, -k, k / 2, cx, top, 0);
      face(k, k / 2, 0, k, cx - S, top + S / 2, 0.18);
      face(k, -k / 2, 0, k, cx, top + S, 0.34);
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else if (t.kind === 'item') { const s2 = Math.min(W, H) - 40; g.drawImage(tex, (W - s2) / 2, (H - s2) / 2, s2, s2); }
    else { const ar = t.w / t.h; let pw = W - 60; let ph = pw / ar; if (ph > H - 50) { ph = H - 50; pw = ph * ar; } const x = (W - pw) / 2; const y = (H - ph) / 2;
      g.fillStyle = '#6b4f2a'; g.fillRect(x - 8, y - 8, pw + 16, ph + 16); g.fillStyle = '#4a3519'; g.fillRect(x - 3, y - 3, pw + 6, ph + 6); g.drawImage(tex, x, y, pw, ph); }
  }
  function editView() {
    const t = pick; const file = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Choose a photo', onchange: () => { const f = file.files?.[0]; file.value = ''; choose(f); } });
    const mine = made.find((m) => m.key === t.key);
    const shown = el('canvas', { class: 'mk-preview', width: 340, height: 230, role: 'img', 'aria-label': `Your ${t.name}, as it will look` });
    if (draft) preview(shown);
    return [el('section', { class: 'card mk-edit', 'aria-label': `Make ${t.name}` },
      el('button', { type: 'button', class: 'linkish', onclick: () => { pick = null; draft = null; draw(); } }, icon('chevron-left', { size: 16 }), ' Choose another'),
      el('div', { class: 'mk-head' }, thumb(t), el('div', {}, el('h3', { text: t.name }), el('p', { class: 'small muted', text: t.kind === 'painting' ? `A ${t.w} × ${t.h} painting${t.w * t.h > 1 ? ' (place it on a wall that size)' : ''}` : t.kind === 'item' ? 'An item: in your hand and inventory' : 'A block: every side' }))),
      file,
      el('div', { class: 'row wrap mk-ways', role: 'group', 'aria-label': 'Make it from' },
        el('button', { type: 'button', class: 'btn primary', disabled: !!busy, onclick: () => file.click() }, icon('image', { size: 16 }), draft && !draft.drawn ? ' Choose a different photo' : mine && !draft ? ' Replace with a new photo' : ' Choose a photo'),
        el('button', { type: 'button', class: 'btn primary', disabled: !!busy, onclick: () => build(draft?.drawn ? draft : !draft && mine?.drawn ? mine : null) }, icon('grid-3x3', { size: 16 }), draft?.drawn || (!draft && mine?.drawn) ? ' Edit the drawing' : ' Build from scratch')),
      draft || mine ? null : el('p', { class: 'small muted', text: `A photo goes through the photo editor; from scratch is a ${t.kind === 'painting' ? `${t.w * 16} × ${t.h * 16}` : '16 × 16'} grid to colour in, pixel by pixel.` }),
      busy ? el('p', { class: 'small', role: 'status', text: busy }) : null, err ? el('p', { class: 'small warn-text', role: 'alert', text: err }) : null,
      draft ? [
        shown,
        draft.drawn ? el('p', { class: 'small muted', text: `Drawn ${draft.res} × ${draft.res} pixels per block.` }) : el('label', { class: 'field' }, el('span', { text: 'Pixels per block' }), el('select', { 'aria-label': 'Pixels per block', onchange: (e) => { draft.res = Number(e.target.value); draw(); } }, RESOLUTIONS.map((r) => el('option', { value: String(r), selected: draft.res === r }, `${r} × ${r}${r === 16 ? ' (the game\'s own)' : r >= 64 ? ' (photo-like)' : ''}`)))),
        draft.drawn ? null : el('label', { class: 'mk-check' }, el('input', { type: 'checkbox', checked: draft.pixel ? true : null, 'aria-label': 'Pixel-art colours', onchange: (e) => { draft.pixel = e.target.checked; draw(); } }), ' Pixel-art colours (fewer, flatter colours)'),
        t.kind === 'item' && !draft.drawn ? el('label', { class: 'mk-check' }, el('input', { type: 'checkbox', checked: draft.mask ? true : null, 'aria-label': 'Cut to the item\'s shape', onchange: (e) => { draft.mask = e.target.checked; draw(); } }), ` Cut to the ${t.name.toLowerCase()}'s own shape`) : null,
        el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', onclick: async () => { made = [...made.filter((m) => m.key !== t.key), draft]; await keep(); built = null; thumbs.delete(t.key); pick = null; draft = null; draw(); } }, icon('check', { size: 16 }), ' Use it'),
          el('button', { type: 'button', class: 'btn ghost', onclick: () => { draft = null; draw(); } }, 'Cancel'))] : null,
      mine && !draft ? el('button', { type: 'button', class: 'btn ghost mk-remove', onclick: async () => { made = made.filter((m) => m !== mine); await keep(); built = null; draw(); } }, 'Use Mojang\'s again') : null)];
  }
  function packCard() {
    if (!made.length) return el('p', { class: 'small muted mk-note', text: 'Pick a block, item or painting, then a photo or draw it from scratch. Everything you make stays on this phone and goes into one pack.' });
    const java = edition() === 'java'; if (built && built.edition !== edition()) built = null; const nameIn = el('input', { type: 'text', value: name, maxlength: '40', 'aria-label': 'Pack name', oninput: (e) => { name = e.target.value; } });
    return el('section', { class: 'card mk-pack', 'aria-label': 'Your pack' },
      el('h3', { text: `Your pack: ${made.length} texture${made.length === 1 ? '' : 's'}` }),
      el('div', { class: 'mk-made' }, made.map((m) => { const t = TARGETS.find((x) => x.key === m.key); return t ? el('button', { type: 'button', class: 'mk-chip', onclick: () => { pick = t; kind = t.kind; draft = null; draw(); } }, thumb(t), el('span', { text: t.name })) : null; })),
      el('label', { class: 'field' }, el('span', { text: 'Name' }), nameIn),
      el('button', { type: 'button', class: 'btn primary', disabled: !!busy, onclick: async () => { busy = 'Building your pack…'; err = ''; draw(); try { built = await buildMade(made, edition(), name); } catch (e) { err = navigator.onLine === false ? 'You\'re offline: the first build needs a connection for Mojang\'s textures.' : `Couldn't build it: ${e.message}`; } busy = ''; draw(); } }, icon('download', { size: 16 }), ` Build ${java ? 'Java' : 'Bedrock'} pack`),
      built ? el('div', { class: 'mp-built', role: 'status' }, el('div', { class: 'mp-file' }, el('span', {}, el('strong', { text: built.file }), el('span', { class: 'small muted', text: `${built.count} textures · ${Math.round(built.blob.size / 1024)} KB` })),
        el('span', { class: 'mp-filebtns' }, el('button', { type: 'button', class: 'btn small-btn', onclick: () => downloadBlob(built.blob, built.file) }, icon('download', { size: 14 }), ' Save'),
          !java && canShareFiles([new File([built.blob], built.file)]) ? el('button', { type: 'button', class: 'btn small-btn primary', onclick: () => shareFiles([new File([built.blob], built.file)], built.file).catch(() => {}) }, 'Open in Minecraft') : null)),
        el('p', { class: 'small muted', text: java ? `Put it in your resourcepacks folder and move it to Selected. Made for ${JAVA_RANGE}.` : 'Open the .mcpack with Minecraft, then turn it on in Settings → Global Resources.' })) : null);
  }
  function draw() { fill(box, ...(pick ? editView() : pickerView()), packCard()); }
  draw();
  box.redraw = draw; box.cleanup = () => { for (const u of urls) URL.revokeObjectURL(u); };
  return box;
}
