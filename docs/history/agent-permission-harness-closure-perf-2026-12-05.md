# agent-permission-harness: the instruction closure stops building Paths it only reads strings from (2026-12-05)

Perf track, version 0. Slug `harness-closure-pathlib-perf`.

## Reading (before)

`python3 platform/ci/ci_profile.py --runs 600 --top 20`, window 2026-12-05
10:36 to 13:16 UTC: `agent-permission-harness CI` ran 14 jobs, 8.2
job-minutes, median job 36 s. Its heaviest step, `python3 -m unittest
discover -p 'test_*.py'`, took 3.4 minutes of that (14 s median), more than
the sparse checkout the 2026-11-27 pass already shrank
(`ci-perf-2026-11-27-agent-permission-harness-sparse.md`).

Larger consumers were checked first and left alone: `Portfolio validate`'s
checkout is the documented dead end in `ci-perf-2026-11-25-validate-sparse.md`;
its biggest step and the `prompts` and einvoice-preflight suites already have
open perf PRs (PR #21611, PR #21615, PR #21638).

## Profile

`python3 -m cProfile -s cumulative -m unittest discover -p 'test_*.py'`: 19
calls of `instruction_closure` took 19.7 s of the 26.5 s profiled run. One
closure of `CLAUDE.md`, `prompt.md` and `AGENTS.md` against this repository
resolves 26,524 specs into about 60,000 files, and took **1.60 s** (median of
5, Python 3.13, no profiler). Its self time was spread across `pathlib`:
1.17 million `Path.__init__` calls, 0.6 million `_parse_path`.

Three places built a `Path` only to read a string back out of it:

1. `_expand_prompt_path`, index branch: `(repo_root / normalised).is_file()`
   and, per bare filename, `scope.is_dir()` plus `scope.relative_to(...)`,
   26,524 times per closure.
2. The closure loop: `repo_root / doc` and `.suffix` for every resolved file,
   about 60,000 a closure, though only `.md` files are walked.
3. `Path(doc).parent` built twice per walked document.

## Change

`portfolio/pipeline/probes/agent-permission-harness/harness.py`:

1. With an index, `_expand_prompt_path` checks the file with
   `os.path.isfile(os.path.join(...))` and takes the bare-filename scope prefix
   from `_scope_prefix`, which answers once per directory per index object
   (memoised the same way as `_by_basename` and `_glob_over_index`). The
   no-index path is unchanged.
2. The closure loop skips a path that ends neither in a walkable suffix nor in
   a `/` or `.` (which `Path` would strip) before building a `Path`.
3. `Path(doc).parent` is built once.

Not changed: the one wildcard `_glob_regex` cannot model, `docs/**`, still goes
through `Path.glob`. On Python 3.13 it is about a quarter of a closure, but
its answer depends on the Python version (3.12 matches only directories, so
the result is empty; 3.13 matches files) and on what is on disk in CI's
sparse checkout, so an index version would change the output.

## Verification

- `python3 harness.py` and `python3 harness.py --json`, before and after:
  byte-identical (`cmp`) under Python 3.13 and under Python 3.12, which CI uses.
- `python3 check_results_current.py`: exit 0.
- The parity test `test_the_file_index_gives_the_answers_the_tree_walk_gives`
  gains five specs that reach the new string branch: an explicit path inside
  a pruned directory, a `./` segment, a bare filename scoped to a nested
  directory, to a missing one and to `.`.

## After

| measure | before | after |
|---|---:|---:|
| one closure, Python 3.13 (median of 5 / 7) | 1.60 s | 1.16 s |
| `unittest discover`, Python 3.13 (3 runs) | 11.5-11.7 s | 9.0-9.2 s |
| `unittest discover`, Python 3.12 (2 runs each, interleaved) | 12.2-12.6 s | 8.4-8.5 s |

About a third off the job's heaviest step, so roughly 4 s of each 14 s CI
step; the CI number is for the next pool reading to confirm.

## Not changed, ranked for the next run

1. `docs/**` through `Path.glob` (above). A version-aware index match would
   need the sparse-checkout difference settled first.
2. The test suite builds the real-repository closure four times
   (`TestHeadlineNumbersAgainstThisRepo.setUpClass` plus three tests); one
   shared closure would save about 3.5 s more, but each test then stops
   exercising its own call.
3. `test_run_venture_tests` (13 s locally) spends most of its time waiting on
   real child processes; `test_run_workflow_locally` is covered by PR #21611.
