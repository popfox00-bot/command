// Red badges on app icons, like the iPhone's: how many things need you in each app, from what it keeps on this phone
// (nothing fetched): Bills late or due today, Plants to water today, Garage jobs overdue, Inventory warranties ending
// within 30 days, Law School deadlines within a week. A folder's badge adds up its
// apps'. Settings → Edit Home Screen → Badges turns them off.
import { store } from './dom.js';
import { idb } from './idb.js';

export const OFF_KEY = 'cc.home.badges.off';
export const badgesOn = () => store.get(OFF_KEY) !== '1';
const DAY = 86400000;

/** The counts: Map(app id → n), only those above 0. Each app's own rules (its -core.js) do the counting. */
export async function countBadges(now = Date.now(), get = (k) => store.json(k, null)) {
  const out = new Map(); const put = (id, n) => { if (n > 0) out.set(id, n); };
  const safe = async (fn) => { try { await fn(); } catch { /* that app's data not there, or older */ } };
  await Promise.all([
    safe(async () => { const b = get('cc.bills'); if (!b?.bills?.length) return; const { status } = await import('../apps/bills/bills-core.js'); put('bills', b.bills.filter((x) => ['late', 'today'].includes(status(x, now).kind) && !x.autopay).length); }),
    safe(async () => { const p = get('cc.plants'); if (!p?.plants?.length) return; const { dueText } = await import('../apps/plants/plants-core.js'); put('plants', p.plants.filter((x) => ['over', 'today'].includes(dueText(x, now).kind)).length); }),
    safe(async () => { const g = get('cc.garage'); if (!g?.vehicles?.length) return; const { scheduleOf } = await import('../apps/garage/garage-core.js'); put('garage', g.vehicles.reduce((s, v) => s + scheduleOf(v, now).filter((r) => r.due.status === 'overdue').length, 0)); }),
    safe(async () => { const i = get('cc.inventory'); if (!i?.items?.length) return; const { warrantyOf } = await import('../apps/inventory/inventory-core.js'); put('inventory', i.items.filter((x) => warrantyOf(x, now).kind === 'ending').length); }),
    safe(async () => { const l = get('cc.lawschool'); put('lawschool', (l?.schools ?? []).reduce((s, sc) => s + (sc.deadlines ?? []).filter((d) => { const t = Date.parse(`${d.date}T23:59:00`); return t >= now && t - now <= 7 * DAY; }).length, 0)); }),
  ]);
  return out;
}
/** A badge's text: "3", "99+". */
export const badgeText = (n) => (n > 99 ? '99+' : String(n));
