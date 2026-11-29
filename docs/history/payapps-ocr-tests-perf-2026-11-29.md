# PayApps unit tests: the OCR file and the mixed environments (2026-11-29)

Perf track, version 0. No agent-workable `perf:` backlog item (P063, P064,
P086 are owner rows). `payapps-unit-tests-perf-2026-11-28.md` ranked
"PayApps' environment time" first in its "Not changed" list, so this run
started there. `pnpm test:unit` runs in every `payapps CI` job (twice in
`payapps-ci.yml`, once in the deploy) and in every agent session on bet #1.

## Reading

4-core cloud container, Node 22.23, Vitest 5.1.1, warm `node_modules`,
`npx vitest run --config vitest.unit.config.ts` in `apps/payapps`, nothing
else running, wall clock from `date +%s.%N`. Cold means
`rm -rf node_modules/.vite` first (no duration cache for the sequencer).

| | cold (2 runs) | warm (2 runs) |
|---|---:|---:|
| before (main) | 20.3 s, 18.9 s | 18.3 s, 19.0 s |
| after | 12.8 s, 11.6 s | 11.7 s, 12.0 s |

About 7 s (37%) off per run, same 185 files and 1,856 tests (4 skipped).
Through the real script (`pnpm test:unit`): 12.1 s.

## What the profile showed

The Vitest summary blamed environment set-up, but a per-file reading
(`--reporter=json`, end minus start time) told a different story, in two
parts:

1. **One file was the wall clock.** `src/shared/sov-import/ocr.test.ts` took
   18.0 s of the 19 s: three tests run the real Tesseract build (tesseract.js
   in Node) over scanned schedule-of-values fixtures, 7 page reads at about
   2.5 s each, one after another on one shared Tesseract worker. Every other
   file was under 0.5 s.
2. **Mixing environments in reused workers.** With the OCR file left out,
   the other 184 files took 13 s. Split by environment they took 2.8 s (the
   48 happy-dom component files) and 3.0 s (the 136 Node files). Since
   `isolate: false` (2026-11-28) a worker runs many files, and a worker that
   goes from a Node file to a happy-dom one and back pays for the switch each
   time; it cost more than both halves together.

## Change

- `ocr.test.ts`: each real-Tesseract test gets its own engine (its own
  worker thread), and the three run concurrently (`describe.concurrent`
  around the two `describe` blocks that hold them). An engine of its own also
  keeps one test's `setParameters` from landing between another's reads.
  The file alone: 18.0 s -> 7.6 s. Assertions untouched; the tests' full
  names gain the prefix "scans read by Tesseract".
- `vitest.unit.config.ts`: two projects, `node` and `dom`. The `dom` project
  is every test file whose docblock asks for happy-dom (found by reading the
  files at config time, so a new component test needs no config change); the
  `node` project is the rest. A reused worker then never switches
  environments.

The product's OCR (`src/client/lib/ocr.ts`, `ocrText`) is unchanged.

- **CMMC** (`ventures/cmmc/apps/cmmc/vitest.unit.config.ts`) has 19
  happy-dom files and the same mix, so it gets the same two projects. Cold,
  same reading: 7.2 s, 6.4 s -> 4.6 s, 3.6 s (75 files, 785 tests, before and
  after; shuffle seeds 1-3 green; typecheck clean). Job Shop Quote and Seller
  Books have no happy-dom files, so nothing to split.

## Verification

- Full suite, default order: 185 files, 1,856 passed, 4 skipped, before and
  after.
- `--sequence.shuffle.files` with seeds 1, 2, 3: all green.
- A single-file run through the config (`plans.test.ts`, as its header
  documents) still works: 7 passed.
- `npx biome check` on both files: clean. `pnpm typecheck`: clean.

## Not changed (ranked, for the next run)

1. **The OCR file is still the tail.** It starts about 2.8 s in, after the
   `dom` project's first files, and runs 8.4 s with three Tesseract threads
   sharing 4 cores with the other Vitest workers. Starting it first would
   save up to ~2 s cold; the duration cache already does that on a warm
   run. Fewer reads would save more: the sideways test reads both pages
   again (3 reads) to prove turned pages.
2. **Product side: `ocrText` reads pages one at a time** on one browser
   worker. A customer importing a 10-page scanned schedule waits ~10 page
   reads. Two workers would roughly halve it at the cost of a second copy of
   the engine in memory (~tens of MB); measure in a browser before choosing.
3. **Other ventures' Vitest suites with `isolate: false` and a mix of
   docblock environments** would gain the same way; grep
   `@vitest-environment` in a suite before trying it.
