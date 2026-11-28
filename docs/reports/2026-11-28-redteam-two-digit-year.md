---
kind: analysis
subjects: [payapps, pay-app-guides]
---
# Red team 2026-11-28: a two-digit year dated claims in 1926

Target: bet #1 (PayApps) and its front door, `ventures/pay-app-guides`.

## Catch rate

52 mutants over five files: `pay-app-guides/bondholidays.mjs` (10), `bondrules.mjs` (12), and
`payapps/packages/billing/src/` `paddle-webhook.ts`, `checkout-token.ts`, `entitlement.ts` (10 each).
50 caught, 2 escaped, both in `checkout-token.ts` and both equivalent: one changes the size of the
random byte buffer, the other moves a length cap that sits above the token's fixed 89 characters.
Catch rate 100% of non-equivalent mutants, before and after. The webhook signature check
(`verifyPaddleSignature`) was also read by hand: blank secret refused, 5-minute window, constant-time
compare. Nothing found there.

## The defect

A browser date box keeps a typed "26" as year 0026. Every date parser in the guides accepted it,
and `Date.UTC` reads years 0 to 99 as 1900 to 1999, so the Miller Act calculator turned a last day of
0026-05-01 into a notice date of 1926-07-30 and a suit date of 1927-05-01 and said both had passed.
The PayApps app had the same hole: `isCalendarDate` (the `isoDate` schema behind every API date)
accepted 0026, and `addOneYear` then dated the suit in 1927.

Fixed: each `parseDate` in `millerbond`, `calc`, `prelim` (and the four modules that re-export it),
`flnto`, `txnotice` and `colog` refuses a year before 1900; the state bond pages' `read()` (built by
`bond-states.mjs`) does too; `isCalendarDate` in the app does too.

Guards: `ventures/pay-app-guides/two-digit-year.test.mjs` imports every module there that exports
`parseDate`, so a new calculator's copy is checked without anyone adding it, and checks the 38
generated bond pages' regex. `payapps/.../iso-date.test.ts` covers the schema.

## For the next run

The same pattern (`Date.UTC(+m[1], ...)` on a typed date) appears in about 300 non-test files
under `ventures/`. Most are date math on dates already checked, but the input parsers in other bets
will have the same 1926 answer. The record holds it as an open defect; copy the sweep test into each
ranked bet's suite and add the year floor to its parser.
