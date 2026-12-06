# Local workflow runner: the quality-defect hint classifies only the touched subjects (2026-12-03)

Perf track. The heaviest step in `Portfolio validate` an agent may change.

## Reading

`python3 platform/ci/ci_profile.py --runs 400 --top 15`, then `--steps 25`
(400 runs, 2026-12-03 13:20Z to 15:08Z): `Portfolio validate` was the second
largest non-owner workflow (16 jobs, 45.9 job-minutes, median job 206 s), and
its heaviest step was `Local workflow-runner unit tests`
(`python3 -m unittest test_run_workflow_locally`, 2.3 job-minutes, about 12 s
median per job on a runner). Sessions also run it locally before merging
changes to the runner.

Locally, 4 cores, three runs each, `python3 -m unittest test_run_workflow_locally`
from `platform/ci`:

| | run 1 | run 2 | run 3 |
|---|---:|---:|---:|
| before (main at 6aa46378f) | 14.24 s | 13.73 s | 14.24 s |
| after | 10.27 s | 10.17 s | 10.12 s |

About 28% off: 14.2 s to 10.2 s.

## Where the time went

`python3 -m cProfile -s cumulative -m unittest test_run_workflow_locally`:
19 `run_for_changes` calls took 7.0 s, and 6.0 s of that was
`quality_touched_note`. That note lists open quality defects in the subjects a
diff touches (an informational hint added after fix sessions kept being
offered defects already fixed). It called `quality_metrics.touched`, which
built the **whole** open-defect queue and filtered it afterwards. Building
the queue runs `classify` on every defect of every subject's latest audit: a
keyword taxonomy of about 18 regexes, which comes to 61,580 `classify` calls
and 139,739 regex searches across the suite. The cost was 0.23 s for each
sweep, whatever the diff touched.

## The change (`platform/ci/quality_metrics.py`)

`queue()` takes an optional `keep` predicate on the subject and skips other
subjects' latest audits *before* classifying their defects. `touched()` passes
its path-prefix test as `keep` instead of filtering the finished queue.
Unseeded rows sort on `(severity, assumed, audit, index)`, which is unique
per row, so filtering early gives the same rows in the same order.

A seeded queue does not have that property: the shuffle is drawn over every
subject with a row, so filtering first would reorder the subjects that are
kept. The new test caught this. `keep` together with `seed` now raises
`ValueError`. `touched` never passes a seed.

## Verification

- **Same output on the real corpus.** A bench script called `touched` for six
  path sets (one subject; runner plus a post; three ventures and research; no
  match; empty; every subject in the corpus, which gives 3,340 rows) at
  severities `low` and `high`, and wrote the results to JSON. The before and
  after files are byte-identical under `cmp`.
- **Per call.** One touched subject: median of 5x5 calls, 197.4 ms before and
  4.8 ms after. What remains is `chronological()`, which sorts the 770 audits.
- **New test** `TouchedTest.test_keep_filters_before_classifying_with_the_same_rows`
  (`platform/ci/test_quality_metrics.py`) checks that `queue(..., keep=)`
  equals the full queue filtered afterwards at every severity. It checks that
  `touched` agrees, that a skipped subject's defects are never classified (a
  `classify` stub raises on them), and that `keep` with `seed` raises.
- `test_quality_metrics` (59 tests), `test_quality_audit` and
  `test_run_workflow_locally` (290 tests) pass.

## Not changed, ranked for the next run

1. **`load_audits` runs once per sweep** (about 60 ms, reading 770 JSON
   files). A test-only cost, since the CLI sweeps once per run. Caching it
   across calls in one process would need invalidation for the tests that
   write audits.
2. **YAML parsing, 2.4 s cumulative in the suite.** `_parse_workflow` is
   already memoized by file text. PyYAML 6.0.1 here has no `CSafeLoader`
   (libyaml is not built), so a C loader would need a dependency change on the
   runners.
3. **`time.sleep`-bound budget tests** (`WorkflowBudget.*`, about 0.5 s each,
   four tests). They test real timeouts, and shortening them would make them
   flaky on a loaded runner.

## Re-land, 2026-12-05

PR #21486 stalled for two days: its only red check, `changed-ventures`, failed
on `check_site_fresh.py` (the live site was 36.9 h stale), which the diff
cannot affect. A perf-track run re-landed the branch on current `main` and
re-measured:

- `touched()` against the old copy of `quality_metrics.py` on the real corpus
  (770 audits): rows identical in all 2,046 cases tried (every subject's path,
  a path under no subject and a 30-subject diff, at each severity);
  152.0 ms a call before, 5.8 ms after (mean of 50 calls).
- `python3 -m unittest test_run_workflow_locally` (290 tests), three runs
  each, swapping only `quality_metrics.py`: 11.30 / 11.47 / 11.56 s before,
  8.64 / 8.65 / 8.89 s after (median 11.47 -> 8.65 s, -25%).
