# Job Shop Quote scan OCR: a sheet's reads on up to three engines at once, 3.4 s to 2.0 s (2026-12-05)

Perf track, version 0. The security queue was fully claimed, there was no agent-workable `perf:`
backlog item, and the open perf PRs already covered CI, the Pages build and several test suites.
This run took item 3 of the "Not changed" list in
`jobshop-quote-ocr-tests-perf-2026-11-30.md`: the product's own OCR. It is what an inspector at a
job shop (bet #2) waits on when they ask Job Shop Quote to read a scanned drawing for a
first-article inspection.

## Reading

`readScan` in `src/client/lib/ocr.ts` reads each sheet three times: upright, a quarter turn
clockwise, a quarter turn anticlockwise. With "Also read text at an angle" ticked, it reads ten
more (`ANGLED_TURNS`). Every read ran one after another on one Tesseract worker (WebAssembly in a
Web Worker), so the other cores sat idle.

The 2026-11-30 pass had already shown that which engine makes a read does not change what it reads
(29 of 29 reads identical in Node). It left two questions for a browser: how much faster, and at
what memory cost.

### A bench first (Chromium, outside the app)

A throwaway Playwright page loaded the same tesseract.js build, core and model the app serves
under `/ocr/`. It drew the fixture scan's JPEG at 300 dpi upright, at 90° and at 270°, then read
the three on one, two or three engines. It recorded the time to read and the peak RSS of all the
Chromium processes, sampled every 200 ms. 4-core cloud container, headless Chromium, two runs per
setting.

| engines | `bracket-drawing-scan` reads | `zoned-drawing-scan` reads | peak RSS |
|---:|---:|---:|---:|
| 1 | 3,410 / 3,478 ms | 2,955 / 2,868 ms | 812 MB |
| 2 | 2,391 / 2,510 ms | 2,050 / 2,149 ms | 975 MB |
| 3 | 1,897 / 2,120 ms | 1,475 / 1,633 ms | 1,136 MB |

Starting an extra engine took about 100 ms once the model was in IndexedDB. Each extra engine
cost about 160 MB while it ran. All three reads hashed the same on one engine and on three.

## Change

`src/client/lib/ocr.ts` and one pure helper:

- **`ocrEngines(cores, memoryGb)`** (`src/shared/fai-ocr.ts`, unit-tested) gives the number of
  engines: one per core past the first, at most three, and one when `navigator.deviceMemory` says
  under 4 GB. A 2-core laptop or a low-memory phone reads as before.
- **`Engines`**, a small pool made for each `readScan`. It starts with the page's engine (kept, as
  before) and makes another only when a read would otherwise wait. A read holds its engine from
  its first `setParameters` to its last result, including the border's zone reads, so one read's
  settings never reach another. The extra engines are terminated when the read ends, so the
  memory is held only while it runs. If an extra engine fails to start, the pool stops growing
  and the read waits for an existing engine.
- **The quarter-turn reads run at once.** `readSheet` is split in two. `drawSheet` renders with
  pdf.js, measures the skew and straightens; it runs on the page, one sheet picture after another.
  `readDrawn` is the engine's part. The skew is measured on the upright picture before any read,
  so the turned pictures no longer wait for the upright read. `turnedLines` still filters in the
  one-engine order: upright, then clockwise, then anticlockwise.
- **The angled reads run at once too.** Each gets its own turned canvas, drawn only once an engine
  is free, so no more canvases are held than there are engines. `onRead` keeps them in
  `ANGLED_TURNS` order after all ten finish, the same order as before.

`readBorders` (text-layer PDFs with an outlined border) is unchanged.

## Verification

- **Same answers, in the app.** For the measurement only, a `console.log` in `readScan` dumped
  every page it returned: each word's text, box and confidence, the page point `toPdf` maps the
  word's corner to, and the zone grid. `test/e2e/20-fai-scan-ocr.spec.ts` ran twice on `main` and
  twice on this change, with a temporary `page.on("console")` writing the dumps to a file. All
  four dumps are identical across the spec's seven reads: upright, down, angled (with and without
  the angled reads), zoned and crooked. The log and the listener were removed afterwards.
- **Time, from the same dumps** (`performance.now()` around `readScan`, including the engine
  start-up; the Playwright Chromium of this container, 4 cores):

  | read (spec 20) | `main` (2 runs) | this change (2 runs) |
  |---|---:|---:|
  | bracket scan, first read | 3,489 / 3,434 ms | 2,051 / 2,081 ms |
  | same scan, read again | 2,722 / 2,521 ms | 1,293 / 1,213 ms |
  | text running down | 3,362 / 3,283 ms | 2,041 / 1,940 ms |
  | zoned border | 2,854 / 3,022 ms | 1,877 / 1,845 ms |
  | crooked scan, straightened | 3,444 / 3,488 ms | 2,407 / 2,581 ms |
  | 45° scan, quarter turns only | 3,291 / 3,312 ms | 2,034 / 1,994 ms |
  | 45° scan, with angled reads (13 reads) | 17,722 / 17,529 ms | 7,656 / 8,332 ms |

  Spec 20 as a whole: 53.9 s and 53.1 s on `main`, 36.9 s and 37.0 s on this change.
- E2E specs 20 and 22 (all the browser OCR specs): 6 of 6 pass.
- Unit suite: 136 files, 1,347 tests pass. `tsc --noEmit` clean, Biome clean.

## Not changed (ranked, for the next run)

1. **`readBorders`** reads one sheet after another. A multi-sheet CAD export with an outlined
   border would gain the same way: one `Engines` for the call, sheets read at once. No fixture has
   more than one sheet, so measure on a made one first.
2. **The border's zone reads** (`readBorder`) read up to a few dozen glyph tiles in a row on the
   upright read's engine. They are short reads; spreading them over the pool would need the
   `SINGLE_LINE` settings on each engine and back. The upright read already overlaps the turned
   reads, so expect a few hundred ms at most.
3. **Sheets one after another.** A ten-sheet scan still reads sheet by sheet, three engines per
   sheet. Drawing the next sheet while the last reads finish would hide the pdf.js render
   (about 100 to 300 ms a sheet) at the cost of one more canvas held.
4. **PayApps' scanned SOV import** (`src/client/lib/ocr.ts` in `ventures/payapps/apps/payapps`) reads
   its pages on one engine too. The same pool and the same dump check would carry over.
