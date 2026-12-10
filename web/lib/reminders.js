// Reminders, from the apps themselves (no server): Garage maintenance coming due (and overdue), Law School deadlines
// you add to a school, the Clock timer when it's done, a parking meter (Parking → Where I parked) running out, and plants due for water. Shown as notifications when allowed (Settings → 🔔
// Reminders), else listed on the home screen. They're checked when Command opens or comes back, while it's
// open (a timer the moment it ends), and, on Android with the app installed, now and then in the background.
import { store } from './dom.js';
import { idb } from './idb.js';

export const KEY = 'cc.reminders'; // { on, garage, lawschool, clock, parking, plants, bills, inventory, ahead (days) }
const SHOWN = 'cc.reminders.shown'; // { id: when shown }
export const SCHEDULE = 'reminders.schedule'; // (in IndexedDB, for the service worker: [{ id, at, title, body, url }])
export const SW_SHOWN = 'reminders.swshown'; // (in IndexedDB: the ones it showed, { id: when })
export const DEFAULTS = { on: false, garage: true, lawschool: true, clock: true, parking: true, plants: true, bills: true, inventory: true, ahead: 7 };
export const settings = () => ({ ...DEFAULTS, ...(store.json(KEY, {}) ?? {}) });
export const setSettings = (s) => { store.set(KEY, JSON.stringify({ ...settings(), ...s })); refresh(); };
const DAY = 86400000;
const dayOf = (ms) => new Date(ms).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

/**
 * Every reminder from the apps' data, due or not: [{ id, at (ms: when to show it), title, body, url }]. `get`: reads a
 * key's JSON (localStorage). `garage`: garage-core's scheduleOf (passed in, so this file stays small for the home screen).
 */
export function remindersFrom({ get, now = Date.now(), prefs = settings(), scheduleOf = null, plantReminders = null, billReminders = null, warrantyReminders = null }) {
  const out = []; const ahead = Math.max(0, Number(prefs.ahead) || 0) * DAY;
  if (prefs.garage && scheduleOf) {
    for (const v of get('cc.garage')?.vehicles ?? []) {
      const name = `${v.year} ${v.make} ${v.model}`; const rows = scheduleOf(v, now);
      const over = rows.filter((r) => r.due.status === 'overdue'); const soon = rows.filter((r) => r.due.status === 'soon');
      // (One per vehicle, not one per job; again only when that set of jobs changes (one done, another due).)
      if (over.length || soon.length) {
        const id = `garage:${v.id}:${[...over, ...soon].map((r) => `${r.job.id}.${r.job.last?.at ?? 0}.${r.due.status[0]}`).join(',')}`;
        const names = (l) => l.slice(0, 3).map((r) => r.job.name).join(', ') + (l.length > 3 ? ` +${l.length - 3} more` : '');
        out.push({ id, at: now, title: over.length ? `🚗 ${over.length} overdue: ${name}` : `🚗 Coming up: ${name}`, body: [over.length ? `Overdue: ${names(over)}` : '', soon.length ? `Soon: ${names(soon)}` : ''].filter(Boolean).join(' · '), url: '#/garage' });
      }
      // (Due by date later on: a reminder ahead of it.)
      for (const { job, due } of rows) if (due.status === 'ok' && due.dueAt) out.push({ id: `garage:${v.id}:${job.id}:${job.last?.at ?? 0}:date`, at: due.dueAt - Math.max(ahead, 30 * DAY), title: `🚗 ${job.name} coming up`, body: `${name} · by ${dayOf(due.dueAt)}`, url: '#/garage' });
    }
  }
  if (prefs.lawschool) {
    for (const s of get('cc.lawschool')?.schools ?? []) {
      for (const d of s.deadlines ?? []) {
        const at = Date.parse(`${d.date}T09:00:00`); if (!Number.isFinite(at)) continue;
        if (ahead) out.push({ id: `law:${s.id}:${d.id}:ahead`, at: at - ahead, title: `⚖️ ${d.label}: ${s.name}`, body: `Due ${dayOf(at)} (in ${Math.round(ahead / DAY)} days)`, url: '#/lawschool' });
        out.push({ id: `law:${s.id}:${d.id}:day`, at, title: `⚖️ ${d.label} today: ${s.name}`, body: `Due today, ${dayOf(at)}`, url: '#/lawschool' });
      }
    }
    // (Its key dates too: FAFSA, an LSAT retake.)
    for (const d of get('cc.lawschool')?.keyDates ?? []) {
      const at = Date.parse(`${d.date}T09:00:00`); if (!Number.isFinite(at)) continue;
      if (ahead) out.push({ id: `law:key:${d.id}:${d.date}:ahead`, at: at - ahead, title: `⚖️ ${d.label}`, body: `${dayOf(at)} (in ${Math.round(ahead / DAY)} days)`, url: '#/lawschool' });
      out.push({ id: `law:key:${d.id}:${d.date}:day`, at, title: `⚖️ ${d.label} today`, body: dayOf(at), url: '#/lawschool' });
    }
    // (1L Study: a nudge at the hour you chose, on a day nothing's been studied yet.)
    const st = get('cc.lawschool.study'); const rem = st?.settings?.reminder;
    if (rem?.on) {
      const hour = Math.min(23, Math.max(0, Number(rem.hour) || 19));
      for (let k = 0; k < 2; k++) {
        const d = new Date(now); d.setDate(d.getDate() + k); d.setHours(hour, 0, 0, 0);
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!st.days?.[day]?.xp) out.push({ id: `law:study:${day}`, at: d.getTime(), title: '⚖️ 1L Study', body: 'Today\'s docket is waiting: a few minutes keeps your streak going.', url: '#/lawschool/study' });
      }
    }
  }
  // (Parking: the meter, 10 minutes before it runs out and when it does.)
  if (prefs.parking) {
    const p = get('cc.parking.spot'); const end = Number(p?.meterEnd);
    if (end) {
      const where = p.note ? ` (${String(p.note).slice(0, 40)})` : '';
      if (end - 10 * 60000 > (p.meterSet ?? 0)) out.push({ id: `parking:${end}:soon`, at: end - 10 * 60000, title: '🅿️ Meter ends in 10 minutes', body: `Your parking${where} runs out at ${new Date(end).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`, url: '#/parking' });
      out.push({ id: `parking:${end}:end`, at: end, title: '🅿️ Your meter has run out', body: `Parking${where} ended at ${new Date(end).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`, url: '#/parking' });
    }
  }
  // (Plants: the morning each is due for water.)
  if (prefs.plants && plantReminders) out.push(...plantReminders(get('cc.plants')));
  // (Bills: a few days ahead and on the day; free trials ending. Inventory: warranties ending, a month and a week ahead.)
  if (prefs.bills && billReminders) out.push(...billReminders(get('cc.bills')));
  if (prefs.inventory && warrantyReminders) out.push(...warrantyReminders(get('cc.inventory')));
  if (prefs.clock) { const t = get('cc.clock.timer'); if (t?.end) out.push({ id: `clock:${t.end}`, at: t.end, title: '⏲️ Time\'s up', body: 'Your timer is done.', url: '#/clock' }); }
  if (prefs.clock) { const f = get('cc.focus')?.run; if (f?.end) out.push({ id: `focus:${f.end}`, at: f.end, title: f.phase === 'focus' ? '🎯 Focus session done' : '🎯 Break over', body: f.phase === 'focus' ? 'Time for a break.' : 'Ready to focus again?', url: '#/focus' }); }
  return out.sort((a, b) => a.at - b.at);
}

/** The ones to show now: due, not shown yet (and not from long ago: a week at most). */
export const dueNow = (list, shown, now = Date.now()) => list.filter((r) => r.at <= now && r.at > now - 7 * DAY && !shown[r.id]);

const json = (k) => { try { return JSON.parse(globalThis.localStorage?.getItem(k)); } catch { return null; } };
let timers = []; let banner = null;
/** The ones shown on the home screen (no notifications allowed): their list, and a way to dismiss one. */
export const homeList = () => banner ?? [];
export function dismiss(id) { const shown = store.json(SHOWN, {}) ?? {}; shown[id] = Date.now(); store.set(SHOWN, JSON.stringify(shown)); banner = (banner ?? []).filter((r) => r.id !== id); globalThis.dispatchEvent?.(new Event('cc-reminders')); }

async function show(r) {
  // (The timer ending while you're looking at it: it rings there; no notification too.)
  if (r.id.startsWith('clock:') && document.visibilityState === 'visible' && location.hash.startsWith('#/clock')) return true;
  const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => null);
  if (reg?.showNotification && globalThis.Notification?.permission === 'granted') { await reg.showNotification(r.title, { body: r.body, tag: r.id, data: { url: r.url }, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' }); return true; }
  if (globalThis.Notification?.permission === 'granted') { try { new Notification(r.title, { body: r.body, tag: r.id }); return true; } catch { /* the page can't, on this phone */ } }
  return false;
}

/** Check now: show what's due, keep the rest for later (timers here, and the list for the service worker). */
export async function refresh(now = Date.now()) {
  const prefs = settings(); for (const t of timers) clearTimeout(t); timers = [];
  if (!prefs.on) { banner = []; await idb.set(SCHEDULE, []); globalThis.dispatchEvent?.(new Event('cc-reminders')); return []; }
  const { scheduleOf } = await import('../apps/garage/garage-core.js').catch(() => ({ scheduleOf: null }));
  const { plantReminders } = await import('../apps/plants/plants-core.js').catch(() => ({ plantReminders: null }));
  const { billReminders } = await import('../apps/bills/bills-core.js').catch(() => ({ billReminders: null }));
  const { warrantyReminders } = await import('../apps/inventory/inventory-core.js').catch(() => ({ warrantyReminders: null }));
  const list = remindersFrom({ get: json, now, prefs, scheduleOf, plantReminders, billReminders, warrantyReminders });
  const shown = store.json(SHOWN, {}) ?? {};
  // (Ones the service worker showed in the background: not again.)
  for (const [k, at] of Object.entries((await idb.get(SW_SHOWN)) ?? {})) shown[k] ??= at;
  const due = dueNow(list, shown, now); const notShown = [];
  for (const r of due) { if (await show(r)) shown[r.id] = now; else notShown.push(r); }
  // (Forget ones from long ago, so the list stays small.)
  for (const [k, at] of Object.entries(shown)) if (at < now - 60 * DAY) delete shown[k];
  store.set(SHOWN, JSON.stringify(shown));
  banner = notShown; globalThis.dispatchEvent?.(new Event('cc-reminders'));
  // (Later ones today: while the app's open, right on time.)
  for (const r of list) if (r.at > now && r.at - now < DAY) timers.push(setTimeout(() => refresh(), r.at - now + 250));
  await idb.set(SCHEDULE, list.filter((r) => r.at > now - DAY && !shown[r.id]));
  return due;
}

/** Turn reminders on: asks for notifications (they're listed on the home screen if not allowed). → 'granted' | 'denied' | 'default' | 'unsupported'. */
export async function turnOn() {
  let perm = globalThis.Notification ? Notification.permission : 'unsupported';
  if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch { /* old Safari */ } }
  setSettings({ on: true });
  // (In the background now and then, where the phone allows it: Android, the app installed.)
  try { const reg = await navigator.serviceWorker?.ready; await reg?.periodicSync?.register('cc-reminders', { minInterval: 12 * 60 * 60 * 1000 }); } catch { /* not here */ }
  return perm;
}
export async function turnOff() { setSettings({ on: false }); try { const reg = await navigator.serviceWorker?.ready; await reg?.periodicSync?.unregister('cc-reminders'); } catch { /* none */ } }

/** Start: check on opening, on coming back, and whenever an app says its data changed. */
export function startReminders() {
  refresh().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh().catch(() => {}); });
  globalThis.addEventListener('cc-reminders-changed', () => refresh().catch(() => {}));
}
/** For an app to say its data changed (a timer started, a deadline added, a job done). */
export const remindersChanged = () => globalThis.dispatchEvent?.(new Event('cc-reminders-changed'));
