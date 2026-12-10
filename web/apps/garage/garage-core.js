// Garage, its data and sums (no page, so it can be tested): your vehicles; each one's details (built in for the
// 2013 Volvo S60 T5, and looked up the first time from NHTSA's free vehicle database: the VIN decoded, recalls, crash
// ratings); its maintenance schedule (each job's interval in miles and months, when it was last done, when it's next
// due); and its parts, each with where it is (a point on the 3D model) and how to find it.

export const KEY = 'cc.garage';
const NHTSA_VPIC = 'https://vpic.nhtsa.dot.gov/api/vehicles';
const NHTSA_API = 'https://api.nhtsa.gov';

// ---- the 2013 Volvo S60 T5, built in ----
/** Volvo's schedule for it (service every 10,000 miles or 12 months), plus a few jobs owners commonly add. */
const S60_SCHEDULE = [
  ['oil', 'Engine oil and filter', 10000, 12, 'Full synthetic 5W-30 meeting Volvo VCC RBS0-2AE (ACEA A5/B5); about 5.8 qt with the filter (check the owner\'s manual).'],
  ['inspect', 'Volvo service inspection', 10000, 12, 'Brakes, suspension, steering, exhaust, belts, hoses, lights, fluids; reset the service reminder.'],
  ['rotate', 'Tire rotation', 10000, 12, 'Front to back on the same side; lug nuts 103 ft-lb (140 Nm).'],
  ['cabin', 'Cabin air filter', 20000, 24, 'Behind the glovebox (passenger side). Sooner in dusty or polluted areas.'],
  ['brakefluid', 'Brake fluid', 0, 24, 'DOT 4 (Volvo specification); flush every 2 years whatever the mileage.'],
  ['airfilter', 'Engine air filter', 30000, 36, 'In the air box in the engine bay.'],
  ['plugs', 'Spark plugs', 60000, 72, 'Five, under the engine cover; replace the ignition coils\' boots if cracked.'],
  ['transfluid', 'Transmission fluid (drain and fill)', 60000, 72, 'Volvo calls it lifetime fluid; many owners drain and fill the Aisin TF-80SC every 50–60k miles (Volvo AW-1 fluid).', true],
  ['pcv', 'PCV / oil trap check', 60000, 72, 'A known weak spot on the 5-cylinder: a whistle or oil leaks can mean a clogged oil trap.', true],
  ['timing', 'Timing belt, tensioner, idler and water pump', 120000, 120, 'Belt-driven 2.5T (B5254T7): every 120,000 miles or 10 years, whichever first. Replace the accessory belt and water pump at the same time.'],
  ['coolant', 'Engine coolant', 150000, 120, 'Volvo coolant (blue, VCS); top up only with the same type.', true],
  ['wipers', 'Wiper blades', 0, 12, 'Every year or when they streak.'],
  ['battery', 'Battery test', 0, 12, 'Test each year after 4 years old (an AGM battery, H7 / group 94R).'],
];
const S60 = {
  id: 'volvo-s60-2013-t5', year: 2013, make: 'Volvo', model: 'S60', trim: 'T5', builtIn: true, color: '#2c4a6e',
  specs: [
    ['Engine', '2.5 L turbocharged inline-5 (B5254T7), 250 hp, 266 lb-ft'],
    ['Transmission', '6-speed automatic (Geartronic, Aisin TF-80SC), front-wheel drive'],
    ['Fuel', 'Premium unleaded (91+) recommended; 17.8 gal tank'],
    ['Engine oil', 'Full synthetic 5W-30, VCC RBS0-2AE, about 5.8 qt with filter'],
    ['Tires', '235/45 R17 (or 235/40 R18); pressures on the driver\'s door jamb'],
    ['Lug nut torque', '103 ft-lb (140 Nm)'],
    ['Battery', 'AGM, H7 / group 94R, in the engine bay (driver side)'],
    ['Timing belt', 'Every 120,000 miles or 10 years'],
  ],
};

/** A general schedule, for a vehicle with none of its own (adjust any job's interval). */
const GENERIC_SCHEDULE = [
  ['oil', 'Engine oil and filter', 7500, 12, 'Check the owner\'s manual for the oil type and interval (5,000 miles for severe driving).'],
  ['rotate', 'Tire rotation', 7500, 12, ''],
  ['inspect', 'Inspection (brakes, belts, hoses, lights)', 15000, 12, ''],
  ['cabin', 'Cabin air filter', 15000, 12, ''],
  ['airfilter', 'Engine air filter', 30000, 36, ''],
  ['brakefluid', 'Brake fluid', 0, 36, ''],
  ['coolant', 'Engine coolant', 100000, 60, ''],
  ['transfluid', 'Transmission fluid', 60000, 72, ''],
  ['plugs', 'Spark plugs', 100000, 120, ''],
  ['wipers', 'Wiper blades', 0, 12, ''],
  ['battery', 'Battery test', 0, 12, ''],
];

// ---- parts: where each is on the model (x: rear −2.3 → front 2.3; y: up from the ground; z: driver side − → passenger +) ----
const P = (id, name, system, pos, where, also = []) => ({ id, name, system, pos, where, also });
export const PARTS = [
  P('engine', 'Engine', 'Engine', [1.5, 0.72, 0], 'Across the engine bay, under the plastic cover.', ['motor', 'block']),
  P('oilfilter', 'Oil filter', 'Engine', [1.62, 0.98, 0.12], 'A cartridge in a housing on top of the engine, at the front (unscrew the cap from above).', ['oil']),
  P('oilcap', 'Oil filler cap', 'Engine', [1.5, 1.0, -0.12], 'On the engine cover; this car has no dipstick: check the level in the car\'s menu.', ['oil fill', 'dipstick']),
  P('plugs', 'Spark plugs and ignition coils', 'Engine', [1.45, 1.0, 0], 'Five in a row under the engine cover, each under its coil.', ['spark plug', 'coil', 'coils']),
  P('timing', 'Timing belt', 'Engine', [1.5, 0.72, 0.58], 'At the passenger-side end of the engine, behind the cover.', ['cam belt', 'water pump']),
  P('belt', 'Accessory (serpentine) belt', 'Engine', [1.58, 0.55, 0.55], 'Passenger-side end of the engine, below the timing cover.', ['serpentine', 'drive belt', 'alternator belt']),
  P('pcv', 'PCV oil trap', 'Engine', [1.38, 0.62, -0.18], 'Under the intake manifold, at the back of the engine.', ['oil trap', 'breather']),
  P('thermostat', 'Thermostat', 'Cooling', [1.55, 0.82, 0.42], 'In its housing at the passenger end of the engine.', []),
  P('coolant', 'Coolant reservoir', 'Cooling', [1.32, 0.92, -0.68], 'Driver side of the engine bay, near the windshield: a translucent tank.', ['antifreeze', 'expansion tank']),
  P('radiator', 'Radiator', 'Cooling', [2.12, 0.6, 0], 'At the very front, behind the grille.', []),
  P('battery', 'Battery', 'Electrical', [1.78, 0.82, -0.58], 'Front of the engine bay, driver side, under a cover.', ['12v']),
  P('fusehood', 'Fuse box (engine bay)', 'Electrical', [1.6, 0.94, -0.55], 'Driver side of the engine bay, beside the battery.', ['fuses', 'relay']),
  P('fusecabin', 'Fuse box (inside)', 'Electrical', [0.42, 0.6, -0.86], 'Under the dash on the driver side, behind a panel.', ['fuses']),
  P('obd', 'OBD-II diagnostic port', 'Electrical', [0.55, 0.52, -0.42], 'Under the dash, above the driver\'s pedals.', ['obd2', 'scanner', 'diagnostic']),
  P('airfilter', 'Engine air filter', 'Intake', [1.92, 0.85, 0.42], 'In the air box at the front of the engine bay.', ['air box', 'intake']),
  P('cabin', 'Cabin air filter', 'Climate', [0.62, 0.68, 0.48], 'Behind the glovebox on the passenger side.', ['pollen filter', 'hvac filter']),
  P('brakefluid', 'Brake fluid reservoir', 'Brakes', [1.02, 0.96, -0.62], 'Driver side of the engine bay, at the back, by the windshield.', ['master cylinder']),
  P('brakefl', 'Front brakes (driver side)', 'Brakes', [1.39, 0.33, -0.78], 'Behind the front-left wheel: pads, rotor and caliper.', ['brake pads', 'rotor', 'caliper', 'brakes']),
  P('brakefr', 'Front brakes (passenger side)', 'Brakes', [1.39, 0.33, 0.78], 'Behind the front-right wheel.', ['brake pads', 'rotor', 'caliper', 'brakes']),
  P('brakerl', 'Rear brakes (driver side)', 'Brakes', [-1.39, 0.33, -0.78], 'Behind the rear-left wheel (an electric parking brake works these).', ['brake pads', 'rotor', 'parking brake', 'brakes']),
  P('brakerr', 'Rear brakes (passenger side)', 'Brakes', [-1.39, 0.33, 0.78], 'Behind the rear-right wheel.', ['brake pads', 'rotor', 'brakes']),
  P('trans', 'Transmission', 'Drivetrain', [1.32, 0.48, -0.36], 'Driver-side end of the engine, low down.', ['gearbox', 'transmission fluid']),
  P('fuelpump', 'Fuel pump and filter', 'Fuel', [-0.85, 0.35, 0.1], 'In the fuel tank, under the rear seat (reached from inside).', ['fuel filter']),
  P('washer', 'Washer fluid filler', 'Body', [1.98, 0.75, 0.66], 'Passenger side at the front of the engine bay (blue cap).', ['windshield washer']),
  P('wipers', 'Wiper blades', 'Body', [0.98, 1.06, 0], 'At the bottom of the windshield.', ['wiper']),
  P('headlights', 'Headlights', 'Lights', [2.18, 0.8, 0.62], 'At the front corners; bulbs from the engine bay behind each light.', ['headlight bulb', 'lights']),
  P('taillights', 'Tail lights', 'Lights', [-2.22, 0.95, 0.62], 'At the rear corners; bulbs from inside the trunk.', ['tail light', 'brake light']),
  P('cat', 'Catalytic converter', 'Exhaust', [0.95, 0.24, 0.12], 'Under the car, just behind the engine.', ['exhaust']),
  P('muffler', 'Muffler', 'Exhaust', [-2.0, 0.25, 0.42], 'Under the back of the car, passenger side.', ['exhaust']),
  P('spare', 'Spare tire, jack and tools', 'Body', [-1.88, 0.55, 0], 'Under the trunk floor.', ['jack', 'spare']),
  P('tires', 'Tires', 'Wheels', [1.39, 0.33, 0.93], 'Four; rotate every 10,000 miles.', ['tire', 'wheel', 'tyre']),
];
/** Parts as a vehicle has them (the same places for every car; its own notes for the S60). */
export const partsFor = () => PARTS;
/** Parts matching a search (name, its other names, its system), best first. */
export function searchParts(q, parts = PARTS) {
  const t = String(q ?? '').trim().toLowerCase(); if (!t) return [];
  const score = (p) => { const n = p.name.toLowerCase(); if (n === t) return 0; if (n.startsWith(t)) return 1; if (n.includes(t)) return 2; if (p.also.some((a) => a.includes(t) || t.includes(a))) return 3; if (p.system.toLowerCase().includes(t)) return 4; return 9; };
  return parts.map((p) => [score(p), p]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
}
/** Where to buy a part for a vehicle: [[label, url]]. */
export function partLinks(v, part) {
  return [['FCP Euro', `https://www.fcpeuro.com/search?q=${encodeURIComponent(`${v.make} ${v.model} ${part.name}`)}`], ['RockAuto', `https://www.rockauto.com/en/partsearch/?q=${encodeURIComponent(`${v.year} ${v.make} ${v.model} ${part.name}`)}`]];
}
const YT = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
const isVolvoP3 = (v) => /volvo/i.test(v.make) && /^(s60|v60|xc60|s80|v70|xc70)$/i.test(v.model) && v.year >= 2011 && v.year <= 2018;
/**
 * Three DIY video options for a part on YouTube: the job for this exact vehicle, where the part is and how to get to it,
 * and guides from the same platform (Volvo's P3 cars share most parts) or common problems. → [{ title, sub, url }].
 */
export function videosFor(v, part) {
  const car = `${v.year} ${v.make} ${v.model}${v.trim ? ` ${v.trim}` : ''}`; const p = part.name.replace(/\s*\(.*\)$/, '');
  return [
    { title: `Replace or service: ${p}`, sub: car, url: YT(`${car} ${p} replacement DIY`) },
    { title: `Where it is and how to reach it`, sub: `${v.make} ${v.model} ${p}`, url: YT(`${v.make} ${v.model} ${p} location removal`) },
    isVolvoP3(v) ? { title: 'Same-platform guides (Volvo P3)', sub: 'S60 · V60 · XC60 · S80 · XC70, 2011–2018', url: YT(`Volvo P3 S60 V60 XC60 ${p} DIY`) } : { title: 'Common problems and tips', sub: `${v.make} ${v.model}`, url: YT(`${v.make} ${v.model} ${p} problems tips`) },
  ];
}
/** A YouTube video's id from a link (watch, youtu.be, shorts, embed), or null. */
export function youTubeId(url) {
  const m = String(url ?? '').trim().match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : null;
}

// ---- vehicles ----
const schedOf = (list) => list.map(([id, name, miles, months, note, extra]) => ({ id, name, miles, months, note, extra: !!extra, last: null }));
/** A new vehicle: { id, year, make, model, trim, vin, miles, color, specs, schedule, log, info }. */
export function newVehicle({ year, make, model, trim = '', vin = '', miles = 0 }, id = `v${Date.now().toString(36)}`) {
  // (videos: links to YouTube videos kept for a part: { partId: [{ id, title }] }.)
  const s60 = Number(year) === 2013 && /volvo/i.test(make) && /^s60$/i.test(String(model).trim()) && /t5/i.test(trim);
  return { id: s60 ? S60.id : id, year: Number(year), make: String(make).trim(), model: String(model).trim(), trim: String(trim).trim(), vin: String(vin).trim().toUpperCase(), miles: Number(miles) || 0, color: s60 ? S60.color : '#7a7f87', builtIn: s60, specs: s60 ? S60.specs.map((x) => [...x]) : [], schedule: schedOf(s60 ? S60_SCHEDULE : GENERIC_SCHEDULE), log: [], info: null, videos: {} };
}
/** The garage kept: { vehicles, current }; the S60 there to start with. */
export function loadGarage(raw) {
  const g = raw && Array.isArray(raw.vehicles) ? raw : null;
  if (g && g.vehicles.length) return { vehicles: g.vehicles, current: g.vehicles.some((v) => v.id === g.current) ? g.current : g.vehicles[0].id };
  const v = newVehicle({ year: 2013, make: 'Volvo', model: 'S60', trim: 'T5', miles: 0 });
  return { vehicles: [v], current: v.id };
}
export const nameOf = (v) => `${v.year} ${v.make} ${v.model}${v.trim ? ` ${v.trim}` : ''}`;

// ---- the schedule: when each job is next due ----
const addMonths = (ms, m) => { const d = new Date(ms); d.setMonth(d.getMonth() + m); return d.getTime(); };
/**
 * One job's state at `miles` and `now`: { status: 'overdue' | 'soon' | 'ok' | 'unknown', dueMiles, dueAt, milesLeft,
 * daysLeft }. Never done: due from 0 miles (and unknown by date). "Soon": within 1,000 miles or 30 days.
 */
export function dueOf(job, miles, now = Date.now()) {
  const last = job.last; const dueMiles = job.miles ? (last?.miles ?? 0) + job.miles : null;
  const dueAt = job.months && last?.at ? addMonths(last.at, job.months) : null;
  const milesLeft = dueMiles != null ? dueMiles - miles : null; const daysLeft = dueAt != null ? Math.round((dueAt - now) / 86400000) : null;
  if (!last && dueMiles == null) return { status: 'unknown', dueMiles, dueAt, milesLeft, daysLeft };
  const over = (milesLeft != null && milesLeft < 0) || (daysLeft != null && daysLeft < 0);
  const soon = (milesLeft != null && milesLeft <= 1000) || (daysLeft != null && daysLeft <= 30);
  return { status: over ? 'overdue' : soon ? 'soon' : last || dueMiles != null ? 'ok' : 'unknown', dueMiles, dueAt, milesLeft, daysLeft };
}
const RANK = { overdue: 0, soon: 1, unknown: 2, ok: 3 };
/** The schedule, most urgent first: [{ job, due }]. */
export function scheduleOf(v, now = Date.now()) {
  return v.schedule.map((job) => ({ job, due: dueOf(job, v.miles, now) })).sort((a, b) => RANK[a.due.status] - RANK[b.due.status] || (a.due.milesLeft ?? 1e9) - (b.due.milesLeft ?? 1e9));
}
/** A job done: at `miles` on `at` (and the vehicle's mileage brought up to it); a line in its log. */
export function markDone(v, jobId, { miles = v.miles, at = Date.now(), note = '' } = {}) {
  const job = v.schedule.find((j) => j.id === jobId); if (!job) return v;
  job.last = { miles: Number(miles) || 0, at };
  v.miles = Math.max(v.miles, Number(miles) || 0);
  v.log.unshift({ id: `l${at.toString(36)}`, job: job.id, name: job.name, miles: job.last.miles, at, note });
  return v;
}
/** A job's interval in words: "Every 10,000 mi or 12 months". */
export const intervalText = (j) => `Every ${[j.miles ? `${j.miles.toLocaleString('en-US')} mi` : null, j.months ? `${j.months % 12 === 0 && j.months >= 24 ? `${j.months / 12} years` : `${j.months} months`}` : null].filter(Boolean).join(' or ')}`;

// ---- NHTSA (free, no key): the first look-up ----
export const urls = {
  vin: (vin) => `${NHTSA_VPIC}/DecodeVinValues/${encodeURIComponent(vin)}?format=json`,
  recalls: (v) => `${NHTSA_API}/recalls/recallsByVehicle?make=${encodeURIComponent(v.make)}&model=${encodeURIComponent(v.model)}&modelYear=${v.year}`,
  ratings: (v) => `${NHTSA_API}/SafetyRatings/modelyear/${v.year}/make/${encodeURIComponent(v.make)}/model/${encodeURIComponent(v.model)}`,
};
/** Details from a decoded VIN (vPIC's DecodeVinValues): [[label, value]]. */
export function vinSpecs(json) {
  const r = json?.Results?.[0] ?? {}; const out = [];
  const add = (label, ...keys) => { const v = keys.map((k) => String(r[k] ?? '').trim()).filter((x) => x && x !== 'Not Applicable').join(' '); if (v) out.push([label, v]); };
  add('Trim', 'Trim', 'Series'); add('Body', 'BodyClass'); add('Engine', 'DisplacementL', 'EngineCylinders', 'EngineConfiguration'); add('Horsepower', 'EngineHP');
  add('Fuel', 'FuelTypePrimary'); add('Drive', 'DriveType'); add('Transmission', 'TransmissionStyle', 'TransmissionSpeeds'); add('Built in', 'PlantCity', 'PlantCountry');
  return { specs: out, year: Number(r.ModelYear) || null, make: r.Make ? r.Make.charAt(0) + r.Make.slice(1).toLowerCase() : '', model: r.Model ?? '', trim: r.Trim ?? '' };
}
/** Recalls (NHTSA): [{ id, date, component, summary, remedy }]. */
export const recallsOf = (json) => (json?.results ?? json?.Results ?? []).map((r) => ({ id: r.NHTSACampaignNumber ?? '', date: r.ReportReceivedDate ?? '', component: r.Component ?? '', summary: r.Summary ?? '', remedy: r.Remedy ?? '' }));
/** Overall crash rating (stars) from NHTSA's SafetyRatings (the first variant), or null. */
export const ratingOf = (json) => { const r = json?.Results?.[0]; return r ? { overall: r.OverallRating ?? null, description: r.VehicleDescription ?? '', id: r.VehicleId ?? null } : null; };

// ---- costs: fill-ups and other expenses, what they add up to, and what a receipt says ----
export const EXPENSE_KINDS = ['Service', 'Parts', 'Repair', 'Insurance', 'Registration', 'Tolls & parking', 'Wash', 'Other'];
/** A fill-up: { id, at, miles, gallons, cost, full (a full tank: miles per gallon counted from it) }. */
export const newFill = ({ at = Date.now(), miles, gallons, cost, full = true }, id = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`) => ({ id, at, miles: Number(miles) || 0, gallons: Number(gallons) || 0, cost: Number(cost) || 0, full });
/** Another expense: { id, at, kind, amount, note, receipt (a photo's key on this device, or null) }. */
export const newExpense = ({ at = Date.now(), kind = 'Other', amount, note = '', receipt = null }, id = `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`) => ({ id, at, kind, amount: Number(amount) || 0, note: String(note).trim(), receipt });
/**
 * Miles per gallon, fill-up to fill-up (full tanks: the miles since the last full tank over the gallons put in since).
 * → { points: [{ at, miles, mpg }], avg, best, worst }.
 */
export function mpgOf(fills = []) {
  const f = [...fills].filter((x) => x.miles > 0).sort((a, b) => a.miles - b.miles); const points = [];
  let lastFull = null; let gal = 0;
  for (const x of f) {
    gal += x.gallons;
    if (x.full) { if (lastFull && gal > 0 && x.miles > lastFull.miles) points.push({ at: x.at, miles: x.miles, mpg: Math.round(((x.miles - lastFull.miles) / gal) * 10) / 10 }); lastFull = x; gal = 0; }
  }
  const ms = points.map((p) => p.mpg); const span = points.length ? points[points.length - 1].miles - (f.find((x) => x.full)?.miles ?? 0) : 0;
  const gals = f.filter((x) => x.miles > (f.find((y) => y.full)?.miles ?? Infinity)).reduce((s, x) => s + x.gallons, 0);
  return { points, avg: span > 0 && gals > 0 ? Math.round((span / gals) * 10) / 10 : null, best: ms.length ? Math.max(...ms) : null, worst: ms.length ? Math.min(...ms) : null };
}
/** What it's cost: each of the last `months` months (fuel, other), the totals, and the cost per mile over the miles logged. */
export function costsOf(v, { now = Date.now(), months = 12 } = {}) {
  const fills = v.fuel ?? []; const other = v.expenses ?? [];
  const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const end = new Date(now); const list = [];
  for (let i = months - 1; i >= 0; i--) { const d = new Date(end.getFullYear(), end.getMonth() - i, 1); list.push({ key: keyOf(d.getTime()), label: d.toLocaleDateString('en-US', { month: 'short' }), fuel: 0, other: 0 }); }
  const by = new Map(list.map((m) => [m.key, m]));
  for (const f of fills) { const m = by.get(keyOf(f.at)); if (m) m.fuel += f.cost; }
  for (const e of other) { const m = by.get(keyOf(e.at)); if (m) m.other += e.amount; }
  for (const m of list) { m.fuel = Math.round(m.fuel * 100) / 100; m.other = Math.round(m.other * 100) / 100; }
  const fuel = fills.reduce((s, f) => s + f.cost, 0); const rest = other.reduce((s, e) => s + e.amount, 0);
  const miles = fills.map((f) => f.miles).filter((x) => x > 0); const driven = miles.length > 1 ? Math.max(...miles) - Math.min(...miles) : 0;
  return { months: list, fuel: Math.round(fuel * 100) / 100, other: Math.round(rest * 100) / 100, total: Math.round((fuel + rest) * 100) / 100, perMile: driven > 0 ? Math.round(((fuel + rest) / driven) * 100) / 100 : null, driven };
}
/**
 * What a receipt's text says (read from its photo on the phone): { amount, date (YYYY-MM-DD), gallons, vendor, kind }.
 * The total: a line with TOTAL / AMOUNT / BALANCE / SALE (not SUBTOTAL or TAX) if there is one, else the biggest amount.
 */
export function readReceipt(text = '') {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const money = (l) => [...l.matchAll(/\$?\s?(\d{1,5}(?:,\d{3})*[.,]\d{2})(?!\d)/g)].map((m) => Number(m[1].replace(/,(?=\d{3})/g, '').replace(',', '.')));
  let amount = null;
  for (const l of lines) if (/\b(grand\s+)?total|amount(\s+due)?|balance(\s+due)?|\bsale\b|you\s+paid|charge/i.test(l) && !/sub\s*-?total|tax|savings|change\b/i.test(l)) { const m = money(l); if (m.length) amount = Math.max(amount ?? 0, ...m); }
  if (amount == null) { const all = lines.flatMap(money); if (all.length) amount = Math.max(...all); }
  let date = null;
  for (const l of lines) {
    let m = l.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/); if (m) { date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; break; }
    m = l.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/); if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; date = `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; break; }
    m = l.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i); if (m) { const mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1].slice(0, 3).toLowerCase()) / 3 + 1; date = `${m[3]}-${String(mo).padStart(2, '0')}-${m[2].padStart(2, '0')}`; break; }
  }
  if (date && !Number.isFinite(Date.parse(`${date}T12:00:00`))) date = null;
  const g = String(text).match(/(\d{1,3}[.,]\d{1,3})\s*(gal|gallons|g\b)/i) ?? String(text).match(/gal(?:lons)?\s*[:#]?\s*(\d{1,3}[.,]\d{1,3})/i);
  const gallons = g ? Number(g[1].replace(',', '.')) : null;
  const vendor = lines.find((l) => /[a-z]{3,}/i.test(l) && !/receipt|welcome|thank|store\s*#|^\d/i.test(l))?.replace(/\s{2,}/g, ' ').slice(0, 40) ?? '';
  const fuel = gallons != null || /unleaded|regular|premium|diesel|fuel|pump\s*#|\b(shell|chevron|exxon|mobil|bp|texaco|sunoco|marathon|valero|arco|speedway|wawa|sheetz|circle\s*k|costco\s+gas)\b/i.test(text);
  const kind = fuel ? 'fuel' : /oil|lube|tire|brake|service|inspection|alignment|jiffy|valvoline|midas|firestone|pep\s*boys|dealer/i.test(text) ? 'Service' : /auto\s*zone|advance\s+auto|o'?reilly|napa|parts|fcp\s*euro|rockauto/i.test(text) ? 'Parts' : /insurance|geico|progressive|allstate|state\s+farm/i.test(text) ? 'Insurance' : /dmv|registration|title|license\s+plate/i.test(text) ? 'Registration' : /car\s*wash|\bwash\b/i.test(text) ? 'Wash' : /toll|parking/i.test(text) ? 'Tolls & parking' : 'Other';
  return { amount, date, gallons, vendor, kind };
}

// ---- what a drive costs in fuel: from the miles per gallon logged (or one you set), and the last price paid ----
export const KM_TO_MI = 0.621371;
/** The last price per gallon paid (a fill-up with gallons and a cost), or null. */
export function lastPrice(v) {
  const f = [...(v?.fuel ?? [])].filter((x) => x.gallons > 0 && x.cost > 0).sort((a, b) => b.at - a.at)[0];
  return f ? Math.round((f.cost / f.gallons) * 1000) / 1000 : null;
}
/**
 * A drive's fuel: `miles` (round trip doubles it) at `mpg` (the logged average, else the one set on the vehicle) and
 * `price` a gallon (else the last paid, else the one set). → { miles, gallons, cost, mpg, price } (cost null without both).
 */
export function tripFuel(v, miles, { roundTrip = false, mpg = null, price = null } = {}) {
  const mi = Math.max(0, Number(miles) || 0) * (roundTrip ? 2 : 1);
  const m = Number(mpg) || mpgOf(v?.fuel ?? []).avg || Number(v?.mpg) || null; const p = Number(price) || lastPrice(v) || Number(v?.gasPrice) || null;
  const gallons = m ? Math.round((mi / m) * 10) / 10 : null;
  return { miles: Math.round(mi), gallons, cost: m && p ? Math.round((mi / m) * p * 100) / 100 : null, mpg: m, price: p };
}
/** A year of owning it: fuel and expenses logged over the last 12 months, plus its bills (insurance, loan…) a year. */
export function yearCost(v, billsPerYear = 0, now = Date.now()) {
  const c = costsOf(v, { now, months: 12 }); const logged = c.months.reduce((s, m) => s + m.fuel + m.other, 0);
  return { logged: Math.round(logged * 100) / 100, bills: Math.round(billsPerYear * 100) / 100, total: Math.round((logged + billsPerYear) * 100) / 100 };
}
