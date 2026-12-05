---
kind: note
date: 2026-12-05
---
# Red team, payapps hours inputs (2026-12-05)

**What broke.** Three fields on the Illinois certified transcript of payroll
(`src/client/components/il-ctp-section.tsx`: double-time hours, other-project
hours per day, other-project overtime) rendered `formatHours(stored)` as the
input's value and stored `parseHours(text) ?? 0` on each keystroke. Typing
`7.` parses to 700, re-renders as `7`, and the next key gives `75`: "7.5"
was saved as 75 hours on a sworn payroll form. `.5` and `0.5` were saved as 0.

**Fix.** Those fields use `HoursCell` (it keeps the typed text and only reports
a number that parses); it gained `max` (week totals go above 24) and
`className`. `parseHours` in `src/shared/hours.ts` and in
`src/shared/payroll-report.ts` (payroll CSV import) now read a leading point
(`.5` = 50 hundredths); a lone `.` is still refused.

**Guard for the class.** `test/unit/hours-cell.test.tsx` types into a
`HoursCell` key by key, and fails if any `src/client/**/*.tsx` sets an input's
`value={...formatHours(...)}`. On `main` before the fix it listed the three
lines above.

**Mutation campaigns** (8 mutants each): `change-order-budget.ts` 4/8 caught
(all four were the exact-$0 boundary; new tests catch them), `hours.ts` 7/8
(the escape is equivalent for integer hundredths), `sov-import/csv.ts` 7/8
(dead `??` fallback, equivalent).

**For the next run.** The same "controlled input re-formats a parsed number"
shape could exist for money fields. A grep for `value={...formatCents(` in
`src/client` found none on 2026-12-05 (`MoneyInput` is used); other ventures
were not checked.
