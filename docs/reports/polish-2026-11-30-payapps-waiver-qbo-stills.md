---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps lien waiver and QuickBooks sections get stills from the real app

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-30-payapps-change-order-still.md` (bet #1,
`ventures/payapps`). Slug `payapps-waiver-qbo-stills`.

## What looked weak

The features page's "Lien waivers per pay app" and "QuickBooks Online" sections are two of the
reasons a sub pays for the Crew plan, and they were walls of bullets with no picture. Their module
pages (`lien-waiver-software`, `quickbooks-retainage-invoicing`) had none either. The stills could
not be taken before: the offline e2e server has no billing provider, so the sample company was on
Free and both cards said "part of the Crew plan".

## What changed

- `apps/payapps/test/stills/capture.stills.ts`: after the existing stills are taken (so their bytes
  and figures don't change), `crewPlan()` writes a `subscriptions` row (`crew`, `active`) into the
  e2e server's local D1 with `wrangler d1 execute --local --persist-to .wrangler/e2e`, the same row
  a paid checkout's webhook writes. Then it connects QuickBooks through the fake gateway, checks
  application #1's invoice preview is ready, and captures `quickbooks-desktop` (700 x 318). On the
  same paid application it saves Arizona's conditional progress waiver, marks it sent, saves the
  unconditional progress waiver, asserts each row, and captures `lien-waivers-desktop`
  (796 x 793). `cropShot` gains a `fitWidth` flag that cuts at the card's right edge, so a card
  narrower than the 1000 px viewport has no empty strip beside it.
- `apps/payapps-site/src/site/pages.ts`: `SHOT_QUICKBOOKS` and `SHOT_LIEN_WAIVERS`, with alt text
  that reads out every figure and caption, under their features sections (and so on both module
  pages, which render the feature's `shot`).
- `styles.css`: `.feature .shot img` shows at no more than its pixel width, so the 700 px card
  isn't stretched soft across the 832 px column; wider stills shrink as before.
- `test/unit/example.test.ts`: the size check covers the home and features pages together (every
  committed still appears on one of them), and the features test pins the two new sections.
- `pnpm export:catalogue` re-run.

The QuickBooks still is the invoice before it is sent: lines 1 and 2 ($33,600 and $24,800), the
retainage line (-$5,840) and line 8 ($52,560), the same figures as the worked example's #1. The
waiver still shows the Arizona § 33-1008 form with its blanks prefilled from the job; the signer's
title is blank because it is the one blank the job can't fill.

## Measured

| | before | after |
|---|---|---|
| features sections with a still | 4 | 6 |
| module pages with a still | 0 | 2 (lien waivers, QuickBooks) |
| `scrollWidth` features at 390 / 1280 px | 390 / 1280 | 390 / 1280 |
| existing stills changed by the re-capture | n/a | 0 (git shows only the two new WebPs) |

Checks: `pnpm stills` 1 passed (it asserts the waiver rows and the QuickBooks preview before
capture), payapps-site `test:unit` 57 passed (the img sizes match the WebP headers), `typecheck`
clean, apps/payapps `tsc --noEmit` clean, biome clean on the changed folders. Before and after
shots of both sections at 390 and 1280 px were taken from the old and new catalogue exports, served
locally; not committed (the stills themselves are).

## Still weakest, next

1. Carried: the e2e server has no fixed "today", so a re-capture changes the cash still's
   "held N days" and now the waiver still's "Sent" date and form Date (both read 2026-11-30 here).
   A fixed clock for the e2e worker would make the stills reproducible and let the conditional
   waiver read as sent on Sep 30, with the application.
2. Carried: the change order still shows the empty "add" form under CO 1; crop to the log rows.
3. Carried: on a phone, the CO strip and now the QuickBooks card render at ~45% and below; a
   phone-width capture of each card would read without opening it.
4. New: the QuickBooks still could show the after: "Sent as invoice PAE-2409-01" with payment
   10418 applied in QuickBooks, which is the loop the bullets describe. Adding a GC billing
   contact to the job before capture would also replace the "No billing email" note.
5. New: the home page's screenshot section has no paid-plan (Crew) feature in it; a pair of the
   waiver and QuickBooks cards there would show what the paid plan adds, once their heights are
   brought closer (crop the waiver to the notice and the two rows).
