# Portfolio Pages site build: stop uploading 304 MB on every pull request (2026-12-02)

Perf track, version 0. There was no agent-workable `perf:` backlog item.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 15` (06:16 to 07:07Z, 670
jobs, 868 job-minutes, 66% of it in owner-tier `priv-*` workflows). Among the
workflows an agent may change, **Portfolio Pages site build** (`pages.yml`) was
fourth: 24 jobs, 28.3 job-minutes, median 76.5 s. Its heaviest step was
**Upload the built site for inspection**, at 4.95 job-minutes. The per-job step
times from the cached reading:

| | jobs | median | p90 | sum |
|---|---:|---:|---:|---:|
| whole job | 26 | 76.5 s | | 29.2 min |
| upload step | 24 | 14.0 s | 19 s | 4.95 min |

`python3 platform/ci/build_pages_site.py --out <dir>` locally (9.8 s) gives the
size being uploaded: **304 MB in 21,803 files** (1,441 products).
`gh api .../actions/artifacts?name=pages-site-python-builder` gives **4,079
stored copies**, about 86 MB each zipped, nearly all from `claude/*` PR branches.

Nothing reads it. `grep -rn` over `.github`, `platform`, `portfolio`, `prompts`
and `docs` turns up only the upload. The `download-artifact` steps in
`priv-portfolio-pages.yml` fetch that workflow's own `site` and
`github-pages` artifacts. The workflow comment kept the upload so that "a
reviewer downloads" the tarball, but merges have had no human review gate
since 2026-11-24 (`CLAUDE.md`, "Ship without review ceremony"), and a session
that wants to see a PR's site builds it locally in ten seconds.

## Change

`pages.yml`: the upload step runs only when `github.event_name !=
'pull_request'`, so pushes to `main` and `workflow_dispatch` still keep a 7-day
copy of what the builder produced for the live tree. The build and both
checks of the built artifact (`check_pages_links.py`, `check_built_site.py`)
still run on every PR. No check name, trigger or path list changed.

## Verification

- The YAML parses, and `run_workflow_locally.py --for-changes` runs the
  workflow's steps here (run record).
- The step is skipped, not failed, on a PR, so the job's conclusion and the
  check name stay the same.
- After: on this PR's own run the step shows as skipped (0 s). On the window
  above that would have saved 4.95 of 29.2 job-minutes (17%) and about 14 s
  off each PR's wait for this check. That is a projection from the reading,
  not a second measured window. The next perf run's `ci_profile.py` should show
  the step gone from the `--steps` list for PR runs.

## Seen, but already in hand

The Prompts suite (`python3 -m unittest discover -s prompts`) took **42.4 s**
locally, and 20.1 s of that was one test,
`test_redteam.CampaignTest.test_targets_probe_times_each_suite_once`. It runs
the real `redteam.py targets`, whose `uninstalled_apps()` called
`vitest_guards()` for each of 1,087 `.ts` files. Each call re-globbed and
re-parsed every unit test in the app and made 350k `Path.resolve()` calls.
Indexing each app's tests once per scan brought `uninstalled_apps()` from
21.6 s to 0.44 s, with identical results for all 1,087 files. The suite then
took 16.9 s. PR #21282 (open, claim `redteam-guard-index`) had already made
the same fix two hours before this run reached it. This run dropped its own
copy rather than open a duplicate. If #21282 stalls, the reading above backs
its numbers.

## Not changed, ranked for the next run

1. The `priv-*` workflows: 577 of 868 job-minutes (CodeQL 325, Portfolio Pages
   104, Security gate 96). Owner rows.
2. `ventures tests` "node --test in each touched venture", 42.6 job-minutes,
   median 122 s. Its cost follows whichever venture a PR touches.
   `run_venture_tests.py --times` ranks the suites; changepoint-detector,
   league-schedule-generator and shift-roster-builder have had six to twelve
   passes already.
3. Checkout share: Page integrity 62%, Link contrast 60%, Checklist coverage
   56%, Doc references 51%. Sparse checkouts were tried for Portfolio validate
   and written up as a dead end (`ci-perf-2026-11-27-validate-media-sparse.md`).
   These smaller gates read less of the tree and have not been tried.
4. `stormwater-detention-sizer` suite: 83 s in the 2026-11-28 timing and no
   perf pass yet. It is a free tool, not a bet, so it ranks low.
5. The other non-`priv` uploads (payapps e2e report, distribute-shorts,
   retail-pilot-intel dists, shed-designer fuzz failures) are small or only
   upload on failure.
