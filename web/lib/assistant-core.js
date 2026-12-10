// The assistant's understanding (no page, so it can be tested): what you said or typed → the actions it could mean,
// each scored 0…1. An app opened ("open notes"), and actions inside the apps: World Trivia started ("start world
// countries trivia"), a Law School result set ("change status in law school to accepted at Santa Clara"), a school
// added, a timer, the stopwatch, a sum worked out, a note or a grocery item added, a fill-up logged, reminders turned
// on, a Settings card opened, a place shown on the World map. Several at once with "then" / "and then". Words a phone
// mishears are matched loosely (a letter or two off). The page (assistant.js) runs what it's sure of and asks when not.

const NUM = { zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
/** Text made plain: lower case, no accents or punctuation (but . in numbers, + - * / for sums), number words as digits. */
export function plain(s) {
  let t = String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9.+\-*/%$&@ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/\bhalf an? hour\b/g, '30 minutes').replace(/\ban? hour and a half\b/g, '90 minutes').replace(/\ba couple( of)?\b/g, '2');
  // ("twenty five" → 25; "three hundred" → 300)
  t = t.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](one|two|three|four|five|six|seven|eight|nine)\b/g, (_, a, b) => String(NUM[a] + NUM[b]));
  t = t.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/g, (w) => String(NUM[w]));
  t = t.replace(/\b(\d+) hundred\b/g, (_, n) => String(Number(n) * 100));
  return t.replace(/\b(a|an) (minute|second|hour)\b/g, '1 $2');
}
const FILLER = /\b(please|can you|could you|would you|i want to|i want|i would like to|id like to|lets|let s|hey|ok|okay|assistant|command|for me|now|quickly|go ahead and|just)\b/g;
const tidy = (t) => t.replace(FILLER, ' ').replace(/\s+/g, ' ').trim();

/** How alike two words are, 0…1 (edits apart, for what a phone mishears). */
export function wordSim(a, b) {
  if (a === b) return 1; if (!a || !b) return 0;
  if (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a))) return 0.85;
  const m = a.length; const n = b.length; if (Math.abs(m - n) > 3) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  const d = prev[n]; const sim = 1 - d / Math.max(m, n);
  return Math.max(m, n) <= 3 ? (d === 0 ? 1 : 0) : sim >= 0.6 ? sim : 0;
}
const SMALL = new Set(['the', 'of', 'a', 'an', 'to', 'in', 'at', 'for', 'and', 'on', 'my', 'law', 'school', 'university', 'college', 'app']);
/** How well `phrase` is said somewhere in `text` (its words found there, in order or not), 0…1. */
export function phraseScore(text, phrase) {
  const tw = plain(text).split(' '); const pw = plain(phrase).split(' ').filter(Boolean); if (!pw.length) return 0;
  const key = pw.filter((w) => !SMALL.has(w)); const want = key.length ? key : pw;
  let sum = 0; for (const w of want) { let best = 0; for (const x of tw) best = Math.max(best, wordSim(w, x)); sum += best; }
  const joined = tw.join(''); const pj = pw.join('');
  const glued = joined.includes(pj) ? 1 : 0; // ("law school" said as one word, "lawschool")
  return Math.max(sum / want.length, glued);
}
/** The best of `items` ([{ ...,  names: [] }]) said in `text`: { item, score } or null. */
export function bestOf(text, items, min = 0.72) {
  let best = null;
  for (const it of items) for (const n of it.names) { const s = phraseScore(text, n) - (n.split(' ').length === 1 && n.length <= 3 ? 0.05 : 0); if (s >= min && (!best || s > best.score || (s === best.score && n.length > best.len))) best = { item: it, score: s, len: n.length }; }
  return best;
}
const has = (t, re) => re.test(t);

/** A sum said in words worked out: "12 times 4 plus 3" → 51 (× and ÷ before + and −), or null. */
export function sum(text) {
  let t = plain(text).replace(/\b(what is|whats|calculate|compute|how much is|equals|equal)\b/g, ' ')
    .replace(/\bmultiplied by|times|x\b/g, '*').replace(/\bdivided by|over\b/g, '/').replace(/\bplus|add\b/g, '+').replace(/\bminus|less\b/g, '-')
    .replace(/\b(\d+(?:\.\d+)?) percent of (\d+(?:\.\d+)?)\b/g, '($1/100*$2)').replace(/\bsquared\b/g, '^2').replace(/\$/g, '');
  t = t.replace(/\s+/g, ''); if (!/^[\d.+\-*/()^]+$/.test(t) || !/\d[+\-*/^]\(?\d/.test(t)) return null;
  t = t.replace(/(\d+(?:\.\d+)?)\^2/g, '($1*$1)');
  // (A small parser: no eval.)
  let i = 0; const peek = () => t[i]; const num = () => { const m = /^\d+(?:\.\d+)?/.exec(t.slice(i)); if (!m) throw new Error('n'); i += m[0].length; return Number(m[0]); };
  const factor = () => { if (peek() === '(') { i++; const v = expr(); if (t[i++] !== ')') throw new Error(')'); return v; } if (peek() === '-') { i++; return -factor(); } return num(); };
  const term = () => { let v = factor(); while (peek() === '*' || peek() === '/') { const op = t[i++]; const r = factor(); v = op === '*' ? v * r : v / r; } return v; };
  const expr = () => { let v = term(); while (peek() === '+' || peek() === '-') { const op = t[i++]; const r = term(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = expr(); if (i !== t.length || !Number.isFinite(v)) return null; return Math.round(v * 1e8) / 1e8; } catch { return null; }
}

// (Law School's statuses, as said. Order matters: "withdrew" before "submitted", "interview" before the rest.)
const STATUS_WORDS = [['admitted', /\b(accepted|accept|admitted|admit|got in|got into)\b/], ['denied', /\b(denied|deny|rejected|reject|declined|turned down)\b/], ['waitlist', /\b(waitlisted|wait listed|waitlist|wait list|waiting list|deferred)\b/], ['withdrawn', /\b(withdrawn|withdrew|withdraw)\b/], ['interview', /\b(interview|interviewed|interviewing)\b/], ['review', /\b(under review|in review)\b/], ['complete', /\b(complete|completed)\b/], ['submitted', /\b(submitted|pending|no decision|undecided|applied)\b/], ['not-submitted', /\b(not submitted|unsubmitted|haven't applied)\b/]];
export const STATUS_LABEL = { 'not-submitted': 'Not Submitted', submitted: 'Submitted', complete: 'Complete', review: 'Under Review', interview: 'Interview', waitlist: 'Waitlisted', admitted: 'Admitted', denied: 'Denied', withdrawn: 'Withdrawn' };
const UNIT = { second: 1, sec: 1, minute: 60, min: 60, hour: 3600, hr: 3600 };

/**
 * The actions `text` could mean, best first: [{ action: { kind, …what it needs }, label (to show), score 0…1 }].
 * `ctx`: what's in Command now: { apps: [{ id, name, names }], schools: [{ id, name }], games: [{ id, name,
 * names }], cards: [{ id, title }], places: [{ name, lon, lat }] }.
 */
export function understand(text, ctx) {
  const raw = plain(text); const t = tidy(raw); const out = [];
  const push = (action, label, score) => out.push({ action, label, score: Math.min(1, Math.round(score * 100) / 100) });
  if (!t) return out;
  const openVerb = has(t, /\b(open|go to|goto|show|launch|switch to|take me to|bring up|pull up|start|run|use)\b/);

  // ---- World Trivia: "start world countries trivia", "play flags", "quiz me on asia capitals" ----
  const triviaWord = has(t, /\b(trivia|quiz|game|play|challenge)\b/);
  if (ctx.games?.length) {
    const g = bestOf(t, ctx.games, 0.7);
    if (g && (triviaWord || has(t, /\b(start|begin)\b/))) push({ kind: 'trivia', game: g.item.id, start: has(t, /\b(start|begin|play|go)\b/) }, `Start World Trivia: ${g.item.name}`, 0.62 + 0.3 * g.score + (has(t, /\bworld\b/) ? 0.08 : 0));
  }
  // ---- Law School: "change status in law school to accepted at Santa Clara", "I got into Yale" ----
  const status = STATUS_WORDS.find(([, re]) => re.test(t))?.[0];
  if (ctx.schools?.length && status) {
    const s = bestOf(t.replace(/\blaw school\b/g, ' '), ctx.schools.map((x) => ({ ...x, names: [x.name, x.name.replace(/\b(law school|school of law|college of law|law)\b/gi, '').trim()].filter(Boolean) })), 0.6);
    if (s) push({ kind: 'law-status', school: s.item.id, status }, `Law School: ${s.item.name} → ${STATUS_LABEL[status]}`, 0.55 + 0.35 * s.score + (has(t, /\b(status|law school|result|change|set|mark|update|got)\b/) ? 0.1 : 0));
  }
  {
    const m = /\badd (?:a )?(?:law )?school (.+?)(?: in ([a-z ]+?))?(?: to law school)?$/.exec(t) ?? /\badd (.+?) to (?:my )?law schools?$/.exec(t);
    if (m && m[1]) push({ kind: 'law-add', name: m[1].replace(/\b(to law school|law school)$/, '').trim(), state: (m[2] ?? '').trim() }, `Law School: add ${m[1]}`, 0.86);
  }
  // ---- Clock: "set a timer for 5 minutes", "start the stopwatch" ----
  {
    const m = /\b(\d+(?:\.\d+)?) ?(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b(?: and (\d+) ?(seconds?|minutes?))?/.exec(t);
    if (has(t, /\btimer\b/) && m) { const unitOf = (u) => UNIT[u.replace(/s$/, '')] ?? 60; const sec = Math.round(Number(m[1]) * unitOf(m[2]) + (m[3] ? Number(m[3]) * unitOf(m[4]) : 0)); push({ kind: 'timer', seconds: sec }, `Clock: a ${fmtDur(sec)} timer`, 0.95); }
    else if (has(t, /\btimer\b/) && has(t, /\b(stop|cancel|end)\b/)) push({ kind: 'timer-cancel' }, 'Clock: cancel the timer', 0.9);
    if (has(t, /\bstop ?watch\b/)) push({ kind: 'stopwatch', run: !has(t, /\b(stop|pause|reset)\b/) }, has(t, /\b(stop|pause)\b/) ? 'Clock: stop the stopwatch' : 'Clock: start the stopwatch', 0.9);
  }
  // ---- a sum ----
  { const v = sum(raw); if (v != null) push({ kind: 'calc', value: v, expr: raw }, `= ${v.toLocaleString('en-US', { maximumFractionDigits: 8 })}`, 0.93); }
  // ---- Notes and Grocery: "add milk and eggs to my grocery list", "new note call mom" ----
  {
    const g = /\b(?:add|put) (.+?) (?:to|on) (?:the |my )?(?:grocery|groceries|shopping)(?: list)?\b/.exec(t);
    if (g) { const items = g[1].split(/,| and /).map((x) => x.trim()).filter(Boolean); push({ kind: 'grocery', items }, `Grocery list: add ${items.join(', ')}`, 0.92); }
    const n = /\b(?:new|add|create|make|take)(?: a)? note(?: that says| saying| to| about|:)? (.+)$/.exec(t) ?? /^note (.+)$/.exec(t) ?? /\bremind me to (.+)$/.exec(t);
    if (n) push({ kind: 'note', text: n[1] }, `Notes: "${n[1]}"`, 0.88);
  }
  // ---- Garage: "log a fill up 12 gallons 45 dollars at 95000 miles" ----
  if (has(t, /\b(fill ?up|filled up|gas|fuel)\b/) && has(t, /\b(log|add|record|filled)\b/)) {
    const gal = /(\d+(?:\.\d+)?) ?(?:gallons?|gal)\b/.exec(t); const cost = /\$ ?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?) ?(?:dollars|bucks)\b/.exec(t); const mi = /(\d{3,7}) ?(?:miles|mi)\b/.exec(t);
    push({ kind: 'fill', gallons: gal ? Number(gal[1]) : null, cost: cost ? Number(cost[1] ?? cost[2]) : null, miles: mi ? Number(mi[1]) : null }, `Garage: log a fill-up${gal ? ` · ${gal[1]} gal` : ''}${cost ? ` · $${cost[1] ?? cost[2]}` : ''}${mi ? ` · ${mi[1]} mi` : ''}`, 0.85);
  }
  // ---- Bills: "add bill netflix 15.99 monthly", "add a subscription spotify $11.99 a month" ----
  {
    const m = /\badd (?:a |my )?(bill|subscription) (?:for )?(.+?) (?:for |of )?\$? ?(\d+(?:\.\d{1,2})?)(?: dollars)?(?: (?:a |per |every )?(week|weekly|month|monthly|year|yearly|annually|quarter|quarterly))?$/.exec(t);
    if (m) { const f = { week: 'week', weekly: 'week', month: 'month', monthly: 'month', year: 'year', yearly: 'year', annually: 'year', quarter: 'quarter', quarterly: 'quarter' }[m[4] ?? 'month']; const name = m[2].replace(/\b\w/g, (c) => c.toUpperCase());
      push({ kind: 'bill', name, amount: Number(m[3]), freq: f, sub: m[1] === 'subscription' }, `Bills: add ${name}, $${Number(m[3]).toFixed(2)} ${{ week: 'weekly', month: 'monthly', year: 'yearly', quarter: 'every 3 months' }[f]}`, 0.92); }
  }
  // ---- Focus: "focus 25 minutes on torts", "start a focus session", "focus on spanish" ----
  {
    const m = /^(?:start (?:a )?)?focus(?: session)?(?: for)?(?: (\d+) ?(?:minutes?|mins?|m))?(?: on (.+))?$/.exec(t);
    if (m) push({ kind: 'focus', minutes: m[1] ? Math.min(180, Number(m[1])) : null, task: m[2] ?? '' }, `Focus: ${m[1] ? `${m[1]} min` : 'a session'}${m[2] ? ` on ${m[2]}` : ''}`, 0.9);
  }
  // ---- Meal Planner: "plan tacos for dinner tomorrow" ----
  {
    const m = /\bplan (.+?) for (breakfast|lunch|dinner)(?: (today|tonight|tomorrow))?$/.exec(t);
    if (m) push({ kind: 'meal', text: m[1], meal: m[2], when: m[3] === 'tomorrow' ? 'tomorrow' : 'today' }, `Meal Planner: ${m[1]} for ${m[2]} ${m[3] === 'tomorrow' ? 'tomorrow' : 'today'}`, 0.9);
  }
  // ---- reminders on / off ----
  if (has(t, /\breminders?\b/) && has(t, /\b(turn on|enable|switch on|start|on)\b/) && !has(t, /\bremind me to\b/)) push({ kind: 'reminders', on: !has(t, /\b(off|disable|stop)\b/) }, 'Turn on reminders', 0.85);
  // ---- World map: "show japan on the map", "where is kenya" ----
  if (ctx.places?.length && has(t, /\b(map|where is|wheres|find|show me|zoom to|fly to)\b/) && !triviaWord) {
    const p = bestOf(t.replace(/\b(on|the|world|map|where|is|show|me|find|zoom|fly|to)\b/g, ' '), ctx.places.map((x) => ({ ...x, names: [x.name] })), 0.8);
    if (p) push({ kind: 'map', place: p.item.name, lon: p.item.lon, lat: p.item.lat }, `World map: ${p.item.name}`, 0.7 + 0.25 * p.score);
  }
  // ---- Settings cards: "open reminders settings", "settings background" ----
  if (ctx.cards?.length && has(t, /\bsettings?\b/)) {
    const c = bestOf(t.replace(/\bsettings?\b/g, ' '), ctx.cards.map((x) => ({ ...x, names: [x.title] })), 0.75);
    if (c) push({ kind: 'settings', card: c.item.id }, `Settings → ${c.item.title}`, 0.9);
  }
  if (has(t, /^(go )?home$|\bhome screen\b|\bgo home\b/)) push({ kind: 'go', hash: '#/', app: '' }, 'Home', 0.95);
  // ---- an app opened: "open notes", "law school", "weather" ----
  if (ctx.apps?.length) {
    const words = t.split(' ').length;
    for (const a of ctx.apps) {
      let s = 0; for (const n of a.names) s = Math.max(s, phraseScore(t, n));
      if (s < 0.7) continue;
      // (Said with "open", or the name alone: sure; said inside a longer request: less so, an action likely fits better.)
      const alone = s * (openVerb ? 0.98 : words <= a.name.split(' ').length + 1 ? 0.95 : 0.7);
      push({ kind: 'open', app: a.id, hash: a.hash ?? `#/${a.id}` }, `Open ${a.name}`, alone);
    }
  }
  // (Each action's app; opening that app is no rival to doing the thing in it: "open reminders settings" opens the card.)
  const APP = { trivia: 'worldtrivia', map: 'world', 'law-status': 'lawschool', 'law-add': 'lawschool', timer: 'clock', 'timer-cancel': 'clock', stopwatch: 'clock', calc: 'calculator', grocery: 'notes', note: 'notes', fill: 'garage', reminders: 'settings', settings: 'settings', bill: 'bills', focus: 'focus', meal: 'meals' };
  for (const c of out) c.app = c.action.app ?? APP[c.action.kind] ?? null;
  for (const c of out) if (c.action.kind === 'open' && out.some((d) => d !== c && d.action.kind !== 'open' && d.app === c.action.app && d.score >= 0.8)) c.score = Math.min(c.score, 0.6);
  // (One per kind and target, best first.)
  const seen = new Set(); return out.sort((a, b) => b.score - a.score).filter((c) => { const k = JSON.stringify(c.action); if (seen.has(k)) return false; seen.add(k); return true; });
}
export const fmtDur = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h${s % 3600 ? ` ${Math.round((s % 3600) / 60)} min` : ''}` : s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`);

/**
 * What to do with what was said: several requests ("…, then …") each understood. → [{ text, candidates, sure }]:
 * `sure` (run it) when the best is good and clearly better than the next one that does something else.
 */
export function plan(text, ctx) {
  const parts = String(text ?? '').split(/\s*(?:,? and then |,? then |;|\. )\s*/i).map((s) => s.trim()).filter(Boolean);
  return parts.map((p) => {
    const candidates = understand(p, ctx).slice(0, 6);
    const [a, b] = candidates;
    // (Opening the app an action is in is no rival to the action: "start countries trivia" vs "open World".)
    const rival = b && !(b.action.kind === 'open' && a && a.action.kind !== 'open') ? b : candidates.slice(1).find((c) => c.action.kind !== 'open');
    const sure = !!a && a.score >= 0.8 && (!rival || a.score - rival.score >= 0.12);
    return { text: p, candidates, sure };
  });
}
