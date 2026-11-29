---
kind: polish
topics: [design, product-build]
date: 2026-11-29
---

# Polish 2026-11-29: the 1099-K check's results fit a phone

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-28-seller-books-sized-fields.md`: the 1099-K
page's comparison tables (`tax.tsx`, "Books total" and the per-month table) had only been measured
empty. Seller Books is bet #5.

## Measured first

A throwaway Playwright spec signed up, imported the Poshmark fixture (four January sales, $100.00),
typed a form of $12,345.67 with all twelve of boxes 5a-5l at $1,028.81, pressed Compare, and
measured the results card at an iPhone 13's width (390 px) and on a laptop (1280 px).

| | phone, before | laptop, before |
|---|---|---|
| page scrolls sideways | no (390 of 390) | no |
| "Books total" table | fits (324 of 324 px), but its two long labels wrap to 3 and 4 lines | fits |
| month table | **scrolls inside its card: 370 px in 324**, the Difference column cut at "$1,0" | fits |
| findings | **11 near-identical bullets**, one per month with no orders | 11 bullets |

The page-wide phone test (`04-phone-width.spec.ts`) could not see this: it visits `/1099k` without
typing anything, and the result tables only exist after Compare. The laptop view was fine.

![Before, phone: the month table's Difference column runs past the card's edge](img/polish-2026-11-29-seller-books-1099k-phone-before.webp)
![After, phone: each row is one block, every figure beside its column's name](img/polish-2026-11-29-seller-books-1099k-phone-after.webp)
![Before, phone: eleven bullets saying the same thing for each month](img/polish-2026-11-29-seller-books-1099k-findings-before.webp)
![After, phone: one finding names the eleven months and their total](img/polish-2026-11-29-seller-books-1099k-findings-after.webp)
![After, laptop: unchanged layout, figures in tabular numerals](img/polish-2026-11-29-seller-books-1099k-laptop-after.webp)

## What changed

- **Both result tables use `.table-stack`** (the stacking pattern the P&L, stock report and
  estimates pages already use): below 480 px each row is one block, its name first, then each figure
  beside its column's name. The figure cells use `.num` (tabular numerals) instead of `text-right`, so
  columns of money line up on a laptop too.
- **Months the form has sales for and the books have none are one finding when there are several**
  (`src/shared/reconcile-1099k.ts`): "February, March … and December: the form shows $11,316.91
  across these 11 months and the books have no 2026 orders for this platform in any of them". A
  single month keeps its old sentence, which the e2e and worker tests match. A new unit test covers
  both cases.
- **The check that keeps it fixed**: a new test in `04-phone-width.spec.ts` types every month, presses
  Compare at 390 px and fails on any box in the results that scrolls sideways, on the Difference
  figure ending past the card, or on the per-month findings coming back one per month. It fails
  against the old `tax.tsx` and passes after.

## Verified

| | before | after |
|---|---|---|
| month table sideways overflow at 390 px | 46 px | 0 |
| findings for 11 months with no orders | 11 bullets | 1 |
| new phone test | red | green |
| e2e: 04-phone-width (3), 09-1099k-reconcile, 21-input-widths (2) | | 6 pass |
| unit (497) + worker (198) suites, `pnpm test` | | all pass |
| typecheck, biome on changed files | | clean |

The trade-off: stacked, the twelve-month table is long on a phone (about 1,750 CSS px for twelve
months). Every figure is readable without a sideways swipe, which is what the other tables in the app
already chose.

## Still weakest, next

1. The stacked month table is long on a phone. A month whose form and books agree could collapse to
   one line ("Jan: matches, $100.00"), leaving the full block only for months that differ.
2. The stock report and the deposit check have no guide page to link from their home-page cards
   (still open from the 2026-11-28 notes).
3. Job Shop Quote items 1, 3 to 5 of `polish-2026-11-28-jobshop-dark-mode.md`.
