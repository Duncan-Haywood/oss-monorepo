# Job Shop Quote: Win/loss stops downloading zod and the rate-card import, -40.7 kB gz (perf, 2026-12-01)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #2 (`portfolio/monetization/bets.md`),
`ventures/jobshop-quote/apps/jobshop-quote`. Item 1 of the "not changed" list in
`jobshop-quote-schemas-perf-2026-12-01.md`: Win/loss still downloaded zod through
`src/shared/api.ts` and `src/shared/rate-card-import.ts`. No agent-workable `perf:` backlog item;
the security queue had nothing to claim (12 alerts, all claimed).

## Reading

`pnpm build` in the app, then `node platform/perf/route-closure.mjs dist/client/assets` (gzip -9
bytes of each lazy route chunk plus everything it statically imports, the entry included). Before is
`origin/main` at `6b3327c7a`; after is this branch. Same tool, same container.

Why Win/loss had zod: the page imports `WIN_LOSS_WINDOWS` (a three-string array) from `api.ts`, whose
~200 top-level `z.object(...)` calls the bundler keeps "for their side effects". And `win-loss.ts`
imported `csvField` (a four-line CSV escaper) from `rate-card-import.ts`, so the page also loaded
that file's chunk: the rate-card parser, `sender-allowlist`, `geometry`, `enums`, `follow-up`,
`quote-label`, `customer-link`, `costing` and the 26 kB `schemas` (zod) chunk.

## Change

- `api.ts` split, lines moved unchanged: `api-schema.ts` (the zod schemas and the DTO types) and
  `api-limits.ts` (the four plain constants: `MAX_RATE_IMPORT_ROWS`, `MAX_LINE_ROUTINGS`,
  `MAX_LINE_OPERATIONS`, `WIN_LOSS_WINDOWS` and its type). `api.ts` is now two `export *` lines, so
  every importer (Worker, SPA, tests) is untouched. `vite.config.ts`'s existing rule (browser build:
  `src/shared/*-schema.ts` has no side effects) lets the bundler drop `api-schema.ts` from a page that
  uses none of its values.
- `csvField` moved to a leaf `csv-field.ts`; `rate-card-import.ts` re-exports it, so
  `cut-speed-import.ts` and the tests import as before. `win-loss.ts` imports it from the leaf.

Each half alone, measured: the split alone changed nothing (Win/loss still reached zod through the
rate-card chunk); the leaf alone took 7.4 kB off (Win/loss 155,414 B). Both: -40,739 B.

## Result (gzip bytes per route, entry included)

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 116566 | 116559 | -7 |
| billing | 120345 | 120336 | -9 |
| customer-quote | 119786 | 119779 | -7 |
| first-article | 162414 | 162408 | -6 |
| layout | 118095 | 118087 | -8 |
| op-done | 123724 | 123716 | -8 |
| quote-detail | 184920 | 184694 | -226 |
| quote-log | 134058 | 133838 | -220 |
| rate-card | 195020 | 193293 | -1727 |
| rfq-detail | 131774 | 131766 | -8 |
| rfqs | 124437 | 124427 | -10 |
| routings | 123905 | 123896 | -9 |
| shop-load | 126826 | 126818 | -8 |
| team | 119691 | 119681 | -10 |
| unsubscribe | 117710 | 117703 | -7 |
| **win-loss** | 162801 | **122062** | **-40739** |
| total | 414861 | 413097 | -1764 |

Win/loss downloads 25% less (its closure is now `win-loss layout routing-suggest repeat-parts
csv-field`). Rate card, Quote log and Quote detail lose 0.2 to 1.7 kB as the shared chunks regroup;
nothing grows. On the 1.6 Mbit/s link earlier passes used, 40 kB is about 200 ms of transfer on a
first visit. No browser timing: the page needs a signed-in session, and the bytes are exact.

## Verification

- Same code: the sorted lines of the old `api.ts` against `api-schema.ts` + `api-limits.ts` differ
  only in the header comments and the new `import { ... } from "./api-limits"` block; `csvField`'s
  body is byte-identical in `csv-field.ts`.
- `pnpm typecheck` clean; `pnpm exec biome check src/shared` clean (one pre-existing info in a test).
- `pnpm test:unit`: 128 files, 1,266 tests, all green. `pnpm test:worker`: 67 files, 431 tests, all green.
- `pnpm build` green; `check-no-client-maps.mjs dist/client` passes.

## Not changed (ranked, for the next run)

1. **First article (162 kB) still downloads zod**, through `fai-forms.ts` and `fai-results.ts`, which
   build their schemas at the top. Same pattern: move the schemas to `fai-forms-schema.ts` /
   `fai-results-schema.ts` and check which the page validates with in the browser (a form that
   parses its own input keeps zod). Expect up to -26 kB if none does.
2. **Rate card (193 kB)** genuinely validates CSV imports in the browser. Loading the import panel
   (and zod with it) only when it opens is the remaining lever.
3. The earlier passes' lists still stand: prefetch on intent, a separate `/q/*` HTML entry.
