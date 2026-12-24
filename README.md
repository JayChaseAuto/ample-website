# Ample website

The live site is generated from `site/` into `dist/` as plain static pages. No framework, no runtime dependencies.

| Command | What it does |
| --- | --- |
| `npm run build` | Builds `dist/`, which the deploy workflow publishes when `main` changes |
| `npm run check` | Checks every internal link, heading and page title in `dist/` |
| `npm run build:preview` | Builds `dist-preview/`, which opens from a folder with no server |
| `npm run build:legacy` | Builds the previous single-page site from `project/` |

- `site/data/products.json`: copy for the part lines. Blocks with `line_only` stay off the part number pages; `part_facts` replaces the facts there.
- `site/lib/partcopy.mjs`: writes the text that is specific to one part number, from its own fitment rows.
- `site/data/fitment.json`: part numbers and the vehicles they fit. Generated, so do not edit it by hand. Pads are keyed by their D number there; `loadData` shows them under the Ample number, AMD plus the FMSI digits (D1280 is AMD1280).
- Cross-references: a pad's `cross` lists the other FMSI numbers it covers and `alt` holds numbers from other brands. Search finds the pad by them, but no page or note names them. `oem` holds its OE numbers, shown on its page. `padNumber()` in `site.js` reads the FMSI number out of other brands' pad numbers, such as ACT1280. `maybe` holds numbers nobody has confirmed yet: preview only, and the import refuses to write it into this repo.
- `site/data/model-families.json`: trucks that catalogues list under several names (F-250, F-250 HD, F-250 Super Duty). The first name is the one choice in the vehicle search, and its page lists the parts of all of them, each marked with its own name.
- `site/import-fitment.mjs <folder>`: rebuilds `fitment.json` from the working fitment files. Those files, and the `private-rules.json` beside them, hold supplier numbers and internal notes, so keep them out of this public repo.
- Data that is not cleared for the website is marked `test` in the working files. `import-fitment.mjs` refuses to write it into this repo; give it an output file elsewhere and run `node site/build.mjs --preview --data=<that folder>` for a private preview. `npm run check` fails if a "Test data" tag reaches `dist/`.
- `site/data/reviews.json`: approved customer reviews, shown on the part pages and in their search markup. `review-samples.json` fills the preview only and never reaches `dist/`.
- `site/build.mjs`, `site/lib/`: the pages. `site/static/`: styles, script, fonts, images and the home page film (`media/`, with its first frame in `img/film-*.webp`).

### Adding a customer review

1. A review sent from `/review/` arrives by email with the subject "Review of D914: 5 of 5".
2. Copy the whole email into a text file outside this repo, because it holds the customer's email address.
3. Run `node site/add-review.mjs <file>`. It prints the review as it would be published. Nothing is saved yet.
4. Run it again with `--add` to save it to `site/data/reviews.json`, then build and check. The email address and the shop are never saved.

Approve every real review, low ratings included. Leave out only spam, abuse, personal details and reviews of the wrong part. Optional: `--reply "text"` adds a public answer from Ample, `--part line/number` corrects the part, `--date YYYY-MM-DD` sets the day it was sent.

The rest of this file is about `project/`, the previous site.

---

# CODING AGENTS: READ THIS FIRST

This is a **handoff bundle** from Claude Design (claude.ai/design).

A user mocked up designs in HTML/CSS/JS using an AI design tool, then exported this bundle so a coding agent can implement the designs for real.

## What you should do — IMPORTANT

**Read `ample-website/project/index.html` in full.** The user had this file open when they triggered the handoff, so it's almost certainly the primary design they want built. Read it top to bottom — don't skim. Then **follow its imports**: open every file it pulls in (shared components, CSS, scripts) so you understand how the pieces fit together before you start implementing.

**If anything is ambiguous, ask the user to confirm before you start implementing.** It's much cheaper to clarify scope up front than to build the wrong thing.

## About the design files

The design medium is **HTML/CSS/JS** — these are prototypes, not production code. Your job is to **recreate them pixel-perfectly** in whatever technology makes sense for the target codebase (React, Vue, native, whatever fits). Match the visual output; don't copy the prototype's internal structure unless it happens to fit.

**Don't render these files in a browser or take screenshots unless the user asks you to.** Everything you need — dimensions, colors, layout rules — is spelled out in the source. Read the HTML and CSS directly; a screenshot won't tell you anything they don't.

## Bundle contents

- `ample-website/README.md` — this file
- `ample-website/project/` — the `AMPLE WEBSITE` project files (HTML prototypes, assets, components)
