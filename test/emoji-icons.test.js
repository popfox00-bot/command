// Line icons in place of emojis (lib/emoji-icons.js): which leading emoji, and every one mapped to a bundled icon.
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('the leading emoji: longest first, with or without its variation mark; a symbol alone; not mid-word or unmapped', async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const { leading } = await import('../web/lib/emoji-icons.js');
  assert.deepEqual(leading('📅 Add to Calendar'), { emoji: '📅', name: 'calendar', rest: ' Add to Calendar' });
  assert.equal(leading('✂️ Cut').name, 'scissors'); assert.equal(leading('✂ Cut').name, 'scissors');
  assert.equal(leading('🎙️ Record').emoji, '🎙️'); assert.equal(leading('  ✓ Paid').name, 'check');
  assert.deepEqual(leading('✕'), { emoji: '✕', name: 'x', rest: '' });
  assert.equal(leading('✓Paid'), null, 'needs a space after'); assert.equal(leading('Add 📅'), null); assert.equal(leading('🦄 Unicorn'), null, 'not mapped: left alone');
  assert.equal(leading('🧑‍🤝‍🧑 People').name, 'users');
});

test('every emoji maps to an icon that\'s bundled', async () => {
  const { EMOJI_ICONS } = await import('../web/lib/emoji-map.js'); const { ICONS } = await import('../web/lib/icons.js');
  const missing = [...new Set(Object.values(EMOJI_ICONS))].filter((n) => !ICONS[n]); assert.deepEqual(missing, []);
  assert.ok(Object.keys(EMOJI_ICONS).length > 150);
});
