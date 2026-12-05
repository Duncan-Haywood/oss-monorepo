---
kind: polish
topics: [design, product-build]
date: 2026-11-28
---

# Polish 2026-11-28: Seller Books site, every wide table stacks on a phone

Track: polish/0. Item 1 of `polish-2026-11-28-seller-books-reconcile-payouts.md`: the app's
`.table-stack` (PR #20061) had no equivalent on the marketing site, so the guides' tables scrolled
sideways inside their boxes on a phone. Seller Books is bet #5.

## What changed

- **`stackTables()` in `apps/seller-books-site/src/html.mjs`**, run by `layout()` over every page's
  body: a `<table>` whose `<thead>` has four or more columns gets `class="table-stack"`, and every
  body cell after the first gets `data-label` = its column header's text. No guide was edited by
  hand, and a new guide's table gets the same treatment by default.
- **`assets/site.css`, under 640 px:** a `.table-stack` row becomes a card: the first cell (the
  row header) bold as its title, then one "label … figure" line per cell, empty cells hidden, the
  header row kept for screen readers but visually hidden (same technique as the app). Cell side
  padding drops from 8 px to 4 px on a phone for every table.
- **Three-column tables stay tables.** The first try stacked from three columns; the sales-tax
  page's table, whose two headers are long questions, became 6,400 px tall because the questions
  repeated on all 31 rows. With four columns as the threshold and the narrower padding, that table
  fits 390 px as a table.
- **Tests** (`test/site.test.mjs`, "wide tables stack on a phone"): the transform on a fixture
  (labels, escaped header text, first cell and narrow / header-less tables untouched); every built
  table of four or more columns is stacked with a label on every cell after the first and a cell
  count matching its header; the CSS rule is inside the phone media query.

## Measured

Every table on all 28 built pages, Playwright at each width, "scrolls" = its box's `scrollWidth`
exceeds `clientWidth`:

| width | before | after |
|---|---|---|
| 320 px | not measured | 2 of 42 (sales tax, Schedule C: three-column tables) |
| 360 px | not measured | 1 of 42 (sales tax) |
| 390 px | 15 of 42 | 0 of 42 |
| 414 px | not measured | 0 of 42 |
| 720 px | 7 of 42 | 7 of 42 (unchanged: above the breakpoint) |

No page is wider than the viewport at any of these widths, before or after. Looked at in light and
dark mode on eBay taxes and the sell-through rate example (the 7-column item table now reads as
nine short cards). Site tests: 146/146 pass; biome 2.6.8 clean.

## Still weakest, next

1. Seven tables still scroll inside the 478 px worked-example card at 720 px (tablet portrait):
   the platform tax pages' 5 to 7 column fee tables. Either stack 6+ columns up to ~760 px, or
   let the worked card go full width at that size.
2. The sales-tax table (three columns, 31 states) still scrolls at 360 px and below. Shorter
   column headers ("Register if only selling on a collecting marketplace?") would fix it and read
   better.
3. Items 2 and 3 of `polish-2026-11-28-seller-books-reconcile-payouts.md` (the app's 1099-K
   tables measured with data; Job Shop Quote items).
