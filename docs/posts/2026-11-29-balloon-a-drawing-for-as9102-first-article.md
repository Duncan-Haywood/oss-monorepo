---
title: "How to balloon a drawing for an AS9102 first article, from the PDF the customer sent"
seo_title: "Ballooning a drawing for AS9102 first article inspection"
date: 2026-11-29
tags: [for-customers, jobshop-quote, machine-shop-guides, as9102, first-article-inspection, ballooning, quality, aerospace]
description: "Number every characteristic, balloon the drawing to match, list it on Form 3, judge the results: a worked bracket drawing, 13 rows under 10 balloons."
---

An aerospace or defense purchase order that calls for an AS9102 first article puts one job in front
of everything else: go through the drawing, find every characteristic, give each a number, draw a
numbered balloon beside it on a copy of the drawing, and list the same numbers on Form 3. Only then
does anyone measure a part. On a busy sheet that is an hour or more of an inspector's time, and the
mistakes it makes (a skipped callout, a 4X hole listed once, a note nobody numbered) are the ones
that get the report sent back.

This post works one drawing through that job: what counts as a characteristic, how repeats and notes
are numbered, where the balloons go, and how each reading is judged. The numbers are what
[Job Shop Quote](https://marisstella.app/jobshop/first-article-inspection-software)'s first article
screen produces on the bracket drawing in its own test files, and a unit test
(`ventures/jobshop-quote/apps/jobshop-quote/test/unit/post-fai-ballooning.test.ts`) checks every row
and reason quoted here against the code, so this page cannot drift from what the app does. The
drawing is invented for the tests; it is not a customer's part.

## What gets a balloon

AS9102 asks for every design characteristic: anything on the drawing that the part has to meet.
In practice that is:

- **Toleranced dimensions**, each with its lower and upper limit worked out from the callout;
- **Geometric tolerances** (position, flatness, profile and the rest), measured from zero up to the
  tolerance;
- **Threads**, checked with a gauge, so the result is accept or reject rather than a number;
- **Surface finish**, a maximum;
- **Each numbered note** ("break sharp edges", "deburr all holes"), because a note is a requirement;
- **Material and finish** lines from the title block, usually verified by certificate on Form 2,
  but listed so nothing is dropped.

What does not get a balloon: the title block's general tolerance ("UNLESS OTHERWISE SPECIFIED"),
which sets the limits for untoleranced dimensions rather than being one, and bare numbers such as
the scale, the date, the sheet number and the drawing number.

**Repeats get one balloon and several rows.** "4X Ø.201" is one callout on the drawing but four
holes on the part, and each hole needs its own reading. The usual convention, and the one used here,
is one balloon numbered 3 and four rows numbered 3.1 to 3.4.

## The bracket drawing, ballooned

The test drawing is a motor-mount bracket: two outside dimensions (one written vertically), four
holes with a position tolerance, a surface finish, a tapped hole, two notes and a title block. From
the PDF's own text, the app drafts this Form 3 list:

| No. | Kind | Requirement as drawn | Lower | Upper | Recorded as |
| --- | --- | --- | --- | --- | --- |
| 1 | dimension | 4.000 ±.005 | 3.995 | 4.005 | value |
| 2 | dimension | 2.200 ±.005 | 2.195 | 2.205 | value |
| 3.1 to 3.4 | dimension | 4X Ø.201 +.003/-.000 | .201 | .204 | value, one row per hole |
| 4 | geometric | POSITION Ø.010 A B C | 0 | .010 | value |
| 5 | surface | Ra 63 | | 63 µin | value |
| 6 | thread | 1/4-20 UNC-2B | | | accept/reject (gauge) |
| 7 | note | Note 1: BREAK SHARP EDGES .010 MAX | | | accept/reject |
| 8 | note | Note 2: DEBURR ALL HOLES | | | accept/reject |
| 9 | material | MATERIAL: 6061-T6 ALUMINUM | | | accept/reject (cert) |
| 10 | material | FINISH: CLEAR ANODIZE | | | accept/reject (cert) |

That is 13 rows under 10 balloons. The general tolerance, "UNLESS OTHERWISE SPECIFIED: .XXX ±.005",
is shown in the header and never applied to a bare number.

The ballooned copy of the PDF puts each balloon just before its callout, on the same line, with the
row's number in it. The original drawing is kept as it was and the balloons are added over it, so
the customer's revision is still the one on the page. Three placements on this sheet are worth
noticing, because they are where hand ballooning usually goes wrong:

- **The vertical dimension.** "2.200 ±.005" reads bottom to top, so its balloon sits below the
  start of the text, not to the left of it where it would land on the part outline.
- **The notes.** A note's balloon sits before the note's own number, not on top of it. On this
  sheet note 2's balloon would have overlapped note 1's, so it steps out to the left and gets a
  short leader line back to its note.
- **The title block.** "MATERIAL" and "FINISH" are on adjacent lines; balloon 10 steps clear of
  balloon 9 the same way, with a leader.

All 10 balloons were placed and none was left unplaced. When the app cannot find a callout's text on
the drawing (a dimension drawn as lines, with no text in the PDF), it leaves that row without a
balloon rather than guessing a place, and the inspector clicks the spot on the drawing; the balloon
then goes just clear of the clicked feature with a leader to it, so it never covers what it numbers.

## Judging the readings

Once the part is measured, each reading is checked against its row's limits. This is the other place
a long Form 3 goes wrong: a hundred rows judged by eye. Typed into the app's inspection screen, the
bracket's rows judge like this:

| Row | Reading typed | Verdict and reason |
| --- | --- | --- |
| 1 | 4.0021 | accept |
| 1 | 4.001, 4.003, 4.007 | reject: "4.007 is over the upper limit 4.005 in; enter a nonconformance number" |
| 3.2 | .2045 | reject: "0.2045 is over the upper limit 0.204 in; enter a nonconformance number" |
| 3.2 | .2045, NCR-0412 in the NCR column | reject: "0.2045 is over the upper limit 0.204 in" |
| 1 | ok | accept, with "accepted by the inspector; the limits were not checked" |
| 6 | 4.003 | open: "write accept or reject (this row is checked, not measured)" |
| 6 | go | accept |

Three rules sit behind that table. Several readings on one row are each checked, and the row rejects
on the first one out of limits. A reject stays incomplete until it has a nonconformance number, so a
report cannot go out with an unexplained reject. And a row measured as a value that the inspector
marks "ok" is accepted but says plainly that nobody checked the number.

## Scanned drawings

Older customers still send scans: a picture of the drawing in a PDF, with no text in it. Nothing
above works on a scan until the text is read, so the app offers OCR in the browser, on request (the
drawing is not sent anywhere for it). Each sheet is read upright and turned a quarter each way, for
dimensions written up or down the sheet. A sheet fed through the scanner crooked (1° to 8°) is
measured and straightened before it is read: in the app's tests, the bracket scan turned between
1.5° and 6° gave every expected row at 12 of 13 angles once straightened, against 6 of 13 read as
scanned. Rows read from a scan are proposed for the inspector to check, with unsure reads marked,
and dimensions drawn without any text still need to be added and clicked by hand.

## What it is and is not

What comes out is a draft for an inspector to check against the drawing, not a finished AS9102
report: the app does not measure parts, and the person who signs the report checks every row. Beside
Form 3, it drafts Forms 1 and 2 from the RFQ, the won quote and the drawing's material, special
process and test callouts, and it reads a zoned border into each row's reference location where the
drawing has one. Up to 10 parts can be measured on one sheet, each judged on its own.

If you quote AS9102 work, the [guide to quoting first article
inspection](https://marisstella.app/jobshop/how-to-quote-first-article-inspection) prices the
ballooning, measuring and paperwork on a part at 1, 10 and 100 pieces. If you already have a
first article spreadsheet and only want the rows judged, the free [first article inspection
checker](https://marisstella.app/machine-shop-guides/first-article-inspection.html) does that in the
browser with nothing uploaded. The first article screen is part of
[Job Shop Quote](https://marisstella.app/jobshop/first-article-inspection-software), which is in free
early access; paid plans are not on sale yet.

*This post describes software behaviour on an invented test drawing. It is not quality, legal or
contractual advice; your customer's purchase order and quality clauses decide what a first article
must contain.*
