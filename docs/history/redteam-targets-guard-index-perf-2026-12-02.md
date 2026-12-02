# Perf 2026-12-02: `redteam.py targets` reads each venture once per listing (over 54 min -> 15 s), and the Prompts suite loses 25 s

Perf track, `perf/0`.

## How the target was picked

The runner pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`,
2026-12-02 14:05Z to 16:36Z: 738 jobs, 1,007.5 job-minutes) still puts
`ventures tests` first among the workflows an agent may change (78.8 min). A
job log showed its "node --test in each touched venture" step is the unwired
pool, not the venture suites (4 suites in 3 s, then 160 s for "264/265 unwired
tree checks"), and that the pool runs most items on a ventures-only diff
because `unwired_reads.json` was six days old: 97 of 344 items were missing
from it or had changed since the trace. PR #21362, opened by another run an
hour earlier, re-traces that map and reworks its `*` key, so this run left
the whole unwired selector alone.

Next on the list was the `Prompts` workflow (24 jobs, step "python3 -m
unittest discover -s prompts" 5.6 min). Timed per test here, one test was 23
of the suite's 42 s: `test_redteam.CampaignTest.test_targets_probe_times_each_suite_once`.
It mocks `list_targets`, `suite_for` and `run_suite` but not
`uninstalled_apps`, which `redteam.py targets` calls to say which vitest apps
need `pnpm install`. That function scanned the real tree. The same scan, and
a worse one, is what a red-team run waits on when it lists targets.

## The profile

`python3 -m cProfile prompts/redteam.py targets` (whole repository, Python
3.13, 4-core container):

- `uninstalled_apps`: 22 s. For each of 1,087 `.ts` files in the six
  uninstalled vitest apps, `vitest_guards` re-read every unit test in the app
  and resolved every module specifier in it (350,000 `Path.resolve` calls).
- `list_targets`: everything else. For each of 30,867 tracked files,
  `suite_for`; for each of 5,820 plain-JS venture files, `venture_guards`
  re-read the whole venture and, for every name on its reference walk,
  searched every file with a fresh regex. With the venture's files read once,
  that was still 2,561,681 regex searches, 114 s of a 141 s profile.

The answer for a file depends only on the tree, so a listing that only reads
was doing the same work thousands of times.

## The change (`prompts/redteam.py`)

1. **One index per listing.** `list_targets` and `uninstalled_apps` pass a
   dict down `suite_for` -> `venture_guards` / `_ts_suite` -> `_vitest_suite`
   -> `vitest_guards`. `_cached(index, key, build)` builds a venture's texts or
   an app's test-import map once. Without an index (every other caller,
   including a campaign that has just edited a file and asks again) each call
   reads the tree afresh, as before.
2. **`vitest_guards` resolves each test once.** `_guard_index(app)` keeps,
   per unit test in the old order, the set of paths its specifiers resolve to,
   each with and without its TS extension; `want in keys` is the old
   `stripped == want or got == want`.
3. **`venture_guards` looks names up instead of searching.** Its reference is
   a file name between one of `"'`/` and one of `"'`?#`. A name with none of
   those characters is then exactly a maximal run of other characters with an
   opener before and a closer after (`REF_TOKEN`), so each file is tokenised
   once into a token -> files map. A name that does contain a delimiter (none
   in the tree today) is still found by the old regex.
4. **The test is hermetic.** `test_targets_probe_times_each_suite_once` now
   mocks `uninstalled_apps` too, as its neighbour
   `test_targets_accepts_target_as_under` already did.

## Same answers

- `uninstalled_apps()` and every `vitest_guards` list it implies (470 files),
  dumped to JSON before and after on the real tree: byte-identical (`cmp`).
- `REF_TOKEN` against the regex, for every file name in every venture: 23,454
  names in 1,453 ventures, 0 mismatches (lists compared in order).
- `redteam.py targets` prints a random sample of 20, so its bytes differ by
  design. Instead `list_targets(under=...)` and each target's `suite_for` argv
  were dumped to JSON in a worktree of `origin/main` and here, for
  `ventures/payapps`, `ventures/residential-takeoff`, `ventures/cmmc`,
  `ventures/seller-books` and `platform` (842 targets): byte-identical.
- Two new assertions in `test_redteam.py` pin a shared index to a fresh read:
  four files of a vitest app fixture, and four files of a plain-JS venture
  fixture asked in an order that fills the index from a file no suite reaches.
- `python3 -m unittest discover -s prompts`: 200 tests, OK, before and after.

## Numbers

| what | before | after | how |
|---|---:|---:|---|
| `redteam.py targets` (whole repo) | over 54 min (stopped unfinished) | 15.2 s | one run each, before from a worktree of `origin/main` |
| `targets --under ventures/residential-takeoff` | 89.3 s | 0.5 s | one run each, same pair of trees |
| `targets --under ventures/cmmc` | 56.2 s | 0.6 s | one run each |
| `targets --under ventures/payapps` | 21.5 s | 1.0 s | one run each |
| `uninstalled_apps()` | 21.95 s | 0.72 s | one call each, same process shape |
| `unittest discover -s prompts` | 45.0 / 43.4 s | 18.9 / 18.9 s | interleaved, two each (before in the worktree) |

On the runner the Prompts step's median was 14 s over 24 jobs; the saving
should show there as roughly the same share. Read it from `ci_profile.py`
after a day of runs.

## Not changed, ranked for the next run

1. **The unwired selector** (`unwired_reads.py`): PR #21362's own list has
   the `ventures/*` key (138 items run on any venture change, 169 s serial)
   and the items still at `*`.
2. **`check_tag_balance.py` and `check_insecure_refs.py` parse the same 5,705
   venture HTML files with `HTMLParser`** (5 to 6 s each, about 95% in
   `goahead`). A prefilter for insecure refs is not cheap to make exact: 4,680
   files contain `http:` (mostly `xmlns` in data-URI favicons) and 1,099 hold
   character references that could spell it. Sharing one parse would mean
   merging two pool items.
3. **`redteam.py targets` still spends about 10 s in `suite_for`'s per-file
   `any(vdir.rglob("*.test.mjs"))`** and the `relative_to`/`sorted` around
   `venture_guards`' result. Both could join the index if a listing needs to
   be faster than 15 s.
4. **`test_run_workflow_locally.py`** (290 tests, 14.6 s here, 7 s on the
   runner) is flat: its slowest tests are 0.5 to 0.9 s each.
