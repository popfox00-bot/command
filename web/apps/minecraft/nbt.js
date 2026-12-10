// Little-endian NBT, as Bedrock's .mcstructure files are: one writer for Map Art Builder's structures (mapart-core.js:
// big block arrays, written straight) and its instruction book (mapart-manual.js: a tree of named values).

const enc = new TextEncoder();
/** NBT tag types. */
export const T = { byte: 1, short: 2, int: 3, long: 4, float: 5, string: 8, list: 9, compound: 10 };

/** A growing little-endian byte buffer with NBT's pieces (`tag` = type + name). */
export class W {
  constructor(n) { this.u = new Uint8Array(n || 1024); this.d = new DataView(this.u.buffer); this.p = 0; }
  need(k) { if (this.p + k > this.u.length) { let n = this.u.length * 2; while (n < this.p + k) n *= 2; const u = new Uint8Array(n); u.set(this.u); this.u = u; this.d = new DataView(u.buffer); } }
  u8(v) { this.need(1); this.u[this.p++] = v & 255; }
  i16(v) { this.need(2); this.d.setInt16(this.p, v, true); this.p += 2; }
  i32(v) { this.need(4); this.d.setInt32(this.p, v, true); this.p += 4; }
  i64(v) { this.need(8); this.d.setBigInt64(this.p, BigInt(v), true); this.p += 8; }
  f32(v) { this.need(4); this.d.setFloat32(this.p, v, true); this.p += 4; }
  i32s(arr) { this.need(arr.length * 4); for (let i = 0; i < arr.length; i++) { this.d.setInt32(this.p, arr[i], true); this.p += 4; } }
  fill32(v, n) { this.need(n * 4); for (let i = 0; i < n; i++) { this.d.setInt32(this.p, v, true); this.p += 4; } }
  str(s) { const e = enc.encode(s); this.i16(e.length); this.need(e.length); this.u.set(e, this.p); this.p += e.length; }
  tag(t, n) { this.u8(t); this.str(n); }
  bytes() { return this.u.slice(0, this.p); }
}

// ---- a tree of values: [type, payload]; compounds [['name', value], …]; lists [itemType, [payload, …]] ----
export const V = { byte: (v) => ['byte', v], short: (v) => ['short', v], int: (v) => ['int', v], long: (v) => ['long', v], float: (v) => ['float', v], string: (v) => ['string', v], list: (type, items) => ['list', [type, items]], compound: (entries) => ['compound', entries] };
function payload(w, type, v) {
  if (type === 'string') w.str(v);
  else if (type === 'compound') { for (const [name, [t, x]] of v) { w.tag(T[t], name); payload(w, t, x); } w.u8(0); } else if (type === 'list') { const [t, items] = v; w.u8(T[t] ?? 0); w.i32(items.length); for (const x of items) payload(w, t, x); } else if (type === 'byte') w.u8(v);
  else if (type === 'short') w.i16(v);
  else if (type === 'int') w.i32(v);
  else if (type === 'long') w.i64(v);
  else w.f32(v);
}
/** NBT bytes of a root compound (its entries a tree of values). */
export function nbt(entries) { const w = new W(); w.tag(T.compound, ''); payload(w, 'compound', entries); return w.bytes(); }
