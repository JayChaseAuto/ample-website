// Loads products + fitment and derives the vehicle index.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const REPO = fileURLToPath(new URL('../../', import.meta.url));
export const insideRepo = (path) => `${resolve(path)}${sep}`.startsWith(REPO);
export const slug = (s) => s.toLowerCase().replace(/\+/g, 'plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** "2003-2006, 2008" -> [2003, 2004, 2005, 2006, 2008] */
export const yearList = (s) => s.split(', ').flatMap((r) => {
  const [a, b = a] = r.split('-').map(Number);
  return Array.from({ length: b - a + 1 }, (_, i) => a + i);
});
/** the reverse, for a set of years */
export const yearText = (set) => {
  const y = [...set].sort((a, b) => a - b); const out = [];
  for (let i = 0; i < y.length; i++) {
    const s = y[i]; while (y[i + 1] === y[i] + 1) i++;
    out.push(s === y[i] ? `${s}` : `${s}-${y[i]}`);
  }
  return out.join(', ');
};

/** Ample pad numbers are AMD plus the FMSI digits: D1280 is AMD1280, D1003M is AMD1003M. fitment.json keeps the D number as its key. */
const ampleNumber = (key) => {
  if (!/^D\d/.test(key)) throw new Error(`pad number without a D: ${key}`);
  const n = `AM${key}`;
  return { n, slug: slug(n), key };
};

/** dir: a folder outside this repo with its own fitment.json, and lines.json for part lines the site does not have yet */
export function loadData({ makes, dir } = {}) {
  const { systems, products } = load('products.json'), from = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const added = dir && existsSync(join(dir, 'lines.json')) ? from('lines.json') : { products: [], types: {} };
  products.push(...added.products);
  for (const s of new Set(added.products.map((p) => p.system))) if (!systems.includes(s)) systems.splice(systems.indexOf(added.after) + 1, 0, s);
  let parts = (dir ? from('fitment.json') : load('fitment.json')).map((p) => ({
    ...p,
    ...(p.fmsi && ampleNumber(p.n)),
    rows: p.rows.map(([make, model, years, engine, pos, conf, note, test]) => ({ make, model, years, engine, pos, conf, note, ...(test && { test }) })),
  }));
  if (makes) { // small sample build
    parts = parts.map((p) => ({ ...p, rows: p.rows.filter((r) => makes.includes(r.make)) })).filter((p) => p.rows.length);
  }
  const vehicles = new Map(); // make -> model -> [{part, row}]
  for (const part of parts) for (const row of part.rows) {
    if (!vehicles.has(row.make)) vehicles.set(row.make, new Map());
    const m = vehicles.get(row.make);
    if (!m.has(row.model)) m.set(row.model, []);
    m.get(row.model).push({ part, row });
  }
  const cmp = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
  const sorted = new Map([...vehicles].sort((a, b) => cmp(a[0], b[0])).map(([k, m]) => [k, new Map([...m].sort((a, b) => cmp(a[0], b[0])))]));
  for (const [make, m] of sorted) {
    const seen = new Map();
    for (const model of m.keys()) {
      const s = slug(model);
      if (seen.has(s)) throw new Error(`two models share a page: ${make} ${model} / ${seen.get(s)}`);
      seen.set(s, model);
    }
  }
  // one truck, several catalogue names (F-250, F-250 HD, F-250 Super Duty): make -> main name -> other names we have parts for
  const families = new Map();
  for (const [make, heads] of Object.entries(load('model-families.json'))) {
    const m = sorted.get(make), found = m ? Object.entries(heads).filter(([h]) => m.has(h)).map(([h, x]) => [h, x.filter((n) => m.has(n))]).filter(([, x]) => x.length) : [];
    if (found.length) families.set(make, new Map(found));
  }
  return { families, systems, products, types: added.types, bySlug: Object.fromEntries(products.map((p) => [p.slug, p])), parts, vehicles: sorted };
}
