// Turns the working fitment files into site/data/fitment.json.
//
//   node site/import-fitment.mjs <folder with the source JSON files> [output file]
//
// Parts and vehicles marked "test" in the source files are not cleared for the
// website. They are only written when an output file outside this repo is given,
// for a private preview (see --data in build.mjs).
//
// This repo is public, so supplier factory numbers, internal status remarks
// and source names are deliberately left behind. Only what a shopper may see
// is written out. Rules:
//   - no fitment found, discontinued without a replacement, or not yet in
//     production: the part is not published
//   - discontinued with a replacement: the old number becomes an alias
//   - Check or Unverified parts (part number and OE number disagree, or nothing
//     was found): not published until the conflict is settled
//   - Low confidence, a missing axle, or a row whose sources disagree:
//     published with conf "c", which the site shows as "Confirm before ordering"
//   - an OE number that no catalogue confirms is left off the page
//   - brake calipers: a side or axle that had to be corrected, a side the
//     catalogues disagree on, and vehicles taken from the other side's listing
//     are all "Confirm before ordering"
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { insideRepo } from './lib/data.mjs';

const [, , dir, out] = process.argv;
if (!dir) { console.error('usage: node site/import-fitment.mjs <folder> [output file]'); process.exit(1); }
const OUT = out ? resolve(out) : fileURLToPath(new URL('./data/fitment.json', import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8')).parts;
const pads = read('fmsi-pad-fitment.json');
const units = read('starter-alternator-fitment.json');
const more = ['abs-sensor', 'ac-compressor', 'filter', 'gasket', 'power-steering-pump', 'radiator-cooling', 'steering-rack', 'water-pump']
  .map((f) => [f, read(`${f}-fitment.json`)]);
const calipers = read('brake-caliper-fitment.json');
// lines that are not on the site yet; each part names its own line and kind
const extra = existsSync(join(dir, 'extra-lines.json')) ? read('extra-lines.json') : [];

// Kept with the source files, not here: notes to drop because they name a source ("sources"),
// names to cut out of a note that is otherwise useful ("strip"),
// notes that make a row "confirm before ordering" ("verify"), pad sources that count as
// one catalogue ("single") or do not state the axle ("inferred"), patterns that
// must never be written ("blocked"), and the "replaced" and "hold" parts.
const { sources, strip, verify, single, inferred, blocked, replaced: REPLACED, hold: HOLD } = JSON.parse(readFileSync(join(dir, 'private-rules.json'), 'utf8'));
const NAMES = sources.join('|');
const STRIP = new RegExp(`\\s*\\b(${strip.join('|')})\\b`, 'gi');
const SINGLE = new RegExp(single.join('|')), INFERRED = new RegExp(inferred.join('|'));

const CONF = { High: 'h', Medium: 'm' }; // everything else is 'c'
const skipped = [];

// Notes that describe the source's own product or a workshop procedure, not the vehicle.
const DROP = [
  // names or product details of the catalogues the rows came from
  new RegExp(`[^;]*\\b(${NAMES})\\b[^;]*`, 'gi'),
  /[^;]*\b(OEM number|Second source|Another brand lists|Other brands|Brands (give|list)|One brand plus|replacement number|Magnetic Coupling|Made in USA|w\/ Harness|with Harness)\b[^;]*/gi,
  /Engine from [^;]*/gi, /[^;]*\b(catalogue page|refer Illust)\b[^;]*/gi, /Position differs[^;]*/gi, /\bapplicable from[^;]*/gi, /\bNo\.\d\b/g, /\s*\[[A-Z0-9]{2,4}\]/g, /Built to 11\/29\/2011/g,
  /From the remanufactured listing[^;]*/gi, /Ford Recommends[^;]*/gi, /Also Recommended Are[^;]*/gi, /May Require Additional[^;]*/gi,
  /Additional Kit Set[^;]*/gi, /Included Pad Install[^;]*/gi, /Original Equipment Pad Material[^;]*/gi,
  /In Supersession Process - Sell Down/gi, /Spreader Springs (Are )?(Not )?Included/gi,
  /Does Not Include Wear Sensor/gi, /& One Electronic Wear Sensor/gi, /Pad 1 Drilled/gi,
  /Axle differs from the other vehicles on this pad/gi, /\bverify\./gi, /Years not[^;]*/gi,
  /Sources give different years[^;]*/gi,
];
const VERIFY = new RegExp(`${verify.join('|')}|${/Axle differs|Position differs|\bverify\b|different years|other years|years are likely|Years are from|page says|Another brand lists|OEM number|One brand plus|Other brands|replacement number|Engine not (checked|confirmed)|gives production years/.source}`, 'i');

// Dealer build codes a shopper cannot check. The row keeps "other conditions apply".
const CODES = /^((\d{4}[-, ]*)+: ?)?(Brakes|.*Suspension Parts Module.*|.*Anti-?Lock.*|Brake Hyd.*|(Abs|Esc) \(.*|Electronic Stability Control.*|.*Driving profile selection.*|(with|w\/) ?o: .*|US Make|Duratec.*|EcoBoost.*|Regenerative.*|Chassis[ ,].*|For MfrBody.*|EngineDesignation.*|Exc Tax.*|\d+ mm|.*Chassis Equip.*)$/i;
/** "2019: built from 02/29/2012" says nothing about a 2019 car. */
const emptyDate = (x) => { const m = /^(\d{4}).*(built from|From) ?[\d/]*(\d{4})$/.exec(x); return m && +m[3] < +m[1] - 1; };

function cleanNotes(raw, trim) {
  let s = (raw || '').replace(/\u00c2/g, '').replace(/Carmaker catalogue gives production years; [^;]*/i, 'Years are production years, so confirm the model year');
  for (const re of [STRIP, ...DROP]) s = s.replace(re, '');
  let more = false;
  const seg = s.split(';').map((x) => x.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '')).filter((x) => {
    if (/^\+\d+ more$/.test(x)) { more = true; return false; }
    return x;
  }).map((x) => x
    .replace(/^CAN$/, 'Canada').replace(/^GAS$/, 'Gas').replace(/^DIESEL$/, 'Diesel')
    .replace(/^This vehicle may use a different air filter depending on engine$/, 'Some engines use a different filter')
    .replace(/^Engines shown are for 2016 and older$/, 'Engines listed for 2016 and older only')
    .replace(/^Engine not (checked|confirmed)$/, 'Confirm your engine').replace(/^To (\d.*)$/, 'Built up to $1').replace(/^From (\d.*)$/, 'Built from $1')
    .replace(/: To (?=\d)/, ': built up to ').replace(/: From (?=\d)/, ': built from ').replace(/^more conditions apply$/, 'other conditions apply')
    .replace(/\bEV- GAS\b/g, 'EV-GAS').replace(/\bw\/o /g, 'without ').replace(/\bw\/ ?/g, 'with ')
    .replace(/\bExc\. /g, 'except ').replace(/([LVHW]\d+) - (\d)/g, '$1 $2'));
  let out = [...new Set(seg)], cut = out.length;
  out = out.filter((x) => !/^[\d, -]+:( .{1,2})?$/.test(x) && !CODES.test(x) && !emptyDate(x) && x !== 'other conditions apply');
  if (trim) while (out.length > 3 && out.join('; ').length > 150) out.pop();
  cut = cut > out.length;
  if (more && out.length) out.push('and other versions'); // brake pad trims
  else if (cut) out.push('other conditions apply');
  return out.join('; ');
}

// ---- one display name per model, whatever case or hyphen the source used
const key = (s) => s.toLowerCase().replace(/\+/g, 'plus').replace(/[^a-z0-9]/g, '');
const tally = {};
const MARKET = /\s*\((Mexico|Canada)\)$/;
const tidy = (s) => {
  let t = s.replace(MARKET, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^RAM (\d+) Pickup$/, 'Ram $1').replace(/ - (?=\S)/g, ' ');
  t = t.replace(/^(Clk|Slk|Cls|Gs|Is|Qx)(?=\d)/, (m) => m.toUpperCase());
  t = t.replace(/^([A-Z]{2}\d+)([HET])(\+?)$/, (_, a, b, c) => a + b.toLowerCase() + c); // Lexus RX350H
  t = t.replace(/^240Sx$/, '240SX');
  t = t.replace(/^(\d{3})(X?I|Xi|IS|iS|Ti)$/, (_, a, b) => a + b.toLowerCase());        // BMW 525I
  return t;
};
for (const [, ps] of more) for (const p of ps) for (const f of p.fitments) if (f.make === 'Dodge' && f.model === '1500') f.model = 'Ram 1500';
const every = [...pads, ...units, ...more.flatMap(([, x]) => x), ...calipers, ...extra];
if (insideRepo(OUT) && every.some((p) => p.test || p.maybe || p.fitments.some((f) => f.test))) throw new Error('test data: give an output file outside this repo');
// one spelling per make too: the one used most ("INFINITI" and "Infiniti")
for (const p of every) for (const f of p.fitments) if (f.make === 'Tesla' && /^[3SXY]$/.test(f.model)) f.model = `Model ${f.model}`;
const makes = {};
for (const p of every) for (const f of p.fitments) { const m = makes[key(f.make)] ??= {}; m[f.make] = (m[f.make] || 0) + 1; }
for (const p of every) for (const f of p.fitments) f.make = Object.entries(makes[key(f.make)]).sort((a, b) => b[1] - a[1])[0][0];
for (const p of every) for (const f of p.fitments) {
  const m = tidy(f.model); const k = `${f.make}|${key(m)}`;
  (tally[k] ??= {})[m] = (tally[k][m] || 0) + 1;
}
const shouty = (s) => /[A-Z]{4,}/.test(s) ? 1 : 0;
const modelName = (make, model) => Object.entries(tally[`${make}|${key(tidy(model))}`])
  .sort((a, b) => shouty(a[0]) - shouty(b[0]) || b[1] - a[1] || (b[0] > a[0] ? 1 : -1))[0][0];

// ---- brake caliper conditions, reworded from catalogue shorthand
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (s) => { // "07/01/14" or "08/15"
  const [m, ...r] = s.split('/'), y = r.at(-1), d = r.length > 1 ? `${+r[0]}, ` : '';
  return `${MONTHS[m - 1]} ${d}${y > 50 ? 19 : 20}${y}`;
};
const FUEL = [[/PLUG-IN HYBRID[^/]*/, 'plug-in hybrid'], [/FULL HYBRID[^/]*/, 'hybrid'], [/BATTERY EV.*/, 'electric'], [/\bFLEX\b/, 'flex-fuel'], [/\bGAS\b/, 'gas'], [/\bDIESEL\b/, 'diesel']];
const PROPER = /^(Brembo|Bosch|Akebono|Japan|Mexico|Canada|Canadian|North America)$/;
const plain = (s) => s.replace(/North America|\b[A-Z][a-z]+\b/g, (w) => PROPER.test(w) ? w : w.toLowerCase());
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
/** "TDI and with Sedan and 2.0L and DIESEL engine" -> "TDI sedan with 2.0L diesel engine" */
function engineNote(s) {
  const [, body, box] = /^(.*) engine(?: and (\w+) transmission)?$/.exec(s), words = body.split(/ and with | and /);
  let left = words.pop(); const fuels = [];
  for (const [re, name] of FUEL) if (re.test(left)) { fuels.push(name); left = left.replace(re, ''); }
  if (!fuels.length || /[A-Z]/.test(left)) throw new Error(`engine note not understood: ${s}`);
  const size = words.filter((w) => /^\d\.\dL$/.test(w)), breath = words.filter((w) => /^(Naturally Aspirated|Turbocharged)$/.test(w)).map((w) => w.toLowerCase());
  const trim = words.filter((w) => !size.includes(w) && !breath.includes(w.toLowerCase())).map((w) => w.split('/').sort().join(' and '));
  const kind = fuels.reverse(), noun = kind.some((k) => /gas|diesel|flex/.test(k)) ? ' engine' : kind[0] === 'electric' ? ' version' : '';
  const eng = [...size, ...breath, kind.length > 1 ? `${kind.slice(0, -1).join(', ')} or ${kind.at(-1)}` : kind[0]].join(' ') + noun + (box ? ` and ${box.toLowerCase()} transmission` : '');
  const body2 = trim.filter((w) => /^(Sedan|Wagon)$/.test(w)).map((w) => w.toLowerCase()), name = trim.filter((w) => !/^(Sedan|Wagon)$/.test(w));
  const who = [...name, ...body2].join(' ') + (name.length && !body2.length && !/Edition/.test(name[0]) ? ' trim' : '');
  return { text: cap1(who ? `${who} with ${eng}` : eng), parts: [...words, ...kind, box].filter(Boolean) };
}
const condition = (s) => {
  let m;
  if ((m = /^(Excluding |Except )?Vehicles Manufactured In (.+)$/.exec(s))) return `${m[1] ? 'not for vehicles built' : 'built'} in ${m[2] === 'USA' ? 'the USA' : m[2]}`;
  if ((m = /^(Except )?Vehicles Built For Canadian Market$/.exec(s))) return m[1] ? 'not for Canadian market vehicles' : 'Canadian market vehicles';
  if ((m = /^(To|From) ([\d/]+)$/.exec(s))) return `built ${m[1] === 'To' ? 'up to' : 'from'} ${day(m[2])}`;
  if ((m = /^From Chassis(?:\/VIN)? ?# ?(.+)$/.exec(s))) return `from chassis number ${m[1]}`;
  if ((m = /^(\w+) engine designation$/.exec(s))) return `${m[1]} engine`;
  return plain(s).replace(/casting # ?/g, 'casting number ').replace(/(\d)mm\b/g, '$1 mm').replace(/(\d)(\d{3}) lb/g, '$1,$2 lb').replace(/lb - /, 'lb to ').replace('eyesight', 'EyeSight').replace(/^with (?=(?:steel|phenolic) piston)/, 'with a ').replace(/^with (?=upward|vented rotor|solid rotor|vented rear rotor|torsion|single piston caliper|dual piston caliper(?!s))/, 'with ');
};
/** Catalogues word the same condition differently, so a looser wording next to a stricter one is dropped. */
function caliperNote(raw) {
  const segs = raw.split('; ').filter((s) => s && !/^from the matching/.test(s)).map((s) => {
    if (/ engine(?: and \w+ transmission)?$/.test(s) && !/designation/.test(s)) return engineNote(s);
    const parts = s.split(/,? (?:and|or) (?=With|Without|Excluding|From|To|Vehicles)/).map(condition);
    return { text: cap1(/, or /.test(s) ? s.split(', or ').map((x) => x.split(' and ').map(condition).join(', ')).sort().reverse().join(', or ') : parts.join(', ')), parts };
  });
  return segs.filter((a, i) => !segs.some((b, j) => i !== j && a.parts.every((x) => b.parts.includes(x)) && (b.parts.length > a.parts.length || j < i))).map((x) => x.text).join('; ');
}
for (const p of calipers) for (const f of p.fitments) if (!f.plain) f.notes = caliperNote(f.notes); // plain: already worded

const slug = (s) => s.toLowerCase().replace(/\+/g, 'plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// kind: 'axle' needs a position to be sure of the fit; 'engine' does not
function rows(p, partFlag, engines) {
  const seen = new Set(); const out = [];
  for (const f of p.fitments) {
    if (!f.year_from || !/^\d{4}/.test(f.years)) continue; // no years: nothing a shopper can check
    const pos = f.axle || f.position || (engines ? '' : p.axle === 'Front/Rear' ? '' : p.axle) || '';
    let conf = partFlag || VERIFY.test(f.notes) || (!engines && !pos) ? 'c' : (CONF[f.confidence ?? p.confidence] || 'c');
    if (p.fmsi && conf === 'h' && SINGLE.test(f.source)) conf = 'm'; // two catalogues agree on the part, but only one on this row
    if (p.fmsi && p.axle === 'Front/Rear' && INFERRED.test(f.source)) conf = 'c';
    const r = [f.make, modelName(f.make, f.model), f.years, (f.engines || []).join(', '), pos, conf, [MARKET.exec(f.model)?.[1], cleanNotes(f.notes, !p.fmsi)].filter(Boolean).join('; ').replace(/^(Mexico|Canada); \1 market/, '$1')];
    if (f.test) r.push(f.test);
    const id = JSON.stringify(r); if (seen.has(id)) continue;
    seen.add(id); out.push(r);
  }
  return out.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1], 'en', { numeric: true }) || a[2].localeCompare(b[2]));
}

// Other makers' numbers for the same part. Number search knows them, no page shows them.
const searchOnly = (p, shown = []) => {
  const seen = new Set([p.part_number, ...shown].map(key)), x = [...shown, ...(p.search_numbers || []).filter((n) => !seen.has(key(n)) && seen.add(key(n)))];
  return x.length ? { alt: x } : {};
};

const parts = [];
for (const p of pads) {
  if (!p.fitments.length) { skipped.push(`${p.part_number}: no fitment found`); continue; }
  if (p.confidence === 'Check') { skipped.push(`${p.part_number}: conflict to settle`); continue; }
  if (/Discontinued|Awaiting/.test(p.status)) { skipped.push(`${p.part_number}: ${p.status.toLowerCase()}`); continue; }
  const flag = !CONF[p.confidence] || /separate "A" variant|disagrees/i.test(p.notes);
  const r = rows(p, flag, false);
  if (!r.length) { skipped.push(`${p.part_number}: no model years`); continue; }
  const pos = [...new Set(r.map((x) => x[4]).filter(Boolean))].sort().join(' and ');
  parts.push({ n: p.part_number, t: 'brake-pads', slug: slug(p.part_number), fmsi: p.fmsi, ...(p.cross && { cross: p.cross }), ...(p.oem && { oem: p.oem }), ...(p.maybe && { maybe: p.maybe }), ...searchOnly(p), pos, ...(p.test && { test: p.test }), rows: r });
}

const own = new Map(units.map((u) => [u.part_number, u]));
const alias = {};
for (const u of units) if (/^Discontinued, use/.test(u.status) && own.has(u.label_number)) (alias[u.label_number] ??= []).push(u.part_number);
for (const u of units) {
  if (/^Discontinued/.test(u.status)) { skipped.push(`${u.part_number}: replaced by ${u.label_number}`); continue; }
  if (u.confidence === 'Check') { skipped.push(`${u.part_number}: conflict to settle`); continue; }
  const r = rows(u, !CONF[u.confidence], true);
  if (!r.length) { skipped.push(`${u.part_number}: no fitment`); continue; }
  const old = [...(alias[u.part_number] || []), ...u.part_number.split('/').filter((x) => x !== u.label_number)];
  parts.push({
    n: u.label_number, t: u.type.toLowerCase(), slug: slug(u.label_number), oe: u.oe_number,
    ...(u.amps && { amps: u.amps }), ...(u.kw && { kw: u.kw }), ...(old.length && { old }), rows: r,
  });
}

// ---- the other lines. Each entry says which page a part belongs to and what
// may be shown; anything not named here (labels, factory numbers, brand
// numbers, prices, remarks) stays out of the file.
const LINE = {
  'ABS sensor': 'abs-sensor', 'Cam sensor': 'camshaft-sensor', 'Crank sensor': 'crankshaft-sensor',
  'A/C compressor': 'ac-compressor', 'Air Filter': 'engine-air-filter', 'Cabin Air Filter': 'cabin-air-filter',
  'Power Steering Pump': 'power-steering-pump', Radiator: 'radiator', 'A/C Condenser': 'ac-condenser', 'Heater Core': 'heater-core',
  Intercooler: 'intercooler', 'Transmission Oil Cooler': 'transmission-oil-cooler', 'Steering rack': 'rack-and-pinion', 'Water Pump': 'water-pump',
};
const EXTRA = /Please confirm|electric parking brake harness|page title/i; // part notes that make every row "confirm"
const split = (s) => {
  const all = (s || '').split(/\s*[/&,]\s*/).map((x) => x.replace(/\s+X2$/, '').trim()).filter(Boolean);
  return all.every((x) => key(x).length > 5) ? all : [s.trim()]; // "A01/A02" style endings stay together
};
/** OE numbers safe to print, and others that only number search should know. */
function numbers(file, p) {
  const alt = [...(Array.isArray(p.interchange) ? p.interchange : []), ...(p.also_replaces || [])];
  if (file === 'filter') {
    const all = [...new Set(p.oe_numbers.flatMap((x) => /^\S{9,} \S{9,}/.test(x) ? x.split(' ') : [x]).map((x) => x.replace(/[^\x20-\x7e]/g, '').trim()))];
    return [all.slice(0, 3), all.slice(3)];
  }
  if (file === 'radiator-cooling' && /not listed/.test(p.number_check)) return [[], []];
  if (file === 'water-pump' && p.oe_number_corrected) return [[], []];
  if (file === 'ac-compressor' && (p.oe_match !== 'Yes' || p.oe_number !== p.oe_number_used || /not an OE number/.test(p.notes))) return [[], []];
  if (file === 'steering-rack' && p.oe_number_ok !== true) {
    const first = /confirm/.test(p.rack_oe_number) ? '' : p.rack_oe_number.split(/,| to | or | now /)[0].trim();
    return [first ? [first] : [], alt];
  }
  return [split(p.oe_number), alt];
}
const old = {};
for (const [a, b] of Object.entries(REPLACED)) (old[b] ??= []).push(a);
for (const [file, list] of more) for (const p of list) {
  const n = /^(BM|AU|VW|ME|TO)-|^(SU|UR|WCA)\d/.test(p.label_number || '') ? p.label_number : p.part_number.split('/')[0];
  const no = (why) => skipped.push(`${p.part_number}: ${why}`);
  if (REPLACED[p.part_number]) { no(`replaced by ${REPLACED[p.part_number]}`); continue; }
  if (HOLD[p.part_number]) { no(HOLD[p.part_number]); continue; }
  if (p.confidence === 'Unverified' || !p.fitments.length) { no('no fitment found'); continue; }
  if (p.confidence === 'Check') { no('conflict to settle'); continue; }
  if (/Discontinued|In development/i.test(p.status || '')) { no(/disc/i.test(p.status) ? 'discontinued' : 'in development'); continue; }
  const t = file === 'gasket' ? 'gaskets' : LINE[p.type];
  if (!t) throw new Error(`no page for ${p.part_number} (${p.type})`);
  const abs = t === 'abs-sensor';
  const r = rows(p, !CONF[p.confidence] || EXTRA.test(p.notes || ''), !abs);
  for (const x of r) if (x[0] === 'Lexus' && x[1] === 'LC500' && n === '43424') x[5] = 'c'; // engine in doubt
  const [oe, alt] = numbers(file, p);
  const pos = abs ? [...new Set(r.map((x) => x[4]))] : [];
  const spec = [];
  if (file === 'steering-rack') spec.push(['Type', p.steering.startsWith('Electric') ? 'Electric (EPS)' : 'Hydraulic']);
  if (/^Pack of 2/.test(p.status || '')) spec.push(['Sold as', 'Pack of 2']);
  if (file === 'gasket' && /^Pair/.test(p.status)) spec.push(['Sold as', 'Pair']);
  if (file === 'gasket' && /accessories/i.test(p.status)) spec.push(['Included', 'Tube seals or grommets']);
  const seen = new Set(oe.map(key)), extra = alt.filter((x) => !seen.has(key(x)) && seen.add(key(x)));
  parts.push({
    n, t, slug: slug(n), ...(oe.length && { oe: oe.join(', ') }), ...searchOnly(p, extra),
    ...(pos.length === 1 && { pos: pos[0] }), ...(file === 'gasket' && { kind: p.type }), ...(spec.length && { spec }),
    ...(old[n] && { old: old[n] }), ...(p.test && { test: p.test }), rows: r,
  });
}
// ---- brake calipers
const sides = /^(Front|Rear) (Left|Right)$/;
const made = new Set();
for (const p of calipers) {
  const no = (why) => skipped.push(`${p.part_number}: ${why}`), moved = p.position_check === 'Different';
  if (HOLD[p.part_number]) { no(HOLD[p.part_number]); continue; }
  if (p.confidence === 'Unverified' || !p.fitments.length) { no('no fitment found'); continue; }
  if (p.confidence === 'Check' && !moved) { no('conflict to settle'); continue; }
  if (!sides.test(p.position)) throw new Error(`${p.part_number}: no side`);
  const doubt = moved || /^Position: /.test(p.notes) || /^Different/.test(p.number_check);
  for (const f of p.fitments) if (/^Matching part/.test(f.source)) f.confidence = 'Low';
  const r = rows(p, doubt, false);
  if (!r.length) { no('no model years'); continue; }
  parts.push({ n: p.part_number, t: 'brake-caliper', slug: slug(p.part_number), pos: p.position, ...(p.pistons && { spec: [['Pistons', p.pistons]] }), pair: p.pair, ...searchOnly(p), ...(p.test && { test: p.test }), rows: r });
  made.add(p.part_number);
}
for (const p of parts) if (p.t === 'brake-caliper' && !made.has(p.pair)) delete p.pair;

for (const p of extra) {
  const r = rows(p, false, false);
  if (!r.length) { skipped.push(`${p.part_number}: no model years`); continue; }
  parts.push({ n: p.part_number, t: p.line, slug: slug(p.part_number), ...(p.alt?.length && { alt: p.alt }), pos: p.position, kind: p.kind, ...(p.test && { test: p.test }), rows: r });
}

for (const [a, b] of Object.entries(REPLACED)) if (!parts.some((p) => p.n === b)) throw new Error(`${a}: replacement ${b} is not published`);

const ids = parts.map((p) => `${p.t}/${p.slug}`);
if (new Set(ids).size !== ids.length) throw new Error('duplicate part slug');
const leak = parts.find((p) => new RegExp(blocked.join('|'), 'i').test(JSON.stringify(p)));
if (leak) throw new Error(`${leak.n}: names a source`);
// one part per line keeps diffs readable
writeFileSync(OUT, `[\n${parts.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`);
const all = parts.flatMap((p) => p.rows);
console.log(`${parts.length} parts, ${all.length} rows (${all.filter((r) => r[5] === 'c').length} flagged). Not published: ${skipped.length}`);
console.log(skipped.map((s) => `  ${s}`).join('\n'));
