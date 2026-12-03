# stormwater-detention-sizer: the rating works out its constants once, and the bisection skips the outflow it can't need (2026-12-03)

Perf track, second pass on this suite. The first pass
([`stormwater-detention-sizer-tests-perf-2026-12-01.md`](stormwater-detention-sizer-tests-perf-2026-12-01.md),
renamed in this PR from `stormwater-detention-tests-perf-...` so that
`suite_file_times.py` and `run_venture_tests.py --times` find it: they match
`<slug>-tests-perf-<date>`, and the old name read as "0 perf write-ups")
cut the sizing searches' routes off at the peak. Its "not changed" list said
`analyze()` was about at its floor "without changing the routing". A profile
showed that floor was in the outlet rating, not the routing.

## Reading

`ci_profile.py --runs 600 --steps 25`: `node --test in each touched venture`
is the pool's largest agent-changeable step (39.4 job-min in 2 h).
`run_venture_tests.py --times 15` puts this suite sixth (83.4 s under
contention, timings from 2026-11-28), and it is a construction tool.

Same container, `node --cpu-prof` over 5 `analyze(sampleInput())` calls
(about 1.9 s), self time by function:

| function | before | after change 1 | after both |
|---|---:|---:|---:|
| `orificeFlow` + `weirFlow`, then the rating closure | 1,012 ms | 968 ms | 533 ms |
| `route` (the bisection loop, storage inlined) | 666 ms | 458 ms | 547 ms |
| GC | 152 ms | 21 ms | 29 ms |

(Sampled self time; the profiler's attribution between `route` and inlined
callees shifts from run to run, so the timings below are the numbers to trust.)

`orificeFlow` built a closure (`full`) and recomputed the area on every
call, and `outletFlow` re-read the outlet object's defaults and compared the
weir type string. About 83 routes per sizing times about 1,000 steps times
about 55 bisection iterations is several million rating calls per Calculate.

## The changes (`detention.mjs`)

1. **`outletRating(outlet)`** returns `h => outletFlow(h, outlet)` with
   everything that does not depend on `h` worked out once: `cd * area`,
   `d / 2`, the flow at the crown, `0.1 * contractions`, `L / 2`. The
   operations and their order are the same as before, so the doubles are
   too. `size()` routes with it. `outletFlow` stays as the public, readable
   version, and a new test pins the two together with `Object.is` over six
   outlets and about 900 stages (across the crown, the crest, zero and
   negative stages).
2. **The stage bisection skips the outflow when it can't change the answer.**
   Each test was `2 S(x)/dt + O(x) - rhs < 0`. The outflow is never negative,
   so once `a = 2 S(x)/dt` alone is `>= rhs`, the rounded `a + O` is `>= a`
   (round-to-nearest is monotone) and `(a + O) - rhs >= 0`: the test is
   false whatever O is. Storage is a cubic polynomial; the outflow is a square
   root and a power. Most mids in the upper half of each bracket now cost
   only the polynomial. This is not the warm-started bracket the first pass
   rejected: the brackets and mids are the same as before, so nothing moves
   to a neighbouring float.

## Verification: same answers

`JSON.stringify(analyze(x))` plus `reportCsv(analyze(x))` for 7 inputs (the
example; a 200 x 100 ft basin; a suppressed weir; a 40 x 20 ft basin at 2:1;
CN 55 to 95; NRCS Type II and III storms; a 0.5 cfs small allowable): 4.2 MB
of output, `cmp` identical before and after. The suite's existing test that
pins the peak-only route against the full route still passes, and so does
the rest of it (45 tests).

## After

`analyze()`, old module from `origin/main` against the new one, interleaved,
median of 7, same container:

| input | before | after |
|---|---:|---:|
| the page's example | 345 ms | 170 ms |
| 200 x 100 ft basin | 596 ms | 314 ms |
| NRCS Type II / III storms | 427 ms | 212 ms |

That is also the visitor's wait on the page's Calculate button, since the page
runs this module.

`python3 platform/ci/suite_file_times.py stormwater-detention-sizer`, one
file at a time on 4 cores:

| file | before | after |
|---|---:|---:|
| detention.test.mjs | 18.1 s | 10.7 s (one test more) |
| page.test.mjs | 0.9 s | 0.6 s |
| usage.test.mjs | 0.1 s | 0.1 s |
| total | 19.1 s | 11.4 s |

## Not changed, ranked for the next run

1. The rating is now mostly `Math.sqrt` and `** 1.5`. Writing `x ** 1.5` as
   `x * Math.sqrt(x)` is faster but can differ in the last bit, so it changes
   output. Fine as a product decision, not as a byte-identical perf change.
2. The 80-iteration stage bisection still runs to float collapse (about 55
   iterations). A secant or Newton step would take a handful but lands on
   different floats (the first pass's item 3 again).
3. The final full routes still drain to 1/1000 of peak (the first pass's
   item 1): output the page charts and the CSV exports.
4. The weir-head and small-orifice tests run `analyze()` 6 and 4 times; now
   about 2.4 s and 1.4 s. They are the suite's two slowest; folding their
   cases onto shared analyses would change what each test isolates.
