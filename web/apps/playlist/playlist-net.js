// Playlist's lookups (the only part that goes online, and only when you ask it to): Apple's iTunes Search API (free,
// no key) for a song's details and its 30-second preview, an album's or a linked song's tracks; and GetSongBPM (your
// own free key, kept on this phone) for a song's tempo, key, danceability and acousticness. Song names and artists
// are sent to Apple and GetSongBPM; nothing else is.
import { parseKey } from './playlist-core.js';

const ITUNES = 'https://itunes.apple.com';
const getJSON = async (url) => { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`answered ${r.status}`); return r.json(); };
const norm = (s) => String(s ?? '').toLowerCase().replace(/\(.*?\)|\[.*?\]|\bfeat\.?.*$|\bft\..*$/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const track = (r) => ({ title: r.trackName, artist: r.artistName, album: r.collectionName, genre: r.primaryGenreName, ms: r.trackTimeMillis, itunesId: r.trackId, preview: r.previewUrl ?? '' });

/** The best iTunes match for a song: { title, artist, album, genre, ms, itunesId, preview } or null. */
export async function findSong({ title, artist }, country = 'US') {
  const pick = (results) => {
    const songs = results.filter((r) => r.kind === 'song' || r.wrapperType === 'track');
    const t = norm(title); const a = norm(artist);
    return songs.find((r) => norm(r.trackName) === t && (!a || norm(r.artistName).includes(a) || a.includes(norm(r.artistName))))
      ?? songs.find((r) => norm(r.trackName).startsWith(t) && (!a || norm(r.artistName).includes(a))) ?? (a ? null : songs[0]) ?? null;
  };
  const q = (term) => getJSON(`${ITUNES}/search?${new URLSearchParams({ term, entity: 'song', limit: '25', country })}`).then((d) => d.results ?? []);
  let r = pick(await q(`${title} ${artist}`.trim()));
  // (Some songs only come back searched by their artist: the title is matched here instead.)
  if (!r && artist) r = pick(await q(artist));
  return r ? track(r) : null;
}
/** Songs by iTunes id (from a link). */
export async function lookupSongs(ids, country = 'US') {
  const d = await getJSON(`${ITUNES}/lookup?${new URLSearchParams({ id: ids.join(','), entity: 'song', country })}`);
  return (d.results ?? []).filter((r) => r.wrapperType === 'track').map(track);
}
/** An album's tracks, by its iTunes id, or by name and artist. */
export async function albumTracks({ id, title, artist }, country = 'US') {
  let cid = id;
  if (!cid) {
    const d = await getJSON(`${ITUNES}/search?${new URLSearchParams({ term: `${title} ${artist}`.trim(), entity: 'album', limit: '10', country })}`);
    const a = (d.results ?? []).find((x) => norm(x.collectionName) === norm(title)) ?? d.results?.[0]; cid = a?.collectionId;
  }
  if (!cid) return [];
  const d = await getJSON(`${ITUNES}/lookup?${new URLSearchParams({ id: String(cid), entity: 'song', country })}`);
  return (d.results ?? []).filter((r) => r.wrapperType === 'track').map(track);
}
/** A preview's audio (an ArrayBuffer). */
export async function previewAudio(url) { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`preview answered ${r.status}`); return r.arrayBuffer(); }

/**
 * GetSongBPM's numbers for a song (your key): { bpm, key, mode, dance, acoustic } or null. Their terms ask for a
 * link back to GetSongBPM.com, which Playlist shows wherever these numbers are used.
 */
export async function songBpm({ title, artist }, apiKey) {
  if (!apiKey) return null;
  const base = 'https://api.getsong.co';
  const d = await getJSON(`${base}/search/?${new URLSearchParams({ api_key: apiKey, type: 'both', lookup: `song:${title} artist:${artist}` })}`);
  const list = Array.isArray(d.search) ? d.search : [];
  const hit = list.find((x) => norm(x.title) === norm(title) && (!artist || norm(x.artist?.name).includes(norm(artist)))) ?? list[0];
  if (!hit) return null;
  let s = hit;
  if (s.tempo == null && s.id) { const full = await getJSON(`${base}/song/?${new URLSearchParams({ api_key: apiKey, id: s.id })}`); s = full.song ?? s; }
  const k = parseKey(s.key_of);
  return { bpm: Number(s.tempo) || null, key: k?.key ?? null, mode: k?.mode ?? null, dance: s.danceability != null ? Number(s.danceability) : null, acoustic: s.acousticness != null ? Number(s.acousticness) : null };
}
