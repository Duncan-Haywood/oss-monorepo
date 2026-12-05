# Local workflow-runner tests: one test ran the real page checks; sweeps ran seven of them twice (2026-11-29)

Perf track. Picks up the workflow-runner suite that
[`ci-perf-2026-11-26-workflow-runner-test-waits.md`](ci-perf-2026-11-26-workflow-runner-test-waits.md)
left at 273 tests in 9 s.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 300 --top 15`, 2026-11-29
10:54 to 11:19 UTC): 293 jobs, 297.5 job-minutes, 116.9 of them checkout.
The top three workflows (Portfolio Pages, CodeQL, Security gate) and the two
checkout-heavy ones (CI policy, Conflict markers) are `priv-*` files.
Conflict markers already takes a sparse, blob-less checkout (P048). Outside
`priv-*`, Portfolio validate had the highest median job time (208 s), and its
heaviest step was "Local workflow-runner unit tests": 4.8 job-minutes over 10
jobs, about 29 s a job. On 11-26 it took 17 s.

A per-test timer (a `TextTestResult` subclass that records
`perf_counter()` around each test) over `test_run_workflow_locally`, run from
`platform/ci`: **92.9 s summed, 75.9 s of it in one test**,
`DeferredPageChecks.test_the_sweep_calls_it_only_when_portfolio_pages_is_deferred`.
The next slowest took 1.0 s.

Why: two PRs on 2026-11-28 added the same feature from two sessions.
PR #20119 added `page_checks()`, which runs every `platform/pages` test except
the two whole-site builds (~1 min) when a sweep defers
`priv-portfolio-pages.yml`. PR #20125 added `deferred_page_checks()`, which
runs `run_venture_tests.py`'s seven `PAGE_CHECKS` files for a diff that ships
`.html`/`.css`. Each PR's test stubbed its own function. PR #20125's sweep test
did not stub `page_checks()`, so every run of the suite ran the real page
checks (~150 test files). It also showed a real cost: `PAGE_CHECKS` is a strict
subset of what `page_checks()` runs, so a deferred sweep on a page diff ran
those seven files twice (3.1 s here: `node --test` on the seven, 37 tests).

## Change

- `run_workflow_locally.py`, `run_for_changes`: when `page_checks()` gives a
  verdict (0 or 1), the narrow `deferred_page_checks()` slice is skipped. It
  still runs when the wide run did not (`--no-page-checks`, or a timeout
  returning `NO_VERDICT`). The exit code is the same in every case: a failure
  in a `PAGE_CHECKS` file fails the wide run, which already sets `rc = 1`.
- `test_run_workflow_locally.py`, `DeferredPageChecks`: one `_sweep` helper
  stubs both functions. The old test keeps its two cases (page diff: called;
  build diff: not called) under `--no-page-checks`. A new test pins the skip
  (wide verdict 0 or 1: not called, exit code `NO_VERDICT` or 1; wide
  `NO_VERDICT`: called, exit 1). Another pins the premise: no `PAGE_CHECKS`
  file is in `PAGE_CHECK_SKIP`.

## Verification

- Before (main's copy, `git stash`): `Ran 287 tests in 55.163s` and
  `56.079s`, OK. After: `13.161s`, `13.075s`, `14.390s`, 289 tests, OK.
  That is 76% less, same 4-core container, nothing else running. On CI that
  should take the step from ~29 s to under 10 s a Portfolio validate job.
- Mutant: dropping `and not covered` from the new condition fails
  `test_the_wide_page_checks_cover_it` (1 failure); restored with `cp`.
- No test dropped or weakened. Both sweep assertions from PR #20125 are kept.

## Not changed, ranked for the next run

1. The `priv-*` workflows (Portfolio Pages 54.5 job-min in the window,
   CodeQL 46.4, Security gate 42.9 with 63% checkout, CI policy 88% checkout).
   Owner rows (P063, P064, P086).
2. The two page-check functions overlap. `deferred_page_checks()` now runs
   only under `--no-page-checks` or after a timeout. Folding it into
   `page_checks(files=PAGE_CHECKS)` would leave one code path. That is a
   cleanup, not a speed-up.
3. What is left of the suite (~13 s) is real `git` and `bash` subprocesses,
   as the 11-26 pass found.
4. The paid residential-takeoff page (`ventures/residential-takeoff/apps/wall-framing-takeoff`)
   was forked on 11-24, before the free page's 11-25 module split, and weighs
   120 kB gz over 22 files. PR #20374 (open) ports the split.
