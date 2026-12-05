# Pages tests: share cards drawn off-thread, offline gzip once per asset (2026-11-30)

Perf track, `perf/0`. Target picked from a fresh runner-pool reading.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`, 2026-11-30
07:04Z to 08:12Z): 744 jobs, 1154.4 job-minutes, checkout 348.5. Largest
consumers: CodeQL 407.8 min, Portfolio Pages 183.2 min (heaviest step "Test
the site builder", 60.5 min), Security gate 157.5 min. The checkout-heavy
ones (CI policy 88%, Conflict markers 82%, Security gate 60%) are `priv-*`
workflows, owner-gated, and the one open perf backlog item (P063) is an
owner row. So the target is the site-builder suite again.

The step in CI: 117 s and 170 s in the two of the last fifteen Portfolio
Pages runs that ran it (`gh api .../actions/runs/<id>/jobs`, step times).

Per file, locally (4 cores, every file of `node --test "*.test.mjs"
"cloudflare/*.test.mjs"` timed alone, four at a time): `build.test.mjs` 363 s,
`custom-domain.test.mjs` 81 s, then nothing over 14 s. The whole suite is
369 s wall, so `build.test.mjs` is the critical path. That cold number draws
share cards; CI restores a warm `test-share-cards-*` cache, so the numbers
below use a warm `PAGES_CARD_CACHE` (warmed by one run of the file itself:
a standalone `buildSite` at a different base URL keys every card differently
and warms nothing for the suite).

Warm `build.test.mjs`, CPU profile of the test process
(`node --cpu-prof build.test.mjs`): 169 s wall, 3 m 10 s user, so about
one core busy on a four-core box. The shared build is the first test's
107 s; the tests after it take about 62 s, one after another, led by:

| test | warm |
|---|---:|
| a tool or category with a documented external-call exception gets the exception footer on its share card | 12.7 s |
| no page still points at the placeholder origin | 7.7 s (the first full read of every text file; later tests reuse it) |
| changing the worker itself changes the cache name | 6.8 s (reads the site twice on purpose, see its comment) |
| a category's offline bundle stays small enough to fetch on mobile data | 5.7 s |

The share-card test called `renderCard` (about 85 ms each) about 107 times
on the test thread: each exception tool's card twice (exception footer and
default footer) plus the 22 category cards. The offline-bundle test gzipped
each asset at level 9 one `await` at a time, and an asset listed in several
category bundles was gzipped once per bundle.

## Change

`platform/pages/build.test.mjs` only; no builder code changed.

- **Share-card test**: every expected card is drawn up front by
  `renderCardsOnWorkers`, a pool (one thread per core) of the build's own
  `share-worker.mjs`, which calls the same `renderCard` with the same
  options. The comparisons and their messages are unchanged and run in the
  same order.
- **Offline-bundle test**: each distinct asset is gzipped once, eight at a
  time (`mapLimit` from `share.mjs`; zlib's async gzip runs on the libuv
  pool), and the per-category sums add the stored sizes. Same numbers summed,
  same assertions.

## Verification

- Same answers: a worker-drawn card is byte-identical to `renderCard` on the
  main thread for three option sets, and two footers still draw different
  bytes (a scratch script driving `share-worker.mjs`). Both tests compare the
  build's files against those bytes exactly as before, and the offline sums
  are asserted equal to `addOfflineSupport`'s `bundleBytes`.
- Before/after, interleaved on the same machine, warm card cache, `node
  --test build.test.mjs` (the before file was `git show HEAD:` beside it):

| run | file wall | offline-bundle test | share-card test | failures |
|---|---:|---:|---:|---:|
| before 1 | 174 s | 6.66 s | 12.89 s | 0 |
| after 1 | 158 s | 2.24 s | 5.25 s | 0 |
| before 2 | 158 s | 7.00 s | 12.29 s | 0 |
| after 2 | 158 s | 2.13 s | 6.25 s | 0 |

The two tests went from 19.4 s to 7.9 s on average (11.5 s saved, 59%).
File wall moved 166 s to 158 s on the mean, within run-to-run noise of about
±8 s, so read the per-test numbers as the measurement.

## Tried and dropped

`--max-semi-space-size=64` on a warm standalone build: 74.7/74.7 s against
70.9/73.2 s, about 3%, inside the noise. Not pursued (it would also need a
`priv-*` workflow change to reach the suite).

## Not changed, ranked for the next run

1. **The shared build in the suite is ~1.5x a standalone build** (107 s under
   the profiler, beside the determinism child build, against 72 s alone). The
   child build is that test's whole point; earlier overlap experiments
   (`pages-test-perf-2026-11-06-concurrent-shared-builds.md`) found the
   cores already split. A cheaper determinism check would need the build's
   module-level state made re-entrant first.
2. **Engineering page runs its own `git log --name-only -n600`** (0.9 s per
   build) when `loadUpdates` already runs the same log for 2,500 merges (3.0
   s). Handing the updates merges to `buildEngineeringPage` would save ~0.9 s
   per build, three builds per suite run; it means reordering the two pages
   in `buildSiteInner`.
3. **The other slow post-build tests** (placeholder origin 7.7 s, worker cache
   name 6.8 s) are mostly the first full read and the deliberate second
   hashing pass; moving them only moves the read.
4. The checkout-heavy guards (CI policy, Conflict markers, Security gate)
   remain the largest pool-wide lever and are `priv-*`.
