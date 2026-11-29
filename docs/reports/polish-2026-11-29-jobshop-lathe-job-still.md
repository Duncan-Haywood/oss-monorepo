---
kind: polish
topics: [product-build, design]
date: 2026-11-29
---

# Polish 2026-11-29: a turned part on the lathe, so the Shop load still shows two machines loaded (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Item 2 of
`polish-2026-11-29-jobshop-win-loss-shop-load-stills.md`: "Shop load in the stills has one busy
machine and an idle lathe. A turned part on the lathe (a 303 stainless bar job) would show two
machines loaded."

Built on PR #20418's branch (item 1, the stills shop's markups), since both change
`capture.stills.ts` and regenerate the same WebP stills; this PR's diff is one still on top of it.

## What was weak

The Shop load still is the picture for `/machine-shop-lead-time`, the page that sells "when can we
ship it?". It showed a mill booked 1.7 days ahead and a lathe with no work at all, which reads as a
shop with one machine and makes the per-machine load table look trivial.

## What changed

- `apps/jobshop-quote/test/stills/capture.stills.ts`: after the Win/loss still (so Win/loss keeps its
  three decided quotes and its figures), a fifth RFQ, "Valve stems" from Sample Fluidics Inc.: VS-75,
  200 pieces from 303 stainless round bar 0.75 in across and 2.25 in a part, one op, "Op 10 turn" on
  the Okuma LB3000 lathe, 45 min setup and 4 min a part. It is sent, won (PO-4460) and given a due
  date 18 days out. The Shop load still now asserts "Open jobs (3)", the mill's "2 jobs" and the
  lathe's "1 job". Win/loss is now shot before the turned part instead of after Shop load.
- `apps/jobshop-site`: Shop load alt text and the module page caption describe both machines loaded
  and three open jobs. `catalogue-export/` regenerated.

## Measured

| | before | after |
|---|---|---|
| machines with open work in the Shop load still | 1 of 2 | 2 of 2 |
| lathe row | free | 14.1 h, 1 job, booked 1.8 working days (45 + 200 × 4 = 845 min; 845 / 60 / 8) |
| open jobs listed | 2 | 3 |
| other seven stills | | byte-identical after the rerun (only `shop-load-desktop.webp` changed) |
| `pnpm stills` | | 1 passed |
| jobshop-site tests (unit, incl. `shots.test.ts`; worker) | | 200 + 13 pass |
| `tsc --noEmit` (both apps), `biome check` on changed dirs | | pass |

## Still weakest, next

1. The home band ("What a quote looks like in the app") still stops at the quote log; a module-strip
   thumbnail of Win/loss and Shop load would show what happens after the quote (carried).
2. No still shows a turned part's quote line (round bar blank, lathe op); the only quote-line still
   is the milled bracket. The `/cnc-quoting-software` page talks about turning too.
3. Carried: a colleague at the buyer's company replying still opens a new RFQ; a text-only follow-up
   sends no notice (`polish-2026-11-29-jobshop-text-reply.md`).
