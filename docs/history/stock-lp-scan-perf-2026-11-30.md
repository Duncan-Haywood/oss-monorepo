# Stock-cutting LP, 2026-11-30: scans stop at the columns in use, row norms cached

Perf track. The lumber optimiser behind the residential takeoff (bet #6,
`ventures/residential-takeoff/apps/wall-framing-takeoff`) and its free front door
(`ventures/wall-framing-takeoff`) spent most of a whole-house order inside the
dual simplex that warms each column-generation round. This pass makes that LP
cheaper with byte-identical answers: a whole-house order (950 pieces, 190
lengths, 7 board lengths) is **17.7% faster**, from about 1.47 s to 1.21 s, on
the page as well as in tests.

## Reading

- `promptctl.py backlog --title perf:`: none agent-workable.
- `ci_profile.py --runs 600 --top 25`: the largest consumers (Security gate, CI
  policy, Conflict markers, Portfolio Pages) are `priv-*` workflows, owner-owned
  under CODEOWNERS.
- `run_venture_tests.py --times 15`, then `suite_file_times.py` on two bet suites:
  - ai-bookkeeper: 118 s summed over 352 files, the slowest 3.7 s. It is flat and
    bound by per-file startup, so there is no target.
  - wall-framing-takeoff: 100 s summed over 175 files. `engine.test.mjs` is the
    slowest at 8.2 s, and its slowest test is the whole-house order (1.4 s).
- `node --cpu-prof` of four seeded whole-house orders (the test's seed plus
  three more): of about 5.9 s self time, `lpDualSettle` took 3.6 s (with
  `lpPivot` inlined into it) and `boundedKnapsackMulti` 1.7 s. By line ticks,
  the pivot's row update took 1,375 and the dual steepest-edge row-norm loop 690.

## Change (`engine.mjs`, LP helpers only; same edit in all three copies)

1. **Scans stop at `n + m`.** `lpStart` sizes the tableau for `spare` future
   rows: 4n + 200 slack columns, or 960 on a whole house. Until those rows are
   added, the columns are zero in every row and in `z`. Pivots only enter
   columns that have a nonzero entry, and `lpAddRow` puts each new slack at
   `n + m` before `m` grows. So the nonzero scan in `lpPivot`, the row
   reduction in `lpAddRow` and the norm and ratio scans in `lpDualSettle` now
   read columns `0 .. n+m-1` and then the right-hand side `W-1`. Before, they
   read every column up to `W-1`. The skipped entries were zeros that every
   loop already ignored.
2. **Norm only for a row that can win.** The score is `v² / nn` with `nn ≥ 1`,
   so it is at most `v²` (IEEE division by a value ≥ 1 never rounds up past the
   dividend). A row whose `v²` does not beat the best score so far is skipped
   before its norm is summed.
3. **Norm cached per row.** `lp.norm[r]` holds `1 + |row r|²` while
   `lp.fresh[r]` is set. A pivot clears the flag on the pivot row and on every
   row it changes (`f !== 0`), and `lpAddRow` clears it on the new row. A row a
   pivot leaves alone keeps its bits, and the sum runs the same additions in the
   same order (a newly used slack column is zero in old rows), so the cached
   value is the same number.

Files:

- `ventures/wall-framing-takeoff/engine.mjs` (source)
- `ventures/residential-takeoff/apps/wall-framing-takeoff/engine.mjs`: the bet's
  copy. Its LP functions were identical, so the same diff applied with `patch`.
- `ventures/open-house-plans/wft-engine.mjs`: re-vendored with
  `node vendor-framing.mjs`.

## Verification

- **Same answers.** SHA-256 of `JSON.stringify` of the four whole-house results
  is `a4a454e1…` before and after, from both the source and the residential copy.
  A 400-case fuzz compared main's engine with the new one: random orders of 1 to
  120 lengths, random board subsets, both price styles, plus random
  `simplexMaxLE` LPs. Every `optimizeStock` and `simplexMaxLE` output was
  byte-identical.
- **Tests.** `run_venture_tests.py wall-framing-takeoff open-house-plans
  residential-takeoff` passed: 1,451, 43 and 1,600 tests, 0 failed (the open-house
  vendor check included).
- **Timing.** Ten interleaved rounds, main's `engine.mjs` copied aside against
  the new one, four whole-house orders per round, summed ms:

  | | sorted runs (ms) | median |
  |---|---|---:|
  | before | 5478 5589 5703 5796 5804 5986 6101 6162 6224 6227 | 5895 |
  | after | 4450 4724 4784 4786 4822 4878 4930 5016 5154 5668 | 4850 |

  The fuzz's mixed small orders gain less (2,567 to 2,396 ms, 7%), because small
  LPs have little spare width.

## Not changed (ranked for the next run)

1. **`lpPivot`'s row update** (about half of what remains). It is a dense
   tableau, so a revised simplex with an LU-factored basis would touch far less,
   but the floating-point path would differ and answers could move by a pivot.
   That makes it a behaviour change to pin with tests, not an exact speed-up.
2. **`boundedKnapsackMulti`** (about 1.6 s of four orders). The inner `c` loop
   already runs over the gcd-shrunk table. Skipping chunks whose value cannot
   improve any cell would need a bound per chunk. Not tried.
3. **`exactStock`** dominates the sheathing sweeps in `engine.test.mjs`
   (1.5 s self time there), after the 2026-11-19 twin-pattern pass. Untouched.
4. ai-bookkeeper's suite is flat (startup-bound). A shared-process runner is the
   only lever, and it would weaken per-file isolation.
