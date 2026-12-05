# Workflow-runner tests and sweep: 27% off the suite (2026-12-05)

Perf track, `Prompt-Version: perf/0`. Target picked from a fresh reading of the
runner pool.

## The reading

`python3 platform/ci/ci_profile.py --runs 600 --top 15` (2026-12-05, 710 jobs,
19:13 to 22:06 UTC): `Portfolio validate` was the second-largest workflow an
agent may change (19 jobs, 56.2 job-minutes, 213 s median), and its heaviest
step was `Local workflow-runner unit tests`
(`python3 -m unittest test_run_workflow_locally`, 12 s median on the runner).
The same suite runs in every session that touches `run_workflow_locally.py`,
and that tool runs before every `--for-changes` sweep.

## The profile

`python3 -m cProfile -s cumulative -m unittest test_run_workflow_locally` (21 s
under the profiler, 290 tests):

| cost | cumulative | why |
|---|---:|---|
| `quality_touched_note` → `quality_metrics.touched` → `queue` | 6.8 s (21 calls) | `touched` ran `queue` over the **whole** audit corpus, which runs the regex defect taxonomy (`classify`) on ~3,000 open defects, and only then kept the rows under the diff's paths. 139,812 `re.search` calls, 3.6 s of self time. |
| `yaml.safe_load` in `_parse_workflow` | 2.6 s (222 parses) | the pure-Python SafeLoader; PyYAML on the runners and here is built with libyaml. |
| `select.poll` (waiting on child processes) | 7.7 s | the tests that really run steps, git and timeouts. That is what they test; not changed. |

## The change

1. `quality_metrics.touched` keeps only the touched subjects' audits, then
   calls `queue`. `queue` keeps each subject's latest audit and sorts by
   (severity, assumed, audit file, index), so it returns the same rows in the same order.
   The taxonomy now runs on a handful of defects.
2. `run_workflow_locally._parse_workflow` uses `yaml.CSafeLoader` when PyYAML
   has it and falls back to `SafeLoader` when it doesn't.

## Verification (same answers)

- **YAML:** every `*.yml`/`*.yaml` in the tree outside `node_modules` (1,739
  files) loaded with both loaders. The values are equal, and the 7 files that fail fail
  under both with the same exception class. Pure Python took 7.93 s, C took 0.65 s.
- **touched:** new test
  `test_quality_metrics.TouchedTest.test_matches_filtering_the_whole_queue_on_the_real_corpus`
  compares the new `touched` with filtering the whole `queue`, over the real
  corpus. It covers every subject, a deep path under every 7th subject, and one mixed set, at
  severities `low` and `high`. A seeded mutation (dropping the `/` from the
  prefix test) fails it.
- `test_run_workflow_locally` (290), `test_quality_metrics` +
  `test_quality_audit` (81), and `test_friction_rank`, `test_guard_state`,
  `test_validate_workflows` and `test_quality_mark_fixed` (93) all pass.

## Before and after

Wall time of `python3 -m unittest test_run_workflow_locally` from
`platform/ci`, on 4 cores. `origin/main` (in a worktree) and this branch ran in
alternation, 3 rounds each:

| | runs (s) | median |
|---|---|---:|
| before | 15.59, 14.57, 14.33 | 14.57 s |
| after | 10.75, 10.64, 10.11 | **10.64 s (−27%)** |

The cost per real sweep, in one process from `platform/ci`: parsing all 153 workflow
files went from 0.59 s to 0.05 s, and `quality_touched_note` for a payapps path from
264 ms to 75 ms (most of what remains is `load_audits`).

## Not changed, ranked for the next run

1. **Subprocess waits (~7.5 s):** the tests that run real steps, timeouts and
   git fixtures. Some use `sleep`-based budgets (`WorkflowBudget.*`, ~0.5 s
   each). Shorter budgets might work, but each one pins a timeout behaviour,
   so cutting them needs care.
2. **`tree_basename_counts` (1.3 s over 4 calls):** it walks the whole tree. It could
   be memoised per HEAD within a process.
3. **`load_audits` (~80 ms a call):** JSON decoding of the audit corpus. It is
   only a cost when it runs repeatedly.
4. **`copy.deepcopy` in `load_workflow` (0.45 s over 1,394 calls):** callers
   mutate what they get back, so the copy is deliberate.
5. **The ~45 other small steps in `Portfolio validate`** (2 to 5 s each): checkout is 25% of
   that job, and there is no single large step left.
