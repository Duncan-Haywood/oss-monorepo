# Bet e2e: Playwright's git probe held the web server back (2026-12-05)

Perf track. Covers payapps (bet #1), whose `payapps (browser e2e)` job runs on every pull request
that touches the product, and the same config in jobshop-quote (#2) and seller-books (#5).
Follows `bet-e2e-d1-migrations-perf-2026-11-30.md`, whose "not changed" item 2 this closes.

## Reading

`ci_profile.py --runs 600 --top 15` (2026-12-05, 08:00-08:51Z window): `payapps CI` used 43
job-minutes in 44 jobs; `pnpm test:e2e` was its heaviest step (11.2 min over 11 runs, median 74 s).

Splitting that step by log timestamps (REST job logs) showed the tests are the smaller half. Twelve
recent green `pull_request` runs:

| run | step start → `GitCommitInfo: timeout` line | → `Running 10 tests` | tests |
|---|---:|---:|---:|
| 12 runs, range | 25.0-39.1 s | 33.4-50.9 s | 37.4-46.9 s |

The D1 template cache hit on every run (`bet-e2e-d1-migrations`), and a warm `e2e-server.sh`
start (D1 copy, `wrangler d1 migrations apply`, vite dev) takes about 8 s here. So 25-39 s went
somewhere before the server even started.

## Cause

Playwright 1.63's `runAllTestsWithConfig` adds the git-commit-info plugin *before* the webServer
plugin, and plugins set up in order. On GitHub Actions with a `pull_request` event the plugin
reads the PR base sha from the event file and runs `git cat-file -e <base>^{commit}`. The CI
checkout is depth 1 with `filter: blob:none`, so the base commit is absent and the clone is a
promisor (partial) clone: git lazily fetches the missing object from GitHub instead of failing.
Playwright's 3 s timeout reports the overrun but does not end the wait in practice.

Reproduced here with a CI-shaped clone (`git fetch --filter=blob:none --depth=1`, cone sparse
checkout of `.github` and `ventures/payapps`): `git cat-file -e <main~1>^{commit}` alone took
21.86 s; the other git calls (`log -1`, `fetch --depth=1`, `diff`) took under 1 s each.

## Change

`captureGitInfo: { commit: false, diff: false }` in the three bet configs
(`ventures/{payapps,jobshop-quote,seller-books}/apps/*/playwright.config.ts`; the stills configs
spread these). Only the HTML report's commit/diff metadata goes; the Actions run page already
names the commit, and the failure-report upload (backlog P119) keeps screenshots and
error-context.md. Locally the plugin was already inert (it only runs when it detects CI), so
agent sessions see no change. jobshop-quote and seller-books have no e2e job in CI today; the
same line keeps the delay out when one is added.

## Verification

Fresh CI-shaped clone per run, `pnpm test:e2e` with `GITHUB_ACTIONS=true`, `CI=true` and an event
file whose base is a `main` commit the clone lacks; seconds from start:

| config | base | `Running 10 tests` | result |
|---|---|---:|---|
| main's | main~6 | 38.5 | 10 passed |
| edited | main~6 | 9.9 | 10 passed |
| main's | main~9 | 33.9 | 10 passed |
| edited | main~9 | 9.8 | 10 passed |

Same ten tests, same result; about 24-29 s less per payapps e2e job on a pull request (the CI
range above predicts 25-39 s). The CI number on this PR's own `payapps (browser e2e)` job is the
after reading to check.

## Not changed, ranked for the next run

1. **`playwright install --with-deps chromium`, ~16 s** (today's run: ~10 s apt, ~5 s download).
   apt installs 9 fonts packages the ubuntu-26.04 image lacks (CJK, unifont, xfonts) and upgrades
   mesa/libdrm/libasound. Skipping it changes the fonts the phone-width specs measure, so it needs
   a check that no spec renders those scripts first. `--only-shell` would skip the full Chrome for
   Testing download (~3 s) since the suite runs headless.
2. **`03-phone-width.spec.ts`, 14.4 s**, the longest spec (unchanged from 2026-11-30).
3. **vite dev cold start, ~6 s locally** (dependency optimisation and the Worker bundle).
