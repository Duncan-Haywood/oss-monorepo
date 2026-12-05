# Pages site build: the inspection artifact zips at level 1 (2026-12-05)

Perf track, version 0. No agent-workable `perf:` backlog item, and seventeen
open perf PRs already cover the bets' suites, e2e jobs and einvoice rules, so
this run took a fresh reading of the runner pool instead.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 20` (08:50 to 10:07Z,
595 jobs, 648 job-minutes): `Portfolio Pages site build` (`pages.yml`) ran
26 jobs for 25.9 job-minutes. `--steps 25` put its slowest step at
**"Upload the built site for inspection"**, median 12 s, above the build
itself (10 s). This builder deploys nothing (the workflow's header says why);
the artifact exists so a reviewer can download the site it produces.

Before, from the GitHub API: that step's duration (`completed_at -
started_at`) in the last 25 successful `pages.yml` runs:

    10 11 12 12 14 14 14 14 14 15 15 15 15 15 16 16 19 19 19 19 19 19 19 19 20

**Median 15 s**, mean 15.7 s.

## Why the upload is slow

The built site is **304 MB in 21,803 files** (6,493 `.mjs`, 5,384 `.html`,
4,174 `.txt`, ...): `python3 platform/ci/build_pages_site.py` locally, 10.3 s.
`actions/upload-artifact@v4` zips the folder at its default
`compression-level: 6` while it streams, so the step is deflate time plus
transfer. The same folder with Info-ZIP on this container (4 cores):

| level | zip seconds | archive MB |
|---:|---:|---:|
| 6 (default) | 6.54 | 87.5 |
| 1 | 3.33 | 97.7 |
| 0 (store) | 0.91 | 261.2 |

Level 1 halves the deflate time for 10 MB (12%) more to send. Level 0 would
triple the transfer and the artifact storage, so it is not the trade.

## Change

`compression-level: 1` on that step, with a comment giving these numbers.
The artifact holds the same files; only the deflate level changes, which no
check reads (nothing in the tree names `pages-site-python-builder`; grep).

## After

The PR's own `Portfolio Pages site build` run (it triggers on
`.github/workflows/pages.yml`) gives the first after number; it is recorded in
the run record under `prompts/runs/`. Expected from the table: about 3 s off a
15 s step, times ~26 jobs an hour, about 1.3 job-minutes an hour.

## Not changed, ranked for the next run

1. **Skip the upload on pull requests.** Saves the whole step (15 s per PR
   job), but the comment above the step keeps it deliberately for reviewers.
   Worth it only if someone confirms nobody downloads it; GitHub's API has no
   download count.
2. **`ventures tests`: "node --test in each touched venture"**, 19.6 min over
   13 runs, median 97 s: it is the touched venture's own suite, so the lever
   is per-suite (`run_venture_tests.py --times`, stale since 2026-11-28).
3. **Checkout share** (196 of 648 job-minutes): already tried for Portfolio
   validate and ventures tests (`ci-perf-2026-11-27-validate-media-sparse.md`).
4. **xer-schedule-check suite**: no earlier perf pass, but flat (12.5 s over
   ~90 files, none over 1.2 s; `suite_file_times.py xer-schedule-check`).
