---
kind: note
date: 2026-12-01
---
# Red team 2026-12-01: a two-digit year in a month field (YYYY-MM)

**What happened.** A browser `<input type="month">` keeps a year typed as "26" as `0026`, and
`Date.UTC` reads years 0 to 99 as 1900 to 1999. The red team of 2026-11-28 closed this hole for
dates (`isCalendarDate`, `isoDate`: years before 1900 refused). Month parsers had the same hole,
on two Texas lien-deadline paths of the PayApps bet:

- `ventures/payapps/packages/lien-waivers/src/tx-dates.ts` `parseMonth`: `0026-03` work gave a
  § 53.056 notice due 1926-06-15; `txNoticeSchedule("0099-11", ...)` labelled the work November 1999.
  Now refuses years under 100 (the same years `parseDate`'s round trip already refused).
- `ventures/pay-app-guides/txnotice.mjs` `parseMonth` (the free Texas notice page, PayApps' front
  door): the same 1926 dates. Now refuses years before 1900, like that file's `parseDate`. A blank
  "to" or "last" month no longer repeats the first month's error twice.
- The app: `txNoticeSendSchema.workMonth` refuses years before 1900, and the Texas deadlines panel
  (`tx-notice-dates.tsx`) no longer calls `txLienAffidavitDue` outside a try, so a half-typed year
  (`0002-03`) shows nothing instead of throwing during render.

**Mutant that escaped.** `nthWeekday(y, 3, 1, 3)` for Presidents' Day (March, not February): in a
common year February and March start on the same weekday, so every test date passed. Only a leap
year (2028: 21 February vs 20 March) tells them apart; a 2028 case is now in `tx-notice.test.ts`.
Any "nth weekday of month m" table wants a leap-year case for February and March.

**For the next run.** Other `/^(\d{4})-(\d{2})$/` parsers feeding `Date.UTC` with no year floor:
`local-site-studio/src/lib/marketing/monthly-pack.ts` (keys are generated, not typed), and the
demoted free tools `distrokid-royalty-to-journal`, `kdp-royalty-to-journal`,
`sales-export-to-journal`, `investor-update-builder`. A lint over the class is in
`prompts/process/backlog/` (two-digit-year floor).
