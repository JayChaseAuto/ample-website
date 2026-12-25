// Generates the static Ample site into dist/.
//
//   npm run build            production, for GitHub Pages
//   npm run build:preview    dist-preview/, opens from a folder with no server
//   ... --makes=Honda,Kia    only those makes, for a small sample
//   ... --preview --data=<folder outside this repo>
//                            private preview of data that is not cleared yet:
//                            uses its fitment.json, lines.json and static/, and
//                            writes to <folder>/dist
//
// Content lives in site/data (products.json = copy, fitment.json = fitment,
// written by import-fitment.mjs). Pages:
//   /                          /parts/<line>/              /vehicles/<make>/
//   /parts/                    /parts/<line>/<number>/     /vehicles/<make>/<model>/
//   /story/ /distributors/ /contact/ /review/ /search/, plus redirects from old URLs
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { insideRepo, loadData, slug, yearList, yearText } from './lib/data.mjs';
import { about, companions, questions } from './lib/partcopy.mjs';
import { checkVehicles, latest, loadReviews, ratingChip, ratingLine, reviewLd, reviewPage, reviewSection } from './lib/reviews.mjs';
import { BAR, EMAIL, SEARCH, cutout, partRow, SITE_URL, TRADE_EMAIL, askBand, crumb, crumbLd, esc, field, form, guarantee, list, lookForm, lookup, pic, plural, shell, sysId, tile } from './lib/layout.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}`));
const preview = !!arg('preview');
const makes = arg('makes=')?.split('=')[1].split(',');
const dataDir = arg('data=')?.split('=')[1]; // data that is not cleared never touches this repo
if (dataDir && (!preview || insideRepo(dataDir))) throw new Error('--data needs --preview and a folder outside this repo');
const DIST = dataDir ? join(dataDir, 'dist') : join(ROOT, preview ? 'dist-preview' : 'dist');
const { systems, products, types: addedTypes, bySlug, parts, vehicles, families } = loadData({ makes, dir: dataDir });
if (!preview && parts.some((p) => p.test || p.rows.some((r) => r.test))) throw new Error('test data in a live build');
const reviews = loadReviews(parts, { samples: preview }); // samples fill the preview only
checkVehicles(parts, reviews);

rmSync(DIST, { recursive: true, force: true });
cpSync(join(HERE, 'static'), DIST, { recursive: true });
if (dataDir && existsSync(join(dataDir, 'static'))) cpSync(join(dataDir, 'static'), DIST, { recursive: true });
const keep = ['favicon.ico', 'site.webmanifest', '.well-known', 'assets/apple-touch-icon.png', 'assets/logo-red-transparent.png', ...[16, 32, 48, 96, 192, 512].map((n) => `assets/favicon-${n}.png`)];
for (const f of keep) cpSync(join(ROOT, 'project', f), join(DIST, f), { recursive: true });

const sitemap = [];
const put = (path, text) => { mkdirSync(dirname(join(DIST, path)), { recursive: true }); writeFileSync(join(DIST, path), text); };
function page(dir, o) {
  const path = dir.endsWith('.html') ? dir : `${dir}index.html`;
  put(path, shell({ ...o, path, preview }));
  if (!o.noindex) sitemap.push(SITE_URL + dir);
}

// ---------------------------------------------------------------- fitment helpers
// Lines with online fitment, in the order they appear on a vehicle page.
// col: what the fourth table column shows (some lines have neither).
const T_ = (one, many, cap, col = 'Engine', ref = 'OE') => ({ one, many, cap, col, ref });
const TYPES = {
  'brake-pads': T_('brake pads', 'brake pads', 'Brake pads', 'Position', 'FMSI'),
  'brake-caliper': T_('brake caliper', 'brake calipers', 'Brake caliper', 'Position', ''),
  'abs-sensor': T_('ABS sensor', 'ABS sensors', 'ABS sensor', 'Position'),
  alternator: T_('alternator', 'alternators', 'Alternator'),
  starter: T_('starter', 'starters', 'Starter'),
  radiator: T_('radiator', 'radiators', 'Radiator'),
  'water-pump': T_('water pump', 'water pumps', 'Water pump'),
  intercooler: T_('intercooler', 'intercoolers', 'Intercooler'),
  'transmission-oil-cooler': T_('transmission oil cooler', 'transmission oil coolers', 'Transmission oil cooler'),
  'ac-compressor': T_('A/C compressor', 'A/C compressors', 'A/C compressor'),
  'ac-condenser': T_('A/C condenser', 'A/C condensers', 'A/C condenser'),
  'heater-core': T_('heater core', 'heater cores', 'Heater core'),
  'rack-and-pinion': T_('steering rack', 'steering racks', 'Steering rack', ''),
  'power-steering-pump': T_('power steering pump', 'power steering pumps', 'Power steering pump'),
  gaskets: T_('gasket', 'gaskets', 'Gasket'),
  'camshaft-sensor': T_('camshaft sensor', 'camshaft sensors', 'Camshaft sensor'),
  'crankshaft-sensor': T_('crankshaft sensor', 'crankshaft sensors', 'Crankshaft sensor'),
  'engine-air-filter': T_('engine air filter', 'engine air filters', 'Engine air filter'),
  'cabin-air-filter': T_('cabin air filter', 'cabin air filters', 'Cabin air filter'),
};
for (const [t, x] of Object.entries(addedTypes)) TYPES[t] = T_(...x);
const FIT = { h: 'Confirmed fit', m: 'Listed fit', c: 'Confirm before ordering' };
const fit = (c) => `<span class="fit ${c}">${FIT[c]}</span>`;
const KEY = '<p class="key"><strong>Confirmed fit</strong> means two or more catalogues agree. <strong>Listed fit</strong> means one catalogue lists it. <strong>Confirm before ordering</strong> means our sources are thin or disagree, so send us your VIN first.</p>';
const testTag = (test) => test === 1 ? '<span class="smp">Test data</span>' : ''; // check.mjs refuses this tag on a live page
const ref = (p) => p.fmsi || p.oe || '';
const ref1 = (p) => ref(p).split(', ')[0]; // tables and titles show the first number only
const refs = (p) => p.fmsi ? [p.fmsi] : ref(p).split(', ').filter(Boolean);
// other FMSI numbers a pad answers to: search finds the pad by them, but no page names them (Jay, 2026-12-24)
const crossed = new Set(parts.flatMap((p) => p.cross || []));
const also = (p) => [...(p.cross || []), ...(p.maybe || []).filter((n) => !crossed.has(n))];
const refName = (p) => p.fmsi ? 'FMSI' : 'Replaces OE';
const hasPos = (t) => TYPES[t].col === 'Position';
const one = (p) => p.kind ? p.kind.toLowerCase() : TYPES[p.t].one;
const cap = (p) => p.kind || TYPES[p.t].cap;
const detail = (p, r) => hasPos(p.t) ? r.pos || 'Ask us' : [r.engine, r.pos].filter(Boolean).join('. ');
const notes = Object.fromEntries(Object.keys(TYPES).map((t) => [t, parts.some((p) => p.t === t && p.rows.some((r) => r.note))]));
const several = (types) => types.length < 4 ? list(types.map((t) => TYPES[t].many)) : `${types.slice(0, 3).map((t) => TYPES[t].many).join(', ')} and more`;
const upper = (x) => x[0].toUpperCase() + x.slice(1);
const partUrl = (p) => `parts/${p.t}/${p.slug}/`;
const vehUrl = (r) => `vehicles/${slug(r.make)}/${slug(r.model)}/`;
const posText = (p) => (p.pos === 'Front and Rear' ? 'Front or rear' : p.pos) || '';
const yearsOf = (rows) => new Set(rows.flatMap((r) => yearList(r.years)));
const span = (set) => { const y = [...set]; const a = Math.min(...y), b = Math.max(...y); return a === b ? `${a}` : `${a} to ${b}`; };
const by = (t) => parts.filter((p) => p.t === t);
const byId = new Map(parts.map((p) => [`${p.t}/${p.slug}`, p]));
const reviewed = (id) => { const p = byId.get(id); return { url: partUrl(p), text: `${p.n}, ${p.pos ? `${posText(p).toLowerCase()} ` : ''}${one(p)}` }; };
const nVehicles = [...vehicles.values()].reduce((a, m) => a + m.size, 0);

const lines = (...slugs) => slugs.map((s) => bySlug[s]);

// ---------------------------------------------------------------- home
const org = { '@type': 'Organization', '@id': `${SITE_URL}#org`, name: 'ample.', alternateName: ['Ample Products', 'ample products'], url: SITE_URL, logo: { '@type': 'ImageObject', url: `${SITE_URL}assets/logo-red-transparent.png`, width: 668, height: 237 }, email: EMAIL, areaServed: 'CA', contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', email: EMAIL }, { '@type': 'ContactPoint', contactType: 'sales', email: TRADE_EMAIL }] };
const CATS = [
  ['braking', 'brakepads', 'Braking', 'Pads, calipers, ABS and wear sensors'],
  ['cooling', 'radiator', 'Cooling', 'Radiators, fans and water pumps'],
  ['electrical', 'alternator', 'Electrical', 'Alternators and starters'],
  ['hvac', 'compressor', 'A/C and heat', 'Compressors, condensers, heater cores'],
  ['steering', 'rack', 'Steering', 'Racks and power steering pumps'],
  ['engine', 'ignitioncoil', 'Engine', 'Ignition coils, gaskets, engine sensors'],
];
const feat = (rev, img, alt, title, text, href, btn) => `<div class="feat${rev ? ' rev' : ''}">${[
  `<div class="i"><img src="{R}img/${img}"${cutout(img)} alt="${alt}" loading="lazy" width="900" height="700"></div>`,
  `<div class="x">${BAR}<h2>${title}</h2><p>${text}</p><a class="btn" href="{R}${href}">${btn}</a></div>`][rev ? 'reverse' : 'slice']().join('')}</div>`;
const samples = ['Honda|Civic', 'Ford|F-150', 'Toyota|Camry', 'Hyundai|Elantra', 'Chevrolet|Silverado 1500', 'BMW|X5'].flatMap((k, i) => {
  const [mk, md] = k.split('|'); const hits = (vehicles.get(mk)?.get(md) || []).filter((x) => x.row.conf === 'h');
  return hits.filter((x) => x.part.t === ['brake-pads', 'alternator', 'starter', 'radiator', 'water-pump', 'engine-air-filter'][i]).sort((a, b) => Math.max(...yearList(b.row.years)) - Math.max(...yearList(a.row.years))).slice(0, 1);
});
page('', {
  title: 'Ample replacement auto parts: brakes, alternators, starters', cls: 'home',
  desc: `New replacement auto parts built to the original spec. Find brakes, cooling, A/C, steering, electrical and filters by vehicle, OE number or FMSI number.`,
  ld: [org, { '@type': 'WebSite', '@id': `${SITE_URL}#website`, name: 'ample.', alternateName: 'Ample Products', url: SITE_URL, publisher: { '@id': `${SITE_URL}#org` } }],
  preload: ['href="img/film-upright.webp" media="(max-aspect-ratio:4/5)"', 'href="img/film-wide.webp" media="not all and (max-aspect-ratio:4/5)"'],
  body: `<section class="dark film"><div class="m" aria-hidden="true"><picture><source media="(max-aspect-ratio:4/5)" srcset="{R}img/film-upright.webp"><img src="{R}img/film-wide.webp" alt="" width="1920" height="1080" fetchpriority="high"></picture>
<video muted loop playsinline preload="none" tabindex="-1" data-wide="{R}media/film-wide.mp4" data-upright="{R}media/film-upright.mp4"></video></div>
<div class="wrap">${BAR}<h1>Good quality parts, in stock.</h1><p class="in">Trusted by mechanics across the GTA.</p>
${lookForm('', 'Find my part')}</div>
<button class="pp" type="button" aria-label="Pause video" hidden><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><path d=""/></svg></button></section>
<section class="wrap sec"><div class="row"><h2 class="h2">Parts by system</h2><a class="tl" href="{R}parts/">See all parts</a></div>
<div class="tiles three gap">${CATS.map(([id, img, n, t]) => `<a class="tile" href="{R}parts/#${id}"><img src="{R}img/${img}-t.webp" alt="" width="480" height="480" loading="lazy"><span class="n"><span class="tick" aria-hidden="true"></span><span class="hd">${n}</span></span><span class="s">${t}</span></a>`).join('')}</div></section>
<section class="stats sec-m"><dl class="wrap">
${[['2009', 'In the parts trade since'], ['10,000+', 'Part numbers'], ['OEM+', 'Specification'], ['1 year', 'Parts warranty on most parts', 'r']].map(([d, t, c]) => `<div><dt class="lab">${t}</dt><dd class="hd ${c || ''}">${d}</dd></div>`).join('')}</dl></section>
<section class="wrap sec">
${feat(0, 'starter-hero-1280.webp', 'Ample starter motor', 'Starters and alternators', 'Brand new units, never remanufactured, with no core to send back.', 'parts/#electrical', 'Shop electrical')}
${feat(1, 'brakepads-c.webp', 'Ample brake pads with their box', 'Brake pads', 'Every set comes with a hardware kit and shims in the box.', 'parts/brake-pads/', 'Shop brake pads')}
${feat(0, 'compressor-c.webp', 'Ample A/C compressor', 'Heating and A/C', 'Compressors, condensers and heater cores made as direct replacements for the factory part.', 'parts/#hvac', 'Shop A/C and heat')}
</section>
<section class="wrap sec split"><div><h2 class="h2">Cross-reference any number</h2><p class="mut">Enter the OE or FMSI number from the old part. We show the Ample part and every vehicle it fits.</p>
<form class="find gap" action="{R}search/" role="search"><input ${SEARCH} aria-label="Part, OE or FMSI number" placeholder="e.g. AMD1003" required><button aria-label="Search"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#141618" stroke-width="1.6"><circle cx="7" cy="7" r="5"/><path d="M11 11l4 4"/></svg></button></form></div>
<div class="scroll"><table class="ft stack"><thead class="lab"><tr><th scope="col">Vehicle</th><th scope="col">Years</th><th scope="col">Ample no.</th><th scope="col">Part</th><th scope="col">OE or FMSI no.</th></tr></thead><tbody>
${samples.map(({ part: p, row: r }) => `<tr><th scope="row"><a href="{R}${vehUrl(r)}">${esc(r.make)} ${esc(r.model)}</a></th><td>${r.years}</td><td class="no"><a href="{R}${partUrl(p)}">${p.n}</a></td><td>${r.pos ? `${r.pos} ${one(p)}` : cap(p)}</td><td class="w">${esc(ref1(p))}</td></tr>`).join('\n')}
</tbody></table></div></section>
${latest(reviews.all, reviewed, 'Latest reviews')}
${guarantee()}
<section class="wrap sec duo">${partRow(lines('engine-air-filter', 'gaskets', 'abs-sensor', 'cabin-air-filter'), 'mosaic')}<div>${BAR}<h2 class="h2">Why Ample exists.</h2><p class="mut">We entered the parts trade in 2009 and watched inconsistent parts fail for a decade. Ample began in 2019 to close that gap.</p><a class="tl" href="{R}story/">Read our story</a></div></section>
<section class="redband sec-m"><div class="wrap band"><div><h2 class="h2">Distributors and shops</h2><p>Open a wholesale account and we will come back with pricing for the lines you stock.</p></div><a class="btn" href="{R}distributors/">Request wholesale pricing</a></div></section>`,
});

// ---------------------------------------------------------------- parts index
const numberBand = `<section class="wrap sec"><div class="dark band"><div>${BAR}<h2 class="h2">Already have a number?</h2><p>Search an Ample, OE or FMSI number to see the part and what it fits.</p></div><form action="{R}search/" role="search"><input ${SEARCH} aria-label="Part, OE or FMSI number" placeholder="e.g. D1003 or 12578050" required><button class="btn">Search</button></form></div></section>`;
page('parts/', {
  title: 'Replacement auto parts by system', section: 'parts',
  desc: 'All Ample part lines: brakes, cooling, alternators, starters, engine, A/C and heat, steering, filters, wipers and lighting.',
  ld: [crumbLd([['Home', ''], ['Parts']], 'parts/')],
  body: `<section class="dark hero over"><div class="wrap">${crumb([['Home', ''], ['Parts']])}<div class="cols"><div>${BAR}<h1 class="big">Parts</h1></div><p class="in">Every part line is built to OEM or OEM+ specification. Add your vehicle to see what fits.</p></div></div></section>
${lookup('Your vehicle', 'Show what fits')}
<section class="wrap gap2"><div class="chips" role="group" aria-label="Filter by system"><button class="chip" type="button" aria-pressed="true" data-system="">All parts</button>${systems.map((s) => `<button class="chip" type="button" aria-pressed="false" data-system="${sysId(s)}">${s}</button>`).join('')}</div>
<h2 class="sr">Part lines</h2><div class="tiles gap" id="tiles">${products.map(tile).join('\n')}</div></section>
${numberBand}<div class="end"></div>`,
});

// ---------------------------------------------------------------- product lines
/** one part in a list for one vehicle; the whole card opens the part */
const partCard = ({ part: p, row: r, as }) => `<li class="vrow" data-y="${r.years}"><span class="th"><img src="{R}img/${pic(bySlug[p.t], 't')}" alt="" width="480" height="480" loading="lazy"></span>
<div><h3>${esc(pads(p.t) ? `${r.pos || 'Front or rear'} brake pads` : hasPos(p.t) && r.pos ? `${r.pos} ${one(p)}` : cap(p))}</h3><p class="y">${as ? `${esc(as)}, ` : ''}${r.years}${r.engine ? `, ${esc(r.engine)}` : ''}${!hasPos(p.t) && r.pos ? `. ${esc(r.pos)}` : ''}</p>${pads(p.t) && !r.pos ? '<p class="nt">Ask us which axle</p>' : ''}${r.note ? `<p class="nt">${esc(r.note)}</p>` : ''}</div>
<div class="va"><span><span class="lab">Ample</span> <strong>${p.n}</strong></span>${ref(p) && !pads(p.t) ? `<span><span class="lab">${refName(p)}</span> ${esc(ref1(p))}</span>` : ''}${fit(r.conf)}${testTag(p.test === 1 ? 1 : r.test)}${ratingChip(reviews.of(p))}</div>
<a class="btn ink sm" href="{R}${partUrl(p)}" aria-label="View ${p.n}">View part</a></li>`;
function block(b) {
  let x;
  if (b.kind === 'prose') x = `<div>${b.body.map((p) => `<p class="${b.lead ? 'lead' : 'p'}">${esc(p)}</p>`).join('')}</div>`;
  else if (b.kind === 'rows') x = `<ul>${b.body.map(([h, t]) => `<li><h3>${esc(h)}</h3><p>${esc(t)}</p></li>`).join('')}</ul>`;
  else if (b.kind === 'bullets') x = `<ul class="bul">${b.body.map((t) => `<li><span>${esc(t)}</span></li>`).join('')}</ul>`;
  else if (b.kind === 'steps') x = `<div>${b.body.map(([h, s]) => `${h ? `<h3>${esc(h)}</h3>` : ''}<ol>${s.map((t) => `<li><span>${esc(t)}</span></li>`).join('')}</ol>`).join('')}</div>`;
  else if (b.kind === 'grades') {
    const y = 'Yes', n = 'No';
    x = `<div><div class="scroll"><table class="ft"><thead class="lab"><tr><td></td><th scope="col">Standard</th><th scope="col">Charcoal</th><th scope="col">HEPA</th></tr></thead><tbody>${[
      ['Dust, pollen, road grit', y, y, y], ['Odours and exhaust fumes', n, y, 'Ask us'], ['Finest media for pollen, smoke and soot', n, n, y],
      ['Best for', 'Rural and highway driving', 'City traffic, tunnels', 'Allergies, wildfire smoke']].map(([h, ...c]) => `<tr><th scope="row">${h}</th>${c.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  } else throw new Error(`unknown block ${b.kind}`);
  return `<section class="blk"><h2>${esc(b.title)}</h2>${x}</section>`;
}
const factList = (f) => `<ol class="facts n${f.length}">${f.map(([h, t], i) => `<li><span class="hd c" aria-hidden="true">0${i + 1}</span><h3 class="h3">${esc(h)}</h3><p>${esc(t)}</p></li>`).join('')}</ol>`;
const flat = (t) => by(t).flatMap((p) => p.rows.map((r) => ({ p, r }))).sort((a, b) => a.r.make.localeCompare(b.r.make) || a.r.model.localeCompare(b.r.model, 'en', { numeric: true }) || a.r.years.localeCompare(b.r.years));
const pads = (t) => t === 'brake-pads';
const refCol = (t) => !TYPES[t].ref ? '' : pads(t) ? 'FMSI' : 'OE no.'; // calipers have no OE number to show
const tableHead = (t, first, withRef = true) => `<thead class="lab"><tr>${first}${TYPES[t].col ? `<th scope="col">${TYPES[t].col}</th>` : ''}${withRef && refCol(t) ? `<th scope="col">${refCol(t)}</th>` : ''}<th scope="col">Fit</th>${notes[t] ? '<th scope="col">Notes</th>' : ''}</tr></thead>`;
const detailCell = (p, r) => TYPES[p.t].col ? `<td class="k" data-l="${TYPES[p.t].col}">${esc(detail(p, r))}</td>` : '';
const noteCell = (p, r) => notes[p.t] ? `<td class="nt">${esc(r.note)}</td>` : '';
function fitSection(t) {
  const rows = flat(t), numbers = by(t), T = TYPES[t];
  return `<section class="wrap sec" id="fitment" data-fit="${t}" data-col="${T.col}" data-ref="${refCol(t)}"${notes[t] ? ' data-notes' : ''}><div class="row"><div><h2 class="h2">Vehicles this fits</h2><p class="mut gap0">${plural(numbers.length, 'part number')}, ${rows.length.toLocaleString('en-CA')} vehicle listings.</p></div>
<label class="fld lab flt">Filter by vehicle, year or number<input type="search" placeholder="e.g. ${hasPos(t) ? 'Civic 2012 rear' : 'Camry 2010'}" autocomplete="off"></label></div>
<p class="count" role="status" tabindex="-1">Showing the first ${Math.min(25, rows.length)} listings. Use the filter to find yours.</p>
<div class="scroll"><table class="ft stack">${tableHead(t, '<th scope="col">Vehicle</th><th scope="col">Years</th><th scope="col">Ample no.</th>')}<tbody>
${rows.slice(0, 25).map(({ p, r }) => `<tr><th scope="row"><a href="{R}${vehUrl(r)}">${esc(r.make)} ${esc(r.model)}</a></th><td>${r.years}</td><td class="no"><a href="{R}${partUrl(p)}">${p.n}</a></td>${detailCell(p, r)}${refCol(t) ? `<td class="k" data-l="${refCol(t)}">${esc(pads(t) ? refs(p).join(', ') : ref1(p))}</td>` : ''}<td class="w">${fit(r.conf)}</td>${noteCell(p, r)}</tr>`).join('\n')}
</tbody></table></div>
<div class="cta"><button class="btn ink sm more" type="button">Show more</button><button class="btn ink sm clear" type="button" hidden>Clear vehicle</button></div>
${KEY}
<details class="box"><summary class="hd">All ${numbers.length} ${T.one} part numbers</summary><div class="nums">${numbers.map((p) => `<a href="{R}${partUrl(p)}">${p.n}</a>`).join('')}</div></details>
</section>`;
}
/** what the line covers, from the fitment data */
function rangeBlock(t) {
  const rows = by(t).flatMap((p) => p.rows), T = TYPES[t], count = {}, seen = new Set();
  for (const r of rows) { const k = `${r.make} ${r.model}`; if (!seen.has(k)) { seen.add(k); count[r.make] = (count[r.make] || 0) + 1; } }
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]).map(([m]) => m), pos = {};
  if (hasPos(t)) for (const p of by(t)) for (const w of new Set(p.rows.flatMap((r) => r.pos.match(/Front|Rear/g) || []))) pos[w] = (pos[w] || 0) + 1;
  return block({ kind: 'prose', title: 'What we cover', body: [
    `We list ${plural(by(t).length, `${T.one.replace(/s$/, '')} part number`)} for ${plural(seen.size, 'model')} from ${plural(top.length, 'make')}, model years ${span(yearsOf(rows))}.${top.length > 3 ? ` The widest coverage is for ${list(top.slice(0, 5))}.` : ''}${pos.Front && pos.Rear ? ` ${pos.Front} numbers fit the front and ${pos.Rear} fit the rear.` : ''}`,
    `Search by vehicle${T.ref ? `, by Ample number or by ${T.ref} number` : ' or by Ample number'}. Every part number has its own page with the full vehicle list${by(t).every(ref) && !pads(t) ? ', the OE number' : ''} and fitting notes. If yours is not listed, send us your VIN.`] });
}
const T_name = (t) => TYPES[t].one.replace(/s$/, '');
const code = (t) => Object.keys(TYPES).indexOf(t).toString(36); // one letter per line in data/vehicles.js
for (const p of products) {
  const has = TYPES[p.slug], path = `parts/${p.slug}/`, trail = [['Parts', 'parts/'], [p.system, `parts/#${sysId(p.system)}`], [p.name]];
  const nums = has ? by(p.slug) : [];
  const shot = { starter: 'starter-hero-1280.webp', 'brake-caliper': 'caliper-hero-1280.webp' }[p.slug] || pic(p, 'c');
  const rel = p.related.slice(0, 3).map((s) => bySlug[s]);
  page(path, {
    title: has ? `${p.plural} by vehicle${has.ref ? `, ${has.ref}` : ' and part'} number` : `${p.plural}, new replacement parts`, section: 'parts',
    desc: p.summary, ld: [crumbLd([['Parts', 'parts/'], [p.name]], path)],
    body: `<section class="dark hero over"><div class="wrap">${crumb(trail)}<div class="cols"><div>${BAR}<h1>${esc(p.name)}</h1><p class="in">${esc(p.summary)}</p>
${p.use ? `<p class="use"><strong>Fog and off-road use</strong>${esc(p.use)}</p>` : ''}
<ul class="pts">${p.checks.map((c) => `<li><span>${esc(c)}</span></li>`).join('')}</ul>
<div class="cta">${has ? '<a class="btn" href="#fitment">See what it fits</a>' : ''}<a class="btn${has ? ' line' : ''}" href="{R}contact/?part=${encodeURIComponent(p.name)}">Ask about this part</a></div></div>
<div class="shot"><img src="{R}img/${shot}"${cutout(shot)} alt="${esc(p.alt)}" width="900" height="700" fetchpriority="high"></div></div></div></section>
${has ? lookup('Does it fit?', 'Check fitment', p.slug, code(p.slug)) : '<div class="lift"></div>'}
<section class="wrap sec"><h2 class="h2">${esc(p.facts_title)}</h2>${factList(p.facts)}</section>
${p.number ? `<section class="wrap sec duo"><dl class="decode">${p.number.parts.map(([n, t]) => `<div><dt class="hd">${esc(n)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl><div>${BAR}<h2 class="h2">${esc(p.number.title)}</h2><p class="mut">${esc(p.number.text)}</p><a class="tl" href="{R}search/">Search a part number</a></div></section>` : ''}
${has ? fitSection(p.slug) : askBand('Will it fit your vehicle?', `We have not listed vehicles for ${p.plural.replace(/^[A-Z](?![A-Z/])/, (c) => c.toLowerCase())} online yet. Send your VIN and we will confirm the part number.`, `contact/?part=${encodeURIComponent(p.name)}`)}
<div class="wrap sec">${[...p.blocks.slice(0, -1).map(block), has ? rangeBlock(p.slug) : '', block(p.blocks.at(-1))].join('\n')}</div>
${p.spec.length || p.box ? `<section class="wrap sec"><div class="spec">${p.spec.length || has ? `<div><h2>Specifications</h2><dl>${[...(has ? [['Part numbers', `${nums.length}, listed above`]] : []), ...p.spec].map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>` : ''}
${p.box || p.warranty ? `<div>${p.box ? `<h2>In the box</h2><p>${esc(p.box)}</p>${p.notbox ? `<h3>Not in the box</h3><p>${esc(p.notbox)}</p>` : ''}` : ''}${p.warranty ? `<h3>Warranty</h3><p>${esc(p.warranty)}</p>` : ''}</div>` : ''}</div></section>` : ''}
${has ? latest(reviews.all.filter((r) => r.part.startsWith(`${p.slug}/`)), reviewed, `Latest ${T_name(p.slug)} reviews`) : ''}
<section class="wrap sec"><h2 class="h2">Often replaced together</h2><div class="tiles gap">${rel.map(tile).join('')}<a class="tile all" href="{R}parts/#${sysId(p.system)}">${BAR}<span class="hd">All ${p.system === 'A/C and heat' ? 'A/C and heat' : p.system.toLowerCase()} parts</span></a></div></section>
<div class="end"></div>`,
  });
}

// ---------------------------------------------------------------- one page per part number
const orderOf = Object.keys(TYPES);
/** facts and blocks of the line that hold for this one part number */
function partFacts(p, line) {
  const f = line.part_facts || line.facts, type = p.spec?.find(([k]) => k === 'Type')?.[1];
  return Array.isArray(f) ? f : [line.facts[0], f[type], ...line.facts.slice(2)];
}
function partBlocks(p, line) {
  const type = p.spec?.find(([k]) => k === 'Type')?.[1], other = p.t !== 'rack-and-pinion' ? null : /^Electric/.test(type) ? /hydraulic racks/i : /electric (\(EPS\) )?racks/i;
  return line.blocks.filter((b) => !b.line_only).map((b) => !other ? b : b.kind === 'steps' ? { ...b, body: b.body.filter(([h]) => !other.test(h)) }
    : { ...b, body: b.body.map((t) => t.split(/(?<=\.) /).filter((x) => !other.test(x)).join(' ')) });
}
/** A pad number ending in M or AM is semi-metallic; every other pad is ceramic (Jay, 2026-12-24) */
const isMetallic = (p) => pads(p.t) && /M$/.test(p.n);
const HEAT = ['Handles more heat', 'A semi-metallic compound copes with more heat than a ceramic one, which suits towing and heavier vehicles. It makes more dust.'];
const lineFor = (p) => !isMetallic(p) ? bySlug[p.t] : { ...bySlug[p.t],
  blocks: bySlug[p.t].blocks.map((b) => b.kind === 'rows' && !b.line_only ? { ...b, body: b.body.map((x) => /ceramic/i.test(x[1]) ? HEAT : x) } : b) };
const indexable = (rows) => rows.some((r) => r.conf !== 'c');
for (const p of parts) {
  const T = TYPES[p.t], line = lineFor(p), path = partUrl(p), pos = posText(p), years = span(yearsOf(p.rows));
  const veh = [...new Set(p.rows.map((r) => `${r.make} ${r.model}`))], name = `${p.n} ${pos ? `${pos.toLowerCase()} ` : ''}${one(p)}`;
  const sold = Object.fromEntries(p.spec || []);
  const box = sold['Sold as'] === 'Pack of 2' ? 'Two filters.' : sold['Sold as'] === 'Pair' ? 'Two gaskets.' : line.box;
  const shared = line.spec.filter(([k]) => k === 'Condition' || k === 'Core charge');
  const spec = [['Ample part number', p.n], ...(ref(p) ? [[pads(p.t) ? 'FMSI number' : 'Replaces OE number', ref(p)]] : []), ...(pos ? [['Position', pos]] : []), ...(p.amps ? [['Output', `${p.amps} A`]] : []), ...(p.kw ? [['Rated power', `${Number(p.kw).toFixed(1)} kW`]] : []), ...(p.spec || []), ...(p.pair ? [['Other side', p.pair]] : []), ...(p.old ? [['Earlier Ample number', p.old.join(', ')]] : []), ...(pads(p.t) ? [['Compound', isMetallic(p) ? 'Semi-metallic' : 'Ceramic'], ['Condition', 'New']] : shared)];
  const trail = [['Parts', 'parts/'], [line.plural, `parts/${p.t}/`], [p.n]];
  const type = p.t === 'rack-and-pinion' ? { Hydraulic: 'hydraulic ', 'Electric (EPS)': 'electric (EPS) ' }[sold.Type] || '' : '';
  const o = { noun: type + one(p), pos, isPads: pads(p.t), showPos: hasPos(p.t), engines: TYPES[p.t].col === 'Engine' && p.t !== 'cabin-air-filter', ref: ref(p), line };
  const rs = reviews.of(p), text = about(p, o), facts = partFacts(p, line), mates = companions(p, { vehicles, order: orderOf, related: line.related });
  page(path, {
    title: `${name}${ref(p) ? `, ${T.ref} ${ref1(p)}` : ''} | Ample`, section: 'parts', noindex: !indexable(p.rows),
    desc: `Ample ${name}. ${ref(p) ? `${refName(p)} ${ref1(p)}. ` : ''}Fits ${years} ${list(veh.slice(0, 3))}${veh.length > 3 ? ` and ${veh.length - 3} more` : ''}.${line.warranty ? ' New, 1-year warranty.' : ''}`,
    ld: [crumbLd(trail, path), { '@type': 'Product', name: `Ample ${name}`, sku: p.n, mpn: p.n, brand: { '@type': 'Brand', name: 'Ample' }, category: line.plural, image: `${SITE_URL}img/${pic(line, 'c')}`, url: SITE_URL + path, itemCondition: 'https://schema.org/NewCondition', description: text[0], additionalProperty: spec.slice(1).map(([name, value]) => ({ '@type': 'PropertyValue', name, value })), ...reviewLd(rs) }],
    body: `<section class="dark hero"><div class="wrap">${crumb(trail)}<div class="cols"><div>${BAR}<h1>${p.n}</h1><p class="in">${esc(`${pos ? `${pos} ${one(p)}` : cap(p)}. Fits ${list(veh.slice(0, 3))}${veh.length > 3 ? ` and ${plural(veh.length - 3, 'more model')}` : ''}, ${years}.`)}</p>${p.test ? `<p>${testTag(true)}</p>` : ''}${ratingLine(rs)}
<ul class="pts">${(line.part_checks || line.checks).map((c) => `<li><span>${esc(c)}</span></li>`).join('')}</ul><div class="cta"><a class="btn" href="{R}contact/?part=${encodeURIComponent(p.n)}">Ask about ${p.n}</a><a class="btn line" href="{R}parts/${p.t}/">About our ${T.many}</a></div></div>
<div class="shot"><img src="{R}img/${pic(line, 'c')}" alt="${esc(line.alt)}" width="900" height="700"></div></div></div></section>
<section class="wrap sec"><h2 class="h2">Vehicles it fits</h2><div class="scroll gap"><table class="ft stack">${tableHead(p.t, '<th scope="col">Vehicle</th><th scope="col">Years</th>', false)}<tbody>
${p.rows.map((r) => `<tr><th scope="row"><a href="{R}${vehUrl(r)}">${esc(r.make)} ${esc(r.model)}</a></th><td>${r.years}</td>${detailCell(p, r)}<td class="w">${fit(r.conf)}${testTag(p.test !== 1 && r.test)}</td>${noteCell(p, r)}</tr>`).join('\n')}
</tbody></table></div>${KEY}</section>
<div class="wrap sec">${block({ kind: 'prose', title: `About ${p.n}`, body: text })}</div>
<section class="wrap sec"><h2 class="h2">${esc(line.part_facts_title || line.facts_title)}</h2>${factList(facts)}</section>
<section class="wrap sec"><div class="spec"><div><h2>Specifications</h2><dl>${spec.map(([k, v]) => `<div><dt>${k}</dt><dd>${k === 'Other side' ? `<a href="{R}parts/${p.t}/${slug(v)}/">${v}</a>` : esc(v)}</dd></div>`).join('')}</dl></div>${box || line.warranty ? `<div>${box ? `<h2>In the box</h2><p>${esc(box)}</p>` : ''}${line.warranty ? `<h${box ? 3 : 2}>Warranty</h${box ? 3 : 2}><p>${esc(line.warranty)}</p>` : ''}</div>` : ''}</div></section>
<div class="wrap sec">${[...(p.oem ? [{ kind: 'rows', title: 'OE numbers it crosses to', body: p.oem.map(([mk, x]) => [mk, x.join(', ')]) }] : []), ...partBlocks(p, line), { kind: 'rows', title: `Questions about ${p.n}`, body: questions(p, o) }].map(block).join('\n')}</div>
${reviewSection(p, rs)}
${mates ? `<section class="wrap sec"><div class="row"><h2 class="h2">Also for the ${esc(mates.model.name)}</h2><a class="tl" href="{R}${vehUrl(mates.model)}">See all its parts</a></div><p class="mut gap0">Other Ample parts we list for the ${mates.years} ${esc(mates.model.name)}. Check the years and notes for each one.</p><ul class="vlist gap">${mates.items.map(({ part, row, years }) => partCard({ part, row: { ...row, years } })).join('\n')}</ul></section>` : ''}
${askBand('Not sure it is your trim?', 'Send us your VIN and we will confirm the right part before you order.', `contact/?part=${encodeURIComponent(p.n)}`)}
<div class="end"></div>`,
  });
}

// ---------------------------------------------------------------- vehicles
// A family page (F-250) also lists the parts filed under the truck's other names, each marked with its own name.
const familyItems = (make, model) => {
  const m = vehicles.get(make), more = families.get(make)?.get(model);
  if (!more) return [...m.get(model)];
  const seen = new Map();
  for (const name of [model, ...more]) for (const x of m.get(name)) {
    const { years, engine, pos, conf, note } = x.row, k = [x.part.t, x.part.slug, years, engine, pos, conf, note].join('|');
    if (!seen.has(k)) seen.set(k, { ...x, names: [name] });
    else if (!seen.get(k).names.includes(name)) seen.get(k).names.push(name);
  }
  return [...seen.values()].map((x) => ({ ...x, as: list(x.names) }));
};
const familyOf = (make, model) => [...(families.get(make) || [])].find(([, x]) => x.includes(model))?.[0];
// all logo files are the same size, with the mark already trimmed and centred; a make with no file shows its name only
const makeLogo = (m) => existsSync(join(HERE, `static/img/makes/${slug(m)}.webp`)) ? `<img src="{R}img/makes/${slug(m)}.webp" alt="" width="76" height="46" loading="lazy">` : '';
const vehTypes = (items) => Object.keys(TYPES).filter((t) => items.some((x) => x.part.t === t));
// Car photos beside the model names. A model without one shows its name and years only.
const cars = JSON.parse(readFileSync(join(HERE, 'data/cars.json'), 'utf8'));
const carImg = (make, model) => { const id = cars.models[`${make}|${model}`]; return id ? `<img src="{R}img/cars/${id}.webp" alt="" width="128" height="64" loading="lazy">` : ''; };
page('vehicles/', {
  title: 'Shop auto parts by vehicle', section: 'vehicles', ld: [crumbLd([['Home', ''], ['Vehicles']], 'vehicles/')],
  desc: `Pick your make and model to see the Ample parts that fit. ${nVehicles.toLocaleString('en-CA')} models from ${vehicles.size} makes.`,
  body: `<section class="dark hero over"><div class="wrap">${crumb([['Home', ''], ['Vehicles']])}<div class="cols"><div>${BAR}<h1 class="big">Vehicles</h1></div><p class="in">Brakes, cooling, A/C, steering, electrical, filters and engine parts for ${nVehicles.toLocaleString('en-CA')} models from ${vehicles.size} makes. For any other part, send us your VIN.</p></div></div></section>
${lookup('Your vehicle', 'Show what fits')}
<section class="wrap sec"><h2 class="h2">Pick a make</h2><div class="makes marks gap">${[...vehicles].map(([m, x]) => `<a href="{R}vehicles/${slug(m)}/">${makeLogo(m)}<span class="hd">${esc(m)}</span><span>${plural(x.size, 'model')}</span></a>`).join('')}</div>
<p class="note">Carmaker names and logos belong to their owners and only show which vehicles our parts fit. Ample is not affiliated with the carmakers.</p></section>
<div class="end"></div>`,
});
for (const [make, models] of vehicles) {
  const mp = `vehicles/${slug(make)}/`, trail = [['Vehicles', 'vehicles/'], [make]];
  const all = [...models.values()].flat(), kinds = several(vehTypes(all));
  page(mp, {
    title: `${make} ${kinds}`, section: 'vehicles', ld: [crumbLd(trail, mp)], noindex: !indexable(all.map((x) => x.row)),
    desc: `Ample ${kinds} for ${plural(models.size, `${make} model`)}, ${span(yearsOf(all.map((x) => x.row)))}. Pick your model for part numbers, years and fit notes.`,
    body: `<section class="dark hero"><div class="wrap">${crumb(trail)}<div class="cols"><div>${BAR}<h1>${esc(make)} parts</h1></div><p class="in">${upper(kinds)} for ${plural(models.size, `${esc(make)} model`)}. Pick yours to see part numbers, years and fit notes.</p></div></div></section>
<section class="wrap gap2"><h2 class="sr">Models</h2><div class="makes cars">${[...models.keys()].map((m) => `<a href="{R}${mp}${slug(m)}/">${carImg(make, m)}<span class="hd${m.length > 16 ? ' long' : ''}">${esc(m)}</span><span>${span(yearsOf(familyItems(make, m).map((i) => i.row))).replace(' to ', '-')}</span></a>`).join('')}</div>
${[...models.keys()].some((m) => cars.models[`${make}|${m}`]) ? '<p class="note">Each picture shows one version of the model, so your year or trim may look different. <a href="{R}photo-credits/">Photo credits</a></p>' : ''}</section>
${askBand('Model not listed?', 'Send us your VIN and we will look it up.', `contact/?vehicle=${encodeURIComponent(make)}`)}<div class="end"></div>`,
  });
  for (const model of models.keys()) {
    const items = familyItems(make, model), others = families.get(make)?.get(model), head = familyOf(make, model);
    const path = mp + slug(model) + '/', name = `${make} ${model}`, years = yearsOf(items.map((x) => x.row)), types = vehTypes(items), kinds2 = several(types);
    const last = (x) => Math.max(...yearList(x.row.years));
    items.sort((a, b) => types.indexOf(a.part.t) - types.indexOf(b.part.t) || last(b) - last(a) || a.row.pos.localeCompare(b.row.pos) || a.part.n.localeCompare(b.part.n, 'en', { numeric: true }));
    const crumbs = [['Vehicles', 'vehicles/'], [make, mp], [model]];
    const groups = systems.map((s) => [s, items.filter((x) => bySlug[x.part.t].system === s)]).filter(([, x]) => x.length);
    page(path, {
      title: `${name} ${kinds2}, ${span(years)}`, section: 'vehicles', noindex: !indexable(items.map((x) => x.row)), ld: [crumbLd(crumbs, path)],
      desc: `Ample ${kinds2} for the ${span(years)} ${name}. ${plural(new Set(items.map((x) => x.part.n)).size, 'part number')} with years, ${types.some(hasPos) ? 'position, engine' : 'engine'} and fit notes.`,
      body: `<section class="dark hero"><div class="wrap">${crumb(crumbs)}<div class="cols vh"><div>${BAR}<h1>Parts for the <span id="vy"></span>${esc(name)}</h1><p class="in">${upper(kinds2)} matched by model and year. Check the notes for your engine, trim or brake size.</p>${others ? `<p class="in">Includes the ${esc(list(others))}. Each part shows which version it fits.</p>` : head ? `<p class="in"><a href="{R}${mp}${slug(head)}/">See parts for every ${esc(head)} version</a></p>` : ''}</div>
<div class="panel"><p class="lab">Your vehicle</p><p class="hd v">${esc(name)}</p><label class="fld lab">Year<select id="vyear" data-v="${esc(name)}" autocomplete="off"><option value="">All years</option>${[...years].sort((a, b) => b - a).map((y) => `<option>${y}</option>`).join('')}</select></label><a href="{R}vehicles/">Change vehicle</a></div></div></div></section>
${groups.length > 1 ? `<nav class="wrap gap2 chips" aria-label="Parts on this page">${groups.map(([s]) => `<a class="chip" href="#${sysId(s)}">${s}</a>`).join('')}</nav>` : ''}
${groups.map(([s, x], i) => `<section class="wrap vsys ${i ? 'sec' : 'gap2'}" id="${sysId(s)}"><div class="syshead"><span class="tick" aria-hidden="true"></span><h2>${s}</h2><span class="lab n">${plural(x.length, 'match', 'matches')}</span></div><ul>${x.map(partCard).join('\n')}</ul><p class="none key" hidden>Nothing listed for that year. Send us your VIN and we will check.</p></section>`).join('\n')}
<div class="wrap">${KEY}</div>
${askBand('Need another part?', `Ignition coils, belt tensioners, wiper motors and more. Send your VIN and we will confirm what fits your ${esc(model)}.`, `contact/?vehicle=${encodeURIComponent(name)}`, 'Ask us to check', ' data-ask')}
${guarantee()}<div class="end"></div>`,
    });
  }
}

// ---------------------------------------------------------------- story, distributors, contact, search, 404
page('story/', {
  title: 'Our story and guarantee', section: 'story', desc: 'In the parts trade since 2009. How Ample started, what we stock and how our fit guarantee and 1-year parts warranty work.',
  ld: [crumbLd([['Home', ''], ['Our story']], 'story/')],
  body: `<section class="dark hero"><div class="wrap">${crumb([['Home', ''], ['Our story']])}<div class="cols"><div>${BAR}<h1>In the parts trade since 2009.</h1><p class="in">We started out supplying shops. A decade of watching inconsistent parts fail is why Ample exists.</p></div><div class="shot"><img src="{R}img/alternator-c.webp" alt="Ample alternator" width="643" height="540" fetchpriority="high"></div></div></div></section>
<section class="wrap sec"><h2 class="h2">How we got here</h2><ol class="facts n3">
${[['2009', 'Into the trade', 'We entered the auto parts industry, supplying shops and other suppliers.'], ['2011 to 2019', 'Learning the supply chain', 'Years of filling orders showed us how uneven replacement parts can be from one box to the next. We spent this time building the supplier relationships Ample now runs on.'], ['2019 to today', 'Ample', 'Ample launched in 2019 under its own name and its own box. The range now runs to over 10,000 part numbers.']].map(([y, h, t], i) => `<li${i === 2 ? ' class="r"' : ''}><p class="hd y">${y}</p><h3 class="h3">${h}</h3><p>${t}</p></li>`).join('')}</ol></section>
<section class="wrap sec"><div class="feat"><div class="i"><img src="{R}img/brakepads-c.webp" alt="Ample brake pads with their box" loading="lazy" width="900" height="717"></div><div class="x">${BAR}<h2>New parts, with our name on the box.</h2><p>New units where others sell rebuilt ones. Plain statements of what is in the box and what is not. A stated warranty on every page that has one.</p></div></div></section>
${guarantee(' id="guarantee"')}<div class="end"></div>`,
});
const trail1 = (t) => [['Home', ''], [t]];
page('distributors/', {
  title: 'Wholesale auto parts for distributors and shops', section: 'distributors', desc: 'Open an Ample wholesale account. Over 10,000 part numbers, new units with no cores to manage, and pricing for the lines you stock.',
  ld: [crumbLd(trail1('Distributors'), 'distributors/')],
  body: `<section class="dark hero"><div class="wrap">${crumb(trail1('Distributors'))}<div class="cols topa"><div>${BAR}<h1>Stock Ample in your shop.</h1><p class="in">Wholesale accounts for distributors and repair shops. Tell us what you sell and we will come back with pricing.</p>
<ul class="offers">${[['Over 10,000 part numbers', 'Braking, cooling, electrical, engine, A/C and heat, steering, filters, wipers and lighting.'], ['No cores to manage', 'Calipers, alternators, starters, steering racks and pumps are brand new. No core charge to bill and no cores to ship back.'], ['Cross-referenced', 'Brake pads are listed by FMSI number and most other parts by OE number, each with the vehicles they fit. Number search also knows many numbers from other brands.'], ['Wholesale pricing', 'Pricing is set for the lines and volume you stock. Tell us both and we will quote.']].map(([h, t]) => `<li><h3>${h}</h3><p>${t}</p></li>`).join('')}</ul></div>
${form('wholesale', 'Request wholesale pricing', field('Business name', 'business', { auto: 'organization', req: 1, max: 100 }) + field('Your name', 'name', { auto: 'name', req: 1, max: 100 }) + field('Email', 'email', { type: 'email', auto: 'email', req: 1 }) + field('Phone (optional)', 'phone', { type: 'tel', auto: 'tel', max: 40 }) + '<label class="fld lab full">What do you stock or need?<textarea name="message" rows="4" maxlength="4000" required></textarea></label>', 'Send request')}</div></div></section>
<section class="wrap sec duo">${partRow(lines('brake-pads', 'brake-caliper', 'alternator', 'radiator', 'ac-compressor', 'rack-and-pinion'), 'mosaic three')}<div>${BAR}<h2 class="h2">Stock the range from one supplier.</h2><p class="mut">Pads, calipers, alternators, starters, radiators, compressors, racks and more, all under one name. Each brake pad box label carries the part number and a barcode.</p><a class="tl" href="{R}parts/">See all parts</a></div></section>
<section class="wrap sec duo"><div><h2 class="h2">Buying for your own vehicle?</h2><p class="mut">Ask us about a part or send your VIN and we will confirm what fits.</p></div><div class="mail"><a href="{R}contact/"><span class="lab">Ask a question</span><b>Contact form</b></a><a href="mailto:${TRADE_EMAIL}"><span class="lab">Wholesale</span><b>${TRADE_EMAIL}</b></a></div></section><div class="end"></div>`,
});
page('contact/', {
  title: 'Contact Ample', section: 'contact', desc: 'Ask about a part, check fitment by VIN or request pricing. We reply within two business days.',
  ld: [crumbLd(trail1('Contact'), 'contact/')],
  body: `<section class="dark hero"><div class="wrap">${crumb(trail1('Contact'))}<div class="cols topa"><div>${BAR}<h1>Ask about a part.</h1><p class="in">Send the part number or your VIN. We will confirm what fits and tell you the price.</p>
<div class="mail gap"><a href="mailto:${EMAIL}"><span class="lab">Email</span><b>${EMAIL}</b></a><a href="mailto:${TRADE_EMAIL}"><span class="lab">Wholesale</span><b>${TRADE_EMAIL}</b></a></div></div>
${form('contact', 'Send a message', field('Your name', 'name', { auto: 'name', req: 1, max: 100 }) + field('Email', 'email', { type: 'email', auto: 'email', req: 1 }) + field('Part number (optional)', 'part', { max: 80 }) + field('Vehicle or VIN (optional)', 'vehicle', { max: 80 }) + '<label class="fld lab full">Your question<textarea name="message" rows="5" maxlength="4000" required></textarea></label>', 'Send message')}</div></div></section><div class="end"></div>`,
});
page('review/', {
  title: 'Review an Ample part', desc: 'Tell other drivers and shops whether your Ample part fit and how it went in. Low ratings stay up.',
  ld: [crumbLd([['Home', ''], ['Review a part']], 'review/')], body: reviewPage(preview),
});
page('search/', {
  title: 'Search by part number', noindex: true, desc: 'Look up an Ample, OE or FMSI number.',
  body: `<section class="dark hero"><div class="wrap">${crumb(trail1('Search'))}<div class="cols"><div>${BAR}<h1 id="rh">Search by number</h1><p class="in">Ample, OE and FMSI numbers for every part line we list online, and many numbers from other brands.</p></div><form class="find" action="{R}search/" role="search"><input ${SEARCH} aria-label="Part, OE or FMSI number" placeholder="Part, OE or FMSI no." required><button aria-label="Search"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#141618" stroke-width="1.6"><circle cx="7" cy="7" r="5"/><path d="M11 11l4 4"/></svg></button></form></div></div></section>
<section class="wrap gap2"><div id="vmatch" hidden><h2 class="h3">Shop by vehicle</h2><div class="chips gap"></div></div><div class="scroll gap" id="rt" hidden><table class="ft stack"><thead class="lab"><tr><th scope="col">Ample no.</th><th scope="col">Part</th><th scope="col">Replaces</th><th scope="col">Fits</th></tr></thead><tbody id="results"></tbody></table></div>
<div id="nomatch" hidden><p>We could not find that number online. We stock more than the lists on this site, so send it to us and we will check.</p><div class="cta"><a class="btn" href="{R}contact/">Send us the number</a></div></div><noscript><p>Number search needs JavaScript. Every number is also listed on the page for its <a href="{R}parts/">part line</a>.</p></noscript></section><div class="end"></div>`,
});
page('photo-credits/', {
  title: 'Photo credits', section: 'vehicles', noindex: true,
  desc: 'Photographers and licences for the car photos on the model pages.',
  body: `<section class="dark hero"><div class="wrap">${crumb([['Vehicles', 'vehicles/'], ['Photo credits']])}<div class="cols"><div>${BAR}<h1>Photo credits</h1></div><p class="in">The car photos on our model pages come from Wikimedia Commons. We removed the background, cropped and resized each one. The edited photos stay under the same licence as the original.</p></div></div></section>
<section class="wrap gap2"><ul class="creds">${Object.values(cars.photos).map((p) => `<li><a href="${esc(p.url)}" rel="noopener">${esc(p.title)}</a> by ${esc(p.by)}, ${p.licUrl ? `<a href="${esc(p.licUrl)}" rel="license noopener">${esc(p.lic)}</a>` : esc(p.lic)}</li>`).join('')}</ul></section><div class="end"></div>`,
});
page('404.html', {
  title: 'Page not found', noindex: true, desc: 'That page is not here.',
  body: `<section class="dark hero"><div class="wrap">${BAR}<h1>Page not found.</h1><p class="in">The part you are looking for may have moved. Search by number or start from your vehicle.</p><div class="cta"><a class="btn" href="{R}vehicles/">Shop by vehicle</a><a class="btn line" href="{R}parts/">All parts</a></div></div></section><div class="end"></div>`,
});

// ---------------------------------------------------------------- lookup data (plain scripts, loaded on demand)
const js = (name, v) => put(`data/${name}.js`, `(window.AMPLE=window.AMPLE||{})[${JSON.stringify(name)}]=${JSON.stringify(v)};\n`);
const allYears = yearsOf(parts.flatMap((p) => p.rows));
const V = {};
// [model, years, part lines, other names it covers]; those other names are not listed a second time
for (const [mk, m] of vehicles) V[mk] = [...m.keys()].filter((md) => !familyOf(mk, md)).map((md) => {
  const x = familyItems(mk, md), more = families.get(mk)?.get(md);
  return [md, yearText(yearsOf(x.map((i) => i.row))), vehTypes(x).map(code).join(''), ...(more ? [more] : [])];
});
Object.defineProperties(V, { _min: { value: Math.min(...allYears), enumerable: false }, _max: { value: Math.max(...allYears), enumerable: false } });
put('data/vehicles.js', `(window.AMPLE=window.AMPLE||{}).vehicles=Object.defineProperties(${JSON.stringify(V)},{_min:{value:${V._min}},_max:{value:${V._max}}});\n`);
js('numbers', parts.map((p) => {
  const v = [...new Set(p.rows.map((r) => `${r.make} ${r.model}`))];
  return [p.n, p.t, [...new Set([...refs(p), ...(p.old || [])])], `${posText(p) ? `${posText(p)}. ` : ''}${v.slice(0, 3).join(', ')}${v.length > 3 ? ` and ${v.length - 3} more` : ''}`, cap(p), ...(p.key || p.alt || p.oem ? [[...(p.key && p.key !== p.fmsi ? [p.key] : []), ...also(p), ...(p.oem || []).flatMap(([, x]) => x), ...(p.alt || [])]] : [])];
}));
for (const t of Object.keys(TYPES)) js(`fit-${t}`, flat(t).map(({ p, r }) => [r.make, r.model, r.years, TYPES[t].col ? detail(p, r) : '', r.conf, p.n, pads(t) ? refs(p).join(', ') : ref1(p), ...(notes[t] ? [r.note] : []), ...(pads(t) && also(p).length ? [also(p).join(' ')] : [])]));

// ---------------------------------------------------------------- old URLs, sitemap, robots
if (!preview) {
  const old = { catalog: 'parts/', gold: 'story/', 'p/caliper-npc': 'parts/brake-caliper/', 'p/pad-sensor': 'parts/pad-wear-sensor/', 'p/radiator-urk': 'parts/radiator/', 'p/radiator-fans': 'parts/radiator-fan/', 'p/water-pump-awn': 'parts/water-pump/', 'p/compressor': 'parts/ac-compressor/', 'p/condenser': 'parts/ac-condenser/', 'p/lighting': 'parts/led-bulbs/', 'p/tensioner': 'parts/belt-tensioner/', 'p/gasket': 'parts/gaskets/', 'p/rack-pinion': 'parts/rack-and-pinion/', 'p/air-filter': 'parts/engine-air-filter/', 'p/cabin-filter': 'parts/cabin-air-filter/' };
  for (const s of ['brake-pads', 'abs-sensor', 'heater-core', 'alternator', 'starter', 'ignition-coil', 'wiper-motor', 'power-steering-pump']) old[`p/${s}`] = `parts/${s}/`;
  for (const [from, to] of Object.entries(old)) put(`${from}/index.html`, `<!doctype html>\n<html lang="en-CA"><head><meta charset="utf-8"><title>Moved | Ample</title><link rel="canonical" href="${SITE_URL}${to}"><meta http-equiv="refresh" content="0; url=${SITE_URL}${to}"></head><body><p>This page moved to <a href="${SITE_URL}${to}">${SITE_URL}${to}</a>.</p></body></html>\n`);
  const today = new Date().toISOString().slice(0, 10);
  put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  put('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
}
console.log(`${preview ? 'preview' : 'build'} ok: ${products.length} part lines, ${parts.length} part numbers, ${nVehicles} models from ${vehicles.size} makes, ${sitemap.length} pages for search engines`);
