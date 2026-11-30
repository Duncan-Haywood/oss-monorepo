---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' lien waiver "Sent on" date starts at the row's left edge on a phone

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-30-payapps-qbo-phone.md` (bet #1,
`ventures/payapps`). Slug `payapps-waiver-sent-on`.

## What looked weak

The lien waivers card at 390 px, on a draft waiver: the "Sent on" label and date input sat on a
line of their own under "Draft", indented by the width of the amount ("$52,560.00") to its left,
so the input floated in the middle of the row with nothing above or below it lined up. This is the
`lien-waivers-phone` still the marketing site's lien waiver, features and home pages show.

## What changed

- `apps/payapps/src/client/components/waivers.tsx`: below `sm`, when a waiver is a draft and the
  "Sent on" input shows, its status cell takes its own full-width line and lays out as a row, so
  "Draft", "Sent on" and the date input share one line from the row's left edge. A sent waiver's
  row ("$52,560.00   Sent 2026-09-30") is unchanged, and at `sm` and up the input still sits under
  the status in its column as before.
- `apps/payapps-site`: phone still re-captured (`pnpm stills`), its height in `pages.ts` 347 -> 343,
  `pnpm export:catalogue` re-run (three pages carry the still).

## Measured

Stills run, Chromium, 390 x 844 at 2x, before (main) and after:

| | before | after |
|---|---|---|
| "Sent on" left edge | indented by the amount's width (~93 CSS px) | the row's left edge |
| draft waiver row, lines | 4 (kind, amount + status, indented date, actions) | 4 (kind, amount, status + date, actions) |
| lien-waivers-phone still | 748 x 694 | 748 x 686 |
| other stills changed | n/a | 0 |

Checks: `pnpm stills` 1 passed; e2e `03-phone-width` and `07-joint-check` passed; apps/payapps
unit suite 2019 passed, 4 skipped; `tsc --noEmit` clean; biome clean on `waivers.tsx`;
payapps-site `test:unit` 58 passed and `typecheck` clean.

## Still weakest, next

1. Carried: a pending change order's actions (PDF, PDF + backup, Files, History, Email, Approve,
   Date sent, Time, Reject, Delete) wrap to two or three lines on a phone; the stills only show an
   approved one. A "More" menu for the five pending-only actions could keep one line.
2. Carried: other `overflow-x-auto` cards in the job page (punch list, RFIs, cost-type budgets) have
   no phone still, so the sideways check never sees them; a phone pass over the job page in
   `03-phone-width.spec.ts` that measures every card would.
3. Carried: an unsent payment row on a phone ("Send to QuickBooks" and "Already in QuickBooks") has
   no still; the buttons wrap under each other in the right cell. A still of the unsent row, then
   moving the actions to their own line below `sm`, would show whether it reads.
4. Carried: other "on" dates in the app still use `toLocaleDateString()` with no locale
   (`pages/team.tsx`, `pages/quickbooks.tsx`, `pages/billing.tsx`, the sworn statement's "updated"
   column) while amounts, pay periods and payments print ISO. One shared `formatDay` would settle it.
   The waiver's date input itself shows the browser's locale form (11/04/2026 in the still); that is
   the native control and fine.
5. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
