---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' change order log reads on a phone, and the stills fail a sideways-scrolling card

Track: polish/0. Item 2 of `docs/reports/polish-2026-11-30-payapps-waiver-phone.md` (bet #1,
`ventures/payapps`). Slug `payapps-co-phone`.

## What looked weak

At 390 px the change order log kept its five desktop columns. "Exam-room circuits" wrapped to three
lines, its line breakdown to four, "approved 2026-10-14" broke mid-date ("2026-10- / 14") and
"PDF + backup" split over two lines. The card is `overflow-x: auto`, so it also scrolled sideways
by 6 px, which the stills' spill check (added in the waiver run) did not flag: it only looked at
`overflow-x: visible` cards. Change orders are the feature a sub checks from the job site.

## What changed

- `apps/payapps/src/client/pages/project.tsx`: below `sm` (640 px) each change order row is a
  wrapped block: number, description and amount on one line, the line breakdown under the
  description, the status and time on their own line, then the actions on one line. The expanded
  Files, Email and History rows become blocks too. At `sm` and up it is the same table (the laptop
  still re-captured byte-identical).
- `apps/payapps/test/stills/capture.stills.ts`: `phoneCardShot` now fails when a card is wider
  than itself whatever its `overflow-x`: "spills N px past its edge" for `visible`, "scrolls
  sideways by N px" for `auto`. On main's markup it fails with "change-order-phone: the card
  scrolls sideways by 6 px"; the QuickBooks and lien waiver phone cards pass it.
- `apps/payapps-site/src/site/pages.ts`: the phone still's height (199 -> 183);
  `pnpm export:catalogue` re-run (three pages carry the still).

## Measured

Stills run, Chromium, 390 x 844 at 2x:

| | before | after |
|---|---|---|
| change order card sideways scroll at 390 px | 6 px | 0 |
| description lines ("Exam-room circuits") | 3 | 1 |
| line breakdown lines | 4 | 1 |
| status date | broken over two lines | one line |
| change order phone still | 748 x 398 | 748 x 366 |
| change order laptop still | committed file | same bytes after the run |
| other committed stills changed | n/a | 0 |

Checks: `pnpm stills` 1 passed (and failed as intended on main's markup); e2e
`03-phone-width` and `04-second-month` (the two specs that touch the change order card) 2 passed;
payapps-site `test:unit` 58 passed, `typecheck` clean; apps/payapps `tsc --noEmit` clean; biome
clean on the three changed source files.

## Still weakest, next

1. Carried: the QuickBooks phone still's payment row wraps ("2026-10-24 · / 10418" and "In /
   QuickBooks").
2. Carried: the QuickBooks "Sent on" date uses `toLocaleDateString()` while the payment row shows
   ISO. One card, two date formats.
3. Carried: on a phone the waiver's "Sent on" date input sits under the status, indented by the
   amount's width; it could start at the row's left edge.
4. New: a pending change order's actions (PDF, PDF + backup, Files, History, Email, Approve, Date
   sent, Time, Reject, Delete) wrap to two or three lines on a phone; the stills only show an
   approved one. A "More" menu for the five pending-only actions could keep one line.
5. New: other `overflow-x-auto` cards in the job page (punch list, RFIs, cost-type budgets) have no
   phone still, so the new sideways check never sees them; a phone pass over the job page in
   `03-phone-width.spec.ts` that measures every card would.
6. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
