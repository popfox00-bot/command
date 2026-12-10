// Builds web/lib/icons.js (`npm run ui-icons`) from lucide-static's SVGs: every icon lib/app-look.js names, and the
// ones listed in web/lib/icon-names.json. Only those go into the app.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LOOK } from '../web/lib/app-look.js';
import { EMOJI_ICONS } from '../web/lib/emoji-map.js';
const ROOT = resolve(import.meta.dirname, '..');
const dir = resolve(ROOT, 'node_modules/lucide-static/icons');
const names = [...new Set([...Object.values(LOOK).map(([g]) => g), ...Object.values(EMOJI_ICONS), ...JSON.parse(readFileSync(resolve(ROOT, 'web/lib/icon-names.json'), 'utf8'))])].sort();
const body = names.map((n) => {
  const svg = readFileSync(`${dir}/${n}.svg`, 'utf8');
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '').replace(/\s*\n\s*/g, '').replace(/\s+\/>/g, '/>').trim();
  if (/style=|on\w+=|<script/i.test(inner)) throw new Error(`unexpected content in ${n}`);
  return `  '${n}': '${inner.replace(/'/g, "\\'")}',`;
}).join('\n');
writeFileSync(resolve(ROOT, 'web/lib/icons.js'), `// The app's icons: line icons from Lucide (https://lucide.dev; ISC License, © Lucide Contributors; portions © Cole
// Bemis, Feather, MIT), only the ones used: each icon's SVG contents (24 × 24, drawn in currentColor). Made by
// \`npm run ui-icons\` (scripts/build-ui-icons.mjs) from lib/app-look.js and lib/icon-names.json; don't edit by hand.
export const ICONS = {
${body}
};
`);
console.log(`web/lib/icons.js: ${names.length} icons`);
