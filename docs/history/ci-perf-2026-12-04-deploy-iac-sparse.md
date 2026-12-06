# CI perf, 2026-12-04: Deploy IaC check stops cloning research/, docs/ and prompts/

Perf track run. Slug `deploy-iac-ci-sparse`.

## The reading

`python3 platform/ci/ci_profile.py --runs 600 --top 20` (2026-12-04, 01:55 to
04:15 UTC, 643 jobs, 823.9 job-minutes) put one workflow in its "spends half or
more of a minute-plus job before its first real step" list:

    Deploy IaC check: median job 85s, checkout median 47s

The job runs `tofu fmt` and `tofu validate` on `platform/deploy/templates` and
`node --test platform/deploy/*.test.mjs`, but checked out the whole tree
(2.3 GB of blobs at depth 1). The last ten successful runs, read from
`actions/runs/<id>/jobs` step timestamps:

| date | job | checkout |
|---|---:|---:|
| 12-04 | 94 s | 50 s |
| 12-04 | 85 s | 47 s |
| 12-01 | 84 s | 47 s |
| 12-01 | 92 s | 56 s |
| 11-30 | 81 s | 47 s |
| 11-30 | 86 s | 47 s |
| 11-30 | 90 s | 51 s |
| 11-25 | 76 s | 32 s |
| 11-25 | 82 s | 48 s |
| 11-25 | 71 s | 43 s |

Median: job 85 s, checkout 47 s.

## What the job reads

- tofu: `platform/deploy/templates/{aws,gcp,azure}/tofu`.
- The node tests import `platform/deploy/*.mjs` and `platform/pages/build.mjs`
  (which imports `portfolio/requests`), read `LICENSE`, and build the deploy
  catalogue from **every file under `ventures/`**: `catalog.mjs` counts and
  sizes each app's files to decide what is too large for one-click deploy, so
  `ventures/` has to stay whole (dropping its `.mp3` files, 549 MB, would change
  which apps are skipped).
- Nothing reads `research/` (758 MB), `docs/` (164 MB) or `prompts/` (72 MB).

## The change

`actions/checkout` with `filter: blob:none` and a cone-mode sparse checkout of
`.github`, `platform`, `portfolio` and `ventures` (cone mode keeps the root
files, `LICENSE` among them). 1.4 GB on disk instead of 2.5 GB.

The workflow's own file joins its `paths` triggers, so a change to how it checks
out runs it (it did not before: a PR editing only this workflow ran nothing).

## Verification (same answers)

In a worktree with exactly that sparse set, against the full clone at the same
commit (`6aa46378f`):

- `node --test platform/deploy/*.test.mjs`: 43 tests, 43 pass, in both.
- `deployableApps()` JSON: same SHA-256 in both.
- `node platform/deploy/build.mjs --out=<dir>`: "1416 deployable apps, 24
  skipped" in both, and `diff -r` of the two outputs (1,462 files) is empty.

## After

This PR's own run (run 47266686950, the first the new `paths` entry started):
**checkout 44 s, job 75 s**, against a median of 47 s and 85 s before. One
sample, and inside the before range (checkout 32 to 56 s), so read it as a
small gain, not a proven one: the tree that must stay, `ventures/`, is 1.3 GB
and 43,835 of the 91,561 files, and checkout time here follows file count as
much as bytes. What is certain is the work removed: about 1 GB and 44,000
files (`research/`, `docs/`, `prompts/`) no longer fetched or written per run.
The next runs of the job on `main` will say whether the median moves.

## Not changed, ranked for the next run

1. **`ventures tests`** (74 job-minutes in the window, 28% checkout, a full
   2.3 GB clone at depth 1). Not narrowed: `eu-ai-act-risk-checker` and
   `real-estate-agent-photo-app/site` tests read `research/`, the unwired suites
   read `docs/`, and the story ventures' tests read their `.mp3` files. A
   sparse set would have to be computed from the touched ventures; worth a run
   of its own.
2. **`Portfolio validate`** (57 job-minutes, 29% checkout, full clone). It
   validates the whole portfolio and reads most of the tree; a media-only
   exclusion (`*.mp3`, `*.mp4`, 573 MB) is the candidate, after checking which
   of its ~100 steps stat or hash media.
3. **`Page integrity`** (63% checkout) is already sparse and blob-less
   (`ci-perf-2026-11-25-page-sweeps-sparse.md`); what is left is 505 MB of
   HTML, JS and JSON it reads.
4. Checked and left alone this run: `xer-schedule-check` load-and-assess is
   linear (7,600 activities: parse 26 ms + assess 179 ms; 30,400: 98 + 770 ms,
   spread across `schedule`, GC and `topoOrder`, no single hot spot); the Seller
   Books marketing site's homepage LCP is its intro paragraph at 40 to 80 ms
   (the lazy screenshots sit below the fold); `einvoice-pro`'s 319 test files
   each take 0.2 to 1.0 s, so its suite is process start-up, not a slow test.
