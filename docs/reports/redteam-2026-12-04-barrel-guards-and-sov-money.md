---
kind: note
date: 2026-12-04
---
# Red team 2026-12-04: barrel imports hid suites; two money-reading defects in the SOV import

Target: `ventures/payapps/apps/payapps/src/shared/sov-import/schedule.ts` (bet #1, the
reader behind "import your schedule of values"). Run record:
`prompts/runs/2026-12-04-session_01EhTJVQ2NZ1u8QdhVx6Z2Mk.json`.

## What the campaign got wrong, and why

8 mutants, 3 caught (38%). Three of the five "escapes" were false: `sov-import.test.ts`
imports `from "."`, and `index.ts` re-exports `findSov` from `./schedule`. `vitest_guards` in
`prompts/redteam.py` only matched specifiers starting `./`, `../` or `@`, and did not follow
re-exports, so that suite never ran.

Fix: `vitest_guards` now matches bare `.`/`..`, maps a directory specifier to its `index`, and
widens the target set through re-exports (`export {...} from`, `export * from`) until it stops
growing. A module that only *imports* the target does not widen it. Test:
`prompts/test_redteam.py`, `test_vitest_suite_reaching_the_file_through_a_barrel_guards_it`.

How many targets this touches, measured old vs new over every non-test `src/**/*.ts`:

| app | files | gained suites | had none before |
|---|---|---|---|
| payapps | 344 | 11 | 0 |
| cmmc | 157 | 15 | 4 |
| jobshop-quote | 202 | 7 | 5 |
| seller-books | 148 | 3 | 2 |
| jobshop-site, payapps-site | 93 | 0 | 0 |

Earlier catch rates on those 36 files may be too low for the same reason. Check that before
treating an old `gap` triage there as a real hole.

## Real defects (fixed, with tests first)

1. `readMoney("$ (1,234.50)")` returned an error. That is how Excel's Accounting format shows a
   negative, so a deduct line in a CSV saved as displayed failed the import. The currency mark
   now comes off before the parentheses are read.
2. `readMoney("1.005")` returned $1.00 and `"2.675"` $2.67, because `1.005 * 100` is
   100.4999... in binary. Excel's `ROUND` gives $1.01 and $2.68. Rounding now goes half up from
   the printed digits.

Both were also in the free front door's reader, `ventures/pay-application-generator/sheet.mjs`
(`money()`), and are fixed there with a test in `sheet.test.mjs`.

The two remaining escapes became tests: a sheet with Item/Description and no money column has
no header, and a bare `-` or `–` reads as $0.00. With those added, the catch rate after the fix
is 8/8.

## Not done, on purpose

There are 93 `Math.round(Number(x) * 100)` sites in `ventures/` and `platform/`. I checked six
in the paid apps, and all of them limit input to two decimals first, where the result is exact.
The bug needs three or more decimals, so a lint would mostly raise false positives. A future
run should check a site only if its input regex allows `\d+` decimals.
