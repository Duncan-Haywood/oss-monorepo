# PayApps: the crew Timesheets page stops downloading zod (perf, 2026-12-01)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #1 (`portfolio/monetization/bets.md`),
`ventures/payapps/apps/payapps`. No agent-workable `perf:` backlog item; the security queue had
nothing to claim (12 alerts, all claimed). Seller Books was the first candidate, but its 2026-12-01
OCR pass had already read its routes with `route-closure.mjs` and found nothing to take, so the run
moved here: no PayApps pass had read the lazy routes for a shared chunk a page does not use.

`/orgs/<id>/timesheets` is where a contractor enters the crew's hours each week; those hours become
the labor cost on every job's job-cost page. It is a page a paying customer opens weekly or daily.

## Reading

`pnpm build`, then `node platform/perf/route-closure.mjs dist/client/assets` (gzip -9 bytes of each
lazy route chunk plus everything it statically imports, the entry included). Before is `origin/main`
at `9ec206645`; after is this branch. Same tool, same machine.

Three routes downloaded `schemas` (24.1 kB gz: zod's runtime): Certified payroll, Sworn statement and
Timesheets. The first two call `safeParse` in the browser (live checks on the form), so zod is real
work there. Timesheets never validates with zod: `src/shared/timesheets.ts` imports `formatHours` and
`payFor` from `src/shared/certified-payroll.ts`, and that file builds the WH-347 zod schemas at its
top level. A top-level `z.object(...)` call is a statement the bundler keeps, so importing one helper
brought the schemas and zod.

## Change

- `payFor`, `formatHours` and `parseHours` moved, byte for byte, to a new leaf
  `src/shared/hours.ts` (no imports). `certified-payroll.ts` imports them from there and re-exports
  them, so every other importer (worker, state forms, components, tests) is unchanged.
- `timesheets.ts` imports from `./hours` (and re-exports `formatHours`/`parseHours` from there).
- `src/shared/hours.test.ts`: the helpers' values, that certified payroll and timesheets export the
  very same functions, and that `hours.ts` stays import-free and `timesheets.ts` does not import
  certified payroll again (the guard against zod coming back).

No build config change: the cheaper fix was to stop the import, not to teach the bundler about zod.

## Result (gzip bytes per route, entry included)

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 119175 | 119166 | -9 |
| certified-payroll | 211804 | 210687 | -1117 |
| sworn-statement | 152498 | 152487 | -11 |
| **timesheets** | 151846 | **124664** | **-27182** |
| every other route | | | -9 to -25 |
| total | 566888 | 565712 | -1176 |

Timesheets goes from 32.7 kB above the entry to 5.5 kB: -27.2 kB gzipped, 18% of its whole download.
On a 1.6 Mbit/s mobile link that is about 140 ms of transfer on a first visit. No browser timing was
taken: the page needs a signed-in session to render, and the bytes are exact. 74 asset files before
and after; no `.map` files in `dist/client`.

## Verification

- Same answers: the three functions' text is unchanged (moved by a script that cut the exact block);
  `certified-payroll.test.ts`'s existing hours cases still pass through the re-export, and the new
  test checks function identity across the three modules.
- `pnpm typecheck` clean; `biome check` clean on the four files.
- `pnpm test:unit`: 219 files, 2,236 tests pass (4 skipped, as on main), including
  `every-module-tested.test.ts`, which requires a test to import the new module.
- `pnpm test:worker`: 125 files, 782 tests pass.

## Not changed (ranked, for the next run)

1. **Project (261 kB) and Pay app (249 kB)** are the heaviest routes and the most opened. Each pulls
   about twenty shared modules (insurance, lien deadlines, schedule, xlsx writer, attachments).
   `route-closure.mjs` lists them; the xlsx writer and the insurance exhibit look like candidates to
   load on the click that uses them. Not measured this run.
2. **Submittals (198 kB)** statically reaches `pdf`, `ocr`, `text` and `reader`; worth checking
   whether those can wait for the upload.
3. Certified payroll and Sworn statement keep zod: they validate as the user types.
