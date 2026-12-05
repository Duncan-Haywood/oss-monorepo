---
kind: polish
topics: [product-build, browser, design]
date: 2026-11-29
---

# Polish 2026-11-29: "After it's sent" shows the quote log, Win/loss and Shop load (Job Shop Quote)

Track: polish/0. Item 3 of `docs/reports/polish-2026-11-29-jobshop-win-loss-shop-load-stills.md`:
"The home band still stops at the quote log; a row with the Win/loss and Shop load stills would show
what happens after the quote, but the band is already 2,563 px tall at 1280. Consider a
module-strip thumbnail instead." Job Shop Quote is bet #2.

## What was weak

- The home page's "What a quote looks like in the app" band ended with one full-width still of the
  quote log (1072 x 721 px at 1280). The two stills the last run took, Win/loss and Shop load, were
  only on their module pages, so a first-time visitor saw nothing of what the app does after a quote
  goes out besides the log.
- The band was already the longest on the page (2,563 px at 1280), so adding two more full-width
  stills was not an option.

## What changed

- `src/site/pages.ts`: a typed `AFTER_SENT` list (still, module id, title, caption). The "After
  it's sent" heading now holds a `.shot-strip` of three figures: the quote log, Win/loss and Shop
  load. Each thumbnail opens its full still, and each caption ends with a link to the module page
  that explains it (`/quote-follow-up-software`, `/quote-win-rate-tracking`,
  `/machine-shop-lead-time`), so the strip is also three internal links from the home page to paid
  feature pages. The build throws if a module id is missing from `module-data.ts`.
- `public/styles.css`: `.shot-strip` is three equal columns from 700 px up. Below 700 px the three
  sit in one row that swipes sideways inside the band (`overflow-x: auto`, scroll snap, 82% wide so
  the next one peeks in); the page itself still does not scroll sideways. Captions are plain links,
  so keyboard focus scrolls each into view; no JavaScript.
- `test/unit/shots.test.ts`: the home page's strip carries all three stills in order, each linked to
  its module's path, and each is a desktop still (a phone still would be blown up, not shrunk).
  `catalogue-export/` regenerated.

## Measured

Local `pnpm build` served from `dist/`, Chromium, images loaded before measuring.

| | before | after |
|---|---|---|
| app stills on the home page | 5 | 7 |
| "in the app" band height, 1280 px | 2,563 px | 2,149 px |
| same, 390 px | 2,566 px | 2,563 px |
| home page height, 1280 / 390 px | 6,638 / 9,302 px | 6,224 / 9,299 px |
| quote log still, 1280 px | 1072 x 721 | 344 x 232 (opens full size) |
| `scrollWidth` at 1280 / 390 | 1280 / 390 | 1280 / 390 |
| links from the home band to module pages | 0 | 3 |
| jobshop-site unit tests | 200 | 201 pass |
| `tsc --noEmit`, `biome check` on changed files | pass | pass |

Screenshots of the band:
[before, 1280](img/polish-2026-11-29-jobshop-after-sent-before-1280.webp),
[after, 1280](img/polish-2026-11-29-jobshop-after-sent-after-1280.webp),
[after, 390](img/polish-2026-11-29-jobshop-after-sent-after-390.webp).

## Still weakest, next

1. At 344 px wide the three thumbnails show each page's layout but not its numbers. A tighter crop
   of each still's top (Win/loss's tiles, Shop load's Machines table) taken by
   `test/stills/capture.stills.ts` as a separate `*-thumb` still would read at thumbnail size; the
   full still would still open on click.
2. The "What your customer gets" row is still uneven at 1280: the phone still (636 px) beside the
   PDF still (455 px) leaves ~300 px of blank space under the PDF (carried from
   `polish-2026-11-29-jobshop-phone-still.md`, item 1).
3. Carried: items 1 and 2 of `polish-2026-11-29-jobshop-win-loss-shop-load-stills.md` (markup on
   the stills rate card; a lathe job in Shop load) were taken by open PR #20418 and a claim branch at
   the time of writing; once they land, the strip's thumbnails pick them up with no code change.
