---
kind: polish
topics: [product-build, site-design]
date: 2026-11-29
---

# Polish 2026-11-29: the customer-page phone still, cropped and held to phone size (Job Shop Quote)

Track: polish/0. Item 2 of `polish-2026-11-28-jobshop-cad-hand-part.md` (carried since
`polish-2026-11-28-jobshop-dark-mode.md`): "the home band is long at 1280 px: crop the customer-page
phone still at the accept button". Job Shop Quote is bet #2.

## What was weak

- The customer-page still ran 1,082 CSS px: the quote card, the accept card, then the terms card
  and the "Sent with" footer. In the home band's "What your customer gets" row it sat beside a
  455 px PDF still, so the row was a phone-length column with blank space under the PDF.
- Found on the way, and worse: the module page `/online-quote-acceptance` shows the same still
  through `shotFigure`, which made every still full column width. The 390 px phone screenshot was
  blown up to about 770 px wide and **1,972 px tall** at 1280, a page and a half of one screenshot.

## What changed

- `apps/jobshop-quote/test/stills/capture.stills.ts`: the customer-page shot is clipped at the
  bottom of the "Accept this quote" card (plus 12 px) instead of the footer line, so the next
  `pnpm stills` makes the same crop. The terms are already on the PDF still beside it.
- `apps/jobshop-site/public/shots/customer-quote-phone.webp`: the committed still cropped to that
  line (780x2164 to 780x1832 px at 2x, 1,082 to 916 CSS px; 93 KB to 75 KB), re-encoded the way
  `toSite` does (Chromium canvas, WebP 0.86). The alt text no longer mentions the terms.
- `src/site/pages.ts` `shotFigure`: a still 430 px wide or narrower gets `shot-phone shot-solo`;
  `.shot-solo` in `styles.css` holds the figure to 17rem and centres it, like the home band's phone
  stills.
- `test/unit/shots.test.ts`: every figure holding a phone still must carry `shot-phone` (fails
  on the old `shotFigure`, checked by reverting it), and the customer-page still stays under
  960 px. `catalogue-export/` regenerated.

## Measured

Local catalogue copy served at `/jobshop/`, Chromium, images loaded.

| | before | after |
|---|---|---|
| home: customer-page still rendered height, 1280 px | 751 px | 636 px |
| home: "in the app" band height, 1280 / 390 px | 2,678 / 2,681 px | 2,563 / 2,566 px |
| home: page height, 1280 / 390 px | 6,640 / 9,190 px | 6,525 / 9,075 px |
| `/online-quote-acceptance`: still height, 1280 px | 1,972 px | 636 px |
| `/online-quote-acceptance`: page height, 1280 px | 5,080 px | 3,815 px |
| `scrollWidth` at 1280 / 390 | 1280 / 390 | 1280 / 390 |
| jobshop-site unit tests | 186 | 188 pass |
| `tsc --noEmit`, `biome check` on changed files | pass | pass |

The module page at 1280 px:
[before](img/polish-2026-11-29-jobshop-accept-before-1280.webp),
[after](img/polish-2026-11-29-jobshop-accept-after-1280.webp).

The stills script was not rerun (it needs the app, a local D1 and poppler); the crop was made
from the committed still at the line the new clip computes, so a rerun should match within a
pixel or two.

## Still weakest, next

1. The "What your customer gets" row is still uneven at 1280: the phone still (636 px) is taller
   than the PDF still (455 px). Either keep the PDF still's top 6 inches instead of 5 (the
   valid-until and terms lines), or let the phone column start lower with a caption above.
2. No still of win/loss by customer or shop load (carried over).
3. `AI_OFF` lists only "Part number, Qty, Material, Finish, Due"; the rule reader also reads
   revision, tolerances, description and DWG NO (carried over; taken by open PR #20256 at the time
   of writing, check before starting).
4. Other module pages use `shotFigure` for desktop stills at full column width (1280x860 shown
   ~770 px wide): fine, but none has a phone still alongside; the quote-line module could show
   `quotePhone` too.
