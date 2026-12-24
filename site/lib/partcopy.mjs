// Writes the copy that is specific to one part number, from its own fitment
// rows. Nothing here states a fact that is not in the data for that part.
import { yearList, yearText } from './data.mjs';
import { list } from './layout.mjs';

const said = (set) => list(yearText(set).split(', ').map((y) => y.replace('-', ' to ')));
const last = (set) => Math.max(...set);
const a = (s) => `${/^[aeiou]/i.test(s) || /^A\/C/.test(s) ? 'an' : 'a'} ${s}`;
const low = (s) => s.toLowerCase();
const places = (set) => list([...new Set([...set].flatMap((x) => low(x).split(', ')))]);
const litres = (e) => [...e].sort((x, y) => parseFloat(x) - parseFloat(y));
const flip = (s) => low(s).replace(/left|right/, (x) => x === 'left' ? 'right' : 'left');
const first = (s) => s[0].toUpperCase() + s.slice(1);

/** One entry per make and model, with every year and engine of its rows. */
function models(p) {
  const m = new Map();
  for (const r of p.rows) {
    const k = `${r.make} ${r.model}`;
    if (!m.has(k)) m.set(k, { name: k, make: r.make, model: r.model, years: new Set(), engines: new Set(), pos: new Set(), conf: new Set(), rows: [] });
    const x = m.get(k);
    for (const y of yearList(r.years)) x.years.add(y);
    for (const e of r.engine.split(', ').filter(Boolean)) x.engines.add(e);
    if (r.pos) x.pos.add(r.pos);
    x.conf.add(r.conf); x.rows.push(r);
  }
  return [...m.values()];
}
/** The vehicle a page talks about first: sure fits, then newest, then longest run. */
const mainModel = (ms) => [...ms].sort((x, y) => x.conf.has('c') - y.conf.has('c') || last(y.years) - last(x.years) || y.years.size - x.years.size)[0];

/** Paragraphs for the "About" section. o: {noun, pos, isPads, showPos, engines, ref, line} */
export function about(p, o) {
  const ms = models(p), makes = [...new Set(ms.map((m) => m.make))], all = new Set(ms.flatMap((m) => [...m.years])), out = [];
  const what = o.isPads ? `a set of ${o.pos ? `${low(o.pos)} ` : ''}brake pads` : a(`${o.pos ? `${low(o.pos)} ` : ''}${o.noun}`);
  const named = (m) => `${m.name} (${said(m.years)})`;
  let s = `Ample ${p.n} is ${what} for `;
  if (ms.length === 1) s += `the ${ms[0].name}, model years ${said(ms[0].years)}.`.replace(/model years (\d{4})\.$/, 'model year $1.');
  else if (ms.length <= 4) s += `the ${list(ms.map(named))}.`;
  else {
    const long = [...ms].sort((x, y) => y.years.size - x.years.size)[0], fresh = [...ms].sort((x, y) => last(y.years) - last(x.years) || y.years.size - x.years.size).find((m) => m !== long);
    s += `${ms.length} models from ${makes.length > 4 ? `${makes.length} makes, including ${list(makes.slice(0, 3))}` : list(makes)}, between ${Math.min(...all)} and ${last(all)}. The longest run is the ${named(long)}. It is also listed for the ${named(fresh)}.`;
  }
  out.push(s);

  const t = [];
  if (p.amps) t.push(`It is rated at ${p.amps} A. Compare that with the label on your old alternator, because some models were sold with more than one output.`);
  if (p.kw) t.push(`It is rated at ${Number(p.kw).toFixed(1)} kW.`);
  if (o.engines) {
    const eng = litres(new Set(ms.flatMap((m) => [...m.engines]))), blank = p.rows.filter((r) => !r.engine).length;
    if (eng.length === 1 && !blank) t.push(`Every listing is for the ${eng[0]} engine. If yours has a different engine, send us your VIN before you order.`);
    else if (eng.length && ms.length > 1 && ms.length <= 4 && !blank && new Set(ms.map((m) => [...m.engines].join())).size > 1) t.push(`The engine matters: ${list(ms.map((m) => `${list(litres(m.engines))} in the ${m.name}`))}.`);
    else if (eng.length) t.push(`It is listed with ${eng.length > 5 ? `${eng.length} engines, including the ${list(eng.slice(0, 3))}` : `the ${list(eng)}`}${eng.length > 5 ? '' : eng.length > 1 ? ' engines' : ' engine'}. Check the engine next to your vehicle before you order.`);
    if (eng.length && blank) t.push(`${blank === 1 ? 'One listing does' : `${blank} listings do`} not name an engine, so compare the number on your old part there.`);
  }
  const posn = new Set(p.rows.map((r) => r.pos).filter(Boolean));
  if (!o.pos && !o.isPads && posn.size) t.push(posn.size === 1 ? `Position: ${places(posn)}.` : 'The position changes with the vehicle, so read it in the list above.');
  if (p.pair) t.push(`The ${flip(o.pos)} caliper is ${p.pair}. Left is the driver side.`);
  if (o.pos === 'Front or rear') t.push('It goes on the front of some vehicles and the rear of others. The list above shows which.');
  const noted = p.rows.filter((r) => r.note && !/^(Mexico|Canada)\b[^;]*$/.test(r.note));
  if (noted.length === 1) t.push(`One listing has a condition. ${noted[0].make} ${noted[0].model}, ${said(new Set(yearList(noted[0].years)))}: ${noted[0].note.replace(/\.$/, '')}.`);
  else if (noted.length) t.push(`${noted.length === p.rows.length ? 'Every listing has' : `${noted.length} of the ${p.rows.length} listings have`} a note on trim, equipment or build date. Read it before you order.`);
  if (t.length) out.push(t.join(' '));

  const n = { h: 0, m: 0, c: 0 }; for (const r of p.rows) n[r.conf]++;
  const tot = p.rows.length, bits = [];
  const some = (k) => k === tot ? (tot === 1 ? 'the listing' : tot === 2 ? 'both listings' : `all ${tot} listings`) : k === 1 ? 'one listing' : `${k} listings`;
  if (n.h) bits.push(`Two or more catalogues agree on ${some(n.h)}.`);
  if (n.m) bits.push(`${n.h ? 'One' : 'So far one'} catalogue backs ${some(n.m)}, marked Listed fit.`);
  if (n.c) bits.push(`${first(some(n.c))} ${n.c === 1 ? 'needs' : 'need'} a check first. Send us your VIN before you order for ${n.c === tot ? (tot === 1 ? 'this vehicle' : 'any of these vehicles') : n.c === 1 ? `the ${ms.find((m) => m.conf.has('c')).name}` : 'those vehicles'}.`);
  out.push(bits.join(' '));
  return out;
}

/** Questions and answers about this part number. Same o as about(). */
export function questions(p, o) {
  const m = mainModel(models(p)), q = [], sure = !m.conf.has('c'), caliper = p.t === 'brake-caliper';
  const where = m.pos.size === 1 && o.showPos ? `, ${places(m.pos)}` : '', eng = m.engines.size ? ` with the ${list(litres(m.engines))} engine${m.engines.size > 1 ? 's' : ''}` : '';
  q.push([`Does ${p.n} fit the ${m.name}?`, sure ? `${m.conf.has('m') ? 'It is listed' : 'Yes,'} for ${said(m.years)}${where}${eng}. ${m.conf.has('m') ? `One catalogue backs ${m.rows.length > 1 ? 'some of this' : 'it'}, so compare the number on your old part. ` : ''}${m.rows.some((r) => r.note) ? 'Check the note next to it in the list. ' : ''}If you are not sure of your version, send us your VIN.` : `We list it for ${said(m.years)}${where}${eng}, but our sources are thin or disagree. Send us your VIN and we will confirm it first.`]);
  if (o.ref) {
    const nums = o.ref.split(', ');
    q.push(p.fmsi ? [`What is the FMSI number of ${p.n}?`, `${p.fmsi}. It describes the shape of the pad, so pads with the same FMSI number have the same shape.`]
      : [`Which OE number does ${p.n} replace?`, `${list(nums)}. ${nums.length > 1 ? 'If one of these is' : 'If that is'} the number on your old part, this is the match.`]);
  } else q.push([`How do I match ${p.n} to my old part?`, caliper ? 'Compare the side, piston count, hose connection and mounting points with your old caliper. If anything looks different, send us your VIN or the casting number on the old one.' : 'Send us the number on your old part, or your VIN, and we will check it for you.']);
  if (p.cross) q.push([`Does ${p.n} replace ${list(p.cross)}?`, `Yes, for the vehicles in the list above. ${p.n} covers the ${p.cross.length > 1 ? 'applications' : 'application'} of FMSI ${list(p.cross)} as well as ${p.fmsi}. ${p.rows.some((r) => /^Replaces FMSI/.test(r.note)) ? 'The note next to a vehicle tells you which number it replaces there. ' : ''}If your old pads look different, send us your VIN.`]);
  if (p.maybe) q.push([`Can I use ${p.n} in place of ${p.maybe.length > 1 ? p.maybe.join(' or ') : p.maybe[0]}?`, `Maybe. We have not confirmed that match yet, so send us your VIN or the number on your old pads before you order.`]);
  if (p.old) q.push([`Is this the same as ${list(p.old)}?`, `${p.n} replaces ${p.old.length > 1 ? 'those Ample numbers' : 'that Ample number'}. Order ${p.n}.`]);
  if (o.isPads) q.push([`How many sets of ${p.n} do I need?`, `One set does both wheels on one axle.${o.pos === 'Front or rear' ? ' On a vehicle that lists it front and rear, order two.' : o.pos === 'Front' ? ' These are front pads, so rear pads are a separate number.' : o.pos === 'Rear' ? ' These are rear pads, so front pads are a separate number.' : ''}`]);
  if (/(left|right)$/i.test(o.pos || '')) q.push([`Can I use ${p.n} on the other side?`, caliper ? `No. It goes on the ${low(o.pos)} only. On the wrong side the bleeder screw can end up below the top, which traps air in the caliper. ${p.pair ? `Order ${p.pair} for the ${flip(o.pos)}.` : `Ask us for the ${flip(o.pos)} number.`}` : `We list it for the ${low(o.pos)} only. Order the other side by its own number.`]);
  if (caliper) q.push([`Do brake pads come with ${p.n}?`, 'No. The caliper ships with its hardware kit, and pads are sold separately so you can fit the set you prefer.']);
  if (o.line.spec.some(([k, v]) => k === 'Core charge' && v === 'None')) q.push([`Is ${p.n} new, and is there a core charge?`, 'It is brand new, not remanufactured. There is no core charge and nothing to send back.']);
  return q;
}

const AXLE = /Front|Rear/g;
/** front calipers go with front pads, not rear ones; the other axle's pads are still worth showing next to pads */
const sameAxle = (p, part, mine, pos) => {
  if (p.t === 'brake-pads' && part.t === 'brake-pads') return true;
  const x = [...mine].join().match(AXLE), y = pos.match(AXLE);
  return ![p.t, part.t].includes('brake-caliper') || !x || !y || y.some((a) => x.includes(a));
};
/** Other parts for the main vehicle of this part: same line first, then its usual companions. */
export function companions(p, { vehicles, order, related, limit = 4 }) {
  const m = mainModel(models(p));
  if (m.conf.has('c')) return null;
  const size = (e) => e.split(', ').map((x) => /[\d.]+L/.exec(x)?.[0]).filter(Boolean);
  const mine = [...m.engines].flatMap(size), seen = new Set(), found = [];
  for (const { part, row } of vehicles.get(m.make).get(m.model)) {
    if (part === p || row.conf === 'c') continue;
    const years = new Set(yearList(row.years).filter((y) => m.years.has(y)));
    if (!years.size) continue;
    const e = size(row.engine);
    if (mine.length && e.length && !e.some((x) => mine.includes(x))) continue;
    if (part.t === p.t && (!row.pos || m.pos.has(row.pos))) continue; // an alternative, not a companion
    if (!sameAxle(p, part, m.pos, row.pos)) continue;
    found.push({ part, row, years });
  }
  const rank = (x) => x.part.n === p.pair ? -1 : x.part.t === p.t ? 0 : related.includes(x.part.t) ? 1 + related.indexOf(x.part.t) : 10 + order.indexOf(x.part.t);
  found.sort((x, y) => rank(x) - rank(y) || (x.row.conf > y.row.conf) - (x.row.conf < y.row.conf) || y.years.size - x.years.size || x.part.n.localeCompare(y.part.n, 'en', { numeric: true }));
  const items = found.filter((x) => { const k = x.part.t === p.t || x.part.t === 'brake-caliper' ? `${x.part.t}|${x.row.pos}` : x.part.t; return !seen.has(k) && seen.add(k); }).slice(0, limit);
  return items.length ? { model: m, items: items.map((x) => ({ ...x, years: yearText(x.years) })), years: said(m.years) } : null;
}
