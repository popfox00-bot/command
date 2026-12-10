// Budget (Productivity): what you spend each month by category, against a limit for each. Add a spend in a tap or
// two (an amount, a category, a note); see the month's total and each category's bar (red when it's over), the
// entries by day, and the last six months as a chart. Garage's fill-ups and expenses count under Transport (on by
// default). Kept on this phone. budget-core.js has the rules.
import { record } from '../../lib/activity-mod.js';
import { css, el, fill, store } from '../../lib/dom.js';
import { emptyBudget, monthOf, shiftMonth, monthName, money, monthSummary, monthsBack, newEntry } from './budget-core.js';

css(new URL('./budget.css', import.meta.url));
export const KEY = 'cc.budget';

export function mount(host) {
  const b = { ...emptyBudget(), ...(store.json(KEY, null) ?? {}) };
  const save = () => { b.edited = Date.now(); store.set(KEY, JSON.stringify(b)); };
  const garage = () => store.json('cc.garage', null);
  const bills = () => store.json('cc.bills', null);
  let month = monthOf(Date.now()); let cat = b.cats[0]?.id ?? 'other'; let editing = false;
  const root = el('div', { class: 'bd' }); host.append(root);

  function chart(months) {
    const max = Math.max(1, ...months.map((m) => m.spent)); const W = 300; const H = 110; const bw = W / months.length;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H + 18}`); svg.setAttribute('class', 'bd-chart'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Spent the last ${months.length} months: ${months.map((m) => `${m.label} ${money(m.spent)}`).join(', ')}`);
    months.forEach((m, i) => {
      const h = Math.round((m.spent / max) * (H - 14)); const r = document.createElementNS(svg.namespaceURI, 'rect');
      Object.entries({ x: i * bw + bw * 0.18, y: H - h, width: bw * 0.64, height: Math.max(1, h), rx: 4, class: m.key === month ? 'on' : '' }).forEach(([k, v]) => r.setAttribute(k, v)); svg.append(r);
      const t = document.createElementNS(svg.namespaceURI, 'text'); t.setAttribute('x', i * bw + bw / 2); t.setAttribute('y', H + 14); t.setAttribute('text-anchor', 'middle'); t.textContent = m.label; svg.append(t);
    });
    return svg;
  }

  function addForm() {
    const amount = el('input', { type: 'text', inputmode: 'decimal', class: 'bd-amount', 'aria-label': 'Amount', placeholder: '$0.00' });
    const note = el('input', { type: 'text', maxlength: '80', 'aria-label': 'What for', placeholder: 'What for (optional)' });
    const today = new Date().toLocaleDateString('en-CA');
    const day = el('input', { type: 'date', value: month === monthOf(Date.now()) ? today : `${month}-01`, max: today, 'aria-label': 'Day' });
    const msg = el('p', { class: 'small', 'aria-live': 'polite' });
    const add = () => {
      const e = newEntry({ amount: amount.value, cat, note: note.value, day: day.value });
      if (!e) { msg.textContent = 'Type an amount, like 12.50.'; msg.className = 'small warn-text'; amount.focus(); return; }
      b.entries.push(e); save(); record('budget:entry'); month = monthOf(e.at); draw(); root.querySelector('.bd-addmsg').textContent = `Added ${money(e.amount)} to ${b.cats.find((c) => c.id === e.cat)?.name ?? 'Other'}.`;
    };
    amount.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }); note.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    return el('section', { class: 'card bd-add', 'aria-label': 'Add a spend' },
      el('div', { class: 'bd-addrow' }, amount, el('button', { type: 'button', class: 'btn primary', text: 'Add', onclick: add })),
      el('div', { class: 'chips bd-cats', role: 'radiogroup', 'aria-label': 'Category' }, b.cats.map((c) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(c.id === cat), class: `chip${c.id === cat ? ' on' : ''}`, text: `${c.icon} ${c.name}`, onclick: (ev) => { cat = c.id; for (const x of root.querySelectorAll('.bd-cats .chip')) { const on = x === ev.currentTarget; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); } } }))),
      el('div', { class: 'bd-addrow' }, note, day), el('p', { class: 'small bd-addmsg', 'aria-live': 'polite' }), msg);
  }

  function limitsForm() {
    return el('section', { class: 'card', 'aria-label': 'Monthly limits' }, el('div', { class: 'card-head' }, el('h2', { text: 'Monthly limits' }), el('button', { type: 'button', class: 'btn small-btn', text: 'Done', onclick: () => { editing = false; draw(); } })),
      el('ul', { class: 'bd-limits' }, b.cats.map((c) => el('li', {}, el('span', { text: `${c.icon} ${c.name}` }),
        el('input', { type: 'number', min: '0', step: '10', inputmode: 'decimal', value: String(c.limit), 'aria-label': `${c.name} limit`, onchange: (e) => { c.limit = Math.max(0, Math.round(Number(e.target.value) || 0)); save(); } })))),
      el('label', { class: 'bd-garage' }, el('input', { type: 'checkbox', checked: b.garage, onchange: (e) => { b.garage = e.target.checked; save(); } }), ' Count Garage\'s fill-ups and expenses under Transport'),
      el('label', { class: 'bd-garage' }, el('input', { type: 'checkbox', checked: b.bills !== false, onchange: (e) => { b.bills = e.target.checked; save(); } }), ' Count Bills\' payments (each under its own category)'));
  }

  function draw() {
    const s = monthSummary(b, month, garage(), bills()); const now = monthOf(Date.now());
    const days = new Map(); for (const e of s.entries) { const k = new Date(e.at).toDateString(); if (!days.has(k)) days.set(k, []); days.get(k).push(e); }
    fill(root,
      el('section', { class: 'card bd-month', 'aria-label': 'This month' },
        el('div', { class: 'bd-monthbar' }, el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Month before', text: '‹', onclick: () => { month = shiftMonth(month, -1); draw(); } }),
          el('h2', { text: monthName(month) }),
          el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Month after', text: '›', disabled: month >= now, onclick: () => { month = shiftMonth(month, 1); draw(); } })),
        el('p', { class: 'bd-total' }, el('strong', { text: money(s.spent) }), el('span', { class: 'muted', text: ` of ${money(s.limit)}` })),
        el('div', { class: `bd-bar big${s.spent > s.limit ? ' over' : ''}`, role: 'progressbar', 'aria-label': 'Spent this month', 'aria-valuemin': '0', 'aria-valuemax': String(s.limit), 'aria-valuenow': String(s.spent) }, el('span', { style: { width: `${s.limit ? Math.min(100, Math.round((s.spent / s.limit) * 100)) : 0}%` } })),
        el('p', { class: `small ${s.left < 0 ? 'warn-text' : 'muted'}`, text: s.left < 0 ? `${money(-s.left)} over` : `${money(s.left)} left` })),
      month === now ? addForm() : null,
      editing ? limitsForm() : el('section', { class: 'card', 'aria-label': 'Categories' },
        el('div', { class: 'card-head' }, el('h2', { text: 'Categories' }), el('button', { type: 'button', class: 'btn small-btn ghost', text: 'Limits', onclick: () => { editing = true; draw(); } })),
        el('ul', { class: 'bd-catlist' }, s.byCat.map((c) => el('li', { class: c.over ? 'over' : '' },
          el('div', { class: 'bd-catline' }, el('span', { text: `${c.icon} ${c.name}` }), el('span', { class: 'bd-catnum', text: `${money(c.spent)}${c.limit ? ` / ${money(c.limit)}` : ''}` })),
          el('div', { class: `bd-bar${c.over ? ' over' : ''}`, 'aria-hidden': 'true' }, el('span', { style: { width: `${c.pct}%` } })))))),
      el('section', { class: 'card', 'aria-label': 'Last six months' }, el('h2', { text: 'Last six months' }), chart(monthsBack(b, month, 6, garage(), bills()))),
      el('section', { class: 'card', 'aria-label': 'Spends' }, el('h2', { text: `Spends · ${s.entries.length}` }),
        s.entries.length ? [...days].map(([k, list]) => el('div', { class: 'bd-day' }, el('h3', { text: new Date(k).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) }),
          el('ul', { class: 'bd-entries' }, list.map((e) => { const c = b.cats.find((x) => x.id === e.cat); return el('li', {}, el('span', { class: 'bd-eicon', 'aria-hidden': 'true', text: c?.icon ?? '📦' }),
            el('span', { class: 'bd-etext' }, el('strong', { text: money(e.amount) }), el('span', { class: 'small muted', text: e.note || c?.name || 'Other' })),
            e.garage || e.bills ? el('span', { class: 'small muted', text: e.garage ? 'Garage' : 'Bills' }) : el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove ${money(e.amount)}${e.note ? ` ${e.note}` : ''}`, text: '✕', onclick: () => { b.entries = b.entries.filter((x) => x !== e); save(); draw(); } })); }))))
          : el('p', { class: 'small muted', text: 'Nothing spent this month yet.' })));
  }
  const onLayout = () => { const f = store.json(KEY, null); if (f) { Object.assign(b, f); draw(); } };
  window.addEventListener('cc-layout', onLayout);
  draw();
  return () => window.removeEventListener('cc-layout', onLayout);
}
