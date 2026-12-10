// Law School's admissions numbers: every ABA-approved school's Standard 509 figures (2025 entering class) from
// OpenLawPrep's cleaned dataset of the ABA's disclosures (MIT; github.com/tianenniu4/aba-law-school-data), written to
// web/apps/lawschool/aba509.js. Run: node scripts/build-aba509.mjs <path to openlawprep-aba509-2025.csv>.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rows = []; let row = []; let cell = ''; let q = false; const text = readFileSync(process.argv[2], 'utf8');
for (let i = 0; i < text.length; i++) {
  const ch = text[i];
  if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
  if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (ch !== '\r') cell += ch;
}
if (cell || row.length) { row.push(cell); rows.push(row); }
const [head, ...data] = rows; const col = (r, k) => r[head.indexOf(k)] ?? '';
const n = (v) => (v === '' ? null : Number(v));
// ("Denver, University of" → "University of Denver")
const plain = (name) => { const m = name.match(/^(.*?),\s*(The\s+)?(University of|College of)$/i); return m ? `${m[3]} ${m[1]}`.replace(/^the /i, '') : name.replace(/^(.*), The$/i, 'The $1'); };
const out = data.filter((r) => col(r, 'name')).map((r) => ({
  id: col(r, 'slug'), name: plain(col(r, 'name')), state: col(r, 'state'), city: col(r, 'city'),
  accept: n(col(r, 'acceptance_rate')), apps: n(col(r, 'applications')), offers: n(col(r, 'offers')),
  lsat: [n(col(r, 'lsat_25')), n(col(r, 'lsat_50')), n(col(r, 'lsat_75'))], gpa: [n(col(r, 'ugpa_25')), n(col(r, 'ugpa_50')), n(col(r, 'ugpa_75'))],
  tuition: n(col(r, 'tuition')), tuitionOut: n(col(r, 'tuition_nonresident')), bar: n(col(r, 'bar_first_time_rate')), grantPct: n(col(r, 'grant_pct_receiving')), grant50: n(col(r, 'grant_ft_50')),
}));
writeFileSync(resolve(import.meta.dirname, '../web/apps/lawschool/aba509.js'),
  `// Every ABA-approved law school's admissions numbers: its Standard 509 disclosure for the 2025 entering class, as
// filed with the ABA (via OpenLawPrep's cleaned dataset, MIT License, github.com/tianenniu4/aba-law-school-data).
// Written by scripts/build-aba509.mjs: don't edit by hand. null: not reported.
export const YEAR = 2025;
export const SCHOOLS = ${JSON.stringify(out)};
`);
console.log(out.length, 'schools');
