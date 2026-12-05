# CI perf 2026-12-02: test_roadmap_claim builds its git remote once (16.6 s -> 10.7 s wall)

Perf track, `perf/0`. The target came from a fresh look at the runner pool and
a per-item ranking of the unwired set. It follows
`ci-perf-2026-12-01-unwired-covered-checks.md`, whose "not changed" list ranked
this suite second.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 15`, 2026-12-02
01:12Z to 01:57Z): 507 jobs, 681.8 job-minutes. After the owner-tier `priv-*`
rows, the top two are `Portfolio validate` (77.7 min) and `ventures tests`
(70.5 min). In `ventures tests`, nearly all the time is the step "node --test in each
touched venture" (45.2 min over 20 jobs).

The step logs of eight `ventures tests` runs (`gh api
.../actions/jobs/<id>/logs`) show where that step's time goes. Once the touched
venture suites finish, the unwired tree checks (`unwired_checks.py`, 265 to 267
items on a venture-only diff) add another 84 to 150 s. Example: run 46787709405
finished jobshop-quote and machine-shop-guides by 01:43:32 and printed the
unwired summary at 01:46:01. That set runs on every pull request.

Per-item ranking: every unwired item run alone (`run_everything(jobs=1)`, each
runner wrapped for wall time and `RUSAGE_CHILDREN` CPU), Python 3.13 with
pytest and PyYAML, the same harness as `ci-perf-2026-11-30-unwired-cpu-hotspots.md`.
310 items, 263 s wall, 266 s CPU, all green. The top of the list:

| item | CPU s | wall s |
|---|---:|---:|
| `test_roadmap_claim.py` | 15.4 | 18.3 |
| `test_research_homepage_publish.py` | 6.8 | 3.1 |
| `platform/distribution/hub/content.test.mjs` | 6.4 | 5.7 |
| `check_js_syntax.py` | 5.5 | 2.3 |
| `check_insecure_refs.py` | 4.3 | 4.3 |
| `check_js_dom_refs.py` | 4.2 | 1.2 |
| `check_py311_syntax.py` | 4.2 | 4.2 |
| `check_tag_balance.py` | 4.2 | 4.2 |

`test_roadmap_claim.py` uses more than twice the CPU of the next item, about 6%
of the pool.

## Where its time went

`ClaimRaceTest` (61 of the suite's 85 tests) built a bare remote and two
clones in `setUp` for every test: `init --bare`, `clone`, `add`, `commit`,
`push`, `clone`, so six git processes. Calling `setUp`/`tearDown` 20 times and
scaling to 61 put this at **6.7 s of the suite's 17.5 s** (Python 3.12). The
tests themselves stay as they are: running real git against a local bare remote
is how they exercise claim races.

## Change

`setUpClass` builds the remote and both clones once into a template
directory. `setUp` copies the three trees (`shutil.copytree(symlinks=True)`)
into the test's own temp dir. It then changes each clone's `.git/config` so its
`origin` URL, which is the template's absolute path, points at the test's own
copy of the remote. An assertion checks that the replacement happened and left
no template path behind. Without the rewrite, a push in one test would land in
the template that every later test copies. `tearDownClass` removes the
template. Only the test file changed; `roadmap_claim.py` itself did not, and
neither file is in `.github/CODEOWNERS`.

## Verification

- Same tests, same result: `python3.12 -m unittest test_roadmap_claim` ran 85
  tests, OK, before and after; also OK under `python3.11` (the bare `python3`
  in cloud sessions).
- Isolation: a throwaway harness hashed the template tree (every file but the
  git index's stat cache) after `setUpClass` and again in `tearDownClass`,
  around all 61 `ClaimRaceTest` tests. The two hashes matched, so no test
  writes into the shared template and the copies stay independent.
- Before and after, the same way (`unwired_checks.run_suite("test_roadmap_claim.py")`
  alone, `RUSAGE_CHILDREN`, Python 3.13, on this 4-core container):

| | wall s | CPU s |
|---|---:|---:|
| before (stash) | 16.6, 16.7 | 13.6, 13.5 |
| after | 11.2, 10.7, 10.7 | 10.5, 9.9, 9.9 |

  `python3.12 -m unittest test_roadmap_claim`: 17.2, 17.6, 18.5 s before;
  10.8, 10.5, 10.6 s after. That is 366 fewer git processes per run.

The pool is CPU-bound on four cores, so about 3.6 s less CPU is roughly a
second of wall per `ventures tests` run, on every pull request. When a session
runs `run_venture_tests.py` by name it runs the unwired set too
(`local-tree-checks`), and there the suite's own 6 s of wall comes off directly.

## Not changed, ranked for the next run

1. **`test_research_homepage_publish.py` (6.8 s CPU)**: 2.8 s waiting on six
   subprocesses (the homepage build it tests) and 0.3 s of `rmdir` from
   `rmtree` on 3,379 directories. A fixture built once per class might work
   here too, if the tests only read the build's output.
2. **`check_insecure_refs.py` and `check_tag_balance.py` (4.2 s each)** both
   run `html.parser` over the same 5,695 venture HTML files, and nearly all
   their time is in `HTMLParser.goahead`. A literal prefilter does not help:
   4,671 of the files contain `http://` (mostly `xmlns`), and attribute values
   are unescaped before they are checked, so `&#104;ttp://` has to count. A
   prefilter that ignores `xmlns="http://` is possible, but these are security
   checks, so it needs a careful argument and a red-team test first.
3. **`check_py311_syntax.py` (4.2 s)** already reads the C tokenizer directly
   (2026-11-27). Nearly every tracked .py file has an f-string, so the
   `FSTRING_PREFIX` gate rarely skips a file.
4. **`check_irs_table_figures.py` (2.9 s)**: 1.4 s in `numbers()` over 232 MB
   of shipped files and 0.5 s walking `rglob("*")`. One exact skip: a table
   can only reach its hit threshold if each figure's digits appear in the
   text once `,` and `_` are stripped. But checking that with plain substring
   search would scan the text about 90 times; it needs a single-pass form.
5. **A suffix-aware `unwired_reads` map** (skip an item that lists `ventures/`
   but only opens `.html` when the diff touches only `.ts`) would cut more
   than any single item. It is unsafe as it stands: a check that flags files by name
   from a directory listing alone never opens them, so the trace cannot see
   what it would flag.
