---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' QuickBooks card reads one date format

Track: polish/0. Item 2 of `docs/reports/polish-2026-11-30-payapps-co-phone.md` (bet #1,
`ventures/payapps`). Slug `payapps-qbo-dates`.

## What looked weak

The pay application's QuickBooks Online card said "Sent on 11/4/2026 as invoice PAE-2409-01" (the
browser locale's `toLocaleDateString()`) two lines above "2026-10-24 · 10418" for the payment. One
card, two date formats, and the US order reads as April 11 to most of the world. The QuickBooks
settings page used the same locale format for "connected on" and "reconnect before".

## What changed

PR #20744 (item 1 of the same note, merged while this one was in CI) also fixed the card's "Sent
on" date, with a file-local `isoDay`, and re-captured the QuickBooks stills. On merging main this
PR kept main's stills and replaced `isoDay` with the shared helper below, so what this PR adds is
the helper, the settings page's dates and the test.

- `apps/payapps/src/client/lib/local-today.ts`: `localDay(iso)`, a timestamp's day in the
  browser's own zone as YYYY-MM-DD (`en-CA`), next to the existing `localToday()`. Local, not
  `toISOString().slice(0, 10)`: an invoice sent at 9 pm in California is dated that evening.
- `components/quickbooks.tsx` ("Sent on") and `pages/quickbooks.tsx` (connected, reconnect before)
  use it.
- `test/unit/short-credit-quickbooks.test.tsx`: asserts "Sent on 2026-11-01 as invoice
  PA24-117-01" (noon UTC, so the same day in every zone from UTC-11 to UTC+11); passes under
  `TZ=UTC`, `America/Los_Angeles` and `Asia/Tokyo`.
- `test/stills/capture.stills.ts` and the QuickBooks-sent stills: main's copies (#20744 made the
  same change); this branch's own re-capture before the merge showed "Sent on 2026-11-04" and
  changed no other still.

## Measured

| | before | after |
|---|---|---|
| date formats on the sent QuickBooks card | 2 (`11/4/2026`, `2026-10-24`) | 1 (`2026-11-04`, `2026-10-24`) |
| quickbooks-sent stills (desktop, phone) | 700 x 171, 748 x 406 | same sizes, date text changed |
| other committed stills changed | n/a | 0 |

Checks: apps/payapps unit suite 193 files, 2015 passed (4 skipped) under `TZ=America/Los_Angeles`;
`tsc --noEmit` clean; biome clean on the changed files; `pnpm stills` 1 passed; payapps-site
`test:unit` 58 passed.

## Still weakest, next

1. Carried: the QuickBooks phone still's payment row wraps ("2026-10-24 · / 10418" and "In /
   QuickBooks"). Done by PR #20744; drop it from the next list once its stills are checked.
2. Carried: on a phone the waiver's "Sent on" date input sits under the status, indented by the
   amount's width; it could start at the row's left edge.
3. Carried: a pending change order's actions (PDF, PDF + backup, Files, History, Email, Approve,
   Date sent, Time, Reject, Delete) wrap to two or three lines on a phone. A "More" menu for the
   five pending-only actions could keep one line.
4. Carried: other `overflow-x-auto` cards in the job page (punch list, RFIs, cost-type budgets)
   have no phone still; a phone pass over the job page in `03-phone-width.spec.ts` that measures
   every card would.
5. New: other PayApps pages still print timestamps with a bare `toLocaleDateString()` (team page
   member dates, billing grace and cancel dates, sworn statement "updated"). `localDay` is there to
   use; billing is the paid surface, so start there.
6. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
