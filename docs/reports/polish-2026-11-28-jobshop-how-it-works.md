---
kind: polish
topics: [seo, product-build]
date: 2026-11-28
---

# Polish 2026-11-28: Job Shop Quote "how it works" walks through what the hosted app does today

Track: polish/0. Item 2 of `polish-2026-11-28-jobshop-dark-mode.md` (item 1 of the newest note,
the Seller Books site-level `.table-stack`, is open as PR #20194). Job Shop Quote is bet #2.

## What was weak

With AI reading off in the hosted app (`launch.aiReading: false`), steps 2 and 3 of `/how-it-works`
still described the AI version: "Forward the customer's email to your shop's intake address" and "A
second, separate pass checks every extracted value against the drawing". Each step then ended with the
same 64-word disclaimer saying none of that was switched on, and the lead added "Steps marked as not
switched on yet are built but off". A shop owner reading the page was told what the product does and
then told twice that it doesn't. The home page already had a launch-aware version of these steps;
the walkthrough didn't.

## What changed

`apps/jobshop-site/src/site/pages.ts`, `howItWorksPage()`:

- **AI reading off** (today): step 2 is "Add the RFQ and its files" (paste the email, upload the
  drawings and CAD files, or enter parts by hand; the CAD measurements unchanged). Step 3 is "It fills
  in what the RFQ states, and shows where": the rule reader's actual inputs (labelled lines, header-row
  tables, "Please quote 25 pcs of BRK-1001 Rev B" lines), each value shown beside its line and kept only
  if the line is in the RFQ (`verifyExtraction` runs on the rule reader's output too), unconfirmed until
  the estimator confirms, and a blocking issue instead of a guess. One short note follows: AI reading is
  built but off, and when on it adds the second check against the drawing.
- **AI reading on**: the old steps 2 and 3, unchanged, without the notes.
- The lead's "Steps marked as not switched on yet" sentence is gone (nothing is marked now).
- `AI_OFF_SHORT` (the first sentence of `AI_OFF`) is exported for this step; the FAQ keeps the full
  `AI_OFF`. The unused `aiNote` helper is removed.
- Every claim was checked against the app: `apps/jobshop-quote/src/shared/rule-reader.ts` (labels,
  tables, inline "N pcs of" lines), `extraction.ts` (`verifyExtraction`), and the "Paste the RFQ email"
  field in `src/client/routes/rfqs.tsx`.
- Test (`test/unit/site.test.ts`): while AI reading is off, the walkthrough carries the AI note once,
  shows the rule-reader step, and no longer has the second-pass, intake-address or "steps marked" text.
  `catalogue-export/` regenerated.

## Measured

Playwright on the catalogue export, before (origin/main) and after:

| | before | after |
|---|---|---|
| AI/inbound fine-print notes in the walkthrough | 3 | 2 (one AI, one inbound email) |
| words in `<main>` | 1,201 | 1,134 |
| page height at 390 px / 1280 px | 7,380 / 5,582 px | 7,133 / 5,429 px |
| `scrollWidth` at 390 px / 1280 px | 390 / 1280 | 390 / 1280 |
| jobshop-site unit tests | 182 | 183 pass |

Step 3 at 390 px, [before](img/polish-2026-11-28-jobshop-how-it-works-before.png) and
[after](img/polish-2026-11-28-jobshop-how-it-works-after.png).

## Still weakest, next

1. The CAD gap (item 1 of the dark-mode note): a hand-entered part never gets its STEP/DXF measurements.
2. The home band is long at 1280 px (item 3 of the dark-mode note): crop the customer-page phone still at
   the accept button.
3. No still of win/loss by customer or shop load (item 4 of the dark-mode note).
4. `AI_OFF` itself (FAQ, quoting module page) lists the labels as "Part number, Qty, Material, Finish,
   Due"; the rule reader also reads revision, tolerances, description and title-block DWG NO. Worth
   bringing in line with step 3.
