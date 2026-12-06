# CI perf 2026-12-02: the unwired read map re-traced, and git in a fixture repository no longer counts as reading everything

Perf track, `perf/0`. Target picked from a fresh runner-pool reading.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`, 2026-12-02
13:36Z to 16:10Z): 714 jobs, 902.3 job-minutes. The largest consumer an agent
may change was `ventures tests`: 78.4 min over 30 jobs, 45.6 min of it in the
step "node --test in each touched venture" (median 118 s).

I pulled the logs of the last 30 `ventures-tests.yml` jobs. The venture suites
in them are small: the largest was cmmc at 37 s, and most are under 3 s. Seven
of the jobs ran no venture suite at all ("0 suites run"), and their step still
took about 170 s (run 46897666253: 14:01:46 to 14:04:34), all of it in the
unwired pool (`unwired_checks.run_everything`). The pool is throughput-bound,
not set by one slow item. Locally, 344 items take 420 s serial and 105 s wall
on 4 cores, close to 420 / 4.

The pool already has a skip list: `unwired_reads.json` (2026-11-26,
`ci-perf-2026-11-26-unwired-reads-map.md`) maps each item to the paths it read
under `strace`, so a change with no code in it runs only the items that read a
changed path. Two things had worn it down.

## 1. The map had drifted (fixed by re-tracing)

The new `python3 platform/ci/unwired_reads.py stale` counts the items the map
no longer covers. Before this PR:

    97 of 344 items run on every pull request because the map (traced 2026-11-26T04:25Z)
    does not cover them: 49 added since, 48 edited since

Both kinds fail open, which is right, but it meant that of the last 150 commits
on `main` (120 of them with no code path), a data-only commit needed a median
**92%** of the serial work. On 2026-11-26 the fresh map gave 43%. Re-tracing
alone brings it to 87%.

`show` also undercounted. It listed "N of 299 mapped items", so the 49
unmapped items, which always run, never appeared. It now counts every item the
pool runs.

## 2. `git` counted as reading everything (fixed in the trace)

After the re-trace, 101 of 344 items (192 s of the 420 s serial) still mapped
to `*`. The trace marked any `execve` of `git` as `*`, wherever it ran. Many of
these suites only run git in fixture repositories under `/tmp`.
`test_concurrency_tax.py` is one: 9,255 git runs, none of them opening this
repository's `.git`.

The rule isn't needed. Git on this repository opens its `.git` (it probes up
from its directory with absolute paths, as `strace` shows), and `area()`
already maps any `.git` path to `*`. What was missing was knowing which
directory a relative path was relative to. `reads_from_trace` now follows,
per process:

- **the working directory**: `chdir` (strace pads `chdir("/x")    = 0`, which
  the first version missed), `fork`/`vfork`/`clone`/`clone3` (a `CLONE_FS`
  child shares its parent's), and `fchdir`;
- **the open descriptors**: `open*` results, `dup*`, `fcntl(F_DUPFD)` and
  `close` (a `CLONE_FILES` child shares the table). `shutil.rmtree` removes a
  fixture as `openat(3, ".git")`, which the old fallback resolved against the
  repository root and so mapped to `*`.

Anything unknown still resolves against every base, as before: a process first
seen without a known directory, a descriptor never opened in the trace, or an
old trace without process events (`start_cwd=None` keeps the old behaviour,
git rule included). The strace set grew from `%file,execve` to
`%file,%process,fchdir,close,dup,dup2,dup3,fcntl`. The trace still takes about
10 minutes.

Result: 85 items at `*` (was 101). Sixteen items, 44 s of serial work, now
read only `platform/ci`, among them `test_concurrency_tax.py`,
`test_edition_drift.py`, `test_slug_dupe.py`, `test_migration_regen.py` and
`test_shallow_repair.py`. I read the two in that list I knew least
(`test_slug_dupe.py`, `test_edition_drift.py`). Each runs `rev-parse` in its
own clone or fixture root, never in this checkout.

## Verification

- `python3.13 -m unittest test_unwired_reads test_unwired_checks
  test_run_venture_tests`: OK. There are new tests for `staleness`, for git in a
  fixture repository (with strace's padding and a vfork result printed after
  the child's lines), for git on this repository still giving `*`, for
  descriptor-relative paths (open, dup, close), and for every unknown falling
  back to all bases.
- All three traces finished with 0 red items.
- Selection is still right where data is read. A `docs/reports/x.json` change
  still runs `check_hidden_unicode.py`, `check_json_valid.py`, `doc_index.py`
  and their tests. `docs/posts`, `ventures/<slug>` and `portfolio/ledger`
  changes each still run their readers (`unwired_reads.py show`).
- Share of serial work a commit needs, for the last 150 first-parent commits on
  `main`, weighted by each item's measured time (4 cores, Python 3.13, one
  timed full pool):

  | map | data-only median | data-only mean | all commits mean |
  |---|---:|---:|---:|
  | before (2026-11-26) | 92% | 91% | 93% |
  | re-traced, old rules | 87% | 86% | 89% |
  | **re-traced, per-process directories** | **76%** | **75%** | **80%** |

- Wall clock of the pool as CI runs it (`run_everything(changed=...)`, the map
  swapped in by file, two runs each, alternating):

  | change | before | after | items run |
  |---|---:|---:|---:|
  | one `docs/reports/` file and a run record | 45.2 / 47.7 s | 28.6 / 30.1 s | 168 → 91 |
  | two files in `ventures/pay-app-guides/` | 71.5 / 69.8 s | 59.4 / 59.1 s | 269 → 225 |

  Means: 46.5 → 29.4 s (−37%) and 70.7 → 59.3 s (−16%). On the runner, where
  the same pool took about 170 s, read the after number from `ci_profile.py`
  once some PRs have run. A code change (anything under `platform/`, `.github/`
  or a root file) still runs everything, unchanged.
- One "before" run had `test_unwired_checks.py` red. It passed 3/3 alone and in
  every other pool run, so I read it as a flake under load. Open PR #21349 is
  about a pytest temp-directory race in the pool.

## Not changed, ranked for the next run

1. **The map drifts again.** Every item added or edited since the trace runs on
   every PR. Run `python3 platform/ci/unwired_reads.py stale`. When it lists
   more than about 30 items, re-trace (`... trace`, about 10 min) in a perf run.
   An automatic refresh would be an unattended workflow that pushes commits,
   which `CLAUDE.md` rules out without the owner.
2. **`ventures/*`**: 138 items list `ventures/` and so run on any venture
   change (169 s serial). A key for "listed the directory but read only
   `<slug>/VENTURE.yaml`" (or similar) would need the trace to tell a listing
   from a read of each child. The trace already has both.
3. **The 85 items still at `*`** (about 150 s serial). Most run git on this
   repository (`ls-files`, `log`). Where an item only needs the tracked file
   list, the list itself could become the key.
4. Still open from 2026-12-01: `test_check_hidden_unicode.py` cold (35 s on
   the first pool run here, 2.4 to 4.8 s warm; CODEOWNERS) and
   `test_roadmap_claim.py` (14 s; 33,846 git execs).
