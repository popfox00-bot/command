// Writes the list of web/ files into web/sw.js, each with a hash of its content (so an update downloads only the
// files that changed: sw.js copies the rest from the last version's cache), and a hash of them all as the cache
// version. The big on-device models (LAZY) aren't listed: they're cached the first time they're used, in a cache
// of their own named by their content, kept across updates. `npm run precache`. test/web.test.js fails if stale.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';

export const WEB = resolve(import.meta.dirname, '../web');
const SKIP = new Set(['sw.js', '.DS_Store']);
/** Folders cached when first used (on-device models: face, pose, cut-outs, text recognition, upscaling). */
export const LAZY = ['vendor/mediapipe/', 'vendor/face/', 'vendor/tesseract/', 'apps/world/lazy/', 'apps/gta/lazy/'];
const isLazy = (rel) => LAZY.some((d) => `${rel}/`.startsWith(d));

export function listWebFiles(dir = WEB, { lazy = false } = {}) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    // (The on-device AI engine (22 MB): cached the first time it's used, not by everyone (sw.js keeps it then).)
    if (['vendor/transformers'].includes(relative(WEB, p).split('\\').join('/'))) continue; // (the on-device AI: cached when first used)
    const rel = relative(WEB, p).split('\\').join('/');
    if (statSync(p).isDirectory()) { if (lazy || !LAZY.includes(`${rel}/`)) out.push(...listWebFiles(p, { lazy })); } else if (!lazy || isLazy(rel)) out.push(rel);
  }
  return out;
}

const hashOf = (f) => createHash('sha256').update(readFileSync(join(WEB, f))).digest('hex').slice(0, 12);
export function buildManifest() {
  // config.js is rewritten at deploy time, so it doesn't count toward the version (nor gets a hash: always fetched).
  const files = listWebFiles();
  const hashes = {}; for (const f of files) if (f !== 'config.js') hashes[f] = hashOf(f);
  const version = createHash('sha256').update(JSON.stringify(hashes)).digest('hex').slice(0, 12);
  const lazyFiles = listWebFiles(WEB, { lazy: true }).filter(isLazy);
  const lazy = { version: createHash('sha256').update(JSON.stringify(lazyFiles.map((f) => [f, hashOf(f)]))).digest('hex').slice(0, 12), folders: LAZY };
  return { version, files, hashes, lazy };
}

export function renderSw(manifest, sw = readFileSync(join(WEB, 'sw.js'), 'utf8')) {
  const block = `/* PRECACHE:BEGIN */\nconst PRECACHE = ${JSON.stringify(manifest, null, 2)};\n/* PRECACHE:END */`;
  return sw.replace(/\/\* PRECACHE:BEGIN \*\/[\s\S]*?\/\* PRECACHE:END \*\//, block);
}

/** web/version-now.js: just the running version's number, for the home screen (the whole history, version.js, is
 * loaded only when it's opened). Written from version.js's newest entry. */
export function renderVersionNow() {
  const v = readFileSync(join(WEB, 'version.js'), 'utf8').match(/\{ v: '([^']+)'/)[1];
  return `// The version running now (written by \`npm run precache\` from version.js's newest entry: don't edit by hand).\nexport const VERSION = '${v}';\n`;
}

if (process.argv[1] === import.meta.filename) {
  writeFileSync(join(WEB, 'version-now.js'), renderVersionNow());
  const manifest = buildManifest();
  writeFileSync(join(WEB, 'sw.js'), renderSw(manifest));
  console.log(`sw.js: ${manifest.files.length} files, version ${manifest.version}`);
}
