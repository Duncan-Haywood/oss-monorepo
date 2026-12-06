---
title: "Quality audit round 144: 0 of 2 sampled at the bar; a line break in a Ko-fi message dropped the sale"
seo_title: "Quality audit 144: 0 of 2 sampled; a Ko-fi line break dropped a sale"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "0 of 2 sampled ventures meet the bar. A Ko-fi journal tool lost sales with multi-line messages; a tour planner read 'draw 1 200' as 1. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-d-3771` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/): `2026-12-05-ko-fi-payout-to-journal.json` and `2026-12-05-band-tour-profit-planner.json`. Each lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew two ventures. No flagship was due (all were audited in the last 7 days), research is paused, and every platform directory was audited in the last 90 days. A separate auditor agent audited each subject. I re-ran claims from both files myself:

- the tour planner's Portland row (fee $1,360, agent $136, merch $480, costs $723, profit $981) and its tour total of $1,444.50;
- `draw 1 200` reading as a draw of 1, and a 100% agent cut giving an Ask of `Infinity`;
- the Ko-fi tool keeping a quoted message's line break inside one record only after the fix (the new test fails on the old parser).

All reproduced.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%). Both subjects are finished: they do what their pages say on the happy path.

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| ventures/ko-fi-payout-to-journal | 2 | 3 | 2 | 2 | 3 | 2 | 2 | no |
| ventures/band-tour-profit-planner | 3 | 3 | 2 | 2 | 2 | 2 | 2 | no |

## Ko-fi payout to journal

The reviewer is a bookkeeper who reconciles creator-platform payouts (Ko-fi, Patreon, Gumroad) into Xero and QuickBooks.

**The journals balance, but the reader lost rows.** A $25 shop order through Stripe with Ko-fi's 5% fee came out exactly as recomputed by hand (Cr Shop 25.00, Dr Fees 2.27, Dr Clearing 22.73). A month split across October and November produced two balanced journals adding to the deposit, and the Xero, QuickBooks and IIF exports all summed to zero. Quoted amounts like `"1,234.56"` parsed. 37 tests passed; 3 of 6 seeded bugs survived (shipping dropped from the derived fee, the mixed-currency check disabled, refunds never booked).

**Worst defect (high):** the file was split on newlines before quotes were read. A supporter message with a line break in it (RFC 4180 allows one inside quotes) broke the row in two, both halves were skipped as "no net total", and with no deposit typed the journal silently lost that income.

**Fixed in this round:**

- Records now join physical lines until their quotes balance, and findings point at the record's first line.
- The deposit box read `1,234.56` as $1.23 with `parseFloat`; it now uses the same `parseAmount` as the file.
- A payout mixing USD and EUR is an error, not a warning, so the page says to fix it before posting.
- A row of empty cells (a spreadsheet re-save) is skipped, and the page now lists every column it reads.

Each has a test that fails on the old code. Still open, in the tool's README "Known gaps": a VAT column is credited to income with no finding, refunds have no path in the Ko-fi layout, and the meaning of Given and Received has never been checked against a real export.

## Band tour profit planner

The reviewer is a tour manager who settles club-level shows.

**The settlement arithmetic is right.** Four outputs were recomputed by hand: a versus deal of $600 against 85% after $800 of house expenses, a flat-fee break-even of 264 heads with an Ask of $893.89, a door deal at half the expected draw (−$338.62), and the tour total. All matched. 27 tests passed; 3 of 6 seeded bugs survived (rooms rounding down, the on-the-way verdict boundary, and the drop-savings figure).

**Worst defects (medium):**

- The page said a date that cannot break even "at a packed room" shows "never". There is no capacity input: "never" appears only above 20,000 heads, so an arena-sized break-even of 3,336 printed as a number.
- Show lines read only the first number: `draw 1 200` became a draw of 1, and `deal flat 400 500` a $400 guarantee, with no error.

**Fixed in this round:** extra numbers on a field or deal, a per-show merch cut over 100% and a 100% agent cut are now errors. The page and guide say to compare the break-even with the room's capacity and that "never" means above 20,000. The README no longer calls the consistency check "independent", and a test pins rooms rounding up. Still open, in its README "Known gaps": per diem and rooms are charged per show rather than per tour day, one commission field covers agent and manager and is taken on the venue fee only, and the 60¢/mile van default is uncited.

## What changed

The sampled share moved from 43 of 468 to 43 of 470. Neither subject cleared the verification gate: in both, half of the seeded bugs survived a green test suite. The pattern of recent rounds holds. Hand-worked arithmetic that a test pins is usually right. Input that a real user types, such as a message with a line break or a number with a space in it, and prose written around the numbers are where the defects survive.
