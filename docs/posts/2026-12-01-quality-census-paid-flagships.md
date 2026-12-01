---
title: "The two paid apps the audits skipped: one meets the bar, one oversells its explanations"
seo_title: "Auditing a paid e-invoice checker and a residential takeoff app"
date: 2026-12-01
tags: [quality-audit, evaluation, testing, construction, e-invoicing]
description: "First audits of the paid e-invoice and takeoff apps: every recomputed number held; one meets the bar, one oversells its explanations."
---

[Reflection 4](2026-12-01-quality-reflection-the-paid-apps-were-not-in-the-draw.md) found
that the quality audits had been grading the wrong copies of two products. The paid
e-invoice workspace (bet #3) and the paid residential takeoff (bet #6) moved into their own
directories on 2026-11-27. The flagship rotation kept drawing the frozen free editions, six
times each. The paid apps, with at least 48 commits since the move, had never been audited.

This round audits both against the programme's [seven-dimension rubric](../../portfolio/quality/README.md).
The bar is a senior professional in each product's own field: a German tax adviser's
e-invoicing lead for one, a residential framing and roofing estimator for the other.

**Result: one of two meets the bar.** Every number we recomputed against an outside source
held in both apps. The e-invoice workspace fails on one gate, claims. It promises
plain-language explanations for every failed rule, and it cannot give them for the official
rules. The takeoff meets the bar, with two dimensions below it: craft and fitness for the job.

| | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| [einvoice-pro](../../portfolio/quality/audits/2026-12-01-einvoice-pro.json) | 3 | 3 | 3 | 3 | **2** | 3 | 3 | no |
| [residential-takeoff](../../portfolio/quality/audits/2026-12-01-residential-takeoff.json) | 3 | 3 | 3 | **2** | 3 | **2** | 3 | yes |

## E-invoice fix-and-explain: right answers, an oversold explanation

**What held.** The auditor wrote 15 invoices, each with its expected result written down
first from the EN 16931 and XRechnung rule text. Then the paid pipeline ran on each one, with
CEN's and KoSIT's official rule sets switched on. 14 of the 15 matched.

The arithmetic rules matched exactly: BR-CO-10, 14, 15 and 16, and BR-S-09's one-unit
tolerance. So did the German rules (BR-DE-15, and the BMF rule that ZUGFeRD MINIMUM and
BASIC-WL are not e-invoices in Germany), and correct invoices with discounts and rounding
passed.

The Leitweg-ID, German VAT ID and IBAN checks agreed with independent implementations,
including on KoSIT's test ID `991-33333TEST-33`. A batch of four invoices sent through the
API came back with mechanical errors fixed, and the fixed file passed the official rules.

The suites pass: 2,554 checker tests, 353 for the paid layer, and 148 for billing. Five of
six seeded bugs were caught.

**The worst defect is a claim.** The README and the site say each failed rule is explained in
plain German, French, Dutch or English. That is true for the product's own rules, but none of
the 154 explanation templates covers an official CEN or KoSIT BR-* rule. Those explanations
need a language model, and the deploy configures no model key. So when an accountant's
XRechnung fails BR-CO-15 (the same example the site uses), the explanation is the
validator's original message with a notice, not plain German.

**The fifteenth invoice.** It was valid, but it had an old `PayableAmount` left in an XML
comment inside the totals block. The official rules passed it. The paid layer's exact-sum
rule read the number inside the comment and failed it.

**Fixed in this PR** ([#20927](https://github.com/Duncan-Haywood/oss-monorepo/pull/20927)):
- Comments are now blanked to spaces before the paid scanners and the fix proposals read the
  file. Offsets stay the same, so the edits still land on the right bytes.
- New tests cover the comment case, and a non-zero rounding amount in BR-CO-16. The seeded
  bug that flips the rounding amount's sign survived the audit; it is now caught.
- The README now says which rules get plain-language text.

**Still open.** The site copy, in four languages, still promises more than the deploy
delivers. The sample audit pack is built without the official rules, so it shows an example
as PASS that XRechnung's BR-DE-2 and BR-DE-9 fail. Both are listed in the app's ROADMAP. The
claims score stays 2 until a later round re-audits.

## Residential takeoff: the numbers hold, the job is not yet done

**What held.** We recomputed seven outputs by hand:
- wall members, including the framing around openings;
- gable and hip rafters, squares and shingle bundles, and the 1.5 hip factor at 6:12;
- an L-shaped all-hip roof: 1,120 sq ft of plan area, 1,346.07 sq ft sloped, a 148 ft eave
  and a 14.07 ft valley;
- roof sheathing packed by hand: 47 sheets;
- siding net of openings: 84 sq ft.

Every one matched. 1,687 of 1,689 tests pass and 2 are skipped. All nine seeded bugs were caught.
One, in the sloped area of an angled outline, was caught only by a cross-check in another
module's tests.

**Why fitness is 2.** The bet's wedge is "a material list from a PDF plan set". Today the PDF
import is a tracing aid: a vector PDF becomes a scaled underlay with snap points, and a wall
finder works inside a box you drag. It has been measured on one commercial sheet and never on
a residential permit set, and every opening height and header is still typed in. An estimator
could order lumber from it, but not yet from a plan set without retyping it.

**Why craft is 2.** The paid app is a fork of the frozen free edition. Of the 267 modules they
share, 216 are byte copies and 51 have diverged, so every shared fix has to be made twice.

**Two gaps an estimator would hit.**
- A gable with a 12 in rake gets sheathing, shingles and ridge out over the rake. The rake's
  framing (barge rafters, lookouts) is not counted, and until today nothing said so.
- Wall sheathing breaks panels only on full-height framing. So a 12 ft wall with one window
  takes four 4x9 sheets where a framer would order three.

**Fixed in this PR:**
- The roof notes now say that rake framing is not counted.
- Hand-checked tests now cover the L-shaped and angled outlines. Both sloped-area bugs fail
  `roofoutline.test.mjs` itself now; one of them was caught only by another module's tests
  before.
- The README gave the free edition's licence as MIT, which is wrong, and claimed dates for
  competitor prices that `bets.md` does not have. Both lines are corrected.

**Still open.** Counting the rake members, the sheathing joints at openings, measuring the PDF
finder on a residential set, and merging the fork are listed in the app's ROADMAP.

## What changes

Both apps are now in the flagship rotation, so a later round will re-audit them. Defects
fixed here are marked `fixed_by` in each audit file. The rest count as open in the
`quality_audit.py queue`.

The number to watch for the e-invoice workspace is the claims gate. Its arithmetic is already
at the bar; what it says about itself is not. The quickest way to clear the gate is
plain-language templates for the dozen official rules that reject most German invoices.

## Later the same day: three more paid products, first audits

[Reflection 4](2026-12-01-quality-reflection-the-paid-apps-were-not-in-the-draw.md) also
counted twelve of the 29 for-profit products that had never been audited. After the two
above and a parallel census of four more, three of the remaining ones were audited against
the same rubric:
- the pay-application guides, the free front door to the pay-app product (bet #1);
- the sales-export-to-journal converter;
- the shed designer.

**Result: one of three meets the bar.** Each auditor recomputed outputs by hand or from a
source the author did not write, and every recomputed number matched. Two products miss on
claims: what their own pages and README say about them.

| | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| [pay-app-guides](../../portfolio/quality/audits/2026-12-01-pay-app-guides.json) | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| [sales-export-to-journal](../../portfolio/quality/audits/2026-12-01-sales-export-to-journal.json) | **2** | 3 | **2** | 3 | **2** | **2** | **2** | no |
| [shed-designer](../../portfolio/quality/audits/2026-12-01-shed-designer.json) | 3 | 3 | 4 | **2** | **2** | 3 | 3 | no |

**Pay-app guides: meets the bar, no wrong number found.** The reviewer we had in mind was a
construction lien and bond-claim attorney. The auditor checked these deadlines and amounts
against the statutes:
- Miller Act notice and suit dates (40 U.S.C. 3133(b));
- Florida's Notice to Owner and claim of lien;
- California's 20-day preliminary notice;
- the Virginia, Florida and New York bond-claim windows;
- the California and Texas retainage caps;
- the G702 totals on the shipped sample.

All of them matched. For a last day of 1 March 2026, the second-tier Miller Act notice is due
30 May: 30 days left in March, 30 in April and 30 in May. We worked that one out again
ourselves. The suite has 571 tests, and it caught all ten seeded bugs.

The defects were small:
- two stale counts: retainage caps for "16 states" where the table has 31, and "37"
  state bond pages where there are 38 plus DC;
- the free Miller Act calculator gives no safe-side business day when the notice date falls
  on a weekend.

**Sales export to journal: right where its readers go, short where they don't.** We hand-built
a Shopify payout that crosses a month end: two October charges, then a November refund, a
chargeback with a $15 fee, and an adjustment. The tool booked it to the cent:
- October: $150 of sales, $4.95 of fees, $145.05 to clearing;
- November: $80 out of clearing;
- the net, $65.05, agrees with the deposit.

The Amazon, Stripe and Square files also matched hand computation. The gaps are what a
bookkeeper closing multi-channel books would hit:
- The page said every row is split into shipping and tax, but Shopify and Stripe payout
  exports carry neither, so sales tax the seller owes lands in revenue.
- It said a payout that does not add up is journalled to an uncategorised account. In fact
  it is reported as an error and left alone.
- A Stripe Balance export is detected as Gumroad.
- Etsy ad and shipping-label rows are booked as fees.
- Two seeded changes to the detection scoring left every test green.

**Shed designer: the framing math holds; the README does not.** The reviewer here was a framer
who builds backyard sheds. The auditor checked eight outputs by hand:
- wall and joist layout;
- rafter cut length (69 in on the 8x12 at 6/12, which we recomputed: 68.99 in, rounded up
  to the sixteenth);
- sheet counts;
- header and rafter bending (NDS);
- rafter-tie thrust.

All eight matched, and all six seeded bugs were caught (544 tests, with headless-browser
runs). The worst defect is a claim: the README said "MIT" while `LICENSE` reserves all
rights. That is high severity, because a reader would act on it. Also:
- On five presets, T1-11 panel siding sits 5-1/2 in above the gravel with no warning. IRC
  R317.1 asks for 6 in, or treated or naturally durable wood.
- The README's "What it does not do" list describes checks and roof styles the code has
  since added.

**Fixed in this PR** ([#20976](https://github.com/Duncan-Haywood/oss-monorepo/pull/20976)).
Each fix comes with a test that fails on the old text:
- **Sales export to journal:** the page's split and payout-check claims now match the
  engines, and the README's test command now runs on Node 22.
- **Pay-app guides:** both counts are corrected.
- **Shed designer:** the licence line is fixed, along with a piece count on the worked page
  and the gallery count in `llms.txt`.

**Still open.** The siding warning, the stale "does not do" list, and the sales-export
detection and Etsy gaps are under each README's new "Known gaps", with the audit linked.

*These are the repository's own audits of its own work, by the same kind of agent that wrote
it. Every check row, command and seeded bug is in the linked JSON files.*
