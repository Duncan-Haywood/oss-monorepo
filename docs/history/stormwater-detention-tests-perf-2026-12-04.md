# stormwater-detention-sizer: the stage bisection skips the outlet where storage decides (2026-12-04)

Perf track, second pass on this venture (first:
[`stormwater-detention-tests-perf-2026-12-01.md`](stormwater-detention-tests-perf-2026-12-01.md),
which made the sizing searches stop at the end of the storm). The suite was
still the slowest one with fewer than two perf passes in
`run_venture_tests.py --times 20`, and every `analyze()` is also the wait
after a visitor's Calculate click: the page runs the same module.

## Reading

- `node --test detention.test.mjs`, three runs: 16.98 s, 16.89 s, 16.30 s.
- `analyze(sampleInput())`, median of 9, interleaved old/new module in one
  Node process: **338 ms**.
- `node --cpu-prof` over 6 analyses, self time summed per function:
  `orificeFlow` 1,012 ms, `route` 731 ms, `weirFlow` 141 ms, GC 99 ms. Swapping
  `(h/d) ** 1.5` for `r * Math.sqrt(r)` alone halved `analyze()` (320 to
  182 ms), so the cost is the `pow` and `sqrt` in the outlet rating, called
  about 55 times per routing step (the stage bisection) on ~83,000 search
  steps per analysis. That swap is **not** byte-identical: it differs in the
  last bit on 27.6% of 10^7 random inputs, so it was not taken.

## The change (`detention.mjs`)

1. **Skip `outflow(x)` where the sign is already known.** The bisection only
   asks whether `f(x) = (2 S(x))/dt + O(x) - rhs` is below zero. When
   `a = (2 S(x))/dt` is already `>= rhs`, then `a + O(x) >= a` for any
   `O(x) >= 0` (float addition is monotone) and `(a + O) - rhs >= 0`, so the
   branch is the one the old code took. NaN anywhere also takes the same
   branch as before (both comparisons are false). So the costly outlet call
   now runs only where storage alone falls short.
2. **`route(..., { peakOnly: true, stopAbove: target })`** returns once the
   running peak is *strictly* above `target`. `bisectIncreasing` compares
   the peak with the target by `<` and `<=`; a running maximum already above
   the target makes both false, exactly as the full peak would. The returned
   value is then only a lower bound, so `orificeOnly`, which the "orifice
   alone lets out more" finding prints, still routes without `stopAbove`.

## Verification

- Equivalence harness (scratch, not committed): old module vs new,
  `JSON.stringify(analyze(r))` compared as strings on randomized designs
  (area, CNs, Tc, time step 0.5 to 6 min, 6/12/24 h, IDF and NRCS I/IA/II/III
  storms, entered allowables, no large storm, basins 10 to 410 ft, side
  slopes 0 to 4, both weir types, three orifice coefficients). Seed 1: 150
  of 150 identical; seed 7: 250 of 250 identical (9 of the 400 were input
  errors, identical too). Total time on those: 130.96 s before, 70.75 s
  after (1.85x).
- New test `routing skips outflow(x) where storage alone settles the sign`:
  `assert.deepEqual` of the full `route()` result (every stage and outflow)
  against the pre-change routing, kept verbatim in the test file, on 18
  cases (three basins, IDF and Type II storms, three outlets).
- New test `stopAbove: a peak at or under the target is exact, one over it
  stays over`, including a target 1e-12 under the peak and one equal to it.
- The suite passes (46 tests across the three files).

## After

- `node --test detention.test.mjs`: 9.59 s, 9.27 s, 9.96 s (two tests more),
  from ~16.7 s.
- `analyze(sampleInput())`: **143 ms** from 338 ms (2.4x), same process,
  interleaved.

## Not changed, ranked for the next run

1. A cheap sign filter for the other side: evaluate the rating with
   `r * Math.sqrt(r)` and fall back to the exact `**` only when `f` is within
   a few ulps of zero. Exact in principle, but needs a written error bound for
   the whole expression; perhaps another 1.5x.
2. Warm-starting the stage bisection from the last step (from the 2026-12-01
   list): still not byte-identical.
3. The final full routes still drain to 1/1000 of peak; product decision.
