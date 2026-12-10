// Bills (Productivity): your bills and subscriptions, each with how often it repeats, when it's due next, and
// autopay. Coming up in the next 30 days (late ones first) with ✓ Paid; what they all come to a month and a year,
// subscriptions apart; free trials ending; each one's payment history. Payments count in Budget (under each one's
// category) when Budget's switch is on. Reminders (Settings → 🔔): a few days ahead and on the day. Kept on this
// phone. bills-core.js has the rules.
import { takeIntent } from '../../lib/intents.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { remindersChanged } from '../../lib/reminders.js';
import { record } from '../../lib/activity-mod.js';
import { DEFAULT_CATS, money } from '../budget/budget-core.js';
import { FREQS, freqName, STARTERS, newBill, perMonth, perYear, totals, status, pay, catchUp, upcoming, dayKey, round2, nextDue } from './bills-core.js';

css(new URL('./bills.css', import.meta.url));
export const KEY = 'cc.bills';
const DAY = 86400000;
const shortDate = (k) => new Date(`${k}T12:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

export function mount(host) {
  const data = { bills: [], removed: [], ...(store.json(KEY, null) ?? {}) };
  const save = () => { store.set(KEY, JSON.stringify(data)); remindersChanged(); };
  const cats = () => (store.json('cc.budget', null)?.cats ?? DEFAULT_CATS);
  const catOf = (id) => cats().find((c) => c.id === id) ?? { id, name: 'Bills', icon: '💡' };
  // (Autopay ones whose day came while the app was closed: paid on their due date.)
  if (catchUp(data.bills)) save();
  let view = { name: 'home' }; let msg = ''; let filter = 'all';
  // (From a home-screen shortcut or Spotlight: adding one, or one's page.)
  { const it = takeIntent('bills'); if (it?.action === 'add') view = { name: 'add' }; else if (it?.action === 'open' && data.bills.some((b) => b.id === it.id)) view = { name: 'bill', id: it.id }; }
  const root = el('div', { class: 'bl' }); host.append(root);
  const go = (v) => { view = v; msg = ''; draw(); window.scrollTo?.(0, 0); };
  const paid = (b, amount) => { pay(b, { amount }); save(); record('bills:paid'); msg = `✓ ${b.name} paid${b.active ? `: next due ${shortDate(b.due)}` : ''}.`; draw(); };

  function homeView() {
    const t = totals(data.bills); const up = upcoming(data.bills, Date.now(), 30); const late = data.bills.filter((b) => status(b).kind === 'late');
    const due30 = round2(up.reduce((s, x) => s + x.amount, 0));
    const shown = data.bills.filter((b) => filter === 'all' || (filter === 'sub' ? b.kind === 'sub' : filter === 'bill' ? b.kind !== 'sub' : !b.active))
      .sort((a, b) => (a.active === b.active ? 0 : a.active ? -1 : 1) || a.due.localeCompare(b.due));
    const trials = data.bills.filter((b) => b.active && b.trial && b.trial >= dayKey());
    return [
      el('section', { class: 'card bl-sum', 'aria-label': 'What they come to' },
        el('div', { class: 'bl-tiles' },
          el('div', { class: 'bl-tile' }, el('span', { class: 'small muted', text: 'A month' }), el('strong', { text: money(t.month) })),
          el('div', { class: 'bl-tile' }, el('span', { class: 'small muted', text: 'A year' }), el('strong', { text: money(t.year) })),
          el('div', { class: 'bl-tile' }, el('span', { class: 'small muted', text: 'Next 30 days' }), el('strong', { text: money(due30) }))),
        t.month ? el('div', { class: 'bl-split', 'aria-label': `Bills ${money(t.billsMonth)} and subscriptions ${money(t.subsMonth)} a month` },
          el('span', { class: 'bl-split-bills', style: { flexGrow: String(t.billsMonth || 0.0001) } }), el('span', { class: 'bl-split-subs', style: { flexGrow: String(t.subsMonth || 0.0001) } })) : null,
        t.month ? el('p', { class: 'small muted', text: `Bills ${money(t.billsMonth)} · Subscriptions ${money(t.subsMonth)} a month (${money(round2(t.subsMonth * 12))} a year)` }) : null,
        msg ? el('p', { class: 'small bl-msg', role: 'status', text: msg }) : null),
      late.length ? el('p', { class: 'bl-alert', role: 'alert', text: `⚠️ ${late.length} late: ${late.map((b) => b.name).join(', ')}` }) : null,
      trials.length ? el('section', { class: 'card bl-trials', 'aria-label': 'Free trials' }, el('h3', { text: '⏳ Free trials ending' }), trials.map((b) => el('p', { class: 'small' }, el('strong', { text: b.name }), ` ends ${shortDate(b.trial)}: then ${money(b.amount)} ${freqName(b.freq).toLowerCase()}`))) : null,
      el('section', { class: 'card', 'aria-label': 'Coming up' }, el('h2', { text: 'Coming up' }),
        up.length || late.length ? el('ul', { class: 'bl-up' }, [...late.filter((b) => !up.some((u) => u.bill === b)).map((b) => ({ bill: b, due: b.due, amount: b.amount })), ...up].map((u, i, all) => {
          const first = all.findIndex((x) => x.bill === u.bill) === i; const s = first ? status(u.bill) : { kind: 'later', text: `In ${Math.round((new Date(`${u.due}T12:00`) - new Date(`${dayKey()}T12:00`)) / DAY)} days` };
          return el('li', { class: `bl-row ${s.kind}` },
            el('button', { type: 'button', class: 'bl-open', 'aria-label': `${u.bill.name}: its page`, onclick: () => go({ name: 'bill', id: u.bill.id }) },
              el('span', { class: 'bl-icon', 'aria-hidden': 'true', text: u.bill.icon }), el('span', { class: 'bl-text' }, el('strong', { text: u.bill.name }), el('span', { class: `small bl-due ${s.kind}`, text: `${shortDate(u.due)} · ${s.text}` })), el('span', { class: 'bl-amt', text: money(u.amount) })),
            first && !u.bill.autopay ? el('button', { type: 'button', class: `btn small-btn${['late', 'today'].includes(s.kind) ? ' primary' : ''}`, 'aria-label': `Paid ${u.bill.name}`, text: '✓ Paid', onclick: () => paid(u.bill) }) : u.bill.autopay && first ? el('span', { class: 'small muted bl-auto', text: '🔄 Auto' }) : el('span'));
        })) : el('p', { class: 'small muted', text: data.bills.length ? 'Nothing due in the next 30 days.' : 'Add your bills and subscriptions to see what\'s coming up.' })),
      el('section', { class: 'card', 'aria-label': 'All bills' },
        el('div', { class: 'card-head' }, el('h2', { text: 'All' }), el('button', { type: 'button', class: 'btn primary small-btn', text: '＋ Add', onclick: () => go({ name: 'add' }) })),
        el('div', { class: 'segmented bl-filter', role: 'tablist' }, [['all', 'All'], ['bill', 'Bills'], ['sub', 'Subscriptions'], ['off', 'Stopped']].map(([id, label]) => el('button', { type: 'button', role: 'tab', class: `seg${filter === id ? ' active' : ''}`, 'aria-selected': String(filter === id), text: label, onclick: () => { filter = id; draw(); } }))),
        shown.length ? el('ul', { class: 'bl-all' }, shown.map((b) => { const s = status(b); return el('li', { class: b.active ? '' : 'off' }, el('button', { type: 'button', class: 'bl-open', 'aria-label': `${b.name}: its page`, onclick: () => go({ name: 'bill', id: b.id }) },
          el('span', { class: 'bl-icon', 'aria-hidden': 'true', text: b.icon }), el('span', { class: 'bl-text' }, el('strong', { text: b.name }), el('span', { class: 'small muted', text: `${money(b.amount)} ${freqName(b.freq).toLowerCase()} · ${catOf(b.cat).icon} ${catOf(b.cat).name}${b.autopay ? ' · 🔄 autopay' : ''}` })),
          el('span', { class: 'bl-amt' }, el('span', { text: b.freq === 'once' ? money(b.amount) : `${money(perMonth(b))}/mo` }), el('small', { class: `bl-due ${s.kind}`, text: s.text })))); }))
          : el('p', { class: 'small muted', text: 'None here.' })),
      t.byCat.size ? el('section', { class: 'card', 'aria-label': 'By category' }, el('h3', { text: 'A month, by category' }),
        el('ul', { class: 'bl-cats' }, [...t.byCat].sort((a, b) => b[1] - a[1]).map(([c, v]) => el('li', {}, el('span', { text: `${catOf(c).icon} ${catOf(c).name}` }), el('span', { class: 'bl-catbar' }, el('span', { style: { width: `${Math.round((v / t.month) * 100)}%` } })), el('strong', { text: money(v) }))))) : null,
    ];
  }

  function form(b, fresh) {
    const field = (label, input) => el('label', { class: 'field' }, el('span', { text: label }), input);
    const name = el('input', { type: 'text', maxlength: '40', value: b.name, 'aria-label': 'Name' });
    const icon = el('input', { type: 'text', maxlength: '4', value: b.icon, class: 'bl-iconin', 'aria-label': 'Icon' });
    const amount = el('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', value: b.amount ? String(b.amount) : '', placeholder: '0.00', 'aria-label': 'Amount' });
    const freq = el('select', { 'aria-label': 'How often' }, FREQS.map(([id, label]) => el('option', { value: id, selected: b.freq === id }, label)));
    const due = el('input', { type: 'date', value: b.due, 'aria-label': 'Next due' });
    const kind = el('select', { 'aria-label': 'Kind' }, [['bill', 'Bill'], ['sub', 'Subscription']].map(([id, label]) => el('option', { value: id, selected: b.kind === id }, label)));
    const cat = el('select', { 'aria-label': 'Budget category' }, cats().map((c) => el('option', { value: c.id, selected: b.cat === c.id }, `${c.icon} ${c.name}`)));
    const autopay = el('input', { type: 'checkbox', checked: b.autopay, 'aria-label': 'Autopay' });
    const remind = el('select', { 'aria-label': 'Remind me' }, [[0, 'No reminder ahead'], [1, '1 day before'], [3, '3 days before'], [7, 'A week before']].map(([v, l]) => el('option', { value: String(v), selected: Number(b.remind) === v }, l)));
    const trial = el('input', { type: 'date', value: b.trial || '', 'aria-label': 'Free trial ends' });
    const note = el('textarea', { rows: 2, maxlength: '300', 'aria-label': 'Note', placeholder: 'Account number, how to cancel…' }, b.note || '');
    // (A vehicle's bill (insurance, a loan, registration): counted in Garage's cost of owning it.)
    const cars = store.json('cc.garage', null)?.vehicles ?? [];
    const vehicle = cars.length ? el('select', { 'aria-label': 'For a vehicle' }, el('option', { value: '', text: 'No vehicle' }), cars.map((v) => el('option', { value: v.id, selected: b.vehicle === v.id, text: [v.year, v.make, v.model].filter(Boolean).join(' ') }))) : null;
    const keep = () => {
      const nm = name.value.trim(); if (!nm) { name.focus(); return; } if (!due.value) { due.focus(); return; }
      Object.assign(b, { name: nm, icon: icon.value.trim() || '🧾', amount: round2(Math.max(0, Number(amount.value) || 0)), freq: freq.value, kind: kind.value, cat: cat.value, autopay: autopay.checked, remind: Number(remind.value), trial: trial.value, note: note.value.trim(), vehicle: vehicle?.value || '', edited: Date.now() });
      if (b.due !== due.value) { b.due = due.value; b.day = new Date(`${due.value}T12:00`).getDate(); }
      if (fresh) data.bills.push(b); catchUp([b]); save(); msg = fresh ? `Added ${b.name}.` : 'Saved.'; view = fresh ? { name: 'home' } : { name: 'bill', id: b.id }; draw();
    };
    return el('section', { class: 'card bl-form', 'aria-label': fresh ? 'New bill' : 'Edit bill' },
      el('div', { class: 'bl-namerow' }, field('Icon', icon), field('Name', name)),
      el('div', { class: 'bl-two' }, field('Amount ($)', amount), field('How often', freq)),
      el('div', { class: 'bl-two' }, field(b.freq === 'once' ? 'Due' : 'Next due', due), field('Kind', kind)),
      field('Budget category', cat),
      vehicle ? field('For a vehicle (counted in Garage)', vehicle) : null,
      el('label', { class: 'bl-check' }, autopay, ' 🔄 Autopay (marked paid by itself on the day)'),
      el('div', { class: 'bl-two' }, field('Remind me', remind), field('Free trial ends (optional)', trial)),
      field('Note', note),
      el('div', { class: 'row wrap' }, el('button', { type: 'button', class: 'btn primary', text: fresh ? 'Add' : 'Save', onclick: keep }), el('button', { type: 'button', class: 'btn ghost', text: 'Cancel', onclick: () => go(fresh ? { name: 'add' } : { name: 'bill', id: b.id }) })));
  }

  function addView() {
    const have = new Set(data.bills.map((b) => b.name.toLowerCase()));
    return [el('section', { class: 'card', 'aria-label': 'Add' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Bills', onclick: () => go({ name: 'home' }) }),
      el('h2', { text: 'Add a bill or subscription' }),
      el('button', { type: 'button', class: 'btn primary', text: '✎ Your own', onclick: () => go({ name: 'new', bill: newBill() }) }),
      el('h3', { text: 'Or start from' }),
      el('div', { class: 'bl-starters' }, STARTERS.filter((s) => !have.has(s.name.toLowerCase())).map((s) => el('button', { type: 'button', class: 'bl-starter', onclick: () => go({ name: 'new', bill: newBill({ ...s, cat: s.kind === 'sub' ? (cats().some((c) => c.id === 'fun') ? 'fun' : 'bills') : 'bills' }) }) }, el('span', { 'aria-hidden': 'true', text: s.icon }), el('span', { text: s.name })))))];
  }

  function billView(b) {
    const s = status(b); const amt = el('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', value: String(b.amount), class: 'bl-payamt', 'aria-label': 'Amount paid' });
    const spent12 = round2(b.paid.filter((p) => p.at > Date.now() - 365 * DAY).reduce((x, p) => x + p.amount, 0));
    return [el('section', { class: 'card bl-page', 'aria-label': 'Bill' },
      el('button', { type: 'button', class: 'linkish', text: '‹ Bills', onclick: () => go({ name: 'home' }) }),
      el('div', { class: 'bl-head' }, el('span', { class: 'bl-bigicon', 'aria-hidden': 'true', text: b.icon }), el('div', {}, el('h2', { text: b.name }), el('p', { class: 'small muted', text: `${b.kind === 'sub' ? 'Subscription' : 'Bill'} · ${money(b.amount)} ${freqName(b.freq).toLowerCase()} · ${catOf(b.cat).icon} ${catOf(b.cat).name}` }))),
      el('p', { class: `bl-status ${s.kind}`, text: b.active ? `${shortDate(b.due)} · ${s.text}${b.autopay ? ' · 🔄 autopay' : ''}` : s.text }),
      msg ? el('p', { class: 'small bl-msg', role: 'status', text: msg }) : null,
      b.active ? el('div', { class: 'bl-payrow' }, el('label', { class: 'small' }, '$ ', amt), el('button', { type: 'button', class: 'btn primary', text: '✓ Paid', onclick: () => paid(b, amt.value) }),
        el('button', { type: 'button', class: 'btn ghost small-btn', text: 'Skip this one', onclick: () => { b.paid = [{ at: Date.now(), amount: 0, due: b.due, skipped: true }, ...b.paid].slice(0, 120); const nx = nextDue(b.due, b.freq, b.day); if (nx) { b.due = nx; msg = `Skipped: next due ${shortDate(b.due)}.`; } else b.active = false; b.edited = Date.now(); save(); draw(); } })) : null,
      el('div', { class: 'bl-tiles' },
        el('div', { class: 'bl-tile' }, el('span', { class: 'small muted', text: 'A month' }), el('strong', { text: money(perMonth(b)) })),
        el('div', { class: 'bl-tile' }, el('span', { class: 'small muted', text: 'A year' }), el('strong', { text: money(perYear(b)) })),
        el('div', { class: 'bl-tile' }, el('span', { class: 'small muted', text: 'Paid, 12 months' }), el('strong', { text: money(spent12) }))),
      b.note ? el('p', { class: 'bl-note', text: b.note }) : null,
      el('h3', { text: 'Payments' }),
      b.paid.length ? el('ul', { class: 'bl-hist' }, b.paid.slice(0, 24).map((p) => el('li', {}, el('span', { text: new Date(p.at).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) }), el('span', { class: 'small muted', text: p.skipped ? 'skipped' : p.auto ? '🔄 autopay' : `for ${shortDate(p.due)}` }), el('strong', { text: p.skipped ? '–' : money(p.amount) }))))
        : el('p', { class: 'small muted', text: 'None yet.' }),
      el('div', { class: 'row wrap' },
        el('button', { type: 'button', class: 'btn', text: '✎ Edit', onclick: () => go({ name: 'edit', id: b.id }) }),
        b.active ? el('button', { type: 'button', class: 'btn ghost', text: b.kind === 'sub' ? '⏹ Cancelled it' : '⏹ Stop', onclick: () => { b.active = false; b.edited = Date.now(); save(); msg = `${b.name} stopped: kept with its payments.`; draw(); } })
          : el('button', { type: 'button', class: 'btn', text: '▶ Start again', onclick: () => { b.active = true; if (b.due < dayKey()) { b.due = dayKey(); b.day = new Date().getDate(); } b.edited = Date.now(); save(); draw(); } }),
        el('button', { type: 'button', class: 'btn ghost bl-danger', text: 'Delete', onclick: () => { if (!confirm(`Delete ${b.name} and its payments?`)) return; data.bills = data.bills.filter((x) => x !== b); data.removed = [...(data.removed ?? []), b.id].slice(-200); save(); go({ name: 'home' }); } })))];
  }

  function draw() {
    const b = view.id ? data.bills.find((x) => x.id === view.id) : null;
    fill(root, ...(view.name === 'add' ? addView() : view.name === 'new' ? [form(view.bill, true)] : view.name === 'edit' && b ? [form(b, false)] : view.name === 'bill' && b ? billView(b) : homeView()));
  }
  const onLayout = () => { const f = store.json(KEY, null); if (f?.bills) { data.bills = f.bills; data.removed = f.removed ?? []; draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => window.removeEventListener('cc-layout', onLayout);
}
