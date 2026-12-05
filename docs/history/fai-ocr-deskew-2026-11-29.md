# Straightening a crooked scan before OCR (jobshop-quote, 2026-11-29)

Bet #2 (Job Shop Quote), first article inspection. The inspection screen reads a scanned drawing
with Tesseract in the browser (`src/client/lib/ocr.ts`). Every scan fixture until now was turned
0.4°. This note records what a sheet fed in crooked does to the read, and what straightening it
first buys. The measurements drove `SKEW_MIN_DEG` in `src/shared/scan-skew.ts`.

## How it was measured

- **Copies:** `bracket-drawing-chrome.pdf` was printed to a 200 dpi greyscale picture (poppler
  `pdftoppm -r 200 -gray`) and turned by each angle with ImageMagick (`-rotate <a> -gravity center
  -extent 2214x1718`). Then the same noise, blur and JPEG 70 as `bracket-drawing-scan.pdf` were
  added (`test/fixtures/pdf/README.md`). Positive angles are clockwise.
- **Noise:** ImageMagick's noise is random, so each angle is **one sample**. A different noise
  draw can change a count by a row.
- **Read:** the same engine and model as the browser (tesseract.js 7, `4.0.0_best_int`), sparse
  text, `user_defined_dpi` 200. The ±5° and −6° copies were read with the dpi hint at 300, which
  only differs from 200 in the hint.
- **Count:** the rows `draftFromOcr` drafts. The straight drawing gives 12: two notes, the length,
  four hole callouts, the thread, the surface finish, the position frame, material and finish.
  The vertical dimension comes from the quarter-turn read and is not counted here.

## Results

| Turn | Read as scanned | Straightened first (measured angle) |
| --- | --- | --- |
| 0.4° | 12 | not straightened (under 1°; measured 0.4) |
| 1.5° | 12 | 12 (1.525) |
| −1.5° | 12 | 12 (−1.475) |
| 2° | 12 | **8** (1.975): the hole callout's Ø read as `@. por` |
| −2° | **9** | 12 (−1.975) |
| 2.5° | 12 | 12 (2.5) |
| −2.5° | 12 | 12 (−2.475) |
| 3° | 12 | 12 (3.025) |
| −3° | **11** | 12 (−2.975) once `©.201` is read as `Ø.201` (9 before that fix) |
| 3.5° | **11** (thread class, finish truncated; material lost) | 12 (3.475) |
| 4° | **8** | 12 (4.0) |
| −4° | **10** | 12 (−3.975) |
| 5° | **8** | 12 (5.0) |
| −6° | **4** | 12 (−6.0) |

Read as scanned, all 12 rows came back at 6 of 13 angles. Straightened first, they came back at
12 of 13. The one miss straightened (2°) is a single glyph read badly, not a geometric problem.
Resampling with nearest-neighbour instead of bilinear gave the same counts, so the miss is not
interpolation blur. The measured angle was within 0.05° every time, in 40 to 85 ms on a
2214 x 1718 picture, and straightening took 110 to 210 ms (Node, this container).

**Threshold.** Below 1° nothing is straightened, so the 0.4° fixtures and their tests read exactly
as before. From 1.5° up, straightening matched or beat the as-scanned read at every angle except
2°. The table gives no reason to start higher.

**Browser.** In Chromium (`test/e2e/20-fai-scan-ocr.spec.ts`, the committed 4° fixture
`bracket-drawing-scan-skew.pdf`), the read with straightening turned off (threshold set to 99)
drafted 6 rows. The notes, the material, the finish and three of the four hole callouts were
missing. With straightening, every row came back, and so did the vertical `2.200 ±.005` from the
quarter-turn read. The material note's balloon spot was within 15 points of where the callout sits
on the crooked sheet.

## How it works

`skewAngle` downsamples the picture to at most 1,200 cells across and marks the cells that have
ink. It then picks the angle within ±8° whose sheared row histogram has the largest sum of
squares. This is the projection-profile method: a drawing's border, dimension lines and rows of
text all line up at the true angle. The search runs at 0.25° steps, then at 0.025° steps around
the best one.

`straighten` turns the picture back onto a slightly larger canvas so no corner (and no title block)
is cut off. `back` maps each pixel of the straightened picture to the scan's pixel, and `ocr.ts`
composes it with pdf.js's viewport mapping, so balloons are drawn on the sheet as scanned. Turning
a sheet a quarter does not change its skew, so the two sideways reads are straightened by the
angle measured on the upright read. The zoned border is read on the straightened picture too.

## Not done

- Text printed at an angle on a straight sheet (a single callout along a slanted leader) is still
  read only upright and at quarter turns. It waits on shops sending such drawings (ROADMAP item
  17).
- A frame's `Ø` read as `2` (`POSITION 2.010 A B C`) on the turned copies is left as read.
  `2.010` is a number a drawing can print, so no rule fixes it.
