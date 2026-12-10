// Home screen widgets, like the iPhone's, apart from the screen: small cards with what matters now from your apps
// (bills due, plants to water, tonight's meal, today's focus, the month's spending, the car's next service), each
// shown only when it has something to say and not switched off (Settings → Edit Home Screen). Read from what the
// apps keep on this phone; nothing fetched.
import { status, upcoming } from '../apps/bills/bills-core.js';
import { dueText } from '../apps/plants/plants-core.js';
import { nextMeal, loadMeals } from '../apps/meals/meals-core.js';
import { minutesOn, streak, loadFocus, fmtMin, leftOf, dayKey } from '../apps/focus/focus-core.js';
import { scheduleOf, nameOf } from '../apps/garage/garage-core.js';
import { monthSummary, monthOf, money, emptyBudget } from '../apps/budget/budget-core.js';

export const KEY = 'cc.home.widgets';
/** The widgets there are: [id, name]. */
export const WIDGETS = [['bills', 'Bills due'], ['plants', 'Plants to water'], ['meals', 'Tonight\'s meal'], ['focus', 'Focus today'], ['budget', 'This month\'s spending'], ['garage', 'Car service']];
const shortDay = (k) => new Date(`${k}T12:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

/**
 * The widgets to show now: [{ id, app, title, value, lines: [text], hash, tone }] (tone: 'alert' | 'ok' | ''), in
 * WIDGETS' order, without those switched off (`off`: ids).
 */
export function widgets(get, now = Date.now(), off = []) {
  const out = []; const safe = (fn) => { try { const w = fn(); if (w) out.push(w); } catch { /* that app's data older or missing */ } };
  const skip = new Set(off);
  if (!skip.has('bills')) safe(() => {
    const b = get('cc.bills')?.bills ?? []; if (!b.length) return null;
    const late = b.filter((x) => status(x, now).kind === 'late' && !x.autopay); const up = upcoming(b, now, 7).filter((u) => !u.bill.autopay);
    const list = [...late.map((x) => ({ name: x.name, when: 'late', amount: x.amount })), ...up.filter((u) => !late.includes(u.bill)).map((u) => ({ name: u.bill.name, when: shortDay(u.due), amount: u.amount }))];
    if (!list.length) return null;
    return { id: 'bills', app: 'bills', title: 'Bills', value: late.length ? `${late.length} late` : `${list.length} this week`, lines: list.slice(0, 2).map((x) => `${x.name} · ${money(x.amount)} · ${x.when}`), hash: '#/bills', tone: late.length ? 'alert' : '' };
  });
  if (!skip.has('plants')) safe(() => {
    const p = get('cc.plants')?.plants ?? []; const due = p.filter((x) => ['over', 'today'].includes(dueText(x, now).kind)); if (!due.length) return null;
    return { id: 'plants', app: 'plants', title: 'Plants', value: `${due.length} to water`, lines: due.slice(0, 2).map((x) => `${x.name} · ${dueText(x, now).text}`), hash: '#/plants', tone: due.some((x) => dueText(x, now).kind === 'over') ? 'alert' : '' };
  });
  if (!skip.has('meals')) safe(() => {
    const raw = get('cc.meals'); if (!raw) return null; const m = nextMeal(loadMeals(raw), get('cc.recipes')?.recipes ?? [], now); if (!m) return null;
    return { id: 'meals', app: 'meals', title: m.meal === 'dinner' ? 'Tonight' : m.meal === 'lunch' ? 'Lunch' : 'Breakfast', value: m.name, lines: [], hash: '#/meals', tone: '' };
  });
  if (!skip.has('focus')) safe(() => {
    const raw = get('cc.focus'); if (!raw) return null; const f = loadFocus(raw); const min = minutesOn(f.log, dayKey(now)); const run = f.run && leftOf(f.run, now) > 0;
    if (!min && !run) return null; const st = streak(f.log, now);
    return { id: 'focus', app: 'focus', title: 'Focus', value: run ? (f.run.phase === 'focus' ? 'Focusing now' : 'On a break') : fmtMin(min), lines: [run && min ? `${fmtMin(min)} today` : '', st > 1 ? `${st}-day streak` : ''].filter(Boolean), hash: '#/focus', tone: 'ok' };
  });
  if (!skip.has('budget')) safe(() => {
    const raw = get('cc.budget'); if (!raw) return null; const b = { ...emptyBudget(), ...raw }; const s = monthSummary(b, monthOf(now), get('cc.garage'), get('cc.bills'));
    if (!s.entries.length) return null; const over = s.byCat.filter((c) => c.over);
    return { id: 'budget', app: 'budget', title: 'This month', value: `${money(s.spent)} spent`, lines: [s.limit ? `${money(Math.max(0, s.left))} left of ${money(s.limit)}` : '', over.length ? `Over in ${over.map((c) => c.name).join(', ')}` : ''].filter(Boolean), hash: '#/budget', tone: over.length || s.left < 0 ? 'alert' : '' };
  });
  if (!skip.has('garage')) safe(() => {
    const g = get('cc.garage'); if (!g?.vehicles?.length) return null;
    const rows = g.vehicles.flatMap((v) => scheduleOf(v, now).filter((r) => r.due.status === 'overdue' || r.due.status === 'soon').map((r) => ({ v, r }))); if (!rows.length) return null;
    const over = rows.filter((x) => x.r.due.status === 'overdue').length;
    return { id: 'garage', app: 'garage', title: 'Car', value: over ? `${over} overdue` : `${rows.length} due soon`, lines: rows.slice(0, 2).map(({ v, r }) => `${r.job.name}${g.vehicles.length > 1 ? ` · ${nameOf(v)}` : ''}`), hash: '#/garage', tone: over ? 'alert' : '' };
  });
  return out;
}
