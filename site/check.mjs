// Checks a finished build: every internal link, #anchor, image, script and style
// resolves, every page has a unique title and a description, and no bracketed
// placeholder got through. Usage: node site/check.mjs [dist] [private-rules.json]
// The second file is optional and stays out of this repo: it lists names that no
// page may show.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';

const DIST = process.argv[2] || 'dist';
const BLOCKED = process.argv[3] && new RegExp(JSON.parse(readFileSync(process.argv[3], 'utf8')).blocked.join('|'), 'i');
const LIVE = existsSync(join(DIST, 'sitemap.xml')); // the preview build has none
const files = readdirSync(DIST, { recursive: true }).map(String).filter((f) => f.endsWith('.html'));
const html = new Map(files.map((f) => [normalize(f), readFileSync(join(DIST, f), 'utf8')]));
const ids = new Map([...html].map(([f, t]) => [f, new Set([...t.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))]));
const bad = []; const titles = new Map(); let links = 0;
const SYSTEM = new Set([...(html.get(normalize('parts/index.html')) || '').matchAll(/ data-system="([^"]+)"/g)].map((m) => m[1])); // filters read by site.js
for (const [f, t] of html) {
  if (/http-equiv="refresh"/.test(t)) {
    const to = /url=https:\/\/[^/]+\/([^"]*)"/.exec(t)[1];
    if (!html.has(normalize(join(to, 'index.html')))) bad.push(`${f}: redirects to missing ${to}`);
    continue;
  }
  const title = /<title>([^<]+)</.exec(t)?.[1];
  if (!title || !/name="description" content="[^"]{20,}/.test(t)) bad.push(`${f}: no title or description`);
  if (titles.has(title)) bad.push(`${f}: same title as ${titles.get(title)}`); titles.set(title, f);
  if ((t.match(/<h1[ >]/g) || []).length !== 1) bad.push(`${f}: needs one h1`);
  if (/\{R\}|undefined|\bNaN\b|\[\[|\[[A-Z][A-Z .,:?]{3,}\]/.test(t)) bad.push(`${f}: placeholder or template leftover`);
  if (/your (oe|oem|sheet)/i.test(t) || BLOCKED?.test(t)) bad.push(`${f}: names a source or uses an internal phrase`);
  // sample reviews and test data are for the preview only, and a rating in structured data must match the reviews on the page
  const rated = /"reviewCount":(\d+)/.exec(t);
  if (/class="smp|Sample reviewer/.test(t) && (LIVE || rated)) bad.push(`${f}: sample reviews or test data on a live page or in structured data`);
  if (rated && !t.includes(`from ${rated[1]} review`)) bad.push(`${f}: rating in structured data is not shown on the page`);
  for (const [, raw] of t.matchAll(/(?:href|src|action|data-wide|data-upright)="([^"]*)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(raw)) continue;
    links++;
    const [p, hash] = raw.replace(/\?[^#]*/, '').split('#');
    let to = p === '' ? f : normalize(p.startsWith('/') ? p.slice(1) || '.' : join(dirname(f), p));
    if (p.endsWith('/') || p === './' || to === '.' ) to = normalize(join(to, 'index.html'));
    if (!html.has(to) && !existsSync(join(DIST, to))) bad.push(`${f}: broken link ${raw}`);
    else if (hash && html.has(to) && !ids.get(to).has(hash) && !(SYSTEM.has(hash) && to === normalize('parts/index.html'))) bad.push(`${f}: missing anchor ${raw}`);
  }
}
if (existsSync(join(DIST, 'sitemap.xml'))) for (const [, u] of readFileSync(join(DIST, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/[^/]+\/([^<]*)</g)) {
  const page = html.get(normalize(join(u, 'index.html')));
  if (!page || /name="robots"/.test(page)) bad.push(`sitemap: ${u} is missing or noindex`);
}
console.log(`${html.size} pages, ${links} internal links checked, ${bad.length} problems`);
if (bad.length) { console.error(bad.slice(0, 40).join('\n')); process.exit(1); }
