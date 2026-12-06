# Seller Books — Roadmap

Status: **live on the Free plan** at https://seller-books.marisstella.app (deploys on every merge,
`../../DEPLOY.md`). Paid plans are dark until the Paddle account is verified. No customers yet. What is
built is listed in [README.md](README.md); how it works in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Added 2026-11-28 so `platform/ci/roadmap_claim.py seller-books` has a Next list to read.

## Done (recent)

- Part IV statement and Form 4562 Part V (2026-12-06, every plan, claim `mileage-log-part-iv-part-2b`): the
  "Not done" of the entry below. Read from irs.gov this time: the 2026 Instructions for Schedule C (dated
  December 1, 2026; the 2024 and 2025 editions say the same) put the second and later vehicles on "a statement
  with the information requested in Schedule C, Part IV, for each additional vehicle", and send a seller who must
  file Form 4562 for any other reason to Form 4562 Part V. The page, CSV and PDF now quote that sentence instead
  of "check the instructions", and the worksheet warns, with what Part V asks (24a, 24b, Section A columns (a) to
  (c), Section B with a column per vehicle, from the 2025 Form 4562), when the year's equipment makes Form 4562
  required: depreciation on equipment placed in service that year, or a section 179 deduction (line 13
  instructions). Part IV's line labels checked against the 2026 Schedule C: unchanged. The site's mileage page
  answers "When do the cars go on Form 4562 instead of Part IV?". Tests: `test/unit/vehicle-form4562.test.ts`,
  two cases in `test/worker/vehicle-multi.test.ts`. Not done: listed property (a camera used partly for personal
  use also makes Form 4562 required) is not detected, since the app does not know what each piece of equipment
  is; the worksheet page does not yet move the Part IV card under a "Form 4562 Part V" heading when it applies.

- More than one vehicle (2026-12-06, every plan, claim `mileage-log-part-iv-part-2`): mileage trackers and
  bookkeeping apps all keep more than one car, so a reseller with a car and a sourcing van could not file Part IV
  from the books. Each trip (typed in, or a whole imported file) names its vehicle, up to five a year; each vehicle
  has its own Part IV entry and name (`?vehicle=N` on `/reports/vehicle/:year`); the worksheet splits business
  miles by vehicle, fills the form for the first and lists the rest as a statement with the same lines in the
  page, CSV, PDF and warnings; the mileage log gains a Vehicle column and each vehicle's miles. One vehicle: no
  change. Migration `0035_multi_vehicle`. Tests: `test/unit/vehicle-multi.test.ts`,
  `test/worker/vehicle-multi.test.ts`. The statement's filing place: done in the entry above.

- Sales page empty card for viewers (2026-12-03, empty-year-hint-sales-inventory; salvaged onto main on
  2026-12-06): the rest of this branch (the Quarterly estimates hint and the Sales empty card) landed first as
  empty-range-pages below. What remained: a viewer, who cannot import, was told to "import a report"; the card
  now says an owner, admin or editor imports, and keeps main's wording and link for editors. Built without a
  seller asking.
- P&L statement in the year-end ZIP (2026-12-06, every plan, claim `pnl-csv`): the first "Not done" of the
  pnl-statement-download entry below. "Everything for your preparer" now carries the year's profit and loss
  statement by month as CSV and PDF, byte for byte the single `pnl-statement.csv|pdf` downloads for January 1 to
  December 31, and its README names both with the year's net profit and says the worksheet's lines are the ones
  for the return. Test: `test/worker/year-end.test.ts` (file list, each file equal to its single download, README).
  (This run first built its own `pnl.csv` and dropped it on finding PR #21762 merged the same statement.)
- Reselling with your spouse front door (2026-12-02, reseller-spouse-business): `/reseller-spouse-business` on
  the site, for the search a married couple makes once they flip together ("husband and wife reselling business
  taxes", "qualified joint venture"). Nine sentences quoted word for word from the IRS page "Election for married
  couples unincorporated businesses" (read 2026-12-02): partnership by default, the three qualified joint venture
  tests, the split by ownership, no LLC, no EIN needed. One invented $30,000 profit worked both ways through the
  app's own `selfEmploymentTax` (one Schedule C $4,238.87, two 50/50 Schedule Cs $2,119.43 each), so the page
  shows the total barely moves and the gain is Social Security credit for both. Linked from the footer and the
  LLC page's two-owner section. Not done: the app keeps one Schedule C per business, so a qualified joint
  venture splits the year-end file by hand (an ownership-share setting that prints two Schedule Cs is the
  product follow-up, if couples ask for it).

- Self-employed health insurance and retirement contributions (2026-12-06, qbi-se-adjustments), closing
  qbi-loss-on-worksheet's "Not done: self-employed health insurance and retirement contributions (which reduce
  line 2) are still not modelled". A reseller who buys their own health cover or puts money in a SEP or solo
  401(k) had both left out, so the estimate overstated AGI, QBI and the quarterly payments, and the worksheet's
  Form 8995 line 2 was too high. The estimated-tax page now takes both (two boxes, saved with the year's figures,
  owner and admin only like the wages; migration 0034). `selfEmployedAdjustments` (shared/estimated-tax.ts)
  holds retirement to the profit less half SE tax and health insurance to what is left after it (Form 7206's
  limit, one business, no other earned income); `yearTax` takes them off AGI (Schedule 1 lines 16 and 17) and
  `qbiOf` off QBI; the projection lists both; a warning says when the profit could not support what was typed.
  The worksheet's line 2 (page, CSV, PDF) takes the saved amounts off with a note naming them; a viewer's
  worksheet leaves them out, as it does the wages. Earlier years' saved amounts feed the loss carried in too.
  Tests: `test/unit/se-adjustments.test.ts` (hand-worked: limits, a loss year, AGI/QBI/taxable on a $50,000
  shop, the estimate's warnings, line 2's note), `test/worker/se-adjustments.test.ts` (save and read back,
  line 2 for owner vs viewer, the estimate's AGI and QBI, a negative amount refused), the settings round trip.
  Built without a seller asking (every Next item waits on demand); the form figures were not re-read this
  session (no outside hosts reachable). Not done: the plan's own contribution limit is not checked, the
  annualized periods use the whole year's amounts as if paid evenly, and no e2e spec types the two boxes.
- California estimate saved to the shop, and in the calendar (2026-12-06, ca-estimate-saved): the first "Not
  done" of the 540-ES entry below. The California card's figures (the "I live in California all year" box,
  California AGI and itemized deductions when they differ, dependents, blind/65+ count, last year's California
  tax and AGI, state withholding, the four 540-ES payments) are saved per shop and year for its owner and
  admins (`ca_estimate_settings`, migration 0033; `GET/PUT/DELETE /api/orgs/:orgId/reports/estimated-tax/california/:year`;
  `services/books/ca-estimate-settings.ts`; in the shop's data export), as the federal figures are; an editor
  or viewer keeps them in the browser, and figures typed before this move to the shop the first time an owner
  or admin opens the year. The private calendar link (`services/books/estimate-calendar.ts`) lists California's
  April, June and January dates (no September event: California asks for nothing then) for a year saved with
  the box ticked, each with what is still to pay worked from the same federal projection and the card's
  worksheet (`caQuarterFigures`), under its own UID so it never replaces the federal event on the same day;
  unticking the box takes them out. Tests: `test/worker/ca-estimate-settings.test.ts` (roles, validation,
  export, the feed's amount against `caEstimate`, unticking), `test/unit/ca-estimate-ics.test.ts`,
  `src/client/lib/ca-estimate-figures.test.ts`. Built without a seller asking. Not done: the reminder email
  still carries only the federal amount; FTB 5805 annualization; part-year residents; other states.

- California estimated tax, Form 540-ES (2026-12-05, quarterly-estimated-tax-california-540es): closes the
  "state estimated tax" gap in the quarterly-estimated-tax-mfs entry for the largest state. California is not
  the federal schedule: 30% by April 15, 40% by June 15, nothing on September 15, 30% by January 15.
  `src/shared/ca-estimated-tax.ts` works FTB's own 2026 worksheet for a full-year resident: the 2026 standard
  deduction ($5,706 / $11,412), tax on the 2025 rate schedules (FTB's printed base plus rate, so it matches
  FTB's worked example to the cent), $153 personal/blind/senior and $475 dependent exemption credits with the
  $6-per-$2,500 AGI limitation, the 1% Behavioral Health Services Tax over $1,000,000, the 90% / 100% / 110%
  safe harbours (prior-year line $150,000, $75,000 separate; this year only at a California AGI of
  $1,000,000 / $500,000), the $500 / $250 no-payment line, and the due dates moved past weekends and MLK Day.
  Sources read 2026-12-05 and cited in the file: FTB's 2026 540-ES instructions, its estimated-payments page,
  the 2025 rate schedules and the 2025 Form 540 and booklet. The estimated-tax page has a "California
  estimated tax" card (`src/client/routes/ca-estimate-card.tsx`): tick "I live in California all year", type
  last year's California tax and AGI, withholding and dependents, and it shows each installment, what is
  still due and the worksheet lines, from the same federal projection. `test/unit/ca-estimated-tax.test.ts`
  (14 tests). The site's `/quarterly-estimated-tax` has a California section with FTB links. Not done: the
  California figures stay in the browser (not saved to the shop, so not in the reminder email or calendar
  feed); FTB 5805 annualization; part-year and nonresident proration; California credits; other states; no
  e2e spec ticks the box.

- Profit and loss statement by month (2026-12-06, pnl-statement-download): the Profit & loss page showed the
  figures by month but nothing a seller could hand a lender, a landlord or a preparer who asks for "a P&L", and
  every bookkeeping product a reseller compares us with exports one. The page now has "Download P&L (PDF)" and
  "(CSV)": lines down the side (item sales, shipping charged, refunds, net sales; cost of goods, postage, each fee
  kind when there is more than one, total cost of sales; gross profit; expenses; net profit), one column per month
  of the chosen range with quiet months as zero, and a total column, then the orders-without-cost and sales-tax
  notes and the disclaimer (cash basis, not an audited statement, not a tax return). Built from the P&L report
  alone (`src/worker/services/books/pnl-statement.ts`), so the statement cannot disagree with the page; PDF US
  Letter landscape, twelve months a page, no timestamp; at most 60 months (`GET /reports/pnl-statement.csv|pdf`).
  The same card links the site's worked reseller P&L (`/reseller-profit-and-loss`), closing the first "Not done"
  of that entry below; the site's P&L page now names the download. The Inventory page's item list says "No items
  yet" with what to do, closing the last "Not done" of the empty-years entry below. Tests:
  `test/unit/pnl-statement.test.ts` (every column sums to the page's month, the month columns to the total,
  fee kinds, notes, CSV width, PDF pages), `test/worker/pnl-statement.test.ts` (the CSV's totals equal
  `/reports/pnl`, 400s, another shop gets 404). Built without a seller asking (every Next item waits on demand).
  Not done: a quarter or year-over-year column layout; accrual basis (the
  books are cash basis throughout); the empty-state line and the download card have no e2e spec.

- Receipts panel offers the nearest year with stock (2026-12-02, empty-range-other-pages; salvaged onto
  empty-range-pages on 2026-12-06): the receipts card's "Show <last year>" only helped a shop whose stock was
  bought last year. `GET /inventory/receipts/proof` now returns `yearsWithStock` (years with an item bought and
  not returned to the store, this shop only), and an empty year offers the nearest one (`nearestYearWithRows`),
  added to the year list when it is older than the three listed. `NoBooksCard` is split out of
  `components/empty-range.tsx`. Tests: the `yearsWithStock` case in `test/worker/purchase-receipts.test.ts` (none,
  two years, another shop's), `test/e2e/27-receipts-nearest-year.spec.ts`. Built without a seller asking.

- Empty years on the estimate, Sales and receipts pages (2026-12-06, empty-range-pages): the "Not done" of the
  empty-range entry below. The quarterly estimate page opened on the calendar year, so from January 1 to the
  fourth payment's due date (January 15, or the next business day) a seller saw an empty new year instead of
  the payment due that week. It now opens on last year until that date (`estimateYearOn`,
  `src/shared/due-dates.ts`), says so in a card with a "Show <this year>" button, and shows the same
  empty-range card as the P&L when the year on screen holds no dated rows ("Show <year>" for the year that
  does). The Sales page, which lists the latest sales rather than a year, showed bare table headers to a new
  shop; it now says "No sales yet" with a link to Imports (or, with the unlinked filter on, that every order
  is linked). The receipts card on Inventory offers last year when the current year has no stock bought.
  Tests: `test/unit/estimate-year.test.ts` (January 15, a weekend plus Martin Luther King Jr. Day, the rest
  of the year), `test/e2e/26-empty-years.spec.ts` (the browser clock set to 2027-01-05). Built without a
  seller asking (every Next item waits on demand). Not done: the reminder emails and the calendar feed
  already date the January payment correctly and were not touched. (The Inventory page's item list has its
  empty-state line since 2026-12-06, pnl-statement-download.)

- Reseller profit and loss page (2026-12-05, reseller-profit-and-loss): the site's `/reseller-profit-and-loss`
  lays one invented shop's 2025 out as a P&L (net sales, cost of goods from Part III, fees, labels, supplies,
  mileage at the 2025 IRS rate, net profit) with each figure's Schedule C line, and sets it against "payouts
  minus spending" ($1,040 apart: mileage and stock counted when it sells). Site
  `test/reseller-profit-and-loss.test.mjs` runs the shop through `buildScheduleC` and checks every line the
  page names; linked from the cost of goods page, in the sitemap and llms.txt. The app's Profit & loss page links to it
  since 2026-12-06 (pnl-statement-download). Not done: a monthly view of the same shop.

- Startup costs, section 195 (2026-12-02, reseller-startup-costs): what a new reseller spent before the business
  began, other than stock and equipment (a course, market research, trips to find suppliers, an opening ad), as
  one total and the day it began, saved once per shop (`startup_costs`, migration 0032; `GET/PUT/DELETE
  /api/orgs/:orgId/reports/startup-costs`, editors save, viewers read; in the shop's data export). The Schedule C
  worksheet (`startupCosts` input, `src/shared/startup-costs.ts`) deducts up to $5,000 the year the business
  began, less the excess over $50,000, and amortizes the rest ratably over 180 months from that month, each
  year's share worked from the months elapsed so the 180 shares add up to the cent; both are Part V rows (line 27b from
  the 2025 form), with a Form 4562 Part VI note in the first year when part is amortized, and the year to date for
  quarterly estimates counts the months through its last day. A form under Part V on the Schedule C page
  enters it. Rule quoted from the 2025 Schedule C instructions (Part V, "Business startup costs") and the Form
  4562 instructions (no statement, irrevocable). The marketing site's `/reseller-startup-costs` page works an
  invented first year through `buildScheduleC` and a $7,200 case through `startupCostsForYear`. Tests:
  `test/unit/startup-costs.test.ts`, `test/worker/startup-costs.test.ts`. Built without a seller asking (front
  door for bet #5). Not done: several dated startup cost rows (one total only); an election out of the
  deduction (capitalising everything); costs of a business that never began; a vehicle's own depreciation.

- A loss year (2026-12-02, reseller-business-loss): when line 31 is negative the worksheet adds line 32 (left
  unticked, with a note on 32a and 32b from the Instructions for Schedule C (2025), "Line 32") and a warning
  naming line G, Form 461 and the 26 U.S.C. 183(d) profit presumption (`lossWarning` in `schedule-c.ts`;
  `test/unit/loss-year.test.ts`). Before, a loss went straight to line 31 with nothing said about the
  questions the form asks first. Front door: `/reseller-business-loss` on the marketing site ("can a reseller
  deduct a loss"), its invented first year worked through `buildScheduleC` in
  `seller-books-site/test/reseller-business-loss.test.mjs`, showing why unsold stock (line 41) is not part
  of the loss. Not done: the 3-of-5-year presumption counted from the seller's own filed years (the app
  keeps several years of books, so it could say "profit in 2 of the last 3 years"), if sellers ask.

- Other expenses on line 27b (2026-12-02, line-27b-other-expenses): the worksheet, the year-end expense list,
  the expense form's help, the docs and every site page put Part V's total (postage, subscriptions, small
  equipment) on line 27a. That was the 2024 form's numbering. The 2025 and 2026 forms (irs.gov `f1040sc.pdf`
  and `irs-prior/f1040sc--2025.pdf`, read 2026-12-02) and the 2025 instructions ("What's New": "Other expenses
  (from line 48). The expense is now reported on line 27b") swap them: 27a is now the energy efficient
  commercial buildings deduction (Form 7205), so a seller typing our "27a" into tax software would have
  claimed a deduction that needs Form 7205. `otherExpensesLine(year)` in `schedule-c.ts` prints 27b for 2025
  on and 27a for 2024 and earlier, in the worksheet (with a note on the line) and the year-end CSV's line
  column; `test/unit/other-expenses-line.test.ts` checks 2024, 2025 and 2026. Site pages and the two reseller
  posts say 27b (their examples are 2026); `/reseller-tax-software` and the eBay fee calculator's Schedule C
  page say why. Not done (closed 2026-12-02, line-27b-free-tools: the eight free tools now print the year's line): the other free tools that still said 27a were listed in
  `docs/reports/2026-12-02-schedule-c-line-27b.md` (not this bet's code).


- Last year's AGI as an amount (2026-12-01, prior-year-agi): closes the "prior-year AGI is still a checkbox"
  gap in the quarterly-estimated-tax-mfs entry. The estimated-tax page takes last year's AGI (Form 1040 line 11);
  `priorYearPercent` in `src/shared/estimated-tax.ts` sets the prior-year safe harbour at 110% when it is more
  than `priorAgiLimit` ($150,000, or $75,000 when filing separately for the year being estimated: IRC
  6654(d)(1)(C)), so exactly $150,000 stays at 100% and a loss year's negative AGI is under any line. A typed AGI
  wins over the old checkbox, which is shown only while the box is blank (figures saved before it keep working).
  The projection table gains a "100% / 110% of last year's tax" row saying what set the share. Saved per shop
  and year (migration 0031, nullable `prior_year_agi_cents`; an older client's PUT without it saves null), and
  read by the reminder email and calendar feed. The site's `/quarterly-estimated-tax` says where both figures
  are on the 1040 and that the $75,000 line follows this year's filing status. Tests:
  `test/unit/estimated-tax.test.ts` (over by a cent, exactly at, checkbox overridden, negative AGI, the MFS
  line), `src/client/lib/estimate-figures.test.ts` (round trip, figures saved before the box),
  `test/worker/estimate-settings.test.ts` (saved to the cent, older PUT, 110% joint vs separate on the route).
  Not done: no e2e spec types the AGI box; state estimated tax.
- Empty report pages say why (2026-12-01, first-run-empty-states): closes first-run-walkthrough's "the empty
  P&L tables show bare headers with no 'nothing imported yet' line". Both the P&L and the Schedule C worksheet
  open on the current calendar year, so from January to April, when most sellers do last year's books, they
  opened on an empty year: $0.00 tiles and bare table headers that read as a failed import. A new
  `GET /api/orgs/:orgId/getting-started/years` returns the span of dated rows (sales, refunds, platform
  charges, expenses, mileage trips: earliest, latest, the years with any), and `emptyHint`
  (`src/shared/books-span.ts`) turns it into one card (`components/empty-range.tsx`): a shop with no dated
  rows gets "Nothing imported yet" with a link to Imports (viewers are told an editor imports); a shop with
  rows elsewhere gets "No sales, charges or expenses in 2027. Your books run from ... to ..." and a "Show
  2026" button (the latest year before the range, else the earliest after, else the whole year a partial
  range sits in). The P&L hides its tiles and tables when the range has no rows; the worksheet stays as it
  is, with the card above it. Tests: `test/unit/books-span.test.ts`, the span case in
  `test/worker/getting-started.test.ts` (empty, after an import and a 2019 trip, another shop's span,
  non-member 404), `test/e2e/25-empty-range.spec.ts`. Built without a seller asking (every Next item waits
  on demand). Not done: the Sales, Inventory and Estimated tax pages still open on the current year with no
  such hint (Sales and Quarterly estimates since empty-year-hint-sales-inventory, above).

- The QBI loss on the Schedule C worksheet, and kept from viewers (2026-12-01, qbi-loss-on-worksheet), closing
  the entry below's "Not done: the QBI loss is not shown on the Schedule C page or the worksheet PDF". The
  worksheet (page, JSON, CSV, PDF and the year-end ZIP's copy) now carries this business's Form 8995 lines 2
  (line 31 less half SE tax, on the saved W-2 wages), 3 (the loss carried in, typed or from the books), 4 and 16
  (the loss to keep for next year), with a note saying where line 3 came from (`form8995Figures`,
  `services/books/qbi-carryforward.ts`). Lines 5 to 15 need the whole return and stay on the estimated-tax page.
  Also a fix to the entry below: the estimated-tax POST, open to every member, worked out the carry-in from
  earlier years' saved wages and typed carry-ins, which are owner and admin only (the settings routes), so a
  viewer could read them back. Below admin the carry-in and the worksheet's 8995 lines now come from the books
  alone (mileage rate still shared), with a note that an owner's figure can differ. Tests:
  `test/unit/form-8995-figures.test.ts` (four hand-worked cases) and two new cases in
  `test/worker/qbi-loss-carryforward.test.ts` (lines in JSON, CSV and PDF; a viewer sees the books' $3,000, not
  the owner's typed $7,777, on the worksheet and the estimate). Built without a seller asking. Not done:
  self-employed health insurance and retirement contributions (which reduce line 2) are still not modelled.
- A qualified business loss carried forward (2026-12-01, qbi-loss-carryforward), closing the QBI page entry's
  "Not done: the app does not carry a prior-year QBI loss forward". A reseller's loss year (a first year of
  sourcing, a bad season) is negative QBI that comes off the next year's QBI before the 20% (Form 8995 line 3);
  the estimated-tax page ignored it, so it overstated the QBI deduction and understated the payments. Now
  `yearTax` takes `qbiLossCarryforward` and returns line 2 (`qbi`), the part used and line 16
  (`qbiLossCarriedOut`) through `qbiCarry` (`src/shared/estimated-tax.ts`), in the projection and in each
  Schedule AI period. With nothing typed the carry-in is worked out from the shop's own earlier books
  (`services/books/qbi-carryforward.ts`, pure, and `priorQbiLoss` in `service.ts`: up to five years back, each
  year's line 31 less half its SE tax, starting from a year whose carry-in the seller typed); a typed figure
  (last year's line 16, saved per year with the other figures, migration 0029) replaces it, and the reminder
  email uses the same figure. The $400 minimum is tested on QBI after the carry-in (the lower reading; the
  statute does not say). Form 8995 (2025) lines 2, 3, 4 and 16 read from irs.gov this day. Tests:
  `test/unit/qbi-carryforward.test.ts` (hand-worked: $5,000 carried off a $40,000 profit is $1,000 less
  deduction; a larger loss carries $12,825.91 on; the minimum; the chain from a typed year; the lookback) and
  `test/worker/qbi-loss-carryforward.test.ts` (a $3,000 2025 loss carried from the books, a typed 0 and a typed
  2025 carry-in, another shop's books never read). `/qbi-deduction` on the site now says the app does this.
  Not done: the QBI loss is not shown on the Schedule C page or the worksheet PDF; self-employed health
  insurance and retirement deductions (which also reduce QBI) are still not modelled.
- Estimated tax in your calendar (2026-12-01, estimated-tax-calendar-feed): closes the reseller-tax-calendar entry's
  "a per-shop calendar feed from the app with the amounts in it". An owner or admin makes a private link on the
  Estimated tax page; Google Calendar, Apple Calendar or Outlook subscribes to `/api/calendar/<token>.ics` with no
  session and shows each 1040-ES date from about 200 days back to 380 ahead, each upcoming one titled with what is
  still to pay ("Estimated tax: $812.50 due") and a reminder a week before. The amount is the reminder email's own
  (`yearEstimate` and `quarterFigures`, split out of `reminderFigures` so both read one calculation), worked out on
  every fetch; a covered date says so, a year with no saved figures says that. Per member, like the email: the
  token is 32 random bytes, only its SHA-256 is stored (`estimate_calendar_feed`, migration 0028), the link is
  shown once, a new link stops the old one, and a member who drops below admin or leaves gets the same 404 as an
  unknown token. Ported from apps/cmmc's affirmation feed. The site's `/reseller-tax-calendar` names it. Tests:
  `test/unit/estimate-ics.test.ts` (dates listed by day, titles, RFC 5545 lines, folding), and
  `test/worker/estimate-calendar.test.ts` (made, shown once, reset, off, roles, per member, the amount against
  `reminderFigures`, covered after a September payment, demoted and removed members, 404s). Not done: no e2e test
  of the card; Google Calendar refreshes a subscription on its own schedule (up to about a day), which the page says.
- Rebuilt expense records labelled (2026-12-01, expense-receipt-rebuilt): the first "Not done" of the "Rebuilt records
  labelled" entry below. An expense's receipt can be marked as a rebuilt record (a card or bank statement line, the order
  confirmation, a dated note of what it was for, put together after the expense rather than the vendor's receipt): the
  same "Rebuilt record" box when attaching a file and "Mark rebuilt" / "Not rebuilt" on each file, worded for a vendor
  rather than a seller (`expense_receipt.rebuilt`, migration 0030; `?rebuilt=1` on upload, a bad value refused;
  `PATCH /expenses/:id/receipts/:receiptId`, editors only). The file still counts as the expense's receipt; the year-end
  ZIP puts REBUILT in its `receipts/` name and the README lists each one by name in the vendor's words. The shop export
  carries the flag. Why: an expense rebuilt from a statement is at least as common as a rebuilt purchase (a shipping
  label bought online, a supply run paid by card), and a preparer reading the ZIP should see which files are not
  the vendor's own. Tests: `test/worker/receipts.test.ts` (upload with and without the mark, a bad flag, mark and
  unmark, wrong expense, other shop, viewer, export, ZIP names and README), `test/unit/zip.test.ts` (the README's
  expense wording, singular and plural, none). Not done: no e2e spec clicks either box; the expense list does not
  count expenses whose only receipt is rebuilt (there is no expense "proof" panel to put it in yet).
- Sourcing-sheet lots, part 2 (2026-12-01, sourcing-sheet-lots-part-2): a lot whose items sit on rows with different
  purchase dates. An estate sale run Friday to Sunday is written with its receipt on Friday's first row and the other
  days' rows left without a cost; grouped by name and date, those rows were skipped ("no cost on any of its rows").
  Now a same-named group with no cost on any row joins the one same-named group that has a cost, bought within three
  days (`JOIN_DAYS`) in the same calendar year (a lot never spans two Schedule Cs); the lot takes the earliest date,
  each item keeps its own, and the preview note lists the joined dates. Only rows that would otherwise be skipped
  move: same-named days that each carry a cost stay separate purchases (two $20 Goodwill bins on Monday and Tuesday),
  a costless day between two paid days is skipped with both dates named, and two same-named lots a few days apart
  with the same shared total get a warning that one cost written on each day's rows is counted twice. Tests:
  `test/unit/inventory-sheet-lots.test.ts` (six cases, hand-worked shares; a JOIN_DAYS mutant fails one). Built
  without a seller asking (every Next item waits on demand); not checked on a real seller's sheet. Not done: a
  per-lot "these days are one purchase" choice in the preview for the ambiguous cases.

- A file uploaded under the wrong report is named, not refused or misread (2026-12-01, first-run-walkthrough). A
  walk from sign-up to a first import, in Chromium against the e2e server, found the Imports form's Report
  list starts on eBay, and a Poshmark file uploaded on that default got "This doesn't look like a eBay
  Transaction report: missing required columns". Worse, a Cash App file has eBay's three required columns
  (Date, Transaction Type, Net Amount), so it was imported as one eBay sale and ten eBay charges without a
  word. Now `detectReports` (`services/importers/index.ts`) runs every report's parser on the file's first
  64 KB and ranks the ones that find a row by how many of their known columns the header has
  (`measureHeaderFit` in `parse.ts`, fed by `readTable`). `betterReport` names one only when it shares at
  least `MIN_REPORT_FIT` (6) columns and beats the chosen report and every other strictly. Each fixture fits
  its own report with 8 to 25 columns and any other with 5 or fewer; a Vinted sheet fits Depop's with 4, so it
  is not named. `importReport` refuses with the named report (`details.suggestedReport`, the missing columns
  under `details.missing`) both when the chosen parser refuses the file and when it accepts it;
  `keepReport: true` imports as chosen anyway. The form shows "Import as <report>" (switches the list and
  imports) and "Import as <chosen> anyway". A file that fits nothing is pointed at the column-matched import.
  "a eBay" now reads "an eBay" (`withArticle`). Tests: `test/unit/detect-report.test.ts` (every report's
  fixture against every chosen report, the files of unlisted marketplaces, a 200 KB file),
  `test/worker/wrong-report.test.ts`, `test/e2e/24-wrong-report.spec.ts`; `books.test.ts`'s wrong-file
  case now expects the named report. Also fixed: `01-books-to-schedule-c.spec.ts` looked for a "Line 44a
  business miles" sentence that mileage-log-part-iv had turned into a Part IV row. Not done: no real
  seller's export has been run through the detection; the empty P&L tables show bare headers with no "nothing
  imported yet" line (seen on the same walk).

- The saved mileage rate on every member's worksheet (2026-12-01, saved-mileage-rate-viewers), closing the
  previous entry's "Not done". The Schedule C page filled its "one rate" box from the year's saved
  estimated-tax figures only for owners and admins, since those figures (wages, withholding, last year's tax)
  are theirs alone; an editor or viewer saw line 9 at the IRS table while the carryover note on the same page
  named the saved rate. Now `GET /reports/mileage-rate/:year` returns that one rate, and nothing else, to every
  member, and the page reads it for every role; saving on the estimated-tax page updates the box. Tests:
  `test/worker/estimate-settings.test.ts` (admin, editor and viewer read 70 and no other figure; another year
  and a saved null read null; another shop 404) and `test/e2e/24-saved-mileage-rate.spec.ts` (the owner's box
  shows the saved 20 and the note, the CSV link carries it, a typed 35 replaces both). Not done: an editor or
  viewer cannot change the saved rate (owner and admin step, as before).
- Form 8829 carryover priced at the earlier year's own mileage rate (2026-12-01, prior-year-mileage-rate), closing
  the carryover entry's second "Not done". An earlier year's Form 8829 (worked out for this year's lines 25 and
  31) priced that year's trips at the IRS table even when the seller had saved one rate with that year's
  estimated-tax figures; at 20 cents a mile against the table's, the car expense moves line 29 and so the line 8
  limit and the carryover. Now `priorForm8829Carryover` reads that year's saved rate (the only rate the app keeps
  per year), returns it as `mileageRateCents`, and the worksheet note and the home office form name it. The
  Schedule C page fills its "one rate" box from the year's saved rate for owners and admins until the seller
  types one, so the earlier year's own worksheet and the carryover agree. Tests: `test/unit/form-8829-carryover.test.ts`
  (the rate passed on, the note) and `test/worker/form-8829-carryover.test.ts` (a $1,000 sale and 1,000 miles in
  2025: $175.36 of depreciation carries at 20 cents, matching 2025's worksheet at 20; more at the IRS rate).
  Not done: the worksheet page's prefill is not covered by an e2e test; editors and viewers (who cannot read the
  saved figures) still see the IRS rates on the page while the carryover uses the saved rate.

- Terms, Refund Policy and Acceptable Use pages on the marketing site (2026-12-01, seller-books-site-legal; the
  jobshop-site-legal entry's "Not done: Seller Books' ... marketing site has the same gap"). Why: Paddle's account
  verification reads pricing, terms, privacy and a refund policy on the merchant domain, and verification is the step
  between the paid plans and a paying seller. https://marisstella.app/seller-books/terms and `/refunds` answered 404,
  and the app's `/legal/terms` is a 1.2 KB single-page-app shell to a reviewer without JavaScript. The site now builds
  `/terms`, `/refunds` and `/acceptable-use` from this app's own `docs/legal/*.md`, read from disk when `build.mjs`
  runs (`apps/seller-books-site/src/legal.mjs`, with `src/markdown.mjs`, jobshop-site's escaping renderer ported to
  plain ESM), so there is no bundled copy to drift. Linked from every footer ("Terms", "Refunds"), the pricing page's
  limits list (cancel any time, 30-day refund) and llms.txt; in the sitemap. Tests: `apps/seller-books-site/test/legal.test.mjs`
  (every line of each document on its page, version shown, links, no script, pre-launch render, renderer escaping and
  refusing tables and numbered lists). The site's honesty test bans "guarantee"; it now allows only the refund policy's
  own "30-day money-back guarantee" heading. Not done: CMMC's marketing site has the same gap (`/cmmc/refunds` 404 on
  2026-12-01).

- An order cancelled across December 31 (2026-12-01, cross-year-refund): closes the first "not done" of the
  crosslisting-taxes entry below. `fullyRefundedOrderIds` now also takes the refunds dated after the period on
  the period's order ids (`loadLaterRefunds` in `services/books/service.ts`, read only for the match, never
  counted), so a double sale ordered on December 30 and refunded on January 2 is no longer a sale missing its
  item in the first year's P&L or Schedule C worksheet. The figures stay on the cash method: the order in the
  first year's line 1, the refund in the next year's line 2. The sales ledger now carries the refunded-in-full
  flag too: such an order reads "Refunded in full: nothing sold" instead of "No inventory item linked" and no
  longer counts in the ledger's orders without cost (the 2026-12-01 entry below said the ledger did this; it
  did not). Tests: a unit case in `test/unit/refunded-in-full.test.ts` and a worker test in
  `test/worker/unlinked-sales.test.ts` importing the order and its January refund, checking both years'
  worksheets, the P&L and the ledger CSV. `/crosslisting-taxes` gained the cross-year paragraph and a FAQ.
  Not done: a refund dated in the next year before that year's report is imported is still unseen (import the
  January report before filing); a partial refund across the year end is unchanged (nothing to flag).
- Rebuilt records labelled (2026-12-01, rebuilt-receipt-label): the "Not done" of the "No receipts?" entry below.
  A purchase receipt can be marked as a rebuilt record (a statement line, a listing, photos or a dated note put
  together after the purchase, not the seller's receipt): a "Rebuilt record" box when attaching a file, and
  "Mark rebuilt" / "Not rebuilt" on each file in the list (`purchase_receipt.rebuilt`, migration 0027;
  `PATCH /inventory/{lots,items}/:id/receipts/:receiptId`, editors only; `?rebuilt=1` on upload). Such a file
  still counts as covering the cost, but the "Receipts for what you paid" panel says how many covered items
  have only rebuilt records (`purchaseProof`'s `rebuiltOnly`, `rebuiltOnlyCents`), and the year-end ZIP puts
  REBUILT in each such file's name and lists them by name in its README. The shop export carries the flag. The
  "No receipts?" page's worked year now ticks its two step-2 files as rebuilt (7 items, $194.99, checked
  against the app's `purchaseProof`). Tests: `test/unit/receipts.test.ts`, `test/unit/zip.test.ts`,
  `test/worker/purchase-receipts.test.ts` (upload, mark, unmark, proof, other shop, viewer, export, ZIP and
  README), `../seller-books-site/test/reseller-no-receipts.test.mjs`. Not done: expense receipts have no such
  mark (an expense rebuilt from a statement is common too; done 2026-12-01, expense-receipt-rebuilt, above); no e2e
  spec clicks the new box.
- "No receipts?" page (2026-12-01, reseller-no-receipts): the site's `/reseller-no-receipts` is the front door for
  the tax-season searches "reselling no receipts" and "lost receipts cost of goods". It quotes what the IRS asks of a
  purchase record (payee, amount, proof of payment, date, description; "a combination of supporting documents"),
  Publication 583 on account statements and its warning that proof of payment alone is not enough, Treas. Reg.
  1.6001-1(a), IRC 274(d) and 280F(d)(4) for mileage, Publication 463 on incomplete records, and Publication 583 on
  how long to keep records (for stock, counted from the year it sells). One invented year of six purchases goes
  through the app's own `purchaseProof` before and after rebuilding (17 of 25 items with a cost covered, then 24);
  the record player stays the honest gap. It says plainly not to make a receipt that looks like the seller's.
  Linked from the cost of goods sold page, every footer, llms.txt and the sitemap. Tests:
  `../seller-books-site/test/reseller-no-receipts.test.mjs` (both steps against `purchaseProof`, every quote word
  for word, the links). All quotes read 2026-12-01 from irs.gov and Cornell LII; no court case is cited, since
  none was reachable. Not done: a "rebuilt" label on a purchase receipt in the app, so the year-end ZIP's README
  can say which files are reconstructions (the check counts any file today). Done 2026-12-01 (rebuilt-receipt-label, above).
- Reseller tax calendar page and download (2026-12-01, reseller-tax-calendar): the site's `/reseller-tax-calendar`
  is the front door for the "reseller tax deadlines" and "self-employed tax calendar 2027" searches. It lists the
  eleven federal dates from December 31, 2026 to January 31, 2028: both year-end stock counts (line 41), the
  1040-ES payments, the Forms 1099-K (copies due February 1, 2027, since January 31 is a Sunday), the return and
  the extended return, and the January 2028 payment, which moves to Tuesday the 18th (the 15th a Saturday, the
  17th King Day). `src/tax-calendar.mjs` works every date out from the rule as written and IRC 7503's weekend
  and DC-holiday move, the 1040-ES rule ported from the app's `src/shared/due-dates.ts`; `build.mjs` writes the
  same events as `reseller-tax-calendar-2027.ics` (all-day, a reminder a week before, stable UIDs so a
  re-import replaces). Linked from the quarterly estimated tax page, every footer, llms.txt and the sitemap.
  Tests: `test/tax-calendar.test.mjs` checks the dates against `due-dates.ts` for 2026 to 2035 and the January 31
  dates by hand to 2040 (the rule matches 1099-k-threshold-checker's and ai-bookkeeper's), the page against the
  events, and the file against RFC 5545's line rules. No new outside source. Not done: state income tax and
  sales tax dates; a per-shop calendar feed from the app with the amounts in it (the reminder email covers
  the amounts).
- Form 8829, part 2a: last year's carryover filled in (2026-12-01, form-8829-carryover-from-last-year). Lines 25
  and 31 were typed in from last year's printed form, even when last year's Form 8829 was in the app. Now the
  worksheet works out the earlier year's Form 8829 from that year's own books (its line 29 is its line 8 limit)
  and returns its lines 43 and 44 as `priorForm8829`. The rules (`services/books/form-8829-carryover.ts`, pure):
  the latest earlier year with a Form 8829, stepping back over simplified-method years, which cannot use a
  carryover and hold it for the next Form 8829 year (Instructions for Form 8829; Pub. 587); a year with no home
  office entry stops the search, and so does a five-year lookback. The home office form starts a new Form 8829
  entry with those figures, says where they came from, and offers "Use 2025's lines 43 and 44" when the typed
  ones differ; the worksheet warns when they differ, or when a simplified year cannot use them. Tests:
  `test/unit/form-8829-carryover.test.ts`, `test/worker/form-8829-carryover.test.ts` (carry, differ, match,
  simplified hold into the next year, no entry, nothing carried, tenant isolation). Not done: additions and
  improvements after business use began (still in Next); the earlier year's mileage is priced at the IRS
  table's rates, not a rate typed on that year's page.
- Quarterly estimates on every filing status (2026-12-01, quarterly-estimated-tax-mfs): the page offered single,
  married filing jointly and head of household only, while its own checkbox already named the $75,000 limit for a
  separate return. Now `FILINGS` in `src/shared/estimated-tax.ts` adds married filing separately (Rev. Proc. 2024-40
  and 2025-32 Table 4 brackets, the single standard deduction, the separate-return QBI threshold of $197,300 for
  2025 and $201,775 for 2026, the $125,000 Additional Medicare threshold) and qualifying surviving spouse (the joint
  table and standard deduction; the single QBI threshold and $200,000 Additional Medicare threshold, which double
  only on a joint return). The route, the D1 enum, the saved settings and the page's select all read the one list;
  the 110% checkbox says $75,000 when "separately" is chosen (IRC 6654(d)(1)(C) looks at the year being
  estimated). No migration: the column is text. The site's `/quarterly-estimated-tax` gains a "Married sellers"
  section. Tests: `test/unit/estimated-tax.test.ts` (pinned tables, Table 4's printed "$101,077.25" and
  "$103,291.75" rows, a $160,000 separate return worked by hand, a surviving spouse's QBI phase-out against the
  single threshold), `test/worker/estimate-settings.test.ts` (save and figure on "mfs" and "qss"). Not done: the
  prior-year AGI is still a checkbox, not an amount; state estimated tax.
- Crosslisting taxes page and the double sale (2026-12-01, crosslisting-taxes): the site's `/crosslisting-taxes` is
  the front door for multi-platform sellers, the bet's own buyer. It works one invented four-platform year: each
  platform counts its own 1099-K threshold (the IRS sentence the PayPal page quotes), so one federal form for
  $24,155 against $54,715 of sales; one item with one cost wherever it is listed; the by-platform P&L (which
  platform keeps the most per dollar); and the crosslister's double sale. Building it found a product gap: an
  order cancelled and refunded in full (an item that sold on two platforms at once) had no item to link, so the
  P&L counted it as an order without cost and the Schedule C worksheet named it among the sales that "may have
  sold" stock in line 41. Now `services/books/refunded.ts` reads an order whose refunds on the same platform and
  order id give back its item and shipping as nothing sold (cost 0, no unit missing), in the P&L, the ledger and
  the worksheet; `test/unit/refunded-in-full.test.ts` and a worker test importing an eBay order and its
  cancellation refund. The eBay fixture's jeans order (returned, refunded in full) is no longer counted as missing
  cost, which is right. `test/crosslisting-taxes.test.mjs` runs the page's year through `fullyRefundedOrderIds`,
  `buildScheduleC`, `buildPnl` and `reconcile1099k`. Not done: a refund dated in the next year is not seen, so an
  order cancelled across December 31 stays flagged (the worksheet only warns); no platform's fee rate is stated
  on the page (every amount is invented).

- Walmart taxes page (2026-12-01, walmart-taxes): the site's `/walmart-taxes` is the front door for the Walmart
  importer that landed 2026-11-30. It works the importer's own sample reconciliation report (19 rows, five
  entries: two sales, a return, WFS storage and a lost-stock reimbursement) to Schedule C lines 1, 2 and 10, says
  why the tax rows net out and why a reimbursement may belong on line 6, and names the two skipped rows. Linked
  from `/platforms/walmart`, every footer, llms.txt and the sitemap; `test/walmart-taxes.test.mjs` re-reads the
  fixture. Not done: no Walmart help page is quoted (none was reachable from the session), so the page states no
  fee rate and no Walmart sales tax rule beyond what the report's withheld rows show.

- Line 36 below zero, said plainly (2026-11-30, negative-line-36-returns): the "Not done" of the next entry. In a
  year whose refunds for stock bought earlier are more than its purchases, the worksheet still shows line 36 as
  the arithmetic gives it (so line 42 stays right: the returned items' cost leaves inventory and the refund comes
  off it), and now warns that the line is below zero, by how much, that tax software may refuse a negative
  purchases line, and to ask the preparer where the excess goes before filing. Not decided here which line the
  excess belongs on: Publication 334 says only to reduce purchases by returns. Test:
  `test/worker/return-to-store.test.ts` ("more than its purchases": $10 bought, $28 refunded, line 36 -$18,
  line 42 $2).

- Returns and refunds page (2026-12-01, reseller-returns): the site's `/reseller-returns` is the front door for
  the three return paths the app books: a buyer's refund on line 2 with the sale left on line 1 (and why box 1a
  of a 1099-K agrees), a partial refund as an allowance, an item that came back on a refund ("Item came back?",
  not a second purchase), and stock returned to the store (Publication 334's purchase-returns sentence, line 36,
  same year or later). One invented year (four items, every kind of return) runs through `buildScheduleC` in
  `seller-books-site/test/reseller-returns.test.mjs`: lines 1, 2, 3, 5, 10, 35, 36, 41 and 42 match the page and
  the worksheet raises no warning. Linked from every footer, llms.txt and the sitemap. Not done: no platform's
  return or fee-refund policy is stated (no outside host was reachable from the session), and no platform page
  links to it yet.
- eBay claims and payment disputes (2026-12-02, ebay-claim-credits-disputes): eBay's reconciliation help page
  (id 4847) opened from the session for the first time and defines Claim as "Charges or credits related to eBay
  Money Back Guarantee (eMBG) refunds" and Payment dispute as a buyer asking their bank for the money back. The
  importer booked every Claim row as a refund, so a claim eBay paid to the seller added a second refund to line 2
  (a $45 credit moved line 2 up $45 instead of down), and it did not know Payment dispute rows, which fell to
  "other" expenses rather than returns. Now a Claim or Payment dispute paying the buyer is a refund like a Refund
  row (fee credits, tax out), and one paying the seller is a negative return that undoes it, as the Shopify
  importer books "Chargeback won" (`importers/ebay.ts`; `test/unit/importers.test.ts`, both fail on the old
  importer). eBay's most-categories final value rate and per-order fee are recorded in `reference/fee-sources.ts`
  with verbatim quotes from the selling fees page (id 4822), for reference only: fees still come from the report.
  The site's `/reseller-returns` gains an "eBay claims and payment disputes" section quoting both definitions
  (closes part of that entry's "Not done"). Not done: eBay's fee credits page (id 4128) answered with a bot check,
  so which fees come back on a refund is still read only from the report's columns; no real report with a Claim
  or Payment dispute row has been seen, so the fixture rows are the Refund row's columns with the type changed.
- Filing in tax software page (2026-12-01, reseller-tax-software): the site's `/reseller-tax-software` is the
  front door for the searches resellers make when they sit down to file ("turbotax for resellers", "how to enter
  ebay sales in turbotax", "freetaxusa cost of goods sold"). It works from Schedule C's own lines, not any
  program's screens: what to have ready, the form's order (Part I, Part III into line 4, Part II, Part V), and four
  entries that go wrong, each priced on one invented 2026: payouts typed as gross receipts with the fees still
  deducted, line 35 left at zero, stock purchases deducted as supplies, and every mile at one rate across the
  July 1, 2026 change. The year runs through `buildScheduleC` and `priceMileage` in
  `seller-books-site/test/reseller-tax-software.test.mjs`: 19 lines match the page, the worksheet raises no
  warning. Linked from every footer, the Schedule C worksheet page, llms.txt and the sitemap. Not done: no
  program's screens, editions or prices are described (none could be opened from the session), and the app has
  no export in a tax program's import format (TXF or similar); demand first.

- Walmart Marketplace import (2026-11-30, walmart-mapped-import): a fixed importer for Walmart's reconciliation
  report (`importers/walmart.ts`, report key `walmart_recon_report`). The report is long, one row per amount
  (Product Price, Shipping, Product Tax, Product Tax Withheld, Commission on Product, WFS fees...), so the column
  mapping could not read it; the importer groups an order line's rows back into one sale, books returns with the
  commission credited back, and `ADJMNT` rows (WFS storage, reimbursements) as charges. Walmart's pages name the
  columns and amount types but not their signs, so sale and refund rows are read by type and size only (a test
  drops every sign and gets the same books). Walmart counts as a marketplace that collects sales tax. The site
  gains `/platforms/walmart`, and the Seller Ledger page's "you sell on Walmart" line is gone. Tests:
  `test/unit/importers.test.ts` ("Walmart"), `test/worker/books.test.ts` (upload to the Schedule C lines, re-upload
  adds nothing). Not done: a real export run through it (the fixture is written to Walmart's JSON sample's names,
  invented orders), and the summarized "Payments Report" layout (one row per order line), which is refused.

- "Returned to the store" in a later year (2026-11-30, return-later-year): the first "Not done" of the entry
  below. A return dated in a later year than its lot no longer gets refused: the lot, its split and the year it
  was bought stay as they are (that year's purchases and closing inventory may already be filed), the item is
  written off on the day it went back with the refund kept on it (`inventory_item.store_refund_cents`,
  migration 0025), and the worksheet takes the refund off line 36 in the year of the return, with a note naming
  it (Publication 334, "Reduce your purchases by any returns"). The item's cost less the refund (a restocking
  fee) ends up in that year's cost of goods sold. "Back in stock" undoes it; a returned item cannot also be
  marked donated. The Inventory page shows "returned to store" with the refund. Tests:
  `test/worker/return-to-store.test.ts` ("in a later year": 2025 unchanged, 2026 lines 35, 36, 41 and 42).
  Not done: line 36 can go below zero in a year with fewer purchases than refunds; the worksheet shows it as is.

- "Returned to the store" on a lot item (2026-11-30, returned-to-store): the receipt split's Next item, in one
  step. `POST /api/orgs/:orgId/inventory/items/:id/return-to-store` with `refundCents` (tax included) and an
  optional `date` takes the item out, lowers its lot's total by the refund and splits the rest again, so the
  refund comes off the year's purchases (Publication 334, "Reduce your purchases by any returns") and nothing of
  the item stays in closing inventory. A refund below the item's share (a restocking fee) stays in the lot; the
  lot's notes get a line naming the return; a receipt on the item moves to the lot. Refused: an item outside a
  lot, not in stock, with added costs, a refund above the lot, a date before the lot or in a later year (the
  step rewrites the year bought). The Inventory page's "Returned to the store" button asks the day and the
  refund, defaulting to the item's share. Tests: `test/worker/return-to-store.test.ts`,
  `test/e2e/23-returned-to-store.spec.ts`. Not done: a return in a later year than the purchase (it belongs
  to the year of the return, not a rewrite of the year bought), and the lot's receipt cap when an item's own
  receipt moves onto a full lot.

- My Reseller Genie alternative page (2026-11-30, my-reseller-genie-alternative): the site's
  `/my-reseller-genie-alternative` sets My Reseller Genie (a named rival in the venture README) beside the app:
  how sales get in (its platform connections, on its Ultimate plan per its FAQ; each platform's own report
  here), bank and PayPal, lot cost, sourcing miles and the preparer's file, with "not covered by the sources we
  could read" where they are silent. Facts from search excerpts read 2026-11-30 (its FAQ, its integrations page,
  the Voolist guide `docs/PRICING.md` already cites); the excerpts disagreed on its dollar prices, so the page
  quotes only the guide's "around $10" entry figure and sends the reader to its pricing page. Also a row in
  `/compare` and a link from it. Site `test/my-reseller-genie-alternative.test.mjs`. No app change.
- Sneaker reselling taxes page (2026-11-30, sneaker-reselling-taxes): the site's `/sneaker-reselling-taxes` works an
  invented sneaker reseller's 2026 to Schedule C: a release receipt ($330 of retail prices plus an invented 8% tax)
  split by retail price over a pair to flip and a pair to wear, the worn pair out of line 36 (Publication 334), two
  StockX sales at the Level 1 fees the StockX page quotes, an eBay sale (fee and label invented; no eBay sneaker rate
  stated), a local cash sale, one pair unsold on December 31, three trips; and a closet pair sold at a loss kept off
  Schedule C. Site `test/sneaker-reselling-taxes.test.mjs` runs it through the app's `allocateLotCost` ("receipt"),
  `priceMileage` and `buildScheduleC`. No new outside source; linked from the cost of goods and StockX pages and the
  footer. Took over a stale claim (12 h, no PR). No app change.
- Onboarding funnel in the owner's metrics (2026-11-30, onboarding-step-funnel): `GET /api/admin/metrics` now
  carries `activation`, the getting-started checklist counted across shops (import, stock costs, a linked sale,
  an expense or trip): reached and stalled per step, for all shops and for shops made in the window, each step
  decided by `gettingStarted()` from grouped row counts (`services/admin/activation.ts`); sample shops left out,
  no names, titles or amounts selected. PayApps has sent the same field since its own checklist; Seller Books'
  ARCHITECTURE "Onboarding" note asked for it. Worker `test/worker/admin.test.ts` ("activation funnel": four
  shops at four stages, a sample shop ignored, tenant strings absent from the response).
- Front door: QuickBooks for resellers (2026-12-01, quickbooks-for-resellers): `/seller-books/quickbooks-for-resellers`
  on the marketing site, for "quickbooks for resellers" and "how to record ebay sales in quickbooks": why a bank feed
  of net payouts understates sales against a 1099-K and hides fees, and the summary journal per platform per month
  through a clearing account. An invented March on eBay and Poshmark runs through this app's `buildJournal` and
  `journalCsvRows` (both cost-of-goods settings), so the CSV rows on the page are the export's
  (`apps/seller-books-site/test/quickbooks-for-resellers.test.mjs`). No Intuit plan or price quoted. No app change.
- Front door: shipping costs (2026-11-30, reseller-shipping-costs): `/seller-books/shipping-costs` on the
  marketing site, shipping in its four places (the buyer's shipping on line 1, labels on line 27a, mailers on line 22,
  freight in on stock in Part III line 39), an invented year run through this app's `buildScheduleC` with the
  freight as each item's dated "Hauling or freight in" addition (`apps/seller-books-site/test/shipping-costs.test.mjs`).
  No app change.
- Antique mall booth taxes page and the tax on a mapped return (2026-11-30, antique-mall-booth-taxes): the site's
  `/antique-mall-booth-taxes` works an invented dealer statement (`test/fixtures/antique-mall-statement.csv`: four
  sales, a dealer discount, a voided ticket, a return with its commission credited back) to lines 1, 2, 10 and 20b
  and the mall's check, with the sales tax the mall files kept out. `test/unit/mapped-import.test.ts` runs the file
  through the column-mapped import as "Another marketplace" with the suggested mapping (sold price, not the tag;
  commission and card fee as fees), both with the tax column left off (the mall files it) and kept (the dealer
  files it). Fix found on the way: a mapped refund row's tax column was dropped; it is now stored as the tax handed
  back (`importers/mapped.ts`), as the Square importer does, so it lowers the seller's sales tax. No new outside
  source; the mall's rates are invented and the page names no real mall. Site `test/antique-mall-booth-taxes.test.mjs`.
- Materials on lines 38 and 39, part 3 (2026-11-30, cogs-lines-38-39): each amount added is now a dated row
  (migration 0024, `item_cost_addition`; `materials_cents` and `other_costs_cents` stay the totals). The worksheet
  puts a dated amount on line 38 or 39 in the year of its date, so pulls bought in January for a chest bought in
  December are next year's line 38, and the chest is in this year's closing inventory at its purchase price
  (`costOnDate`); amounts added before the rows existed still count in the year the item was bought. "Add to cost"
  works on lot items: the lot's split shares only the buying cost and the addition stays on the item it went into;
  the lot's "unallocated" figure leaves additions out. `POST .../added-cost` takes an optional `date` (defaults to
  the day bought) and `note`; `GET .../added-cost` lists the rows and `DELETE .../added-cost/:aid` removes one;
  only an item in stock takes or loses an amount. The Inventory page's two prompts became a panel that lists, adds
  and removes them with a date; the shop export carries the table. Tests: `test/unit/cost-additions.test.ts`,
  `test/worker/added-cost.test.ts` (dated and lot cases added), `test/e2e/22-added-cost.spec.ts`. Built in
  parallel with part 2 by another run under a different slug; rebuilt on top of it after it merged.

- Materials on lines 38 and 39, part 2 (2026-11-30, materials-on-lines-38-and-39-part-2): "Add to cost" asks
  whether an amount is materials (line 38) or another cost such as hauling (line 39) and keeps each apart inside
  the item's cost (migration 0023, `materials_cents`, `other_costs_cents`; `POST .../inventory/items/:id/added-cost`,
  a negative amount taking back a mistake). The worksheet, its CSV, PDF and year-end package fill Part III lines
  38 and 39 in the year the item was bought, and line 36 keeps only the purchase price; a typed cost below what
  was added is refused. The site's `/furniture-flipping-taxes` now shows the app giving the form's own Part III
  (its test runs the pieces through `buildScheduleC` with the parts apart). Tests: `test/worker/added-cost.test.ts`.
  Built before a seller asked (the item was gated "if sellers ask"): the furniture page sends refinishers to a
  worksheet that otherwise disagreed with the form's lines.

- Retail arbitrage taxes page and the receipt split (2026-11-30, retail-arbitrage-taxes): a lot's cost can be
  split "by each item's price on the receipt" (`services/books/lots.ts`, "receipt"; `receipt_price_cents`,
  migration 0022), so a store receipt's sales tax and coupons are shared over its items by shelf price and none
  of the tax is left unassigned (Publication 334: sales tax on merchandise bought for resale is part of its cost).
  The lot form takes the price in the lines' cost column and says how much the total adds (tax) or takes off
  (coupon); items in such a lot get a "Receipt price" button. The site's `/retail-arbitrage-taxes` works an
  invented 2026 (three receipts, a coupon, a return, an item kept, one unsold) through `allocateLotCost`,
  `priceMileage` and `buildScheduleC`; Publication 334's sales tax, trade discount, purchase return and
  withdrawal rules quoted (read 2026-11-30). Worker `test/worker/lot-split-by-receipt.test.ts`, site
  `test/retail-arbitrage-taxes.test.mjs`. Next: a receipt photo read into lines with prices (the reader takes the
  total today), and a return as one action (delete the item and lower the lot total), if sellers ask.
- Furniture flipping taxes page and "Add to cost" (2026-11-30, furniture-flipping-taxes): the site's
  `/furniture-flipping-taxes` works an invented refinisher's 2026 (six pieces, materials and a hauler in each
  piece's cost, a coffee table unsold at year end carrying its stain into 2027, shared supplies on line 22, a
  sander under the de minimis limit) to Schedule C, with Publication 334's lines 37, 38, 39 and 41 quoted (read
  2026-11-30). The Inventory page gains "Add to cost" on items bought on their own (PATCH costCents, which the API
  already took); worker `test/worker/added-cost.test.ts`, site `test/furniture-flipping-taxes.test.mjs` (through
  `priceMileage` and `buildScheduleC`). The worksheet still shows lines 36 to 39 as one line 36: see Next.
- Year-end inventory count page (2026-11-30, year-end-inventory-count): the site's `/year-end-inventory-count`
  says what line 41 needs, how to run the December 31 count, and what an item lost, broken or kept does to lines
  36, 41 and 42, and works an invented shop's count (seven items, three not on the shelf) through the app's own
  stock count functions and `buildScheduleC` before and after it. No new outside source (the Schedule C
  instructions and Publications 334 and 538 as already quoted). Linked from the cost of goods and unsold-inventory
  pages, the footer and the year-end checklist post. Site `test/year-end-inventory-count.test.mjs`.
- Reseller fees compared page (2026-11-30, fees-compared): the site's `/reseller-fees-compared` puts one invented
  $50 sale ($8 shipping, $4.64 tax) through the fee rates the platform pages already quote (eBay, Facebook shipped,
  Whatnot, StockX Level 1, Etsy before processing, Depop and Vinted), with what each fee is charged on, and names the
  six platforms the site states no rate for, with each page's reason. No new outside source; site
  `test/reseller-fees-compared.test.mjs` works each fee by hand against the shared functions. Footer-linked.
- Donated stock (2026-11-30, inventory-donated-status): the "donated" status the unsold-inventory page's Next
  named. "Donated" on the Inventory page writes an item off on the day given with its value (migration 0021,
  `donated_value_cents`); the Schedule C worksheet, CSV and PDF list each donation with Publication 526's ceiling
  (smaller of value and cost from opening inventory, nothing when bought the same year) and warn once when a
  donation came from opening inventory, without moving line 35. Sources: the Publication 526 and 334 quotes the
  site already carries (read on irs.gov 2026-11-29); no new outside source. Tests: `test/unit/donations.test.ts`,
  `test/unit/worksheet-pdf.test.ts`, `test/worker/donated.test.ts`. Next, if sellers ask: "Donated" as a stock
  count outcome, and the charity's receipt kept as a file on the item.
- Sign-up spellings (2026-11-30, signup-aliases): `/sign-up` showed "Page not found." and `/?signup`
  opened Sign in; both now open `/signup`, keeping `from=`, under the build's base path
  (`src/client/lib/signup-entry.ts`, applied by `src/client/entry.ts` before the router reads the
  address). Checked in a browser on the built client.
- IRS underpayment rate for 2027 Q1 (2026-11-30, irs-rate-2027-q1): the Form 2210 penalty used 2026 Q4's 7% for
  January 1 to April 15, 2027 (the "not on file" fallback) a week after IR-2026-144 set 8% (Rev. Rul. 2026-25,
  read on irs.gov 2026-11-30). `src/shared/penalty-2210.ts` and ai-bookkeeper's `penalty2210.mjs` now carry it;
  a 2026 shortfall of $2,000 a date left to April 15 is $389.66, $22.21 more than before
  (`test/unit/penalty-2210.test.ts`). `python3 platform/ci/check_irs_underpayment_rates.py` compares both tables
  with irs.gov/payments/quarterly-interest-rates and the newsroom's release titles (exit 1 on a missing or
  different quarter; 2 when irs.gov cannot be read): run it each quarter, next for 2027 Q2 in late February.
- Book flipping taxes page (2026-11-30, book-flipping-taxes): the site's `/book-flipping-taxes` works an invented
  book flipper's 2026 (a $10 library bag-sale bag split evenly over eight books: four sold on Amazon FBA and eBay,
  one still at Amazon's warehouse on December 31, two recycled, one kept to read; a signed novel and a thrift-store
  manual bought alone; a scouting app as a software expense) to Schedule C. Site
  `test/book-flipping-taxes.test.mjs` runs it through the app's `allocateLotCost` ("even") and `buildScheduleC`
  (written_off, personal_use, in_stock). One new outside source: Publication 538's "Purchased merchandise if title
  has passed to you ..." for FBA stock in closing inventory, read on irs.gov 2026-11-30. Fees and app price invented.
- Thrift flipping taxes page (2026-11-30, thrift-flipping-taxes): the site's `/thrift-flipping-taxes` works an
  invented thrift flipper's 2026 (a $46.20 haul receipt and a bins trip split by expected price, a flannel kept for
  personal use, a bag bought alone, four sourcing trips either side of July 1) to Schedule C. Site
  `test/thrift-flipping-taxes.test.mjs` runs it through the app's `allocateLotCost`, `priceMileage` and
  `buildScheduleC`; no new outside source (Treas. Reg. 1.61-6, Pubs 583 and 334 as already quoted, the app's
  mileage table).
- Unsold, donated or damaged inventory page (2026-11-29, unsold-inventory-write-off): the site's `/unsold-inventory`
  says what a write-off, a donation (Pub 526: no deduction for stock bought and donated the same year; from opening
  inventory, the smaller of value and cost, taken out of line 35) and personal use (Pub 334, line 36) do to Part III,
  and runs an invented year marked and unmarked through `buildScheduleC` (site `test/unsold-inventory.test.mjs`).
  The "donated" status it named is done (2026-11-30, inventory-donated-status).
- Sample shop (2026-11-29, seller-books-sample-shop): "Try a sample shop" on the shops page makes a separate,
  bannered shop of made-up data through the real importers (sourcing sheet, eBay Transaction report) plus
  expenses and trips, dated this year so the P&L opens on it; one per user, Free plan limits unchanged, left
  out of the admin shop counts (README, "Trying it on a sample shop"). Next, if sellers ask: a second
  platform's report in the sample (needs a paid plan's limits, so not on Free), and the banner naming the year
  when the sample is dated last year.
- QBI deduction page (2026-12-01, reseller-qbi-deduction): the site's `/qbi-deduction` shows `yearTax`'s QBI
  deduction at seven profits with no other income and two W-2 cases, with the 2026 thresholds and phase-in ranges
  read from Rev. Proc. 2025-32 this day ($201,750 to $276,750 single, $403,500 to $553,500 joint, matching
  `QBI_THRESHOLD[2026]`) and the $400 minimum. Finding: with no other income the taxable-income cap binds on every
  row below the threshold, so a single seller gets nothing up to $17,323.90 of profit. Not done: the app does not
  carry a prior-year QBI loss forward or model the W-2 wage and property limit (the page says so).
- Self-employment tax page (2026-11-29, self-employment-tax): the site's `/self-employment-tax` walks the 2026
  Schedule SE (read from irs.gov's PDF this day: line 7 is $184,500, matching `SS_WAGE_BASE[2026]`) and shows
  `selfEmploymentTax` at six profits, the $433.13 line where the tax starts, and a $20,000 profit with and without
  $180,000 of W-2 wages. The site test runs the app's function on each figure.
- A fee the buyer paid is not the seller's (2026-11-29, vinted-buyer-fee): the column-mapped import no
  longer suggests a "Buyer Protection Fee" or "Buyer Fee" column as the seller's fee, nor "Vinted Fee" on a
  file imported as Vinted (Vinted charges sellers no selling fee; its fee is the buyer's,
  vinted.com/help/1653). The import form names each column it left out and why; the seller can still add it.
  `suggestMapping(headers, platform)` returns `buyerFees`. With the site's `/vinted-taxes` page, worked from
  `test/fixtures/vinted-sales-sheet.csv` through the real import (docs/IMPORTERS.md, "Vinted").
- Zelle against typed-in sales (2026-11-29, zelle-deposit-check): the deposit check ("Did I import everything?")
  sets each month's Zelle deposits that name no platform against the direct sales typed in that month and names
  every month with Zelle money above them ("up to $X may be sales not in the books"); typed-in sales above the Zelle
  total are not flagged, since they include cash. The Imports page shows the month table and lists every deposit
  that names no platform with a tick box (a split bill, money from family). The site's `/zelle-taxes` page runs an
  invented month through the same function. Tests: `test/unit/reconcile-payouts.test.ts`,
  `test/worker/payout-reconcile.test.ts`, site `test/zelle-taxes.test.mjs`. Next, if sellers ask: the same check
  for cash deposits paid in at a branch.

- Mileage log, Schedule C Part IV (2026-11-29, mileage-log-part-iv): the worksheet filled only line 44a; now the
  seller saves the vehicle for each tax year (migration 0020, `vehicle_year`; `PUT/DELETE .../reports/vehicle/:year`,
  editors) and every Part IV line is on the worksheet page, CSV, PDF, year-end README and shop export: 43, 44a from the
  log, 44b, 44c from the typed total or the odometer readings, 45 to 47b (47b only after a Yes). Checks: miles above the
  total, a typed total that differs from the odometer, line 43 after the year or after the first logged trip, 47a "No"
  with trips logged, blank lines named; a vehicle in service before the year gets Pub 463's first-year note on the
  standard rate. The site's mileage page says what Part IV asks. Line wording follows the 2025 form; irs.gov could not
  be read from the session, so re-check it against the 2026 form when it is final. Tests:
  `test/unit/vehicle-part-iv.test.ts`, `test/worker/vehicle.test.ts`.
- Purchase receipts, part 3a (2026-11-29, sourcing-row-receipt): a "Receipt" column in the sourcing sheet
  (receipt, receipt file, receipt photo and the like) names each purchase's photo or PDF; the seller picks
  those files with the sheet, the preview says how many it found, and on import each file is uploaded to the
  new lot (a lot's rows) or the row's first item through the purchase-receipt routes, with the same checks.
  A file named by several purchases is kept once, on the first, with a warning to give those rows one lot;
  links, "yes" and receipt numbers attach nothing and are counted in a warning; purchases already in the books
  get nothing on re-import. Tests: `test/unit/inventory-sheet-receipts.test.ts`,
  `test/worker/inventory-import-receipts.test.ts`, `test/e2e/07-sourcing-sheet.spec.ts`.
- Lot split by value, part 2 (2026-11-29, lot-split-sheet-lots): the sourcing-sheet import reads an expected
  price column (expected price, list price, asking price and the like; a bare "price" or "sale price" is not
  taken) onto each item, and a lot column: rows with the same lot name (case and spacing ignored) and date
  become one lot. Its cost is the "lot cost" column when the sheet has one (once or repeated; differing values
  skip the lot), else the costs on its rows add up to its total, shared by every item when some rows have none
  (the haul's receipt on its first row) or kept per item when every row has one. Shared costs are split by
  expected price when every item has one, else evenly, by the lot page's own function; the preview says how
  each lot's cost was read, and a lot already in the books under the same name and date is left alone on
  re-import. The "Add a lot" form takes lines pasted from a spreadsheet (tab-separated, a header row left
  out; `src/shared/lot-lines.ts`). Tests: `test/unit/inventory-sheet-lots.test.ts`,
  `src/shared/lot-lines.test.ts`, `test/worker/inventory-import.test.ts`.
- Receipt photo into a lot (2026-11-29, receipt-photo-ocr): "Fill from a receipt photo" on the "Add a lot" form reads
  the photo in the browser (Tesseract WebAssembly served under `<base>/ocr/`), fills the total, date, store and lot name
  with the lines they came from, and keeps the photo as the lot's receipt (README, "purchase receipts").
- Purchase receipts (2026-11-28, purchase-receipts): receipts on a lot (covering its items) or a loose item, in D1
  with expense receipts' checks and one shared storage allowance (migration 0019); "Receipts for what you paid" on the
  Inventory page counts the year's purchases with and without one and names the costliest without; the year-end ZIP's
  `purchase-receipts/` folder and the shop export list them. The site's cost-of-goods page says what Publication 583
  asks of inventory records.
- Lot cost split by expected price (2026-11-28, lot-cost-by-value): a lot splits its cost evenly or by
  what each item should sell for (`services/books/lots.ts`, migration 0018), matching the
  cost-of-goods guide's worked lot to the cent; even until every shared item has a price.

- TCGplayer (2026-12-05, more-sales-platforms-tcgplayer): a column-mapped platform for trading card sellers
  (docs/IMPORTERS.md, "TCGplayer"), its tax counted as TCGplayer's (it collects in every state with a sales tax),
  site pages at /platforms/tcgplayer and /tcgplayer-taxes (one invented month with the commission and the
  per-order $0.30 worked to Schedule C, re-read from the app's fixture), and a link from the free TCGplayer fee
  calculator. The column suggester now offers "Product Amount" as the item price. Not done: no real Order List
  export was seen, so there is no fixed importer; TCGplayer Direct fees and the Pro store's own site are not
  covered.

- Discogs (2026-11-29, discogs-mapped-import): a column-mapped platform for record sellers
  (docs/IMPORTERS.md, "Discogs"), its tax counted as the seller's with a facilitator caveat on the sales tax
  report, and a site page at /platforms/discogs. The column suggester, for every platform, now files a tax on
  the marketplace's fee as a fee and never offers a rate or a facilitator-tax column as money. Next, if
  sellers ask: a fixed importer once a real Discogs orders export's header row is seen.

- Home office by Form 8829 (2026-11-30, form-8829-regular-method): line 30 by the regular method. The home office
  entry takes the home's costs for the year (mortgage interest, real estate taxes, insurance, rent, utilities,
  repairs to the whole home and to the business space, other), whether the seller itemizes, last year's lines 43
  and 44, and for an owned home its basis, land and the month business use began (migration 0026, `regular_json`).
  `services/books/form-8829.ts` fills Parts I to IV of the 2026 form (read from irs.gov 2026-11-30): line 7 from
  the square feet, line 8 = line 29, lines 10/11 or 16/17 by itemizing, line 41 from the instructions' table
  (first-year month rates, 2.564% after), the line 8 limits and the carryovers. The worksheet page, CSV and PDF
  show the form with the simplified figure beside it; the quarterly estimates take each period's share of the
  year's costs. Not built: casualty losses (lines 9, 29, 35), daycare (lines 4 to 6), the Line 11 Worksheet's
  SALT-cap split for itemizers (a warning says when it applies), home depreciation for a home first used before
  1994 or in its 40th year, additions and improvements after business use began, and a second home. Site:
  `/home-office-and-equipment` has a worked Form 8829 example run through the app's function
  (`test/home-office-8829.test.mjs`). Tests: `test/unit/form-8829.test.ts`, `test/worker/home-office-8829.test.ts`.

- Consignment taxes page (2026-12-01, consignment-taxes): the site's `/consignment-taxes` is the front door for
  the "consignment shop taxes" and "is consignment income taxable" searches, a seller the site had no page for
  (`grep -i consign` found nothing in either app). It says the sale price is line 1 and the shop's split line 10
  (the antique mall page's rule, without the booth), that a piece on the shop's rail on December 31 is still
  closing inventory (Publication 538's possession sentence, as quoted on the book flipping page), and that a piece
  the shop donates at the end of the period leaves stock with no charitable deduction when bought the same year
  (Publication 526, as quoted on the unsold-inventory page). An invented 2026 of six pieces at a shop keeping 40%
  (three sold, one picked up and sold on eBay, one donated, two on the rail) runs through the app's own
  `buildScheduleC` and `listDonations` (`../seller-books-site/test/consignment-taxes.test.mjs`). Linked from the
  antique mall page, every footer, llms.txt and the sitemap. No new outside source: irs.gov was refused by the
  proxy this session. Not done: the consignee side (a seller taking other people's things on consignment) is named
  and sent to a preparer, with no rule stated, until an IRS source on reporting the owner's share can be read; the
  app has no "at a consignment shop" location on an item, so the year-end count sheet does not separate them.

## Next

- Form 8829, part 2b: additions and improvements to the home after business use began (their own depreciation
  line), if sellers ask (lines 25 and 31 from last year's Form 8829 done 2026-12-01)

- Receipt split, part 2: the receipt photo reader filling each line's price as well as the total, if
  sellers ask ("Returned to the store" done 2026-11-30)
- Lot split by value, part 3: a per-lot note when its split changed after one of its items sold in a year
  the seller has marked filed (`filed-inventory`), if sellers ask
- Purchase receipts, part 3b (part 2, a receipt photo read in the browser into the "Add a lot" form, done
  2026-11-29, receipt-photo-ocr; a receipt from the sourcing-sheet import's row, done 2026-11-29,
  sourcing-row-receipt): measure the reading on real thrift, estate-sale and wholesale receipt photos (the only
  photo tested is made up) and on HEIC files from desktop browsers, if sellers ask
- Paid plans on: once the owner verifies Paddle, set the billing secrets and the site's launch switch
  (docs/BILLING.md) — owner step
