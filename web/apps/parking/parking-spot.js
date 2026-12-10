// Parking → 🚗 Where I parked: one tap keeps where the car is (your location, from the phone, with how close it
// is), a note (level, row, space), a photo of the spot, and a meter: choose how long, and a reminder comes 10
// minutes before it runs out and when it does (lib/reminders.js, when reminders are on). Walk back gives directions
// to the car. All on this phone (works offline); nothing is sent anywhere.

import { el, fill, store } from '../../lib/dom.js';
import { idb } from '../../lib/idb.js';
import { remindersChanged, settings as reminderSettings } from '../../lib/reminders.js';

export const SPOT_KEY = 'cc.parking.spot';
const PHOTO_KEY = 'cc.parking.photo';

/** How long ago, said simply: "just now", "25 min", "2 h 5 min", "1 day". */
export function agoText(ms) {
  const m = Math.max(0, Math.round(ms / 60000)); if (m < 1) return 'just now';
  if (m < 60) return `${m} min`; const h = Math.floor(m / 60); if (h < 24) return `${h} h${m % 60 ? ` ${m % 60} min` : ''}`;
  const d = Math.floor(h / 24); return `${d} day${d === 1 ? '' : 's'}`;
}
/** The meter now: { left (ms, 0 when out), out, soon (under 10 minutes), text }; null with none set. */
export function meterState(spot, now = Date.now()) {
  const end = Number(spot?.meterEnd); if (!end) return null;
  const left = Math.max(0, end - now); const out = left <= 0; const soon = !out && left <= 10 * 60000;
  const at = new Date(end).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return { left, out, soon, text: out ? `Ran out at ${at}` : `${agoText(left)} left · ends ${at}` };
}
/** Directions on foot back to the car. */
export const walkLinks = (s) => [
  { label: '🧭 Walk back', url: `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=walking` },
  { label: 'Apple Maps', url: `https://maps.apple.com/?daddr=${s.lat},${s.lon}&dirflg=w` },
];

/** The card, at the top of Parking. → { node, stop }. */
export function spotCard() {
  const card = el('section', { class: 'card park-spot-card', 'aria-label': 'Where I parked' });
  let timer = 0; let photoUrl = '';
  const read = () => store.json(SPOT_KEY, null);
  const write = (s) => { if (s) store.set(SPOT_KEY, JSON.stringify(s)); else { try { localStorage.removeItem(SPOT_KEY); } catch { /* fine */ } } remindersChanged(); };
  const say = (t, bad = false) => { const n = card.querySelector('.park-spot-msg'); if (n) { n.textContent = t; n.classList.toggle('warn-text', bad); } };

  function here(update = null) {
    if (!navigator.geolocation) { save({ lat: null, lon: null, acc: null }, update).then(() => say('Location isn\'t available here: kept without it. Add a note or a photo.', true)); return; }
    say('Finding where you are…');
    navigator.geolocation.getCurrentPosition(
      (pos) => save({ lat: Math.round(pos.coords.latitude * 1e6) / 1e6, lon: Math.round(pos.coords.longitude * 1e6) / 1e6, acc: Math.round(pos.coords.accuracy || 0) }, update),
      async () => { await save({ lat: null, lon: null, acc: null }, update); say('Location wasn\'t allowed: kept without it. Add a note or a photo.', true); },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }
  // (The card redrawn first, then what's said: a redraw would clear it.)
  async function save(pos, update) {
    const s = update ? { ...read(), ...pos } : { ...pos, at: Date.now(), note: '', meterEnd: 0 };
    write(s); await draw(); if (pos.lat != null) say(update ? 'Location updated.' : 'Parked here: kept on this phone.');
  }
  async function setMeter(min) {
    const s = read(); if (!s) return;
    write({ ...s, meterEnd: min ? Date.now() + min * 60000 : 0, meterSet: Date.now() }); await draw();
    if (min && !reminderSettings().on) say('Turn on reminders (Settings → 🔔 Reminders) to be told before it runs out.');
  }
  async function draw() {
    clearTimeout(timer); const s = read();
    if (!s) {
      fill(card, el('h3', { text: '🚗 Where I parked' }), el('p', { class: 'small muted', text: 'Keep where you left the car, with a note, a photo and a meter reminder.' }),
        el('button', { type: 'button', class: 'btn primary', text: '📍 I parked here', onclick: () => here() }), el('p', { class: 'small park-spot-msg', 'aria-live': 'polite' }));
      return;
    }
    const m = meterState(s);
    const note = el('input', { type: 'text', class: 'park-spot-note', maxlength: '80', value: s.note ?? '', 'aria-label': 'Where exactly (level, row, space)', placeholder: 'Level, row, space…' });
    note.addEventListener('change', () => { write({ ...read(), note: note.value.trim() }); });
    const file = el('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'park-spot-file', 'aria-label': 'A photo of the spot' });
    file.addEventListener('change', async () => {
      const f = file.files?.[0]; file.value = ''; if (!f) return;
      let blob = f; try { const bmp = await createImageBitmap(f); const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); blob = await new Promise((ok) => c.toBlob((b) => ok(b ?? f), 'image/jpeg', 0.85)); } catch { /* as it is */ }
      await idb.set(PHOTO_KEY, { buf: await blob.arrayBuffer(), type: blob.type || 'image/jpeg', at: Date.now() }); draw();
    });
    const ph = await idb.get(PHOTO_KEY).catch(() => null);
    if (photoUrl) URL.revokeObjectURL(photoUrl); photoUrl = ph?.buf ? URL.createObjectURL(new Blob([ph.buf], { type: ph.type })) : '';
    const custom = el('input', { type: 'number', min: '1', max: '1440', inputmode: 'numeric', class: 'park-spot-min', 'aria-label': 'Meter minutes', placeholder: 'min' });
    custom.addEventListener('change', () => { const v = Math.round(Number(custom.value)); if (v > 0 && v <= 1440) setMeter(v); });
    fill(card,
      el('div', { class: 'park-spot-head' }, el('h3', { text: '🚗 Where I parked' }), el('span', { class: 'small muted', text: `${agoText(Date.now() - s.at)}${s.at && Date.now() - s.at > 60000 ? ' ago' : ''}` })),
      s.lat != null ? el('p', { class: 'small muted', text: `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}${s.acc ? ` · within about ${Math.round(s.acc * 3.28084)} ft` : ''}` }) : el('p', { class: 'small warn-text', text: 'No location kept: the note and photo will have to do.' }),
      note,
      photoUrl ? el('img', { class: 'park-spot-photo', src: photoUrl, alt: 'Your photo of the spot' }) : null,
      el('div', { class: 'park-links' },
        el('label', { class: 'btn small-btn park-spot-photo-btn' }, photoUrl ? '📷 New photo' : '📷 Add a photo', file),
        photoUrl ? el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Remove photo', onclick: async () => { await idb.del(PHOTO_KEY); draw(); } }) : null,
        el('button', { type: 'button', class: 'btn small-btn ghost', text: '📍 Update location', onclick: () => here(true) })),
      el('div', { class: `park-meter${m?.soon ? ' soon' : ''}${m?.out ? ' out' : ''}`, role: 'group', 'aria-label': 'Meter' },
        el('strong', { text: '⏱ Meter' }),
        m ? el('span', { class: 'park-meter-left', 'aria-live': 'polite', text: m.text }) : el('span', { class: 'small muted', text: 'None set' }),
        el('div', { class: 'chips' }, [[30, '30 min'], [60, '1 h'], [120, '2 h'], [180, '3 h']].map(([v, t]) => el('button', { type: 'button', class: 'chip', text: t, onclick: () => setMeter(v) })), custom,
          m ? el('button', { type: 'button', class: 'chip', text: '✕ No meter', onclick: () => setMeter(0) }) : null)),
      s.lat != null ? el('div', { class: 'park-links' }, walkLinks(s).map((l) => el('a', { class: `btn small-btn${l.label.startsWith('🧭') ? ' primary' : ''}`, href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label }))) : null,
      el('button', { type: 'button', class: 'linkish small park-spot-clear', text: 'I\'ve left: forget this spot', onclick: async () => { write(null); await idb.del(PHOTO_KEY).catch(() => {}); draw(); } }),
      el('p', { class: 'small park-spot-msg', 'aria-live': 'polite' }));
    if (m && !m.out) timer = setTimeout(draw, Math.min(30000, m.left + 500));
  }
  draw();
  return { node: card, stop: () => { clearTimeout(timer); if (photoUrl) URL.revokeObjectURL(photoUrl); } };
}
