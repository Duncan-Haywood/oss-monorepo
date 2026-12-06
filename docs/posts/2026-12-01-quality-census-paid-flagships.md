---
title: "Six paid apps the audits skipped: two meet the bar"
seo_title: "Auditing six paid small-business apps for correctness"
date: 2026-12-01
tags: [quality-audit, evaluation, testing, construction, e-invoicing]
description: "First audits of six paid apps: two meet the bar; the worst defects were a wrong DPI, a wrong EU exemption rule and unbuilt features sold."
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

## Four more paid products, never audited before

Reflection 4 counted 12 of the 29 for-profit products with no audit at all. A second census
the same day took four of them, all sold as subscriptions. Each auditor ran the product's own
tests, recomputed at least three outputs against a source its authors did not write, and
seeded bugs to see whether the tests caught them.

**Result: one of four meets the bar.**

| | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| [machine-shop-guides](../../portfolio/quality/audits/2026-12-01-machine-shop-guides.json) | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| [babysitting-business-kit](../../portfolio/quality/audits/2026-12-01-babysitting-business-kit.json) | 3 | 3 | **2** | 3 | 3 | 3 | 3 | no |
| [local-site-studio](../../portfolio/quality/audits/2026-12-01-local-site-studio.json) | **2** | **2** | 3 | **2** | **2** | **2** | **2** | no |
| [print-atelier](../../portfolio/quality/audits/2026-12-01-print-atelier.json) | **2** | **2** | **2** | **2** | **2** | **2** | **2** | no |

**Machine shop guides (meets the bar).** Every recomputed output matched:
- the SPRS weights (44 five-point, 14 three-point and 51 one-point requirements, a floor of -203);
- the 88-point line for Conditional Level 2 status under 32 CFR 170.21;
- steel bar weights against the standard table (1 in round 2.673 lb/ft);
- the DFARS 72-hour report deadline across a daylight-saving change.

402 tests pass and 6 of 8 seeded bugs were caught. The two that survived both moved the 88-point
line by one, which no test pinned. This PR adds that boundary test, and both seeded bugs now
fail it. Still open: there is no gauge-calibration tool, which an AS9100 quality manager
would look for first. The STEP page also says 68 parts were checked when 9 are committed.

**Babysitting business kit (one gate short).** Every tax constant matched Rev. Proc. 2025-32,
Publication 926 and the IRS mileage page. The miss was the quote. A sit that starts after
midnight (00:30 to 03:00) got no late-night extra, though the code's own comment says the late
window runs until 6am, so it quoted $60 instead of $72.50. Three exact-threshold rules were
untested: the $3,000 household-employee line, the July 1 mileage change and the edge of the
cancellation window. Both are fixed here, and all four seeded bugs are now caught.

**Local Site Studio (below the bar on correctness and claims).** The billing arithmetic and
Stripe status handling held, and all 4,059 tests pass. Two high defects:
- **A wrong legal rule.** The European Accessibility Act exempts microenterprises. Recommendation
  2003/361/EC defines one as fewer than 10 staff with turnover *or* balance sheet at most
  €2 million. The product marked any shop over €2 million turnover as obligated. So a five-person
  shop that is exempt on its balance sheet would have been sold a compliance job, which the
  product's own rules forbid.
- **Features sold that did not exist.** The $199-a-month tier listed an "AI phone agent for your
  business line" and appointment booking. No phone provider is wired up; what is delivered is a
  call-script pack.

Both are fixed in this PR. Still open: a placeholder postal address in outreach email, which
CAN-SPAM forbids, and an operator dashboard that is open when its password is unset.

**Print Atelier (2 on every dimension).** What ships is a free in-browser print-file checker.
The marketplace in the README is a local Next.js demo with no deployed route and no checkout.
The checker had a real bug. It turned a portrait file sideways whenever the file's shape fell
between the print size's and square. So a 2400x3000 file at 11x14 showed 171 DPI, against
214 by hand, and could block a master that clears the 150 DPI floor. Its own guide also said
"a quarter" where the ratio is a third. Both are fixed here.

The audit also found a fault outside the product, in the site build. Every product without its
own `llms.txt` got a generated one calling its code "FSL-1.1-MIT-licensed". For the 22 products
whose LICENSE reserves all rights, that was false. The build now reads each product's
LICENSE. Still open: the three order-economics paths disagree on the card fee (3% flat against
2.9% + $0.30), and seeded money-path bugs leave the tests green.

**Across all six.** Two of the six paid products audited for the first time today meet the bar
(33%, Wilson 95% 10% to 70%), against 12 of the 17 audited before today (reflection 4). Every
fix above is marked `fixed_by` in its audit file; the scores stay as found until a later round
re-audits. Six paid products are still unaudited: ig-media-pipeline, pay-app-guides,
petal-and-wing, real-estate-agent-photo-app, sales-export-to-journal and shed-designer.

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

## Re-audit the same day: the shed designer's open defects

A [re-audit](../../portfolio/quality/audits/2026-12-01-shed-designer-reaudit.json) checked all
eight shed-designer defects against `main` after #20976. Three were closed: the licence line,
the piece count and the gallery count. Five were still open on arrival, so **claims stays at 2**
and the designer still misses the bar until a later round re-scores it. Three new
hand recomputations on the 8x12 classic matched the engine:
- rafter cut of 69 in;
- gravel pad of 1.728 cu yd;
- roof deck of 134.16 sq ft.

**Fixed in [#21002](https://github.com/Duncan-Haywood/oss-monorepo/pull/21002):**
- **Siding clearance.** T1-11, LP SmartSide panels and board-and-batten under 6 in from the
  ground now get a warning that cites IRC R317.1. The five presets that sat their skids
  straight on the gravel now stand on 4 in solid blocks. That gives 9-1/2 in of clearance and
  adds $32.04 to the classic 8x12 ($3,451.61 before tax). A seeded change to the 6 in limit is
  caught.
- **Limits that match the code.** The README's "What it does not do" and the worked page's
  "When to use something else" now list what the tool checks and frames: headers sized by
  load, uplift, racking and the foundation, plus lean-to, saltbox, gambrel and loft.
- **One structural engine in two places.** A test now fails if `structure.mjs` drifts from
  its `open-house-plans` original.

Still open: `model.mjs` is one 2,644-line module.

## Re-audit the same day: the pay-app guides after five new pages

A [re-audit](../../portfolio/quality/audits/2026-12-01-pay-app-guides-reaudit.json) of the
pay-application guides checked all four defects from the morning audit. It also checked the
five calculators added since: mobilization, allowances, material escalation, unit-price
billing and demolition billing. **It still meets the bar, 3 on every dimension.**

- **All four earlier defects are closed.** The two stale counts were already fixed. The other
  two are fixed in [#21114](https://github.com/Duncan-Haywood/oss-monorepo/pull/21114).
- **The free Miller Act calculator now gives a safe date.** When the 90-day notice or the
  one-year suit date falls on a weekend or a federal holiday, it shows the business day
  before, as the paid app and the state bond pages already did. Last day 2026-03-01 gives a
  Saturday notice date, 30 May, so act by Friday 29 May.
- **Five more states' bond dates are checked by hand.** Florida, Virginia, New York,
  Washington and Ohio are counted from each statute's days, in a test that runs even outside
  this monorepo. Before, only Texas was.
- **Eight new figures, worked by hand, all matched.** Mobilization steps and caps on both
  bases, allowance overruns and credits with markup, escalation in four clause shapes, and
  unit-price extensions. 611 tests pass, and 5 of 6 seeded bugs were caught.

Still open, both low: the Miller page's countdown runs to the statute's date, not the safe
date. And 33 of 39 bond jurisdictions are checked only against the paid app's source, a
check that is skipped outside the monorepo.

## Re-audit the same evening: the residential takeoff's seven defects

Eleven product commits landed on the residential takeoff after its first audit. A
[re-audit](../../portfolio/quality/audits/2026-12-01-residential-takeoff-reaudit.json)
checked all seven earlier defects against `main`.

**Four are closed:**
- **Rake framing is counted.** A 28 x 40 ft 6:12 gable with a 12 in rake now gets 4 barge
  rafters of 200-7/16 in and 36 ladder blocks of 10-1/2 in. We worked both out by hand: the
  block is the rake less the 1-1/2 in barge, and each 200-7/16 in barge takes
  floor(200.4375 / 24) + 1 = 9 blocks. At an 18 in rake it switches to 36 flat 2x4 lookouts of
  47-3/4 in, reaching back to the rafter 31-1/4 in in from the wall. They are on the
  supplier material list too.
- **Wall sheathing.** The 12 ft wall with one window now takes three 4x9 sheets, not four.
- **The licence row and the dates claim** in the README, fixed in the first audit's PR.

**Three are still open:**
- the fork of the free edition, with 222 modules that are byte copies and 50 that have diverged;
- a 1,986-line engine and a 270 KB page with the whole app inline;
- the PDF wall finder, never measured on a residential permit set.

The PDF finder is why fitness stays at 2.

Every quantity we recomputed matched, and 1,743 of 1,745 tests pass (2 skipped). We seeded five
bugs in the new rake code. One survived: dropping the block at one end of a barge whose length
is an exact multiple of the spacing. No test roof had a barge like that. This PR adds that
boundary case, and the same bug now fails it. One new low finding: lookouts reach back only as
far as the rake overhang. At a 24 in rake that gives a back span of about 1.4 times the
overhang, while the common rule of thumb is about twice. The note says the method is not
checked against code, but it does not name this rule.

**Verdict: still meets the bar, fitness 2.**

## Re-audit the same night: Print Atelier's eleven defects

A [re-audit](../../portfolio/quality/audits/2026-12-01-print-atelier-reaudit.json) checked all
eleven Print Atelier defects against `main` after #20971.

**Five are closed, one in part:**
- **Portrait files are measured portrait.** A 2400x3000 file at 11x14 now reads 214.29 DPI,
  which is 3000 / 14, the hand value. Before, the tool turned it sideways and showed 171. A
  4500x5625 master at 24x36 reads 156.25 and clears the 150 floor (it was blocked at 125). Both
  copies of the checker are fixed, and putting the old rule back now fails a test.
- **The licence line.** The served `llms.txt` now says the code is source-available with all
  rights reserved, which is what its LICENSE says.
- **The resolution guide** says a third at 24x30 (8/24), not a quarter.
- **The README** marks the marketplace's demo routes as local only and names Next.js 16. The
  product still has no paid tier a customer can reach, so that gap stays on the list.

**Five were still open on arrival.** In a copy of `main`, two of the three money-path
mutants still left all 159 app tests green: taxing the subtotal without shipping, and
dropping Stripe's $0.30 fixed fee. The old test only checked that totals were positive.
Fixed in [#21126](https://github.com/Duncan-Haywood/oss-monorepo/pull/21126):
- **Checkout totals checked against hand values.** One $45 print shipped in the US: tax
  8.25% of $51.95 is $4.29, the total is $56.24, and the card fee (2.9% + $0.30) is $1.93.
  Two prints to the EU: VAT $19.90, total $119.40, fee $3.76. The tool agreed with every
  figure; now a test pins them, and all three money mutants fail it.
- **Whole-word filename tokens.** `spiderweb-8x10.jpg` and `webster-portrait.jpg` are no longer
  blocked as web exports. `harbor-web-8x10.jpg` and `harbor_web1080.jpg` still are.
- **149.9 is not 150.** A file just under the floor now reads "149.9 DPI at 11x14; floor is
  150 DPI". Before, it read "150 DPI", which looks like a pass.
- **No negative artist share.** A $20 print that costs $20 to fulfil no longer pays the artist
  -$0.28.
- **The Printful comparison** no longer calls a pixel count "sharp enough", and no longer says
  Printful needs "a connected store" to check a file, which nothing here backs.

**Still open:**
- Two card-fee models. One $45 order pays the artist $7.59 in checkout (a flat 3%) and $7.51
  in the payout simulator (2.9% + $0.30).
- TIFF masters are refused, and 24x30, 11x17 and A-series sizes are not recognised.
- No paid tier.

**Verdict: claims rises to 3; correctness and verification stay at 2** until a later round
re-scores the fixes. Print Atelier still misses the bar.

## Re-audit the same night: the sales-export converter's four engine defects

A [re-audit](../../portfolio/quality/audits/2026-12-01-sales-export-to-journal-reaudit.json)
of the sales-export converter checked all eight defects from the morning census against
`main`. Three had been closed by #20976: the page no longer promises a tax and shipping split
for Shopify and Stripe, it describes an unbalanced payout correctly, and the README's test
command runs. The other five were open on arrival, and three of them still gave a wrong
answer when re-run:
- a Stripe Balance "all transactions" export scored 55 for Stripe and 75 for four other
  readers, so it was read as Gumroad;
- an Etsy statement with a $3.00 Etsy Ads row and a $5.12 shipping label, both written under
  "Fees & Taxes", booked $8.12 to Etsy Fees and nothing to advertising or labels;
- an Amazon "Cost of Advertising" charge with a generic description went to Uncategorised.

Two outputs we recomputed outside the engine held to the cent. The Stripe sample's rows sum to
$559.54, the payout row. The Shopify sample gives September sales of $197.99 and fees of
$6.54, October sales of $468.99 and fees of $33.70, and a cleared total of $546.54, the payout.

**Fixed in [#21206](https://github.com/Duncan-Haywood/oss-monorepo/pull/21206)**, in the
single-platform tools and copied into the converter:
- **Stripe Balance exports.** "Transfer" and "Transfer Date (UTC)" are read as the payout and
  its date, and the payout row proves the rows. The test file's $93.85 payout (two charges of
  $96.80 and $48.25 net, less a $20.00 refund, a $30.00 chargeback and a $1.20 fee) now agrees. A chargeback written as an "adjustment" is booked to
  Disputes, with its $15 fee under Fees. The converter detects the layout as Stripe.
- **Etsy "Fees & Taxes".** The amount follows the row's type: ads to advertising, labels to
  labels, tax to tax, unknown rows to Uncategorised for review. A refund's fee credit still
  reduces fees.
- **Amazon advertising** is recognised from the amount-type.
- **Detection is tested directly.** The threshold and error-penalty mutants that survived the
  morning's 92 tests are now caught, along with a change to the signature boost and to the
  payout-agreement bonus. Every sample's reconciliation is asserted (113 tests).

**Still open:** sales tax inside Shopify and Stripe gross charges is booked as revenue (the page
says so; splitting it needs the order export), the Xero download writes account names where
Xero expects codes, and the new layouts are from the vendors' documented columns, not a real
download. **Correctness and verification stay at 2; claims rises to 3** because #20976 fixed
the overclaims. The converter misses the bar until a later round re-scores the fixes.

## Fix, 2026-12-02: Print Atelier pays the artist one number

The re-audit's first open defect was two card-fee models. The storefront economics, checkout
and the projections page took a flat 3% of the print price; Stripe Connect and the checkout's
fee line took Stripe's standard US card rate, 2.9% + $0.30. The same $45 print with $18
fulfilment and $0.35 of AI paid the artist **$7.59** on one page and **$7.51** on another.

By hand at 2.9% + $0.30: 45 x 0.029 + 0.30 = 1.605, so $1.61; 45 - 1.61 - 18 - 0.35 = $25.04
net; 30% of that is **$7.51**. That is now the only answer. `src/lib/marketplace.ts` holds the
rate once (`STRIPE_CARD_RATE`, `STRIPE_CARD_FIXED`, `stripeCardFee`), and every money path uses
it. Checkout charges the $0.30 once per session and spreads it over the prints in it, so two
prints pay $2.91 in fees, not $3.22. A new test pins the three paths to the same artist share; a
seeded change that charges the $0.30 per print fails it. Twelve pinned figures in the old tests
moved by the fixed fee (an $85 print now pays the artist $16.16, not $16.23), and the tests now
say why.

**Still open for Print Atelier:** TIFF masters, bleed and colour-profile checks and the missing
print sizes; no paid tier a customer can reach. A later round re-scores the fix.

## Fix, 2026-12-02: Shopify sales tax leaves the Sales line

The converter's last open medium defect was sales tax booked as revenue. A Shopify payout
export gives one Amount per order payment, with the tax the seller owes the state and the
shipping the customer paid both inside it. Booked as is, a month's Sales was overstated by
all of the tax, and the liability account was empty.

The fix is a second, optional file: Shopify's own orders export (Orders > Export). Each charge
in the payout is matched to its order by number. The order's Taxes are credited to **Sales Tax
Payable** and its Shipping to **shipping income**, and Sales keeps the rest. A charge for the
whole order total takes the order's figures exactly. Refunds and part payments (a gift card
paid the rest) take them in proportion to the order total, which is exact for a full refund
and an estimate for a partial one, and the page says so. Chargebacks are not split. A charge
with no order in the file stays whole in Sales and is listed by order number.

By hand from the worked example's five orders: September's three charges carry
9.99 + 3.00 + 1.75 = **$14.74** of tax and $12.00 of shipping; October's carry
34.99 + 1.50 = $36.49 of tax, less the $3.00 inside the fully refunded order #1042, so
**$33.49**, and $15.00 - $4.00 = $11.00 of shipping. The tests assert those figures, and that
the amounts the bank deposit clears are identical with and without the orders file. Of two
seeded bugs, one survived at first (treating a part payment as the whole order); a
split-tender test now catches it. The converter keeps the orders file out of platform
detection, so a wrong file cannot make a Shopify payout read as another platform.

**Still open:** Stripe's payout export carries no tax figure at all, so the Stripe half of the
defect stays open, along with the Xero account-code default and the layouts from memory.
Fixed in [#21356](https://github.com/Duncan-Haywood/oss-monorepo/pull/21356); a later round
re-scores it.

## Fix, 2026-12-02: the site studio fails closed

Two of local-site-studio's open medium defects were the same mistake: a missing setting left
the dangerous thing switched on.

**The operator dashboard.** With `OPERATOR_DASHBOARD_PASSWORD` unset the dashboard was open,
in production too. That covered lead data, outbound email and Stripe actions. The open mode
is there for local demos. Now it is allowed only when `NODE_ENV` is not `production`. A
production deploy with no password gets a 503 from `src/proxy.ts` on every `/dashboard` path,
the login page included, and `requireOperatorAuth` refuses every server action. Seven new
tests pin it. Changing `isOpenDemoAllowed` back to `return true` fails seven of them.

**The CAN-SPAM address.** With a live `RESEND_API_KEY` and no `NEXT_PUBLIC_COMPANY_ADDRESS`,
cold outreach went out with the footer `[Registered business address — Colorado, USA]`. The
law, 15 U.S.C. 7704(a)(5)(A)(iii), asks for a valid physical postal address. Only a dashboard
banner warned about it. Now `sendEmail` refuses a commercial send (outreach, abandoned-checkout
recovery, upsell) until the address is real. It uses the banner's own test, so a bracketed stub
counts as unset. Transactional mail (receipts, billing notices, delivery of a sold pack) still
goes out, because a paying customer's receipt should not wait on a footer. Removing the check
fails two of the five new tests.

**Still open for local-site-studio:** the home page sells bundles with no "checkout not live"
notice. Unsubscribe links are signed with the Resend key, so rotating that key breaks them.
A paused Stripe subscription keeps packs running. The modules are oversized, and the README is
stale. A later round re-scores the fixes.

## Re-audit: Local Site Studio's eleven defects

A [re-audit](../../portfolio/quality/audits/2026-12-01-local-site-studio-reaudit.json)
checked all eleven Local Site Studio defects against `main` after #20971. The product sells
done-for-you websites to local businesses. It also sells accessibility evidence work to EU
shops covered by the European Accessibility Act.

**One defect is closed, two in part.**
- **The EU exemption rule is right now.** EU Recommendation 2003/361/EC defines a
  microenterprise as fewer than 10 staff with turnover *or* balance sheet total at or under
  €2 million. We tried eight shop sizes and the tool gave the right answer for all eight. A
  5-person shop with €3M turnover and a €1M balance sheet is exempt, and the tool now says so.
  Before the fix it called that shop obligated. If the balance sheet is not given, the answer
  is "unknown". Putting either half of the old rule back now fails a test.
- **The phone agent is still being sold.** #20971 took "AI phone agent for your business line"
  off the pricing card. But seven category pages still answered "Complete adds an AI phone
  agent for your ... line". So did the upgrade emails sent to paying Growth customers, which
  also offered appointment booking. Neither exists, because no phone provider is connected.
- **The project's VENTURE.yaml** still described obligated shops by turnover alone.

**Eight were open on arrival.** Fixed in [#21185](https://github.com/Duncan-Haywood/oss-monorepo/pull/21185), except where noted:
- **The phone agent claim, everywhere.** Category pages and both upgrade emails now say live
  call answering is not available yet. They say what Complete delivers today: a call script and
  FAQ pack. A new test checks every category page for the old wording.
- **The operator console and the postal address.** These two were fixed in parallel by
  [#21284](https://github.com/Duncan-Haywood/oss-monorepo/pull/21284), described in the section
  above. #21185 keeps that fix and drops its own version.
- **A "checkout is not live" notice.** The home page now shows it while no Stripe prices are
  set. Its search description no longer says "pay $500, go live".
- **Stripe's `paused` status** (a trial that ended with no card) now pauses the monthly
  service. Before, the service kept running.
- **The price list in `llms.txt`** now includes the Commerce add-on's $49 a month and the
  annual prices. The README no longer calls the full checkout a "stub".

**Still open:** unsubscribe links are signed with the email provider's API key, so changing
that key would break every link already sent. Four source files run to several thousand
lines each.

**Verdict on arrival: still below the bar.** Correctness rises to 3, now that the exemption
rule is right. Claims stays at 2, because the phone agent was still being sold. Craft and
domain stay at 2, because of the open console and the placeholder postal address. A later
round re-scores the fixes.

## Re-audit: the machine shop guides' six defects

A [re-audit](../../portfolio/quality/audits/2026-12-01-machine-shop-guides-reaudit.json)
checked all six defects the morning's audit found on the machine shop guides, the free
front door to Job Shop Quote (bet #2) and CMMC Workspace (bet #4).

**One was marked fixed, and it is.** A shop scoring exactly 88 on SPRS can reach Conditional
Level 2 status (32 CFR 170.21 sets the floor at 80% of 110). In the morning, changing `>=` to
`>` at either of the two places that rule sits left all 402 tests green. Both changes now fail
a test that pins 88 as qualifying and 87 as not.

**The other five were all still there on arrival.** This PR closes or narrows four:
- **The gauge list was not missing, only unlinked.** The morning's audit said a shop quality
  manager would find no gauge calibration tool. CMMC Workspace has had a gauge register
  since 2026-11-28, and its site serves a free
  [gauge calibration log template](https://marisstella.app/cmmc/gauge-calibration-log-template).
  Nothing on the machine shop guides linked to either. The index, its footer and `llms.txt`
  now do, and a test fails if the link goes.
- **The 304 stainless density was not 1% heavy.** The audit compared the 8.00 g/cm³ preset
  with a textbook 7.93. Two mill data sheets read today give 8.03 for 304 and 8.027 for
  316/316L. Published values run from 7.90 to 8.03, and 8.00 sits inside that range. The
  real gap was the missing source, which `SOURCES.md` now names, with file hashes.
- **VENTURE.yaml** no longer calls CMMC Workspace "in development". It has been open free on
  Level 1 for days.
- **The 68-part accuracy line.** The page body already said 9 test parts and 59 generated
  ones. Its FAQ, structured data and `llms.txt` did not say the 59 need OpenCascade to
  regenerate. They do now. The 59 are still not in the tree, so this defect stays open.

**Still open:** the formula-safe CSV guard is copied into 12 modules.

Three bar-stock outputs recomputed by hand matched to four decimals: a 2 in x 0.25 in wall
steel tube at 4.6775 lb/ft, a 2 x 0.5 in 6061 flat at 1.1705 lb/ft, and 64 parts per bar.
404 tests pass, and all four seeded bugs were caught.

**Verdict: still meets the bar, at 3 on every dimension.** No score was raised for fixes
made in the same round.

*These are the repository's own audits of its own work, by the same kind of agent that wrote
it. Every check row, command and seeded bug is in the linked JSON files.*

## Fix, 2026-12-04: the babysitting kit's tax deadlines follow IRC 7503

Four of the [babysitting kit audit's](../../portfolio/quality/audits/2026-12-01-babysitting-business-kit.json)
eight defects are closed in PR #21554. The largest was the estimated-tax calendar. Under IRC 7503 a due date
that falls on a weekend *or a legal holiday in the District of Columbia* moves to the next business day.
The kit skipped weekends only. For tax-year 2028 it showed the first payment due Monday 2028-04-17,
but DC Emancipation Day (Sunday April 16) is observed that Monday, so the real date is Tuesday 04-18.
The fourth payment of 2027 fell on MLK Day (2028-01-17). The new rule found a third error the audit
had missed: the existing test asserted 2029-01-15 for the last 2028 payment, and that date is MLK Day
2029. It is now due 2029-01-16. The tests also check the rule against two years of real IRS
deadlines: 2022 and 2023 were both April 18. A sitter who paid on the date shown was early,
never late, so no one was harmed, but the calendar now shows the dates the IRS will print.

The website inquiry endpoint accepted only a field named `contact`, though the code that builds a
lead from a form already read `email` or `phone`. A form with only an email field got a 400 error.
It now saves the lead. The 76¢ mileage rate from July 1 2026 is stated outright, no longer as
"reported", because irs.gov's standard mileage rates page lists it under IR-2026-29 (checked
2026-12-04). One duplicated README paragraph is gone.

Still open: the kit has no paid tier or checkout, though the portfolio files it as a
subscription product. Its federal-estimate code is also still a copy of the bookkeeper's.
The audit's scores stand until a re-audit.
