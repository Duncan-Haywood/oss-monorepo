# Seller Books: the P&L code loads while the shop list is read (perf, 2026-12-03)

Item 1 of the "not changed" list in `seller-books-app-first-load-perf-2026-11-27.md`. Since that
pass, the signed-in pages load on demand, so a signed-in user's first click from `/orgs` into a
shop waited one more round trip for `org-*.js` (layout + P&L, 7.1 kB gz) before the P&L could
render. The fix fetches that chunk as soon as `/orgs` knows the user is signed in.

## Reading (before and after)

`npx vite build` in `ventures/seller-books/apps/seller-books` at `6aa46378f` (before) and with this
change (after). A small Node server served `dist/client` (unknown paths: `index.html`) and held
**every** response 120 ms to stand in for network latency; `/api/me` answered a signed-in user with
one shop and the current documents accepted, and every other `/api/*` answered 404. Chromium
(Playwright) opened `/orgs` in a fresh context, waited for `networkidle` plus 800 ms (a person
reading the list), clicked the shop link and timed until the "Profit & loss" heading was
visible. Nine runs per build; the script is in the run record's notes (about 50 lines, not
committed).

| build  | median click → P&L heading | all runs (ms)                      | chunks fetched after the click |
|--------|---------------------------:|------------------------------------|--------------------------------|
| before | 218 ms                     | 206 216 217 218 218 221 222 226 230 | `org-*.js`                     |
| after  | **64 ms**                  | 52 53 56 60 64 65 65 72 90          | none                           |

The click is 154 ms (71%) faster at this latency; on a phone, with real round trips, the saving
is one full RTT plus 7 kB. The entry chunk is 115.23 kB gz in both builds (363.31 → 363.42 kB
raw: the dynamic import's loader). A signed-out visit to `/orgs` still lands on `/login` having
fetched only the entry, the runtime and the stylesheet (checked with the same script and `/api/me`
answering 401).

## Change

- `src/client/routes/public.tsx`, `OrgsPage`: a `useEffect` runs `import("./org")` once `useMe()`
  returns a user. Opening a shop, creating one and trying the sample shop all navigate to
  `/o/$orgId`, whose layout and index page are both in that chunk. No route loaders exist in
  this app, so nothing else runs early; the import only warms the module cache that
  `lazyRouteComponent` reads.

## Verification

- `tsc --noEmit` clean, `biome check` clean, `vitest` unit suite 685/685.
- The P&L heading renders after the click in both builds (it is what the bench waits for).

## Dead end on the way: Node's compile cache for venture suites

Before picking this, the run tried `NODE_COMPILE_CACHE` for `node --test` suites, since
`compileSourceTextModule` was the largest self-time entry (25 ms of ~150 ms) in a profile of one
`wall-framing-takeoff` CLI child. For one CLI child it helped (20-run means 161/150 ms plain vs
122/138 ms cached), but for the whole residential-takeoff suite (`node --test`, cold cache each
time, three interleaved rounds) it did not: wall 32.97/33.00/33.05 s plain vs 33.01/33.00/33.99 s
cached, user CPU 106-107 s either way. Those suites are compute-bound; module compile is noise.
Not worth wiring into `run_venture_tests.py`.

## Not changed (ranked, for the next run)

1. **Deep links into a shop** (`/o/$orgId/imports` from a bookmark) still fetch `org` and the page
   chunk in parallel after the entry; a `modulepreload` can't name them without server-side
   routing. Small, and only for returning users.
2. **Other signed-in chunks** (`imports` 8.7 kB, `tax` 10.4 kB, `inventory` 14.8 kB gz) load on
   their first click. `defaultPreload: "intent"` on the router would start them on hover; no
   loaders exist, so it would only fetch code. Measure hover-to-click time first.
3. **react-dom** is still most of the 115 kB entry (unchanged from the 2026-11-27 list).
