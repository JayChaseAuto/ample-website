// Turns one review email into an entry in site/data/reviews.json.
// Usage: node site/add-review.mjs <file with the email text> [--add]
//        [--part line/number] [--date YYYY-MM-DD] [--reply "text"]
// Without --add it only prints the result. The reviewer's email address and the
// shop are read past and never saved, because this repo is public.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadData } from './lib/data.mjs';
import { problem } from './lib/reviews.mjs';

const stop = (why) => { console.error(`Not added: ${why}`); process.exit(1); };
const { values: opt, positionals: [file] } = parseArgs({ allowPositionals: true, options: { add: { type: 'boolean' }, part: { type: 'string' }, date: { type: 'string' }, reply: { type: 'string' } } });
if (!file) stop('give the file that holds the email text.');

const mail = readFileSync(file, 'utf8').replace(/\r/g, '');
// The form writes these labels in this order (site/static/js/site.js). Text after them is the customer's.
const m = /^Part: (.+)\nRating: ([1-5])\nFit: (yes|changes|no)\nVehicle: (.+)\nReviewer: (\w+)\nBought at:.*\n\n?([\s\S]+)/m.exec(mail);
if (!m) stop('this does not look like a review email. Copy all of it, from "Name" to the end.');
const name = /^Name:?\s+(.+)$/m.exec(mail.slice(0, m.index))?.[1].trim();
if (!name) stop('the Name line is missing.');

const text = m[6].split(/\n(?:---\n)?Reply directly to this email/)[0].trim().replace(/\s*\n\s*/g, ' ');
const review = { part: opt.part || m[1].trim(), rating: +m[2], fit: m[3], vehicle: m[4].trim(), by: m[5], date: opt.date || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }), name, text, ...(opt.reply ? { reply: opt.reply } : {}) };

const { parts } = loadData();
const bad = problem(review, new Set(parts.map((p) => `${p.t}/${p.slug}`)));
if (bad) stop(`${bad}.`);
const path = new URL('./data/reviews.json', import.meta.url), all = JSON.parse(readFileSync(path, 'utf8'));
if (all.some((r) => r.part === review.part && r.name === review.name && r.text === review.text)) stop('this review is already on the site.');

console.log(JSON.stringify(review, null, 2));
if (!opt.add) { console.log('\nNothing saved yet. Run it again with --add to save it.'); process.exit(0); }
writeFileSync(path, `[\n${[...all, review].map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log('\nSaved. Run npm run build and npm run check next.');
