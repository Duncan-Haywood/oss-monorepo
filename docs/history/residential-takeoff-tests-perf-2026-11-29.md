# Residential takeoff: roof sheathing skips the cutting-stock LP when a bound proves first fit (2026-11-29)

Perf track, version 0, item 3 ("the slowest local step an agent session
waits on"). The perf backlog had no agent-workable item (P063, P064, P086
are owner rows). `run_venture_tests.py --times 15` ranked
`residential-takeoff` (bet #6, residential framing/roofing/siding takeoff)
eighth at 61.8 s with no perf write-up. Claimed as
`claim/residential-takeoff/residential-takeoff-tests-perf`.

## Reading (before, `39e4ee0ed`)

`suite_file_times.py residential-takeoff`: 168 files, 77.2 s summed,
one at a time. The top two were the roof sheathing files:
`outlinesheathing.test.mjs` 6.5 s, `outlinesheathing-angled.test.mjs`
6.3 s; then `engine.test.mjs` 5.0 s, `cli-sweep.test.mjs` 4.8 s.

`node --cpu-prof outlinesheathing.test.mjs` (the file run as a script, so
the profile is the test's own process), self time summed per function, 6.9 s
total: `boundedKnapsackMulti` 1,383 ms, `planeSection` 591, `frame` 539,
GC 510, `pack` 359, `lpDualSettle` 192, `optimizeStock` 131,
`lpStart` 127, `columnGeneration` 117. So about 2.2 s is the cutting-stock
column generation in `engine.mjs`, and every call came from one line:
`sheatheOnce`'s `pack` counts how many 8 ft strips each course width's pieces
cut from, `optimizeStock(...).bars.length`, and nothing else of the result is
read.

Counting those calls (temporary instrumentation): 19,518 in
`outlinesheathing.test.mjs` with 7,025 distinct ordered inputs; 25,008 and
3,082 in the angled file. `pack` lays each roof four ways and again per hip
start weighed, so the same cut list recurs, and engine's own memo
(`solveStockMemo`) keeps only 128 answers.

## The change

1. **`boardCount(lengths, boardLength, kerf)` in `engine.mjs`.** For one
   board length at one price, the count `optimizeStock` returns is never more
   than first fit decreasing's (it keeps the cheaper of FFD and the column
   generation cover, and the exact search only runs to beat both) and never
   less than the optimum. So when FFD meets a valid lower bound, FFD's count
   *is* the answer and the LP is skipped. Two bounds: ceil(sum(piece + kerf) /
   (board + kerf)), and Martello and Toth's L2. On the sheathing tests' 7,088
   distinct cut lists, the first bound proves 4,467 (63%) and L2 2,314 of the
   remaining 2,621, so 95% skip the LP. Otherwise (or when a piece is too
   long, so the original error message is thrown) it calls `optimizeStock`.
2. **`stripCount` in `outlinesheathing.mjs`**: the count memoised on the
   ordered lengths (4,096 entries, then cleared). Only the integer is kept.

The cache alone, measured first, saved almost nothing (the repeats were the
cheap solves; misses held the time): 6.67 → 6.49 s median on the first file.
Measured against the cache without the bounds, the bounds are what pays;
measured against the bounds without the cache, the cache adds 0.2 to 0.3 s per
file.

## Verification (same answers)

- Every cut list the suite produces, through a temporary build of `stripCount`
  that also ran the full `optimizeStock` and compared: 12,207 calls across
  the eight test files that reach it (both sheathing files, the angled
  offcut bench, `hipframe`, `hipframe-angled`, `skeleton`, `materiallist`,
  `ventilation`), **0 mismatches**. The same check on the cache's 45,093
  hits: 0 mismatches.
- L2 never exceeded the solved count on those inputs (it would if it were
  wrong).
- New `boardcount.test.mjs` pins it: 600 seeded random cut lists over three
  board lengths and three kerfs, mixing sixteenths and odd fractions, against
  `optimizeStock`'s count; plus empty, exact-fit and too-long cases (the
  message is still optimizeStock's).
- `run_venture_tests.py residential-takeoff`: 1,438 tests pass (two
  skipped, as before), `@ts-check` typecheck ok.

## After (same method, interleaved old/new, three runs each, medians)

| file | before | after |
|---|---:|---:|
| `outlinesheathing.test.mjs` | 6.45 s | 4.94 s (later run with the cache: 4.72 s) |
| `outlinesheathing-angled.test.mjs` | 5.88 s | 4.41 s (with the cache: 3.96 s) |
| `angled-offcut-bench.test.mjs` | 1.88 s | 1.34 s |

`node --test <file>` wall time, measured with `date +%s.%N` around it in
this container. CPU profile of the first file: 7.15 s → 6.17 s after the
first bound alone. The whole suite's wall time under
`run_venture_tests.py` (four files at a time) did not move: 29.5 s before,
29.1 s after, both runs back to back. These two files are not its long pole
when files run in parallel. The saving is CPU (about 3.5 s summed over three
files), which is what four parallel jobs share.

What a customer waits on barely changes: one `sheatheOutlineRoof` call on the
bay house and on an L, fresh process, 8 to 41 ms before and 6 to 36 ms after,
noisy, the same sheet counts (47, 74). The page was never slow here; the tests
and sweeps make thousands of calls.

## Not changed, ranked for the next run

1. `planeSection` and `frame` in `outlinesheathing.mjs` (590 + 560 ms self
   in the first file after this change). #19996 already made `planeSection`
   3.7x faster; what's left is the number of calls from `pack`'s repeated
   layouts. Caching a plane's sections across the four `pack` variants
   could work if the inputs really are the same.
2. `engine.test.mjs` (5.0 s) and `cli-sweep.test.mjs` (4.8 s): unprofiled.
3. The other `optimizeStock` callers (`floor.mjs`, `deck.mjs`,
   `materiallist.mjs`) price several stock lengths, so `boardCount`'s
   one-board shortcut does not apply as written; a cost bound for several
   boards would be a different proof.
4. GC (~500 ms): the per-call arrays in `pack`.
