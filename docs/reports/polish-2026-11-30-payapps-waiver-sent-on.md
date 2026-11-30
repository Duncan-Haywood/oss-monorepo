---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps waivers take a "sent on" date, so the stills read Sep 30

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-30-payapps-phone-stills.md` (carried from
`polish-2026-11-30-payapps-stills-clock.md` item 1; bet #1, `ventures/payapps`). Slug
`payapps-waiver-sent-on`.

## What looked weak

The lien waiver still read "Sent 2026-11-04" for the conditional waiver, which in the worked example
went to the GC with application #1 on Sep 30. One fixed clock can't put both dates right. The real
gap was in the product: "Mark sent" always stamped today. A sub that marks it sent a week late gets
a wrong record and a late end date on Georgia's and Mississippi's waiver clocks, which count from the
sent date (`src/shared/ga-waiver-clock.ts`).

## What changed

- `src/shared/api/schemas.ts`: `updateWaiverSchema` takes an optional `sentOn` (YYYY-MM-DD) and
  refuses it on a draft.
- `src/worker/services/payapps/waivers.ts` `setWaiverStatus`: `sentOn` more than one day past UTC's
  today is refused with a 400 (the one day covers users east of Greenwich). A past day is stored at
  noon UTC. Today, or no date, keeps `ctx.now()` as before. The route passes it through.
- `src/client/components/waivers.tsx`: a draft row shows "Draft" and, under it, a "Sent on" date
  input. It defaults to the user's local today, with `max` set to today. "Mark sent" sends the date.
  Mutation errors now show under the table (before, they were silent). The status cell no longer
  wraps.
- `test/worker/waivers.test.ts`: covers a backdated day kept as given, a far-future day refused
  (400), and a date with `status: "draft"` refused (400).
- `test/stills/capture.stills.ts`: the conditional waiver is marked sent on
  `STILLS_PAY_APP_1_SENT` (2026-09-30, `clock.ts`). The wall-clock guard moved to the cash report:
  the page must say "35 days" (Sep 30 to Nov 4), so a reused server on the wall clock still fails.
- Stills: `lien-waivers-desktop` (796 x 823, was 793: the new date input row) and
  `quickbooks-sent-desktop`. The re-capture also put the payment row on 2026-10-24, the check's date
  in the story; main's copy read 2026-11-30. `pay-app-2-desktop` changed only by render noise and
  was reverted. `pages.ts` height, alt text and caption updated. The lien-waiver module text says
  "marked sent on the day it went out". `pnpm export:catalogue` re-run.

## Measured

| | before | after |
|---|---|---|
| conditional waiver date in the still | 2026-11-04 (capture day) | 2026-09-30 (sent with #1) |
| QuickBooks still, payment date | 2026-11-30 | 2026-10-24 |
| lines in the waiver status / actions cells (desktop) | 1 | 1 (the first try wrapped to 2; fixed by moving the input under "Draft") |
| user can record a past sent date | no | yes |

Checks: `pnpm stills` 1 passed (twice); apps/payapps `test:unit` 1,885 passed (4 skipped),
`test/worker/waivers.test.ts` 23 passed, `tsc --noEmit` clean; payapps-site `test:unit` 57 passed,
`typecheck` clean; biome clean on the changed files.

## Still weakest, next

1. Carried, partly done: the QuickBooks "Sent on" date still reads 11/30/2026 (wall clock) in
   `quickbooks-sent-desktop` and `quickbooks-sent-phone`. The fake QuickBooks gateway's invoice
   timestamp bypasses `ctx.now()`. Route it through the demo clock. (This run's re-capture moved
   only the payment date.)
2. Carried: the home page's screenshot section has no Crew-plan feature; the QuickBooks phone still
   and the lien waiver card could pair there.
3. Carried: the lien waiver still is the last card under 50% on a phone (311 px of 796, 39%); a
   phone capture of the notice and the two waiver rows would read.
4. Carried: the change order phone still's description column wraps to three lines.
5. New: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again; an
   inline edit on the sent date would save a step. Low priority.
