---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' QuickBooks "Sent on" date follows the app's clock

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-30-payapps-waiver-sent-on.md` (bet #1,
`ventures/payapps`). Slug `payapps-qbo-sent-clock`.

## What looked weak

The QuickBooks stills (`quickbooks-sent-desktop`, `quickbooks-sent-phone`) read "Sent on
11/30/2026", the day of the capture. Everything else in them reads on the stills' fixed day, 2026-11-04
(`test/stills/clock.ts`). The cause was in the product: the QuickBooks sync rows (invoice, payment,
short credit, certificate credit, interest invoice) never set `createdAt`. They took the database
default, so the "Sent on" date (`sentAt` is the row's `createdAt`) ignored `ctx.now()`, unlike every
other write in `services/quickbooks.ts`.

## What changed

- `apps/payapps/src/worker/services/quickbooks.ts`: all nine sync inserts set
  `createdAt: ctx.now()` (on the invoice values and the four shared `row` objects). In production
  `ctx.now()` is the wall clock, so behaviour there is unchanged. In the offline demo (`FAKE_NOW`) and
  in the stills, the sent date now follows the demo clock.
- `apps/payapps/test/stills/capture.stills.ts`: after the send, the capture checks the card says
  "Sent on <STILLS_NOW's day> as invoice", formatted in the browser's locale. A server on the wall
  clock now fails the capture instead of committing a wrong date.
- Stills re-captured: `quickbooks-sent-desktop` (700 x 171) and `quickbooks-sent-phone` (748 x 406),
  same sizes, so `pages.ts` is unchanged. `pay-app-2-desktop` changed only by render noise and was
  reverted.

## Measured

| | before | after |
|---|---|---|
| "Sent on" in the QuickBooks stills | 11/30/2026 (capture day) | 11/4/2026 (the stills' day) |
| QuickBooks sync inserts on `ctx.now()` | 0 of 9 | 9 of 9 |

Checks: `pnpm stills` 1 passed with the new date check; `tsc --noEmit` clean; the QuickBooks and
job-cost QBO worker tests 91 passed (13 files); full `test:worker` 703 passed (111 files).

## Still weakest, next

1. Carried: the home page's screenshot section has no Crew-plan feature; the QuickBooks phone still
   and the lien waiver card could pair there.
2. Carried: the lien waiver still is the last card under 50% on a phone (311 px of 796, 39%); a
   phone capture of the notice and the two waiver rows would read.
3. Carried: the change order phone still's description column wraps to three lines.
4. New: the QuickBooks phone still's payment row wraps ("2026-10-24 · / 10418" and "In /
   QuickBooks"); the row could stack amount under the date on narrow screens.
5. New: the "Sent on" date uses `toLocaleDateString()` while the payment row shows ISO
   (2026-10-24); one card, two date formats. Pick one.
6. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
