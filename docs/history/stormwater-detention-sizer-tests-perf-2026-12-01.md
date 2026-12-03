# stormwater-detention-sizer: sizing searches stop routing at the peak (2026-12-01)

Perf track. The slowest venture suite with no earlier perf pass
(`run_venture_tests.py --times 60`, taken 2026-11-28: 83.4 s, 0 write-ups).

## Reading

`python3 platform/ci/suite_file_times.py stormwater-detention-sizer`, one file
at a time on 4 cores:

| file | before | after |
|---|---:|---:|
| detention.test.mjs | 106.6 s | 20.8 s (one test more) |
| page.test.mjs | 3.2 s | 1.3 s |
| usage.test.mjs | 0.1 s | 0.1 s |

A single `analyze()` of the page's own example took 1,749 ms in Node
(unthrottled); a 200 x 100 ft basin 5,768 ms. That is the visitor's wait on
the page's Calculate button too, since the page runs the same module.

## Where the time went

`size()` finds the orifice by a 40-step bisection on the small storm's peak
outflow, then the weir by a 40-step bisection on the large storm's: about 83
full `route()` calls per analysis. Each route runs the storm (960 steps for
24 h at 1.5 min) and then the drain, until the outflow falls to 1/1000 of its
peak: 10,000 to 13,000 more steps for the larger basins. Every step solves for
the stage with an 80-iteration bisection. The searches only read `peakOut`.

## The change (`detention.mjs`)

1. **`route(..., { peakOnly: true })`** returns `{ peakOut }` one step after
   the inflow ends. From then on the step's right-hand side is
   `2 S0/dt - O0`, which the current stage already meets or exceeds, so the
   stage and the outflow can only fall: the peak is already known. The two
   search probes (`peak1`, `peak2`) use it; the final routes the page and the
   CSV show still run the full drain.
2. **The per-step bisection stops at its fixed point**: an iteration that
   leaves `lo` and `hi` unchanged means every later one would too.
   Byte-identical, and worth little alone (36.8 s to 34.5 s on the bench
   below).

## Verification

- Bench: `analyze()` on the example plus seven variants from the tests
  (basin sizes, a large-storm IDF, a suppressed weir, two entered
  allowables), SHA-256 of the eight JSON results:
  `37b37fd0ec3142527128d4d294dcbad57441399aa2bd602c57b091286ebcd82b`
  before and after; total 36,813 ms before, 4,250 ms after.
- New test `peakOnly routing returns the full route's peak outflow exactly`:
  24 cases (two basins, IDF and NRCS Type II storms, a 0.6 in and a 14 in
  orifice, orifice only and two weirs, contracted and suppressed) assert
  `assert.equal` on the peak against the full route.
- The whole suite passes (44 tests across the three files).

## Not changed, ranked for the next run

1. The final full routes still drain to 1/1000 of peak: 10k+ steps whose
   stage and outflow series the page charts and the CSV exports. Cutting them
   changes output, so it is a product decision, not a perf one.
2. The weir-head test (5 s) and the small-orifice test (2.8 s) run
   `analyze()` 6 and 4 times; now about 0.5 s each, which is the floor
   without changing the routing.
3. The 80-iteration stage bisection could be warm-started from the last
   stage, but a different bracket can land on a neighbouring float, so it is
   not byte-identical.
