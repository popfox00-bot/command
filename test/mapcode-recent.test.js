// Map Art Builder → 🕘 Recent codes (mapcode-recent.js): remembered on this device, readable as text.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as recent from '../web/apps/minecraft/mapcode-recent.js';

let mem;
beforeEach(() => { mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) }; });
test('a copied code remembered with its name and upload date (not the picture), newest first, once; its file reads back', () => {
  const at = new Date(2026, 11, 2, 14, 5).getTime();
  const e = recent.remember({ name: 'beach.jpg', at, pieces: ['1.2.abcd.丂丄', '2.2.abcd.丅'], info: '64 × 36 · 12 kinds · flat' });
  assert.equal(e.name, 'beach'); assert.match(e.file, /^beach 2026-12-02 1405 [0-9a-z]{4}\.txt$/); assert.notEqual(recent.fileName({ ...e, id: 'cxyz9' }), e.file, 'two codes of one upload: two files'); assert.deepEqual(e.pieces, ['/mapart:build 1.2.abcd.丂丄', '/mapart:build 2.2.abcd.丅']);
  recent.remember({ name: 'logo.png', at: at + 1000, pieces: ['/mapart:build 乀'] });
  assert.deepEqual(recent.list().map((x) => x.name), ['logo', 'beach']);
  recent.remember({ name: 'beach.jpg', at, pieces: ['1.2.abcd.丂丄', '2.2.abcd.丅'] }); assert.deepEqual(recent.list().map((x) => x.name), ['beach', 'logo'], 'the same commands: moved up, not twice');
  const text = recent.toText(e);
  assert.match(text, /^Map Art code: beach\nUploaded: 2026-12-02 14:05\nAbout: 64 × 36 · 12 kinds · flat\nPaste each of these 2 commands/);
  assert.deepEqual(recent.fromText(text), { name: 'beach', at, info: '64 × 36 · 12 kinds · flat', pieces: e.pieces });
  assert.equal(recent.fromText('nothing here'), null);
  assert.ok(!JSON.stringify(recent.list()).includes('data:image'), 'no picture kept');
});

test('one deleted: gone from the list', () => {
  const e = recent.remember({ name: 'castle', at: Date.UTC(2026, 10, 30), pieces: ['/mapart:build 丁'] });
  recent.remember({ name: 'dog', at: Date.UTC(2026, 11, 1), pieces: ['/mapart:build 乙'] });
  assert.equal(recent.remove(e.id).name, 'castle');
  assert.deepEqual(recent.list().map((x) => x.name), ['dog']);
  assert.equal(recent.remove('nope'), null);
});
