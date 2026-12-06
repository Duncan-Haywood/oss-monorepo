# Pay apps: the WIP schedule and the submittal log stop downloading code they don't run (perf, 2026-12-04)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #1 (`portfolio/monetization/bets.md`),
`ventures/payapps/apps/payapps`. There was no agent-workable `perf:` backlog item, and the security queue
had nothing to claim (100 alerts, all claimed). Earlier passes on this app looked at the project page, the
org page, the service worker and zod on the timesheets page. No pass had read the WIP or submittal
routes.

## Reading

`pnpm build`, then `node platform/perf/route-closure.mjs dist/client/assets`. It reports the gzip -9 bytes
of each lazy route chunk plus everything it imports statically, the entry included. Before is
`origin/main` at `6aa46378f`. After is this branch. Both were measured with the same tool on the same
machine.

- **`wip`** (the work-in-progress schedule across jobs, the page a contractor sends to a surety) was
  25.4 kB above the entry. Of that, 13.8 kB was the whole job-cost *page*, plus the vendor, estimate
  and insurance-requirement chunks that page needs. `pages/wip.tsx` imported `JOB_COST_NOTE` and
  `overUnderText` from `pages/job-cost.tsx`, which is the "page imports another page for one helper"
  pattern.
- **`submittals`** was 79 kB above the entry. `StampReader` and `SubmittalImport` imported the PDF stamp
  reader (`@shared/submittal-stamp`) and the register-file reader (`@shared/submittal-import-file`:
  PDF, XLSX and CSV) at the top level. Both are called only from an async handler after someone picks
  a file.
- zod (`schemas`, 24 kB) on `certified-payroll` and `sworn-statement` was checked and left alone. Both
  pages call `safeParse` live on every edit, so they need it.

## Change

1. `JOB_COST_NOTE` and `overUnderText` moved, unchanged, to `src/client/lib/job-cost-text.ts`. Both
   pages import them from there.
2. `readStamp` and `importRegisterFile` are now loaded with `await import(...)` inside the handlers
   that already awaited them. Only types are imported at the top.
3. On its own, change 1 made Rolldown split react-query and `ErrorText` out of the entry into a
   new `error` chunk: +1.0 kB gz and one more request on every page. This is the same failure that the
   2026-11-30 lien-panel pass fixed for the router. The fix is the same as well: `vite.config.ts`'s
   existing `api` group now also takes `components/error.tsx`, `@tanstack/react-query` and
   `@tanstack/query-core`. The entry still loads 2 files. With the group, no extra chunk is built and
   every route gets slightly smaller.

## Result (gzip bytes per route, entry included)

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 119259 | 118924 | -335 |
| billing | 122276 | 121938 | -338 |
| cash | 171881 | 171544 | -337 |
| certified-payroll | 211136 | 210799 | -337 |
| crews | 124416 | 124084 | -332 |
| daily-reports | 143680 | 143314 | -366 |
| documents | 153655 | 153272 | -383 |
| estimates | 162074 | 161861 | -213 |
| insurance | 160738 | 160344 | -394 |
| job-cost | 143191 | 143006 | -185 |
| org | 195554 | 195138 | -416 |
| osha-log | 129398 | 129047 | -351 |
| pay-app | 253894 | 253583 | -311 |
| price-list | 140525 | 140313 | -212 |
| project | 264130 | 263825 | -305 |
| quickbooks | 124339 | 124003 | -336 |
| sub-insurance | 157258 | 156879 | -379 |
| submittals | 198597 | 186422 | -12175 |
| sworn-statement | 154086 | 153734 | -352 |
| team | 122943 | 122586 | -357 |
| timesheets | 124784 | 124434 | -350 |
| tm-sign | 125525 | 125188 | -337 |
| tm-tickets | 150267 | 149911 | -356 |
| total | 684669 | 685555 | +886 |
| vendors | 121963 | 121612 | -351 |
| wip | 144660 | 121255 | -23405 |

The WIP schedule goes from 25.4 kB above the entry to 2.3 kB (-23.4 kB gz, -16% of its whole
download). The submittal log loses 12.2 kB (-6%) because `pdf`, `ocr` and `misread` are no longer on its
first load. Every other route is 0.2 to 0.4 kB smaller because of the chunk group. Total JavaScript
grows by 0.9 kB. Those are the two new on-demand chunks (`submittal-stamp`, `submittal-import-file`),
which are fetched only when a file is read.

## Verification

- `pnpm typecheck` passes. `pnpm test:unit` passes: 234 files, 2369 tests.
  `test/unit/submittal-import-ui.test.tsx` drives a CSV through `SubmittalImport` and checks the preview
  and the request body, so it exercises the new on-demand import path end to end in happy-dom.
- `biome check` is clean.
- The text moved without edits (same string, same function body), so the WIP page renders exactly
  as before.

## Not changed (ranked, for the next run)

1. **`submittals` still loads `text`, `reader` and `xlsx` (~20 kB gz) statically.** Something other than
   the two components still reaches them, probably the `attachments` or `schedule` chain. Trace it with
   `route-closure.mjs` and the chunk's `from"./..."` list.
2. **`project` (264 kB) and `pay-app` (254 kB)** are still the heaviest routes. Each pulls `xlsx`,
   `insurance-*` and `job-cost` helpers statically. These have been worked on before
   (`payapps-project-page-*`), so expect smaller wins.
3. zod on `certified-payroll` and `sworn-statement` is needed. A lighter validator would be a rewrite,
   not a perf fix.
