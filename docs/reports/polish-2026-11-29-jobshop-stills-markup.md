---
kind: polish
topics: [product-build, design]
date: 2026-11-29
---

# Polish 2026-11-29: the stills shop charges a markup, so Win/loss has something to say (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Item 1 of
`polish-2026-11-29-jobshop-win-loss-shop-load-stills.md`: "The stills shop quotes at 0% markup, so
Win/loss's 'By markup on cost' shows every quote under 15% and both markup tiles read 0.0%."

## What was weak

The marketing site's Win/loss still is the picture for `/quote-win-rate-tracking`, and its two markup
tiles read 0.0% with every quote in the "Under 15%" band: the one feature that answers "at what
markup do we win?" showed nothing. The quote stills also told prospects the made-up shop charges no
markup at all ("0% markups" in the phone still's alt text), which no real shop does.

## What changed

- `apps/jobshop-quote/test/stills/capture.stills.ts`: the stills shop sets labor 25%, material 20%,
  outside services 15% on the rate card before its first quote. The rush job (CVR-12, the lost
  quote) is quoted at 45% labor markup, raised and put back around it (the markups are shop-wide).
  The script asserts the new BRK-1001 prices on the quote line and on the customer's page.
- The hand check moved with the prices, as the last note asked: `src/shared/costing.test.ts` gains
  "prices the marketing stills' bracket at the stills shop's markups (hand-checked)", the same part as
  `test/e2e/01-rfq-to-quote.spec.ts` worked line by line at those markups: $56.35 / $33.05 / $31.87 a
  part ($563.50 / $1,652.50 / $3,187.00). The e2e spec keeps its 0% new-shop check unchanged.
- `apps/jobshop-site/src/site/pages.ts`: alt text for the quote line, phone, PDF, quote log and
  Win/loss stills carries the new figures; the phone still is 16 px taller (the markup line wraps).
  `catalogue-export/` regenerated (`pnpm export:catalogue`).

## Measured

| | before | after |
|---|---|---|
| Win/loss "Markup on won quotes" / "on lost quotes" | 0.0% / 0.0% | 22.8% / 41.2% |
| "By markup on cost" bands with a quote in them | 1 (Under 15%: 2 won, 1 lost) | 2 (15-25%: 2 won; 35-50%: 1 lost) |
| BRK-1001 unit price at 10 / 50 / 100 | $46.40 / $26.80 / $25.85 | $56.35 / $33.05 / $31.87 |
| `pnpm stills` | | 1 passed |
| jobshop-quote `costing.test.ts` | 66 | 67 pass |
| jobshop-site unit tests (incl. `shots.test.ts`, every still at its real size) | | 200 pass |
| `tsc --noEmit` (jobshop-quote), `biome check` on changed files | | pass |

Rate card and Shop load stills came out byte-identical (machine hours don't depend on price).

## Still weakest, next

1. Shop load in the stills has one busy machine and an idle lathe. A turned part on the lathe (a
   303 stainless bar job) would show two machines loaded (carried, item 2 of the last note).
2. The home band ("What a quote looks like in the app") still stops at the quote log; a module-strip
   thumbnail of Win/loss and Shop load would show what happens after the quote (carried, item 3).
3. Win/loss is "few" on every row (3 decided quotes). Two or three more decided quotes in the stills
   would not lift that (the threshold is 5 per row) and would crowd the quote log; leave it, since
   the page says plainly what "few" means.
4. Carried: a colleague at the buyer's company replying still opens a new RFQ; a text-only follow-up
   sends no notice (`polish-2026-11-29-jobshop-text-reply.md`).
