---
kind: note
date: 2026-11-29
---
# Red team 2026-11-29: PayApps late-interest presets had no tie to their source

Target: `ventures/payapps/apps/payapps/src/shared/late-interest.ts` (bet #1, the interest a
subcontractor bills a GC for paying late), then `retainage-release.ts` and `qbo-interest.ts`.

## What escaped

- **A preset rate changed silently.** Virginia's preset moved from 1% to 1.01% a month and every
  test passed. The presets were copied from the free calculator's `PROMPT_PAY` table
  (`ventures/pay-app-guides/calc.mjs`), as the file's comment says, but nothing checked that the two
  still agreed. A typo in either copy would put a wrong interest figure on an invoice to a GC.
- **Months 10 to 12 untested.** Reading the month from one character (`slice(6, 7)`) instead of two
  gives the same answer for January to September; no test used a date from October on.
- **QuickBooks interest invoice:** a 1-cent interest refused as "nothing to invoice" went
  unnoticed, and the description/memo clips at QuickBooks' 4,000 / 1,000-character limits had no
  boundary test (unreachable today because job names are capped at 200 characters).

## Guards added

- `src/shared/late-interest-parity.test.ts`: every preset but Kansas (business days, which the free
  calculator cannot count) must match its `PROMPT_PAY` row on rate, period, method, days and URL;
  every row with a confirmed rate must have a preset; and the two interest formulas must agree on a
  grid of dates crossing October to December. Same deploy-skip rule as
  `lien-deadline-parity.test.ts`.
- `payapps-ci.yml` now checks out `ventures/pay-app-guides` and runs on changes to its `calc.mjs`,
  so a rate edited on the free page fails PayApps CI until the paid preset follows (or the reverse).
- `qbo-interest.test.ts`: 1-cent invoice and exact-length clip tests.

Catch rate across the three campaigns: 16 of 24 before (66.7% raw; 2 escapes are equivalent), every
gap caught after. No real defect found: the two formulas agree today on every preset.

## For the next run

The pay-app-guides page fills its rate box with `PROMPT_PAY.rate * 100` (a percent string), and
`promptPayInterest` reads it as a percent; pass `String(bps / 100)` when calling it from a test.
