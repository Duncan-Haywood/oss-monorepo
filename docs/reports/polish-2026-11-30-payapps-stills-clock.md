---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps stills get a fixed clock, so a re-capture shows the same dates

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-30-payapps-waiver-qbo-stills.md` (bet #1,
`ventures/payapps`). Slug `payapps-stills-clock`.

## What looked weak

The marketing stills come from the real app run offline (`pnpm stills`), and the e2e server used the
wall clock. Each re-capture changed the dates on the page: the cash still's "held N days", the
lien-waiver still's "Sent" date and the waiver form's Date (2026-11-30 in the last capture). A
re-capture for an unrelated reason churned two committed images, and the dates said nothing about
the worked example (application #1 for September, #2 for October).

## What changed

- `apps/payapps/src/worker/context.ts`: `demoClock(env)`. With `FAKE_EXTERNALS=true`, outside
  production and with `FAKE_NOW` set to an ISO instant, `ctx.now()` starts at that instant the first
  time the isolate asks and runs at real speed from there, so events keep their order. Production,
  no `FAKE_EXTERNALS`, no `FAKE_NOW` or an unparseable value all get the real clock. Every Worker path
  the stills touch (waiver sent dates and form dates, the cash report's as-of date, payment and
  approval date checks) already reads `ctx.now()`, so there was no other seam to add.
  `src/worker/demo-clock.test.ts` pins both behaviours.
- `test/e2e/vite.e2e.config.ts` passes `E2E_NOW` through as `FAKE_NOW`; only
  `playwright.stills.config.ts` sets it (`test/stills/clock.ts`: 2026-11-04 16:00 UTC, four days
  after #2's period ends). The e2e suite keeps the real clock.
- `test/stills/capture.stills.ts`: the browser clock is pinned to the same instant
  (`page.clock.setSystemTime`, desktop and phone contexts), since the payment form defaults to and
  caps at the browser's today. #1's check is recorded as received Oct 24. The waiver step asserts
  `Sent 2026-11-04`, so a reused server (`E2E_REUSE_SERVER`, `E2E_BASE_URL`) running on the wall
  clock fails the capture instead of committing today's dates.
- `cash-desktop.webp` now reads "held 35 days" (Sep 30 to Nov 4); `lien-waivers-desktop.webp` reads
  "Sent 2026-11-04" with the form dated 11/04/2026. Same pixel sizes, so `pages.ts` is unchanged;
  `pnpm export:catalogue` re-run.

## Measured

| | before | after |
|---|---|---|
| stills whose bytes depend on the capture date | 2 of 7 | 0 of 7 |
| stills byte-identical across two back-to-back captures | not measured | 6 of 7 |

The seventh, `pay-app-2-desktop` (the full 1280 x 860 viewport), differed between the two runs in 30
scattered pixels (a colour delta above 30), with no date on that page: rendering noise. The first
run matched main's copy byte for byte, so main's copy is kept.

Checks: `pnpm stills` passed twice; apps/payapps `test:unit` 1,863 passed, `tsc --noEmit` clean,
`test:worker` (see the PR); payapps-site `test:unit` 57 passed after the export; biome clean on the
changed files.

## Still weakest, next

1. New: the conditional waiver still reads "Sent 2026-11-04", but in the story it went out with the
   application on Sep 30. One clock can't do both; the honest fix is a "sent on" date the user can
   set when marking a waiver sent (a real feature: subs mark it sent days later), and the stills
   would fill it.
2. Carried: the change order still shows the empty "add" form under CO 1; crop to the log rows.
3. Carried: on a phone, the CO strip and the QuickBooks card render at ~45% and below; a phone-width
   capture of each card would read without opening it.
4. Carried: the QuickBooks still could show the after: "Sent as invoice PAE-2409-01" with payment
   10418 applied, the loop the bullets describe; a GC billing contact on the job before capture would
   also replace the "No billing email" note.
5. Carried: the home page's screenshot section has no paid-plan (Crew) feature; a pair of the waiver
   and QuickBooks cards there would show what the paid plan adds, once their heights are closer.
6. New: `pay-app-2-desktop` is the one still not byte-stable; 30 pixels of noise on a full-viewport
   shot. Moving the mouse off the page and waiting a frame before the shot may settle it.
