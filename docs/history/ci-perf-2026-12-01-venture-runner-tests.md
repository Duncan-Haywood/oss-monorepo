# Venture-runner unit tests: one test ran the whole repository's checks (2026-12-01)

Perf track, version 0. No agent-workable `perf:` backlog item. Checkout, the
largest share of the pool (59.5 of 165 job-minutes in
`ci_profile.py --runs 600`, 21:22 to 21:56Z), has already been tried and
written up as a dead end for Portfolio validate and ventures tests
(`ci-perf-2026-11-27-validate-media-sparse.md`). The ai-bookkeeper suite (bet
#7) is flat: 353 files, none over 3.1 s (`suite_file_times.py`). The bets'
front doors are light (`module-weight.mjs`: 10 kB gz for
pay-application-generator and pay-app-guides).

## Reading

`ventures tests` runs `python3 -m unittest test_run_venture_tests` as its
"Runner unit tests" step: median 13 s, 7 jobs in the window. Every venture
session runs the same step locally too, because
`run_workflow_locally.py --for-changes` selects `ventures-tests.yml` for any
`ventures/**` change. There it took **33 s**.

Per-test times (a small `unittest` result class that times each test):

| test | seconds |
|---|---:|
| `Selection.test_an_all_zero_base_means_every_venture` | 18.3 |
| next slowest (`test_a_hung_suite_is_killed_and_named`, a deliberate timeout) | 2.0 |
| the other 64 | 0.2 or less each, apart from four at 0.9 to 1.9 |

A cProfile of that one test: 12.4 s in `type_check` (the
`platform/pages/typecheck.mjs` run over every venture), 3.3 s in
`page_checks`, 3.6 s in two `inherited_keys.new_hits` scans of all 1,452
ventures. `main(["--since", "000…"])` counts a zero base as a named run.
Off Actions, a named run adds the type check, the page checks and biome, so
the unit test ran them over the whole tree. On Actions `ON_ACTIONS` skips
those three, which is why CI saw 13 s and a session saw 33 s. The test
asserted only that `since_slugs` was not called. The real checks' exit codes
were ignored, so they added nothing to it.

## Change

`platform/ci/test_run_venture_tests.py`: the test passes `--no-page-checks
--no-typecheck` (both existing flags) and stubs `inherited_keys.new_hits`.
Each of these has tests of its own in the same file
(`test_page_checks_*`, `test_a_named_local_run_type_checks_opted_in_files`,
`test_a_new_unguarded_object_map_lookup_fails_the_run`). The test now checks
more than before. For both a forty-zero base and an empty one, `main` returns
0, `has_tests` is asked about exactly the set of directories under
`ventures/`, and the inherited-key lint is given that same set. That is the
"means every venture" in the test's name, which it never checked before.

No production code changed.

## Verification

- The suite passes: 66 tests, OK.
- Mutation check. I changed `if args.since is not None and args.since.strip("0 "):` to
  `if args.since:` in `run_venture_tests.py`, so a zero base goes to
  `since_slugs`. The test fails, and passes again with the line restored.
- Timings, the whole module, wall clock, interleaved on this 4-core
  container:

| mode | before (s) | after (s) |
|---|---|---|
| local (a session, `--for-changes`) | 33.5, 33.1 | 15.6, 15.9 |
| `GITHUB_ACTIONS=true` (CI's path) | 14.4, 14.9, 14.5 | 13.5, 12.7, 12.8 |

So about 17.5 s comes off each local run in a venture session, and about 1.7 s
off each `ventures tests` job.

## Not changed (ranked, for the next run)

1. **`test_run_workflow_locally` (15 s, 290 tests).** The profile is flat: the
   top tests are 0.5 to 0.9 s each, and most of them are deliberate 0.5 s
   step budgets (`WorkflowBudget`). PR #19340 already took it from 22 s to 9 s.
   Shrinking those budgets would make the tests flaky.
2. **The two 2 s tests here** (`test_a_hung_suite_is_killed_and_named`,
   `test_node_test_runs_without_force_exit`). They wait on real timeouts by
   design.
3. **Checkout on Portfolio validate and ventures tests.** Two passes found no
   gain (`ci-perf-2026-11-27-validate-media-sparse.md`). The cost is the file
   count and the server's pack, not bytes.
