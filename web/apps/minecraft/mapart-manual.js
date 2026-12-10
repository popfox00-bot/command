// Map Art Builder → the instruction book every add-on carries, the same in each whatever the art: type /manual (a
// custom command, from the pack's script) or /function manual and a written book with every command drops at your
// feet. The book is an item in a one-block structure (mystructure:mapart_manual, little-endian NBT) that the command
// loads where you stand. Pure: its files are made here; mapart-core.js puts them in each add-on.

/** The book's title and author, and its pages (Bedrock books hold up to 256 characters a page; § codes style it). */
export const TITLE = 'Map Art Manual';
export const AUTHOR = 'Command';
export const PAGES = [
  '§l§1MAP ART MANUAL§r\n\nHow to build the art from Command\'s Map Art Builder in your world: an add-on file for each picture, or codes with the permanent add-on.\n\nType §l/manual§r any time for a new copy of this book.',
  '§lBEFORE YOU START§r\n\n1. Open the .mcaddon file with Minecraft.\n2. Edit the world: Behavior Packs, activate the Map Art pack.\n3. Game settings: turn on Cheats.\n4. Open the world again after adding new art.',
  '§lBUILD THE ART§r\n\n§l/function mapart/NAME§r\n\nNAME is the art\'s name (shown when you make the add-on). Type §l/function mapart/§r and the list shows every art you\'ve added.',
  '§lBIG ART: PARTS§r\n\nBig art builds in parts:\n§l/function mapart/NAME/part1§r\nthen part2, part3 and on.\nRun each in order from the same spot, or make the add-on with anchor coordinates.',
  '§lWHEN IT\'S BUILT§r\n\n§l/function mapart/NAME/done§r\n\nRemoves the temporary ticking areas the build used to load far chunks. Run it after the last part.',
  '§lWHERE IT BUILDS§r\n\nNo anchor: flat art is centred on you, a wall goes 4 blocks north (face north), a 3D model sits at your feet.\n\nWith anchor coordinates: always at that exact spot.',
  '§lIF SOMETHING\'S MISSING§r\n\nWait 5 seconds and run the same part again: far chunks load first. Running it again is safe.\n\nToo many ticking areas:\n§l/tickingarea list§r\n§l/tickingarea remove NAME§r',
  '§lCODES§r\n\nWith the permanent Map Art (codes) add-on, no new file for each picture. Copy the code from Command and type:\n§l/mapart:build CODE§r\nIt builds where you stand.',
  '§lCODES IN PIECES§r\n\nA long code comes in pieces (1.3.…, 2.3.…). Type each with §l/mapart:build§r, in any order: it builds when the last is in.\n§l/mapart:status§r what\'s in\n§l/mapart:clear§r start again',
  '§lBY HAND§r\n\nEach 64 × 64 tile:\n§l/structure load mystructure:mapart_NAME_ROW_COL ~ ~ ~§r\n\n§lTHIS BOOK§r\n§l/manual§r\nor §l/function manual§r',
];
/** The structure the book is kept in, and its file in the pack. */
export const STRUCTURE = 'mystructure:mapart_manual';
export const STRUCTURE_FILE = 'structures/mapart_manual.mcstructure';

import { V, nbt } from './nbt.js';
const enc = new TextEncoder();

/** The written book as an item stack (Bedrock's names). */
const bookItem = () => [
  ['Name', V.string('minecraft:written_book')], ['Count', V.byte(1)], ['Damage', V.short(0)], ['WasPickedUp', V.byte(0)],
  ['tag', V.compound([
    ['pages', V.list('compound', PAGES.map((text) => [['photoname', V.string('')], ['text', V.string(text)]]))],
    ['title', V.string(TITLE)], ['author', V.string(AUTHOR)], ['generation', V.int(0)], ['xuid', V.long(0)],
  ])],
];

/** The book's structure: one block of space (the world left as it is) with the book lying in it, ready to pick up. */
export function manualStructure() {
  const entity = [
    ['identifier', V.string('minecraft:item')], ['definitions', V.list('string', ['+minecraft:item'])],
    ['Pos', V.list('float', [0.5, 0.25, 0.5])], ['Motion', V.list('float', [0, 0, 0])], ['Rotation', V.list('float', [0, 0])],
    ['UniqueID', V.long(-2401053088876216319n)], ['Age', V.short(0)], ['Health', V.short(5)], ['OnGround', V.byte(1)], ['Invulnerable', V.byte(0)], ['Persistent', V.byte(1)],
    ['Item', V.compound(bookItem())],
  ];
  return nbt([
    ['format_version', V.int(1)],
    ['size', V.list('int', [1, 1, 1])],
    ['structure', V.compound([
      ['block_indices', V.list('list', [['int', [-1]], ['int', [-1]]])],
      ['entities', V.list('compound', [entity])],
      ['palette', V.compound([['default', V.compound([['block_palette', V.list('compound', [])], ['block_position_data', V.compound([])]])]])],
    ])],
    ['structure_world_origin', V.list('int', [0, 0, 0])],
  ]);
}

/** /function manual: the book where you stand. */
export const MANUAL_FUNCTION = `structure load ${STRUCTURE} ~ ~ ~\nsay Here's the Map Art manual: pick up the book at your feet.\n`;

/** The pack's script: /manual (mapart:manual), the book at the player's feet. Registered once (another Map Art pack may already have). */
export const MANUAL_SCRIPT = `// Map Art: /manual gives the instruction book (the same in every Map Art add-on).
import { system, CommandPermissionLevel, CustomCommandStatus } from '@minecraft/server';

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
  try {
    customCommandRegistry.registerCommand(
      { name: 'mapart:manual', description: 'Get the Map Art instruction book', permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false },
      (origin) => {
        const player = origin.sourceEntity ?? origin.initiator;
        if (!player) return { status: CustomCommandStatus.Failure, message: 'Run /manual as a player.' };
        system.run(() => { try { player.runCommand('structure load ${STRUCTURE} ~ ~ ~'); } catch (e) { console.warn('Map Art manual: ' + e); } });
        return { status: CustomCommandStatus.Success, message: 'Here is the Map Art manual: pick up the book at your feet.' };
      });
  } catch (e) { /* (already registered by another Map Art pack: that one answers /manual) */ }
});
`;

/** The script module's version of @minecraft/server (custom commands). */
export const SERVER_VERSION = '2.0.0';
/** Adds the manual to an add-on: its files (under `folder`) and the manifest's script module. */
export function addManual(files, folder, manifest, uuid) {
  files.push({ name: folder + STRUCTURE_FILE, data: manualStructure() });
  files.push({ name: `${folder}functions/manual.mcfunction`, data: enc.encode(MANUAL_FUNCTION) });
  files.push({ name: `${folder}scripts/main.js`, data: enc.encode(MANUAL_SCRIPT) });
  manifest.modules.push({ type: 'script', language: 'javascript', uuid: uuid(), version: [1, 0, 0], entry: 'scripts/main.js' });
  manifest.dependencies = [{ module_name: '@minecraft/server', version: SERVER_VERSION }];
}
