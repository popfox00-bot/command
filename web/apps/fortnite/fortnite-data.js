// Fortnite: this season's Battle Royale loot, bosses and systems (Chapter 7 · Fortnite Infinite, v44.00, Dec 5 2026).
// Sources: Epic's v44.00 update notes as reported by Aprasi ("Fortnite Infinite Weapons", Dec 6 2026: what each
// weapon does, launch stats at Uncommon, bosses, the unvaulted and vaulted lists, healing changes) and fndb.gg's
// read of the game files (2026-12-06: each weapon's Legendary and Infinite damage and DPS). "Use" is ours, worked out
// from what each does. Numbers move with hotfixes; anything not published is left blank, not guessed.
// Unofficial: not made, endorsed or checked by Epic Games.

export const SEASON = { name: 'Fortnite Infinite', chapter: 'Chapter 7', version: 'v44.00', date: '2026-12-05', island: 'Barrier Bay' };
export const SOURCES = [
  ['Epic Games v44.00 update notes, via Aprasi: "Fortnite Infinite Weapons" (Dec 6 2026)', 'https://www.aprasi.com/blogs/trending-topics/fortnite-infinite-weapons'],
  ['fndb.gg loot pool, read from the game files (2026-12-06)', 'https://fndb.gg/loot-pool/'],
  ['fortnite-api.com: the map and its places (live)', 'https://fortnite-api.com/'],
];
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Infinite'];
export const CLASSES = [['ar', 'Assault Rifles', '🎯'], ['shotgun', 'Shotguns', '💥'], ['smg', 'SMGs', '⚡'], ['pistol', 'Pistols', '🔫'], ['dmr', 'Marksman', '🔭'], ['marvel', 'Marvel', '🦸']];

// launch: Uncommon at launch { dmg, dps, mag, reload (s), chest (% of chests) }; legendary / infinite: { dmg, dps } from
// the game files. range: where it's best (close, mid, long); role: what a loadout needs it for.
export const WEAPONS = [
  { id: 'stampede', name: 'Stampede SMG', cls: 'smg', ammo: 'Light', isNew: true, range: ['close'], role: 'backup',
    launch: { dmg: 13, dps: 169, mag: 40, reload: 1.42, chest: 15.1 }, legendary: { dmg: 15, dps: 195 }, infinite: { dmg: 15, dps: 195 },
    does: 'Shoot while sprinting, fire faster while sprinting, and reload on the run. Every shot gives you the Slap effect.',
    infiniteFx: 'Adds overdrive: even faster fire while sprinting.',
    use: ['The gun you\'ll find most: in about 15% of chests, twice as often as anything else.', 'Sprint into a fight shooting, or sprint out of one still firing back.', 'A close-range partner for a slow shotgun: hit with the shotgun, finish with this.'] },
  { id: 'knocktally', name: 'Knock Tally Shotgun', cls: 'shotgun', ammo: 'Shells', isNew: true, range: ['close'], role: 'shotgun',
    launch: { dmg: 31.5, dps: 189, mag: 12, reload: 2.73, chest: 7.6 }, legendary: { dmg: 38.7, dps: 232.2 }, infinite: { dmg: 39.6, dps: 237.6 },
    does: 'Fully automatic. Starts with a 12-round magazine that gets bigger every time you knock an enemy.',
    use: ['The highest damage per second in the pool, before its magazine even grows.', 'Best for pushing squads: each knock means more rounds for the next one.', 'Don\'t judge it by its first magazine; it gets stronger as the fight goes on.'] },
  { id: 'shatterpoint', name: 'Shatterpoint Shotgun', cls: 'shotgun', ammo: 'Shells', isNew: true, range: ['close', 'mid'], role: 'shotgun',
    launch: { dmg: 84, dps: 80.6, mag: 5, reload: 4.62, chest: 7.6 }, legendary: { dmg: 97, dps: 93.1 }, infinite: { dmg: 80, dps: 64 },
    does: 'Lever-action slug shotgun. The slug ricochets into fragments and reaches farther than a spread shotgun.',
    infiniteFx: 'The slug explodes into cluster grenades on impact.',
    boss: 'Wall Warden Brite Bomber drops an Epic one.',
    use: ['Win fights before they reach shotgun distance: real range for a shotgun.', 'Only five rounds and a slow reload: make each one count and reload behind cover.'] },
  { id: 'thunder', name: 'Thunder Pump Shotgun', cls: 'shotgun', ammo: 'Shells', unvaulted: true, range: ['close'], role: 'shotgun', alias: 'Thunder Shotgun',
    launch: { dmg: 94.6, dps: 71.9, mag: 8, reload: 6.47, chest: 7.6 }, legendary: { dmg: 113.3, dps: 86.1 }, infinite: { dmg: 116.6, dps: 88.6 },
    does: 'Fires two rounds at once and reloads two shells at a time. Legendary: 113 to the body, 180 on a headshot, the biggest single hit in the pool.',
    use: ['The hardest hit up close: one clean headshot can end a fight.', 'Its full reload looks slow, but it loads two shells at a time, so top it up between fights.', 'Most likely to be weakened in the first balance patch.'] },
  { id: 'lastgasp', name: 'Last Gasp Pistol', cls: 'pistol', ammo: 'Medium', isNew: true, range: ['close', 'mid'], role: 'backup',
    launch: { dmg: 50, dps: 112.5, mag: 5, reload: 2.31, chest: 7.6 }, legendary: { dmg: 58, dps: 130.5 }, infinite: { dmg: 70, dps: 157.5 },
    does: 'Five-shot revolver. The fifth and final round hits the hardest.',
    infiniteFx: 'Extra damage on the final round (the amount isn\'t published).',
    boss: 'Joey Caliente drops an Epic one.',
    use: ['Four body shots already add up to 200, a full 100 health and 100 shield.', 'Count your shots: the boosted fifth round is insurance for one you missed.', 'Don\'t reload early, or you throw away the fifth round.'] },
  { id: 'lancehead', name: 'Lancehead Pistol', cls: 'pistol', ammo: 'Light', unvaulted: true, range: ['close', 'mid'], role: 'backup',
    launch: { dmg: 17, dps: 130.9, mag: 21, chest: 5.7, reload: 2.84 }, legendary: { dmg: 20, dps: 154 }, infinite: { dmg: 41, dps: 159.9 },
    does: 'A returning pistol with a 21-round magazine.',
    use: ['Steady close and mid-range backup with plenty of rounds.', 'Light ammo: shares it with the Stampede and Veiled Precision SMGs.'] },
  { id: 'shieldbreaker', name: 'Shield Breaker AR', cls: 'ar', ammo: 'Medium', isNew: true, range: ['mid'], role: 'rifle',
    launch: { dps: 159.3, mag: 33, reload: 3.26 }, legendary: { dmg: 15, dps: 183.8 }, infinite: { dmg: 15, dps: 180 },
    does: 'High fire rate, with bonus damage against shields.',
    use: ['Strips shields fast: open a fight with it, then finish with a shotgun.', 'A safe all-round rifle for most loadouts.'] },
  { id: 'crownholder', name: 'Crown Holder AR', cls: 'ar', ammo: 'Medium', isNew: true, range: ['mid', 'long'], role: 'rifle',
    launch: { dmg: 36, dps: 144, mag: 27, reload: 2.42, chest: 7.2 }, legendary: { dmg: 42, dps: 168 }, infinite: { dmg: 44, dps: 193.6 },
    does: 'A hard-hitting rifle with a mid-range scope.',
    use: ['Big single hits: 36 a bullet, almost twice the Striker AR.', 'Take careful mid-range shots through its scope rather than spraying.', 'Gold Llamas in Blitz Royale can drop a Mythic one.'] },
  { id: 'striker', name: 'Striker AR', cls: 'ar', ammo: 'Medium', unvaulted: true, range: ['mid'], role: 'rifle',
    launch: { dmg: 19, dps: 150.1, mag: 25, reload: 3.05, chest: 6.4 }, legendary: { dmg: 22, dps: 173.8 }, infinite: { dmg: 23, dps: 181.7 },
    does: 'A returning automatic rifle with a 25-round magazine.',
    use: ['Easy, steady fire at mid range.', 'Less punch per bullet than the Crown Holder; better for spraying at moving targets.'] },
  { id: 'veiled', name: 'Veiled Precision SMG', cls: 'smg', ammo: 'Light', unvaulted: true, range: ['close'], role: 'backup',
    launch: { dps: 156, mag: 28, reload: 2.15 }, legendary: { dmg: 18, dps: 187.2 }, infinite: { dmg: 18, dps: 187.2 },
    does: 'A returning SMG with a 28-round magazine.',
    use: ['Close-range backup with a quick reload.', 'Pairs with a hard-hitting shotgun to finish knocked or weakened players.'] },
  { id: 'wallwarden', name: 'Wall Warden DMR', cls: 'dmr', ammo: 'Medium', isNew: true, range: ['long'], role: 'rifle',
    launch: { dmg: 55, dps: 110, mag: 10, reload: 3.26, chest: 2.9 }, legendary: { dmg: 64, dps: 128 }, infinite: { dmg: 67, dps: 120.6 },
    does: 'Fast-firing precision rifle with a thermal scope; standard issue for the Wall Warden bosses.',
    boss: 'Wall Warden Peely drops one: the surest way to get it.',
    use: ['The rarest gun: in 2.9% of chests and 0.41% of floor loot, so go for the boss.', 'The thermal scope finds players hiding in bushes and builds at range.', 'Take the long fights, then switch to a shotgun up close.'] },
  { id: 'stormbreaker', name: 'Stormbreaker', cls: 'marvel', ammo: 'None', isNew: true, rarity: 'Rare', range: ['close'], role: 'mobility',
    does: 'Double jump to fly with it, swing it, throw it, or slam down from the air. Its durability drains quickly.',
    where: 'Chests at Slurp Station and Rifted Relics.',
    use: ['Save flights for rotations: they burn durability fast.', 'A slam from the air finishes a fight you started from above.'] },
  { id: 'gambit', name: 'Gambit\'s Deck', cls: 'marvel', ammo: 'None', isNew: true, range: ['close', 'mid'], role: 'utility',
    does: 'Tap to throw homing explosive cards; hold to throw the whole deck. Adds a flipping double jump.',
    where: 'No set spot: loot every chest you pass.',
    use: ['Homing cards hit players hiding behind cover.', 'The flipping double jump is extra movement in a fight.'] },
  { id: 'cyclops', name: 'Cyclops\' Visor', cls: 'marvel', ammo: 'None', isNew: true, rarity: 'Rare', range: ['mid'], role: 'utility',
    does: 'Optic Blast beam on primary fire. The secondary Mega Blast is wide, damages structures, and knocks you backward.',
    infiniteFx: 'An Infinite version exists in Infinite Vaults.',
    where: 'Floor loot and chests around Rifted Relics and Hungry Heights.',
    use: ['Mega Blast breaks builds and cover.', 'Its knockback can push you out of a bad spot.'] },
];

// Items: kind (heal, shield, mobility, throwable, defense, gizmo), what they do as published; heal/shield amounts only where given.
export const ITEMS = [
  { id: 'wallwalkers', name: 'Wall Walkers', kind: 'mobility', isNew: true, rarity: 'Epic', does: 'Mechanical arms climb walls and objects for you while your hands stay free to shoot. Jump while sprinting for a giant leap.', use: 'Cling to a building or cliff and shoot from an angle nobody checks; escape a bad fight.' },
  { id: 'grappler', name: 'Grappler', kind: 'mobility', unvaulted: true, pocket: true, does: 'Grapple to where you aim. This season\'s pocket item (it may only be the pocket item in Zero Build).', use: 'Get out of a losing fight, or reach high ground fast.' },
  { id: 'shockwave', name: 'Shockwave Grenade', kind: 'mobility', unvaulted: true, rarity: 'Epic', does: 'Launches you (and anyone near it) through the air. A regular floor item this season.', use: 'Rotations and quick escapes.' },
  { id: 'crashpad', name: 'Crash Pad Jr.', kind: 'mobility', unvaulted: true, rarity: 'Uncommon', does: 'A pad that bounces you up. Fixed this season: sprint-jumping onto one as it opens launches you.', use: 'Get to high ground, or break a fall.' },
  { id: 'clinger', name: 'Clinger', kind: 'throwable', unvaulted: true, rarity: 'Uncommon', does: 'A sticky grenade that clings to what it hits, then explodes. Wall Warden Brite Bomber drops them.', use: 'Stick it to a player or their builds.' },
  { id: 'mist', name: 'FlowBerry Mist Grenade', kind: 'throwable', unvaulted: true, pocket: true, does: 'A returning pocket throwable. Epic hasn\'t published what it does this season.', use: '' },
  { id: 'bubblejr', name: 'Shield Bubble Jr.', kind: 'defense', unvaulted: true, does: 'A small bubble that blocks shots from outside it. The Battle Bus pocket item in Blitz Royale.', use: 'Heal safely in the open.' },
  { id: 'smallshield', name: 'Small Shield Potion', kind: 'shield', rarity: 'Uncommon', does: 'Shield. No longer stops at 50: minis now take you to 100.', use: 'Stack them: they fill you to 100 now.' },
  { id: 'shield', name: 'Shield Potion', kind: 'shield', rarity: 'Rare', does: 'A big shield potion.', use: 'Top up shield between fights.' },
  { id: 'bandage', name: 'Bandage', kind: 'heal', rarity: 'Common', does: 'Health. No longer stops at 75: Bandages now heal you to 100.', use: 'A real alternative to a Med Kit now.' },
  { id: 'medkit', name: 'Med Kit', kind: 'heal', rarity: 'Uncommon', does: 'Heals your health fully.', use: 'Full heal after a big fight.' },
  { id: 'slurp', name: 'Slurp Juice', kind: 'heal', unvaulted: true, rarity: 'Epic', does: 'Heals health, then shield, over time. Wall Warden Peely drops it.', use: 'Drink it and keep moving.' },
  { id: 'chugsplash', name: 'Chug Splash', kind: 'heal', unvaulted: true, rarity: 'Rare', does: 'Throw it to heal everyone in the splash.', use: 'Heal your squad in one throw.' },
  { id: 'chili', name: 'Chili Chug Splash', kind: 'heal', unvaulted: true, rarity: 'Epic', does: 'Heals 20 and gives a 60-second speed boost. Joey Caliente drops it.', use: 'Heal and rotate faster.' },
  { id: 'keg', name: 'Shield Keg', kind: 'shield', unvaulted: true, rarity: 'Rare', does: 'Drop it to give shield to everyone near it.', use: 'Shield up the whole squad at once.' },
  { id: 'crown', name: 'Victory Crown', kind: 'heal', does: 'Can\'t be carried or worn any more: picking one up uses it at once, fully restoring health and shield.', use: 'Grab it when you need a full heal.' },
  { id: 'anchor', name: 'Infinite Anchor', kind: 'gizmo', does: 'Protects your Run this match: if you\'re eliminated, you keep your Infinite level and starting loadout.', use: 'Use it before a risky match on a Run.' },
  { id: 'extractor', name: 'Deployable Extractor', kind: 'gizmo', does: 'Throw it to call an Extraction Crate anywhere and extract all your Sprites before it leaves. A Portable Extractor and a Sprite Locator are in the pool too.', use: 'Save your Sprites without running to an extraction point.' },
];

export const BOSSES = [
  { id: 'peely', name: 'Wall Warden Peely', poi: "Peely's Point", where: "Around the banana huts and Snack Shack (also seen at Flaming Fields and Pitcher's Pit).", drops: ['Wall Warden DMR', 'Slurp Juice'], tip: 'He hits hard at mid range with his own DMR: fight him from behind the huts, not across open ground.' },
  { id: 'britebomber', name: 'Wall Warden Brite Bomber', poi: "Pitcher's Pit", where: 'On the ridge above the sunken ballpark, or the streets beside it.', drops: ['Epic Shatterpoint Shotgun', 'Clingers'], tip: '' },
  { id: 'joey', name: 'Joey Caliente', poi: 'Flaming Fields', where: 'Liquid Regret Farms, in the parking lot below the chili pepper silos.', drops: ['Epic Last Gasp Pistol', 'Chili Chug Splash'], tip: '' },
];
export const SYSTEMS = [
  ['♾️ Infinite rarity', 'A tier above Legendary: the strongest versions of the season\'s weapons, only in Infinite Vaults and Infinite Towers. They stay sealed until an Infinite (a player on a winning Run) crashes into your match; then anyone can loot them. Outside a Run you can hold one Infinite weapon (two with a max-level Fin Sprite while you\'re an Infinite).'],
  ['🏃 Runs', 'Win to start a Run and become an Infinite. An elimination ends it unless you used an Infinite Anchor. You can pause by going back to the Lobby between matches. Ending another player\'s Run counts toward an elimination track with rewards every 10.'],
  ['🔨 Mjolnir', 'Sealed in a glowing gold crater between Hungry Heights and Rifted Relics, beside the stepped stone temple, until the first player in the world wins 22 matches in a row as an Infinite. After that, only players on a Run can lift it.'],
  ['🩹 Healing', 'Small Shield Potions now go to 100 shield and Bandages to 100 health. No Chug Jug or Flare Gun this season. Victory Crowns heal you fully as soon as you pick them up.'],
  ['🧚 Sprites', 'Stitchup (all heals heal more), Burdie (shares your healing with nearby squadmates), Durrry (find food in containers; food heals more), Maddival (a Shield Bubble Jr. when your shield breaks), Fin (hold two Infinite weapons at max level). Zero Point returns Dec 12.'],
  ['🗄️ Vaulted this season', 'Everything from Treasure Hunters, including the Hammer AR, Bundlebuss, Sentinel Pump, Gilded Dragoon, Lever Action and Frenzy Auto Shotguns, the Tactical and Machine SMGs, the Flint-Knock and Sidearm Pistols, Usopp\'s Slingshot and the One Piece items.'],
];
// Map extras placed from what's reported (bosses, Marvel spots, Mjolnir's crater): at their named place, a little apart.
export const EXTRAS = [
  { kind: 'boss', name: 'Wall Warden Peely', near: "Peely's Point", dx: 0, dy: -26, note: 'Drops the Wall Warden DMR and Slurp Juice.' },
  { kind: 'boss', name: 'Wall Warden Brite Bomber', near: "Pitcher's Pit", dx: 0, dy: -26, note: 'Drops an Epic Shatterpoint Shotgun and Clingers.' },
  { kind: 'boss', name: 'Joey Caliente', near: 'Flaming Fields', dx: 0, dy: -26, note: 'Liquid Regret Farms: drops an Epic Last Gasp Pistol and a Chili Chug Splash.' },
  { kind: 'marvel', name: 'Stormbreaker chests', near: 'Slurp Station', dx: 26, dy: 14, note: 'Stormbreaker turns up in chests here.' },
  { kind: 'marvel', name: 'Stormbreaker & Cyclops\' Visor', near: 'Rifted Relics', dx: 26, dy: 14, note: 'Both turn up in chests and floor loot here.' },
  { kind: 'marvel', name: 'Cyclops\' Visor', near: 'Hungry Heights', dx: 26, dy: 14, note: 'Floor loot and chests around here.' },
  { kind: 'mjolnir', name: 'Mjolnir (sealed)', between: ['Hungry Heights', 'Rifted Relics'], note: 'In a gold crater beside the stepped stone temple (roughly halfway). Sealed until someone wins 22 in a row as an Infinite.' },
];
