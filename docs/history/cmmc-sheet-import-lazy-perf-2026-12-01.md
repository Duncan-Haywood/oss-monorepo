# CMMC workspace: seven import panels stop downloading the control catalog (2026-12-01)

Item 1 of the "not changed" list in `cmmc-route-chunks-perf-2026-11-30.md`: seven routes of the
CMMC + ISO 9001 workspace (bet #4, `ventures/cmmc/apps/cmmc`) downloaded the Level 2 control
catalog because of their "Import from a spreadsheet" panels, though none of those panels matches a
requirement id.

## Reading (before)

`pnpm build` in `ventures/cmmc/apps/cmmc` on main at `abc0ddfa6`, then
`node platform/perf/route-closure.mjs dist/client/assets` (each lazy route's full download, entry
included, gzip -9). Assets, Audits, Documents, Gauges, Ncrs, People and Suppliers each listed the
`level2` chunk (8.4 kB gz) and `sheet-import` (4.4 kB gz).

The earlier note named `sheet-import` as the cause. It was half of it: moving the two pure helpers
the panels use (`gridToCsv`, `looksLikeWorkbook`) out of `sheet-import.ts` alone saved about 150
bytes, because each shared reader (`assets-import.ts`, `suppliers-import.ts`, `gauges-import.ts`,
`ncr-import.ts`, `ca-import.ts`, `personnel-import.ts`, `documents-import.ts`) imported
`parseCsv` and the two size limits from `controls/csv-import.ts`, which builds the Level 1 and
Level 2 id tables at module level. `vite.config.ts` marks `src/shared/controls/*` free of side
effects, but a module whose bindings are used keeps all its statements, so the catalog came along.

## Change

- `src/shared/controls/csv-parse.ts` (new, no imports): `parseCsv`, `IMPORT_MAX_BYTES`,
  `IMPORT_MAX_ROWS`, moved verbatim from `csv-import.ts`, which imports and re-exports them, so the
  worker, the control and POA&M importers and the tests are unchanged.
- `src/shared/controls/sheet-csv.ts` (new, no imports): `gridToCsv` and `looksLikeWorkbook`, moved
  verbatim from `sheet-import.ts`, which re-exports them.
- The seven readers import from `csv-parse`; the seven panels (`AssetImport`, `CaImport`,
  `DocumentImport`, `GaugeImport`, `NcrImport`, `PeopleImport`, `SupplierImport`) from `sheet-csv`.
  `ControlImport`, `PoamImport` and `CrmImport` keep `sheet-import`: they rank sheets by requirement
  ids and need the catalog.
- `src/shared/controls/csv-parse.test.ts` pins it: both new files import nothing, the old modules
  re-export the same function objects (`toBe`), and each of the fourteen files takes its helpers from
  the catalog-free module.

## Result (gzip bytes per route, entry included)

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 89721 | 89739 | +18 |
| Assets | 112278 | 102044 | -10234 |
| Audits | 119865 | 109638 | -10227 |
| Documents | 115420 | 105188 | -10232 |
| Gauges | 116893 | 106656 | -10237 |
| Ncrs | 115441 | 105213 | -10228 |
| People | 113870 | 103634 | -10236 |
| Suppliers | 113421 | 103190 | -10231 |
| Controls | 110143 | 110366 | +223 |
| Poam | 106603 | 106827 | +224 |
| Providers | 111026 | 111250 | +224 |
| other 9 routes | | | +15 to +17 each |
| total | 246377 | 246600 | +223 |

Seven routes a quality or compliance manager opens weekly drop 10.2 kB gzipped each (about 9% of
the route's whole download). Controls, Poam and Providers, which do need the catalog, gain 0.22 kB:
the helpers are now their own small chunk, one more request on those pages.

## Verification

- Same answers: the moved blocks were diffed against `git show HEAD:` of the old files (blank lines
  ignored): identical. The re-exports are the same function objects, pinned by the new test.
- The public site (`apps/cmmc-site`) ships the app's CRM reader as flat browser files
  (`browserCrmModules`, which follows imports); `crm-lib-csv-parse.js` and `crm-lib-sheet-csv.js`
  join that set, and `test/crm-reader.test.mjs` lists them (CI caught it; 305 site tests pass).
- `pnpm exec biome ci .`, `pnpm typecheck`, `pnpm test:unit` and `pnpm test:worker` pass: unit
  89 files, 901 tests (16 of them new); worker 42 files, 268 tests.

## Not changed (ranked, for the next run)

1. The entry is 89.7 kB gzipped (React, TanStack Query, the auth screens, the Sample banner). Still
   not measured for what could move out; it is now most of every route's download.
2. Controls, Poam and Providers could load `sheet-import` (and the catalog for Providers' CRM import)
   on the click that opens the import panel; Controls and Poam use the catalog on the page anyway, so
   only Providers would gain (about 8 kB).
3. Bytes only: no CPU profile or page-bench run, because these pages need a signed-in Worker with D1.
