// Page shell and shared blocks.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SITE_URL } from '../../scripts/site.config.mjs';

export { SITE_URL };
export const EMAIL = 'support@ampleproducts.ca';
export const TRADE_EMAIL = 'partners@ampleproducts.ca';
const WORKER = 'https://ample-contact.ampleproducts.workers.dev';

const hash = (f) => createHash('sha256').update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex').slice(0, 8);
export const VERSION = createHash('sha256').update(['static/css/site.css', 'static/js/site.js', 'data/fitment.json', 'data/products.json'].map(hash).join()).digest('hex').slice(0, 8);

const CSP = `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' ${WORKER}; media-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'self'`;

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;
export const list = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;

/** Links inside page bodies are written {R}path/#hash. This makes them relative,
 *  and spells out index.html for the offline preview. */
const resolve = (html, root, preview) => html.replace(/\{R\}([^"#?\s]*)/g, (_, p) => {
  const dir = p === '' || p.endsWith('/');
  if (preview && dir) return `${root}${p}index.html`;
  return `${root}${p}` || './';
});

const NAV = [['parts/', 'Parts', 'parts'], ['vehicles/', 'Vehicles', 'vehicles'], ['story/#guarantee', 'Guarantee', ''], ['distributors/', 'Distributors', 'distributors'], ['story/', 'Our story', 'story'], ['contact/', 'Contact', 'contact']];
/** number search box. Phones should not capitalise, correct or underline a part number */
export const SEARCH = 'type="search" name="q" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"';
const GLASS = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#141618" stroke-width="1.6"><circle cx="7" cy="7" r="5"/><path d="M11 11l4 4"/></svg>';

export function shell({ path, title, desc, body, section, ld = [], noindex, preview, cls = '', preload }) {
  const depth = path.split('/').length - 1;
  const root = path === '404.html' ? '/' : '../'.repeat(depth);
  const canonical = SITE_URL + path.replace(/index\.html$/, '');
  const crumbs = ld.length ? ld.map((x) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...x }).replace(/</g, '\\u003c')}</script>`).join('\n') : '';
  const full = title.length > 52 || /Ample/.test(title) ? title : `${title} | Ample`;
  const doc = `<!doctype html>
<html lang="en-CA" data-root="${root}" data-v="${VERSION}"${preview ? ' data-index="index.html"' : ''}>
<head>
<meta charset="utf-8">
${preview ? '' : `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n`}<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
${noindex || preview ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="ample.">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE_URL}img/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0B0C0D">
<link rel="icon" href="${root}favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" type="image/png" sizes="192x192" href="${root}assets/favicon-192.png">
<link rel="apple-touch-icon" href="${root}assets/apple-touch-icon.png">
<link rel="manifest" href="${root}site.webmanifest">
<link rel="preload" as="font" type="font/woff2" href="${root}fonts/archivo.woff2" crossorigin>
${[preload || []].flat().map((x) => `<link rel="preload" as="image" ${x} fetchpriority="high">\n`).join('')}<link rel="stylesheet" href="${root}css/site.css?v=${VERSION}">
${crumbs}
</head>
<body${cls ? ` class="${cls}"` : ''}>
<a class="skip" href="#main">Skip to content</a>
<div class="top"><div class="wrap"><span>Replacement parts to OEM or OEM+ specification.<i> In the trade since 2009.</i></span><div><a href="mailto:${EMAIL}">${EMAIL}</a><a href="{R}distributors/">Wholesale accounts</a></div></div></div>
<header class="head"><div class="wrap">
<a class="logo" href="{R}" aria-label="Ample home"><img src="{R}img/logo-red.webp" alt="ample" width="89" height="30"></a>
<button class="menu" type="button" aria-expanded="false" aria-controls="nav"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#141618" stroke-width="1.8"><path class="o" d="M2 5h14M2 9h14M2 13h14"/><path class="x" d="M3 3l12 12M15 3L3 15"/></svg><span>Menu</span></button>
<nav class="nav" id="nav" aria-label="Main">${NAV.map(([h, t, k]) => `<a href="{R}${h}"${k && k === section ? ' aria-current="true"' : ''}>${t}</a>`).join('')}</nav>
<form class="find" action="{R}search/" role="search"><input ${SEARCH} aria-label="Search by part, OE or FMSI number" placeholder="Part, OE or FMSI no." required><button aria-label="Search">${GLASS}</button></form>
</div></header>
<main id="main">
${body}
</main>
<footer class="foot"><div class="wrap g">
<div><img src="{R}img/logo-white.webp" alt="ample" width="71" height="24" loading="lazy"><p>Replacement parts built to OEM or OEM+ specification. In the trade since 2009.</p></div>
<nav aria-label="Parts"><p class="lab">Parts</p><a href="{R}parts/brake-pads/">Brake pads</a><a href="{R}parts/alternator/">Alternators</a><a href="{R}parts/starter/">Starters</a><a href="{R}parts/radiator/">Radiators</a><a href="{R}parts/ac-compressor/">A/C compressors</a><a href="{R}parts/">All parts</a><a href="{R}vehicles/">Shop by vehicle</a></nav>
<nav aria-label="Company"><p class="lab">Company</p><a href="{R}story/">Our story</a><a href="{R}story/#guarantee">Guarantee</a><a href="{R}distributors/">Distributors</a><a href="{R}review/">Review a part</a><a href="{R}contact/">Contact</a></nav>
<div class="m"><p class="lab">Contact</p><a href="mailto:${EMAIL}">${EMAIL}</a><a href="mailto:${TRADE_EMAIL}">${TRADE_EMAIL}</a></div>
</div><div class="z"><div class="wrap"><span>© ${new Date().getFullYear()} Ample Products</span><span>Vehicle makes, OE and FMSI numbers are shown for reference only.</span></div></div></footer>
<script src="{R}js/site.js?v=${VERSION}" defer></script>
</body>
</html>
`;
  return resolve(doc, root, preview);
}

// ---- shared blocks
export const BAR = '<span class="bar" aria-hidden="true"></span>';
export const crumb = (items) => `<nav class="crumb lab" aria-label="Breadcrumb">${items.map(([t, h]) => h == null ? `<span aria-current="page">${esc(t)}</span>` : `<a href="{R}${h}">${esc(t)}</a><span aria-hidden="true">/</span>`).join(' ')}</nav>`;
export const crumbLd = (items, path) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, h], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + (h ?? path) })),
});

/** the 1280 px product cutouts come with a 720 px copy */
export const cutout = (img) => img.includes('-hero-1280') ? ` srcset="{R}img/${img.replace('1280', '720')} 720w, {R}img/${img} 1280w" sizes="(max-width:560px) 240px, (max-width:860px) 420px, 680px"` : '';

/** Year, make and model. With no title the form is named by its button. */
export const lookForm = (title, button, only, code) => `<form class="look"${title ? '' : ` aria-label="${button}"`}${only ? ` data-only="${only}" data-code="${code}"` : ''} action="{R}vehicles/">
${title ? `<p class="hd t">${title}</p>` : ''}
<label class="fld lab yr">Year<select name="year"><option value="">Any year</option></select></label>
<label class="fld lab">Make<select name="make"><option value="">Any make</option></select></label>
<label class="fld lab">Model<select name="model"><option value="">Choose a make first</option></select></label>
<button class="btn">${button}</button>
<p class="msg" role="status" hidden></p>
</form>`;
export const lookup = (...a) => `<section class="wrap lookwrap">${lookForm(...a)}</section>`;

/** Product picture: 't' square tile, 'c' cutout. Lines with no photo yet have a drawing. */
export const pic = (p, size) => p.drawing ? `${p.img}.svg` : `${p.img}-${size}.webp`;
export const tile = (p) => `<a class="tile" href="{R}parts/${p.slug}/" data-system="${sysId(p.system)}"><img src="{R}img/${pic(p, 't')}" alt="" width="480" height="480" loading="lazy"><span class="n"><span class="tick" aria-hidden="true"></span><span class="hd">${p.plural}</span></span><span class="lab s">${p.system}</span></a>`;
/** Part lines side by side, each a link: cls 'lineup' is a row for dark bands, 'mosaic' a grid of pale tiles. */
export const partRow = (lines, cls) => `<ul class="${cls}">${lines.map((p) => `<li><a href="{R}parts/${p.slug}/"><img src="{R}img/${pic(p, 't')}" alt="" width="480" height="480" loading="lazy"><span class="hd">${p.plural}</span></a></li>`).join('')}</ul>`;
export const sysId = (s) => s === 'A/C and heat' ? 'hvac' : s.toLowerCase();

export const guarantee = (id = '') => `<section class="wrap sec"${id}><div class="guar">
<div class="a"><p class="lab">The Ample guarantee</p><h2>Wrong fit?<br>We make it right.</h2></div>
<div class="b"><p>If a part we listed for your vehicle does not fit, email us the part number and your vehicle and we will sort it out.</p>
<p class="mut">1-year parts warranty on most parts. Filters, brake sensors and lighting are not covered.</p>
${id ? `<a class="tl" href="mailto:${EMAIL}">${EMAIL}</a>` : '<a class="tl" href="{R}story/#guarantee">About the guarantee</a>'}</div>
</div></section>`;

export const askBand = (title, text, href, button = 'Ask us to check', attr = '') => `<section class="wrap sec"><div class="dark band"><div><h2 class="h2">${title}</h2><p>${text}</p></div><a class="btn" href="{R}${href}"${attr}>${button}</a></div></section>`;

export const field = (label, name, { type = 'text', auto, req, cls = '', max = 200, hint = '' } = {}) => `<label class="fld lab ${cls}">${label}<input type="${type}" name="${name}" maxlength="${max}"${auto ? ` autocomplete="${auto}"` : ''}${req ? ' required' : ''}${hint ? ` placeholder="${hint}"` : ''}></label>`;
export const form = (kind, title, fields, button) => `<form class="form" data-send="${kind}" data-mail="${kind === 'wholesale' ? TRADE_EMAIL : EMAIL}">
<h2>${title}</h2>
${fields}
<div class="hp" aria-hidden="true"><input type="text" name="_ample_referral_url" tabindex="-1" autocomplete="off"></div>
<button class="btn">${button}</button>
<p class="st" role="status" hidden></p>
<p>We reply within two business days.</p>
</form>`;
