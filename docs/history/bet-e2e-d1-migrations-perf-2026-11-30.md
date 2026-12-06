# Bet e2e servers: migrated D1 reused by key (2026-11-30)

Perf track, PR #20730. Covers payapps (bet #1), jobshop-quote (#2) and seller-books (#5), the three
bets whose `scripts/e2e-server.sh` starts the app for Playwright.

## Reading

`ci_profile.py --runs 600 --top 25` (2026-11-30, 16:11Z window): `payapps CI` used 35 job-minutes in
29 jobs, and its heaviest step was `pnpm test:e2e` at 10.7 min. No perf pass had covered it before.
Step times from five green `payapps (browser e2e)` jobs, via the REST jobs API:

| step | range |
|---|---|
| `playwright install --with-deps chromium` | 17-68 s |
| `pnpm test:e2e` | 88-119 s |

In the log of job 141987058298, the step starts at 16:09:21 and "Running 8 tests" appears at
16:10:30. The eight specs then take 33 s in total. So about 69 s of the step goes to the Playwright
`webServer` coming up, which is `scripts/e2e-server.sh`.

Phases timed locally (4 cores) with a fresh `.wrangler/e2e`:

| phase | seconds |
|---|---:|
| `wrangler d1 migrations apply DB --local` (113 files) | 45.4 |
| vite dev up to `/api/health` answering | 9.6 |

The SQL is tiny. The 19 MB in `migrations/` is drizzle's `meta/` snapshots, which wrangler never
reads. The time goes on start-up. In wrangler 4.165, `executeLocally` constructs a
`new Miniflare(...)` for each `executeSql`, and `migrations apply` calls it once per migration file.
Each migration therefore pays about 0.4 s to start and dispose workerd.

## Change

In each `e2e-server.sh`:

- Key = sha256 (first 16 hex digits) of the sorted `migrations/*.sql` names, their bytes,
  `wrangler.jsonc` and `node_modules/wrangler/package.json`.
- If `.wrangler/e2e-migrated/<key>` exists, copy it into `.wrangler/e2e`. This is skipped under
  `E2E_KEEP_STATE=1` or `E2E_FRESH_D1=1`.
- `wrangler d1 migrations apply` always runs next. On a good copy it is a 2.3 s no-op that confirms
  the state, and it applies anything missing.
- After a fresh build, store the result as the template (write to `.tmp`, then `mv`). Only one key
  is kept.

The template is wrangler's own output for the same inputs, so nothing is re-implemented. The key
covers the one case wrangler's check misses: a migration edited in place, which wrangler would treat
as already applied.

CI: the `payapps-ci.yml` e2e job restores `.wrangler/e2e-migrated` with `actions/cache/restore`
(key = `hashFiles` of the migrations, `wrangler.jsonc` and the lockfile). It saves only on pushes to
main, so a pull request never writes an entry that main reads. This is the same pattern as the Pages
share-card cache. A PR that adds a migration misses the cache and pays the old cost once. The
script's own key decides whether a restored directory is used at all.

## Verification

Server setup before vite (the script with its `exec vite` line removed), cold then warm. The last
column is the sha256 of `sqlite3.iterdump()` of the D1 file, excluding the `d1_migrations` INSERT
rows, whose `applied_at` holds the run time. The ordered migration names are hashed separately and
matched too.

| app | applied | cold | warm | dump hash (cold = warm) |
|---|---:|---:|---:|---|
| payapps | 112 | 42.9 s | 2.2 s | `aebddf119cabb85e` |
| jobshop-quote | 54 | 23.1 s | 2.1 s | `2de73bfca036e715` |
| seller-books | 25 | 11.5 s | 1.9 s | `7653a95d930ae13b` |

Full payapps suite (`pnpm test:e2e`, wall clock): **95 s cold, 53 s warm**, 8 of 8 passing both
times.

## Not changed, ranked for the next run

1. **`playwright install --with-deps chromium`, 17-68 s per job.** About 31 s of the 37 s in job
   141987058298 is apt (`--with-deps`). The browser download takes about 6 s. Caching
   `~/.cache/ms-playwright` saves only the download. Dropping `--with-deps` needs proof that the
   runner image already has every library chromium-headless-shell loads.
2. **Playwright's `GitCommitInfo` timeout (3 s)** in the CI log: the HTML reporter's git probe
   times out on the blob-less clone. `captureGitInfo: { commit: false }` in `playwright.config.ts`
   would remove it, at the cost of git metadata in the report.
   (2026-12-02: it was the diff probe, not the commit one, and it cost 25-28 s on every PR, not
   3 s; fixed in `playwright-git-diff-perf-2026-12-02.md`.)
3. **vite dev cold start, about 9.6 s** to `/api/health` (dependency optimisation and the Worker
   bundle). Not cached here, because `node_modules/.vite` is keyed by vite itself and is cheap to
   rebuild.
4. **`03-phone-width.spec.ts`, 13-16 s**, the longest spec. It visits every page at phone width, and
   that visit is the test.
