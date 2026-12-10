// Playlist's rules, apart from the screen and the network: songs read from what you give it (typed lines, a pasted
// track list, Apple Music/iTunes links, a screenshot's text, a Library.xml exported from Music/iTunes), each song's
// sound summed up (tempo, key, loudness, vocals, brightness, how it fades in and out, at its start and at its end),
// and the order that flows best from one song's ending into the next one's beginning, with a short reason for each
// pairing.
//
// A song: { id, title, artist, album, genre, ms, source: 'typed' | 'link' | 'screenshot' | 'library' | 'file',
//   itunesId, preview, file (idb key of your audio file), heard: 'file' | 'preview' | null, db: { bpm, key, mode,
//   dance, acoustic } (GetSongBPM), start: Features, end: Features }.
// Features (lib below and playlist-audio.js): { bpm, key (0-11, C=0), mode ('major' | 'minor'), energy (0-1), vocal
//   (0-1), bright (0-1), fade (0-1: how much it fades in, at a start, or out, at an end) }.

const uid = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// ---------- reading songs from text ----------

/** A song from what's known. */
export const newSong = (o = {}) => ({ id: uid(), title: clean(o.title), artist: clean(o.artist), album: clean(o.album), genre: clean(o.genre), ms: Number(o.ms) || 0, source: o.source ?? 'typed', itunesId: o.itunesId ?? null, preview: o.preview ?? '', file: o.file ?? null, heard: null, db: o.db ?? null, start: null, end: null, bpmHint: Number(o.bpm) || 0 });

/**
 * Typed or pasted lines, one song a line: "Song - Artist", "Song – Artist", "Song by Artist", "Artist: Song" is not
 * guessed (too ambiguous); "album: Name - Artist" (or "Name - Artist (album)") asks for a whole album. Numbering,
 * bullets and durations ("1.", "•", "3:45") are dropped. → [{ title, artist, album?: true }].
 */
export function parseLines(text) {
  const out = [];
  for (let raw of String(text ?? '').split(/\r?\n/)) {
    raw = raw.replace(/^\s*(?:\d{1,3}[.)]\s+|[-*•·▪►]\s+)/, '').replace(/\s+\d{1,2}:\d{2}(?::\d{2})?\s*$/, '').trim();
    if (!raw || /^https?:\/\//i.test(raw)) continue;
    let album = false;
    if (/^album\s*:\s*/i.test(raw)) { album = true; raw = raw.replace(/^album\s*:\s*/i, ''); }
    if (/\s*\((?:the )?album\)\s*$/i.test(raw)) { album = true; raw = raw.replace(/\s*\((?:the )?album\)\s*$/i, ''); }
    const m = raw.match(/^(.+?)\s+(?:[-–—]|by)\s+(.+)$/i) ?? raw.match(/^(.+?)\s*[·|]\s*(.+)$/);
    const [title, artist] = m ? [m[1], m[2]] : [raw, ''];
    if (clean(title).length >= 1) out.push({ title: clean(title).replace(/^["“](.*)["”]$/, '$1'), artist: clean(artist), ...(album ? { album: true } : {}) });
  }
  return out;
}

/**
 * A shared link: Apple Music / iTunes song, album or playlist; Spotify track, album or playlist. → { kind:
 * 'song' | 'album' | 'playlist', service: 'apple' | 'spotify', id } or null. Apple's songs and albums are looked up
 * by id; playlists (and Spotify's links) can't be read from a web app: their pages say so.
 */
export function parseLink(url) {
  let u; try { u = new URL(String(url).trim()); } catch { return null; }
  const host = u.hostname.replace(/^www\./, ''); const parts = u.pathname.split('/').filter(Boolean);
  if (/(^|\.)music\.apple\.com$|(^|\.)itunes\.apple\.com$/.test(host)) {
    const i = u.searchParams.get('i'); const last = parts.at(-1) ?? ''; const id = (last.match(/^(?:id)?(\d{5,})$/) ?? [])[1];
    if (i && /^\d+$/.test(i)) return { kind: 'song', service: 'apple', id: i };
    if (parts.includes('song') && id) return { kind: 'song', service: 'apple', id };
    if (parts.includes('album') && id) return { kind: 'album', service: 'apple', id };
    if (parts.includes('playlist')) return { kind: 'playlist', service: 'apple', id: last };
    return null;
  }
  if (host === 'open.spotify.com' || host === 'spotify.link') {
    const k = parts.findIndex((p) => ['track', 'album', 'playlist'].includes(p));
    if (k >= 0) return { kind: { track: 'song', album: 'album', playlist: 'playlist' }[parts[k]], service: 'spotify', id: parts[k + 1] ?? '' };
    return { kind: 'playlist', service: 'spotify', id: '' };
  }
  return null;
}

/** Every link in a text. */
export const linksIn = (text) => [...String(text ?? '').matchAll(/https?:\/\/[^\s<>"']+/g)].map((m) => m[0].replace(/[),.]+$/, ''));

/**
 * The text read off a screenshot of a playlist (Spotify, Apple Music, YouTube Music…): its lines in pairs, a song's
 * name then its artist (often with "E" for explicit, "•", a duration or "Song · Artist"). Lines that are the app's own
 * words (Shuffle, Play, Add, times, counts) are dropped. → [{ title, artist }].
 */
export function parseScreenshotText(text) {
  const junk = /^(?:shuffle|play|pause|add|added|download(?:ed)?|search|home|library|your library|browse|radio|now playing|more|share|edit|sort|filter|playlist|songs?|albums?|artists?|podcasts?|following|follow|liked songs|recently played|made for you|see all|show all|explicit|lyrics|queue|next up|up next|\d+ (?:songs?|likes?|saves?)|[\d,.]+[km]? (?:likes?|saves?|plays?|streams?)|\d+ ?h(?:r|ours?)? \d+ ?min.*|\d+ ?min.*|.*\b(?:followers?|monthly listeners)\b.*)$/i;
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.replace(/^[\s\d.)#]*(?=[A-Za-z(])/, '').replace(/\s+\d{1,2}:\d{2}\s*$/, '').replace(/^(?:E|🅴)\s+/, '').replace(/\s*[•·]\s*$/, '').trim())
    .filter((l) => l.length >= 2 && /[A-Za-z0-9]/.test(l) && !junk.test(l) && !/^\d{1,2}:\d{2}/.test(l) && !/^[\W\d]+$/.test(l));
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const inline = l.match(/^(.+?)\s+[·•–—-]\s+(.+)$/);
    if (inline) { out.push({ title: clean(inline[1]), artist: clean(inline[2].replace(/^(?:E|Song|Single)\s*[·•]\s*/i, '')) }); continue; }
    const next = lines[i + 1];
    if (next && !next.match(/^(.+?)\s+[·•–—-]\s+(.+)$/)) { out.push({ title: clean(l), artist: clean(next.replace(/^(?:E|Song|Single)\s*[·•]\s*/i, '')) }); i++; } else out.push({ title: clean(l), artist: '' });
  }
  return out;
}

/** A Library.xml (Music / iTunes → File → Library → Export Library): its tracks. → [{ title, artist, album, genre, ms, bpm }]. */
export function parseLibraryXml(xml) {
  const s = String(xml ?? ''); const tracksAt = s.indexOf('<key>Tracks</key>'); if (tracksAt < 0) return [];
  const end = s.indexOf('<key>Playlists</key>', tracksAt); const body = s.slice(tracksAt, end > 0 ? end : undefined);
  const un = (t) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
  const out = [];
  for (const m of body.matchAll(/<dict>([\s\S]*?)<\/dict>/g)) {
    const f = {}; for (const kv of m[1].matchAll(/<key>([^<]+)<\/key>\s*<(string|integer|date|real)>([^<]*)<\/\2>/g)) f[kv[1]] = un(kv[3]);
    if (!f.Name || (f.Kind && /video|pdf|book/i.test(f.Kind))) continue;
    out.push({ title: f.Name, artist: f.Artist ?? f['Album Artist'] ?? '', album: f.Album ?? '', genre: f.Genre ?? '', ms: Number(f['Total Time']) || 0, bpm: Number(f.BPM) || 0 });
  }
  return out;
}

/** The same song twice (by name and artist, ignoring case, "feat." and brackets). */
export const sameSong = (a, b) => { const k = (s) => `${s.title} ${s.artist}`.toLowerCase().replace(/\(.*?\)|\[.*?\]|\bfeat\.?.*$|\bft\..*$/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); return k(a) === k(b); };
/** Songs added to a list, none twice. → the list. */
export function addSongs(list, songs) { const out = [...list]; for (const s of songs) if (!out.some((x) => sameSong(x, s))) out.push(s); return out; }

// ---------- keys ----------

export const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
/** A key written as "C#m", "Ebm", "F♯ major", "A minor", "D" → { key, mode } or null. */
export function parseKey(text) {
  const m = String(text ?? '').trim().match(/^([A-Ga-g])\s*([#♯b♭]?)\s*(m(?!aj)|min(?:or)?|maj(?:or)?)?/); if (!m) return null;
  const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()];
  const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  return { key: (base + acc + 12) % 12, mode: m[3] && /^m(?!aj)|^min/i.test(m[3]) ? 'minor' : 'major' };
}
/** The Camelot wheel (what DJs mix by): "8A" for A minor, "8B" for C major. */
export function camelot(key, mode) {
  if (key == null) return null;
  const major = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1]; // C=8B, C♯=3B, D=10B…
  const n = mode === 'minor' ? major[(key + 3) % 12] : major[key];
  return `${n}${mode === 'minor' ? 'A' : 'B'}`;
}
/** Steps apart on the wheel (0 the same, 1 a neighbour or its relative major/minor: smooth; 3+ a clash). */
export function keySteps(a, b) {
  const ca = camelot(a.key, a.mode); const cb = camelot(b.key, b.mode); if (!ca || !cb) return null;
  const na = parseInt(ca, 10); const nb = parseInt(cb, 10); const around = Math.min((na - nb + 12) % 12, (nb - na + 12) % 12);
  return around + (ca.at(-1) === cb.at(-1) ? 0 : around === 0 ? 1 : 1.5);
}
export const keyName = (k) => (k?.key == null ? '' : `${NOTES[k.key]}${k.mode === 'minor' ? ' minor' : ' major'}`);

// ---------- themes ----------

const THEMES = [['love', /\b(love|lover|heart|kiss|baby|darling|crush|romance|forever|honey)\b/], ['heartbreak', /\b(goodbye|alone|lonely|tears?|cry(ing)?|broken|lost|miss(ing)?|over|without|sorry|leave|gone)\b/],
  ['night', /\b(night|midnight|moon|stars?|dark|dream(s|ing)?|sleep|neon|city lights)\b/], ['summer', /\b(summer|sun(shine|ny)?|beach|island|ocean|waves?|california|paradise|heat)\b/],
  ['party', /\b(party|dance|dancing|club|tonight|shots?|wild|turn up|celebrate|weekend)\b/], ['road', /\b(road|drive|driving|highway|ride|car|miles|run(ning)?|away|wheels?)\b/],
  ['rain', /\b(rain|storm|thunder|clouds?|grey|gray|cold|winter|snow)\b/], ['home', /\b(home|town|mama|daddy|family|childhood|old days|remember)\b/], ['faith', /\b(god|heaven|angel|pray(er)?|soul|grace|holy)\b/],
  ['power', /\b(fight|power|stronger|rise|fire|champion|warrior|unstoppable|alive|king|queen)\b/]];
/** A song's themes from its name, album and genre words. */
export function themesOf(song) { const t = `${song.title} ${song.album}`.toLowerCase(); return THEMES.filter(([, re]) => re.test(t)).map(([k]) => k); }
const GENRE_FAMILY = [['hip-hop', /hip.?hop|rap|trap|drill/], ['r&b', /r&b|soul|funk/], ['pop', /pop|k-pop|dance pop/], ['rock', /rock|metal|punk|grunge|indie|alternative/], ['electronic', /electronic|house|techno|edm|dance|trance|dubstep|drum/], ['country', /country|americana|bluegrass|folk/], ['latin', /latin|reggaeton|salsa|bachata|urbano/], ['jazz', /jazz|blues|swing/], ['classical', /classical|soundtrack|score|instrumental|ambient/]];
export const genreFamily = (g) => GENRE_FAMILY.find(([, re]) => re.test(String(g ?? '').toLowerCase()))?.[0] ?? (g ? String(g).toLowerCase() : '');

// ---------- how one song's ending goes into the next one's beginning ----------

/** The two tempos as heard together: double and half time count (a 70 BPM song sits fine after a 140). */
export function tempoGap(a, b) {
  if (!a || !b) return null; const r = Math.max(a, b) / Math.min(a, b);
  return Math.min(...[1, 2, 0.5].map((k) => Math.abs(Math.log2((r * k > 1 ? r * k : 1 / (r * k))))));
}
/** What's known of a song's ending and beginning (heard, else GetSongBPM's numbers for the whole song). */
export function ends(song) {
  const db = song.db ?? {}; const k = db.key != null ? { key: db.key, mode: db.mode } : {};
  const whole = { bpm: db.bpm || song.bpmHint || null, ...k, energy: db.dance != null ? 0.25 + 0.6 * (db.dance / 100) : null, vocal: db.acoustic != null && db.acoustic > 80 ? 0.4 : null, bright: null, fade: null };
  const fill = (f) => (f ? { ...whole, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v != null)) } : whole);
  return { start: fill(song.start), end: fill(song.end) };
}

/**
 * The cost of playing `b` right after `a` (lower is smoother) and its reasons: the tempos (half and double time
 * allowed), the keys on the Camelot wheel, the loudness from a's ending to b's beginning, the voices (a vocal
 * ending into a vocal opening clashes; one into an instrumental intro breathes), the tone, and the genre and themes.
 * → { cost, good: [text], bad: [text] }.
 */
export function transition(a, b) {
  const A = ends(a).end; const B = ends(b).start; let cost = 0; const good = []; const bad = [];
  const tg = tempoGap(A.bpm, B.bpm);
  if (tg != null) {
    cost += Math.min(3, tg * 9);
    const bpm = (x) => Math.round(x);
    if (tg < 0.04) good.push(Math.abs(A.bpm - B.bpm) < 4 ? `the same tempo (${bpm(A.bpm)}→${bpm(B.bpm)} BPM)` : `matching beats in half/double time (${bpm(A.bpm)}→${bpm(B.bpm)} BPM)`);
    else if (tg > 0.2) bad.push(`a tempo change (${bpm(A.bpm)}→${bpm(B.bpm)} BPM)`);
  } else cost += 0.8;
  const ks = keySteps(A, B);
  if (ks != null) {
    cost += Math.min(2.5, ks * 0.55);
    if (ks === 0) good.push(`the same key (${keyName(A)})`); else if (ks <= 1) good.push(`neighbouring keys (${camelot(A.key, A.mode)}→${camelot(B.key, B.mode)})`); else if (ks >= 3) bad.push(`a key clash (${keyName(A)} → ${keyName(B)})`);
  } else cost += 0.6;
  if (A.energy != null && B.energy != null) {
    const d = B.energy - A.energy; cost += Math.abs(d) * 2.4 + (d > 0.35 ? 0.4 : 0);
    if (Math.abs(d) < 0.12) good.push('the energy carries straight on'); else if (d > 0.3) bad.push('a jump in energy'); else if (d < -0.3) good.push('it settles down');
  } else cost += 0.5;
  if (A.vocal != null && B.vocal != null) {
    if (A.vocal > 0.55 && B.vocal > 0.55) { cost += 0.7; bad.push('vocals straight into vocals'); } else if (A.vocal > 0.55 && B.vocal < 0.35) good.push('the vocals end and an instrumental intro takes over'); else if (A.vocal < 0.35 && B.vocal > 0.55) good.push('an instrumental outro hands over to the voice');
  }
  if (A.fade != null && B.fade != null && A.fade > 0.5 && B.fade > 0.5) good.push('a fade out into a fade in');
  if (A.bright != null && B.bright != null) cost += Math.abs(A.bright - B.bright) * 1.2;
  const ga = genreFamily(a.genre); const gb = genreFamily(b.genre);
  if (ga && gb) { if (ga === gb) { cost -= 0.3; good.push(`both ${ga}`); } else cost += 0.5; }
  const ta = themesOf(a); const shared = themesOf(b).filter((t) => ta.includes(t));
  if (shared.length) { cost -= 0.4 * shared.length; good.push(`a shared theme (${shared.join(', ')})`); }
  if (a.artist && b.artist && a.artist.toLowerCase() === b.artist.toLowerCase()) cost += 0.6; // (spread an artist out)
  return { cost: Math.round(cost * 1000) / 1000, good, bad };
}

/** One line about a pairing: what makes it work, and what to know. */
export function why(a, b, t = transition(a, b)) {
  const g = t.good.slice(0, 3); const s = g.length ? `${g.join(', ')}` : 'the closest match left';
  const cap = s.charAt(0).toUpperCase() + s.slice(1);
  return t.bad.length && !g.length ? `${cap}; though ${t.bad[0]}.` : t.bad.length ? `${cap}, though ${t.bad[0]}.` : `${cap}.`;
}

/**
 * The best order for listening straight through: the path through all the songs with the smoothest hand-offs
 * (tried from every song as the opener, then improved by reversing stretches), nudged to open gently and build
 * (an energetic song isn't wasted first). → { order: [song], pairs: [{ from, to, cost, why }], total }.
 */
export function orderSongs(songs) {
  const n = songs.length; if (n < 2) return { order: [...songs], pairs: [], total: 0 };
  const C = songs.map((a, i) => songs.map((b, j) => (i === j ? Infinity : transition(a, b).cost)));
  const openEnergy = (s) => ends(s).start.energy ?? 0.5;
  const pathCost = (p) => { let c = openEnergy(songs[p[0]]) * 1.2; for (let i = 1; i < p.length; i++) c += C[p[i - 1]][p[i]]; return c; };
  let best = null;
  for (let s = 0; s < n; s++) {
    const p = [s]; const used = new Set(p);
    while (p.length < n) { const last = p.at(-1); let j = -1; for (let k = 0; k < n; k++) if (!used.has(k) && (j < 0 || C[last][k] < C[last][j])) j = k; p.push(j); used.add(j); }
    // 2-opt: reverse any stretch that makes the hand-offs smoother (the costs aren't symmetric, so each is checked whole).
    let improved = true; let rounds = 0;
    while (improved && rounds++ < 40) {
      improved = false;
      for (let i = 0; i < n - 1; i++) for (let k = i + 1; k < n; k++) {
        const q = [...p.slice(0, i), ...p.slice(i, k + 1).reverse(), ...p.slice(k + 1)];
        if (pathCost(q) < pathCost(p) - 1e-9) { p.splice(0, n, ...q); improved = true; }
      }
    }
    const c = pathCost(p); if (!best || c < best.c) best = { p: [...p], c };
  }
  const order = best.p.map((i) => songs[i]);
  const pairs = order.slice(1).map((b, i) => { const a = order[i]; const t = transition(a, b); return { from: a.id, to: b.id, cost: t.cost, why: why(a, b, t) }; });
  return { order, pairs, total: Math.round(best.c * 1000) / 1000 };
}

/** What the app knows of a song, in a few words: "122 BPM · 8A · vocals in · heard from your file". */
export function summary(song) {
  const e = ends(song); const bits = [];
  if (e.start.bpm) bits.push(`${Math.round(e.start.bpm)} BPM`);
  if (e.start.key != null) bits.push(camelot(e.start.key, e.start.mode));
  if (song.start?.vocal != null && song.start.vocal > 0.55) bits.push('sounds like vocals'); else if (song.start?.vocal != null && song.start.vocal < 0.35) bits.push('sounds instrumental');
  if (song.end?.fade != null && song.end.fade > 0.5) bits.push('fades out');
  bits.push(song.heard === 'file' ? 'heard: your file (first and last 20 s)' : song.heard === 'preview' ? 'heard: Apple\'s 30 s preview' : song.db ? 'GetSongBPM numbers' : 'not heard yet');
  return bits.join(' · ');
}
