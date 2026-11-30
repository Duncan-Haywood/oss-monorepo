---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps change order still cut to the log

Track: polish/0. Item 2 of `docs/reports/polish-2026-11-30-payapps-waiver-qbo-stills.md` (bet #1,
`ventures/payapps`). Slug `payapps-change-order-crop`.

## What looked weak

The change order still (home page, features page "Change orders" section, and the
`change-order-tracking` module page) was half empty form: the CO #, description, date, line,
days and amount inputs under CO 1 took 70 of its 180 px and said nothing about the product.

## What changed

- `apps/payapps/test/stills/capture.stills.ts`: the `change-order-desktop` crop ends at the
  bottom of the card's log table instead of the card's foot.
- `pnpm stills` re-run (1 passed). Only `change-order-desktop.webp` changed (12,250 -> 7,644
  bytes, 1000 x 180 -> 1000 x 119); every other still came out byte-identical, so `git` shows
  one image.
- `apps/payapps-site/src/site/pages.ts`: the still's height (119) and alt text (the form is no
  longer in it). `pnpm export:catalogue` re-run.

## Measured

Home page, served from the catalogue export before and after:

| | before | after |
|---|---|---|
| rendered still at 390 px | 358 x 66 | 358 x 44 |
| rendered still at 1280 px | 1056 x 192 | 1056 x 127 |
| share of the still that is the log | ~60% | 100% |
| `scrollWidth` at 390 / 1280 | 390 / 1280 | 390 / 1280 |

Checks: payapps-site `test:unit` 57 passed (the img size matches the WebP header), `typecheck`
clean, apps/payapps `tsc --noEmit` clean, biome clean on the changed folders.

## Still weakest, next

1. Carried: the e2e server has no fixed "today"; the cash still's "held N days" and the waiver
   still's dates move with a re-capture (unchanged today only because it is still 2026-11-30).
2. Carried: on a phone, the CO strip (now 44 px tall at 390) and the QuickBooks card render
   too small to read without opening; a phone-width capture of each would fix it.
3. Carried: the QuickBooks still could show the after (sent as invoice, payment 10418 applied),
   with a GC billing contact on the job to replace the "No billing email" note.
4. Carried: the home page's screenshot section has no Crew-plan feature; pair the waiver and
   QuickBooks cards there once their heights are closer.
5. New: the CO still has one row; a second, pending change order (sent to GC, not yet approved)
   in the capture would show the log's two states and the "date sent" chase, the reason subs
   track COs at all. It must not move the example's figures (pending COs don't count on line 2).
