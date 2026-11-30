---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps change order and QuickBooks stills get phone versions

Track: polish/0. Item 3 of `docs/reports/polish-2026-11-30-payapps-waiver-qbo-stills.md` (bet #1,
`ventures/payapps`). Slug `payapps-phone-stills`.

## What looked weak

On a phone, the change order strip and the QuickBooks card were laptop stills shrunk into a 311 to
358 px column: 31 to 36% of their size for the change order, 44% for QuickBooks. Neither could be
read without opening it, and the QuickBooks card is one of the two Crew-plan (paid) features shown.

## What changed

- `apps/payapps/test/stills/capture.stills.ts`: a second phone context (390 x 844, 2x, same
  session, the stills clock pinned) captures `change-order-phone` (the Change orders card cut at its
  log table, so the empty "add" form is left out), and `quickbooks-phone` and
  `quickbooks-sent-phone` (the card before and after the send, matching PR #20560's laptop pair),
  each cut at the card's edges by `phoneCardShot`. Re-captures that only moved pixels in existing
  stills (render noise) were discarded; main's copies are kept.
- `apps/payapps-site/src/site/pages.ts`: `WideShot.phone` (file and CSS size); `wideShot` renders a
  `<picture>` whose `<source media="(max-width: 37.5rem)" srcset="... 2x">` swaps in the phone
  still on narrow screens. The link still opens the laptop still. No new request on desktop: the
  browser fetches one of the two.
- `test/unit/example.test.ts`: the size check reads `<source>` too (WebP header = 2x its
  `width`/`height`), and every committed still must be referenced by an `<img>` or a `<source>`.
- `pnpm export:catalogue` re-run.

## Measured

Rendered from the catalogue export, served locally (Playwright, Chromium):

| still, page, width | before | after |
|---|---|---|
| change order, home, 390 px | 1000 px still at 358 x 64 (36%) | 374 px still at 358 x 191 (96%) |
| change order, features, 390 px | 311 x 56 (31%) | 311 x 167 (83%) |
| QuickBooks before/after pair, features / module page, 390 px | 700 px stills at 44% | 374 px stills at 83% |
| all of the above at 1280 px | laptop stills | unchanged (same files, same sizes) |
| `scrollWidth` at 390 / 1280 | 390 / 1280 | 390 / 1280 |
| existing stills changed by the re-capture | n/a | 0 |

Checks: `pnpm stills` 1 passed; payapps-site `test:unit` 57 passed, `typecheck` clean; apps/payapps
`tsc --noEmit` clean; biome clean on the changed folders.

## Merging with the other stills PRs (all three landed first)

PR #20553 (change order crop, merged first; export re-run in the merge) and PR #20555 (fixed clock) edit the same capture script. This PR's
capture block is appended at the end of the test and the `phone` field sits on the first line of
each shot object, away from their edits; the catalogue export HTML will conflict on the change
order `<img>` line, and the fix is to re-run `pnpm export:catalogue` after merging. With #20555 in,
the new phone context should also get `p.clock.setSystemTime` (neither card shows a browser date).

## Still weakest, next

1. Carried: the conditional waiver reads "Sent" on the capture's day, not with the application
   (PR #20555 note: a user-set "sent on" date).
2. New: the QuickBooks "Sent on" date reads 11/30/2026 (the capture's wall-clock day) in both the
   laptop and phone stills, so the fixed clock from PR #20555 doesn't reach it. The fake QuickBooks
   gateway's invoice timestamp probably bypasses `ctx.now()`; route it through the demo clock.
3. Carried: the home page's screenshot section has no Crew-plan feature; the QuickBooks phone still
   (374 x 370) and the lien waiver card could pair there.
4. New: the lien waiver still (796 px) is the last card shown below 50% on a phone (311 px, 39%);
   a phone version of the notice and the two waiver rows would read.
5. New: the change order phone still's description column wraps to three lines ("Exam- / room /
   circuits"); a second, pending CO would also show the log's two states.
