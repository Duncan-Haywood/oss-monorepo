# Job Shop Quote: First article stops downloading zod, -26.3 kB gz (perf, 2026-12-05)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #2 (`portfolio/monetization/bets.md`),
`ventures/jobshop-quote/apps/jobshop-quote`. Item 1 of the "not changed" list in
`jobshop-quote-api-schema-perf-2026-12-01.md`: the First article page still downloaded zod through
`src/shared/fai-forms.ts` and `src/shared/fai-results.ts`. No agent-workable `perf:` backlog item;
the security queue had nothing to claim (90 alerts, all claimed).

## Reading

`pnpm build` in the app, then `node platform/perf/route-closure.mjs dist/client/assets` (gzip -9
bytes of each lazy route chunk plus everything it statically imports, the entry included). Before
is `origin/main` at `6aa46378f`; after is this branch. Same tool, same machine, same session.

Why First article had zod: both shared files build their request schemas at the top
(`form2EntrySchema`, `form2SaveSchema`, `faiEntrySchema`, `faiAddedRowSchema`, `zoneGridSchema`,
`faiSaveSchema`), and the bundler keeps a top-level `z.object(...)` call "for its side effects"
whether or not anything uses the schema. The page imports helpers (`draftForms`, `buildRows`, ...)
and only the *types* `Form2Entry` and `FaiSaveInput`; the worker (`routes/org/work.ts`) is the only
code that validates with the schemas. So the browser never needed zod on this page.

## Change

- `src/shared/fai-forms-schema.ts` and `src/shared/fai-results-schema.ts` hold the schemas, moved
  verbatim. They import their limits (`MAX_FORM2_FIELD`, `MAX_ROWS`, `CHAR_NO`, `MAX_ENTRIES`, ...)
  from the helper files; the helper files re-export the inferred types with `export type`, which is
  erased, so there is no runtime import cycle and every type import elsewhere is unchanged.
  `MAX_ROWS` in `fai-forms.ts` is now exported for the schema.
- `routes/org/work.ts` imports the two save schemas from the new files.
- Six test files import the schemas from the new paths. No assertion changed, none was dropped.

## Result

| Route closure (gz) | before | after | change |
|---|---:|---:|---:|
| first-article | 163,043 | 136,739 | **-26,304** |
| quote-detail | 192,644 | 192,464 | -180 |
| rate-card | 196,484 | 196,303 | -181 |
| (entry) | 116,683 | 116,662 | -21 |
| all client JS | 421,561 (42 files) | 420,885 (41 files) | -676 |

The `schemas` chunk is gone: with nothing on First article sharing it, rolldown folded zod into
`sample-rate-card`, which only Quote detail and Rate card load. Those two pages validate in the
browser (applying a routing, the CSV rate import), so zod stays there, as it should.
Before: `grep -l "_zod" dist/client/assets/*.js` named `schemas-*.js`; after, `sample-rate-card-*.js`.

## Verification

- `pnpm typecheck`: 0 errors.
- `pnpm test:unit`: 136 files, 1,345 tests passed. `pnpm test:worker`: 71 files, 447 tests passed
  (the worker suite exercises both save routes through the moved schemas).
- `biome check` on the changed files: clean (import order fixed by `--write`).

## Not changed (ranked, for the next run)

1. **Rate card (196 kB)**: load the CSV import panel, and zod with it, only when it opens. Quote
   detail's routing apply is the other in-browser zod user; check whether it can validate on the
   server instead before splitting.
2. **Quote detail (192 kB)** is the largest page a shop opens daily: `route-closure.mjs` lists
   `shop-load` twice in its closure line (once as a chunk name, once as a page), worth a look.
3. The earlier passes' lists still stand: prefetch on intent, a separate `/q/*` HTML entry, and the
   missing `scripts/check-no-client-maps.mjs` that `vite.config.ts` names.
