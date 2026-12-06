# Venture tests: a dependent runs only the tests that can see the change (2026-12-06)

Perf track, version 0. No agent-workable `perf:` backlog item.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 15` (211 jobs, 2026-12-06
11:25 to 12:07 UTC): **`ventures tests` was the largest consumer an agent may
change**, 56.7 job-minutes of 210.5, 41.4 of them in one step, `node --test in
each touched venture` (median 179 s a job). The last 40 completed runs of the
workflow put that step at 119 to 371 s.

The files those PRs touched (PRs #21796, #21801, #21809, #21836, #21794) were
nearly all bet #1 and bet #4 front doors: `cmmc`, `pay-app-guides`, `payapps`,
`residential-takeoff`. A throwaway commit touching the README of those four, run
the way CI runs it (`run_venture_tests.py --since HEAD~1`, 4-core container):
3 min 25 s with the unwired checks, and these suites:

| suite | s | why it ran |
|---|---:|---|
| residential-takeoff | 90.3 | changed |
| cmmc | 86.0 | changed |
| wall-framing-takeoff | 77.6 | **dependent** of residential-takeoff |
| machine-shop-guides | 13.4 | dependent of cmmc |
| pay-app-guides | 11.9 | changed |
| pay-application-generator | 9.4 | dependent of payapps |

`with_dependents` (red-team run 2026-11-11) adds every venture whose code
names `../<changed>/`, and then ran that venture's **whole** suite. 39 files
of wall-framing-takeoff name `../residential-takeoff/` (mostly bench pages
linking to it), so a README edit there ran all 1,591 of wall-framing-takeoff's
tests.

## Change

`platform/ci/run_venture_tests.py`: the set of ventures that run is unchanged.
A venture that runs **only** as a dependent now runs only the test files that
can reach the change (`dependent_tests`):

- The closure starts from every tracked text file in the dependent that names
  `../<changed>/`, plus every file that lists a directory (`readdir`, `glob(`,
  `os.walk`, ...: it may load files it never names).
- It grows by file name: a file whose text contains the file name of one already
  in the closure joins (an import, a spawned `cli.mjs`, a read `index.html`,
  even a comment). This over-approximates the import graph on purpose.
- Its test files run (Node's default discovery patterns; `*.test.mjs` only for
  a venture with a workflow of its own, as before).
- **The whole suite still runs** when the closure holds a `.py`, `.js`,
  `.cjs` or `.ts`-family file (those can be reached by a bare module name,
  `import check` or `require("./x")`, which a name search cannot follow), or
  when `git grep` fails.
- No reachable test: the venture is skipped with a note.

Each narrowed dependent prints one line (`note wall-framing-takeoff runs only as
a dependent of a changed venture: 94 of 197 test files can reach it`).
`--write-times` does not save a narrowed suite's time. Four unit tests in
`test_run_venture_tests.py` pin the closure, the fallbacks, the empty case and
the commands.

## Verification

- `python3 -m unittest test_run_venture_tests`: 71 tests, OK.
- Same throwaway commit, `--since HEAD~1 --no-unwired`, interleaved
  after/before/after/before on one tree:

| | wall s | wall-framing-takeoff s | pay-application-generator s |
|---|---:|---:|---:|
| before | 103.5, 103.5 | 77.8, 76.0 | 8.3, 9.0 |
| after | 87.4, 89.3 | 40.5, 43.8 | 0.8, 0.6 |

  About **15 s (15%) off the job's wall clock** for this mix, and 35 s of the
  4 cores' time. Every changed venture still runs whole.
- wall-framing-takeoff alone: narrowed set 979 tests, **13.8, 13.7 s**; full
  suite 1,591 tests, **25.1, 26.7 s**. Both green.

## Not changed (ranked, for the next run)

1. **Name matches in comments and links.** wall-framing-takeoff's closure is
   94 of 197 files because `engine.test.mjs` names `insulation.mjs`, which
   names `roof.mjs`, which names `underlayment-bench.mjs`, which names a page
   that links to `../residential-takeoff/`. A link in HTML loads nothing, and
   a name in a comment imports nothing; parsing imports properly would cut it
   further, but stripping comments by regex risks dropping a real string, so
   it was left conservative.
2. **cmmc-site's 42 whole-site builds** (one per test file, ~0.45 s each since
   `cmmc-site-xlsx-deflate-perf-2026-12-05.md`) and its LibreOffice start per
   file: still the largest piece of the cmmc suite (70 to 87 s here).
3. **residential-takeoff and wall-framing-takeoff** carry near-copies of the
   same engine (191 files differ); `exactStock` (1.5 s self in
   `engine.test.mjs`), `boundedKnapsackMulti` (0.95 s) and `lpDualSettle`
   (0.7 s) are already bitset/LP-tuned by earlier passes.

## Seen on the way

`main` was red on two things while this ran, neither touched here:
`pay-app-guides` (2 tests: generated state pages and the all-guides block are
stale against a fresh build) and `test_inherited_keys.py` (two new
`FOD_*_LABEL[...]` lookups in `ventures/cmmc/apps/cmmc/src/shared/fod-log.ts`).
