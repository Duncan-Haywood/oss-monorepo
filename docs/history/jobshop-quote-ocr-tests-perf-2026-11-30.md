# Job Shop Quote unit tests: each Tesseract read once, on a pool, 21.1 s to 7.2 s (2026-11-30)

Perf track, version 0. The security queue was fully claimed and there was no agent-workable
`perf:` backlog item (P063 is an owner row). The CI profile (`ci_profile.py --runs 600`) failed
on a GitHub 502 part way through, so this run went to item 3 of the perf prompt, the local steps
an agent session waits on, for bet #2 (Job Shop Quote). That app already had passes on first load,
Worker cold start, the worker suite, and (`payapps-unit-tests-perf-2026-11-28.md`) the unit suite,
then 1.9 s for 46 files. That number no longer held.

## Reading

4-core cloud container, Node 22.23.5, Vitest 5.1.1, warm `node_modules`, `apps/jobshop-quote`,
nothing else running, wall clock from `date +%s.%N`. Cold means `rm -rf node_modules/.vite`
first.

| | before (main) | after |
|---|---:|---:|
| `pnpm test:unit` | 21.7 s | 7.6 s |
| `vitest run`, full suite, cold | 21.1 s | 7.2 s |
| `vitest run`, full suite, warm | | 7.0 s |
| `fai-ocr.test.ts` alone (2 runs) | 20.2 s, 20.7 s | 4.9 s, 5.0 s |

Same 106 files and 1,101 tests, all passing, before and after.

## What the profile showed

A per-file reading (`--reporter=json`, end time minus start time) put the whole wall clock in one
file. The suite had grown from 46 files to 106 since 2026-11-28, mostly first-article-inspection
(FAI) work, and `src/shared/fai-ocr.test.ts` alone took 20.0 s of 21.1 s. Its "draftFromOcr on a
real scan" block runs the real Tesseract build (tesseract.js in Node) over three scanned drawing
fixtures. The next file, `scan-skew.test.ts`, took 3.8 s.

The tests made **35 page reads in a row**, each on an engine built for that test:

| test | reads |
|---|---:|
| upright drafting | 1 |
| quarter turn | 2 |
| text running down (`threeReads`, down scan) | 3 |
| 45° edge (`angledReads`, angled scan: three + 10 `ANGLED_TURNS`) | 13 |
| no angled text (`angledReads`, plain scan) | 13 |
| nothing drafted twice (`threeReads`, plain scan) | 3 |

Only 29 of them are different (scan, turn) pairs: the plain scan's upright and quarter-turn reads
were made four, three and three times. A read is about 0.5 to 1 s of one core, and nothing else
ran in parallel with them.

## Change

`fai-ocr.test.ts` only. Assertions, fixtures, timeouts and test names are unchanged.

- **Each read is made once.** `read(name, rotateRadians)` keeps the promise of each read by scan
  and turn, so a test that needs a read another test has made, or is making, waits for it instead
  of making it again.
- **A pool of engines**, one per core up to four (`availableParallelism()`), each built with the
  same model and `setParameters` as before. A read borrows an engine and returns it; the pool is
  terminated in `afterAll`.
- **The tests run concurrently** (`describe.concurrent` on that block), and `threeReads` and
  `angledReads` ask for all their reads at once with `Promise.all`. The filtering that follows
  (`turnedLines` against the reads kept so far) still runs in the product's order: upright, then
  clockwise, then anticlockwise, then `ANGLED_TURNS` in order.

The product's OCR (`src/client/lib/ocr.ts`) is unchanged.

## Verification

- **Same reads.** A throwaway script read all 29 (scan, turn) pairs serially on one engine, the
  way the old tests used an engine, and again spread over four engines at once. It compared every
  word's text, box and confidence: 29 of 29 identical. So the engine that makes a read and its
  timing do not change what it reads, and sharing a read between tests means each test still sees
  exactly what it saw when it made its own.
- Full suite, default order: 106 files, 1,101 tests pass, cold and warm.
- `--sequence.shuffle.files` with seeds 1, 2, 3: all green.
- `pnpm typecheck`: clean. `npx biome check` on the file: clean.

## Not changed (ranked, for the next run)

1. **The OCR file is still the tail** inside the full suite (6.8 s there, against 4.9 s alone)
   because `scan-skew.test.ts` (4.6 s, real Tesseract too) and the other files share the four
   cores with its pool. `scan-skew.test.ts` makes its own engine and reads. Moving its reads onto
   the same pool would need a shared helper module for both files. Under `isolate: false` that
   works only if both files land in one worker, which Vitest does not promise. Expect about 1 s.
2. **PayApps' `src/shared/sov-import/ocr.test.ts`** (`payapps-ocr-tests-perf-2026-11-29.md`)
   already runs its three tests concurrently, each on its own engine. Its "sideways" test reads
   both pages again, so reading each (page, turn) once would save about 2.5 s more, with the same
   check that the reads are identical.
3. **Product side, same as PayApps:** `readScan` in `src/client/lib/ocr.ts` makes its upright,
   quarter-turn and optional angled reads one after another on one browser worker. The
   identical-reads result above says a second worker would give the same answer. Whether it
   helps an estimator depends on browser memory (a second copy of the model) and cores, so
   measure in a browser first.
