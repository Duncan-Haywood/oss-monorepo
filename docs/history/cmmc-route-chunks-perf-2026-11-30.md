# CMMC Workspace: the dashboard stops downloading the control catalog (perf, 2026-11-30)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #4 (`portfolio/monetization/bets.md`),
`ventures/cmmc/apps/cmmc`. The 2026-11-27 pass (`cmmc-app-first-load-perf-2026-11-27.md`) made every
signed-in tab a lazy chunk. Since then the dashboard, the first screen after sign-in, had grown
cross-page imports that pulled other pages' code into its chunk. No agent-workable `perf:` backlog
item; the CMMC unit tests (86 files, 4.6 s), typecheck (5 s) and build (under 1 s) were already fast,
so the client's route weight was the better target.

## Reading

`pnpm build` in `ventures/cmmc/apps/cmmc`, then
`node platform/perf/route-closure.mjs dist/client/assets`: for each lazy route, the gzip -9 bytes of
the route chunk plus everything it statically imports (the entry included). Before is a clean
`origin/main` (`f8d4bea03`) in a worktree; after is this branch. Same tool, same machine.

Two chains did the damage:

1. `Dashboard.tsx` imported `DeadlineList` from `views/Affirmations.tsx`, so opening the dashboard
   downloaded the whole Affirmations page (forms, calendar-feed and reminder settings).
2. `Dashboard.tsx` imports two constants from `shared/internal-audits.ts`, which imported
   `addMonths` from `shared/security-policies.ts`, which imports the control library
   (`shared/controls`: all 110 NIST SP 800-171 requirements and their objectives, about 10 kB
   gzipped). `shared/personnel.ts` also imports `controlById`, which the dashboard never calls, but
   the bundler kept a bare `import "./controls"` because the library builds its lookup tables with
   top-level calls (`ROWS.map`, `new Map`, the CSV-import phrase tables) it cannot prove pure.

## Change

- `DeadlineList` (with `dueText` and its colour table) moved to `views/DeadlineList.tsx`; Affirmations
  and Dashboard both import it from there.
- `addMonths` moved from `shared/security-policies.ts` to `shared/calendar-date.ts` (no imports);
  `security-policies.ts` re-exports it, and the five shared modules that only needed the date sum
  (`internal-audits`, `calibration`, `document-control`, `incident-response`, `management-review`)
  import it from `calendar-date`. The worker's import is unchanged (it goes through the re-export).
- `vite.config.ts`: the client build declares `src/shared/controls/*` free of side effects
  (`treeshake.moduleSideEffects`, a function returning `false` for those files and `undefined`,
  the bundler's default, for every other module). An import of the library whose bindings nobody
  uses now drops; a module that uses any binding still gets all its statements, the table-building
  loops included.

## Result (gzip bytes per route, entry included)

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 89583 | 89556 | -27 |
| Affirmations | 106135 | 94856 | -11279 |
| Assets | 111837 | 112111 | +274 |
| Audits | 120769 | 119699 | -1070 |
| Billing | 92507 | 92477 | -30 |
| Controls | 109834 | 109568 | -266 |
| Dashboard | 116212 | 100098 | -16114 |
| Documents | 116306 | 115250 | -1056 |
| Gauges | 117661 | 116723 | -938 |
| Incidents | 109790 | 98497 | -11293 |
| Ncrs | 113883 | 114131 | +248 |
| People | 114271 | 113703 | -568 |
| Poam | 106646 | 106435 | -211 |
| Policies | 105713 | 102981 | -2732 |
| Providers | 111067 | 110857 | -210 |
| Quality | 98032 | 98004 | -28 |
| Reviews | 95608 | 95579 | -29 |
| Settings | 91353 | 91324 | -29 |
| Ssp | 90139 | 90110 | -29 |
| Suppliers | 113008 | 113253 | +245 |
| total | 243930 | 243683 | -247 |

The dashboard route goes from 26.6 kB above the shared entry to 10.5 kB (-16.1 kB gzipped, -14%
of its whole download). Affirmations and Incidents each lose 11.3 kB (the catalog, which neither
page uses). Assets, Ncrs and Suppliers gain about 0.25 kB each: the catalog chunk was re-split
(`level2` now its own chunk), so a little shared code moved between files. Total JavaScript: -0.25 kB.

## Verification

- Same answers: the control library, `personnel` and `security-policies` were bundled with rolldown
  twice, with and without the side-effect setting, and an entry that calls `planImport` (Level 1 and
  2) on a mixed CSV, `parseStatus`, `resolveControlId`, the catalog sizes (15 / 110), `controlById`,
  `TRAINING_INFO`, `familyRequirements` and `addMonths("2026-08-31", 6)` produced byte-identical JSON
  (3,153 characters) from both bundles.
- The built client still carries the phrase tables and the `L1_BY_NIST` loop (`grep` of the
  `sheet-import` chunk).
- `pnpm exec biome ci .`, `pnpm typecheck`, `pnpm test:unit` (86 files, 857 tests) and
  `pnpm test:worker` (39 files, 250 tests) pass.

## Not changed (ranked, for the next run)

1. Seven routes still download the `level2` catalog chunk for the CSV/sheet importers
   (`sheet-import` resolves control ids against it). Importers are opened rarely; loading
   `sheet-import` on the click that opens an import panel would save about 10 kB on Assets,
   Controls, Documents, Gauges, Ncrs, People, Providers and Suppliers.
2. The entry is 89.6 kB gzipped (React, TanStack Query, the auth screens, the Sample banner). Not
   measured for what could move out.
3. Bytes only: no CPU profile or page-bench run, because the dashboard needs a signed-in Worker with
   D1 to render.
