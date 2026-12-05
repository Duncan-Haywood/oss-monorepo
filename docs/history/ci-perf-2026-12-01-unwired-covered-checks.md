# CI perf 2026-12-01: 13 more unwired checks covered by their own tree tests (100 s -> 89 s)

Perf track, `perf/0`. Target picked from a fresh runner-pool reading.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 15`, 2026-12-01
21:09Z to 21:34Z): 263 jobs, 255.9 job-minutes. The largest consumer an agent
may change was `ventures tests`, 54.0 min over 11 jobs, 38.4 min of it in the
step "node --test in each touched venture".

The log of one of its jobs (run 46747927337, a PR touching 13 ventures) shows
where that step goes. The 13 venture suites finished in 45 s (21:31:25 to
21:32:10). The step ended three minutes later (21:35:10), on the line
"341/344 unwired tree checks and tests pass": the unwired pool
(`unwired_checks.run_everything`) is what sets the step's length, as it was in
the 2026-11-30 pass (`ci-perf-2026-11-30-unwired-hermetic-probes.md`).

Locally (4 cores, Python 3.12 with pytest and PyYAML, as the workflow
installs them; every item timed by wrapping `run_suite`, `run_node_suite` and
`main_health.run`): 344 items, 124.8 s wall, 735 s serial. Behind the two
known big suites (`test_roadmap_claim.py`, `test_check_hidden_unicode.py`)
the list is long and flat: 13 s, 13 s, 12 s, ... most of them `check_*.py`
scripts that scan the tree.

## What was paid twice

`COVERED_BY_TREE_TEST` (2026-11-26, `ci-perf-2026-11-26-unwired-tree-scan-once.md`)
lets a check skip its own run when its test suite, in the same pool, already
ran the check on the whole tree and came back green. It listed 21 checks. A
sweep of the unwired checks with a `test_check_*.py` beside them found 13 more
whose suites already scan the tree:

- **Five already call the check's entry point**, the form the map's pin
  (`test_unwired_checks.TREE_ASSERT`) accepts or nearly accepts:
  `check_pending_purge` (`main([]) == 0`), `check_next_page_host` and
  `check_flag_words` (`main() == 0`, main takes no argument list),
  `check_constant_time_compare` (runs the script by name with no arguments)
  and `check_hidden_unicode` (`code = guard.main([])`, then
  `assertEqual(code, 0, ...)`). The pin gained the last two forms.
- **Eight asserted `findings() == []`** (or `scan(...)`, `offenders(ROOT)`,
  `compare(scan, baseline)`), the function `main` calls before printing and
  returning 1 on any hit. Each tree test now asserts `main([]) == 0`
  (`main()` for `check_stripe_zero_decimal`, whose main takes none), with a
  comment saying why: `check_calendar_dates`, `check_cli_entry`,
  `check_dockerfile_escape`, `check_dockerfile_heredoc`,
  `check_map_callback_args`, `check_money_comma`,
  `check_stripe_zero_decimal`, `check_year_floor`. I read each `main`: it
  returns non-zero exactly when the old assertion's list was non-empty, over
  the same roots; the two Dockerfile checks also return 2 on a scan of
  nothing, so their tests are now slightly stricter. A failure still prints
  every finding (main prints them before returning).

Left out on purpose: `check_main_guard_last` (its tree test also fails on a
stale `KNOWN` entry, stricter than `main`, and does not call `main`),
`check_csv_formula_guard` (its `main` checks weak and misshapen guards that
one test does not), `check_third_party` (its suite is wired, so it is not in
the pool), and the checks whose tests only build fixtures.

The map's contract holds for all 13: each check prints the same output and
exit code run from the root (as the pool runs it) and from `platform/ci`
(where its suite runs), checked with a diff of both runs. A covered check
still runs alone whenever its suite is red, skipped or timed out
(`covered_or_run`, unchanged).

One more, smaller: `ClaimRaceTest` (test_roadmap_claim.py) now points
`roadmap_claim.TASKS_YAML` at a missing file, so `--bets` listings no longer
parse the live 56 kB `portfolio/work/tasks.yaml` and print its open tasks into
the test output. This was item 2 on the 2026-11-30 "not changed" list. It is a
hermeticity fix more than a speed-up: 20.4 s -> 19.8 s for the suite
(unittest, twice each, interleaved), less than the 4 s a cProfile run had
suggested, since the profiler inflates PyYAML's pure-Python loader.

## Verification

- `python3 -m unittest` over `test_unwired_checks`, the 13 checks' suites and
  `test_roadmap_claim`: 222 tests, OK (Python 3.12).
- The whole unwired pass, every item timed, four runs interleaved on the same
  container (before = the change reversed with `git apply -R`):

| run | wall | serial sum | items | red |
|---|---:|---:|---:|---:|
| before 1 / 2 | 102.1 / 97.7 s | 606.6 / 576.6 s | 344 | 0 |
| after 1 / 2 | 92.7 / 84.9 s | 547.7 / 504.6 s | 344 | 0 |

Mean wall 99.9 s -> 88.8 s (-11%), serial 591.6 s -> 526.2 s (-11%), the same
344 results with none red (a covered check still reports, as "covered by
test_check_X.py"). On the runner, where the same pass took about 225 s, the
saving should scale with it; read it from `ci_profile.py` after a few runs.

The edited test files no longer match their hashes in `unwired_reads.json`,
so they run on every diff until the next `unwired_reads.py trace`
(fail-open, as designed). All are a few seconds.

## Not changed, ranked for the next run

1. **`test_check_hidden_unicode.py` takes 42 s cold and 4 s warm**
   (`EndToEnd.test_repository_is_clean_against_its_baseline`). It and its
   check are in `.github/CODEOWNERS`, so a change there is owner-reviewed
   ground; find out what the cold run waits on (probably the first read of
   every tracked file) before proposing anything.
2. **`test_roadmap_claim.py` is still the largest item (20 s alone, 47 s in
   the pool)**: 2,553 subprocess calls, most of them real git against a local
   bare remote, which is what the race tests are for. A shared
   `setUpClass` template repository copied per test would save the six
   setup git calls per test (8.7 s of `setUp` under cProfile), if a test
   never depends on fresh object ids.
3. **More tree tests could take the `main([])` form**: `check_main_guard_last`
   (add a separate assertion for stale `KNOWN`), `check_csv_formula_guard`
   (merge its two tree tests into one `main([])`), and the checks whose suites
   have no tree test at all (`check_insecure_refs` 13 s, `check_irs_table_figures`
   12.7 s, `check_py311_syntax` 11.9 s, `check_tag_balance` 11.6 s) are the
   largest single checks left and run only once; their own time is the lever.
4. From 2026-11-30, still open: `check_irs_underpayment_rates.py` fetching
   irs.gov on every PR (a reliability call), and the repeated HTML parses in
   `check_insecure_refs.py` and `check_tag_balance.py`.
