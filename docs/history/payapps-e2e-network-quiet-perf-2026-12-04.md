# payapps e2e: a 150 ms network-quiet wait instead of `networkidle` (2026-12-04)

Perf track. Target: `payapps (browser e2e)`, the third-largest job-minute consumer an agent may
change in a 600-run reading (`ci_profile.py --runs 600`: 11 runs, 14.7 min in `pnpm test:e2e`,
median 92 s per run). Bet #1.

## Reading

- CI step breakdown (11 jobs, 2026-12-04): `pnpm test:e2e` 74-103 s, the migrated-D1 cache
  restored (log: `Cache restored from key: payapps-e2e-d1-...`), browser install 14-27 s (that one
  is PR #21595's, not touched here).
- Local, warm D1 template, `CI=1 bash scripts/e2e-run.sh`: 46.4 s and 46.1 s for 10 specs.
  `03-phone-width` alone took 14.1-14.6 s, a third of the suite; the other nine take 1.3-4.7 s.
- Timing inside 03 (temporary `console.log` around each step): each `page.goto` took ~50 ms and
  the `waitForLoadState("networkidle")` after it ~560 ms. `networkidle` waits for 500 ms with no
  request, so 17 page loads spent ~8.5 s doing nothing. After client-side navigations it returned in
  0-1 ms: it only tracks the document's own load, so it never waited for those at all.
- Request lulls (temporary `request`/`requestfinished` tracking, 1.5 s observed per page, all 22
  checkpoints): the longest gap between the in-flight count reaching zero and the next request
  starting was 29 ms. The one later request was the sworn statement page's debounced draft `PUT`
  (818 ms, once in three runs), already beyond `networkidle`'s 500 ms, and it does not change layout.

## Change

`test/e2e/helpers.ts` gains `networkQuiet(page, quietMs = 150)`: it counts requests from the
`request`, `requestfinished` and `requestfailed` events and, after `load`, polls every 25 ms until
none is in flight and none has started or ended for 150 ms (5x the longest lull measured).
`03-phone-width.spec.ts` uses it in place of `networkidle` in both its checks. It is also stricter
after a click: it waits for the requests the click started, where `networkidle` returned at once.

## Verification

- 03 alone, three runs: 8.6, 8.7, 8.8 s (was 14.1-14.6 s).
- Whole suite, two runs: 40.4 s and 39.8 s, 10 passed (was 46.4 s, 46.1 s): about 6 s (13%) per run.
- Seeded fault: a 700 px-wide `<div>` rendered only once the WIP report's data arrives
  (`src/client/pages/wip.tsx`, reverted) fails the spec with
  `wip: page is 716px wide in a 390px window; sticking out: <div class=""> "SEEDED"`.
- `biome check test/e2e`: clean.

## Not changed, ranked for the next run

1. Browser install (14-27 s on CI): PR #21595 (headless shell only).
2. Vite dev server start (~6 s ready) and the D1 migrations re-check on the cached copy (~2 s).
3. `09-job-cost-phone`'s `networkidle` follows clicks, so it already returns at once; no gain.
4. `test/stills/capture.stills.ts` uses `networkidle` three times; it is not in CI.
