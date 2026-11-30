# CI perf 2026-11-30: five unwired items stop scanning what they never flag (CPU 360 s -> 333 s)

Perf track, `perf/0`. Target picked from a fresh runner-pool reading. It follows
this morning's `ci-perf-2026-11-30-unwired-hermetic-probes.md`, which took the
network out of two suites; this pass ranks the same pool by CPU.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`, 2026-11-30
21:40Z to 22:19Z): 639 jobs, 876.9 job-minutes. CodeQL, Security gate, CI
policy and Conflict markers are `priv-*` (owner-gated). Portfolio Pages had its
own pass today. Next comes `ventures tests`: 85.0 min across 27 jobs, with a
median job of 199 s.

The step logs (`gh api .../actions/jobs/<id>/logs`) of four of its runs put
134 to 180 s in "node --test in each touched venture". A run that touched
wall-framing-takeoff and residential-takeoff finished both suites in 46 s and
then spent 90 s on the unwired tree checks (262 items). A push to `main`
touched no venture, and its step spent all of its 180 s on the unwired set
(341 items).

The wall time of a single item misleads in that pool. On 4 cores with six at a
time, `test_check_hidden_unicode.py` took 35 s in the pool and 2.4 s alone.
So each item was run alone (`run_everything(jobs=1)`, every runner wrapped
for wall time and `RUSAGE_CHILDREN` CPU, Python 3.13 with pytest and PyYAML).
That gave 339 s of wall and 341 s of CPU in total. The tail is flat: 15 items
over 4 s hold 91 s and 217 items under 1 s hold 76 s. With the pool CPU-bound,
only less CPU moves the wall.

## What the five items were doing

| item | before (CPU, alone) | where it went |
|---|---:|---|
| `test_venture_lint.py` | 9.2 s | `all(bc.under(p, bc.lint_roots()) for p in paths)` re-parsed every workflow once for each of payapps' ~1,400 files |
| `check_parse_sign.py` (run by `test_check_parse_sign`) | 5.4 s | 3.6 M per-line `re.search` calls; both scans flag only a line with `neg` in it |
| `test_no_dead_pages_base.py` | 4.6 s | two tests each read all ~42,000 venture files in Python to find one literal string or one host |
| `check_trailing_flag_value.py` (run by its suite) | 3.9 s | `\b\w+\[\+\+i\]` scanned word by word over ~9,200 files; 267 contain `[++i]` |
| `check_test_spawn_cwd.py` (run by its suite) | 3.7 s | three `\b`-led call regexes over 8,656 test files; about 1,100 name spawn, exec or fork |

## Change

No gate files changed, and none of the five files is in `.github/CODEOWNERS`.

- `test_venture_lint.py`: read `lint_roots()` once.
- `check_parse_sign.py`: skip a file without `"neg"`. NEG (`\bneg\w*\s*=`) is
  case-sensitive, and both scans require it on the flagged line, so no hit can
  come from such a file.
- `check_trailing_flag_value.py`: `"[++i]" in text` before READ, which needs
  that literal.
- `check_test_spawn_cwd.py`: `findings_in` returns early when the text has none
  of `spawn`, `exec`, `fork(`. Every call pattern needs one of them.
- `test_no_dead_pages_base.py`: `git grep -l` lists the candidates (`-F
  --untracked` for the dead base, which keeps the untracked files the old
  `rglob` read; `-P RETIRED_HOSTS.pattern` over tracked files for the retired
  host). The old Python filter then checks each candidate with the same rules:
  the suffix and `node_modules` skips, UTF-8 decoding, and `RETIRED_HOSTS`
  itself. Without `-I`, git grep's list holds everything Python could flag.
  When git grep cannot run (exit 2 or more: no PCRE, a bad pattern), the test
  falls back to reading every file, as before.

## Verification

- **Same answers.** I ran each check's `HEAD` copy and the new copy on the
  tree: byte-identical output (`cmp`), exit 0. Then I ran both on the tree
  with a planted violation (a `neg = /^[-−]/.test` parser with a strip line,
  a `[++i]` CLI read with no guard, and an un-`cwd`ed `spawnSync` and
  `execSync` in a test file). Again byte-identical output, exit 1, with the
  planted lines named. The dead-pages tests failed as they should on a
  planted untracked `.txt` naming the dead base and on a README line linking
  the retired host, and passed once both were removed.
- **Suites.** `pytest` over the five touched suites plus
  `test_unwired_checks.py`: 73 passed, 33 subtests.
- **Each item alone.** Python timer, three clean runs each, before -> after
  CPU: parse_sign 5.4 -> 2.4 s, trailing_flag 3.9 -> 1.0 s, spawn_cwd 3.7 ->
  1.4 s, dead-pages suite 4.6 -> 1.0 s, venture_lint suite 9.5 -> 0.3 s.
- **The whole unwired pass.** All 341 items, six at a time, as
  `run_venture_tests.py` runs them, interleaved, on the same 4-core container.
  Every item was green in all four runs:

| run | wall | CPU (children) |
|---|---:|---:|
| before 1 / 2 | 94.9 / 93.2 s | 362.3 / 358.0 s |
| after 1 / 2 | 87.4 / 86.3 s | 335.0 / 330.5 s |

Wall went from 94.0 s to 86.9 s on the mean (-8%) and CPU from 360 s to
333 s (-7.5%). The five edited files no longer match their hashes in
`unwired_reads.json`, so they run on every diff until the next
`unwired_reads.py trace`, which fails open as designed. Each now takes about
a second. To read the runner number, run `ci_profile.py` again after a few
runs.

## Not changed, ranked for the next run

1. **Whole-tree HTML parses.** `check_tag_balance.py` (5.3 s CPU),
   `check_insecure_refs.py` (5.7), `check_page_anchors.py` (5.1),
   `check_link_names.py` (4.2) and `check_third_party.py` (4.6) each parse
   the 5,525 venture HTML files (about 55 MB) with `html.parser`, and
   `goahead`/`parse_starttag` take most of the time. One shared parse, or a
   literal prefilter where a check looks for a single tag, is the next lever
   of about 15 s. Each check owns its own parser, so read them together
   before sharing anything.
2. **`test_research_homepage_publish.py`** (9.8 s CPU, three builds of
   `research/_homepage/build.py` in parallel). `third_party_imports` reads
   every project's `.py` files for one tile (1.4 s per build). Research is
   paused, so this is low value. Cache it in `research_tree()` if the build
   is touched for another reason.
3. **`test_roadmap_claim.py`** (15.3 s CPU) is still the largest item. Its
   time goes to real git work against a local bare remote, which is what the
   race tests are for (see this morning's write-up).
4. **The same literal-prefilter shape** probably fits other `check_*.py`
   files that run a `\b`-led regex over the tree. Profile with `python3 -m
   cProfile -s tottime` and look for `re.Pattern.search` at the top:
   `check_js_syntax.py` (5.6 s CPU, 2.2 s wall), `check_js_dom_refs.py`
   (5.3 / 1.5), `check_json_valid.py` (3.9 s, all of it in `json` decoding,
   so this shape does not fit it).
