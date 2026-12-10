// Playlist's rules (no screen, no network): songs read from typed lines, links, a screenshot's text and a
// Library.xml; keys on the Camelot wheel; hand-offs between songs and the order with its reasons; the listening.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLines, parseLink, linksIn, parseScreenshotText, parseLibraryXml, addSongs, newSong, parseKey, camelot, keySteps, tempoGap, transition, orderSongs, themesOf, summary } from '../web/apps/playlist/playlist-core.js';
import { analyze, vocalOf, edges, keyOf } from '../web/apps/playlist/playlist-dsp.js';

test('typed and pasted lines: "Song - Artist", "by", numbering and times dropped, albums asked for', () => {
  assert.deepEqual(parseLines('1. Hello - Adele 4:55\n• Levitating – Dua Lipa\nYellow by Coldplay\nalbum: Future Nostalgia - Dua Lipa\nAfter Hours (album)\nJust a title\n\nhttps://music.apple.com/x'), [
    { title: 'Hello', artist: 'Adele' }, { title: 'Levitating', artist: 'Dua Lipa' }, { title: 'Yellow', artist: 'Coldplay' },
    { title: 'Future Nostalgia', artist: 'Dua Lipa', album: true }, { title: 'After Hours', artist: '', album: true }, { title: 'Just a title', artist: '' }]);
});

test('links: Apple Music songs, albums and playlists; iTunes; Spotify (which can\'t be read); not a link', () => {
  assert.deepEqual(parseLink('https://music.apple.com/us/album/future-nostalgia/1495799403?i=1495799408'), { kind: 'song', service: 'apple', id: '1495799408' });
  assert.deepEqual(parseLink('https://music.apple.com/us/album/future-nostalgia/1495799403'), { kind: 'album', service: 'apple', id: '1495799403' });
  assert.deepEqual(parseLink('https://music.apple.com/us/song/hello/1544494392'), { kind: 'song', service: 'apple', id: '1544494392' });
  assert.equal(parseLink('https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb').kind, 'playlist');
  assert.deepEqual(parseLink('https://itunes.apple.com/us/album/id1440857781'), { kind: 'album', service: 'apple', id: '1440857781' });
  assert.deepEqual(parseLink('https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b?si=x'), { kind: 'song', service: 'spotify', id: '0VjIjW4GlUZAMYd2vXMi3b' });
  assert.equal(parseLink('https://example.com/song'), null); assert.equal(parseLink('not a link'), null);
  assert.deepEqual(linksIn('see https://a.com/x, and (https://b.com/y).'), ['https://a.com/x', 'https://b.com/y']);
});

test('a screenshot\'s text: songs and artists in pairs, inline "Song · Artist", the app\'s own words dropped', () => {
  const text = 'Liked Songs\n245 songs\nShuffle\n1 Blinding Lights\nE The Weeknd\n3:20\nLevitating\nDua Lipa\nYellow · Coldplay\nSee all';
  assert.deepEqual(parseScreenshotText(text), [{ title: 'Blinding Lights', artist: 'The Weeknd' }, { title: 'Levitating', artist: 'Dua Lipa' }, { title: 'Yellow', artist: 'Coldplay' }]);
});

test('a Library.xml from Music or iTunes: its tracks with artist, album, genre, length and BPM; videos left out', () => {
  const xml = `<?xml version="1.0"?><plist><dict><key>Tracks</key><dict>
    <key>1</key><dict><key>Name</key><string>Hello</string><key>Artist</key><string>Adele</string><key>Album</key><string>25</string><key>Genre</key><string>Pop</string><key>Total Time</key><integer>295000</integer><key>BPM</key><integer>79</integer></dict>
    <key>2</key><dict><key>Name</key><string>Rock &amp; Roll</string><key>Artist</key><string>Led Zeppelin</string></dict>
    <key>3</key><dict><key>Name</key><string>A Film</string><key>Kind</key><string>MPEG-4 video file</string></dict>
  </dict><key>Playlists</key><array><dict><key>Name</key><string>Library</string></dict></array></dict></plist>`;
  assert.deepEqual(parseLibraryXml(xml), [{ title: 'Hello', artist: 'Adele', album: '25', genre: 'Pop', ms: 295000, bpm: 79 }, { title: 'Rock & Roll', artist: 'Led Zeppelin', album: '', genre: '', ms: 0, bpm: 0 }]);
  assert.deepEqual(parseLibraryXml('<plist></plist>'), []);
});

test('no song twice (feat. and brackets ignored); keys, the Camelot wheel and steps apart; half and double time', () => {
  const list = addSongs([], [newSong({ title: 'Hello', artist: 'Adele' }), newSong({ title: 'hello (Live)', artist: 'ADELE' }), newSong({ title: 'Stay', artist: 'Rihanna feat. Mikky Ekko' }), newSong({ title: 'Stay', artist: 'Rihanna' })]);
  assert.equal(list.length, 2);
  assert.deepEqual(parseKey('C#m'), { key: 1, mode: 'minor' }); assert.deepEqual(parseKey('E♭ major'), { key: 3, mode: 'major' }); assert.deepEqual(parseKey('A minor'), { key: 9, mode: 'minor' }); assert.equal(parseKey('?'), null);
  assert.equal(camelot(9, 'minor'), '8A'); assert.equal(camelot(0, 'major'), '8B'); assert.equal(camelot(7, 'major'), '9B'); assert.equal(camelot(1, 'minor'), '12A');
  assert.equal(keySteps({ key: 9, mode: 'minor' }, { key: 0, mode: 'major' }), 1, 'relative minor/major'); assert.equal(keySteps({ key: 0, mode: 'major' }, { key: 7, mode: 'major' }), 1, 'a fifth');
  assert.ok(keySteps({ key: 0, mode: 'major' }, { key: 6, mode: 'major' }) >= 6, 'a tritone clashes');
  assert.ok(tempoGap(70, 140) < 0.01); assert.ok(tempoGap(120, 122) < 0.03); assert.ok(tempoGap(100, 130) > 0.3);
  assert.deepEqual(themesOf({ title: 'Midnight City', album: '' }), ['night']);
});

const song = (title, s, e, extra = {}) => ({ ...newSong({ title, artist: extra.artist ?? title, genre: extra.genre ?? 'Pop' }), start: s, end: e, heard: 'file' });
const F = (bpm, key, mode, energy, vocal, fade = 0) => ({ bpm, key, mode, energy, vocal, bright: 0.3, fade });

test('a hand-off: matched tempo and key, the energy carried, an instrumental outro into vocals read as smooth; a clash as rough', () => {
  const a = song('A', F(120, 9, 'minor', 0.5, 0.7), F(120, 9, 'minor', 0.6, 0.2, 0.8));
  const smooth = song('B', F(121, 0, 'major', 0.62, 0.8, 0.7), F(121, 0, 'major', 0.7, 0.8));
  const rough = song('C', F(150, 6, 'major', 0.95, 0.8), F(150, 6, 'major', 0.9, 0.8));
  const t1 = transition(a, smooth); const t2 = transition(a, rough);
  assert.ok(t1.cost < t2.cost - 2, `${t1.cost} vs ${t2.cost}`);
  assert.ok(t1.good.some((g) => /same tempo/.test(g)) && t1.good.some((g) => /neighbouring keys \(8A→8B\)/.test(g)) && t1.good.some((g) => /instrumental outro hands over/.test(g)) && t1.good.some((g) => /fade out into a fade in/.test(g)));
  assert.ok(t2.bad.some((g) => /tempo change/.test(g)) && t2.bad.some((g) => /key clash/.test(g)) && t2.bad.some((g) => /jump in energy/.test(g)));
});

test('the order: the smoothest chain through the songs, opening gently, each pairing explained', () => {
  // A chain that only runs one way: 90→100→110→120 BPM, each ending where the next begins.
  const s1 = song('Opener', F(90, 0, 'major', 0.2, 0.2), F(100, 7, 'major', 0.35, 0.3));
  const s2 = song('Second', F(100, 7, 'major', 0.38, 0.3), F(110, 2, 'major', 0.5, 0.3));
  const s3 = song('Third', F(110, 2, 'major', 0.52, 0.3), F(120, 9, 'major', 0.65, 0.3));
  const s4 = song('Closer', F(120, 9, 'major', 0.66, 0.3), F(120, 9, 'major', 0.7, 0.3));
  const r = orderSongs([s3, s1, s4, s2]);
  assert.deepEqual(r.order.map((s) => s.title), ['Opener', 'Second', 'Third', 'Closer']);
  assert.equal(r.pairs.length, 3); for (const p of r.pairs) assert.match(p.why, /^[A-Z].+\.$/);
  assert.match(r.pairs[0].why, /same tempo \(100→100 BPM\)/);
  assert.deepEqual(orderSongs([s1]).pairs, []);
  // Songs never heard are still ordered (by what's known), and say so.
  const plain = [newSong({ title: 'X', artist: 'a' }), newSong({ title: 'Y', artist: 'b' })]; assert.equal(orderSongs(plain).order.length, 2);
  assert.match(summary(plain[0]), /not heard yet/); assert.match(summary(s1), /90 BPM · 8B · sounds instrumental · heard: your file/);
});

// ---------- listening ----------
const SR = 11025;
function tone({ bpm, notes, secs = 20, fade = '', voice = false }) {
  const n = SR * secs; const s = new Float32Array(n); const beat = 60 / bpm; let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; let x = 0;
    for (const f of notes) x += 0.1 * Math.sin(2 * Math.PI * f * t) + 0.03 * Math.sin(4 * Math.PI * f * t);
    const b = (t % beat) / beat; if (b < 0.03) x += 0.6 * Math.sin(2 * Math.PI * 60 * t) * (1 - b / 0.03);
    if (voice) { const f = 300 * 2 ** ((40 * Math.sin(2 * Math.PI * 5.5 * t) + 300 * Math.sin(2 * Math.PI * 0.4 * t)) / 1200); ph += (2 * Math.PI * f) / SR; x += 0.3 * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph)); }
    if (fade === 'out') x *= Math.max(0, 1 - t / secs); if (fade === 'in') x *= Math.min(1, t / 4);
    s[i] = x * 0.5;
  }
  return s;
}
test('listening: the tempo, the key, a fade out and in, and a singing voice told from instruments', () => {
  const am = analyze(tone({ bpm: 120, notes: [220, 261.63, 329.63] }), SR);
  assert.ok(Math.abs(am.bpm - 120) <= 2, `bpm ${am.bpm}`); assert.equal(camelot(am.key, am.mode), '8A', 'A minor');
  const eb = analyze(tone({ bpm: 96, notes: [311.13, 392, 466.16] }), SR); assert.ok(Math.abs(eb.bpm - 96) <= 2, `bpm ${eb.bpm}`); assert.ok(keySteps(eb, { key: 3, mode: 'major' }) <= 1, `E♭ major or a neighbour: ${camelot(eb.key, eb.mode)}`);
  assert.ok(analyze(tone({ bpm: 128, notes: [220], fade: 'out' }), SR, 'end').fade > 0.6); assert.ok(analyze(tone({ bpm: 128, notes: [220], fade: 'in' }), SR, 'start').fade > 0.4);
  assert.ok(analyze(tone({ bpm: 128, notes: [220] }), SR, 'end').fade < 0.2);
  assert.ok(vocalOf(tone({ bpm: 100, notes: [220, 261.63, 329.63], voice: true }), SR) > 0.55, 'a gliding, vibrato voice');
  assert.ok(vocalOf(tone({ bpm: 100, notes: [220, 261.63, 329.63] }), SR) < 0.35, 'held chords');
  const e = edges(new Float32Array(SR * 200), SR, 20); assert.equal(e.start.length, SR * 20); assert.equal(e.end.length, SR * 20); assert.equal(edges(new Float32Array(SR * 25), SR, 20).whole, true);
  assert.deepEqual(keyOf([1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1]).key, 0, 'the C major scale');
});
