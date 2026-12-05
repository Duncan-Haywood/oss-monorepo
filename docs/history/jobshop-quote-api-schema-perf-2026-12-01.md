# Job Shop Quote: Win/loss stops downloading zod and the rate-card import, -41.6 kB gz (perf, 2026-12-01)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #2 (`portfolio/monetization/bets.md`),
`ventures/jobshop-quote/apps/jobshop-quote`. Item 1 of the "not changed" list in
`jobshop-quote-schemas-perf-2026-12-01.md`: Win/loss still downloaded zod through
`src/shared/api.ts` and `src/shared/rate-card-import.ts`. No agent-workable `perf:` backlog item;
the security queue had nothing to claim (12 alerts, all claimed).

## Reading

`pnpm build` in the app, then `node platform/perf/route-closure.mjs dist/client/assets` (gzip -9
bytes of each lazy route chunk plus everything it statically imports, the entry included). Before and after
are in "Result".

Why Win/loss had zod: the page imports `WIN_LOSS_WINDOWS` (a three-string array) from `api.ts`, whose
~200 top-level `z.object(...)` calls the bundler keeps "for their side effects". And `win-loss.ts`
imported `csvField` (a four-line CSV escaper) from `rate-card-import.ts`, so the page also loaded
that file's chunk: the rate-card parser, `sender-allowlist`, `geometry`, `enums`, `follow-up`,
`quote-label`, `customer-link`, `costing` and the 26 kB `schemas` (zod) chunk.

## Change

- `WIN_LOSS_WINDOWS` and its type moved from `api.ts` to `win-loss.ts` (the page already imports
  `LOW_SAMPLE` from there). `api.ts` imports them for `winLossQuerySchema` and re-exports them, so the
  Worker and tests are untouched; the page imports them from `@shared/win-loss`.
- `csvField` moved to a leaf `csv-field.ts`; `rate-card-import.ts` re-exports it, so
  `cut-speed-import.ts` and the tests import as before. `win-loss.ts` imports it from the leaf.

24 lines added, 13 removed. Each half alone gives little: the leaf alone took 7.4 kB off (Win/loss
still reached zod through `api.ts`), and moving the constant alone changes nothing (it still reached
zod through the rate-card chunk). Both: -41.6 kB.

### First attempt, dropped: splitting `api.ts`

The first version of this PR moved all of `api.ts` (~1,400 lines) into `api-schema.ts` and
`api-limits.ts`, with `api.ts` as two `export *` lines, relying on `vite.config.ts`'s rule that
`*-schema.ts` has no side effects in the browser build. Same Win/loss result, and Rate card lost
1.7 kB too. But `api.ts` is the most edited file in the app: four PRs touched it while this one
waited about 1.5 hours per CI round (a starved runner pool), and every one conflicted with the
moved file. Each conflict was resolvable (the upstream hunk applied to `api-schema.ts` verbatim),
yet the PR never got a green run on a mergeable head. The small version touches two lines of
`api.ts`. If a later run wants the full split, land it in a quiet hour, or split by section (one
`*-schema.ts` per feature) so each move is small.

## Result (gzip bytes per route, entry included)

Before: `origin/main` at `690a57783` (the same five files restored from main in this tree); after:
this branch. Same tool, same container.

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 116605 | 116579 | -26 |
| billing | 120388 | 120358 | -30 |
| customer-quote | 119826 | 119799 | -27 |
| first-article | 162958 | 162926 | -32 |
| layout | 118137 | 118110 | -27 |
| op-done | 123909 | 123878 | -31 |
| quote-detail | 191842 | 191538 | -304 |
| quote-log | 135803 | 135520 | -283 |
| rate-card | 196988 | 195926 | -1062 |
| rfq-detail | 135485 | 135452 | -33 |
| rfqs | 124480 | 124450 | -30 |
| routings | 123979 | 123949 | -30 |
| shop-load | 127137 | 127105 | -32 |
| team | 119732 | 119703 | -29 |
| unsubscribe | 117750 | 117723 | -27 |
| **win-loss** | 163744 | **122111** | **-41633** |
| total | 419551 | 417731 | -1820 |

Win/loss downloads 25% less (its closure is now `win-loss layout routing-suggest repeat-parts
csv-field`). Nothing grows. On the 1.6 Mbit/s link earlier passes used, 41 kB is about 200 ms of
transfer on a first visit. No browser timing: the page needs a signed-in session, and the bytes
are exact.

## Verification

- Same code: `csvField`'s body and the two `WIN_LOSS_WINDOWS` lines are byte-identical in their new
  homes; every old import path still resolves through a re-export.
- `pnpm typecheck` clean; `pnpm exec biome ci .` clean (one pre-existing info in a test).
- `pnpm test:unit`: 133 files, 1,321 tests, all green. `pnpm test:worker`: 70 files, 442 tests, all
  green.
- `pnpm build` green; `check-no-client-maps.mjs dist/client` passes.

## Not changed (ranked, for the next run)

1. **First article (163 kB) still downloads zod**, through `fai-forms.ts` and `fai-results.ts`, which
   build their schemas at the top. Same pattern: move the schemas to `fai-forms-schema.ts` /
   `fai-results-schema.ts` and check which the page validates with in the browser (a form that
   parses its own input keeps zod). Expect up to -26 kB if none does.
2. **Rate card (196 kB)** genuinely validates CSV imports in the browser. Loading the import panel
   (and zod with it) only when it opens is the remaining lever.
3. The earlier passes' lists still stand: prefetch on intent, a separate `/q/*` HTML entry.
