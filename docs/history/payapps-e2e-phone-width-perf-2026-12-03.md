# payapps browser e2e: the phone-width spec checks its pages six at a time (2026-12-03)

Perf track, prompt 0. Bet #1 (pay-app billing, `ventures/payapps/apps/payapps`).

## The reading

`python3 platform/ci/ci_profile.py --runs 500 --steps 25` (2026-12-03, 15:30 to 16:49 UTC):
`payapps CI / payapps (browser e2e) / Run pnpm test:e2e` was the largest bet step in the
pool, 13.9 job-minutes over 12 runs, median 80 s. Every payapps PR runs it.

Locally (`pnpm test:e2e`, 4-core container, D1 template warm as in CI), the suite took
**50.9 s**: about 9 s server start-up (D1 copy, wrangler, `vite dev` ready in 6.5 s) and
41 s of specs. One spec, `03-phone-width.spec.ts`, took **14.9 s**, 36% of spec time.

## The profile

Timestamps around each `goto` and each `waitForLoadState("networkidle")` in that spec
(temporary `console.log`s, removed):

| phase | ms |
|---|---:|
| sign-up, job, rows, pay app (everything before the sub-page loop) | 4,253 |
| each of 17 sub-pages: `goto` | 54 to 88 |
| each of 17 sub-pages: `networkidle` | 559 to 662 |

`networkidle` waits for 500 ms with no requests, so 17 pages paid ~10.4 s of fixed idle
time one after another. The pages are independent reads of the same signed-in company.

## The change

The 17 sub-pages (6 job pages, 11 company pages) are now checked in their own tabs of the
same browser context (same cookies, viewport, `isMobile`, touch), six tabs pulling from one
queue. Each page still waits for `networkidle` and runs the unchanged
`expectNoSidewaysScroll` with its own label. Nothing else in the spec moved; `workers: 1`
in `playwright.config.ts` stays (one server, one D1).

## Verification

- `03-phone-width.spec.ts` alone, three runs: 15.6 s before; **7.2, 7.4, 7.5 s** after.
- Full suite, warm: **50.9 s before, 42.3 s after**, 10/10 passed.
- Seeded fault: an init script on the tabs added a 900 px `<div>` to `/wip` only. The spec
  failed with `wip: page is 900px wide in a 390px window`, so a failure in any tab still
  fails the test and names the page. Fault removed.
- `biome check` on the file: clean.

CI after-number: the e2e step on this PR's own run (see the PR body).

## Not changed, ranked for the next run

1. **`playwright install --with-deps chromium`** in the same job: median 22 s but 11.3
   job-minutes over 12 runs, one run 5 min 46 s and one 1 min 35 s (apt mirror). Caching
   `~/.cache/ms-playwright` keyed on the Playwright version would save the download, not the
   `apt-get` part that produced the outliers. Worth a measured try.
2. `09-job-cost-phone.spec.ts` (4.4 s) and `01-first-pay-app` (4 to 5 s) use the same
   `networkidle` pattern on fewer pages; little left to overlap.
3. Running specs on two workers: every spec signs up its own company, but they share one
   `workerd` and its local D1; the config comment says one worker on purpose. Not tried.
