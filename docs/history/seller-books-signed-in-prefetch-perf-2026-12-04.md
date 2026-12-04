# Seller Books: the shop pages load before the click (perf, 2026-12-04)

Item 1 of the "not changed" list in `seller-books-app-first-load-perf-2026-11-27.md`. Since that
pass the signed-in pages (`/o/$orgId/*`) load on demand, which keeps them off the sign-up screen,
but every signed-in click then waited one round trip for its page's chunk before anything drew:
the click on a shop in "Your shops" fetched `org-*.js`, and each sidebar link fetched its page's
chunk (Inventory: three files) only once clicked.

## Reading

`pnpm build` in `ventures/seller-books/apps/seller-books` on main at `6aa46378f`, `dist/client`
served by a small Node server that waits **150 ms before every response** (a phone on a fair
connection) and answers `/api/me` with a signed-in user who owns one shop and has accepted the
legal documents; every other `/api/*` call gets a 404 (the timings stop at the page's navigation
or heading, which do not wait on report data). Chromium (Playwright), a fresh context per trial,
9 trials per build:

1. open `/orgs`, wait for the shop link, pause 1.5 s (the visitor reads the list), click the shop,
   time until the shop's "Profit & loss" link is drawn;
2. pause 1.5 s, rest the pointer on the sidebar's "Inventory" link for 200 ms, click, time until
   the Inventory heading is drawn.

The script is in the run record's notes (about 50 lines; not committed).

| build  | shop click (median ms) | chunks fetched after the click | Inventory click (median ms) |
|--------|-----------------------:|-------------------------------:|----------------------------:|
| before | 213 (205 to 215)       | 1 (all 9 trials)               | 203 (200 to 225)            |
| after  | **54** (44 to 73)      | **0** (all 9 trials)           | **39** (36 to 48)           |

The first click into the books drops by about one round trip (159 ms here); a page change in the
sidebar drops by about the same. On a slower connection the saving grows with the round trip.

A signed-out visitor is unchanged: `/orgs` while signed out redirects to `/login` with the same 4
requests (120,972 bytes gz before, 120,949 after; the entry is 20 bytes smaller). The entry chunk
is 114,551 bytes gz before and 114,531 after (`platform/perf/route-closure.mjs`).

## Change

- `src/client/lib/org-pages.ts`: one loader, `loadOrgPages()`, for `routes/org.tsx`, and
  `warmOrgPages()`, which starts it and drops a failure (the click retries the import and shows
  its own error).
- `src/client/router.tsx`: the shop layout and the P&L load through that loader, and the router
  sets `defaultPreload: "intent"`, so a link starts its page's chunk when the pointer rests on it
  (50 ms) or it takes focus or a touch starts. No route has a loader or `beforeLoad`, so intent
  preloading fetches code only, never data.
- `src/client/routes/public.tsx`: "Your shops" warms the shop pages once `/api/me` says the
  visitor is signed in. That covers the three ways out of the list: open a shop, create one, try
  the sample shop.
- `src/client/lib/org-pages.test.ts` pins the loader's two export names, the router wiring, and
  that the list warms only for a signed-in visitor.

## Verification

`pnpm exec tsc -p tsconfig.json --noEmit`, `pnpm exec biome check src/client` and
`pnpm test:unit` (67 files, 689 tests) pass. Same answers: the change moves when a chunk is
fetched, not what it holds. The build has the same 15 asset files (most file names change because each
page chunk imports the entry by its hashed name), and every route's download in `route-closure.mjs`
moves by under 40 bytes gz (entry -20, org -24).

## Not changed (ranked, for the next run)

1. **The same two lines in the other bets.** No Vite app under `ventures/*/apps/` sets
   `defaultPreload` (PayApps, JobShop Quote, CMMC and E-invoice Pro use the same TanStack Router
   setup with lazy signed-in routes). Each should be measured the same way before porting, since a
   route with a `loader` would also fetch data on hover.
2. **A bookmarked shop page** (`/o/<id>/inventory` opened directly) still loads the entry, then
   `org-*.js` and the page chunk in sequence. A `modulepreload` cannot name a route chunk from the
   static `index.html`; the Worker could add a `Link` header per path, which is more machinery than
   one round trip on a cold open warrants without a measurement of how often it happens.
3. `vite.config.ts`'s comment still names `scripts/check-no-client-maps.mjs`, which does not exist
   (item 3 of the 2026-11-27 list).
