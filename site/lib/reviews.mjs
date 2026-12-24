// Customer reviews: the data, the checks on it, and every block that shows it.
//
// site/data/reviews.json holds reviews that were approved with add-review.mjs.
// site/data/review-samples.json only fills the offline preview, to show the
// layout. Samples are tagged on the page, never reach dist/ and never appear in
// structured data.
import { readFileSync } from 'node:fs';
import { yearList } from './data.mjs';
import { EMAIL, crumb, esc, list, plural } from './layout.mjs';

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
export const FIT = { yes: 'It fit', changes: 'Fit after changes', no: 'Did not fit' };
export const BY = { bought: 'Bought it', installed: 'Installed it for a customer', free: 'Got it free or at a discount', staff: 'Works for Ample' };
const WORD = ['', 'Bad', 'Poor', 'Okay', 'Good', 'Great'];

/** What is wrong with a review, or '' when it can go on the site. */
export function problem(r, partIds) {
  if (!partIds.has(r.part)) return `no part page for ${r.part}`;
  if (![1, 2, 3, 4, 5].includes(r.rating)) return 'the rating must be 1 to 5';
  if (!FIT[r.fit]) return `unknown answer to "did it fit": ${r.fit}`;
  if (!BY[r.by]) return `unknown reviewer type: ${r.by}`;
  if (!/^\d{4}-\d\d-\d\d$/.test(r.date) || Number.isNaN(Date.parse(r.date))) return `bad date: ${r.date}`;
  for (const [k, max] of [['name', 60], ['vehicle', 80], ['text', 3000]]) if (typeof r[k] !== 'string' || !r[k].trim() || r[k].length > max) return `${k} is missing or longer than ${max} characters`;
  if (/@[a-z0-9-]+\.|https?:|www\./i.test(`${r.name} ${r.vehicle} ${r.text}`)) return 'it contains an email address or a link';
  if (/(?:\d{3}\)?[ .-]?){2}\d{4}\b/.test(`${r.name} ${r.text}`)) return 'it contains what looks like a phone number';
  return '';
}

export function loadReviews(parts, { samples } = {}) {
  const ids = new Set(parts.map((p) => `${p.t}/${p.slug}`));
  const all = [...load('reviews.json'), ...(samples ? load('review-samples.json').filter((r) => ids.has(r.part)).map((r) => ({ ...r, sample: true })) : [])];
  const byPart = new Map();
  for (const r of all) {
    const bad = problem(r, ids);
    if (bad) throw new Error(`review by ${r.name} (${r.date}): ${bad}`);
    if (!byPart.has(r.part)) byPart.set(r.part, []);
    byPart.get(r.part).push(r);
  }
  for (const rs of byPart.values()) rs.sort((a, b) => b.date.localeCompare(a.date));
  return { all: all.sort((a, b) => b.date.localeCompare(a.date)), of: (p) => byPart.get(`${p.t}/${p.slug}`) || [] };
}

/** Staff reviews are shown with their label but do not move the rating. */
const counted = (rs) => rs.filter((r) => r.by !== 'staff');
export const average = (rs) => { const c = counted(rs); return c.length ? (Math.round(c.reduce((s, r) => s + r.rating, 0) / c.length * 10) / 10).toFixed(1) : ''; };

const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
/** rNN picks the width in site.css: the pages allow no inline styles */
export const stars = (n, label = `${n} out of 5 stars`) => `<span class="st r${Math.round(n * 2) * 5}" role="img" aria-label="${label}"></span>`;
const fitBadge = (f) => `<span class="fit ${f === 'yes' ? 'h' : 'c'}">${FIT[f]}</span>`;
const anySample = (rs) => tag(rs.find((r) => r.sample) || {});
const tag = (r) => r.sample ? '<span class="smp">Sample</span>' : '';
const note = (rs) => rs.some((r) => r.sample) ? '<p class="smpnote"><strong>Sample reviews.</strong> They show the layout only. They are not from customers and will not go on the live site.</p>' : '';
export const writeUrl = (p) => `review/?part=${p.t}/${p.slug}`;

/** "4.1 from 8 reviews" under the title of a part page */
export const ratingLine = (rs) => counted(rs).length ? `<a class="rate" href="#reviews">${stars(average(rs))}<span>${average(rs)} from ${plural(counted(rs).length, 'review')}</span></a>${anySample(rs)}` : '';
/** the short form on a card in a list */
export const ratingChip = (rs) => counted(rs).length ? `<span class="rate">${stars(average(rs), `${average(rs)} out of 5 stars from ${plural(counted(rs).length, 'review')}`)}<span aria-hidden="true">${average(rs)} (${counted(rs).length})</span>${anySample(rs)}</span>` : '';

const item = (r, link = '') => `<li data-r="${r.rating}"><div class="who">${stars(r.rating)}<p class="nm">${esc(r.name)}${tag(r)}</p><p>${BY[r.by]}</p><p><time datetime="${r.date}">${day(r.date)}</time></p></div>
<div class="say"><p class="veh"><strong>${esc(r.vehicle)}</strong>${fitBadge(r.fit)}${link}</p><p>${esc(r.text)}</p>${r.reply ? `<div class="reply"><p><strong>Reply from Ample</strong></p><p>${esc(r.reply)}</p></div>` : ''}</div></li>`;

/** The reviews section of one part page. */
export function reviewSection(p, rs) {
  const write = `<a class="btn ink sm" href="{R}${writeUrl(p)}">Write a review</a>`;
  if (!rs.length) return `<section class="wrap sec rvw" id="reviews"><div class="row"><div><h2 class="h2">Reviews of ${p.n}</h2><p class="mut gap0">No reviews yet. If you have fitted a ${p.n}, tell the next driver whether it fit.</p></div>${write}</div></section>`;
  const c = counted(rs), n = c.length, fits = (f) => c.filter((r) => r.fit === f).length;
  const rest = list([fits('changes') && `${fits('changes')} needed changes`, fits('no') && `${fits('no')} did not fit`].filter(Boolean));
  return `<section class="wrap sec rvw" id="reviews"><div class="row"><h2 class="h2">Reviews of ${p.n}</h2>${write}</div>${note(rs)}
${n ? `<div class="sum"><div class="score"><p class="hd">${average(rs)}</p><div>${stars(average(rs))}<p>${plural(n, 'review')}</p></div></div>${n < 3 ? '' : `
<div class="fits"><p class="hd">${fits('yes')} of ${n} said it fit</p><div class="blocks" aria-hidden="true">${['yes', 'changes', 'no'].flatMap((f) => c.filter((r) => r.fit === f).map(() => `<i class="${f}"></i>`)).slice(0, 40).join('')}</div>${rest ? `<p class="mut">${rest}.</p>` : ''}</div>
<div class="dist" role="group" aria-label="Show reviews by rating">${[5, 4, 3, 2, 1].map((s) => { const k = c.filter((r) => r.rating === s).length; return `<button type="button" data-stars="${s}" aria-pressed="false"${k ? '' : ' disabled'}><span>${s} star${s > 1 ? 's' : ''}</span><progress max="${n}" value="${k}" aria-hidden="true"></progress><span>${k}</span></button>`; }).join('')}</div>`}</div>
<p class="count" role="status" hidden></p>` : ''}
<ul class="revs">${rs.map((r) => item(r)).join('\n')}</ul>
<p class="key">We remove spam and abuse, not low ratings. <a href="{R}review/#rules">How reviews work</a></p></section>`;
}

/** The newest reviews for a part line or the home page. */
export function latest(rs, partOf, title, limit = 3) {
  const pick = [], seen = new Set();
  for (const r of rs) if (pick.length < limit && !seen.has(r.part)) { seen.add(r.part); pick.push(r); } // one per part first
  for (const r of rs) if (pick.length < limit && !pick.includes(r)) pick.push(r);
  if (!pick.length) return '';
  return `<section class="wrap sec rvw"><div class="row"><h2 class="h2">${esc(title)}</h2><a class="tl" href="{R}review/">Review a part</a></div>${note(pick)}
<ul class="rcards gap">${pick.map((r) => { const { url, text } = partOf(r.part); return `<li>${stars(r.rating)}<p class="tx">${esc(r.text)}</p><p class="veh"><strong>${esc(r.vehicle)}</strong>${fitBadge(r.fit)}</p><div class="who"><p class="nm">${esc(r.name)}${tag(r)}</p><p>${BY[r.by]}</p></div><a href="{R}${url}#reviews">${esc(text)}</a></li>`; }).join('\n')}</ul></section>`;
}

/** schema.org fields for the Product on a part page: real, counted reviews only. */
export function reviewLd(rs) {
  const c = counted(rs).filter((r) => !r.sample);
  if (!c.length) return {};
  return {
    aggregateRating: { '@type': 'AggregateRating', ratingValue: average(c), reviewCount: c.length, bestRating: 5, worstRating: 1 },
    review: c.slice(0, 20).map((r) => ({ '@type': 'Review', author: { '@type': 'Person', name: r.name }, datePublished: r.date, reviewBody: r.text, reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 } })),
  };
}

const radio = (name, value, label, extra = '') => `<label><input type="radio" name="${name}" value="${value}" required><span${extra}>${label}</span></label>`;
/** The page a QR code in the box can open. demo: the preview, where nothing is sent. */
export const reviewPage = (demo) => `<section class="dark hero"><div class="wrap">${crumb([['Home', ''], ['Review a part']])}<div class="cols topa rvp"><div><span class="bar" aria-hidden="true"></span><h1>Did it fit?</h1><p class="in">Tell the next driver or shop how your Ample part went in. You need the part number from the box.</p></div>
<form class="form" data-review data-mail="${EMAIL}"${demo ? ' data-demo' : ''}>
<h2>Review a part</h2>
<label class="fld lab full">Ample part number<input name="part" maxlength="40" required autocomplete="off" placeholder="e.g. AMD914"></label>
<p class="which" role="status">It is printed on the box.</p>
<fieldset class="full pickstar"><legend class="lab">Your rating</legend><div>${[1, 2, 3, 4, 5].map((n) => radio('rating', n, `${n} star${n > 1 ? 's' : ''}, ${WORD[n].toLowerCase()}`, ' class="sr"')).join('')}</div><output></output></fieldset>
<fieldset class="full seg"><legend class="lab">Did it fit?</legend><div>${radio('fit', 'yes', 'Yes')}${radio('fit', 'changes', 'After changes')}${radio('fit', 'no', 'No')}</div></fieldset>
<label class="fld lab yr">Year<input name="year" inputmode="numeric" pattern="(19|20)[0-9]{2}" maxlength="4" required placeholder="2014" title="Four digits, such as 2014"></label>
<label class="fld lab">Make and model<input name="vehicle" maxlength="70" required list="models" autocomplete="off" placeholder="Honda Civic"></label><datalist id="models"></datalist>
<label class="fld lab full">How did it go?<textarea name="text" rows="5" minlength="20" maxlength="3000" required placeholder="How it fit, how it went in, how it has held up"></textarea></label>
<label class="fld lab">Name to show<input name="name" maxlength="60" required autocomplete="given-name"></label>
<label class="fld lab">Email, not shown<input type="email" name="email" maxlength="200" required autocomplete="email"></label>
<label class="fld lab">How do you know this part?<select name="by" required><option value="">Choose one</option><option value="bought">I bought it</option><option value="installed">I installed it for a customer</option><option value="free">I got it free or at a discount</option><option value="staff">I work for Ample</option></select></label>
<label class="fld lab">Where you bought it, not shown<input name="shop" maxlength="100" placeholder="Optional"></label>
<label class="chk full"><input type="checkbox" name="own" required><span>This is my own experience with this part.</span></label>
<div class="hp" aria-hidden="true"><input type="text" name="_ample_referral_url" tabindex="-1" autocomplete="off"></div>
<button class="btn">Send my review</button>
<p class="st" role="status" hidden></p>
<p>We check for spam before a review goes up.</p>
</form>
<div id="rules"><h2 class="h3">How reviews work</h2><ul class="rules">
<li><h3>Low ratings stay up</h3><p>We remove spam, abuse, personal details and reviews of the wrong part. We do not remove a review because of its rating.</p></li>
<li><h3>Only people who used the part</h3><p>Review a part you bought, fitted or drove on. If you work for Ample, or got it free or at a discount, say so and we label your review. Staff reviews do not count toward the rating.</p></li>
<li><h3>Something wrong with your part?</h3><p>Email <a href="mailto:${EMAIL}">${EMAIL}</a> with the part number and your vehicle. That is the quickest way to get help.</p></li>
</ul></div></div></div></section>`;

/** Vehicles named in the samples must be ones the part is listed for. */
export function checkVehicles(parts, reviews) {
  for (const p of parts) for (const r of reviews.of(p)) if (r.sample) {
    const y = +r.vehicle.slice(0, 4), v = r.vehicle.slice(5);
    if (!p.rows.some((x) => `${x.make} ${x.model}` === v && yearList(x.years).includes(y))) throw new Error(`sample review: ${p.n} is not listed for a ${r.vehicle}`);
  }
}
