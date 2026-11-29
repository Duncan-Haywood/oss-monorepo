# PDF fixtures (page counting and text)

Made for these tests on 2026-11-25; the text on each page is "SHEET n OF m" or "SHEET n", nothing
else. Page counts checked with poppler's `pdfinfo`.

| File | Made with | Pages |
| --- | --- | --- |
| `drawing-1-chrome.pdf` | Chromium `page.pdf()` (Playwright) | 1 |
| `drawings-12-chrome.pdf` | Chromium `page.pdf()` | 12 |
| `sheets-15-libreoffice.pdf` | LibreOffice 24.2 `--convert-to pdf` from a text file | 15 (the 15th is blank: `pdftotext` reads SHEET 1 to 14) |
| `united-15-pdfunite.pdf` | poppler `pdfunite` of a 3- and a 12-page Chromium file | 15 |
| `bracket-drawing-chrome.pdf` | Chromium `page.pdf()` (Playwright, 2026-11-28) of an invented bracket drawing in HTML: dimensions, a vertical dimension, a hole callout, a position tolerance, a thread, notes and a title block, for the first article balloons (`src/shared/fai-balloons.test.ts`) | 1 |
| `bracket-drawing-scan.pdf` | `bracket-drawing-chrome.pdf` printed to a picture and wrapped as a scan (2026-11-28): poppler `pdftoppm -r 200 -gray -png`, then ImageMagick `convert -rotate 0.4 -attenuate 0.4 +noise Gaussian -blur 0x0.6 -quality 70` to a JPEG and `convert -density 200` to a PDF (797.04 x 618.48 points, one DCTDecode picture, no text layer), for the first article OCR (`src/shared/fai-ocr.test.ts`, `test/e2e/20-fai-scan-ocr.spec.ts`) | 1 |
| `bracket-drawing-scan-down.pdf` | `bracket-drawing-scan.pdf`'s picture (2026-11-29) with the vertical "2.200 ±.005" turned half a turn where it stands, so it runs down the sheet: poppler `pdfimages -j`, then ImageMagick `convert scan.jpg \( +clone -crop 50x135+1460+565 +repage -rotate 180 \) -geometry +1460+565 -composite -quality 70` and `convert -density 200 -units PixelsPerInch` to a PDF (same page size, no text layer), for the third OCR pass (`src/shared/fai-ocr.test.ts`, `test/e2e/20-fai-scan-ocr.spec.ts`) | 1 |
| `zoned-drawing-chrome.pdf` | Chromium `page.pdf()` (Playwright, 2026-11-28) of an invented two-sheet drawing in HTML with zoned borders: sheet 1 ASME-style (letters A-D from the bottom up, numbers 1-8 from the right), sheet 2 ISO-style (A-F from the top down, 1-8 from the left), a few callouts and a title block, for the drawing zones (`src/shared/drawing-zones.test.ts`) | 2 |
| `zoned-drawing-scan.pdf` | Sheet 1 of `zoned-drawing-chrome.pdf` printed to a picture and wrapped as a scan (2026-11-29), as `bracket-drawing-scan.pdf` was: poppler `pdftoppm -r 200 -gray -png -f 1 -l 1`, then ImageMagick `convert -rotate 0.4 -attenuate 0.4 +noise Gaussian -blur 0x0.6 -colorspace Gray -quality 70` to a greyscale JPEG and `convert -density 200 -units PixelsPerInch` to a PDF (797.04 x 618.48 points, one DCTDecode picture, no text layer), for the zone border read on a scan (`src/shared/zone-labels.test.ts`, `test/e2e/20-fai-scan-ocr.spec.ts`) | 1 |
