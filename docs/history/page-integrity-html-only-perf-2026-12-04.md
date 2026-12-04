# Page integrity: check out only the HTML it reads (2026-12-04)

Perf track, version 0. `Page integrity` (`.github/workflows/page-integrity-ci.yml`)
runs on every PR that touches a venture page (`ventures/**/*.html`), which
includes every bet's front-door and SEO pages. Its checkout was most of the job.

## Reading (before)

`python3 platform/ci/ci_profile.py --runs 600 --top 15` (2026-12-04, 14:38 to
17:53 UTC): `Page integrity`, 11 jobs, 9.3 job-minutes, **median job 53 s**,
62% of it checkout, the highest checkout share of any listed workflow. From the
cached jobs payload, successful jobs only (n = 9): checkout step 29 to 35 s,
**median 32 s**; job 48 to 59 s.

The checkout was already blob-less and sparse
(`ci-perf-2026-11-25-page-sweeps-sparse.md`): everything except `research/`,
`docs/`, `prompts/` and binary media. That list has grown to **46,128 files**
(`git ls-files ventures platform portfolio .github` minus the media
extensions), and blob-less checkout costs about 0.7 ms a file on GitHub's
runners whatever the size (`ci-perf-2026-11-25-validate-sparse.md`), which
predicts the ~32 s seen.

## What the job reads

Two steps:

- `node platform/webcheck/check_pages.mjs` walks `ventures/` and reads every
  `*.html` file; `page-integrity.mjs` checks the string it is handed and opens
  no other file (it spawns `node --check` on a temp file for a script that
  fails the in-process parse).
- `node --test platform/webcheck/*.test.mjs`: fixtures under
  `platform/webcheck/fixtures/`, `ventures/*/index.html` and
  `ventures/*/site/index.html` (`inline-script-braces.test.mjs`), and git
  history through `history-blob.mjs`, which skips on a shallow clone as before.

The workflow's own `pull_request.paths` already says the same thing: it fires
on `ventures/**/*.html` and `platform/webcheck/**` only.

## Change

Non-cone patterns `/*`, `!/*/`, `/.github/`, `/platform/webcheck/`,
`/ventures/**/*.html`: the root files, then nothing below the root except the
three paths read. **5,913 files** in a local `git sparse-checkout set
--no-cone` worktree of `6aa46378f` (46,128 before, -87%).

## Verification

In that sparse worktree and in the full tree, same commit:

| step | full tree | sparse tree |
|---|---|---|
| `node --test platform/webcheck/*.test.mjs` | exit 0, 66 tests, 66 pass, 0 skipped | exit 0, 66 tests, 66 pass, 0 skipped (output identical bar `duration_ms`) |
| `node platform/webcheck/check_pages.mjs` | exit 0 | exit 0, output **byte-identical** (`cmp`) |

## After

This PR's own run (job 145252961015, 2026-12-04 18:03 UTC): checkout
**10 s** (median 32 s before), job **32 s** (median 53 s before), 66/66 checker
tests and "5705 pages checked, all sound." One run, so the next perf run should
take the median over a 600-run window again.

## Not changed (ranked for the next run)

1. **`sibling-links-ci.yml`** keeps the same wide list (38k+ files, 25 s
   checkout in the 2026-11-25 reading). It runs `platform/pages/siblings.mjs`,
   which imports Pages build code, so its read set needs a trace, not a grep.
2. **`Portfolio validate`** (73 job-minutes, 48 s checkout median of 206 s):
   a sparse checkout was tried and did not pay at 58k files
   (`ci-perf-2026-11-25-validate-sparse.md`); the job runs ~100 steps over most
   of the tree.
3. **`einvoice-preflight CI` browser-test** (117 s median `node --test`):
   `rules/rules.test.mjs` is 34 s of it locally, and PRs #21532 and #21564
   are already on the rule-context evaluation that costs it.
4. **`ventures tests`**: the residential-takeoff suite (bet #6) is flat, 214
   files, the slowest 6.2 s; open-house-plans takes 62 s in CI only because
   it shares the runner with five other suites (14.7 s alone).
