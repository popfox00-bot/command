// The Live Activity strip's rules, apart from the screen: what's going on right now, from what the apps keep on this
// phone: the Clock timer counting down (or paused), the stopwatch running, a parking meter, your team's game live.

const pad = (n) => String(n).padStart(2, '0');
/** "4:05", "1:02:09". */
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor(s / 60) % 60; return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`; };
/**
 * What's live: [{ id, app, icon, label, value, hash, urgent }]. `get(key)`: a stored JSON value; `games`: today's
 * games of your teams ([{ game, live }]) from Sports.
 */
export function activities(get, now = Date.now(), games = []) {
  const out = [];
  const t = get('cc.clock.timer');
  if (t?.end && t.end > now) out.push({ id: 'timer', app: 'clock', icon: 'timer', label: 'Timer', value: clock(t.end - now), hash: '#/clock', urgent: t.end - now < 60000, tab: 'timer' });
  else if (t?.left > 0) out.push({ id: 'timer', app: 'clock', icon: 'timer', label: 'Timer paused', value: clock(t.left), hash: '#/clock', tab: 'timer' });
  const sw = get('cc.clock.stopwatch'); if (sw?.start) out.push({ id: 'stopwatch', app: 'clock', icon: 'clock', label: 'Stopwatch', value: clock((sw.before ?? 0) + now - sw.start), hash: '#/clock', tab: 'stopwatch' });
  const f = get('cc.focus')?.run; const fl = f ? (f.end ? f.end - now : f.left ?? 0) : 0;
  if (f && fl > 0) { const task = (get('cc.focus')?.tasks ?? []).find((x) => x.id === f.task)?.name; out.push({ id: 'focus', app: 'focus', icon: 'target', label: f.phase === 'focus' ? `${f.end ? '' : 'Paused · '}${task || 'Focus'}` : `${f.end ? '' : 'Paused · '}Break`, value: clock(fl), hash: '#/focus', urgent: false }); }
  const p = get('cc.parking.spot'); const end = Number(p?.meterEnd);
  if (end && end > now) out.push({ id: 'meter', app: 'parking', icon: 'square-parking', label: 'Meter', value: clock(end - now), hash: '#/parking', urgent: end - now < 10 * 60000 });
  for (const { game, live } of games) if (live) {
    const s = (x) => `${x?.abbr || x?.short || ''} ${x?.score ?? ''}`.trim();
    out.push({ id: `game:${game.id}`, app: 'sports', icon: 'trophy', label: `${s(game.away)} – ${s(game.home)}`, value: game.detail || 'Live', hash: `#/updates/sports/${encodeURIComponent(game.id)}`, urgent: false });
  }
  return out;
}
