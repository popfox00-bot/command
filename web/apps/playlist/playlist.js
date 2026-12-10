// Playlist (Creativity): give it songs (typed, a pasted track list, Apple Music / iTunes song and album links, a
// screenshot of a playlist read on the phone, a Library.xml exported from Music or iTunes, or your own audio files)
// and it listens to how each one starts and ends, then orders them for the best listening straight through, with a
// line on why each song follows the one before. Your own files are heard on the phone: their first and last 20
// seconds. Songs without a file are looked up on iTunes (their details and Apple's 30-second preview, heard as a
// stand-in for both ends) and, with your free GetSongBPM key, given its tempo, key, danceability and acousticness.
// Song names and artists are all that's sent, to Apple and GetSongBPM, and only when you tap Listen & order.
// playlist-core.js has the rules; playlist-dsp.js the listening; playlist-net.js the lookups.
import { css, el, fill, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { newSong, parseLines, parseLink, linksIn, parseScreenshotText, parseLibraryXml, addSongs, orderSongs, summary } from './playlist-core.js';
import { analyze, edges } from './playlist-dsp.js';

css(new URL('./playlist.css', import.meta.url));
export const KEY = 'cc.playlist';
const API_KEY = 'cc.playlist.getsongbpm'; // (where your GetSongBPM key is kept: on this phone only, never synced) secret-scan:allow
const fileKey = (id) => `playlist.file.${id}`;
const SR = 11025;

/** A song file's audio, mono at 11 kHz (decoded and resampled on the phone). */
async function samplesOf(buf) {
  const Ctx = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  const probe = new Ctx(1, 1, 44100);
  const ab = await new Promise((res, rej) => { const p = probe.decodeAudioData(buf.slice(0), res, rej); p?.then?.(res, rej); });
  const out = new Ctx(1, Math.max(1, Math.ceil(ab.duration * SR)), SR);
  const src = out.createBufferSource(); src.buffer = ab; src.connect(out.destination); src.start();
  return (await out.startRendering()).getChannelData(0);
}
/** "Artist - Title.mp3" → { title, artist }. */
const fromFileName = (name) => { const base = name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/^\d{1,3}[\s.-]+/, '').replace(/_/g, ' '); const m = base.match(/^(.+?)\s+-\s+(.+)$/); return m ? { artist: m[1], title: m[2] } : { title: base, artist: '' }; };

export function mount(host) {
  const data = { songs: [], order: null, pairs: [], online: true, ...(store.json(KEY, null) ?? {}) };
  const save = () => { store.set(KEY, JSON.stringify({ ...data, edited: Date.now() })); };
  let msg = ''; let busy = ''; let found = null; let showKey = false;
  const root = el('div', { class: 'pl' }); host.append(root);
  const apiKey = () => store.get(API_KEY) ?? '';
  const say = (m) => { msg = m; busy = ''; draw(); };
  const add = (list, source) => { const before = data.songs.length; data.songs = addSongs(data.songs, list.map((s) => newSong({ ...s, source }))); data.order = null; save(); return data.songs.length - before; };

  // ---------- adding ----------
  async function addText(text) {
    const links = linksIn(text); const lines = parseLines(text); let n = 0; const notes = [];
    const net = links.length || lines.some((l) => l.album) ? await import('./playlist-net.js') : null;
    for (const url of links) {
      const l = parseLink(url);
      if (!l) { notes.push(`Not a song link: ${url.slice(0, 40)}…`); continue; }
      if (l.service === 'spotify' || l.kind === 'playlist') { notes.push(l.service === 'spotify' ? 'Spotify links can\'t be read by a web app: paste the songs\' names (Spotify can copy them) or a screenshot of the list.' : 'Apple Music playlists can\'t be read by a web app: screenshot the list, or paste its songs.'); continue; }
      try { busy = 'Looking up the link…'; draw(); const songs = l.kind === 'song' ? await net.lookupSongs([l.id]) : await net.albumTracks({ id: l.id }); n += add(songs, 'link'); } catch (e) { notes.push(`Couldn't look up that link (${navigator.onLine === false ? 'offline' : e.message}).`); }
    }
    for (const line of lines) {
      if (!line.album) { n += add([line], 'typed'); continue; }
      try { busy = `Finding the album ${line.title}…`; draw(); const songs = await net.albumTracks({ title: line.title, artist: line.artist }); if (songs.length) n += add(songs, 'link'); else notes.push(`No album "${line.title}" found.`); } catch (e) { notes.push(`Couldn't find the album (${e.message}).`); }
    }
    say([n ? `Added ${n} song${n === 1 ? '' : 's'}.` : 'Nothing new added.', ...notes].join(' '));
  }
  async function addScreenshot(file) {
    busy = 'Reading the screenshot on the phone…'; draw();
    try {
      const { textFromImage } = await import('../rap/rap-import.js');
      const text = await textFromImage(file, (p) => { busy = `Reading the screenshot… ${Math.round(p * 100)}%`; const b = root.querySelector('.pl-busy'); if (b) b.textContent = busy; });
      found = parseScreenshotText(text).map((s) => ({ ...s, keep: true }));
      say(found.length ? `Found ${found.length} songs: check them, then add.` : 'No songs could be read from it: try a sharper screenshot, or type them.');
    } catch (e) { say(`Couldn't read it: ${e.message}`); }
  }
  async function addFiles(files, onto = null) {
    let n = 0;
    for (const f of files) {
      if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|flac|ogg|aiff?|caf)$/i.test(f.name)) continue;
      const song = onto ?? newSong({ ...fromFileName(f.name), source: 'file' });
      await idb.set(fileKey(song.id), f); song.file = fileKey(song.id); song.start = song.end = null; song.heard = null;
      if (!onto) { const had = data.songs.find((x) => x.title.toLowerCase() === song.title.toLowerCase() && (!song.artist || x.artist.toLowerCase() === song.artist.toLowerCase())); if (had) { await idb.del(song.file); await idb.set(fileKey(had.id), f); had.file = fileKey(had.id); had.start = had.end = null; had.heard = null; } else data.songs.push(song); }
      n++;
    }
    data.order = null; save(); say(n ? `${n} file${n === 1 ? '' : 's'} added: they're heard on the phone (their first and last 20 seconds).` : 'No audio files in what you picked.');
  }
  async function addLibrary(file) { const list = parseLibraryXml(await file.text()); const n = add(list, 'library'); say(list.length ? `Read ${list.length} songs from your library; ${n} new. (A big library: remove what you don't want in this playlist.)` : 'That file isn\'t a Library.xml: in Music or iTunes on a computer, File → Library → Export Library.'); }

  // ---------- listening and ordering ----------
  async function listen() {
    const songs = data.songs; if (songs.length < 2) { say('Add at least two songs.'); return; }
    let net = null; const notes = []; let i = 0;
    for (const s of songs) {
      i++; busy = `Listening ${i} of ${songs.length}: ${s.title}…`; draw();
      try {
        if (s.file) {
          const blob = await idb.get(s.file);
          if (blob) { const x = await samplesOf(await blob.arrayBuffer()); const e = edges(x, SR, 20); s.start = analyze(e.start, SR, 'start'); s.end = analyze(e.end, SR, 'end'); s.heard = 'file'; if (!s.ms) s.ms = Math.round((x.length / SR) * 1000); }
        }
        if (data.online && s.heard !== 'file') {
          net ??= await import('./playlist-net.js');
          if (!s.itunesId || !s.preview) { const hit = await net.findSong(s); if (hit) Object.assign(s, { ...hit, title: s.title || hit.title, artist: s.artist || hit.artist }); }
          if (s.preview && !s.start) { const x = await samplesOf(await net.previewAudio(s.preview)); const a = analyze(x, SR, 'start'); s.start = a; s.end = { ...analyze(x, SR, 'end'), fade: null }; s.start.fade = null; s.heard = 'preview'; }
          if (apiKey() && !s.db) s.db = await net.songBpm(s, apiKey());
        }
      } catch (e) { notes.push(`${s.title}: ${navigator.onLine === false ? 'offline' : e.message}`); }
      save();
    }
    const r = orderSongs(songs); data.order = r.order.map((s) => s.id); data.pairs = r.pairs; save();
    const unheard = songs.filter((s) => !s.heard && !s.db).length;
    say(`Ordered ${songs.length} songs.${unheard ? ` ${unheard} couldn't be heard and were placed by what's known of them.` : ''}${notes.length ? ` (${notes.slice(0, 3).join('; ')})` : ''}`);
  }

  // ---------- the screen ----------
  function addCard() {
    const box = el('textarea', { rows: 4, class: 'pl-input', 'aria-label': 'Songs, albums or links', placeholder: 'One a line: Song – Artist\nalbum: Future Nostalgia – Dua Lipa\nhttps://music.apple.com/…' });
    const pick = (accept, multiple, fn) => { const i = el('input', { type: 'file', accept, multiple: multiple ? true : null, hidden: true, onchange: () => { if (i.files.length) fn(multiple ? [...i.files] : i.files[0]); i.value = ''; } }); return i; };
    const shot = pick('image/*', false, addScreenshot); const audio = pick('audio/*,.mp3,.m4a,.wav,.flac,.aac,.ogg,.aif,.aiff', true, (fs) => addFiles(fs)); const lib = pick('.xml,text/xml,application/xml', false, addLibrary);
    return el('section', { class: 'card pl-add', 'aria-label': 'Add songs' },
      el('h2', { text: 'Add songs' }), box,
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: '＋ Add', onclick: () => { if (box.value.trim()) addText(box.value); } }),
        shot, el('button', { type: 'button', class: 'btn', text: '📷 Screenshot', onclick: () => shot.click() }),
        audio, el('button', { type: 'button', class: 'btn', text: '🎧 Audio files', onclick: () => audio.click() }),
        lib, el('button', { type: 'button', class: 'btn ghost', text: '📄 Library.xml', onclick: () => lib.click() })),
      el('p', { class: 'small muted', text: 'Songs and albums by name, Apple Music or iTunes song and album links, a screenshot of any playlist (read on the phone), a Library.xml from Music or iTunes on a computer, or your own song files (heard on the phone: their real first and last 20 seconds).' }));
  }
  function foundCard() {
    if (!found) return null;
    return el('section', { class: 'card pl-found', 'aria-label': 'Songs read from the screenshot' }, el('h3', { text: `Read from the screenshot (${found.length})` }),
      el('ul', { class: 'pl-foundlist' }, found.map((s) => el('li', {}, el('label', {}, el('input', { type: 'checkbox', checked: s.keep ? true : null, onchange: (e) => { s.keep = e.target.checked; } }), ' '),
        el('input', { type: 'text', value: s.title, 'aria-label': 'Song', onchange: (e) => { s.title = e.target.value; } }), el('input', { type: 'text', value: s.artist, 'aria-label': 'Artist', placeholder: 'Artist', onchange: (e) => { s.artist = e.target.value; } })))),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn primary', text: 'Add these', onclick: () => { const n = add(found.filter((s) => s.keep && s.title.trim()), 'screenshot'); found = null; say(`Added ${n} song${n === 1 ? '' : 's'}.`); } }), el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: () => { found = null; draw(); } })));
  }
  function songRow(s, n) {
    const attach = el('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav,.flac,.aac', hidden: true, onchange: () => { if (attach.files[0]) addFiles([attach.files[0]], s); } });
    return el('li', { class: 'pl-song' }, n != null ? el('span', { class: 'pl-n', text: String(n) }) : null,
      el('span', { class: 'pl-text' }, el('strong', { text: s.title }), el('span', { class: 'small muted', text: [s.artist, s.album].filter(Boolean).join(' · ') }), el('span', { class: 'small pl-sum', text: summary(s) })),
      attach, s.file ? null : el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Add ${s.title}'s audio file`, title: 'Add its audio file (heard on the phone)', text: '🎧', onclick: () => attach.click() }),
      el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${s.title}`, text: '✕', onclick: async () => { data.songs = data.songs.filter((x) => x !== s); if (s.file) await idb.del(s.file); data.order = null; save(); draw(); } }));
  }
  function orderedCard() {
    if (!data.order) return null; const by = new Map(data.songs.map((s) => [s.id, s])); const order = data.order.map((id) => by.get(id)).filter(Boolean);
    const usedDb = order.some((s) => s.db);
    return el('section', { class: 'card pl-order', 'aria-label': 'In order' },
      el('div', { class: 'card-head' }, el('h2', { text: '🎶 In order' }), el('button', { type: 'button', class: 'btn small-btn', text: '📋 Copy', onclick: () => { navigator.clipboard?.writeText(order.map((s, i) => `${i + 1}. ${s.title}${s.artist ? ` – ${s.artist}` : ''}`).join('\n')).then(() => say('Copied the list.')).catch(() => {}); } })),
      el('ol', { class: 'pl-ordered' }, order.flatMap((s, i) => {
        const pair = i > 0 ? data.pairs.find((p) => p.from === order[i - 1].id && p.to === s.id) : null;
        return [pair ? el('li', { class: 'pl-why', 'aria-label': `Why ${s.title} follows ${order[i - 1].title}` }, el('span', { class: 'pl-arrow', 'aria-hidden': 'true', text: '↓' }), el('span', { class: 'small', text: pair.why })) : null, songRow(s, i + 1)];
      }).filter(Boolean)),
      usedDb ? el('p', { class: 'small muted' }, 'Tempo and key data from ', el('a', { href: 'https://getsongbpm.com', target: '_blank', rel: 'noopener', text: 'GetSongBPM.com' }), '.') : null);
  }
  function settingsCard() {
    const key = el('input', { type: showKey ? 'text' : 'password', value: apiKey(), placeholder: 'Your GetSongBPM API key', 'aria-label': 'GetSongBPM API key', autocomplete: 'off' });
    key.addEventListener('change', () => { store.set(API_KEY, key.value.trim()); for (const s of data.songs) s.db = null; say(key.value.trim() ? 'Key saved on this phone.' : 'Key removed.'); });
    const online = el('input', { type: 'checkbox', checked: data.online ? true : null, 'aria-label': 'Look songs up online' }); online.addEventListener('change', () => { data.online = online.checked; save(); });
    return el('details', { class: 'card pl-settings' }, el('summary', { text: 'Sources' }),
      el('label', { class: 'row' }, online, ' Look songs without a file up online (iTunes: details and a 30-second preview; GetSongBPM with your key). Only song names and artists are sent.'),
      el('label', { class: 'field' }, el('span', {}, 'GetSongBPM key (free: ', el('a', { href: 'https://getsongbpm.com/api', target: '_blank', rel: 'noopener', text: 'get one' }), '; kept on this phone)'), el('div', { class: 'row' }, key, el('button', { type: 'button', class: 'btn small-btn ghost', text: showKey ? 'Hide' : 'Show', onclick: () => { showKey = !showKey; draw(); } }))),
      el('p', { class: 'small muted', text: 'How it orders: each song\'s ending is matched to the next one\'s beginning: tempo (half and double time count), key (the Camelot wheel DJs mix by), loudness, vocals against instrumental intros and outros, tone, genre and themes in the titles, opening gently and building. Your files are heard at their real first and last 20 seconds; a preview is Apple\'s 30 seconds from the middle, standing in for both. Vocals are an estimate from the sound, not a separation.' }));
  }
  function draw() {
    fill(root, addCard(), foundCard(),
      busy ? el('p', { class: 'pl-busy', role: 'status', text: busy }) : msg ? el('p', { class: 'small pl-msg', role: 'status', text: msg }) : null,
      data.songs.length ? el('section', { class: 'card pl-songs', 'aria-label': 'Songs' },
        el('div', { class: 'card-head' }, el('h2', { text: `Songs · ${data.songs.length}` }),
          el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn primary', text: '🎚 Listen & order', disabled: busy || data.songs.length < 2 ? true : null, onclick: () => listen() }),
            el('button', { type: 'button', class: 'btn ghost small-btn', text: 'Clear', onclick: async () => { if (!confirm('Remove every song?')) return; for (const s of data.songs) if (s.file) await idb.del(s.file); data.songs = []; data.order = null; save(); say('Cleared.'); } }))),
        data.order ? el('details', { class: 'pl-all' }, el('summary', { class: 'small', text: 'As added' }), el('ul', { class: 'pl-list' }, data.songs.map((s) => songRow(s)))) : el('ul', { class: 'pl-list' }, data.songs.map((s) => songRow(s)))) : null,
      orderedCard(), settingsCard());
  }
  draw();
  return () => {};
}
