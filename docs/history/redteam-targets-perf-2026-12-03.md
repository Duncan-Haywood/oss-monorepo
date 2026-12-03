# redteam.py targets: one read per venture, not per file (perf, 2026-12-03)

## Reading

The `Prompts` workflow ran 18 jobs in the two-hour window `ci_profile.py --runs 600`
read (2026-12-03 10:05 to 12:07 UTC). Its heaviest step was
`python3 -m unittest discover -s prompts` (4.1 job-minutes, 14 s median). Locally
that suite took **37.5 s** wall time (`time python3 -m unittest discover -s prompts`, 200 tests).

Timing each test (a `TextTestResult` that records `perf_counter` around every test):

| test | s |
|---|---:|
| `test_redteam.CampaignTest.test_targets_probe_times_each_suite_once` | 19.50 |
| `test_promptctl.RepositoryTest.test_the_real_prompt_system_is_valid` | 2.06 |
| `test_promptctl.MeasureToleratesFreeTextEntriesTest...` | 1.79 |
| everything else | < 1.2 each |

The slow test mocks `list_targets` but not `uninstalled_apps`, so it scans the real
repository. That scan is what the red-team track's `redteam.py targets` does on every run.

## Profile

`cProfile` on `redteam.uninstalled_apps()`: 19.9 s, of which 40.6 s (under the
profiler) was in `vitest_guards`, called 1,087 times, once per tracked `.ts` file
in a vitest app. Each call ran `rglob` over the app's tests, read every test file,
ran the specifier regex over it and `Path.resolve()`d each specifier (350,381
`resolve` calls). The work for each file was the same as for every other file in the app.

`list_targets()` (the `targets` listing itself) had the same problem, but worse:
`venture_guards` read every `.mjs/.js/.ts/.html` file of the venture for each file
asked about, then ran one regex per reached name over all of them. With no
`--under`, `targets` ran for more than 10 minutes. Under `cProfile` it did not finish in 10.

## Change

- `_vitest_import_index(app)`: each unit test of the app with the set of paths its
  specifiers resolve to, with and without the extension. `vitest_guards` checks
  `want in targets`, which is the old `TS_EXT.sub("", got) == want or got == want`.
  It takes an optional `index` dict. `uninstalled_apps` shares one across the scan.
- `ScanCache`: venture file texts, "has any `*.test.mjs`" per venture, the files
  that reference each name, and the vitest index. Built for one `list_targets` scan
  only. `suite_for(path, repo, cache=None)` uses it when one is passed. A
  campaign's single-file calls pass none, so they still read fresh files.
- The reachability walk in `venture_guards` now looks up referrers per name. It
  computes the same closure: which files are reached does not depend on the order
  the frontier is walked in.

## Verification (same answers)

- Every one of the 1,087 `.ts` files in a vitest app: `vitest_guards` old vs new,
  **identical** (470 guarded, 1,093 guard links). Time: 18.53 s to 0.13 s.
  `uninstalled_apps()` old vs new: identical, 18.98 s to 0.44 s.
- `ventures/residential-takeoff` (bet #6, construction): `suite_for` on all 359
  tracked files, old vs new with one shared cache: **identical** (144 guarded).
  Time: 84.0 s to 4.0 s. `targets --under ventures/residential-takeoff` now lists in 3.7 s.
- The whole repository: see "Whole-repo comparison" below.
- Two new assertions pin a shared cache or index to the uncached answers:
  `test_redteam.py`, in the vitest-app test and the venture-guards test.

## After

| measure | before | after |
|---|---:|---:|
| `python3 -m unittest discover -s prompts` (local, wall) | 37.5 s | 16.4 s |
| `uninstalled_apps()` | 19.9 s | 0.44 s |
| `targets --under ventures/residential-takeoff` | 84 s | 3.7 s |
| `targets` (whole repo) | > 600 s | 103 s (with another scan running in parallel) |

## Not changed (ranked, for the next run)

1. Whole-repo `targets` still takes about 100 s. Most of what is left is the
   per-name regex in `venture_guards` over large ventures. An inverted index of
   quoted basenames per file would make that a lookup, but the loose
   `["'`/]name["'`?#]` match has edge cases (names inside longer paths) that an
   index would have to reproduce exactly.
2. `test_promptctl.RepositoryTest` (3.3 s) runs the real router and validator on
   purpose. Leave it.
3. The `targets --probe` loop calls `suite_for` without the cache. It is bounded by
   `--limit`, so it is cheap.
