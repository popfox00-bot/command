// Fortnite's rules, apart from the screen: where a place goes on the map picture, what kind of place it is (for the
// filters), the season's extras placed beside their named places, search, and loadouts: the suggested ones and the
// best five-slot loadout from the items you pick (a shotgun, a rifle, close-range backup, a way to move, and heals).

import { WEAPONS, ITEMS, EXTRAS } from './fortnite-data.js';
import { FIT, SEASON_POIS } from './fortnite-pois.js';

export const KEY = 'cc.fortnite';
/** The kinds of place, in filter order: [key, name, icon, colour, group]. */
export const KINDS = [
  ['named', 'Named locations', '📍', '#ffd43b', 'map'], ['landmark', 'Landmarks', '🏷️', '#74c0fc', 'map'], ['ruins', 'Infinite Ruins', '🏛️', '#b197fc', 'map'], ['infinity', 'Infinity Vaults', '♾️', '#f783ac', 'map'],
  ['boss', 'Bosses', '👑', '#ff6b6b', 'season'], ['marvel', 'Marvel items', '🦸', '#ff922b', 'season'], ['mjolnir', 'Mjolnir', '🔨', '#fab005', 'season'],
  ['chest', 'Chest spots', '🧰', '#ffe066', 'mine'], ['fish', 'Fishing', '🐟', '#4dabf7', 'mine'], ['vehicle', 'Vehicles', '🚗', '#adb5bd', 'mine'], ['service', 'Vending & services', '🏪', '#63e6be', 'mine'], ['note', 'Notes', '⭐', '#ffffff', 'mine'],
];
/** One of a kind, said singly. */
export const ONE = { named: 'Named location', landmark: 'Landmark', ruins: 'Infinite Ruins', vault: 'Infinity Vault', boss: 'Boss', marvel: 'Marvel item', mjolnir: 'Mjolnir', chest: 'Chest spot', fish: 'Fishing spot', vehicle: 'Vehicle', service: 'Vending or service', note: 'Note' };
export const kindOf = (k) => KINDS.find((x) => x[0] === k) ?? KINDS.at(-1);
export const MINE = KINDS.filter((k) => k[4] === 'mine').map((k) => k[0]);
export const loadState = (raw) => ({ off: [], marks: [], loadouts: [], have: [], style: 'balanced', ...(raw ?? {}) });

/** A place from the map's world position to the 2048-px map picture. */
export const toMap = (x, y, fit = FIT) => [fit.a * x + fit.b, fit.c * y + fit.d];
/** What kind a place from the map is. */
export function poiKind(id, name) { if (/(^|\.)POI\./.test(id) && !/UnNamed/.test(id)) return 'named'; if (/infinite ruins/i.test(name)) return 'ruins'; if (/infinity vault/i.test(name)) return 'infinity'; return 'landmark'; }
/** The map's places ({ id, name, location: { x, y } } from fortnite-api.com, or the kept season list): [{ id, name, kind, u, v }]. */
export function placesFrom(pois) {
  const list = (pois ?? []).map((p) => (Array.isArray(p) ? { id: p[0], name: p[1], x: p[2], y: p[3] } : { id: String(p.id).replace('Athena.Location.', ''), name: p.name, x: p.location?.x, y: p.location?.y }))
    .filter((p) => p.name && Number.isFinite(p.x) && Number.isFinite(p.y));
  const n = new Map(); // (several "Infinity Vault"s: numbered)
  return list.map((p) => { const kind = poiKind(p.id, p.name); const [u, v] = toMap(p.x, p.y); const k = `${kind}:${p.name}`; n.set(k, (n.get(k) ?? 0) + 1); return { id: p.id, name: p.name, kind, u, v, num: n.get(k) }; })
    .map((p, _, all) => ({ ...p, label: all.filter((q) => q.kind === p.kind && q.name === p.name).length > 1 ? `${p.name} ${p.num}` : p.name }));
}
export const seasonPlaces = () => placesFrom(SEASON_POIS);
/** The season's extras (bosses, Marvel spots, Mjolnir) placed by their named places. */
export function extrasOn(places) {
  const at = (name) => places.find((p) => p.kind === 'named' && p.name === name);
  return EXTRAS.map((e, i) => {
    if (e.between) { const [a, b] = e.between.map(at); if (!a || !b) return null; return { id: `x${i}`, kind: e.kind, name: e.name, label: e.name, note: e.note, u: (a.u + b.u) / 2, v: (a.v + b.v) / 2, approx: true }; }
    const p = at(e.near); return p ? { id: `x${i}`, kind: e.kind, name: e.name, label: e.name, note: e.note, near: e.near, u: p.u + e.dx, v: p.v + e.dy } : null;
  }).filter(Boolean);
}
/** Places shown: their kind not switched off, and matching a search (name, kind, note). */
export function shownPlaces(all, off = [], q = '') {
  const t = String(q).trim().toLowerCase();
  return all.filter((p) => !off.includes(p.kind) && (!t || `${p.label} ${kindOf(p.kind)[1]} ${p.note ?? ''}`.toLowerCase().includes(t)));
}

// ---- the weapons, for the Weapons tab ----
/** Weapons matching a class (or 'all') and a search, sorted by `by` ('dps', 'dmg', 'name'). */
export function findWeapons({ cls = 'all', q = '', by = 'dps' } = {}) {
  const t = q.trim().toLowerCase(); const best = (w) => w.legendary ?? w.launch ?? {};
  return WEAPONS.filter((w) => (cls === 'all' || w.cls === cls) && (!t || `${w.name} ${w.alias ?? ''} ${w.does}`.toLowerCase().includes(t)))
    .sort((a, b) => (by === 'name' ? a.name.localeCompare(b.name) : (best(b)[by] ?? -1) - (best(a)[by] ?? -1)));
}

// ---- loadouts ----
export const STYLES = [['aggressive', '🔥 Aggressive', 'Push and chain knocks up close.'], ['balanced', '⚖️ Balanced', 'Ready for any range.'], ['range', '🎯 Long range', 'Win fights before they get close.'], ['support', '🛡️ Squad support', 'Keep your team alive.'], ['escape', '💨 Mobile', 'Rotate fast, never get stuck.']];
const W = Object.fromEntries(WEAPONS.map((w) => [w.id, w])); const I = Object.fromEntries(ITEMS.map((x) => [x.id, x]));
/** The season's suggested loadouts: five slots each, with why. */
export const SUGGESTED = {
  aggressive: { slots: ['knocktally', 'shieldbreaker', 'stampede', 'wallwalkers', 'smallshield'], why: 'Knock Tally gets stronger with every knock; the Shield Breaker strips shields as you close in; the Stampede fires while you sprint; Wall Walkers to take high ground; minis now fill you to 100.' },
  balanced: { slots: ['thunder', 'shieldbreaker', 'stampede', 'shockwave', 'bandage'], why: 'The Thunder Pump\'s huge hit up close, the Shield Breaker for mid range, the Stampede as backup, a Shockwave to rotate or escape, and Bandages, which now heal to 100.' },
  range: { slots: ['crownholder', 'wallwarden', 'shatterpoint', 'crashpad', 'slurp'], why: 'The Crown Holder\'s scope and the Wall Warden\'s thermal scope win fights at range; the Shatterpoint reaches farther than other shotguns; a Crash Pad Jr. for high ground; Slurp Juice to heal while you hold your spot.' },
  support: { slots: ['shieldbreaker', 'knocktally', 'lastgasp', 'chugsplash', 'keg'], why: 'Strip shields, finish knocks, and keep the Last Gasp\'s fifth round for a miss; a Chug Splash and a Shield Keg heal and shield the whole squad at once.' },
  escape: { slots: ['shatterpoint', 'striker', 'stampede', 'wallwalkers', 'chili'], why: 'Fight at range with the Shatterpoint and Striker, shoot on the run with the Stampede, climb out of trouble with Wall Walkers, and the Chili Chug Splash\'s speed boost to rotate.' },
};
export const itemById = (id) => W[id] ?? I[id] ?? null;
// (What each slot wants, by style: the best first.)
const PREF = {
  shotgun: { aggressive: ['knocktally', 'thunder', 'shatterpoint'], balanced: ['thunder', 'knocktally', 'shatterpoint'], range: ['shatterpoint', 'thunder', 'knocktally'], support: ['knocktally', 'thunder', 'shatterpoint'], escape: ['shatterpoint', 'thunder', 'knocktally'] },
  rifle: { aggressive: ['shieldbreaker', 'striker', 'crownholder', 'wallwarden'], balanced: ['shieldbreaker', 'crownholder', 'striker', 'wallwarden'], range: ['crownholder', 'wallwarden', 'shieldbreaker', 'striker'], support: ['shieldbreaker', 'crownholder', 'striker', 'wallwarden'], escape: ['striker', 'shieldbreaker', 'crownholder', 'wallwarden'] },
  backup: { aggressive: ['stampede', 'veiled', 'lancehead', 'lastgasp'], balanced: ['stampede', 'veiled', 'lastgasp', 'lancehead'], range: ['wallwarden', 'lastgasp', 'lancehead', 'stampede', 'veiled'], support: ['lastgasp', 'stampede', 'veiled', 'lancehead'], escape: ['stampede', 'lancehead', 'veiled', 'lastgasp'] },
  mobility: { all: ['wallwalkers', 'grappler', 'shockwave', 'stormbreaker', 'crashpad', 'gambit'] },
  heal: { aggressive: ['smallshield', 'shield', 'slurp', 'medkit', 'bandage', 'chili', 'chugsplash', 'keg'], balanced: ['bandage', 'smallshield', 'shield', 'slurp', 'medkit', 'chugsplash', 'chili', 'keg'], range: ['slurp', 'shield', 'medkit', 'smallshield', 'bandage', 'keg', 'chugsplash', 'chili'], support: ['chugsplash', 'keg', 'slurp', 'shield', 'medkit', 'smallshield', 'bandage', 'chili'], escape: ['chili', 'slurp', 'smallshield', 'shield', 'bandage', 'medkit', 'chugsplash', 'keg'] },
};
const SLOT_NAME = { shotgun: 'Shotgun', rifle: 'Rifle', backup: 'Close backup', mobility: 'Mobility', heal: 'Heals' };
/**
 * The best loadout from the items you have (ids), for a style: [{ slot, id, name, why }] (five slots; a slot nothing
 * you have fills is filled with a second heal, or left empty), and `missing`: the slots you have nothing for.
 */
export function bestLoadout(have, style = 'balanced') {
  const has = new Set(have); const used = new Set(); const out = []; const missing = [];
  const pick = (slot) => { const list = PREF[slot][style] ?? PREF[slot].all; const id = list.find((x) => has.has(x) && !used.has(x)); if (id) used.add(id); return id; };
  for (const slot of ['shotgun', 'rifle', 'backup', 'mobility', 'heal']) {
    const id = pick(slot);
    if (id) out.push({ slot, id, name: itemById(id).name, why: reasonFor(slot, id, style) });
    else { missing.push(slot); out.push({ slot, id: null, name: '', why: `No ${SLOT_NAME[slot].toLowerCase()} yet: ${slot === 'shotgun' ? 'look for a Thunder Pump, Knock Tally or Shatterpoint.' : slot === 'rifle' ? 'look for a Shield Breaker or Crown Holder AR.' : slot === 'backup' ? 'the Stampede SMG is in about 15% of chests.' : slot === 'mobility' ? 'Wall Walkers, a Shockwave Grenade or a Crash Pad Jr.' : 'grab Bandages and minis: both heal to 100 now.'}` }); }
  }
  // (Empty slots: a second heal, if you have one.)
  for (const s of out) if (!s.id) { const id = pick('heal'); if (id) Object.assign(s, { slot: 'heal', id, name: itemById(id).name, why: `${reasonFor('heal', id, style).replace(/\.$/, '')}: a second heal, as you've no ${SLOT_NAME[missing[0]]?.toLowerCase() ?? 'item'} for this slot.` }); }
  return { slots: out, missing };
}
export const slotName = (s) => SLOT_NAME[s];
function reasonFor(slot, id, style) {
  const x = itemById(id); const why = {
    knocktally: 'the most damage per second, and more rounds with every knock', thunder: 'the biggest single hit up close', shatterpoint: 'a shotgun with real range',
    shieldbreaker: 'strips shields fast', crownholder: 'big single hits with a scope', striker: 'steady, easy fire', wallwarden: 'a thermal scope for long fights',
    stampede: 'shoots while you sprint', veiled: 'quick to reload up close', lancehead: 'lots of rounds', lastgasp: 'a hard-hitting fifth round',
    wallwalkers: 'climb and shoot at once', grappler: 'out of trouble in a second', shockwave: 'launch away or rotate', stormbreaker: 'fly with a double jump', crashpad: 'bounce to high ground', gambit: 'homing cards and a double jump',
    smallshield: 'minis fill to 100 now', shield: 'a big shield top-up', slurp: 'heals as you move', medkit: 'a full health heal', bandage: 'heals to 100 now', chili: 'heals and speeds you up', chugsplash: 'heals your whole squad', keg: 'shields your whole squad',
  }[id] ?? x.does;
  return `${why[0].toUpperCase()}${why.slice(1)}${style === 'support' && (id === 'chugsplash' || id === 'keg') ? ', and your squad' : ''}.`;
}
/** Everything a loadout can be built from (weapons and items), for the picker: [{ id, name, group }]. */
export const CHOOSABLE = [...WEAPONS.map((w) => ({ id: w.id, name: w.name, group: w.cls === 'marvel' ? 'Marvel' : 'Weapons' })), ...ITEMS.filter((x) => ['heal', 'shield', 'mobility'].includes(x.kind) && x.id !== 'crown').map((x) => ({ id: x.id, name: x.name, group: x.kind === 'mobility' ? 'Mobility' : 'Heals & shields' }))];
