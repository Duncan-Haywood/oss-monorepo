---
title: "A first article inspection checker that reads the drawing's callouts and flags what gets an FAI sent back"
seo_title: "First article inspection checker: AS9102 Form 3 results against limits"
date: 2026-11-25
tags: [for-customers, machine-shop-guides, jobshop-quote, as9102, first-article-inspection, quality, aerospace, lead-magnets]
description: "Paste a first article's ballooned characteristics and results: each callout read into limits, each result judged, and a Form 3 style CSV. Free, in the browser."
---

An aerospace or defense first article report is usually a spreadsheet: one row per balloon on the drawing, the requirement copied from the callout, the measured value, the gauge, and a nonconformance number if it failed. That is AS9102 Form 3. Before it goes to the customer, someone checks every row against its tolerance by eye. On a 120-balloon part, that is where a reject without an NCR, a skipped balloon or a 4X hole with one reading gets through, and the report comes back.

The new **[first article inspection checker](https://marisstella.app/machine-shop-guides/first-article-inspection.html)** does that check. Copy the rows out of the spreadsheet and paste them in. Columns are found by their header (Char No., Requirement, Result, Tooling, NCR and the usual variants), and several result columns are read as several parts. Nothing is uploaded or saved.

## What it reads

Each requirement is read the way it is written on the drawing:

- `.500 ±.005` and `.500 +/- .005`; `.500 +.002/-.000`; limit dimensions such as `1.005/1.000` and `12.00-12.05`;
- `R.03 MAX`, `MIN .120`, `32 Ra`;
- geometric tolerances such as `⌖ Ø.010 Ⓜ A B C` and `Flatness .002`, read as zero to the tolerance;
- `4X` and `2 PLACES`, so four places need four readings;
- basic `[1.000]` and reference `(3.25)` dimensions, which are not inspected;
- threads and notes, which take ACC/GO/PASS or REJ/NO-GO/FAIL;
- a bare `2.500` with no tolerance, which takes the general tolerance you enter from the title block for its number of decimal places.

The limits it used are shown next to every requirement, so a misread is visible. A requirement it can't read is marked "not read". It is never passed.

## What it flags

- results outside their limits, and a reject with no nonconformance number;
- a balloon with no result, and balloon numbers skipped or used twice;
- fewer readings than places on a multi-place feature;
- "accept" written for a dimension that can be measured, since many customers want the actual value;
- readings within a set share of the tolerance band from a limit (10% to start). They pass, but are worth a gauge-capability check before the lot runs.

The download is a CSV with the Form 3 columns (char number, reference location, designator, requirement, results, tooling, nonconformance number) plus the limits, status and notes. Formula cells are neutralised and negative numbers are kept.

## Choices worth knowing

**Bonus tolerance is not added.** For a position at MMC, the checker judges the reading against the stated tolerance only. So a result it rejects might still be acceptable once the bonus is worked out. It never works the other way, where it accepts something the drawing would reject. The row says so.

**A zero-based tolerance is one-sided.** Flatness of .0001 against .002 is good, not "near a limit". An early build scored it as a two-sided band, which made a position of .0062 against .010 look like 24% used when it is 62%. The tests now pin that case.

**AS9102 is not reproduced.** It is an SAE standard, sold by SAE. The page describes the three forms and the usual triggers from customers' published supplier guides. The one dated rule it states comes from a customer clause, not the standard: Lockheed Martin's Q2A rev 12 asks for a full FAI after a production lapse of over two years (read 25 November 2026). Your own customer's clauses decide.

## Before the checker: the list itself (added 28 November 2026)

The checker starts from a list someone already typed. On a new part, typing it is the slow step: reading every callout off the drawing, numbering it, and copying the requirement into a row. [Job Shop Quote](https://jobshop-quote.marisstella.app/sign-up?from=first-article-post) now drafts that list from the drawing that came with the RFQ. On the RFQ page, a drawing PDF with a text layer gets a **First article list (CSV)** link. The download is a Form 3 draft, numbered in reading order so the numbers can become the balloon numbers:

- toleranced dimensions (`3.250 ±.005`, `4X Ø.201 +.003/-.000`, `1.0005/1.0000`, `45° ±1°`) with their lower and upper limits;
- geometric tolerances (`POSITION ⌀.010 A B C`, `⏥ .002`), from zero to the tolerance;
- threads (`1/4-20 UNC-2B X .50 DP 2 PL`, `M6x1.0-6H`) and surface finishes (`32 RMS`, `Ra 0.8`);
- each numbered drawing note, and the MATERIAL and FINISH lines;
- `4X` or `2 PL` repeated as 6.1 to 6.4, one row per place.

The title block's general tolerance is printed at the top and never applied to a bare number. Bare numbers aren't listed at all, because the date, the scale and the drawing number are bare numbers too. On an invented test drawing, the 16 rows came out in the expected order, with the expected limits, and nothing came from the title block. The test is in the app's code.

It is a draft, and the file says so. A PDF's text layer holds only what was written as text. A dimension drawn as geometry, a boxed basic dimension or a feature control frame drawn as lines is not in it, and neither is anything on a scanned drawing. The drawing zone column is still left for the inspector, along with the designator and the results. Paste the finished rows into the checker above to judge them.

## The ballooned drawing (added 28 November 2026)

The list's numbers only help if the same numbers are on the drawing. Next to the CSV, the RFQ page now has a **Ballooned drawing (PDF)** link. It downloads the customer's drawing with a numbered balloon beside each characteristic on the list, using the CSV's row numbers. A `4X` hole callout gets one balloon, `4`, for rows 4.1 to 4.4. Vertical dimensions get their balloon along the text, and a page that is shown rotated still gets upright numbers.

The positions come from the PDF's own text layer: where each callout's text is drawn on the sheet. The drawing itself is not rewritten. The balloons are added on top as a standard PDF update, so the original file is still all there, byte for byte, underneath. A callout whose text can't be found gets no balloon. It isn't put at a guessed spot, so a missing balloon on the sheet means that row needs placing by hand. On the invented bracket drawing in the app's tests, every listed characteristic got its balloon beside its callout. We checked that by rendering the file with a separate PDF reader (poppler), not only by reading our own output back.

Balloons on lines printed close together can't all sit right before their text, because each would land on the one above. The notes block and a title block are where that happens. So a balloon that collides with another one steps sideways along its own line until it is clear. Since 29 November, a balloon that had to move like that gets a thin leader back to the start of its callout, ending in a small dot. Before, it could end up out in the margin with nothing to say which line it numbered. On the test bracket, two balloons move: note 2 (`DEBURR ALL HOLES`) steps past the balloon for note 1, and the title block's `FINISH` line steps past `MATERIAL`. Both now point back at their lines, which we checked on a page rendered by poppler. A balloon that sits where it belongs gets no line, so the sheet stays clean. One that is pulled in at the edge of the page over its own text gets no line either, because the line would be hidden under the balloon.

Since 29 November the ballooned copy also carries a document title: the drawing's name, "first article balloons", and the serial numbers of the parts on the inspection sheet when any are typed (for example `BRK-1001 - first article balloons, S/N 001, 002`). That is what a PDF viewer shows in its title bar and what a document system lists, so a copy filed with one part's report says which parts it was ballooned for. The drawing's own author and dates are kept, and nothing on the sheet changes.

It shares the list's limits. Anything not written as text has nothing to balloon (a scanned drawing is read by OCR first, below). Check the sheet against the list before it goes in the report.

## The drawing zone, read from the border (added 28 November 2026)

Form 3 has a Reference Location column, and on a zoned drawing that is the zone: `C4`, the row letter and column number printed around the border. Filling it in means finding each callout and reading across to the edges, once per row. Job Shop Quote now reads it. When a drawing PDF prints its zone letters and numbers as text, the app finds them along the edges of the sheet and works out which zone each callout's text sits in. The CSV's Reference Location is filled in. The inspection screen shows the zone as a suggestion in each row, with a **Fill zones from the drawing's border** button. A zone the inspector types always wins over the one that was read.

The app doesn't assume a layout. It works out which way the labels run from the labels themselves. ASME drawings letter the rows from the bottom up and number the columns from the right. ISO drawings letter from the top down and number from the left. Both sheets of the two-sheet test drawing read correctly. A multi-sheet file gets the sheet too (`SH2 C4`). Borders that skip I and O are read as well. If a border's labels are drawn as lines, if an axis has fewer than three labels, or if the labels aren't evenly spaced, no zone is read. The zone is then left blank for the inspector. It is never guessed.

## Then the results, in the same list (added 28 November 2026)

Beside the CSV link there is now **Inspect first article**, which opens the same list as a screen in the app. For each row, the inspector checks the drawing zone (read from the border where it can be, above), types the result, the gauge and, on a reject, the nonconformance number. A row turns accept, reject or open as it's typed, using the same rules as the checker above:

- a measured row accepts when every reading is inside its limits, limits included. `3.250 3.251 3.256` against `3.250 ±.005` rejects, and the row says `3.256 is over the upper limit 3.255 in`;
- a surface finish has only a maximum, so only the maximum is checked;
- a thread gauge, a note or a material certificate needs "accept" or "reject" written in words. A number on one of those rows stays open;
- anything it can't read stays open. It is never accepted;
- a reject with no nonconformance number keeps the sheet from showing as complete.

A false read from the drawing's text can be marked "not a characteristic". It stays on the sheet and is left out of the counts. A characteristic the text missed, such as a boxed basic dimension or a frame drawn as lines, can be added with its own limits. It's numbered after the drafted rows. The results are saved with the drawing. From then on the Form 3 CSV carries them, with a count line at the top (accepted, rejected, open) and a verdict and reason on every row.

It is still arithmetic on the limits listed, not a sign-off. The inspector checks the list against the drawing and signs the report. Forms 1 and 2 are not filled in yet; the balloons are the separate download above.

## Scanned drawings, read in the browser (added 28 November 2026)

Plenty of drawings still arrive as scans: an old print run through the office copier, a fax turned into a PDF. A scan is a picture with no text in it, so everything above had nothing to read. The inspection screen now has a **Read the scan** button for those drawings. It reads the printed text with OCR (Tesseract, the open-source engine, running in your browser), so the drawing isn't uploaded anywhere for the read. Then it puts the words through the same list-maker as a drawing with a text layer. The dimensions, tolerances, notes and material lines it finds are listed with checkboxes. Each one you add gets its balloon on its callout, and the ballooned drawing, Form 3 and Forms 1 and 2 follow as usual.

OCR misreads small print, so the screen tells you where to look first:

- a row containing any word the engine was less than 60% sure of is marked *unsure read*;
- three misreads turned up on our own test scan, and the screen puts them right and says so. `@.201` becomes `Ø.201`, since no drawing writes an at sign before a number. A lone `+.005` or `£.005` after a dimension, with no minus side, becomes `±.005`. And datum letters read run together, `@.010AB` then `C`, are split back into `Ø.010 A B C` (added 29 November): the frame's dividing lines aren't spaces to the engine. That last fix only happens right after a geometric tolerance's symbol or name, and never for `TYP` or `MAX`. Rows fixed like that are marked unsure too;
- reading again only offers rows that aren't on the screen yet.

We tested it on the bracket drawing from the app's tests, printed to a 200 dpi greyscale picture, turned 0.4°, with noise, blur and JPEG compression added, roughly what a copier produces. From the scan it listed 11 of the 12 rows the original PDF's text gives, in the browser and in the Node test alike, plus the `Ra 63` surface finish, which the text-layer read of the same drawing misses. The one it missed at first was `2.200 ±.005`, a vertical dimension. Since 29 November each sheet is also read turned a quarter each way, which picks up text running up or down the sheet, and `2.200 ±.005` now comes through once, marked unsure because its `±` was read as `+`. `POSITION Ø.010 A B C` first came through without its datum letters. Since 29 November it comes through whole, marked unsure, so check the frame against the sheet. Anything drawn as lines rather than text still needs adding and clicking by hand, the same as on any drawing.

A sheet that goes through the feeder at an angle is the other everyday scan problem. Since 29 November the screen measures how far the scan is turned before reading it: it finds the angle at which the drawing's border, dimension lines and rows of text line up most sharply. If the sheet is 1° or more off, it straightens the picture first, in your browser, and maps every row it reads back onto the sheet as scanned, so balloons still land on their callouts. We tested this on the same bracket scan turned 1.5° to 6° either way, one copy per angle. Read as scanned, all 12 rows came back on 6 of the 13 copies. At 4° the material note and three of the four hole callouts went missing, and at -6° only 4 rows were left. Straightened first, all 12 came back on 12 of the 13. On the one that fell short (2°), the hole callout's `Ø` was misread as something no rule can safely correct. The angle came out within 0.05° every time, and the straightened rows landed within 5 points of where the same callouts sit on the crooked sheet. Straightening also turned up one more misread, `©.201` for `Ø.201`, which the screen now corrects like the at sign. On these turned copies the feature control frame's `Ø` sometimes reads as a `2` (`POSITION 2.010 A B C`). Since `2.010` is a number a drawing could print, the screen leaves it alone: check the frame. A sheet laid on the glass a full quarter turn out is still handled by the sideways reads.

### Text along a sloped edge (added 29 November 2026)

Straightening fixes a whole sheet that's a few degrees off. It does nothing for a single callout printed at an angle on a straight sheet. ISO-style drawings print a dimension along the edge it measures, so on a chamfer or a sloped face the text runs at an angle. Tesseract only reads text that runs across, give or take a few degrees. On our test scan with `2.200 ±.005` turned to 45°, it read the dimension when the sheet was turned anywhere from 38° to 55°, and at 30°, 35° or 60° it read nothing useful. So the screen now has an **Also read text at an angle** box. Tick it and each sheet gets ten more reads, turned 15°, 30°, 45°, 60° and 75° each way. Each read is drawn on a canvas big enough for the whole sheet, so no corner gets cut off. A line from those reads is kept only where no earlier read already had the text, and only if it has at least two digits. Ten slanted reads of ordinary text turn up the odd confident stray digit, and no dimension worth a row has fewer than two.

On the 45° scan, the angled reads add exactly one row, `2.200 ±.005`, with its balloon at the start of the text. On the plain scan they add nothing. The box is off by default because it more than quadruples the time a read takes. Tick it when the drawing has sloped text.

## Three pieces on one sheet (added 29 November 2026)

Not every first article is one part. A PO may ask for the first three pieces off the machine to be measured, or a part comes off a fixture with several stations and the customer wants each one checked. The free checker above already reads several result columns as several parts. The inspection screen now does the same.

Under the counts there is a **Serial number** box. Fill in the first piece's serial number, press **Add a part** for each of the others, and every row gets a result box per serial number. Each part is judged on its own by the rules above, and the row then takes the worst of them:

- `3.250`, `3.251` and `3.256` against `3.250 ±.005` on parts 001, 002 and 003 rejects the row, and the reason names the part: `S/N 003: 3.256 is over the upper limit 3.255 in`;
- a part out of its limits rejects the row even while another part has no result yet;
- a row stays open while any part has no result, and says which: `no result yet for S/N 002`;
- one nonconformance number on the row covers its rejects, or each rejecting part takes its own. A box opens beside a part's result once it rejects; a blank one uses the row's number. With 002 and 003 both out, `NCR-10` on 002 and nothing on the row, the reason ends `enter a nonconformance number for S/N 003`, and the sheet counts the row as a reject without a number until 003 has one.

Below the counts, each part gets its own line, such as `S/N 003: 0 accepted, 1 rejected, 6 open`, so a sheet where one piece is the trouble shows it. In the Form 3 CSV, the Results column becomes one column per serial number, `Results (S/N 001)` to `Results (S/N 003)`, and the Nonconformance Number column the same way (a rejecting part shows the number that covers it, its own or the row's), with each part's counts at the top. The serial numbers also fill the Serial Number field on Form 1. The sheet holds up to 10 parts. Taking one off takes its results and its own nonconformance number with it, and the parts after it move up a place.

## Where it fits

The [RFQ review checklist](https://marisstella.app/machine-shop-guides/rfq-review.html) flags an AS9102 requirement in the RFQ, so the inspection time can go into the [quote](https://marisstella.app/machine-shop-guides/job-shop-quote-calculator.html). This page is the other end of that job. Both are free front doors to two products for small machine shops. Job Shop Quote, the RFQ-to-quote app, and CMMC Workspace, for CMMC and ISO 9001 records, are both open on a free plan, and neither one's paid plans are on sale yet. See the [manufacturing page](https://marisstella.app/industries/manufacturing/).

The checker is arithmetic on what you paste, and the draft list is a reading of the drawing's text. Neither is an inspection, an approval or a substitute for your quality system, and neither is affiliated with SAE or any customer named here.
