# Playwright's PR git diff on a blobless clone (2026-12-02)

Perf track, claim `playwright-git-info`. Affects `payapps CI` › `payapps (browser e2e)` (bet #1) on
every pull request. The same one-line setting is in jobshop-quote's and seller-books' configs, whose
e2e suites have no CI job yet.

## Reading

`ci_profile.py --runs 600 --top 25` (2026-12-02, 06:37Z to 07:55Z): `payapps CI` used 49.0
job-minutes; its heaviest step was `pnpm test:e2e` at 13.3 min over 13 jobs, median 82 s. The
migrated-D1 cache from PR #20730 was hitting (`Cache hit for: payapps-e2e-d1-e6b6…`), so that was not
the gap.

Time from the step's start to Playwright's `Running 10 tests`, read from job logs:

| job | event | to `Running` | tests | step |
|---|---|---:|---:|---:|
| 143161784515 | push to main | 12.4 s | 47 s | 60 s |
| 143159732388 | push to main | 12.5 s | 46 s | 59 s |
| 143293725675 | pull_request | 37.1 s | 45 s | 82 s |

Only the PR runs print `GitCommitInfo: timeout of 3000ms exceeded while running "git cat-file -e
<base sha>^{commit}"`, 27 s into the step.

## Cause

Playwright 1.63's `gitCommitInfoPlugin` runs after the web server is up and, on GitHub Actions with a
`pull_request` event, computes `git diff <base> HEAD` for the HTML report. It first runs
`git cat-file -e <base>^{commit}`. The job's checkout is depth 1 with `filter: blob:none`, so the base
commit is missing and git lazily fetches it from the promisor remote, which pulls history. The
"3000 ms timeout" is only reported after the fact (`spawnAsync` does not kill the child), so the
whole fetch is waited on.

Reproduced here: a fresh `git clone --filter=blob:none --depth=1 --sparse` of this repository, then
the same command against `main~3`: **28.4 s** (the follow-up `fetch --depth=1` 0.6 s, `diff` 1.4 s).

## Change

`captureGitInfo: { diff: false }` in the three bets' `playwright.config.ts` (the stills configs
spread from them). The commit block (`git log -1`, `rev-parse`) stays, since HEAD is present and it
is instant. The diff was only ever shown in the HTML report, which CI uploads on failure only, and
the PR page has the same diff.

## Verification

Playwright itself, on a fresh blobless depth-1 sparse clone each time, with `GITHUB_ACTIONS=true`
and a `pull_request` event file whose base is `main~4`, running one spec against a dead
`E2E_BASE_URL` (so the time is set-up only):

| config | wall |
|---|---:|
| before | 31.4 s, 39.3 s |
| after | 1.22 s, 1.19 s |

Full payapps suite locally with the change (`CI=1 pnpm test:e2e`): 10 of 10 passing, 52.9 s.
`playwright test --list` loads all six configs (39, 35 and 10 e2e tests; one still each), and Biome
passes on the three changed files. Expected in CI: PR e2e jobs drop from about 82 s to about 57 s,
the same as main's.

## Not changed, ranked for the next run

1. **`playwright install --with-deps chromium`, 15-18 s per job** (item 1 of
   `bet-e2e-d1-migrations-perf-2026-11-30.md`); mostly apt.
2. **Spec 03 (phone width), 15 s of the 45 s of tests.** It walks the first-pay-app path at phone
   width; the rest average 3 s.
3. **Other Playwright users in CI**: none today. If jobshop-quote or seller-books get an e2e job,
   they already carry the setting.
