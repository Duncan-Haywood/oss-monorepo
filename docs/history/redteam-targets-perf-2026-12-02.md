# Perf 2026-12-02: red-team `targets` builds each directory's index once (41 s -> 19 s suite, >10 min -> 15 s scan)

Perf track, `perf/0`. No agent-workable `perf:` backlog item was open, so the
target came from a fresh look at the runner pool.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 20`, 2026-12-02
04:27Z to 04:57Z): 676 jobs, 765.5 job-minutes. Outside the owner-tier
`priv-*` rows, `ventures tests` and `Portfolio validate` lead, as in the last
three passes. `Prompts` ran 26 times in that half hour (one per PR head). Its
heaviest step, `python3 -m unittest discover -s prompts -v`, is 14 s median on
a runner and 41.3 s in this container. Agent sessions run it too.

Per-file timing of that suite (one `unittest discover -p <file>` each):

| file | s |
|---|---:|
| `test_redteam.py` | 27.8 |
| `test_promptctl.py` | 9.9 |
| `test_derive.py` | 1.5 |
| everything else | < 1 each |

Per-test timing inside `test_redteam.py`:
`test_targets_probe_times_each_suite_once` took 21.8 s, and the next slowest
took 1.1 s. That test mocks `list_targets` but not `uninstalled_apps`, so it
runs the real whole-tree hint scan.

## Profile

`cProfile` of `redteam.uninstalled_apps()` (47 s under the profiler, 22.2 s
without it): 1,087 calls to `vitest_guards`, one for each `.ts` source file in
the six vitest apps (payapps, payapps-site, jobshop-quote, jobshop-site, cmmc,
seller-books). Each call ran `rglob` over the app's unit tests again, re-read
them, and called `Path.resolve()` on every specifier: 350k `resolve` calls,
3.8M `lstat`s. So the work grew as source files times test files.

The real `targets` command (what every red-team run starts with) had the same
shape in a second place. `list_targets` calls `suite_for` on every tracked
file, and for plain-JS venture files `venture_guards` re-read the venture's
whole tree. It then ran one compiled regex per file per frontier step. On
`ventures/payapps` alone that was 165k `re.search` calls and 6.4 s in 7.9 s.
`python3 prompts/redteam.py targets` over the whole tree was still running
after 10 min 37 s when I killed it.

## Change

`prompts/redteam.py`:

- `_app_guard_index(app)` lists each unit test file of a vitest app with the
  set of paths its specifiers resolve to (resolved, and with the script
  extension dropped: the same two forms `resolves()` compared). Building it
  takes the same steps as before, done once per app. `vitest_guards` becomes a
  set lookup per test file.
- `_venture_refs(vdir)` reads a venture once and indexes every reference
  token (a run right after a quote or slash and right before a quote, `?` or
  `#`) to the files that contain it. `venture_guards` walks the same closure
  with set lookups. A basename that contains one of those stop characters
  falls back to the old regex.
- `_scan_cache()` keeps both indexes only while `list_targets` or
  `uninstalled_apps` runs. Outside it, `_SCAN_CACHE` is `None` and every call
  rebuilds from disk. A campaign mutates a file and then asks `suite_for`, so
  it never sees a stale index.

The closure is order-independent: a file is reached if a chain of references
links it to the target, whatever order the frontier pops in. So replacing the
regex pass over every file with an inverted index does not change the set of
tests found.

## Verification

- **vitest guards:** old and new `vitest_guards` on every `.ts` file in all
  six vitest apps gave 1,893 files, 470 with guards, and 0 differences
  (`/tmp` harness importing main's `redteam.py` beside the new one).
  `uninstalled_apps()` returned the same dict
  (`{cmmc: 69, jobshop-quote: 95, jobshop-site: 44, payapps-site: 20, payapps: 165, seller-books: 77}`).
- **whole tree:** old and new `suite_for` (the argv and cwd for each file's guarding
  suite, which is what `list_targets` filters on) for all 30,867 tracked
  `.mjs/.js/.ts/.py` files, with the new side inside `_scan_cache()`, gave 8,086
  targets and 0 differences. This ran as four shards of 1,152 to 1,397 s each,
  almost all of it on the old side.
- **new test:** `test_redteam.py` now checks that inside `_scan_cache()` each
  test file is read once across three `suite_for` calls, that the cache is
  `None` afterwards, and that a test file added after the scan is picked up.
- **suite:** `python3 -m unittest discover -s prompts` passes all 200 tests.

## Numbers

All taken in this container (4 cores) at the same commit, with the same command
before and after:

| what | before | after |
|---|---:|---:|
| `python3 -m unittest discover -s prompts` (wall, `time`) | 41.3 s | 19.2 s |
| `redteam.uninstalled_apps()` | 22.2 s | 0.5 s |
| `python3 prompts/redteam.py targets` (whole tree) | > 637 s (killed) | 15.2 s |

On a runner, the `Prompts` step should drop by about half from its 14 s
median. I estimate that from the local ratio and have not measured it.

## Re-land, 2026-12-05 (PR #21615)

PR #21282 stalled: its `adversarial-gate` failed on a missing
`platform/security/locks/pyyaml.txt`, an infrastructure fault of that day, not
its diff. A perf run on 2026-12-05 found the same 16 s test independently
(per-test timing of `unittest discover -s prompts`), wrote the same vitest
index, then found this PR with `slug_dupe.py` and re-landed it instead
(`roadmap_claim.py perf --slug reland-21282`). Lesson for the next run: run
`slug_dupe.py` with the obvious slug *before* profiling, not after.

Re-measured on `main` at 6aa46378f, same container, same commands:

| measure | before | after |
|---|---:|---:|
| `python3 -m unittest discover -s prompts` (200 tests, wall) | 31.3 s | 15.5 s |
| `uninstalled_apps()` over the whole tree | 15.4 s | 0.5 s |
| `vitest_guards`, old vs new, every `.ts` in the 6 vitest apps | 1,893 files, 470 guarded | 0 differences |
| `redteam.py targets` | stopped after minutes | 12.2 s, exit 0 |

## Not changed, ranked for the next run

1. `test_promptctl.py` (9.9 s locally): the next largest file in the same suite.
   Not profiled.
2. `targets` after this change spends most of its 15 s on `git ls-files`
   being run twice (`list_targets` and `uninstalled_apps` each call
   `_tracked_under`) and on `sibling_copies` for 8,086 targets. Not
   measured separately.
3. `campaign` still rebuilds a venture's index for each mutant's `suite_for`.
   That is deliberate, because the mutated file's own text changes. It costs
   one directory read per mutant, which is small next to the suite run.
