---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps home, readable job and cash stills, a hero jump to the screenshots

Track: polish/0. Items 1 and 2 of `docs/reports/polish-2026-11-27-payapps-more-shots.md`
(bet #1, `ventures/payapps/apps/payapps-site`). Slug `payapps-hero-shots`.

## What looked weak

- The home page's two-up row showed the job page and the cash report as whole 1280 x 860
  viewports at about 510 px wide each: a 40% scale, so the figures in them could not be read
  without opening the image. Half of each still was page chrome (banner, header, job metadata,
  the weekly-email and calendar forms).
- The hero had no link to the screenshots; on a phone they start about 1,440 px down, under the
  worked-example panel.

## What changed

- `apps/payapps/test/stills/capture.stills.ts`: a `cropShot` helper cuts the job still to the
  "Pay applications" and "Schedule of values" cards, and the cash still to the heading, the six
  tiles and the jobs table, at a 1000 px viewport. Both come out 1000 px wide (508 and 510 px
  tall), so the pair lines up, and at 510 px on the page the scale is 51% instead of 40%, with
  no chrome. The figures are still asserted before capture, as before.
- `apps/payapps-site/src/site/pages.ts`: each `WideShot` carries its own `width`/`height` (the
  unit test already checks the `<img>` attributes against the WebP's real size, so a wrong pair
  fails); the job still's alt text now describes the two cards it shows (both applications with
  status and amount, the four SOV lines and the exports), the cash alt names all six tiles and
  the row's figures; the job caption no longer promises change orders, which are not in the cut.
- The hero gains "See it in the app: screenshots of a sample job ↓" (`#shots-h`, with a
  `scroll-margin-top`). On desktop it sits inside the hero grid's existing height (the
  screenshots heading stays at y = 763); on a phone it adds 39 px.
- Re-captured all stills with `pnpm stills` (the continuation-sheet still also picks up the
  app's current "Pencil draft for the GC" card) and re-ran `pnpm export:catalogue`.

## Measured

| | before | after |
|---|---|---|
| job / cash still, pixels | 1280 x 860 each | 1000 x 508, 1000 x 510 |
| scale in the two-up row at 1280 px | 40% | 51% |
| page chrome in those stills | banner, header, metadata, forms | none |
| path from the hero to the screenshots on a phone | scroll ~1,440 px | one tap |
| `scrollWidth` at 390 / 1280 px | 390 / 1280 | 390 / 1280 |

Checks: payapps-site `test:unit` 57 passed (includes the img-size-matches-file test),
`typecheck` clean, `tsc` for apps/payapps clean, biome clean, `pnpm stills` 1 passed.
The before is the catalogue export on main before this PR; the after is the one in this PR.

## Not done

- Item 4 (pin the clock so the cash still's "since N days" and "As of" stop moving): both come
  from the worker's `asOf` (`src/worker/services/payapps/cash.ts`), not the browser, so
  `page.clock` would not pin them. It needs a server-side "today" override for the e2e server.

## Still weakest, next

1. Carried: no change order shows in any still. Adding an approved CO would change the worked
   example's contract sum, so it needs `apps/payapps-site/src/site/example.ts` and its hand check
   updated together.
2. Carried: the lien-waiver and QuickBooks features sections still have no stills.
3. New: the cash still reads "since 61 days" under retainage held; "held 61 days" (an app string
   in `cash-report`/the cash page) would read as English.
4. New: the e2e server has no fixed "today", so every re-capture changes the cash still's
   bytes (item 4 above).
