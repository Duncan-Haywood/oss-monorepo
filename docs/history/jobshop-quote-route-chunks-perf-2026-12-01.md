# Job Shop Quote: the customer's quote page stops downloading zod (perf, 2026-12-01)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #2 (`portfolio/monetization/bets.md`),
`ventures/jobshop-quote/apps/jobshop-quote`. The 2026-11-27 pass
(`jobshop-quote-app-first-load-perf-2026-11-27.md`) made every signed-in page and the customer
quote page lazy chunks. No pass since had read what each lazy route downloads. No agent-workable
`perf:` backlog item; the security queue had nothing to claim.

`/q/<token>` is the one page of the app a shop's *customer* sees: the quote as sent, with accept
(quantity per part, PO number) and decline. It is the page that turns a quote into an order.

## Reading

`pnpm build`, then `node platform/perf/route-closure.mjs dist/client/assets` (gzip -9 bytes of the
route chunk plus everything it statically imports, the entry included). Before is `origin/main`
at `18410c5a6`; after is this branch. Same tool, same machine.

`customer-quote` downloaded `customer-link` and `schemas` on top of the entry. `schemas` (25.7 kB
gz, 92 kB raw) is zod plus the app's zod schemas. The page imports only `priceAcceptance` and two
types from `src/shared/customer-link.ts`, but that file built the response form's zod schema
(`customerResponseSchema`) at the top level, and a top-level call into zod is a statement the
bundler cannot prove pure, so importing anything from the file brought zod along. `quote-log`
reached the same file through `follow-up` -> `quote-email` -> `customer-link` (for one
`oneLine` helper and the accept-link line) and paid the same 26 kB.

## Change

- `customerResponseSchema` (and the `name`/`optionalEmail`/`optionalText` helpers) moved, unchanged,
  to `src/shared/customer-response-schema.ts`. `customer-link.ts` keeps `MAX_RESPONSE_NOTE` (the
  schema imports it back) and re-exports the `CustomerResponseInput` type with `export type`, which
  the compiler erases, so the zod import does not come back.
- The worker's `routes/public.ts` and the unit test import the schema from the new file.

## Result (gzip bytes per route, entry included)

| route | before | after | change |
|---|---:|---:|---:|
| (entry) | 116514 | 116489 | -25 |
| billing | 120287 | 120266 | -21 |
| customer-quote | 145780 | 119568 | -26212 |
| first-article | 162361 | 162337 | -24 |
| layout | 118042 | 118017 | -25 |
| op-done | 119730 | 119706 | -24 |
| quote-detail | 181625 | 180795 | -830 |
| quote-log | 157426 | 130854 | -26572 |
| rate-card | 192961 | 191827 | -1134 |
| rfq-detail | 157555 | 157533 | -22 |
| rfqs | 124380 | 124358 | -22 |
| routings | 150520 | 150496 | -24 |
| shop-load | 150545 | 150522 | -23 |
| team | 119635 | 119611 | -24 |
| unsubscribe | 117657 | 117633 | -24 |
| win-loss | 161316 | 160183 | -1133 |
| total | 409760 | 409274 | -486 |

The customer's page goes from 29.3 kB above the entry to 3.1 kB (-26.2 kB gzipped, -18% of its
whole download). The quote log, the page an estimator opens most, loses 26.6 kB (-17%). Total
JavaScript barely moves (-0.5 kB): the bytes are not deleted, they are no longer fetched by pages
that never validate a form.

Wait: both `dist/client` builds served by one static Node server (gzip; `/api/*` answering 404,
so the page shows its "link not found" state after the same script downloads), Chromium with
150 ms latency, 1.6 Mbit/s down, CPU 4x slower, time from `goto("/q/sometoken")` to the last
`.js` response finishing, 7 runs interleaved: **median 1,397 ms before, 1,273 ms after**
(before 1,380-1,648; after 1,233-1,306).

## Verification

- Same answers: the schema's source moved byte for byte (only the import lines differ); the four
  `customerResponseSchema` tests in `customer-link.test.ts` (trimming, email, the public-form
  limits) pass against the new module.
- `pnpm typecheck` clean; `biome ci` clean on the four files.
- `pnpm test:unit`: 118 files, 1,179 tests pass. `pnpm test:worker`: 65 files, 413 tests pass
  (the public `/q/:token/respond` route validates with the moved schema).

## Not changed (ranked, for the next run)

1. **`schemas` on the other signed-in pages.** `src/shared/api.ts` (1,354 lines, ~200 zod calls)
   mixes DTO types and constants with request schemas; `win-loss` imports one constant
   (`WIN_LOSS_WINDOWS`) and gets all of it. `costing.ts` (`blankSchema`), `routings.ts` and
   `rate-card-import.ts` do the same for `shop-load`, `routings` and `win-loss`. Splitting the
   schemas into `*-schema.ts` files (the pattern here) or rolldown's `treeshake.manualPureFunctions`
   for `z` would take about 26 kB off each. Worth it for the pages a shop opens daily; check that
   no schema is registered or configured globally (`z.config`, `.register`) first: none are today.
2. The earlier pass's list still stands: prefetch on intent, a separate `/q/*` HTML entry
   (now only 3 kB of route code above the entry, so the entry's react-dom is what is left), and
   the `sync-from-private.sh` hazard.
