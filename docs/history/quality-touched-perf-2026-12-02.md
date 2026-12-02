# `quality_metrics.touched` reads only the touched subjects (perf, 2026-12-02)

## The reading

`python3 platform/ci/ci_profile.py --runs 600 --top 15` (2026-12-02, 12:22 to
14:19 UTC, 710 jobs): outside the owner-tier `priv-*` workflows, **Portfolio
validate** was the largest consumer (31 jobs, 86 job-minutes), and its heaviest
step was **Local workflow-runner unit tests** (`python3 -m unittest
test_run_workflow_locally`, 12 s median, 4.3 job-minutes in two hours). Agent
sessions run the same code: every `run_workflow_locally.py --for-changes`
sweep calls `quality_touched_note`.

The other large rows were already in open PRs: Prompts suite (PR #21282),
Pages artifact upload (PR #21307), payapps Playwright set-up (PR #21314).

## The profile

`python3 -m cProfile -s cumulative -m unittest test_run_workflow_locally`:
18.7 s under the profiler, of which `quality_touched_note` was **6.1 s over
21 calls**, 4.6 s of it in `quality_metrics.touched` -> `queue`, and 3.7 s in
61,580 calls of `classify` (a dozen regexes per defect).

`touched(audits, paths)` built the *whole* open-defect queue (680 subjects,
770 audits) and then kept the rows of the one to five subjects the diff falls
under. Each call classified every open defect in the portfolio to keep a few.

## The change

`queue` takes an optional `keep` predicate on the subject and skips other
subjects' latest audits before classifying; `touched` passes the subject
filter it already applied afterwards. `chronological` still sees every audit,
so which audit is a subject's latest cannot change, and the sort key is a
total order, so a subset sorts the same.

## Verification

- Equivalence on the real audits: old `touched` vs new on 4,392 cases (each of
  680 subjects as `subject/x.mjs` and as the bare subject, 100 random
  five-subject diffs, an untouched path, `ventures`, `ventures/`, a
  `portfolio/quality/` path) at each of the three severities: identical,
  3,000 of them non-empty.
- New pin test `TouchedTest.test_reads_only_the_touched_subjects_but_answers_as_the_full_queue_does`.
- `test_quality_metrics` (58) and `test_run_workflow_locally` (290) pass.

## Numbers

| measure | before | after | how |
|---|---:|---:|---|
| one `touched` call, real audits | 224 ms | 4.9 ms | mean of 10, same process |
| `test_run_workflow_locally` | 13.5 / 13.8 / 13.9 s | 9.9 / 9.9 / 10.0 s | `unittest` "Ran ... in", 3 runs each, same container, `git stash` for before |

About 28% off the step; in CI (12 s median) that is roughly 3 s a run, about
1.5 job-minutes per 31 runs, plus 0.2 s per `--for-changes` sweep an agent runs.

## Not changed (for the next run), ranked

1. The remaining ~10 s of `test_run_workflow_locally` is spread flat: the
   slowest test is 0.6 s, and the four `WorkflowBudget` tests (0.5 s each)
   wait on real timeouts by design. Most remaining wall time is `select.poll`
   on child processes (git, node), 372 forks.
2. `tree_basename_counts` (0.8 s over 4 calls) walks the tree each call; a
   per-process cache would need care since tests build temp repos.
3. `quality_audit.load_audits` is 56 ms per call; not worth caching.
