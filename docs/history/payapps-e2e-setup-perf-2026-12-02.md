# payapps browser e2e: two setup costs removed (2026-12-02)

**Result:** `pnpm test:e2e` on CI went from 90/96/94 s to **48 s**, and the time to the first
test went from 49/47/50 s to **8.9 s**. Most of that is Playwright's git probe, which held each run
for about 35 s. Its log line said "timeout of 3000ms", but the timeout does not stop git's lazy
fetch. The same 10 specs pass.

Perf track. Target: the `payapps (browser e2e)` job in `payapps-ci.yml` (bet #1). In the
`ci_profile.py --runs 600` reading of 2026-12-02 (22:01 to 22:54 UTC), payapps CI was the third
largest pool consumer an agent may change (46 jobs, 48.4 job-minutes). Its heaviest step was
`pnpm test:e2e`, and `playwright install --with-deps chromium` came next (median 32 s).

## The reading (before)

I read three PR runs' job logs from that window (jobs 143834590005, 143833342616,
143826550698):

| step | 590005 | 342616 | 550698 |
|---|---:|---:|---:|
| `playwright install --with-deps chromium` (whole step) | 18 s | 26 s | 20 s |
| of which: Chrome for Testing (full browser, 186.8 MiB) download + unzip | 2.9 s | 4.0 s | 3.4 s |
| `GitCommitInfo: timeout of 3000ms exceeded ... git cat-file -e <base>^{commit}` | yes | yes | yes |

**1. The full Chrome is downloaded and never launched.** `playwright install chromium` fetches
both the Chrome for Testing build (`chromium-1243`) and the headless shell
(`chromium_headless_shell-1243`). The config's one project is `devices["Desktop Chrome"]` with no
`channel` and the default headless mode, and that runs the headless shell. Proof: with
`PLAYWRIGHT_BROWSERS_PATH` pointing at a folder that holds only `chromium_headless_shell-1243`,
`pnpm test:e2e test/e2e/02-tenant-isolation.spec.ts` passes (1 of 1, 11.1 s).

**2. Playwright's git-info plugin probes git serially before the web server starts.** In 1.63,
`runAllTestsWithConfig` adds the `playwright:git-commit-info` plugin ahead of the `webServer`
plugin, and plugin setup tasks run one after another (`lib/runner/index.js`,
`createPluginSetupTasks`). On GitHub Actions, `captureGitInfo` defaults to on for both `commit`
and `diff`. On a pull request, `gitDiff` runs `git cat-file -e <PR base>^{commit}`. The job's
checkout is blob-less (`filter: blob:none`), depth 1 and sparse, so the base commit is missing,
and in a partial clone git lazily fetches it from the promisor remote. Then come `rev-parse
--is-shallow-repository`, `git fetch origin <base> --depth=1` and `git diff <base> HEAD`, which
fetches the changed files' blobs. Each call has a 3 s timeout (`GIT_OPERATIONS_TIMEOUT_MS`).

The same sequence, timed in a CI-shaped clone (blob:none, depth 1, sparse on `ventures/payapps/`
and `.github/`, base five commits behind `main`):

| command | time |
|---|---:|
| `git cat-file -e <base>^{commit}` (lazy fetch; Playwright kills it at 3 s) | 25.8 s |
| `git rev-parse --is-shallow-repository` | 0.004 s |
| `git fetch origin <base> --depth=1 ...` | 0.63 s |
| `git diff --stat <base> HEAD` | 1.2 s |

Each run looked like it waited about 3 s. It waited much longer: in all three logs the
`GitCommitInfo` line appears 33 to 36 s after `Run pnpm test:e2e`, and the first test starts
10 to 13 s after that (the web server). In a partial clone, `git cat-file -e` hands the missing
object to a child `git fetch`. Killing the parent at 3 s does not end that child, so the call returns
only when the fetch is done. That matches the 25.8 s measured above.
That buys git metadata and a diff in an HTML report that is uploaded only when the job fails.

## The change

- `payapps-ci.yml`: `playwright install --with-deps --only-shell chromium`. `--with-deps` stays:
  the apt step mostly adds fonts (fonts-freefont-ttf, -ipafont-gothic, -wqy-zenhei, -unifont and
  others), and dropping them could shift text widths in the phone-width specs (`03`, `09`).
- `playwright.config.ts`: `captureGitInfo: { commit: false, diff: false }`. The report still names
  the commit, PR and run: `ciInfo()` reads them from `GITHUB_*` and the event file without git.

Nothing in what the tests check changes. The same 10 specs run, in the same browser binary, under
the same config.

## Verification

- Local, `CI=1 pnpm test:e2e` with the new config: 10 of 10 passed, 79.4 s wall.
- Local, headless shell only (above): passes.
- CI, this PR's `payapps (browser e2e)` job 143864312105 (read from its log, as for the before
  numbers): only `Chrome Headless Shell` is downloaded, there is no `GitCommitInfo` line, and 10
  of 10 pass.

| | before (590005 / 342616 / 550698) | after (143864312105) |
|---|---:|---:|
| `Run pnpm test:e2e` to `Running 10 tests` | 49 / 47 / 50 s | **8.9 s** |
| `pnpm test:e2e` step | 90 / 96 / 94 s | **48 s** |
| Playwright's own total | 1.5m / 1.6m / 1.5m | 46.7 s |
| browser download | full Chrome + headless shell | headless shell only (2.7 s) |
| whole job | 134 / 151 / 137 s | 120 s |

The whole job fell less than the test step because apt took 29 s in the after run, against
about 12 s before. That is mirror variance: the same packages and the same `--with-deps`. So about
40 s of wall time goes from every payapps PR e2e job.

## Not changed, ranked for the next run

1. **Other Playwright jobs on blob-less checkouts.** Any workflow that runs `playwright test` on a
   PR with `filter: blob:none` pays the same ~35 s. Grep for `playwright test` in jobs whose
   checkout uses `filter: blob:none`, and set `captureGitInfo` off in their configs (jobshop-quote
   and seller-books e2e, if and when they run in CI).
2. **apt in `--with-deps`, about 12 s.** All shared libraries are already on the runner image (only
   fonts are newly installed; the rest are upgrades). Dropping it needs proof that the
   phone-width specs give the same result without those fonts.
3. **`shed-designer-browser.yml`** installs full Chromium too, but its renders use WebGL. Check
   that the headless shell draws the same frames before adding `--only-shell` there.
4. Earlier lists (`bet-e2e-d1-migrations-perf-2026-11-30.md`): vite dev cold start (about 9.6 s),
   `03-phone-width.spec.ts` (13 to 16 s).
