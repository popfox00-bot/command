// The voice setup's sums (voice-features.js): speech trimmed, MFCCs, a phrase matched though said faster (DTW), a
// voiceprint telling one voice from another, the speech model's mishearings found and put right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimSilence, mfcc, normalized, voiceprint, likeness, dtw, misheard, corrected } from '../web/lib/voice-features.js';

const R = 16000;
/** A made-up "voice" saying a made-up "phrase": a buzz at `f0` (with its harmonics shaped by `formant`), its pitch
 * stepping through `steps`, `speed` times as fast, with quiet before and after. */
function say(steps, { f0 = 120, formant = 700, speed = 1, seed = 1 } = {}) {
  const seg = Math.round((0.18 * R) / speed); const pad = 0.3 * R; const x = new Float32Array(pad * 2 + seg * steps.length); let ph = 0; let rnd = seed;
  steps.forEach((k, s) => { for (let i = 0; i < seg; i++) { const f = f0 * k; ph += (2 * Math.PI * f) / R; let v = 0; for (let h = 1; h <= 12; h++) v += Math.sin(ph * h) * Math.exp(-(((h * f - formant) / 500) ** 2)); rnd = (rnd * 16807) % 2147483647; x[pad + s * seg + i] = 0.2 * v + 0.002 * (rnd / 2147483647 - 0.5); } });
  return x;
}

test('speech trimmed; MFCCs every 10 ms', () => {
  const x = say([1, 1.2, 1.4]); const t = trimSilence(x);
  assert.ok(t.length < x.length * 0.8 && t.length > 0.18 * 3 * R * 0.9, `${t.length}`);
  const rows = mfcc(t); assert.ok(Math.abs(rows.length - Math.floor((t.length - 400) / 160 + 1)) <= 1); assert.equal(rows[0].length, 13);
  assert.equal(trimSilence(new Float32Array(R)).length, 0, 'silence: nothing');
});

test('a phrase matched though said faster; a different phrase is further', () => {
  const A = [1, 1.3, 0.9, 1.5, 1.1]; const B = [1.5, 0.8, 1.4, 0.9, 1.6];
  const n = (x) => normalized(mfcc(trimSilence(x)));
  const a = n(say(A)); const aFast = n(say(A, { speed: 1.4, seed: 7 })); const b = n(say(B, { seed: 3 }));
  assert.ok(dtw(a, aFast) < dtw(a, b), `same ${dtw(a, aFast).toFixed(2)} < different ${dtw(a, b).toFixed(2)}`);
  assert.equal(dtw([], a), Infinity);
});

test('a voiceprint: the same voice more alike than another', () => {
  const p = (o, steps) => voiceprint([mfcc(trimSilence(say(steps, o)))]);
  const me1 = p({ f0: 110, formant: 600 }, [1, 1.2, 0.9]); const me2 = p({ f0: 112, formant: 620, seed: 9 }, [1.1, 0.95, 1.3]); const other = p({ f0: 230, formant: 1500, seed: 5 }, [1, 1.2, 0.9]);
  assert.ok(likeness(me1, me2) > likeness(me1, other), `${likeness(me1, me2).toFixed(3)} > ${likeness(me1, other).toFixed(3)}`);
  assert.equal(me1.length, 24); assert.equal(likeness(null, me1), 0);
});

test('mishearings found and put right', () => {
  assert.deepEqual(misheard('Change status in law school to accepted', 'change status in lost cool to accepted'), { lost: 'law', cool: 'school' });
  assert.deepEqual(misheard('Open notes', 'open note'), { note: 'notes' });
  assert.deepEqual(misheard('Go home', 'go home'), {});
  assert.equal(corrected('set lost cool status', { lost: 'law', cool: 'school' }), 'set law school status');
  assert.equal(corrected('open notes', {}), 'open notes');
});
