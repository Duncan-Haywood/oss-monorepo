---
kind: note
date: 2026-12-04
---
# Red team 2026-12-04: campaigns missed suites behind a barrel

For the next red-team run, and for anyone reading catch rates in `promptctl.py measure`.

## What happened

A campaign on payapps `src/shared/sov-import/schedule.ts` (the schedule-of-values importer, bet #1)
ran three test files and scored 2 of 8 (25%). The suite that guards it most, `sov-import.test.ts`,
never ran. That suite imports `from "."`, and `sov-import/index.ts` re-exports `schedule.ts`.
`redteam.py`'s `vitest_guards` only matched specifiers that resolve straight to the target, and its
specifier pattern did not match a bare `"."` at all.

With barrels followed, ten suites reach `schedule.ts`. A fresh campaign scored 5 of 8 (62%), and one
of the first campaign's six "escaped" mutants (the decimal-comma column list, line 344) turns out to
be caught by the existing decimal-comma tests.

## The fix (`prompts/redteam.py`)

- `SPECIFIER` also matches `"."` and `".."`.
- Every non-test `.ts`/`.tsx` under the app's `src/` with an `export ... from` re-export is followed
  to a fixed point: a module that re-exports a wanted module is wanted too, and an `index.ts` also
  stands for its directory (`from "./sov-import"`, `from "@shared/sov-import"`).
- A plain `import` in a barrel is not followed, so a file's suite does not grow to everything that
  happens to use it.
- Test: `prompts/test_redteam.py`, `test_vitest_suite_through_a_barrel_guards_the_file`.

Campaign records before this date on files behind an `index.ts` (payapps `sov-import/`, `pdf/`,
and other vitest apps' barrels) may show escapes that the full suite catches. `rerun` on such a
record now uses the full suite.

## Guards added in payapps

Fourteen escaped mutants across `schedule.ts`, `job-cost-qbo.ts` and `worker/services/export/model.ts`
now fail a test. These cover: a three-letter column-letter row, a header glued across a letter row,
exactly `MAX_IMPORT_LINES` lines, three-digit US months, a bare `1` as 1% retainage, the one-sheet
workbook error, a $0.00 card line, class versus customer QuickBooks links, `fmtAmount(0)`, `fmtPct`,
and digits 2 to 9 in export file names (the fixture's `P-101` held only 0 and 1). Two mutants are
equivalent; the run record gives the reasons.
