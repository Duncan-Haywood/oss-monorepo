---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' job page cards fit a phone

Track: polish/0. Item 4 of `docs/reports/polish-2026-11-30-payapps-qbo-dates.md` (bet #1,
`ventures/payapps`). Slug `payapps-job-phone-cards`.

## What looked weak

A one-off Playwright pass at 390 x 844 (phone, touch) over a job with two schedule-of-values
lines, one change order, one RFI and one punch item listed every box that scrolled sideways inside
its card:

| card | content in box (before) | after |
|---|---|---|
| Job page: RFIs | 447 px in 324 px: subject one word a line, "Answer / edit" cut off, Email, Files and PDF off the card | fits |
| Job page: schedule of values | 571 px in 356 px, and the whole card scrolled (heading, add-line form and import buttons with it); Current, Retainage and Remove off the card | fits |
| Job page: punch list, change orders | fit already | fit |
| Job cost: budget and cost by line | 670 px in 356 px, whole card (heading, legend paragraph) scrolling | 638 px in 324 px, only the table scrolls |

The same pass found the job page repeated four ids: `project.tsx` wrapped the RFI, schedule,
punch list and close-out modules in `<div id="rfis">` (and so on) while each module's own
`<section>` already carried the same id. Two elements per id is invalid HTML, and
`locator("#rfis")` matched both.

![RFIs before](img/polish-2026-11-30-payapps-job-phone-rfis-before.png)
![RFIs after](img/polish-2026-11-30-payapps-job-phone-rfis-after.png)
![Schedule of values before](img/polish-2026-11-30-payapps-job-phone-sov-before.png)
![Schedule of values after](img/polish-2026-11-30-payapps-job-phone-sov-after.png)

## What changed

- `components/rfis.tsx`: below `sm` each RFI is a wrapped block, the pattern the change orders
  already use (`max-sm:block` on table and body, header hidden, row as a flex wrap): number and
  subject, then status and change order, then the actions on one line. A "-" for no change order
  is not shown on a phone. Desktop unchanged (checked with a 1280 px still).
- `pages/project.tsx`, schedule of values: below `sm` each line reads item, description and
  current value on the first line ("was $X" under it when a change order moved it), then pricing,
  "Retainage [ ] %" and Remove. The Original column and header are desktop only; the total shows
  the current total. Pricing and retainage editors are the same single components, moved by
  flex order, not rendered twice.
- `pages/project.tsx`: the four wrapper divs are gone; the modules' sections take `scroll-mt-4`
  so jump links land as before.
- `pages/job-cost.tsx`, `components/cost-type-budgets.tsx`: `overflow-x-auto` moved from the
  section to a div around each table, so headings, legends and forms stay put while a wide report
  table scrolls. (Those tables are reports with eight or more money columns; a scrolling table is
  the right shape there.)
- `test/e2e/03-phone-width.spec.ts`: the phone spec now adds an RFI, a punch item and a change
  order and asserts that `#sov`, `#rfis`, `#punch-list` and `#change-orders` contain no box that
  scrolls sideways, and that no id is used twice on the job page. It fails on main's code (RFIs
  447 > 324).

## Measured

Checks: `pnpm typecheck` clean; biome clean on the changed files; apps/payapps unit suite 195
files, 2026 passed (4 skipped); full e2e suite 8 passed, including the extended `03-phone-width`.

## Still weakest, next

1. Carried: a pending change order's actions (PDF, PDF + backup, Files, History, Email, Approve,
   Date sent, Time, Reject, Delete) wrap to two or three lines on a phone. A "More" menu for the
   five pending-only actions could keep one line.
2. New: on a phone the schedule of values' Remove link sits alone on a third line per row (pricing
   and retainage take the second). A small icon button or moving Remove into the pricing editor
   would save a line per row.
3. New: the job cost page's line, purchase-order and cost tables still scroll inside their cards
   on a phone (638 px in 324 px). A phone layout that shows budget, cost and remaining per line,
   with the rest behind a tap, would read better than sideways scrolling.
4. Carried: other PayApps pages still print timestamps with a bare `toLocaleDateString()` (team
   page member dates, billing grace and cancel dates, sworn statement "updated"). `localDay` is
   there to use; billing is the paid surface, so start there.
5. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
