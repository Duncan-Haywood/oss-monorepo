---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' QuickBooks payment row keeps one line on a phone, and the card uses one date format

Track: polish/0. Items 1 and 2 of `docs/reports/polish-2026-11-30-payapps-co-phone.md` (bet #1,
`ventures/payapps`). Slug `payapps-qbo-phone`.

## What looked weak

The QuickBooks Online card after a send, at 390 px: the payment row's three cells did not fit, so
the date broke at its separator ("2026-10-24 · / 10418") and the status split into "In /
QuickBooks", right-aligned in a two-line ragged stack. Above it, "Sent on 11/4/2026" used the
browser's locale format while the payment row under it showed "2026-10-24": one card, two date
formats. This is the still the site's QuickBooks pages show a sub looking at their phone.

## What changed

- `apps/payapps/src/client/components/quickbooks.tsx`: below `sm` the check number goes on its own
  small grey line under the date (the " · " separator only shows at `sm` and up); the date, the
  amount and "In QuickBooks" never wrap ("Entered in QuickBooks by hand" still may); the row's
  cells align on their first baseline. At `sm` and up the row reads as before. "Sent on" now prints
  the reader's calendar day as YYYY-MM-DD (`toLocaleDateString("en-CA")`, the form
  `lib/local-today.ts` already uses), matching the payment rows.
- `apps/payapps/test/stills/capture.stills.ts`: the "Sent on" assertion expects the ISO day.
- `apps/payapps-site`: phone still height 203 -> 199; `pnpm export:catalogue` re-run (three pages
  carry the sent stills).

## Measured

Stills run, Chromium, 390 x 844 at 2x, before (main) and after:

| | before | after |
|---|---|---|
| payment row lines at 390 px | 2 (date and status both broken) | 1, plus the check number under the date |
| "Sent on" date | 11/4/2026 | 2026-11-04 |
| QuickBooks sent phone still | 748 x 406 | 748 x 398 |
| QuickBooks sent laptop still | 700 x 171 | 700 x 171 (date text only) |
| other stills changed | n/a | 0 |

Checks: `pnpm stills` 1 passed (before and after); e2e `01-first-pay-app`, `03-phone-width`,
`04-second-month`, `07-joint-check` (see the run record's notes); apps/payapps unit suite 2009
passed, 4 skipped; `tsc --noEmit` clean; payapps-site `test:unit` 58 passed and `typecheck` clean;
biome clean on the three changed source files.

## Still weakest, next

1. Carried: on a phone the waiver's "Sent on" date input sits under the status, indented by the
   amount's width; it could start at the row's left edge.
2. Carried: a pending change order's actions (PDF, PDF + backup, Files, History, Email, Approve,
   Date sent, Time, Reject, Delete) wrap to two or three lines on a phone; the stills only show an
   approved one. A "More" menu for the five pending-only actions could keep one line.
3. Carried: other `overflow-x-auto` cards in the job page (punch list, RFIs, cost-type budgets) have
   no phone still, so the sideways check never sees them; a phone pass over the job page in
   `03-phone-width.spec.ts` that measures every card would.
4. New: an unsent payment row on a phone ("Send to QuickBooks" and "Already in QuickBooks") has no
   still; the buttons wrap under each other in the right cell. A still of the unsent row, then
   moving the actions to their own line below `sm`, would show whether it reads.
5. New: other "on" dates in the app still use `toLocaleDateString()` with no locale (`pages/team.tsx`,
   `pages/quickbooks.tsx`, `pages/billing.tsx`, the sworn statement's "updated" column) while
   amounts, pay periods and payments print ISO. One shared `formatDay` would settle it.
6. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
