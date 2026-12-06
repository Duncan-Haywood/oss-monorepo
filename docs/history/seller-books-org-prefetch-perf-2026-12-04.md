# Seller Books: fetch the shop pages' code from the shop picker (perf, 2026-12-04)

Bet #5 (`ventures/seller-books/apps/seller-books`). Item 1 of the "not changed" list in
[`seller-books-app-first-load-perf-2026-11-27.md`](seller-books-app-first-load-perf-2026-11-27.md):
since the signed-in pages moved into lazy chunks, a signed-in user's first click into a shop
waited one round trip for `org-*.js` (7.1 kB gz) before the P&L could even ask for its data.

## Reading

- `node platform/perf/route-closure.mjs dist/client/assets` after `pnpm run build`: entry
  114,551 B gz; `org` adds 7,104 B and every signed-in page closes over `org` (billing 124,537,
  inventory 139,387, ...).
- Entry by source (client build with sourcemaps switched on for the reading only, bytes of
  `sourcesContent` per package): react-dom 620 kB, @tanstack/query-core 147 kB,
  @tanstack/router-core 146 kB, react-router 56 kB; the largest app file is
  `components/markdown.tsx` at 15 kB. The entry is framework; nothing app-side worth splitting.
- Every way off `/orgs` for a signed-in user (a shop link, Create, the sample shop) lands on
  `/o/$orgId`, so `/orgs` is the one place where the next chunk is known in advance.

## Change

`OrgsPage` (`src/client/routes/public.tsx`) runs `import("./org")` in an effect once the user is
known and has accepted the current legal documents (the same condition under which it shows the
shop list). It is the same specifier the router's `lazyRouteComponent` uses, so Rolldown emits one
chunk and the browser fetches it once; the built entry now has three import sites of the same
`org-*.js`. A failed prefetch is swallowed: the router's own import retries on the click as before.
Router `defaultPreload: "intent"` was not used: it would also preload on hover everywhere and run
loaders, a wider change than this page needs.

**As landed (2026-12-06).** The prefetch reached `main` through PR #21544, which put the
specifier in one place, `src/client/lib/org-pages.ts` (`loadOrgPages`, used by the router, and
`warmOrgPages`, called from the picker), with `src/client/lib/org-pages.test.ts` guarding it.
This PR's own `public.tsx` change and its specifier test were dropped as redundant. What this
record adds is the measurement below and its harness.

## Measurement

`platform/perf/seller-books-shop-click.cjs`: both builds served locally with `/api/me` mocked as
a signed-in user with one shop (other `/api/*` answer 404, so the P&L shows its error, not data),
150 ms added round-trip latency through CDP, alternating before/after runs, time from the click on
the shop link to the org layout's `<nav>` being visible.

| case | before (median) | after (median) | runs |
|---|---:|---:|---:|
| user reads the list for 1 s, then clicks | 219 ms | 62 ms | 15 each |
| click as soon as the list shows | 230 ms | 209 ms | 11 each |

The 1 s case is the usual one (the picker is a page a person reads). The no-dwell case shows no
regression: the prefetch is already in flight when the click asks for the same chunk.
Entry size: 114,551 -> 114,493 B gz (route-closure; the difference is hash noise and the
63-byte effect).

Verification: `pnpm run typecheck`, `pnpm run test:unit` (67 files, 686 tests), biome on the
changed files.

## Not changed (ranked, for the next run)

1. **P&L data after the click.** The click still waits one round trip for
   `/api/orgs/:id/reports/pnl`; `queryClient.prefetchQuery` from the picker for a single-shop user
   would hide it, but it sends a report query for a shop the user may not open. Worth it only for
   users with exactly one membership; measure on real data first.
2. **Login -> /orgs.** After sign-in the app navigates to `/orgs` and then `/api/me` runs again
   (`invalidateQueries`); a single-shop user could go straight to `/o/$orgId`. A UX change as much
   as a perf one.
3. **react-dom** remains most of the entry (unchanged from the 2026-11-27 reading).
