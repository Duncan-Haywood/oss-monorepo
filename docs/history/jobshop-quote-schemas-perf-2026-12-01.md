# Job Shop Quote: three signed-in pages stop downloading zod (perf, 2026-12-01)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #2 (`portfolio/monetization/bets.md`),
`ventures/jobshop-quote/apps/jobshop-quote`. Item 1 of the "not changed" list in
`jobshop-quote-route-chunks-perf-2026-12-01.md`: the 26 kB `schemas` chunk (zod) still loaded on
seven signed-in pages. No agent-workable `perf:` backlog item; the security queue had nothing to claim.

## Reading

`pnpm build`, then `node platform/perf/route-closure.mjs dist/client/assets` (gzip -9 bytes of each
lazy route chunk plus everything it statically imports, the entry included). Before is `origin/main`
at `6cdce9679`; after is this branch. Same tool, same machine.

Why zod was there: a zod schema is built by top-level calls (`z.object(...)`), and the bundler keeps
a top-level call "for its side effects" whether or not anything uses the schema. Three shared files
mixed schemas with helpers the browser needs:

- `src/shared/costing.ts` (the pricing engine) built `blankSchema` and `costInputsSchema` at the top.
  Shop load (`startsFor`), the RFQ page (`drilledHoleSizes`) and Routings (`cycleText`) import one
  helper each and got the schemas and zod with it.
- `src/shared/routings.ts` built the POST/PATCH `/routings` schemas, and its `applyRouting` (quote
  page only) validates with `costInputsSchema`. Routings shares that file's chunk with the quote page,
  and a chunk carries everything any of its importers uses.
- `src/shared/extraction.ts` built the model's answer schema; the RFQ page imports it for
  `isSuggestedMaterial`.

Two cheaper things were tried first and measured: rolldown's `treeshake.manualPureFunctions: ["z"]`
(-0.2 to -0.9 kB a page: chained calls like `z.number().max()` are not covered), and marking all of
`src/shared` side-effect-free (only Shop load improved: an *included* module's top-level calls are
kept even then; the flag only lets the bundler drop a whole module nothing uses).

## Change

- Schemas moved, unchanged, into `*-schema.ts` files beside their modules: `costing-schema.ts`,
  `routings-schema.ts`, `extraction-schema.ts` (the pattern `customer-response-schema.ts` started).
  The four line limits (`MAX_QUANTITY`...) moved to a leaf `costing-limits.ts`, so the schema file and
  the engine both import them without a cycle.
- The original files re-export the schemas and their types, so the worker and the tests import as
  before. `applyRouting` moved to `routing-apply.ts` (quote page, two tests); `dedupeFinishing` is now
  exported from `routings.ts` for it.
- `vite.config.ts`, browser build only: `treeshake.moduleSideEffects` says `src/shared/*-schema.ts`
  files have no side effects, so one is dropped when no page uses its exports. That is what lets
  `costing.ts` keep `computeCost` (which parses with the schema; no page calls it) without zod reaching
  the pages that import costing for a helper. The Worker build is unchanged.

The rule for a later run: a `*-schema.ts` file only declares schemas. No `z.config`, no `.register`,
no globals; none exist in `src/shared` today.

## Result (gzip bytes per route, entry included)

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 116488 | 116545 | +57 |
| billing | 120264 | 120321 | +57 |
| customer-quote | 119566 | 119764 | +198 |
| first-article | 162337 | 162392 | +55 |
| layout | 118017 | 118073 | +56 |
| op-done | 119706 | 119762 | +56 |
| quote-detail | 181481 | 181977 | +496 |
| quote-log | 131536 | 132113 | +577 |
| rate-card | 193679 | 194536 | +857 |
| **rfq-detail** | 157532 | **131379** | **-26153** |
| rfqs | 124357 | 124413 | +56 |
| **routings** | 150496 | **123878** | **-26618** |
| **shop-load** | 150520 | **124462** | **-26058** |
| team | 119635 | 119667 | +32 |
| unsubscribe | 117631 | 117689 | +58 |
| win-loss | 160392 | 162090 | +1698 |
| total | 411118 | 411189 | +71 |

The RFQ page (where every quote starts), Routings and Shop load each download about 26 kB gzipped
less, 17% of their whole download. The others move by under 2 kB as rolldown regroups the shared
chunks (more, smaller chunks: 35 files to 37); total JavaScript is flat. On the 1.6 Mbit/s link the
earlier pass used, 26 kB is about 130 ms of transfer per first visit to each page. No browser timing
was taken this run: these pages need a signed-in session to render, and the bytes are exact.

## Verification

- Same answers: every line removed from `costing.ts`, `routings.ts` and `extraction.ts` appears
  verbatim in the new files, except the three intended ones (the section header, the old import line,
  and `function dedupeFinishing` now `export function`). Checked with a line-by-line script.
- `pnpm typecheck` clean; `biome check` clean on the changed files.
- `pnpm test:unit`: 122 files, 1,216 tests pass. `pnpm test:worker`: 66 files, 420 tests pass (the
  `/routings` and RFQ extraction routes validate with the moved schemas; `applyRouting` tests import
  the new module).
- `dist/client` has no `.map` files (the browser build's no-source-maps rule still holds).

## Not changed (ranked, for the next run)

1. **Win/loss (162 kB) still downloads zod**, through `src/shared/api.ts` (the page imports
   `WIN_LOSS_WINDOWS`) and `rate-card-import.ts` (`win-loss.ts` imports `csvField`), both of which
   the Rate card page uses for their schemas. Split `api.ts`'s request schemas into `api-schema.ts`
   (about 200 zod calls; `WIN_LOSS_WINDOWS` and `winLossQuerySchema` show the pattern) and move
   `csvField` to a leaf. Expect about -26 kB on Win/loss and First article's `fai-forms.ts` /
   `fai-results.ts` next.
2. Quote page and Rate card genuinely validate in the browser (apply a routing; CSV rate import),
   so zod stays there. Rate card could load the import (and zod) only when the import panel opens.
3. The earlier passes' lists still stand: prefetch on intent, a separate `/q/*` HTML entry.
4. `vite.config.ts` names `scripts/check-no-client-maps.mjs` as the guard for client source maps;
   that file does not exist in this tree (sync from private-monorepo dropped it?). Worth restoring.
