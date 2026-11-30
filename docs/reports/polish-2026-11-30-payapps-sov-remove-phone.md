---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' schedule of values loses its third line on a phone

Track: polish/0. Item 2 of `docs/reports/polish-2026-11-30-payapps-job-phone-cards.md` (bet #1,
`ventures/payapps`). Slug `payapps-sov-remove-phone`.

## What looked weak

At 390 x 844 (the `03-phone-width` e2e spec's phone), each schedule-of-values line took three lines
and 95 px: item, description and value; pricing and retainage; then a "Remove" link alone on a
third line. The second line was 2 px short: pricing (132 px) + retainage (142 px) + a 28 px button
+ two 12 px gaps = 326 px in a 324 px row.

| | before | after |
|---|---|---|
| Height of a schedule line (phone) | 95 px, 3 lines | 2 lines |
| Remove on the retainage line | no (69 px below the row top) | yes, every line |

![Schedule of values before](img/polish-2026-11-30-payapps-sov-remove-before.png)
![Schedule of values after](img/polish-2026-11-30-payapps-sov-remove-after.png)

## What changed

- `pages/project.tsx`: below `sm` the Remove link is a 28 px bordered × button (above the 24 px
  WCAG 2.2 target minimum) at the end of the pricing and retainage line. It is named
  `Remove item N` for screen readers on every width; desktop still shows the "Remove" text link.
  The row's phone gap went from 12 px to 8 px and the retainage input from 64 px to 56 px on a
  phone (the "job" placeholder still fits), which leaves about 14 px of slack.
- `test/e2e/03-phone-width.spec.ts`: asserts that each line's remove button sits on the retainage
  input's line. It fails on main's code (all three lines' "Remove") and passes with the change.
  The first draft of the check passed on main too, because its selector found no button; it now
  reports a missing button as a failure.

A longer unit-price label ("1,200 SF @ $3.50 Change") is wider than "Lump sum Unit price", so such a
line can still wrap the button. The row is `flex-wrap`, so it wraps cleanly, never sideways.

## Measured

`pnpm typecheck` clean; biome clean on the changed files; `03-phone-width` passes. The full e2e
suite result is in the run record.

## Still weakest, next

(The change-order action row, item 1 of the earlier note, was already taken by
`polish-2026-11-30-payapps-qbo-sent-clock.md`.)

1. Carried: the job cost page's line, purchase-order and cost tables still scroll inside their
   cards on a phone (638 px in 324 px). A phone layout that shows budget, cost and remaining per
   line, with the rest behind a tap, would read better than sideways scrolling.
2. Carried: other PayApps pages still print timestamps with a bare `toLocaleDateString()` (team
   page member dates, billing grace and cancel dates, sworn statement "updated"). `localDay` is
   there to use; billing is the paid surface, so start there.
3. New: Remove on a schedule line deletes at once with no confirm or undo. Before billing starts
   that is cheap to redo, but on a phone an undo toast would be kinder than a confirm dialog.
4. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
