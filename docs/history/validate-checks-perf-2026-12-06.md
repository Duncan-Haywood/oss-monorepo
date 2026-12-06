# Portfolio validate: libyaml for the workflow validator, prefilters for the third-party scan (2026-12-06)

Perf track, version 0. Two checks in `portfolio-validate.yml`, four of its
steps, the same answers in less time.

## Reading (before)

`python3 platform/ci/ci_profile.py --runs 600 --top 25`, window 01:27 to
02:16 UTC: `Portfolio validate` was the largest agent-changeable workflow,
8 jobs, 30.6 job-minutes, median job 272 s. Its checkout (48 s median) has
had three passes already (`ci-perf-2026-11-25-validate-sparse.md`,
`ci-perf-2026-11-27-validate-media-sparse.md`); the other ~215 s is spread
over 123 steps. Per-step medians from the same reading's cached jobs (n = 8,
successful runs) put four steps that share two scripts at **23.5 s**:

| step | CI median |
|---|---:|
| Workflow-validator unit tests | 8.0 s |
| Validate workflow files are parseable | 2.5 s |
| Third-party checker unit tests | 6.5 s |
| Check third-party material is recorded with its notice | 6.5 s |

## Profiles

**`validate_workflows.py`** (3.0 s locally): about 90% was PyYAML's
pure-Python scanner (`reader.forward`, `scan_plain`, `check_token`). Each of
the 153 workflow files is parsed four times (the strict duplicate-key load in
`check()`, then `check_unique_names`, `check_venture_tests_run` and
`check_no_duplicate_venture_test_workflows`), and `test_validate_workflows`
re-parses the whole tree in six more tests. `portfolio/router/validate.py`
moved to libyaml for the same reason on 2026-11-06
(`ci-perf-2026-11-06-validate-libyaml.md`); this script never did.

**`check_third_party.py`** (6.0 s locally, run twice per job: the step and
`test_repository_is_clean`): over 288 MB of tracked code in 32,335 files,
the whole-text prefilter searches themselves were the cost. Timed one by one:

| search over every code file | time | files hit |
|---|---:|---:|
| `COPYRIGHT_WORD` (`copyright`, IGNORECASE) | 2.06 s | 158 |
| seven case-sensitive banner regexes | 1.26 s | 1 to 7 each |
| `SPDX` | 0.23 s | 2 |
| `"copyr" in text.lower()` | 0.72 s | 169 |
| `"Licen" in text` | 0.21 s | 708 |

and the stale-glob check ran every inventory glob against every tracked
file until a hit: 3.7 M regex calls, 1.6 s under the profiler. Finally every
`.js`/`.mjs`/`.cjs`/`.css` file (16.6k) went through a Python loop over its
lines looking for one longer than 5,000 characters.

## Changes

1. `validate_workflows.load_yaml(text, strict=False)` parses with
   `CSafeLoader` when PyYAML has libyaml (CI's pip wheel does) and falls back
   to `SafeLoader`. The duplicate-key rule is a mixin on the constructor, which
   is the same Python code under either parser. On any parse error the text is
   parsed again by the pure-Python loader, so the exception and its message
   (which quotes the offending line; libyaml's does not) are exactly what they
   were. The four load sites and the six whole-tree loads in the test use it.
2. `check_third_party.scan_file` gates the copyright word search on
   `"copyr" in text.lower()` (sound because, under `re.IGNORECASE`, c, o, p, y
   and r match only their ASCII cases; `i` also matches U+0130 and U+0131, so
   the full word would not be), gates the seven banner regexes on one
   `"Licen" in text` (each is case-sensitive and contains that literal), and
   gates `SPDX` on its literal prefix. Every regex still runs on the files that
   pass; the gates are necessary conditions only.
3. A file where only the bundle rule can fire returns at once when the whole
   text is at most 5,000 characters, and otherwise checks
   `max(map(len, lines))` before the per-line loop.
4. `glob_matches_any` tries a glob only against the slice of the sorted file
   list that starts with the glob's text before its first wildcard, and a glob
   with no wildcard is a set lookup.

New tests pin what makes the gates sound: each gated banner pattern and
`SPDX` contain their stem and are case-sensitive; the letters of `copyr`
match only their ASCII cases under `re.IGNORECASE`; the bundle fast path
still reports a long line and banners still reach every line;
`glob_matches_any` agrees with `fnmatchcase` on wildcards, classes, an
unclosed `[` and the empty glob.

## Verification

- `validate_workflows.py` on the tree: output identical before and after
  (`diff` of stdout and stderr, exit 0 both). With two broken files added
  (a repeated `permissions:` key and an unclosed flow sequence): identical
  output, exit 1 both, both files named.
- Every one of the 153 workflow files: `CSafeLoader` with the strict mixin,
  plain `CSafeLoader` and `yaml.safe_load` return data equal to the
  pure-Python strict loader's.
- `check_third_party.py --signals` (all 110 signals and the entry covering
  each): byte-identical output before and after.
- `glob_matches_any` against brute-force `fnmatchcase` over all 92,370
  tracked files for 2,762 globs (the inventory's plus nine variants of each of
  300 sampled paths: directory globs, exact paths, near misses, `?`, classes,
  an unclosed `[`): no mismatch.
- `python3 -m unittest test_check_third_party test_check_third_party_requests
  test_validate_workflows`: 37 + 71 tests, OK.

## Metric (after)

Same container, same tree, wall time of the step's command, three runs each:

| command | before | after |
|---|---:|---:|
| `python3 platform/ci/validate_workflows.py` | 3.0 s | 0.5 s |
| `python3 -m unittest test_validate_workflows` | 7.8 s | 1.2 s |
| `python3 platform/ci/check_third_party.py` | 5.9 to 6.2 s | 3.1 to 3.4 s |
| `python3 -m unittest test_check_third_party` | 6.0 s (27 tests) | 3.2 to 3.4 s (31 tests) |

Locally the four commands went from 22.8 s to 8.3 s. At the same ratios the four CI steps go from about 23.5 s to about 8 s of
each Portfolio validate job (about 6% of its 265 s median). The CI number is
an estimate until the next `ci_profile.py` reading; the next perf run on
this workflow should read the four step medians and replace it.

## Not changed (ranked, for the next run)

1. **`test_run_workflow_locally`** (9.5 s CI median, 12.9 s locally): another
   run claimed `workflow-runner-tests-perf` four hours before this one, so it
   was left alone.
2. **`check_input_bounds.py`** (6.6 s locally), **`check_storage_guard.py`**
   (4.2 s) and its tests (6.7 s, of which 2.5 s is waiting on child
   processes): not profiled past the top lines.
3. **The rest of `check_third_party.py`** (3.2 s): `text.lower()` is now the
   largest single cost (0.6 s); reading 34k files and `splitlines` on the
   ~16k that still need it are most of what remains.
4. **`test_repository_is_clean`** runs the same whole-tree scan as the step
   before it. Dropping it would save another 3 s but removes the check from
   the suite agents run locally; not done.
