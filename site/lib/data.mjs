// Loads products + fitment and derives the vehicle index.
import { readFileSync } from 'node:fs';

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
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

export function loadData({ makes } = {}) {
  const { systems, products } = load('products.json');
  let parts = load('fitment.json').map((p) => ({
    ...p,
    rows: p.rows.map(([make, model, years, engine, pos, conf, note]) => ({ make, model, years, engine, pos, conf, note })),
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
  return { systems, products, bySlug: Object.fromEntries(products.map((p) => [p.slug, p])), parts, vehicles: sorted };
}
