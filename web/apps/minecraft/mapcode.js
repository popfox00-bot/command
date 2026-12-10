// Map Art codes: a flat picture in blocks written as a short code to type in Minecraft (/mapart:build CODE), read
// by the permanent Map Art add-on, so no new file is needed for each picture. This same file runs in Command
// Center (writing codes) and inside the add-on's script (reading them), so it uses nothing but plain JavaScript.
//
// How it's kept short:
//  - a fixed, numbered list of blocks both sides know (BLOCKS: append only, never reordered), so a code names a
//    block by its number, and each code lists only the blocks its picture uses;
//  - each pixel predicted from its neighbours (same as the one to the left? the one above?), and only what isn't
//    predicted spelled out, all through an adaptive binary range coder (like LZMA's), which learns as it goes;
//  - written with 14 bits a character (Chinese characters, U+4E00 on), or 6 (letters, digits, - and _) for "plain";
//  - a check (CRC-16) so a mistyped or half-pasted code is caught instead of building the wrong thing.
// A long code is split into pieces ("2.3.k7qz.…": piece 2 of 3 of the code whose check is k7qz), typed in any order.

/** The code format's version (in every code; a newer add-on still reads older codes). */
export const CODE_VERSION = 1;

const C16 = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
/** Every block a code can name, by number (0 is air: left empty). Only ever added to, at the end. */
export const BLOCKS = [
  'minecraft:air',
  ...C16.map((c) => `minecraft:${c}_concrete`),
  ...C16.map((c) => `minecraft:${c}_wool`),
  'minecraft:hardened_clay',
  ...C16.map((c) => `minecraft:${c}_terracotta`),
  ...['stone', 'smooth_stone', 'andesite', 'diorite', 'granite', 'deepslate', 'polished_blackstone', 'sandstone', 'sand', 'red_sandstone', 'snow', 'quartz_block', 'brick_block', 'nether_brick', 'mud_bricks', 'clay',
    'oak_planks', 'spruce_planks', 'birch_planks', 'jungle_planks', 'acacia_planks', 'dark_oak_planks', 'mangrove_planks', 'cherry_planks', 'crimson_planks', 'warped_planks',
    'prismarine', 'dark_prismarine', 'end_stone', 'purpur_block', 'moss_block', 'obsidian',
    'gold_block', 'iron_block', 'diamond_block', 'emerald_block', 'lapis_block', 'redstone_block', 'coal_block', 'copper_block', 'netherite_block',
    'cobblestone', 'dirt', 'grass_block', 'glass', 'red_sand', 'gravel', 'bone_block', 'hay_block', 'pumpkin', 'melon_block', 'honeycomb_block', 'packed_ice', 'blue_ice', 'tuff', 'calcite', 'dripstone_block', 'mud', 'packed_mud',
    'white_glazed_terracotta', 'stone_bricks', 'polished_andesite', 'polished_diorite', 'polished_granite', 'polished_deepslate', 'blackstone', 'basalt', 'netherrack', 'soul_sand', 'magma', 'glowstone', 'sea_lantern', 'shroomlight', 'amethyst_block', 'raw_iron_block', 'raw_gold_block', 'raw_copper_block'].map((b) => `minecraft:${b}`),
];
const INDEX = new Map(BLOCKS.map((b, i) => [b, i]));
/** A block's number (null if codes can't name it). */
export const blockNumber = (id) => INDEX.get(String(id)) ?? null;
/** The most a code's picture can be across (in blocks, after its scale). */
export const MAX_SIDE = 256;

// ---- CRC-16 (CCITT) ----
function crc16(bytes, crc = 0xffff) {
  for (let i = 0; i < bytes.length; i++) { crc ^= bytes[i] << 8; for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff; }
  return crc;
}

// ---- a binary range coder (LZMA's): 11-bit probabilities, each bit's own adaptive model ----
const TOP = 0x1000000;
class Enc {
  constructor() { this.low = 0; this.range = 0xffffffff; this.cache = 0; this.size = 1; this.out = []; }
  shift() {
    if (this.low < 0xff000000 || this.low >= 0x100000000) {
      const carry = this.low >= 0x100000000 ? 1 : 0; let t = this.cache;
      do { this.out.push((t + carry) & 0xff); t = 0xff; } while (--this.size !== 0);
      this.cache = Math.floor(this.low / 0x1000000) & 0xff;
    }
    this.size++; this.low = (this.low % 0x1000000) * 256;
  }
  bit(probs, i, b, shift = 5) {
    const p = probs[i]; const bound = (this.range >>> 11) * p;
    if (!b) { this.range = bound; probs[i] = p + ((2048 - p) >> shift); } else { this.low += bound; this.range -= bound; probs[i] = p - (p >> shift); }
    while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.shift(); }
  }
  direct(v, n) { for (let k = n - 1; k >= 0; k--) { this.range = this.range >>> 1; if ((v >>> k) & 1) this.low += this.range; while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.shift(); } } }
  finish() { for (let i = 0; i < 5; i++) this.shift(); const o = this.out.slice(1); let n = o.length; while (n > 0 && o[n - 1] === 0) n--; return Uint8Array.from(o.slice(0, n)); }
}
class Dec {
  constructor(bytes) { this.b = bytes; this.p = 0; this.range = 0xffffffff; this.code = 0; for (let i = 0; i < 4; i++) this.code = this.code * 256 + this.next(); }
  next() { return this.p < this.b.length ? this.b[this.p++] : (this.p++, 0); }
  bit(probs, i, shift = 5) {
    const p = probs[i]; const bound = (this.range >>> 11) * p; let b;
    if (this.code < bound) { this.range = bound; probs[i] = p + ((2048 - p) >> shift); b = 0; } else { this.code -= bound; this.range -= bound; probs[i] = p - (p >> shift); b = 1; }
    while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.code = (this.code * 256 + this.next()) >>> 0; }
    return b;
  }
  direct(n) { let v = 0; for (let k = 0; k < n; k++) { this.range = this.range >>> 1; let b = 0; if (this.code >= this.range) { this.code -= this.range; b = 1; } v = v * 2 + b; while (this.range < TOP) { this.range = (this.range * 256) >>> 0; this.code = (this.code * 256 + this.next()) >>> 0; } } return v; }
}

// ---- the picture model: a pixel is "same as left", else "same as above", else spelled out (a bit tree) ----
const bitsFor = (k) => { let n = 0; while ((1 << n) < k) n++; return n; };
function model(k) {
  const nb = bitsFor(k); const fresh = (n) => new Uint16Array(n).fill(1024);
  return { nb, eqL: fresh(64), eqU: fresh(64), sym: fresh((k + 1) << nb) };
}
// (The context: how the neighbours already known agree with each other.)
function ctxOf(L, U, UL, UR) { return (U < 0 ? 32 : 0) | (L < 0 ? 16 : 0) | (L === U ? 8 : 0) | (U === UL ? 4 : 0) | (L === UL ? 2 : 0) | (U === UR ? 1 : 0); }
function walk(w, h, k, cells, code) {
  // `code(kind, …)` either writes or reads each decision; cells are filled as they're known.
  const m = model(k);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (k === 1) { cells[i] = 0; continue; }
    const L = x > 0 ? cells[i - 1] : -1; const U = y > 0 ? cells[i - w] : -1;
    const UL = x > 0 && y > 0 ? cells[i - w - 1] : -1; const UR = y > 0 && x < w - 1 ? cells[i - w + 1] : -1;
    const c = ctxOf(L, U, UL, UR);
    if (L >= 0 && code('bit', m.eqL, c, cells[i] === L ? 0 : 1, i) === 0) { cells[i] = L; continue; }
    if (U >= 0 && U !== L && code('bit', m.eqU, c, cells[i] === U ? 0 : 1, i) === 0) { cells[i] = U; continue; }
    const base = (L >= 0 ? L : k) << m.nb; let node = 1; const s = cells[i];
    for (let b = m.nb - 1; b >= 0; b--) { const bit = code('bit', m.sym, base + node, (s >> b) & 1, i); node = (node << 1) | bit; }
    cells[i] = node - (1 << m.nb);
  }
}

/**
 * A picture as a code's bytes. `art`: { w, h, cells (each its palette entry, 0…), palette (block numbers), wall,
 * support (a stone layer under a flat picture), scale (1–8) }. Throws if it can't be a code.
 */
export function encodeArt(art) {
  const { w, h, cells, palette } = art; const k = palette.length; const scale = art.scale ?? 1;
  if (!(w >= 1 && h >= 1 && w * scale <= MAX_SIDE && h * scale <= MAX_SIDE)) throw new Error(`A code's picture can be at most ${MAX_SIDE} × ${MAX_SIDE} blocks (this is ${w * scale} × ${h * scale}). Use the add-on file for bigger art.`);
  if (!(k >= 1 && k <= 256)) throw new Error('A code can use 1 to 256 kinds of block.');
  if (!(scale >= 1 && scale <= 8)) throw new Error('Scale is 1 to 8.');
  for (const b of palette) if (!(b >= 0 && b < 512 && b < BLOCKS.length)) throw new Error('A block codes can\'t name.');
  const e = new Enc();
  e.direct(CODE_VERSION, 4); e.direct(art.wall ? 1 : 0, 1); e.direct(art.support ? 1 : 0, 1); e.direct(scale - 1, 3);
  e.direct(w - 1, 8); e.direct(h - 1, 8); e.direct(k - 1, 8); for (const b of palette) e.direct(b, 9);
  const work = Int16Array.from(cells);
  walk(w, h, k, work, (kind, probs, idx, bit) => { e.bit(probs, idx, bit); return bit; });
  e.direct(checkOf(art), 16);
  return e.finish();
}
/** The check of a picture: CRC-16 of its size, palette, settings and pixels. */
function checkOf(a) {
  const head = [CODE_VERSION, a.wall ? 1 : 0, a.support ? 1 : 0, a.scale ?? 1, a.w & 255, a.w >> 8, a.h & 255, a.h >> 8, ...[].concat(...a.palette.map((b) => [b & 255, b >> 8]))];
  let c = crc16(head); const row = new Uint8Array(a.w);
  for (let y = 0; y < a.h; y++) { for (let x = 0; x < a.w; x++) row[x] = a.cells[y * a.w + x]; c = crc16(row, c); }
  return c;
}
/** A code's bytes read back: { w, h, cells, palette, blocks (the ids), wall, support, scale, check }. Throws if it's not a whole, right code. */
export function decodeArt(bytes) {
  if (!bytes || !bytes.length) throw new Error('The code is empty.');
  const d = new Dec(bytes);
  const version = d.direct(4); if (version < 1 || version > CODE_VERSION) throw new Error(version > CODE_VERSION ? 'This code is from a newer Command: get the latest Map Art add-on.' : 'That isn\'t a Map Art code.');
  const wall = d.direct(1) === 1; const support = d.direct(1) === 1; const scale = d.direct(3) + 1;
  const w = d.direct(8) + 1; const h = d.direct(8) + 1; const k = d.direct(8) + 1; const palette = [];
  for (let i = 0; i < k; i++) { const b = d.direct(9); if (b >= BLOCKS.length) throw new Error('This code names a block this add-on doesn\'t know: get the latest Map Art add-on.'); palette.push(b); }
  if (w * scale > MAX_SIDE || h * scale > MAX_SIDE) throw new Error('That isn\'t a Map Art code.');
  const cells = new Int16Array(w * h);
  walk(w, h, k, cells, (kind, probs, idx) => d.bit(probs, idx));
  for (let i = 0; i < cells.length; i++) if (cells[i] < 0 || cells[i] >= k) throw new Error('The code is damaged: copy it again.');
  const check = d.direct(16); const art = { w, h, cells, palette, wall, support, scale };
  if (check !== checkOf(art)) throw new Error('The code is damaged or not all there: copy it again (all of it).');
  return { ...art, blocks: palette.map((b) => BLOCKS[b]), check };
}

// ---- as text ----
const CJK0 = 0x4e00; const CJK_BITS = 14;
const PLAIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Bytes as text: 'compact' (Chinese characters, 14 bits each) or 'plain' (A–Z a–z 0–9 - _, 6 bits each). */
export function bytesToText(bytes, style = 'compact') {
  const per = style === 'plain' ? 6 : CJK_BITS; let acc = 0; let n = 0; let s = '';
  const put = (v) => { s += style === 'plain' ? PLAIN[v] : String.fromCharCode(CJK0 + v); };
  for (let i = 0; i < bytes.length; i++) { acc = (acc << 8) | bytes[i]; n += 8; while (n >= per) { n -= per; put((acc >>> n) & ((1 << per) - 1)); acc &= (1 << n) - 1; } }
  if (n > 0) put((acc << (per - n)) & ((1 << per) - 1));
  return s;
}
/** Text back to bytes (either style; anything else in it, such as spaces, is skipped). */
export function textToBytes(text) {
  const out = []; let acc = 0; let n = 0;
  for (const ch of String(text)) {
    const c = ch.codePointAt(0); let v; let per;
    if (c >= CJK0 && c < CJK0 + (1 << CJK_BITS)) { v = c - CJK0; per = CJK_BITS; } else { const j = PLAIN.indexOf(ch); if (j < 0) continue; v = j; per = 6; }
    acc = (acc << per) | v; n += per; while (n >= 8) { n -= 8; out.push((acc >>> n) & 255); acc &= (1 << n) - 1; }
  }
  return Uint8Array.from(out);
}

// ---- pieces ----
const tagOf = (check) => check.toString(36).padStart(4, '0').slice(-4);
/**
 * A code's text in pieces of at most `max` characters each (with their tags): one piece is the code as it is;
 * more are "i.n.tag.…" (tag: the code's check, so pieces of different codes aren't mixed).
 */
export function splitPieces(text, check, max = 450) {
  if (text.length <= max) return [text];
  const tag = tagOf(check); const room = Math.max(8, max - 12); const n = Math.ceil(text.length / room); const out = [];
  for (let i = 0; i < n; i++) out.push(`${i + 1}.${n}.${tag}.${text.slice(i * room, (i + 1) * room)}`);
  return out;
}
/** A piece read: { i, n, tag, text } for a piece of several, or { i: 1, n: 1, tag: '', text } for a whole code. */
export function parsePiece(s) {
  const t = String(s ?? '').trim().replace(/^"|"$/g, ''); const m = t.match(/^(\d+)\.(\d+)\.([0-9a-z]{4})\.(.*)$/s);
  if (!m) return { i: 1, n: 1, tag: '', text: t };
  const i = Number(m[1]); const n = Number(m[2]); if (!(n >= 1 && i >= 1 && i <= n && n <= 999)) throw new Error('That piece\'s number isn\'t right.');
  return { i, n, tag: m[3], text: m[4] };
}
/** Whether a whole code's check matches a pieces' tag. */
export const tagMatches = (check, tag) => tagOf(check) === tag;

/** A picture to a code: { text, pieces, bytes, check }. `art` as encodeArt; `style`, `max` as above. */
export function artToCode(art, { style = 'compact', max = 450 } = {}) {
  const bytes = encodeArt(art); const text = bytesToText(bytes, style); const check = checkOf(art);
  return { bytes, text, check, pieces: splitPieces(text, check, max) };
}
/** A code (whole text) to its picture. */
export const codeToArt = (text) => decodeArt(textToBytes(text));
