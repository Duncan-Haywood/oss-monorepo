---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps worked example and stills gain an approved change order

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-30-payapps-hero-shots.md` (bet #1,
`ventures/payapps/apps/payapps-site`), plus item 3 of the same note. Slug `payapps-change-order-still`.

## What looked weak

Change orders are one of the five things the PayApps home page says it does, but the worked example
and every app still showed a job with none: line 2 of the summary read $0.00, the schedule of
values had only original lines, and the features page's "Change orders" section had no picture.
The cash still's retainage cell read "since 61 days".

## What changed

- `src/site/example.ts`: CO 1, "Exam-room circuits", $9,500 on a new line 5, approved 2026-10-14
  (inside application #2's period), with $4,750 billed on it in #2. The panel gains a "Contract sum
  to date (CO 1 +$9,500.00)" row and the note says why line 5 bills on #2. Figures still come from
  the app's own `computeApplications`.
- `test/unit/example.test.ts`: the hand check now pins the CO: contract to date $219,500, completed
  and stored $106,850, retainage $9,455 + $1,230 = $10,685, previous $52,560, due $43,605, line 5 at
  50% of $9,500.
- `apps/payapps/test/stills/capture.stills.ts`: adds CO 1 on the job page after #1 is paid,
  answers the approval-date prompt with 2026-10-14, bills $4,750 on item 5, asserts summary lines 2,
  3, 4, 5 and 8 against the hand check, and captures a new `change-order-desktop` still (the Change
  orders card, 1000 x 180).
- `src/site/pages.ts` and `styles.css`: the new still on the home page (its own full-width row,
  `.shots-single`) and under the features page's Change orders section; alt text for the pay app,
  job and phone-summary stills rewritten for the new figures; the job still is now 1000 x 547.
- `apps/payapps/src/client/pages/cash.tsx`: "since 61 days" now reads "held 61 days" ("held 1 day"
  for one).

The cash still is unchanged in figures: the report reads the last sent application (#1), before
the CO counts, so its $210,000 contract and 27.8% are still right.

## Measured

| | before | after |
|---|---|---|
| stills showing a change order | 0 | 4 (pay app, phone summary, job, CO log) |
| features sections with a still | 3 | 4 |
| summary line 2 in the example | $0.00 | $9,500.00 |
| `scrollWidth` home / features at 390 / 1280 px | 390 / 1280 | 390 / 1280 |

Checks: payapps-site `test:unit` 57 passed (img sizes match the WebP files), `typecheck` clean,
apps/payapps `tsc` clean and `cash-page.test.tsx` 16 passed, biome clean, `pnpm stills` 1 passed
(it asserts the new figures in the real app before capture), `pnpm export:catalogue` re-run.

## Still weakest, next

1. Carried: the lien-waiver and QuickBooks features sections still have no stills.
2. Carried: the e2e server has no fixed "today", so every re-capture changes the cash still's
   bytes ("held N days" and "As of" come from the worker's `asOf`).
3. New: the change order still shows the empty "add" form under CO 1; a crop to the log rows alone
   (or a second, pending CO) would say more in the same space.
4. New: on a phone the CO strip is a 1000 px still at ~33% scale; a phone-width capture of the card
   would read without opening it.
