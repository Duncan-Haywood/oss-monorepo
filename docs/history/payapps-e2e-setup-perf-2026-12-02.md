# payapps browser e2e: two setup costs removed (2026-12-02)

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

So every PR run waits at least 3 s, plus about 2 s for the fetch and the diff, before Vite starts.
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
- After numbers: this PR's own `payapps (browser e2e)` job. Read them from its log:
  `Downloading Chrome for Testing` should be gone, as should the `GitCommitInfo` line.

Expected saving: about 3.4 s of download and about 5 s of git per PR e2e job, roughly 8 s of a
job whose median is about 2.5 min. A small win, on a job that runs on most payapps PRs.

## Not changed, ranked for the next run

1. **About 33 to 36 s between `Run pnpm test:e2e` and the git probe** in all three logs, before
   any plugin runs. In 1.63 that window is the in-process test load (`createLoadTask`, which
   transforms the specs and their imports). The web server, migrations included (warm D1, about
   2 s), comes after it. Locally the whole suite is 79 s, so this is CI-specific or cold-cache.
   Profile it with `DEBUG=pw:*` or phase timestamps on a runner before changing anything.
2. **apt in `--with-deps`, about 12 s.** All shared libraries are already on the runner image (only
   fonts are newly installed; the rest are upgrades). Dropping it needs proof that the
   phone-width specs give the same result without those fonts.
3. **`shed-designer-browser.yml`** installs full Chromium too, but its renders use WebGL. Check
   that the headless shell draws the same frames before adding `--only-shell` there.
4. Earlier lists (`bet-e2e-d1-migrations-perf-2026-11-30.md`): vite dev cold start (about 9.6 s),
   `03-phone-width.spec.ts` (13 to 16 s).
