# Seller Books: the receipt reader loads while the seller picks the photo (perf, 2026-12-01)

Bet #5 (`portfolio/monetization/bets.md`, reseller profit and Schedule C books). "Fill from a receipt
photo" on the Add-a-lot form (added 2026-11-29) reads the photo in the browser with Tesseract. The
engine, its worker and the English model are loaded on the first read, and before this change that load
started only after the seller had chosen the photo. Opening the picker now starts it, so it runs while
they choose or take the photo.

## Reading (before)

A harness (scratch, not committed; described here so it can be rebuilt in a few minutes) serves
`dist/client` from `pnpm build` on main at `e9baedac2`, gzipping JavaScript as Cloudflare does, and loads
`tesseract.js` exactly as `src/client/lib/ocr.ts` does (same `workerPath`, `corePath`, `langPath`,
`gzip: true`, `RECEIPT_PARAMS`). Chromium (Playwright), a fresh context per run, network throttled over
CDP, the test photo `test/fixtures/receipt-photo-thrift.jpg`. Every run read the total (21.41).

What a first read downloads (Chromium picks the relaxed-SIMD core):

| file | bytes on the wire |
| --- | ---: |
| `ocr/worker.min.js` (gz) | 33,805 |
| `ocr/core/tesseract-core-relaxedsimd-lstm.wasm.js` (gz) | 1,455,779 |
| `ocr/lang/eng.traineddata.gz` | 2,952,873 |

Where the first read's time goes, 3 runs each:

| network | engine load (create + settings) | read (recognize) |
| --- | ---: | ---: |
| 20 Mbit/s, 80 ms RTT | 2,415-2,450 ms | 382-400 ms |
| 5 Mbit/s, 150 ms RTT | 7,837-7,846 ms | 397-442 ms |

The load is 86% of the wait at 20 Mbit/s and 95% at 5 Mbit/s: the wait is the download, not Tesseract.

## Change

- `src/client/lib/ocr.ts`: `warmReceiptReader()` starts `engine()` and drops a failure (`engine()`
  already forgets a failed load, so the read that follows loads again and shows its own error).
- `src/client/components/receipt-photo-reader.tsx`: the file input calls it `onClick`. Clicking the
  "Fill from a receipt photo" label fires that click on the input as the picker opens (the e2e
  below checks it; keyboard activation was not checked separately). A seller who never opens the picker loads nothing, as before. The note beside
  the button now says the first time, opening the picker starts loading about 7 MB (a seller who
  cancels the picker has still started that download, so the note says when it happens).

## After

Same harness, time from the moment the photo is chosen to the text, with the engine started at the
pick (before) or when the picker opened (after); the seller spends 0, 2 or 4 s in the picker. Medians
of 3 runs, cache and IndexedDB cleared before each:

| network | in picker | before | after |
| --- | ---: | ---: | ---: |
| 20 Mbit/s, 80 ms | 0 s | 2,805 ms | 2,773 ms |
| 20 Mbit/s, 80 ms | 2 s | 2,780 ms | **776 ms** |
| 20 Mbit/s, 80 ms | 4 s | 2,808 ms | **387 ms** |
| 5 Mbit/s, 150 ms | 0 s | 8,222 ms | 8,215 ms |
| 5 Mbit/s, 150 ms | 2 s | 8,192 ms | **6,219 ms** |
| 5 Mbit/s, 150 ms | 4 s | 8,190 ms | **4,210 ms** |

The saving is the time spent in the picker, up to the whole load: on a slow link it takes about 2 s
off for every 2 s the seller spends choosing.

Taking a photo with a phone camera, or finding one in the gallery, takes a few seconds, so for most
first reads the wait after choosing the photo is just the read.

## Verification

- `pnpm typecheck` clean; `biome check` clean on the three changed files.
- `pnpm test:unit --sequence.shuffle.files`: 58 files, 578 passed. The new
  `src/client/lib/ocr-warm.test.ts` (tesseract.js faked) pins one engine for a warm-up and the read
  that follows, the same `/ocr/` paths, and a failed warm-up retried by the read.
- e2e `test/e2e/21-receipt-photo.spec.ts` (`scripts/e2e-run.sh`, local D1): the existing test passes,
  and a new one checks that no `/ocr/` file loads before the picker opens, that `worker.min.js` and the
  core start loading once it opens and before a photo is chosen, that the read fills 21.41, and that
  only one worker loaded. With main's component and this branch's test, the new test fails (the
  engine does not load before the pick).

## Not changed (ranked, for the next run)

1. **The model download (2.9 MB) is cached in IndexedDB, the engine (1.46 MB gz) only in the HTTP
   cache**, and `public/_headers` sets no `Cache-Control` for `/ocr/*`, so a second visit revalidates
   them. The file names carry no hash (tesseract.js picks them by name), so a long `max-age` needs the
   tesseract.js version in the path first (`vite.config.ts`'s `ocrAssets()` could put it there).
2. **Three core builds ship** (`tesseract-core-{,simd-,relaxedsimd-}lstm.wasm.js`, 3.9 MB raw each)
   and a browser loads one. That costs deploy size, not visitor time; leave it unless the asset count
   or Worker static-asset limits bite.
3. Item 1 of `seller-books-app-first-load-perf-2026-11-27.md` (prefetch the P&L after sign-in) still
   stands.
4. An audit this run made on the way: every `inArray` over a user-sized list in the four bet Workers
   (seller-books, cmmc, jobshop-quote, payapps) is chunked or capped upstream (job-shop extraction at 50
   parts, 20 routings, 20 thread ids; PayApps 50 tickets per change order). Item 1 of
   `seller-books-worker-tests-perf-2026-11-28.md` is done; nothing to change.
