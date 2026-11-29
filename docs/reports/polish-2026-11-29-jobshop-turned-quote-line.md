---
kind: polish
topics: [product-build, design]
date: 2026-11-29
---

# Polish 2026-11-29: a turned part's quote line as a still (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Item 2 of
`polish-2026-11-29-jobshop-lathe-job-still.md`: "No still shows a turned part's quote line (round
bar blank, lathe op); the only quote-line still is the milled bracket. The `/cnc-quoting-software`
page talks about turning too."

## What was weak

The only picture of a priced quote line was BRK-1001, a milled aluminium bracket from a plate blank.
`/how-to-quote-cnc-turning` (the guide lathe shops land on) had no picture of the app at all, and
`/cnc-quoting-software` showed only the mill. A lathe shop could not see that a round bar blank and
a lathe at its own rate price the same way.

## What changed

- `apps/jobshop-quote/test/stills/capture.stills.ts`: the turned part the last run added (VS-75,
  303 stainless round bar 0.75 in x 2.25 in, Op 10 turn on the Okuma at $105/h, 45 min setup,
  4 min a part) is now quoted at 50, 200 and 500 instead of 200 alone. Its priced line is asserted
  ($13.07 / $11.60 / $11.30 a part; $653.50 / $2,320.00 / $5,650.00) and shot as
  `quote-line-turned-desktop`. The job is won at 200 (quantity ordered 200), so Shop load's hours are
  unchanged.
- `apps/jobshop-quote/src/shared/costing.test.ts`: "the marketing stills' turned valve stem", the
  same inputs through `computeCost` with the arithmetic in comments (0.287272 lb a part; material,
  setup, run and markup at each break), so the still can never show a price the hand check doesn't
  back.
- `apps/jobshop-site`: `SHOTS.quoteLineTurned` (alt text with every figure); shown on
  `/how-to-quote-cnc-turning` under "Doing it in Job Shop Quote" (the caption says it is priced by the
  pound here, not by the foot as the guide's pin is) and on `/cnc-quoting-software` as a second still
  (`moreShots` on a module). `shots.test.ts` asserts both pages carry it. `catalogue-export/`
  regenerated.

## Measured

| | before | after |
|---|---|---|
| quote-line stills | 1 (milled bracket) | 2 (plus the turned valve stem) |
| stills on `/how-to-quote-cnc-turning` | 0 | 1 |
| stills on `/cnc-quoting-software` | 1 | 2 |
| other eight stills | | byte-identical after the rerun (git shows no change) |
| `pnpm stills` | | 1 passed |
| `costing.test.ts` | | 68 pass |
| jobshop-site unit tests (incl. `shots.test.ts`) | | 205 pass |
| `tsc --noEmit` (both apps), `biome check` | | pass |

## Still weakest, next

1. Carried: a colleague at the buyer's company replying still opens a new RFQ; a text-only follow-up
   sends no notice (`polish-2026-11-29-jobshop-text-reply.md`).
2. The turning guide prices its pin by the foot with whole bars; the stills shop prices 303 by the
   pound. A per-foot bar row in the stills shop (cut allowance, bar length, remnant) would let the
   turned still show the parts-per-bar line the guide describes.
3. The quote-line stills cut off the Machine select ("Okuma LB30…") at 1280 px: the operations row's
   machine column is narrower than the names a shop types.
