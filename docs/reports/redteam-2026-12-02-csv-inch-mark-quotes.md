---
kind: note
date: 2026-12-02
---
# Red team 2026-12-02: an inch mark in a CSV cell swallowed the lines after it

**What happened.** The PayApps schedule-of-values import (`ventures/payapps/apps/payapps/src/shared/sov-import/csv.ts`)
read any `"` outside a quoted cell as the start of one. Construction files are full of inch marks, and
Excel writes `Install 2" conduit` unquoted when the cell has no comma. The quote then ran to the next
quote, possibly lines later:

```
Item,Description,Amount
1,Install 2" conduit,1000
2,Pull wire,500
3,4" CMU wall,700
```

imported as **one** line, "Install 2 conduit,1000 2,Pull wire,500 3,4 CMU wall", $700, `ok: true`, no
check failed and no warning. The contract was $2,200. The pay application built on it would bill
against the wrong schedule.

**Fixed, with a failing test first:**

- `sov-import/csv.ts`: a quote opens a quoted cell only at the start of a cell (leading spaces allowed,
  as before). The delimiter vote follows the same rule, so `Pipe 2" dia,...` no longer hides the commas
  after the mark. Tests in the new sibling `sov-import/csv.test.ts`.
- `job-cost.ts` `splitRow` (the job-cost paste): the same bug, one line at a time: `2" PVC, 10 ft` lost
  the mark. Test in `job-cost.test.ts`.
- `ventures/jobshop-quote/.../sheet/csv.ts` (bet #2, copied from PayApps on 2026-11-25): `1/2" dia`
  merged material rate rows. Test in the new `sheet/csv.test.ts`.
- `sov-import/xlsx.ts`: a ZIP directory entry or local header that would lie past the end of the file is
  now "damaged" instead of read as zeros (found while triaging an escaped mutant).

**The class.** 238 more files under `ventures/`, `platform/` and `research/` have the same one-line
opener, `else if (c === '"') q = true;`, mostly free single-purpose tools. `platform/ci/check_csv_midcell_quote.py`
now fails on any new file with it and on a baseline line whose file was fixed, so the list in
`platform/ci/csv_midcell_quote_baseline.txt` only shrinks. To fix one: change the condition to
`c === '"' && field.trim() === ""` (whatever the loop calls its cell buffer), add an inch-mark test,
delete the file's baseline line. `unwired_checks.py` runs the check on every PR.

**Testing gap noticed.** `redteam.py` picked the suite for `csv.ts` from the tests that import it
directly; `sov-import.test.ts` imports through `index.ts`, so its CSV tests never ran against csv.ts
mutants. Tests for a file belong in a sibling `<name>.test.ts` importing it by path.

Catch rate on the three files: 15 of 24 caught raw. 6 of the 9 escapes were equivalent, so `redteam.py tally` gives 83% before and 100% after.
