# Job Shop Quote: Roadmap

Bet #2 of the 2026-11-24 direction (paid vertical software for SMBs): AI RFQ-to-quote for CNC and
fabrication job shops. Pricing and the paid path stay dark until the items marked **launch** are done.

Status: **live on the free Early access plan** (2026-11-27). First production deploy: jobshop-quote-deploy
run 46013246899 (manual, main at e8be3de0f), on the account's workers.dev address; the smoke test answered
`{"ok":true,"app":"jobshop-quote","email":true,"files":"d1"}`, so sign-up email works and files are kept
in D1 (no R2 yet). Live at **https://jobshop-quote.marisstella.app** since run 46018975911 (PR #19764's
default host; same health answer), and since 2026-11-27 every merge to main touching
`ventures/jobshop-quote/` deploys (push trigger, full checks on every push run). AI extraction is off (no
`JOBSHOP_ANTHROPIC_API_KEY`; the owner's choice, LAUNCH-REVIEW.md section 1), so "Extract" uses the rule
reader (2026-11-27, below), inbound RFQ email is off, paid
plans are dark. The manufacturing industry page links to `/sign-up`, and `platform/ci/live_funnel_check.mjs`
checks the pair. No customers yet.

## Done (v0.1, this core)

- Nest drawing on the quote line (2026-12-06, every plan, claim `nest-drawing`; Next 5's "a nest
  drawing on the quote" and "the nest count offered on the quote line when the material is changed
  there"). Why: a per-sheet material's parts-per-sheet count came from the rectangular nest, but the
  estimator saw only a number, with nothing to check it against the shop's nesting program before
  the price went out, and after changing the material on the line the count stayed whatever it was.
  A DXF part on a material with a sheet width, length and gap now shows the nest under "Parts per
  stock piece", drawn to scale (the sheet's length left to right, turned parts shaded), with a line
  saying the count, the sheet, the share of it that is parts and, when the layout falls short of
  the area bound, that true-shape nesting may beat it. When the line's count differs from the
  nest's (typed over, or another material picked), "Use N per sheet" puts the nest's count back.
  Nothing is saved until the line is. The search is unchanged; `nestLayout` now returns where it
  put each block, so the drawing is the layout the count was made from, and `nestLayoutForPart`
  draws nothing a line would not count from (no stock, no flat pattern, a low-confidence size). No
  migration. `src/shared/nest.ts`, `src/client/components/nest-drawing.tsx`. Tests:
  `src/shared/nest.test.ts` ("nestLayout": every part inside the sheet with the edge gap, none
  closer than the gap, count and blocks equal `nestYield`'s; "nestSummary"),
  `test/e2e/34-nest-drawing.spec.ts` (count pre-filled, drawing has one rectangle per part, typed
  count kept, button puts the nest's count back; passes locally). The site's sheet metal module
  page says it. Not done: true-shape nesting; a part with no DXF (a STEP solid's flat size is not
  read, so no nest is drawn); the drawing on the customer's PDF.
- Several ship-to addresses per customer (2026-12-03, every plan, claim `ship-to-addresses`; the
  customer address entry's "Not done: ... several ship-to addresses per customer"). Why: a shop's
  customer often takes parts at more than one door (a second plant, a receiving warehouse, the
  plater the shop drop-ships to), and with one saved ship-to every other delivery was retyped on
  the slip, where a typo ships to the wrong dock. The Ship to box on the quote's address card and
  on the Customers page now takes up to 10 addresses, a blank line between them (one holding only
  spaces counts); the first is the default. The packing slip card shows a **Deliver to** list
  when more than one is saved, and the PDF link carries `addr=<n>` (from 1); a typed ship-to still
  wins. A number past the saved list (the customer's addresses edited since the page loaded) is
  a 409, never another dock. No migration: the `ship_to` column holds the addresses joined by an
  empty line, so a row saved before reads as one address. Customers CSV joins them with "; ";
  the list's search reads every one. `parseShipTos`, `formatShipTos`, `readShipTos`,
  `deliveryLines(address, index)`, `shipToLabel` in `src/shared/customer-address.ts`; `addr` in
  `parseShipmentQuery`. Tests: `src/shared/customer-address.test.ts` (splitting, round trip, an
  old row, 11 refused, which address is too long), `src/shared/shipment.test.ts`,
  `src/shared/customers.test.ts` (search finds a second ship-to), `test/worker/customer-address.test.ts`
  (saved, default printed, `addr=2` printed under the company, typed wins, `addr=4` 409,
  `addr=0` 400, 11 refused), `test/worker/customers.test.ts` (list, CSV). The site's certificate
  of conformance module page says it. Not done: picking which ship-to a quote's QuickBooks
  invoice carries (`ShipAddr` takes the default, the first; `invoiceShipTo`); a name per address beyond its first line; a browser test of the picker.

- Each customer's payment terms (2026-12-05, every plan, claim `customer-payment-terms`; the
  Customers page entry's "Not done: customer notes, payment terms or a default contact kept per
  customer"). Why: a shop bills most customers on its own terms and a few on theirs (a prime on Net
  60, a walk-in due on receipt), and the invoice cards took one due-days rule from the shop's quote
  terms, so each exception was retyped on every card or missed; every accounting tool a shop
  compares us with keeps terms per customer. Opening a customer on the Customers page now has a
  **Payment terms** field (one line, up to 31 characters as a QuickBooks Terms list name holds,
  refused rather than cut; blank forgets), saved in `customer_terms` (migration 0066; re-landed 2026-12-06 on top of the customer merge,
  as PR #21676's branch could no longer merge) under the same key as the addresses. The single QuickBooks card's due days default to the days the terms name
  ("Net 45" is 45; due on receipt and COD are 0) and its Desktop Terms field is filled with them;
  in a batch file each such customer's invoices get their own due date and Desktop `TERMS`, the
  card's for everyone else, and the card names the customers whose terms win. Terms naming no days
  keep the card's due date. The Customers list shows them and its CSV has a "Payment terms" column.
  `PUT /api/orgs/:orgId/customers/terms` (estimators; only a quoted company, else 404). Logic
  `src/shared/customer-terms.ts` (`termsDueDays` split out of `dueDaysFromTerms` in
  `qbo-invoice.ts`), service `services/customer-terms.ts`. docs/QUICKBOOKS.md, "Each customer's own
  payment terms". Tests: `src/shared/customer-terms.test.ts`, `test/worker/customer-terms.test.ts`
  (saved under any spelling, listed, CSV, forgotten; 400/404, viewer 403, other shop; the single
  card's defaults; the batch CSV due dates and IIF TERMS per customer). No privacy change: a
  company's payment terms are business terms, not personal data. Not done: the terms on the quote
  PDF (the shop's quote terms block prints there); the connection's one-click send does not set
  QuickBooks' own customer terms; customer notes and a default contact; not in a browser test.
  Merged spellings (`customer_merges`) read and save the terms of the customer they were merged
  into, falling back to terms saved under their own spelling before the merge, as addresses do.
- Bill-to on the QuickBooks card (2026-12-06, every plan, claim `qbo-card-bill-to`; the QuickBooks
  bill-to entry's "Not done: a line on the QuickBooks card saying which address will be used"). Why:
  the send and the Desktop file put the saved bill-to on the invoice, but the card never said so,
  so a bookkeeper found out which address went out (or that none did) only from the invoice in
  QuickBooks. A won quote's card now lists the lines under "Bill to, as the invoice will show it"
  (or "the QuickBooks Desktop file" with no connection). With no address saved it says QuickBooks
  will use the one it has and points at the address card below. It also says the Online import CSV
  carries no address. The lines come from the server (`billTo` on `QuoteQuickBooksDto`, the same
  `invoiceBillTo` the send uses), so the card cannot disagree with the bill. docs/QUICKBOOKS.md
  ("Bill to"). Tests: `test/worker/quickbooks.test.ts` ("shows the card the same lines before the
  send": empty, then the saved lines, then the sent `BillAddr` equal to what the card showed) and
  `src/client/routes/qbo-bill-to-note.test.ts` (lines, escaping, Desktop wording, none saved). Not
  done: the batch card's rows do not show each invoice's address; no screenshot. Saving the address
  card re-reads the QuickBooks card (`customer-address.tsx`), so the line follows a save at once.

- Fulcrum alternative page (2026-12-01, front door, claim `fulcrum-alternative`):
  https://marisstella.app/jobshop/fulcrum-alternative. Why: Fulcrum (fulcrumpro.com) runs "switch"
  pages against JobBOSS², ProShop and Global Shop and sells to the same high-mix CNC and sheet metal
  shops, with no published price and no self-serve trial; a shop that mainly needs faster quotes had no
  page from us. Every Fulcrum row quotes its FAQ, quoting, integrations, implementation and Archie pages,
  read 2026-12-01. The integrations row says the page's 48 entries mix live and planned ones, as the
  page itself does. The page says when Fulcrum is the better buy (one system for the floor, nesting in the
  quote, a launch team) and that there is no Fulcrum connection. Tests:
  `jobshop-site/test/unit/site.test.ts` ("/fulcrum-alternative"). Not done: a QuotedPart page, a
  Global Shop page.
- Merge two spellings of one customer (2026-12-03, every plan to read, estimators to merge, claim
  `customer-merge`; migration 0065; the Customers page entry's "Not done: renaming or merging two
  customers spelled differently ('Beta Inc' vs 'Beta Machining')"). Why: the Customers page groups by
  the typed company, so a shop whose estimators type "Beta Inc" one week and "Beta Machining" the next
  sees two customers with half the history each: two win rates, two won totals, and an address saved
  on one that the other's quote PDF never prints. Open either row, pick "Same company as", Merge: the
  spelling's quotes, value and win rate count under the other customer, which keeps its own name and
  lists "Also spelled Beta Inc"; the old spelling's quote cards read and save that customer's one
  address (falling back to an address saved under the old spelling before the merge). No quote is
  rewritten, so a sent quote's PDF still says what went out, and "Undo merge" puts the spelling back
  on its own. Merging into a customer that was itself merged goes to the final one, and a customer
  others were merged into takes them along (`into_key` is always final); merging the other way round
  is a 409. `customer_merges` (org, from key, into key); `POST`/`DELETE /api/orgs/:orgId/customers/merge`
  (estimators; 400 the same customer twice or an extra field, 404 a company this shop never quoted
  or no such merge, 403 viewers; at most 1,000 merges a shop). The CSV gains "Merged from". Logic
  `resolveMerges` and `customerList` in `src/shared/customers.ts`; `mergeCustomers`, `unmergeCustomer`
  in `services/customers.ts`; `mergedKey` in `services/customer-addresses.ts`. Tests:
  `src/shared/customers.test.ts` ("customer merges": counts, naming, address fallback, search, chain,
  loop), `test/worker/customers.test.ts` (merge, shared address both ways, quote not renamed, CSV,
  chain, reverse 409, undo, every refusal, roles, tenants). The site's win-rate module page and
  llms-full.txt say it. Not done: the QuickBooks names and the follow-up/win-loss reports still group
  by each quote's own spelling; renaming a customer to a spelling no quote uses; a browser test.
- Clocked cycle times into the saved routing (2026-12-02, every plan, claim `clocked-to-routing`; the
  clocked cycle times entry's "Not done: the clocked times do not yet update the shop's saved
  routings"; bets.md wedge "learning each shop's rates"). Why: "Use clocked cycle times" corrected
  the next quote of the *same* part, but a routing starts every other part of the family, so its
  first guesses kept starting new quotes. A won job whose lines were built from saved routings now
  shows an "Update the saved routings" card under "Time on the floor": per line and routing, each
  routing operation with its cycle time today and the job's clocked one ("8 min → 7.8 min a part
  (clocked as job Op 10)"), or why it keeps its own (not on this job, the clock gap's own words, or
  already the same), and "Save N clocked cycle times to <routing>" (estimators). Matching survives an
  edited line: each routing operation pairs, in order, with the next job operation on the same
  machine with the same label (trimmed, case and spaces ignored), never one before the previous
  match. Only cycle times change; setups, labels, machines and order stay. The save sends the
  routing's `updatedAt` the card showed, so a routing edited since is refused (409), as the Routings
  page's own editor does. `GET /quotes/:id/job/routing-clocked` (any member; empty unless won),
  `POST` `{ lineId, routingId, ifUpdatedAt }` (estimators): 400 for a line not on the quote or not
  recording that routing, or an extra field; 409 not won, nothing to change, or edited since; 403
  viewers; 404 other shops. A routing deleted since is left out. No migration. Logic
  `src/shared/routing-clocked.ts`; service `services/quotes/routing-clocked.ts`; card
  `src/client/components/routing-clocked.tsx`. Tests: `src/shared/routing-clocked.test.ts` (in-order
  matching around an added op, a dropped op and two ops on one machine, gaps, a blank routing cycle,
  no mutation), `test/worker/routing-clocked.test.ts` (hand-worked 7.8 and 2.8 min, every refusal,
  viewer, deleted routing, another shop). The site's repeat parts page says it. Not done: averaging
  several won jobs before saving (PR #21204 averages them for the part history; this takes one job),
  and no e2e spec for the card yet.
- Clocked cycle times averaged over several won jobs (2026-12-01, every plan, claim
  `clocked-cycle-average`; the clocked cycle times entry's "Not done: ... several won jobs of the
  part are not averaged (the button takes one job)"). Why: one job's clock is one sample, and a
  forgotten clock over lunch or a first run on a new fixture moves it a long way; a part the shop
  runs every month has several clocked jobs, and the next quote should start from all of them. The
  part history now shows, per operation, "6.36 min a part over 2 jobs (125 parts)", and a "Use
  average of N jobs" button (from two jobs) copies the line with those cycle times. The average
  pools run time: the sum of each job's (clocked minutes - its own quoted setup) over the sum of its
  parts started, so a 100-part job weighs more than a 25-part one. Pooled per step: the same
  position in the routing on the same machine (a step moved to another machine is a different
  process), jobs at another revision left out (blank revisions kept), the newest five won jobs of
  the part with any clocked, finished operation (`MAX_AVERAGED_JOBS`); the quote being edited is
  never one of them. `POST .../copy-from` takes `cycleTimes: "averaged"` (409 when no step has a
  figure). No migration. `averagedClockedCycles`, `averagedJobs` in `src/shared/op-time.ts`;
  `recentClockedJobs` in `services/quotes/history.ts`. Tests: `src/shared/op-time.test.ts`
  ("clocked cycle time averaged over won jobs": hand-worked 6.36 vs. a plain mean's 6.9, machine
  and revision matching, the five-job window, nothing to offer) and
  `test/worker/clocked-cycle-average.test.ts` (one job then two, a lost quote and another shop's job
  never pooled, copy from either won line, viewer 403, another shop 404, 409 with no clocks). The
  site's repeat parts module page says it. Built without a shop asking. Not done: clocked times
  still do not update the shop's saved routings; no e2e spec clicks the new button.
- Global Shop Solutions alternative page (2026-12-05, front door, claim `global-shop-solutions-alternative`):
  https://marisstella.app/jobshop/global-shop-solutions-alternative. Why: Global Shop Solutions sells a
  full job-shop ERP per concurrent user (upfront plus quarterly) with a fast-track implementation of "less
  than 6 months", and a shop whose real pain is quoting searches for an alternative at that point. Every
  fact quotes the vendor's own pages (home, about, pricing, estimating and quoting, professional services,
  integrations, cloud ERP), read 2026-12-05; no price, because the vendor publishes none. It says when the
  ERP is the better buy (one system, EDI/CRM/bank links, on-premise, a 1976 family firm), that there is no
  Global Shop Solutions connection, and links /compare and the footer. Tests:
  `jobshop-site/test/unit/site.test.ts` ("/global-shop-solutions-alternative"). Not done: its integrations
  page lists Paperless Parts, so a page on quoting in front of an existing ERP is a candidate.
- E2 Shop System alternative page (2026-12-01, front door, claim `e2-shop-system-alternative`):
  https://marisstella.app/jobshop/e2-shop-system-alternative. Why: E2's owner, ECI, now lists E2 MFG
  "for existing customers" and calls JobBOSS² its go-forward ERP for job shops, and shoptech.com opens the
  JobBOSS² page, so every E2 shop faces a choice, and "E2 Shop System alternative" is a search they make
  at that moment. Every E2 fact quotes ECI's own pages (the 2020 Shoptech acquisition release, the 2021
  JobBOSS² launch release, the E2 MFG page, the customer events page, a migration webinar page), read
  2026-12-01; the page never says E2 is discontinued or end of life, because ECI does not, and a test
  holds that. It says what E2 does that this app does not, that there is no E2 connection, and links the
  JobBOSS² and ProShop pages. Tests: `jobshop-site/test/unit/site.test.ts` ("/e2-shop-system-alternative").
  Not done: a QuotedPart page; whether E2 can export rates to a spreadsheet (not on ECI's public pages).
- Shift start: the plan starts now, not this morning (2026-12-01, every plan to read, admins to set, claim
  `shop-load-shift-start`; the running-clock entry's "Not done: the finish date still counts today in full (the
  shop has no shift start time to place "now" within the day)"). Why: a lead time worked out at 2 pm gave every
  machine the whole of today, so an 8-hour job on a one-shift mill came out "done today" when the shift had two
  hours left. Now an admin saves when the first shift starts ("07:00", on the Shop load page, in the shop's time
  zone); the hours of today already past come off each machine's day before anything is placed (4 of an 8-hour
  mill's at 11:00, all of them after 15:00, a quarter of a 16-hour lathe's), so open jobs, running clocks, each
  quote break and the whole-order lead time all start from now. Nothing changes with no shift start saved, before
  it, or on a closed day (the plan then starts at the next working day's start). A machine's booked days are the
  work on it from now, not the hours already gone. `shiftHoursGone`, `dayGone`, `normalShiftStart` in
  `src/shared/shop-load.ts`; `zonedMinutesOfDay` in `src/shared/time-zone.ts`; `shop_settings.shift_start`
  (migration 0063); `PUT /shop-load/shift-start` (admin). The site's shop load module page lists it. Tests:
  `src/shared/shop-load.test.ts` ("the hours of today already past": parsing, the shop's clock, per machine,
  past the shift, closed days, running clocks, lead times) and `test/worker/shop-load.test.ts` ("shift start":
  round trip, refusals, estimator 403, another shop, cleared). Not done: one start for the whole shop (a machine
  on a second shift starting at 15:00 is read as starting at the first shift's time); breaks inside the shift are
  not taken out; the settings CSV import and export do not carry it.
- Customers page (2026-12-01, every plan, claim `customers-page`; the customer address entry's "Not
  done: a customer list page to edit addresses without opening a quote"). Why: the app knew every
  company a shop had quoted only as text on separate quotes, so "how much open work does Beta have
  out with us, and what's their address" meant scrolling the quote log; every quoting tool and CRM a
  shop compares us with has a customer list. A new **Customers** page (nav, after the quote log)
  lists each company once (spellings that differ only in case or spacing are one, keyed like the
  saved addresses and QuickBooks names), newest quote first, with its quotes and drafts, open
  (sent) count and smallest-quantity value, win rate (won / (won + lost), the quote log's measure;
  expired counted apart), won PO value, newest contact and email, first and last quote day. A search
  box matches every word against name, contact, email and address. Opening a row lists its 10 newest
  quotes (linked) and edits the saved bill-to and ship-to in place (`PUT
  /api/orgs/:orgId/customers/address`, estimators; only a company the shop has a quote for, else
  404), which the quote page's address card then reads. A superseded quote is counted by its
  revision, never twice. "Download CSV" (`/customers/customers.csv`, formula text defused) gives the
  list for a spreadsheet or CRM import. Reads the newest 5,000 quotes and says so beyond that. No
  migration. Logic `src/shared/customers.ts`; service `services/customers.ts`; page
  `src/client/routes/customers.tsx`. Tests: `src/shared/customers.test.ts` (grouping, every status,
  superseded, PO fallback, recent cap, search), `test/worker/customers.test.ts` (counts, address
  saved from the list read by the quote card, 400/404, viewer 403, other shop, CSV),
  `test/e2e/32-customers-page.spec.ts`. The site's win/loss and CoC module pages and llms.txt say it.
  Not done: renaming or merging two customers spelled differently ("Beta Inc" vs "Beta Machining");
  customer notes, payment terms or a default contact kept per customer; several ship-to addresses.
  Follow-up (2026-12-02, claim `customer-list-addresses`, from superseded PR #21180): an "Only the N
  with no address" box narrows the list to customers with no bill-to saved (their quote PDF prints a
  bare company name), with the search or alone (`filterCustomers(..., noAddressOnly)`; test
  `src/shared/customers.test.ts`).
- QuotedPart alternative page (2026-12-03, front door, claim `quotedpart-alternative`; the ProShop and
  E2 pages' "Not done: a QuotedPart page"): https://marisstella.app/jobshop/quotedpart-alternative. Why:
  QuotedPart is the closest rival (quoting software for machine and sheet metal shops, priced per shop)
  and the one the plans are anchored on. Every QuotedPart row quotes its home, ERP integrations and
  security pages, read 2026-12-03. Found while reading: its list price is $399/mo per shop, with $199/mo
  kept for shops that subscribe by December 31; the `/compare` row, `docs/PRICING.md`, `docs/BILLING.md`,
  `plans.ts` and bets.md had only the $199 from a Toolradar listing and now cite QuotedPart's page. The
  page says where QuotedPart is ahead today (12 ERP and accounting connections, an ITAR vault, unlimited
  users and quotes at one price, the early price lock) and that this app connects to QuickBooks only.
  Tests: `jobshop-site/test/unit/site.test.ts` ("/quotedpart-alternative"). Not done: re-check the price
  after December 31 (the early offer may end or change); QuotedPart's per-system "How it works" pages.
- ProShop alternative page (2026-12-01, front door, claim `proshop-alternative`; the JobBOSS² page's
  "Not done: ProShop and QuotedPart pages"): https://marisstella.app/jobshop/proshop-alternative. Why:
  ProShop sells to the same aerospace, defense and medical machine shops this app quotes for, and a shop
  that mostly needs faster quotes was only being shown a 16 to 18 week ERP rollout. Every ProShop row
  quotes ProShop's own ERP, pricing, estimating and quoting, integrations, implementation, CMMC and home
  pages, read 2026-12-01 (ProShop publishes no price; the `/compare` table's figure is a G2 listing and
  stays there). The page says when ProShop is the better buy (a quality system, CUI or ITAR work, one
  system for the whole shop, an established vendor) and that there is no ProShop connection. Tests:
  `jobshop-site/test/unit/site.test.ts` ("/proshop-alternative"). Not done: a QuotedPart page.
- Clocked cycle times on the next quote of the part (2026-12-01, every plan, claim
  `use-clocked-cycle-time`; the time clock entry's "Not done: a 'use the clocked cycle time' button on
  the next quote of the same part"; bets.md wedge "learning each shop's rates"). Why: the time clock
  showed an estimator which cycle times were wrong on a won job, but the next quote of that part
  still copied the guess. A won quote in a line's "Quoted before" list now shows, per operation,
  "ran at 7.8 min a part (clocked 4 h 15 min for 25)", or why it has no figure (not clocked, a clock
  still running, not marked done, no quantity saved, a blank setup, or clocked less than its quoted setup), and a
  "Use clocked cycle times" button beside "Use these inputs" when at least one operation has one.
  The figure is (clocked minutes - quoted setup) / parts started, to 0.01 min: one job's clock cannot
  split a long setup from slow cycles, so the setup stays as quoted. Only a finished operation
  counts (marked done on the traveler, no clock running), so a half-run job never halves a cycle
  time; the others copy as quoted. `POST .../copy-from` takes `cycleTimes: "quoted" | "clocked"`
  (409 when no operation has a clocked figure). No migration. `clockedCycle`, `withClockedCycles`,
  `clockedCount` in `src/shared/op-time.ts`; `clockedCycles` in `services/quotes/op-time.ts`. Tests:
  `src/shared/op-time.test.ts` (hand-worked figures, every gap, the copy), and
  `test/worker/clocked-cycle-times.test.ts` (won and clocked, running, not done, both copies,
  viewer 403, unknown mode 400, another shop 404, an open quote carries none). The site's repeat
  parts and traveler module pages say it. Not done: the clocked times do not yet update the shop's
  saved routings (done 2026-12-02, `clocked-to-routing`, above), and several won jobs of the part are not averaged (the button takes one job).
- An operation in the machine now goes on it first (2026-12-01, every plan, claim
  `shop-load-running-clock-first`; the shop load entry's "Not done: ... a clock running now is not
  placed"). Why: the plan put jobs on each machine in due-date order from the start of today, so a
  job due next week whose part was half through the mill was planned behind a job due tomorrow, as
  if the floor would pull the part out mid-run; the earlier job's finish date came out too early by
  the whole of what was left in the machine. Now the part's next operation (every one before it
  marked done) with a clock running is placed first on its machine, at its quoted time less the
  time clocked; two such go in due-date order between themselves; the rest of that job queues in
  due-date order as before. A clock on a later operation while an earlier one is not signed off is
  not read as the machine being busy, and a job that can't be planned holds no machine. The job
  row says "N ops in the machine now (clock running), planned first"; the page text and the site's
  shop load limits say it. `onMachineNow`, `runningOps`, `opsOnMachineNow` in
  `src/shared/shop-load.ts`; running clocks read in `services/quotes/shop-load.ts`. Tests:
  `src/shared/shop-load.test.ts` ("an operation in the machine now goes on it first": ahead of an
  earlier due date, stopped clock back to due-date order, only the next operation, done jobs, an
  unplannable job, two in one machine, a new quote's lead time) and `test/worker/op-time.test.ts`
  (start and stop through the API). Not done: the finish date still counts today in full (the shop
  has no shift start time to place "now" within the day); the plan still fills no gaps on a machine.
- JobBOSS² alternative page (2026-12-01, front door, claim `jobboss-alternative`; the Paperless Parts
  page's "Not done: pages for the other rivals on `/compare`"): https://marisstella.app/jobshop/jobboss-alternative.
  Why: shops searching "JobBOSS alternative" are often ones that mainly need quoting and were shown an
  ERP. Every JobBOSS² row quotes ECI's own JobBOSS² home, pricing, quoting, integrations and
  implementation pages, read 2026-12-01 (ECI publishes no price; the `/compare` table's figure is a
  third-party listing and stays there). The page says when JobBOSS² is the better buy (an ERP, accounting
  in one system, an established vendor) and that there is no JobBOSS² connection. Tests:
  `jobshop-site/test/unit/site.test.ts` ("/jobboss-alternative"). Not done: ProShop and QuotedPart pages.
- Ship-to address on the QuickBooks Online invoice (2026-12-06, every plan, claim `reland-21636`;
  the bill-to entry's "Not done: the ship-to (`ShipAddr`, IIF `SADDR`)"). Why: the Online invoice's
  "Ship to" box showed whatever the QuickBooks customer record held, not where the packing slip sent
  the parts, so a customer with a separate receiving dock got a bill shipped to the wrong place. The
  one-click send now sets `ShipAddr` (`shipAddr` on `InvoiceInput` and `Invoice` in
  `packages/qbo-sync`, the same 1 to 5 non-blank lines of 500 characters as `billAddr`, one shared
  check, read back from QuickBooks; payapps' copy kept identical and sends none) from
  `invoiceShipTo` (`src/shared/customer-address.ts`): the company over the saved ship-to, else the
  bill-to, the packing slip's rule; nothing when no address is saved. Re-land of PR #21636, whose
  bill-to half PR #21178 had already landed: only the ship-to was new, rebuilt on main's code.
  docs/QUICKBOOKS.md ("Ship to"). Tests: `packages/qbo-sync/test/qbo.test.ts` (ShipAddr sent apart
  from BillAddr, absent, refused, both read back and blanks dropped), `fake.test.ts`,
  `src/shared/customer-address.test.ts` (`invoiceShipTo`), `test/worker/quickbooks.test.ts` (saved
  ship-to sent, cleared ship-to sends the bill-to, none saved sends none). Not done: Desktop IIF
  `SADDR` (its column names are in no source in the repository and Intuit's pages could not be read
  from this session); the Online import CSV; not sent to a sandbox company.
- Bill-to address on the QuickBooks invoices (2026-12-01, every plan, claim `qbo-invoice-bill-to`;
  the customer address entry's "Not done: the bill-to on the QuickBooks invoices"). Why: the saved
  bill-to reached the quote PDF but not the bill, so the bookkeeper retyped it on every invoice (or a
  Desktop import landed with an empty address box), the retyping customer addresses exist to stop.
  The Online send now sets `BillAddr` (`Line1` to `Line5`; `billAddr` on `InvoiceInput` in
  `packages/qbo-sync`, checked 1 to 5 non-blank lines of 500 characters, read back from QuickBooks),
  and the single and batch Desktop IIF files write `ADDR1` to `ADDR5` on each `TRNS` row, each
  invoice with its own customer's address (`billToByCustomer`, one chunked query). Both take the same
  lines (`invoiceBillTo`, `src/shared/customer-address.ts`): the quote's company over the saved
  bill-to, as the PDF prints it, or the five saved lines alone when the company would make a sixth,
  never cut; nothing when none is saved, so QuickBooks Online keeps the customer's own billing
  address. docs/QUICKBOOKS.md ("What the invoice says", the IIF "Bill to"); the site's QuickBooks
  module page says it. Tests: `packages/qbo-sync/test/qbo.test.ts` (BillAddr sent, absent, refused),
  `fake.test.ts`, `src/shared/customer-address.test.ts` (`invoiceBillTo`), `src/shared/qbd-iif.test.ts`
  (columns, blanks, escaping, over 5), `test/worker/quickbooks.test.ts` (Online send with 4 and 5
  lines, none saved; single IIF) and `test/worker/quickbooks-batch.test.ts` (one customer with an
  address, one without). Not done: the Online import CSV (Intuit's invoice import column list could not
  be read from this session, so no address column is guessed); the ship-to (Online `ShipAddr` done,
  `reland-21636`, above; not IIF `SADDR`); a line on the QuickBooks card saying which address will be used; not imported into a
  real Desktop file or sent to a sandbox company; Desktop's per-line length (thought to be 41) is
  unchecked.
- Customer addresses (2026-12-01, every plan, claim `customer-address`; the Desktop terms entry's
  "Not done: the bill-to address (quotes keep no customer address ...)"). Why: quotes kept only a
  company, contact and email, so the ship-to was retyped on every packing slip and the quote PDF had
  no bill-to, which a buyer's purchasing desk expects and every quoting tool shops compare us with
  keeps. Every quote page now has a "<customer>: address" card with **Bill to** and **Ship to**
  (street, city, state, ZIP; up to 5 lines of 70 characters, refused rather than cut; ship-to blank
  means the bill-to), saved per customer in `customer_addresses` (migration 0063), keyed like the
  QuickBooks names (company, spaces collapsed, case folded), so a second quote to "example robotics
  llc" shows it already filled; both blank forgets it. The quote PDF prints the bill-to under the
  company and contact in "Prepared for" (a sent quote keeps the PDF it went out with); the packing
  slip ships to the company, "Attn:" contact and the saved ship-to (else bill-to) when nothing is
  typed on the slip, and its hint shows the saved address. `GET/PUT
  /api/orgs/:orgId/quotes/:quoteId/customer-address` (any member reads; estimators save; scoped by
  org through the quote). Logic in `src/shared/customer-address.ts`, service
  `services/customer-addresses.ts`, card `src/client/routes/customer-address.tsx`; the site's CoC
  module page says it. Tests: `src/shared/customer-address.test.ts`,
  `test/worker/customer-address.test.ts` (saved and read back across quotes, PDF and slip use, typed
  ship-to wins, sent PDF frozen, bad input, viewer, other shop). Not done: the bill-to on the
  QuickBooks invoices (Online `BillAddr`, the CSV and the Desktop IIF `BADDR` columns); a customer
  list page to edit addresses without opening a quote; several ship-to addresses per customer (done:
  `ship-to-addresses`, above).
  QuickBooks invoices (Online `BillAddr` and Desktop IIF `ADDR` done, `qbo-invoice-bill-to`, above; not the CSV); a customer
  list page to edit addresses without opening a quote; several ship-to addresses per customer.
- Payment terms on the QuickBooks Desktop invoice (2026-12-01, every plan, claim
  `qbd-iif-terms-address`; the Desktop IIF entry's "Not done: terms ... are not written"). Why: an
  imported invoice with no terms shows a blank Terms box on the bookkeeper's invoice and statements
  even though its due date says Net 30, so each one was opened and fixed by hand. The single and
  batch Desktop cards have a **Terms** field (placeholder "e.g. Net 30", from the chosen due days,
  never written unless typed); it goes in a new `TERMS` column after `DUEDATE` on every TRNS row,
  as the shop's Terms list names it, refused over 31 characters rather than cut. The due date stays
  in `DUEDATE` (imports do not compute it from terms). docs/QUICKBOOKS.md, "Payment terms"; tests:
  `src/shared/qbd-iif.test.ts` ("payment terms"), `test/worker/quickbooks.test.ts`,
  `test/worker/quickbooks-batch.test.ts`. Not done: the bill-to address (quotes keep no customer
  address, so there is nothing to write until they do); not imported into a real Desktop company
  file; what Desktop does with a terms name its list lacks is unchecked (the field says to use one
  the list has).

- Books check on the batch card (2026-12-03, every plan, claim `batch-books-customer-check`; closes
  the "Not done: the same suggestions on the quote log's batch card" of the picker entry). Why: a
  shop that batches its won quotes into one Online import file still added "Alpha Fixtures" beside
  the books' "Alpha Fixtures, LLC", because only the single-quote send card checked names against
  the connected company. With QuickBooks Online connected, the batch card's **Customer names in
  your QuickBooks** rows (estimators and up) now suggest the company's customers and say under each
  row whether the name is in the books, close to one (one-click "Use"), a missing job, or new; the
  heading counts them and opens itself when one needs a look, then stays open while names are fixed
  (picking the last flagged name used to fold it shut, as fixing a long name did). Shared pieces:
  `useBooksCustomers`, `BooksMatchNote` in `src/client/routes/quickbooks.tsx`; `countBooksMatches`
  in `src/shared/qbo-customer.ts`. docs/QUICKBOOKS.md, "Customer names as your books spell them".
  Tests: `src/shared/qbo-customer.test.ts`, `test/e2e/33-quickbooks-batch-books-check.spec.ts`
  (passes locally, 3 s; 30 and 31 still pass). Not done: a Desktop company's names (no connection
  to read them from); the hosted app's QuickBooks connection is still off until the owner sets the
  Intuit keys.

- Pick the customer from the connected QuickBooks (2026-12-01, every plan, claim
  `qbo-customer-picker`; closes the "Not done: picking from the connected company's customer list;
  a browser test" notes of the two entries below). Why: the remembered name only helps after
  someone has typed the books' exact spelling once, and an estimator rarely knows whether the books
  say "Example Robotics", "Example Robotics, LLC" or "Example Robotics Inc", so the first send for
  each customer could still add a duplicate. The send card's customer field now suggests the
  company's own customers and jobs (`GET /api/orgs/:orgId/quickbooks/customers`, estimators and up;
  `listCustomers` in `packages/qbo-sync`, paged to 10,000) and says before the click whether the
  name is in the books, new, a job the books lack, or close to a books name, with a one-click "Use"
  for each close one (`matchBooksName`, `src/shared/qbo-customer.ts`). docs/QUICKBOOKS.md,
  "Customer names as your books spell them". Tests: `packages/qbo-sync/test/qbo.test.ts` and
  `fake.test.ts` (paging, jobs as Customer:Job, inactive left out), `src/shared/qbo-customer.test.ts`,
  `test/worker/quickbooks.test.ts` ("the company's customer list for the send card"),
  `test/e2e/31-quickbooks-customer-picker.spec.ts` (passes locally, 13 s). Not done: the same
  suggestions on the quote log's batch card (landed: `batch-books-customer-check`, below).

- Later follow-up template (2026-12-06, every plan, claim `quote-follow-up-later-template`; closes
  the "second template" gap the entry below left; bets.md growth path "quote follow-up"). Why: a
  shop that chases a quote twice does not send the same words twice, and the saved template was used
  for every follow-up, so the second chase repeated the first or was retyped. The rate card gains
  **Later follow-up email template** (`shop_settings.follow_up_later_template`, migration 0064, same
  placeholders, typo check and 2,000 characters). The follow-up form uses it once a follow-up email
  went out for the quote, else falls back to the first template, then the built-in "checking in
  again" draft; the form DTO says which slot applies (`templateSlot`) and which template was used
  (`templateUsed`), and "Save as" writes that slot. `followUpTemplateSlot`, `pickFollowUpTemplate`
  in `src/shared/follow-up-template.ts`; unit tests (slots, fallbacks) and a worker test (typo
  refused, first then later after one email, fallback to first, then the draft). docs/EMAIL.md, "The
  later template". Not done: both templates and the signature in the settings spreadsheet
  import/export (landed: the first template and the signature in `settings-sheet-template-signature`,
  the later template in `settings-sheet-later-template`, both below), and no e2e spec for the save
  buttons.

- Later follow-up template in the settings sheet (2026-12-06, every plan, admins, claim
  `settings-sheet-later-template`; closes the rest of the later template entry's "Not done"). Why:
  the settings CSV and the workbook's "Shop settings" tab carried the signature and the first
  follow-up template but not the later one, so a shop copying its wording to a second account, or
  keeping it with its rates, lost the second chase's words. The export now writes **Later follow-up
  email template** after the first and the import reads it back unchanged (verbatim, cleaned and
  placeholder-checked by the editor's own schema, so `{contct}` is refused with its name; `(none)`
  clears it). A follow-up label naming a later chase ("Second follow-up message", "2nd follow up
  email", "Follow-up again template") reads as the later template; one without ("First follow-up
  email", "Follow up message") stays the first; "Follow-up days" is still left out with why, now
  naming both labels. `matchSettingLabel` and `EXPORT_ORDER` in `src/shared/settings-import.ts`;
  docs/EMAIL.md, "In the settings spreadsheet". Tests: `src/shared/settings-import.test.ts` (labels,
  read, clean, typo, clear, the round trip), `test/worker/settings-import.test.ts` (both templates
  and the signature moved between two shops through the sheet). Not done: no e2e spec for the
  rate card's import of these rows.

- Shop follow-up template (2026-12-01, every plan, claim `quote-follow-up-template`; Next 14, part 3,
  bets.md growth path "quote follow-up"). Why: the follow-up email form drafted the same built-in
  message for every shop, so an estimator with their own way of chasing a quote retyped it on every
  quote; QuotedPart- and CRM-style tools let a shop keep its own wording. The rate card has a
  **Follow-up email template** box (admins; `shop_settings.follow_up_template`, migration 0061,
  2,000 characters) with placeholders `{contact}`, `{quote}`, `{sent}`, `{sender}` and `{shop}`,
  filled from the quote when the form opens (case and spaces inside the braces forgiven; no contact
  reads "there", no sent day "recently"). A placeholder outside that list is refused on save with
  its name, so a typo never reaches a customer. On the follow-up form, admins get **Save as the
  shop's follow-up template**: the message as edited, with this quote's number, contact, sender,
  sent day and shop name put back as placeholders (longest first, whole words only, facts under
  three characters left as typed), and the form says when it started from the template. The
  estimator still edits every message before it goes; the template is never sent unread.
  `src/shared/follow-up-template.ts`; docs/EMAIL.md, "Follow-up emails to the customer"; tests:
  `src/shared/follow-up-template.test.ts` (rendering, fallbacks, typos, the round trip),
  `test/worker/follow-up-email.test.ts` (saved, refused, estimator 403, cleared). Not done: a
  second template for the second and later follow-ups (the built-in draft says "checking in again";
  a saved template is used for every one), the template in the settings spreadsheet import/export
  (the signature is not there either; both landed: `settings-sheet-template-signature`, below), and no
  e2e spec for the save button.

- Email signature and follow-up template in the settings sheet (2026-12-06, every plan, admins, claim
  `settings-sheet-template-signature`; the template entry's "Not done", Next 14's "the template in the
  settings spreadsheet"). Why: a shop setting up from a spreadsheet, or a second location copying the
  first, retyped the two messages every quote email carries; the settings CSV and the workbook's "Shop
  settings" tab now carry "Email signature" and "Follow-up email template" and read back unchanged.
  Labels a shop's own sheet uses read too ("Quote email signature", "Follow up message", "Followup
  template"); "Follow-up days" is left out with why (the reminder days are set on the quote log). Both
  are read as written: line endings and outer blank lines only, so a "-- " signature line and an
  indented line survive, and the apostrophe the export puts before a leading "-" comes off. The
  template goes through the settings editor's own schema, so a placeholder the form cannot fill
  ("{name}") is refused naming it, and the comparison is with the template as the editor saves it, so
  an exported sheet imports as "no change"; "(none)" clears either (the template then falls back to
  the built-in draft). Signature over 1,000 characters, template over 2,000, refused. Tests:
  `src/shared/settings-import.test.ts` ("email signature and follow-up template": labels, refusals,
  cleaning, round trip with commas and "-- "), `test/worker/settings-import.test.ts` (exported from one
  shop, imported into another through the real PATCH, then "no change"). The site's rate spreadsheet
  module page says so. Not done: the shift start (its own route, `PUT /shop-load/shift-start`) and the
  first follow-up day (`PUT` on the quote log) are still not in the sheet; the later-follow-ups
  template (open PR #21428) will need its own row when it lands.

- Win rate by follow-ups and time to decision (2026-12-01, every plan, claim `win-rate-by-follow-ups`;
  Next 14's first half, bets.md growth path "quote follow-up and win rates"): the Win/loss page adds
  "By follow-ups logged" (decided quotes by how many follow-ups were logged before the decision:
  none, 1, 2, 3 or more, in that fixed order; follow-ups logged after the decision are not counted)
  and the median whole days from sending to a win and to a loss. The rows stay hidden until the
  window holds a decided quote with a follow-up, so a shop that never logs one sees only "Time to
  decision"; quotes never sent, and decisions dated before the send, are left out of the medians.
  The CSV gains "Follow-ups logged" and "Days sent to decision". One grouped count query with the
  report's own filter (no IN list), no migration. `byFollowUps`, `decisionDays`, `daysToDecision`,
  `followUpLabel` in `src/shared/win-loss.ts`; unit tests (buckets, hidden rows, medians, 23 hours
  is 0 days, CSV) and a worker test (a note after the decision not counted, days, another shop).
  The site's win/loss module page lists it. Not done: response time to the customer's first reply
  (needs inbound email on), and whether a second follow-up changes the rate on real shops' data.
- Paperless Parts alternative page (2026-12-01, front door, claim `paperless-parts-alternative`):
  https://marisstella.app/jobshop/paperless-parts-alternative. Why: "Paperless Parts alternative" is a
  buyer's search the site had no page for (other bets have one per rival). Every Paperless Parts row
  quotes its own pricing, security, integrations and home pages, read 2026-12-01; the page says where
  Paperless Parts is the better pick (CUI and ITAR work, an ERP on its list, an established product).
  Tests: `jobshop-site/test/unit/site.test.ts` ("/paperless-parts-alternative"). Not done: pages for
  the other rivals on `/compare` (ProShop, JobBOSS², QuotedPart).

- Pick the customer from the connected QuickBooks (2026-12-01, every plan, claim
  `qbo-customer-picker`; closes the "Not done: picking from the connected company's customer list;
  a browser test" notes of the two entries below). Why: the remembered name only helps after
  someone has typed the books' exact spelling once, and an estimator rarely knows whether the books
  say "Example Robotics", "Example Robotics, LLC" or "Example Robotics Inc", so the first send for
  each customer could still add a duplicate. The send card's customer field now suggests the
  company's own customers and jobs (`GET /api/orgs/:orgId/quickbooks/customers`, estimators and up;
  `listCustomers` in `packages/qbo-sync`, paged to 10,000) and says before the click whether the
  name is in the books, new, a job the books lack, or close to a books name, with a one-click "Use"
  for each close one (`matchBooksName`, `src/shared/qbo-customer.ts`). docs/QUICKBOOKS.md,
  "Customer names as your books spell them". Tests: `packages/qbo-sync/test/qbo.test.ts` and
  `fake.test.ts` (paging, jobs as Customer:Job, inactive left out), `src/shared/qbo-customer.test.ts`,
  `test/worker/quickbooks.test.ts` ("the company's customer list for the send card"),
  `test/e2e/31-quickbooks-customer-picker.spec.ts` (passes locally, 13 s). Not done: the same
  suggestions on the quote log's batch card (landed: `batch-books-customer-check`, below).

- QuickBooks send by the books' customer name (2026-12-01, every plan, claim
  `qbo-send-saved-customer`; the "Customer names" entry's "Not done: the connection's one-click send
  still uses the quote's company"). Why: a shop that typed "Example Robotics, LLC" for its CSV and IIF
  files still got a second customer, "Example Robotics", the first time it used the one-click send,
  which is the duplicate the remembered name exists to stop. The send now takes `customerName` with
  the files' rule (typed, else remembered, else the company), finds that customer and uses it
  unedited, adds a missing one with the quote's company as its company name, and remembers a typed
  name once the invoice is in QuickBooks. "Customer:Job" goes to the job by its own name and is never
  created (an API-made job would land as a top-level customer), so a missing job is refused with
  what to do. The card's customer field moved above the Send button. docs/QUICKBOOKS.md, "Customer
  names as your books spell them"; tests: `test/worker/quickbooks.test.ts` ("the send's customer, as
  the books name it"). Not done: picking from the connected company's customer list; a browser test (both landed: `qbo-customer-picker`, above).

- Terms, Refund Policy and Acceptable Use on the marketing site (2026-12-01, claim `jobshop-site-legal`).
  Why: Paddle's account verification reads pricing, terms, privacy and a refund policy on the merchant
  domain, and verification is the only step between the plans and a paying shop. Before this,
  https://marisstella.app/jobshop/terms and `/refunds` answered 404 and the app's `/legal/*` pages are
  a single-page app a reviewer without JavaScript sees as a shell. `apps/jobshop-site` now builds
  `/terms`, `/refunds` and `/acceptable-use` from `docs/legal/*.md` (same approach as payapps-site,
  PR #19791), links them from every footer and the pricing page ("Cancelling and refunds"), and lists
  them in the sitemap and llms.txt. `apps/jobshop-site/test/unit/legal.test.ts`. Not done: Seller
  Books' and CMMC's marketing sites have the same gap (`/seller-books/terms`, `/cmmc/refunds` 404 on
  2026-12-01).
- Work order series in the settings sheet (2026-12-01, every plan, claim `work-order-series-csv`; the
  series entry's "Not done: the series in the settings CSV import and export"). Why: a shop moving
  from an ERP sets its rate card up from a spreadsheet, and its job numbering is part of that setup;
  the settings sheet and the workbook's "Shop settings" tab now carry "Work order prefix" and "Count
  work orders from", and read back unchanged. Labels a shop's own sheet uses read too ("WO prefix",
  "Next work order #", "Starting job number"); "Work order number" alone is left out with the two
  labels to use, since it could be one job's number. The start keeps its digits as written
  ("0001"), reads "'0001", "5,000" and "5000.0", and refuses anything else; "(none)" clears either.
  A spreadsheet app opening the CSV turns "0001" into 1, so a sheet whose start is the shop's count
  without its leading zeros keeps the shop's width and says so, rather than changing the series to
  1, 2, 3. Tests: `src/shared/settings-import.test.ts` ("work order series"). Not done: a preview
  of the next number beside the fields.

- Time clock per operation (2026-12-01, every plan, claim `op-time-clock`; migration 0060; the traveler
  QR codes' "Not done"; bets.md wedge "learning each shop's rates"). Why: the quote's cycle times are the
  estimator's guess, and nothing told the shop which guesses were wrong, so the next quote of a similar
  part repeated them. The traveler's QR code page now has a clock under "Mark done": "Start the clock on
  Op 20", then "Stop the clock" (running since 9:14, 42 min). Starting another operation, on this job or
  another, stops the one running, as a punch clock does, so a member has one clock at a time; two
  members can clock the same operation at once. The won quote gets a "Time on the floor" card: every
  operation with its quoted time (setup + cycle x parts started, the figure shop load books, from the
  traveler's quantity rule) beside the clocked time and the percent over or under, a total over the
  operations both quoted and clocked (so an unquoted or untimed one cannot skew it), clocks running
  over 12 hours flagged as probably left on, stretches on an operation the estimate no longer has set
  aside, and the list of stretches (who, when, how long) with Delete for corrections (estimators).
  `op_time_entries` (one row a stretch, `ended_at` null while running); `GET /quotes/:id/job/op-time`
  (any member), `POST` `{ lineId, op, action: "start" | "stop" }` and `DELETE .../op-time/:entryId`
  (estimators): 409 on a quote not won, a shipped job (a running clock can still be stopped) or a stop
  with no clock of the caller's running there; 400 past the part's operations, op 0, a fraction, an
  unknown action or an extra field; 403 viewers; 404 other shops; at most 2,000 stretches a job. Privacy
  policy 2026-12-01.1 names it; the site's job traveler and shop load pages say it. Arithmetic in
  `src/shared/op-time.ts` (percent as (actual - quoted) x 100 / quoted: 215 / 200 - 1 is 0.07499... in
  floating point and rounded a true 7.5% to 7). Tests: `src/shared/op-time.test.ts` (hand-worked
  minutes, percent, the running clock, orphans, the 12-hour flag), `test/worker/op-time.test.ts` (D1 round
  trip, quoted minutes after the quantity is saved, one clock per member across jobs, two members at
  once, delete, every refusal, roles, tenants). Not done: the clocked hours do not yet feed back into the
  rate card or the routing templates (the next quote of the same part: done 2026-12-01,
  `use-clocked-cycle-time`, above), and there is no clock on
  finishing steps or on the page without a scan.
- Shop load books only what is left of an operation under way (2026-12-01, every plan, claim
  `shop-load-clocked-remaining`; the time clock entry's "Not done: the shop load still counts an
  operation under way in full"). Why: a job four hours into an eight-hour mill op held the mill for
  all eight until someone marked the op done, so every lead time behind it came out a day long. Now
  an operation not marked done books its quoted minutes less the minutes clocked on it (running
  clocks to now, this shop's rows only, shipped jobs skipped). One clocked past its quote books
  nothing left and the job row says "N ops clocked past the quote, not marked done: check the
  floor", since the plan cannot know how long the machine stays on it; time on an op already marked
  done changes nothing. The job row also shows the hours taken off. Model in `src/shared/shop-load.ts`
  (`workLeft`), clocks summed in `services/quotes/shop-load.ts`; page text and the site's shop load
  module page say it. Tests: `src/shared/shop-load.test.ts` ("time clocked on operations under
  way": part-clocked, past the quote, done ops, odd figures, blank cycle, lead time moving up),
  `test/worker/op-time.test.ts` ("clocked time on the shop load": D1 round trip, another org's row
  ignored, op marked done). Not done: the finish date still assumes the remaining time starts at the
  start of today (a clock running now is not placed at its current hour).
- Next work order preview (2026-12-01, every plan, claim `work-order-preview`; the work order
  series entry's "Not done: a preview of the next number beside the fields"). Why: the hint named
  only the series' first number, so a shop moving over from an ERP learned what its next job would
  be called only after the first win. Under "Count work orders from" the rate card now says "Next
  won job: WO-0741", counted from the shop's own work orders under the prefix and start as typed,
  marked "(once saved)" until they are, and asked once typing pauses. A prefix or start the save
  would refuse shows the save's message instead. `GET /api/orgs/:orgId/settings/work-order-preview
  ?prefix=&start=` (any member; it reserves nothing, so a win in between moves it on by one).
  Tests: `test/worker/work-order.test.ts` ("previews the next number for a series as typed").

- Work order series (2026-12-01, every plan, claim `work-order-prefix`; the work order entry's first
  "Not done: a shop setting for the first number or a prefix"). Why: a shop moving over from an ERP or a
  whiteboard already numbers its jobs ("WO-4410", "26-117"), and typing each won job's number by hand
  was the only way to keep that series. The rate card's "Shop and pricing rules" gains "Work order
  prefix" and "Count work orders from" (`shop_settings.work_order_prefix`, `work_order_start`,
  migration 0058; admins only, like every setting). A won quote with no typed number now gets the
  prefix and one past the highest number the shop has with that prefix and only digits after it, or
  the number to count from when that is higher (a new year's series, or a jump past an old system's
  numbers); a start written with leading zeros sets the width (`0001`, then `0002`). Numbers with
  another prefix, or letters after it, do not move the count, so clearing the series goes back to the
  plain count where it left off. Unset, nothing changes (1001, then the next after the highest plain
  number). A prefix starts with a letter or digit and is at most 16 characters, so the longest number
  it can produce still fits the 32-character limit. Tests: `src/shared/work-order.test.ts` ("a shop's
  series"), `test/worker/work-order.test.ts` ("numbers from the shop's prefix and start"). jobshop-site's
  traveler page says so. Not done (both done since: the series in the settings CSV import and export, above, and
  the preview of the next number, "Next work order preview").

- Work order on the QuickBooks invoice (2026-11-30, every plan, claim `work-order-on-qbo-invoice`;
  the work order entry's "Not done"). Why: the job's number is on the traveler and the packing slip
  but the bill said only the PO and the quote, so the customer's receiving dock and accounts payable
  had nothing on the invoice to match to the slip that came with the parts. `invoiceMemo` now prints
  `Your PO 4500123. Work order 1042. Per our quote Q-1001 Rev 2.` (each part left out when blank),
  and the one helper feeds all four paths: the QuickBooks page's preview, the Online send's
  `CustomerMemo`, the Online import CSV's "Message on invoice" and the Desktop IIF memo. The invoice
  number stays `Q1001` (stable per quote, so a second send still finds the first invoice). Tests:
  `src/shared/qbo-invoice.test.ts` (with, without, spaces closed up), `test/worker/quickbooks.test.ts`
  (a won quote numbered 1001 shows it in the preview, the sent invoice, the CSV and the IIF).
  docs/QUICKBOOKS.md and jobshop-site's QuickBooks page say so.
- Work order numbers (2026-11-30, every plan, claim `work-order-number`; closes "a saved work order
  number" in the traveler QR entry's "Not done"). Why: the floor, the packing slip and the customer's
  phone call all name a job by one number, and a won quote had only its quote number. Recording a win
  (the Outcome card's new "Work order" field, or the customer accepting online) gives the quote a work
  order number: the one typed (the next in the shop's ERP or on its whiteboard; letters, digits and
  `. _ / # -` and spaces between them, up to 32), else the next after the shop's highest all-digit
  number, from 1001, leading zeros kept (`0099` then `0100`); a number with letters does not move the
  count (`src/shared/work-order.ts`, `src/worker/services/quotes/work-order.ts`). It stays with the
  quote when the outcome is corrected to lost, so a number printed on a traveler is never given to
  another job; a typed number another job has is refused with that job's quote named, before anything
  is saved. Migration 0056 (`quotes.work_order_number`, unique per org; two wins at once that pick the
  same number retry on the index). Printed on the traveler and the packing slip ("Work order: ..."),
  leads the job's label on shop load ("WO 1042 · Q-1007"), the operation page a traveler's QR code
  opens, and the quote log's won badge. A customer's acceptance that fails to number is logged and
  never fails the answer (the shop's next "Won" numbers it). Tests: `src/shared/work-order.test.ts`,
  `test/worker/work-order.test.ts` (order from 1001, corrections, typed and counted on, clash, bad
  input, two shops apart, online acceptance, traveler, slip, shop load). jobshop-site's traveler page
  no longer lists it as missing. Not done: a shop setting for the first number or a prefix (a typed
  number does it today) (the work order on the QuickBooks invoice: done, `work-order-on-qbo-invoice`, above).
- Traveler QR codes (2026-11-30, every plan, claim `won-quote-job-traveler-op-qr`; bets.md growth
  path "won quote to job traveler"). Why: "Operations done on a job" (below) only helps if someone
  records it, and the person initialling Op 20 on the floor is not at the office PC. The traveler now
  prints a QR code beside each machining operation (`?qr=0`, or untick "QR code per operation" on
  the card, leaves them out). A phone's camera opens
  `/app/:orgId/quotes/:quoteId/op/:lineId/:n`: the part, the operation, every op with a tick for
  those done, and one button, "Mark done through Op 20" (or "Undo: back to through Op 10", or "Set
  back to ..." when a later op was already recorded). Signed out, the phone goes to sign in and
  comes back to the same page (the org layout now passes `next`, and waits for the refetched
  session instead of bouncing back to sign in, a bug any deep link had). It saves through the new
  `PUT /quotes/:id/job/ops-done` `{ lineId, opsDone }` (estimators), which changes that part's count
  only, so a scan never overwrites the due date, quantities or another part edited in the office
  meanwhile; same refusals as `PUT /job` (409 not won, 400 past the part's operations, a fraction, a
  line not on the quote or an extra field, 403 viewers, 404 other shops). The QR encoder is our own,
  with no dependency (`src/shared/qr.ts`, byte mode, versions 1 to 10, levels L/M/Q/H): it matched
  the Python `qrcode` library module for module on 18 inputs across every version and level, and
  zxing-cpp decoded each; `qr.test.ts` keeps two of those matrices (version 1, and version 8 with
  version bits). A production link is about 130 bytes, a version 8 code at level M, printed at 1.1 pt
  a module (54 pt, 19 mm square); every code on a rendered nine-operation traveler decoded to its
  own operation at 100, 150 and 300 dpi. Tests: `src/worker/services/quotes/traveler.test.ts` (the
  link, `qr`), `test/worker/traveler.test.ts` (a code per machining op, none for finishing; `qr=0`),
  `test/worker/shop-load.test.ts` (the one-part save keeps the rest of the job; refusals, roles),
  `test/e2e/29-traveler-op-qr.spec.ts` (an iPhone-sized browser signed out opens the link, signs in,
  lands on the page, marks Op 20; the quote's Job card and shop load show 2 of 3). Not done: parts
  finished within an operation, a time clock per operation (a saved work order number: done, `work-order-number`, above).
- Sample quote in the browser, and its lead time (2026-11-30, every plan, `sample-quote-e2e`): the
  sample routings' "Not done". `test/e2e/28-sample-quote.spec.ts` signs a new shop up, opens the
  sample RFQ, adds the sample rate card from its banner, confirms both parts and quotes them, and
  checks both lines priced with nothing typed: the bracket's qty-10 material, setup, run and finish
  ($26.81, $150.00, $183.33, $150.00) and the spacer's setup, run and finish ($67.50, $562.50,
  $250.00), all worked by hand from `src/shared/sample-rate-card.ts` in the spec. Fix found on the
  way: the sample quote's "Lead time from shop load" said "can't plan: set its hours per day" on every
  break, because the sample machines had no hours a day. Adding the sample rate card now gives each
  sample machine one 8-hour shift (`SAMPLE_MACHINE_HOURS_PER_DAY`, a `machine_capacity` row; made up
  like the rates, changed on the shop load page), so the sample quote shows working days (worker
  `test/worker/sample-rate-card.test.ts` checks [1, 2, 3] and [1] days, worked by hand).

- Sample routings (2026-11-30, every plan, `sample-cycle-times`): the sample rate card's "Not done"
  below. A quote made from the sample RFQ now starts each line with a made-up blank and operations
  with setup and cycle times (`SAMPLE_ROUTINGS`, `sampleLineDefaults` in
  `src/shared/sample-rate-card.ts`): the bracket a 4 x 2.5 x 0.5 in plate blank and two mill
  setups (60 min + 8 min/part, 30 min + 3 min/part), the spacer a 0.75 in bar blank 0.625 in long
  and one lathe operation (45 min + 1.5 min/part). Each operation's label ends "(sample time)"; the
  times are plausible round numbers, not a time study, and the sample banner says so. Machines are
  the shop's active ones of the right kind, a sample row first; a kind the shop lacks is left out,
  and a blank or operations the line already has (CAD, a won repeat part) are kept. Only a quote
  from the sample RFQ gets them (a real RFQ with the same part number does not), and such a quote
  is already refused for email and QuickBooks. Tests: `src/shared/sample-rate-card.test.ts` (every
  sample part prices on the sample card with nothing typed; machine choice) and
  `test/worker/sample-rate-card.test.ts` (the quote from the sample RFQ has no issues and a headline
  total; a real RFQ gets none). Why: with the sample card a visitor still had to invent a blank size
  and cycle times before seeing any price, the step most likely to lose a shop trying the app.
  Not done: an e2e step creating the sample quote in the browser (done: `sample-quote-e2e`, above).

- Sample rate card (2026-11-30, every plan, `sample-rate-card`): the second half of onboarding for a
  shop with nothing set up. A rate card with no active machine and no active material offers admins "Add
  the sample rate card": a 3-axis mill and a CNC lathe, 6061-T6 aluminum plate and 303 stainless bar
  (per pound, with the alloys' nominal densities), clear anodize Type II and passivation as outside
  services: exactly what the sample RFQ asks for (`src/shared/sample-rate-card.ts`). The rates and
  prices are made up (round numbers, said on the page as "not a market price"); every such row carries a
  "sample rate" badge, the rate card shows "N rows carry a sample rate" with "Retire the sample rows", and
  a draft quote line priced with one says so beside the price notes until the shop sets its own rate and
  re-prices (`sampleRateNote`). Any edit to a row, an import over it, or confirming its price with the
  supplier makes it the shop's own and clears the flag; retiring keeps it. Refused (409) once the shop
  has any machine or material of its own, so it never mixes into a real card. Adding it re-matches the
  sample RFQ's unconfirmed parts that an empty card left without a material or finish (real RFQs are
  untouched), and the sample RFQ's banner links to it while the card has no materials. Columns
  `machines/materials/finishing_ops.is_sample` (migration 0054); routes `POST /rate-card/sample` and
  `DELETE /rate-card/sample` (admins); tests `src/shared/sample-rate-card.test.ts` (the sample RFQ's
  parts each match a sample material and finish; the note), `test/worker/sample-rate-card.test.ts`
  (once only, refused on a real card, re-match, edit and confirm clear the flag, retire takes only the
  rest, roles, tenancy) and e2e `test/e2e/27-sample-rate-card.spec.ts`. Why: the sample RFQ opened on
  an empty card left both parts waiting for materials, so a visitor still could not see a priced quote
  without typing a rate card first. The getting-started checklist (landed the same day) does not
  count rows still on a sample rate toward "Set up your rate card" (`services/getting-started.ts`). Cycle
  times for the sample's parts: done the same day (sample routings, above).
- One-click stop link in the getting-started reminders (2026-11-30, every plan,
  `reminder-email-stop-link`): each reminder carries the owner's own signed link, in the text (the
  `/unsubscribe` page, a button, no sign-in) and as RFC 8058 `List-Unsubscribe` and
  `List-Unsubscribe-Post` headers, so a mail app's Unsubscribe button turns it off. HMAC under
  AUTH_SECRET, ported from PayApps (`src/worker/lib/unsubscribe-token.ts`,
  `src/worker/routes/unsubscribe.ts`, `src/client/routes/unsubscribe.tsx`); it sets the same switch
  as the quote log's. Why: Gmail and Yahoo's bulk-sender rules ask for one-click unsubscribe, a
  reminder whose only off switch needs a sign-in is the kind of mail people mark as spam, and spam
  reports cost the account mail (verify, reset, quotes) its deliverability. docs/EMAIL.md.
- Getting-started reminder emails (2026-11-30, every plan, `getting-started-reminder-email`): the
  two emails PayApps sends, in this app's plain-text style, from the daily cron. A shop 3 to 30 days
  old with no real RFQ gets "Bring your first RFQ" once (paste it or forward it to the RFQ address,
  the rate card's missing rows first, the sample RFQ); a shop 5 to 60 days old with an RFQ in and no
  quote sent gets the next checklist step with its link once. Owners only, on by default, a switch
  at the foot of the quote log while the checklist is open. Each claimed in `onboarding_emails`
  before the send (migration 0055), so never twice. Rules and wording: docs/EMAIL.md,
  "Getting-started reminders"; `src/shared/onboarding-email.ts`,
  `src/worker/services/onboarding-reminders.ts`; tests beside them and
  `test/worker/onboarding-reminders.test.ts`. The one-click stop link: done the same day
  (`reminder-email-stop-link`, below). Not done: which step shops stall on, once sign-ups are
  counted.
- Getting-started checklist (2026-11-30, every plan, `getting-started-checklist`): the quote log, the
  page a shop opens on, now starts with "Getting started": set up the rate card (a machine and a
  material; finishes can wait), bring in a real RFQ, price it into a quote, send it (the four
  required steps, "N of 4 done"), then mark it won or lost, invite the estimator or shop lead and
  connect QuickBooks (optional; the QuickBooks step is left out where the server has no Intuit
  keys). Each step is computed on read from the shop's own rows, so nothing can be ticked by hand,
  and the sample RFQ and any quote made from it never count (the RFQ step says so). The next
  required step carries "Do this next", linked to the page where it is done (the newest unquoted
  RFQ, the oldest draft quote, a quote waiting on the customer); the card disappears once the four
  are done, and "Hide" puts it away in this browser. `GET /api/orgs/:orgId/getting-started` (any
  member; bounded queries, no per-id IN list); `src/shared/getting-started.ts`,
  `src/worker/services/getting-started.ts`, `src/client/components/getting-started.tsx`; tests
  `src/shared/getting-started.test.ts`, `test/worker/getting-started.test.ts` (sample excluded, a
  hand quote counts, tenancy, a viewer reads it) and e2e `test/e2e/26-getting-started.spec.ts`. Why:
  the sample RFQ (above) let a new shop look around, but nothing told it what to do after that, and
  a quote priced from an empty rate card has nothing to price with. Same shape as PayApps' checklist
  (2026-11-25). The getting-started reminder emails PayApps sends landed the same day (above). (The sample rate card landed the same day, above.)
- Sample RFQ (2026-11-30, every plan, `sample-rfq`): onboarding for a shop with nothing to quote yet. An
  empty RFQ list offers "Try a sample RFQ" (estimators and up): an invented customer (Sample Fluid Power
  Co., `sam.rivera@example.com`, a reserved domain) asking for two parts with quantity breaks, material,
  finish, tolerance and a need-by date three weeks after the shop's today, written in the labelled form the
  rule reader reads (`src/shared/sample-rfq.ts`). It opens already read into parts and matched to the
  shop's rate card where it can; it is always read by rules, so it costs no model call and none of the
  plan's RFQs, even where AI reading is on. Its page carries a banner (what it is, what to try) and
  "Remove the sample RFQ", which deletes it with every quote made from it and, when no quote is left,
  sets quote numbering back to 1001 so the first real quote is Q-1001. A quote made from it is refused for
  the quote email, the follow-up email and the QuickBooks invoice (409, `assertNotSampleQuote`), so an
  invented customer never reaches a mailbox or the shop's books; the PDF downloads as usual. One per shop
  (asking again opens it); only a sample can be removed. `rfqs.is_sample` (migration 0053); routes
  `POST /rfqs/sample`, `DELETE /rfqs/:id`; tests `src/shared/sample-rfq.test.ts` (the rule reader reads
  every field, nothing dropped by verification) and `test/worker/sample-rfq.test.ts` (no model call or
  allowance, one per shop, roles, tenancy, email and QuickBooks refused, removal and numbering) and e2e
  `test/e2e/25-sample-rfq.spec.ts`. Also fixed: a part read by rules (every read on the hosted app, where
  AI is off) was badged "AI-extracted"; it now says "Read by rules". Why:
  PayApps has had a sample job since 2026-11-25; Job Shop Quote opened on an empty list and an empty rate
  card, so a visitor from the guides had nothing to see until they pasted a real customer's email. Not
  done: nothing left from this list; the getting-started checklist and the sample rate card both landed the
  same day (above).
- Sign-up spellings (2026-11-30, signup-aliases): `/signup` showed "Page not found." (Cloudflare's RUM
  logged a visitor there on 2026-11-28) and `/?signup` (PayApps' spelling) opened Sign in; both now open
  `/sign-up`, keeping `from=` (`src/client/lib/signup-entry.ts`, applied by `src/client/entry.ts` before
  the router reads the address; `?signup=0` is left alone). Checked in a browser on the built client.

- Vendor and supplier code columns in the rate-card spreadsheet (2026-11-29, `rate-card-vendor-columns`):
  the finishing import reads a "Vendor" (or "Supplier", "Supplier name", "Outside vendor name") column
  as the outside service's vendor and a "Supplier code" ("Approval code", "Special process supplier
  code", "Vendor #") column as the customer's approval code, so both reach the first article's Form 2
  without retyping. Before, a "Vendor" header was read as the yes/no outside-service flag and a column of
  vendor names failed every row; a yes/no cell in it is still read that way. A row with a vendor and no
  outside-service mark is saved as an outside service (said in the preview); a row the sheet marks
  in-house drops its vendor and code, as the editor does; the server re-plans the rows with the same
  rules. A "CAGE code" column is left out with the reason (it names the vendor, not the customer's
  approval). The CSV export, blank template and workbook carry both columns, the workbook as text so
  a code like "0042" keeps its zero. `src/shared/rate-card-import.ts`, tests beside it and in
  `test/worker/rate-card-import.test.ts`.

- Minimum charge guide (2026-11-28, `minimum-order-charge-guide`): https://marisstella.app/jobshop/machine-shop-minimum-charge,
  a made-up spacer anodized and bare at 1 to 100 parts, which of the three minimums (material minimum,
  vendor lot charge, line minimum) sets each price and where each lets go, and a line minimum worked out
  from per-order office time ($225.23 floor → the CNC guide's $250). Checked to the cent against the engine
  by `test/unit/site-minimum-charge-example.test.ts`. The app's minimum is per line; an order-level
  minimum would be new work if shops ask.
- Rush job pricing guide (2026-11-28, `rush-job-expedite-pricing`): https://marisstella.app/jobshop/how-to-price-a-rush-job,
  the CNC guide's bracket quoted normal and rush (overtime rate as a second machine, the bumped job as a
  setup-only operation, an expedited finishing op, same-day delivery as an extra), checked to the cent by
  `test/unit/site-rush-example.test.ts`. There is no rush switch in the app; if shops ask for one, it would
  be a revision that applies these lines.
- RFQ review checklist (2026-11-28, `rfq-review-checklist`): https://marisstella.app/jobshop/rfq-review-checklist,
  21 checks before pricing an RFQ with a free CSV (`apps/jobshop-site/src/site/rfq-checklist.ts`), each
  check's "in the app" line taken from this Done list. When a check gains app support (AI reading, inbound
  email, certs or first-article flags on a quote line), add its `inApp` there and re-export the site.
- Sign-ups by source (2026-11-28, `signup-source`): the `from=` that the marketing site (now tagged
  `jobshop-site/<page>` on every Start free link), the machine-shop guides and the catalogue's products and
  manufacturing pages put on `/sign-up` is kept in the browser until sign-in (not under Do Not Track or GPC),
  posted once, and stored once per account within 14 days (`signup_source`, migration 0043; Privacy Policy
  2026-11-28.2). `GET /api/admin/metrics` gains `sources` rows: sign-ups, verified, with a shop, sent a quote,
  paying, per page. Port of payapps PR #19695 and seller-books PR #19949. Next, once rows exist: put effort
  behind the pages whose shops send quotes, not the ones that bring sign-ups only.
- Module landing pages, part 2 (2026-11-28, `jobshop-module-pages-part-2`): two more built modules get a
  page on https://marisstella.app/jobshop/: `/drawing-tolerance-check` (Tolerance check, parts 1 and 2:
  the band, the zone, ISO 2768 and ISO 286 read, never a price change) and `/machine-shop-rate-spreadsheet`
  (rate-card import, cut chart, removal rates and drill feeds from a sheet, the whole card as one
  workbook), 15 in all, in the sitemap, llms.txt and how-it-works; `test/unit/modules.test.ts` holds each
  to its Done entries here.
- Module landing pages (2026-11-28, `jobshop-site-module-pages`): https://marisstella.app/jobshop/ has a page
  per built module (CNC quoting, sheet metal from the DXF, STEP files, repeat parts and routings, material
  prices, online acceptance, follow-up, win/loss, job travelers, shop load and lead time), each saying what
  it does today and what it does not do yet, linked from how-it-works, in the sitemap and llms.txt
  (`apps/jobshop-site/src/site/module-data.ts`). When AI reading, inbound email or QuickBooks is switched
  on, give it a page there too. Next: a still per module from `pnpm stills` where none fits yet.
- Marketing site served (2026-11-27, `jobshop-site-served`): `apps/jobshop-site` opened (launch switch
  `LAUNCH` in its `src/site/config.ts`: Start free / Sign in to `https://jobshop-quote.marisstella.app`,
  early-access list retired, AI reading and inbound email labelled "not switched on yet", paid plans
  "not on sale yet"), renamed from the placeholder "RFQ Desk" to this app's name, and served at
  `https://marisstella.app/jobshop/` from its committed `catalogue-export/`
  (`platform/pages/jobshop-site.mjs`). The manufacturing industry page and the products page now list
  Job Shop Quote as open with a Start free link. When the owner sets `JOBSHOP_ANTHROPIC_API_KEY`, flip
  `LAUNCH.aiReading` and run `pnpm export:catalogue` there.

- Shops, members, roles (owner/admin/estimator/viewer), invitation links.
- Rate card: machines (hourly + optional setup rate, default setup, measured removal rate),
  materials ($/lb with density and scrap, or $/stock piece; minimum charge), finishing/outside
  services (per part + lot minimum), markups (labor / material / outside), line minimum, quote
  defaults (quantity breaks, validity, lead time, terms).
- RFQ intake: pasted email + uploaded PDF drawings/images/text (Workers AI text extraction) + CAD
  files stored for geometry.
- LLM extraction (`rfq.extract`) with verbatim-quote verification; editable part form with sources;
  confirmation gate; rate-card material/finish suggestions.
- Deterministic costing engine with quantity breaks, blocking issues instead of guesses, rate
  snapshots, live preview.
- Quote PDF (own writer), send freezes the quote and stores the exact PDF + SHA-256, won/lost/expired
  log with PO number and win rate.
- Cover note: LLM explains customer-safe facts only; number-grounding check with template fallback.
- Rule reader (2026-11-27, `rfq-rule-reader`): with no Anthropic key (the hosted app today) "Extract"
  no longer answers 503. `src/shared/rule-reader.ts` reads labelled lines (Part number / P/N / DWG NO,
  Rev, Description, Qty, Material, Finish, Tolerances, due dates with a year), tables with a header row
  (tab-separated from Excel, Markdown pipe tables, space-aligned columns only when every cell is
  there) and lines like "25 pcs of BRK-1001 Rev B"; a drawing fills the blanks of the part whose
  number it carries, and a material stated above the list applies to every part (never one part's to
  the next). Its answer goes through the same `verifyExtraction`, with each RFQ line as the quote;
  the read is labelled (first warning, `RULES_NOTE`; the button reads "Extract (rules)";
  `/api/health` and the RFQ answer `rfqReader`), uses none of the plan's RFQ allowance and calls no
  model. Next, if shops send RFQs it misses: their layouts as fixtures.
- Slash quantity breaks (2026-11-28, `qty-slash-breaks`): "Qty: 10/25/50", "100/250/500 pcs" and
  "1,000/2,500" read as three quantities, in labelled lines and table cells, for the rule reader and for
  the AI's answer alike (`integersIn` in `src/shared/extraction.ts`; before, the verifier saw one token
  and dropped them). Only a rising, stand-alone run counts: m/d/yyyy dates, m/d/yy with a 2020-2040
  year ("1/15/26", and so "10/20/30" too: left blank for the estimator), a run right after "due", "by",
  "on" or "ship", inch fractions ("1/2", "3/16") and part numbers ("12345/500-A") add nothing.
- Rule reader, list lines (2026-11-28, `rule-reader-list-lines`): six RFQ layouts a buyer commonly
  sends were run through the rule reader, and four came out wrong. Fixed: a numbered or bulleted list
  with one part per line ("1) 4410-0021 Rev C - Mounting bracket, Qty 50 / 100 / 250") read no part
  at all and now reads number, revision, quantities and the description as written, with a
  "Finish:" or "Need by" line back at the margin applied to every item (an indented line stays with
  its item); "- PN 30311 rev B, qty 12" (no colon after the label) read nothing; a purchasing export's
  bare "Item" column and its "Req Date" header were not recognised ("Item" counts as the part only
  when no column names it); and "50 pcs of A-1001 and 100 pcs of A-1002" lost the second part and
  priced the first at both counts, now one part each with its own count. A count ("- 1000 pcs per
  year"), a date or a note ("1) M6x1.0 tapped holes, qty 4") in a list is not taken for a part;
  unlabelled material in a list line is left for the estimator, as before. `RULES_NOTE` names the
  list lines. Tests: `src/shared/rule-reader.test.ts` (+6).
- Offline demo (`pnpm demo`), unit + worker tests incl. cross-tenant isolation.
- AI cost guards (2026-11-25): per-shop monthly LLM spend cap and global daily kill switch
  (`BudgetedLlm` + `services/guards/llm-budget`, copied from grants), 30/min per-user limit on AI
  routes and 20/min per-shop limit on uploads (Workers Rate Limiting). Next on this: the billing
  plan now sets the per-shop cap (`orgCapMicros` hook, docs/BILLING.md).

- Email verification + password reset (2026-11-25, ported from apps/payapps): `ports/email.ts`
  (Cloudflare Email Service binding, fake, log-only), confirm/reset/"already have an account" mail
  with per-user throttles, durable per-IP and per-account auth rate limits in D1, `/verify-email`,
  `/forgot-password` and `/reset-password` pages, invitations need a confirmed address,
  `/api/health` reports `email`. `docs/EMAIL.md`. Real mail turns on with the deploy (item 3).

- Billing (2026-11-25, ported from apps/payapps on packages/billing; docs/BILLING.md): Early access
  (free, 40 RFQs a month, 3 users), Shop ($199, 125 RFQs, 3 users) and Shop Plus ($399, 300 RFQs, 10
  users), the same numbers as the pricing page (a test keeps them equal). An RFQ counts once, on the
  AI's first read, claimed atomically and given back if the read fails; seats count members plus open
  invitations; the plan sets the shop's monthly AI ceiling through `orgCapMicros`. Paddle checkout and
  portal (dark until the owner sets the secrets), signed webhook with the payapps protections, a
  Billing page, and `billing/paddle-catalog.json` generated from the plans.

- Repeat parts, part 1 (2026-11-25): each quote line shows "Quoted before: N earlier quotes of
  <part number>" (same shop, any status, matched by case and spacing, newest first, at most 10) with
  the quote number, customer, date, status, PO or loss reason, revision (flagged when it differs),
  unit price at each break, material and operations as quoted (retired machines flagged). "Use these
  inputs" copies that line's cost inputs onto a draft line, keeps its quantities and re-prices from
  today's rate card. `GET .../lines/:lineId/history`, `POST .../lines/:lineId/copy-from`.

- Repeat parts, part 2 (2026-11-25): the RFQ review screen shows each part's earlier quotes
  ("Quoted before: N, M won") before a quote exists (`GET /rfqs/:id/part-history`, viewers too). A
  shop setting, "Pre-fill repeat parts" (off by default, admins only), starts each new quote line
  whose part number and revision match a won quote from the last won one's inputs (newest decision
  first; both revisions blank counts as a match, one blank does not), with the RFQ's quantities,
  priced from today's rate card. The line says "Pre-filled from Q-1001 for <customer>, won <day>"
  and a revision of the quote keeps that label (`quote_lines.prefilled_from`, migration 0014).

- Repeat parts, part 3 (2026-11-25): with "Pre-fill repeat parts" on, a line added by hand gets
  the same pre-fill once it has a part number: "Add line" then typing a part number the shop has
  won before (same revision rule as part 2) brings the last won line's inputs onto the line, keeps
  its quantities and prices it from today's rate card, with the same "Pre-filled from" label. Only
  a line with no cost inputs yet (no material, operations, finishing or extras, customer-supplied
  unticked) is filled, only when the save changes its part number, and only once, so typed work
  is never replaced and a line cleared on purpose stays blank. A line posted through the API with
  its part number gets it too (`shouldPrefillOnSave`, `hasNoCostInputs`; no migration).

- Repeat parts, part 4 (2026-11-25): a "Pre-filled from" label is dropped when the line's part
  number or revision changes (compared as for pre-filling) or when "Use these inputs" copies a
  different line, so a line never names a won quote it no longer comes from; its inputs stay
  (`prefillLabelStale`). A line whose part was won before only at another revision shows "Won
  before at Rev A, not Rev B: Q-1001 for <customer>, PO ...  Compare the drawings before reusing
  its inputs", with that quote's RFQ files ("Then: ...") and this quote's RFQ ("Now: ...") a click
  away (`wonAtOtherRevision`; the part history now carries each earlier quote's `rfqId` and
  `rfqFiles`, the shop's own rows only; no migration).

- Quote revisions + expiry job (2026-11-25): Revise on a sent, lost or expired quote starts "Q-1001
  Rev 2" (same number, lines and prices copied exactly, rate snapshot kept; Re-price for today's
  card); sending it marks Rev 1 `superseded` in the same batch (no outcome on it, counted once in the
  log); won quotes are not revised; the PDF says "Replaces Q-1001" and downloads as `Q-1001-R2.pdf`.
  A daily cron expires sent quotes the day after valid-until. `POST /quotes/:id/revise`.
- Quotes about to expire, by email (2026-11-25, quote revisions part 4): right after the daily
  expiry run, each estimator gets one email listing their own sent quotes valid until today or
  tomorrow (label, customer and contact, smallest-quantity total, date, a link to each), so they
  can follow up or press Revise before the quote lapses. Only the quote's author, while still a
  member, with a confirmed address; on by default, each member turns it off for themselves under
  the quote log (`GET|PUT /notifications/quote-expiry`, `member_notifications.quote_expiry`). A
  quote is claimed in one UPDATE (`quotes.expiry_reminded_at`) before the send, so a second run
  never mails it again; drafts, won, lost and superseded quotes get none. Migration 0011,
  `services/quotes/expiry-reminders.ts` (docs/EMAIL.md, "Quotes about to expire").
- Changes on the customer PDF + compare with any revision (2026-11-25, quote revisions part 3): a
  revision's "What changed" card has a "Print 'Changes from Q-1001' on the customer PDF" checkbox
  (per quote, off by default, drafts only; `quotes.show_changes_on_pdf`, migration 0008) and
  previews the exact lines. The PDF section is customer-safe by construction
  (`src/shared/quote-change-summary.ts`): it reads only what the PDF already prints (part number,
  part revision, description, quantity breaks with unit prices, lead time), so operations,
  machines, minutes, material, blank, finishing and extras never reach the customer; it always
  compares with the revision the PDF says it replaces, and prints nothing when nothing visible
  changed. The sent PDF stores the section with the rest. A "Compare with" picker appears once a
  quote has two or more earlier revisions (`GET /quotes/:id/revisions`, oldest first, shop-scoped).
  Tests: `src/shared/quote-change-summary.test.ts`, `test/worker/quote-changes.test.ts`.
- What changed from the last revision (2026-11-25): a revision's quote page opens with "What changed
  from Q-1001": the unit price at every quantity break side by side (new, dropped and changed breaks,
  the difference in dollars and percent), then per line the operations (by machine and label, setup
  and cycle minutes), material, blank, part revision, finishing and extras that differ, lines added
  or dropped, and changes to the customer and terms. Prices are the ones each revision stored, never
  recomputed; a line that no longer prices says "not priced". Refreshes as the draft is edited.
  `GET /quotes/:id/changes[?from=]` (any earlier revision of the same number); pure diff in
  `src/shared/quote-diff.ts`. Fixed with it: a line PATCH that sent only `inputs` cleared the
  part revision and description (zod 4 applied the create schema's defaults through `.partial()`).

- Email the quote (2026-11-25): on a sent quote, "Email to customer" sends the exact PDF frozen at
  Mark sent (checked against its SHA-256 first) with the estimator's message (the cover note to
  start), From "<shop> via Job Shop Quote", Reply-To the estimator's confirmed address, to 1-5
  addresses. Each attempt is a `quote_emails` row (to, by, PDF hash, sent/failed, provider id, error
  with addresses removed) listed on the quote; 30 a shop an hour and 5 a quote a day. HTML body is
  the message escaped, never markup. `POST /quotes/:id/email`, `GET /quotes/:id/emails`,
  `src/shared/quote-email.ts`, `services/quotes/email.ts`, docs/EMAIL.md.
- Email the quote, part 2: signature and the estimator's copy (2026-11-25): an admin sets the
  shop's email signature on the rate card (plain text, 1,000 characters); it goes under the
  estimator's message on every quote email, escaped in the HTML, and the form shows it as it will be
  sent. "Send me a copy" (on by default) sends the estimator a second message at their own confirmed
  address with the same PDF and a first line naming who the original went to: a separate message
  rather than a Cc, so the customer sees no second address and a failed copy cannot fail the send.
  The copy goes only after the customer's send succeeds and is recorded on the row
  (`quote_emails.sender_copy`: sent or failed), shown in the email history. Migration 0013.
- Email the quote, part 3: threaded into the customer's RFQ email (2026-11-25): a quote made from
  an RFQ that came in by email, sent back to the address that emailed it, goes as a reply to that
  message (`In-Reply-To`/`References` from the stored Message-ID, subject `Re: <their subject>`),
  so it lands in the customer's own thread instead of as a new, unknown email. Forwarded-in and
  pasted RFQs, and Message-IDs that are not one plain `<left@right>`, are not threaded; neither is
  the estimator's copy. If the provider refuses the headers, the message goes once more without
  them (a refused header fails before sending). The form says when a send will thread.
  `quoteEmailThread` in `src/shared/quote-email.ts`, `services/quotes/email.ts`, docs/EMAIL.md.
  No migration.
- Quote revisions, part 4: "Changes from" in the email body (2026-11-25): when a sent revision's
  PDF prints the "Changes from Q-1001" section, the quote email repeats the same customer-safe lines
  under the estimator's message (escaped in the HTML, at most 20 lines, the rest pointed to the
  PDF), and the email form shows them before sending. Both revisions are frozen once sent, so the
  lines are the ones the attached PDF carries; a revision sent without the toggle, or with nothing
  the customer can see changed, gets no section. No migration.
- Billing, part 2: the 10-page rule (2026-11-25): an RFQ counts once per 10 drawing pages, at
  least once, as the pricing page says. PDF pages are read from the file's page tree at upload (raw
  and compressed object streams, `src/shared/pdf-pages.ts`; unreadable counts as one), images count
  one, email text and CAD none. Claims are rows in `rfq_counts` (migration 0005), so drawings added
  after a read count only past each 10 pages, in the month read; the RFQ page shows pages per PDF and
  what the next read counts; a package bigger than what is left gets a 402 naming both numbers.
- Billing, part 3: allowance emails (2026-11-25): owners and admins get one email when an AI read
  brings the month's RFQs to 80% of the plan's allowance and one at 100%, deduplicated per shop,
  month and threshold by an `allowance_notices` row inserted before the send (migration 0012). The
  next plan's allowance and price are named only while checkout is on; dark, it says paid plans are
  not on sale yet. docs/BILLING.md, "Allowance emails".
- Quote follow-up (2026-11-26, bets.md growth path "quote follow-up and win rates"): sending a quote
  sets its first follow-up day, the shop's today plus "First follow-up, days after sending" (a
  weekend day moves to the Monday, added 2026-11-26) (3 by
  default, 0 off, admins set it on the quote log; `shop_settings.follow_up_days`). The quote log
  opens with a "Follow up" card: the shop's sent quotes whose day has come, longest overdue first,
  with contact, total, sent day, valid-until, estimator, the last note and how many were logged,
  and "Show N coming up in the next 7 days". "Log follow-up" (there and on the quote page's
  Follow-up card) takes what happened and the next day: in 1, 2, 3, 7 or 14 days, a date up to 180
  days out, or "No more follow-ups"; a note alone is refused only if the day stays the same. The
  quote page keeps the log (who, day, note, next). Each morning, after the expiry emails, each
  estimator gets one email listing their own quotes due that day, once per day set
  (`follow_up_reminded_for`), skipping quotes the expiry email already names; off per member on
  the quote log. Won, lost, expired and superseded quotes are never due. Migration 0035
  (`quote_follow_ups`, `quotes.follow_up_on`); `src/shared/follow-up.ts`,
  `services/quotes/follow-ups.ts`, docs/EMAIL.md "Quotes due for a follow-up"; unit, worker
  (tenancy, roles, once-per-day mail) and e2e (`test/e2e/12-quote-follow-up.spec.ts`) tests.
- Quote follow-up, part 2 (2026-11-28, every plan, quote-follow-up-email): "Email a follow-up…" on
  a sent quote's Follow-up card opens a form drafted from the quote (to: the last email's
  recipients, else the customer email; a message naming the contact, the quote and the day it was
  sent, "checking in again" after the first). The estimator edits it, ticks the PDF again (on by
  default) and a copy to themselves, adds an optional shop note and picks the next follow-up day;
  Send mails it as a reply to the last email sent for the quote (`Re: <subject>`, References: the
  RFQ thread when it goes back to the RFQ's sender, then each sent email's provider Message-ID,
  shared/quote-email.ts `followUpThread`) and logs "Emailed a follow-up to ..." with that day, so
  the due list moves on. Same sender rules and shared limits as the quote email; a failed send logs
  nothing. `quote_emails.kind` (migration 0044) marks follow-ups, shown as "Follow-up ·" in the
  quote's email history. `GET|POST /quotes/:id/follow-up-email`; docs/EMAIL.md, "Follow-up emails
  to the customer"; tests: `src/shared/follow-up-email.test.ts`,
  `test/worker/follow-up-email.test.ts`, e2e `12-quote-follow-up.spec.ts` (second test).
- Material price lists, part 1: price dates and history (2026-11-27, bets.md growth path "material
  price lists"): each material row carries the day its price was last set (`materials.price_set_at`;
  only a change to the price it charges by, $/lb or $/stock piece, or a change of basis moves it,
  never a name, density, scrap or sheet-size edit) and a price history (`material_price_changes`:
  added, edited, imported, who, when; written in the same D1 batch as the row, so an import stays
  all or nothing). Migration 0036 dates existing rows by their last edit and gives each one
  "baseline" history row (the price on the card when history began), so no earlier price is
  invented. The rate card's Materials table shows "Price set N days ago" (amber past the limit),
  a History panel per row ("$4.25/lb, up 6.3% from $4.00/lb (imported by Pat)") and a "New price"
  button for the supplier's latest quote (a material's price could only change by import before).
  Shop settings take "Material price limit (days)", 90 by default, blank off
  (`shop_settings.material_price_max_age_days`). A draft quote line on a material past the limit
  says so with the shop's own date, and a line priced before the card's price changed says what it
  was priced at and what the card has now, so the estimator presses Re-price; nothing re-prices on
  its own and sent quotes keep their price. `GET /rate-card/materials/:id/prices` (any member,
  newest first, 50 rows). `src/shared/material-price.ts`; unit and worker
  (`test/worker/material-prices.test.ts`: edits, imports, limit, roles, cross-tenant) tests.
- Material price lists, part 1b: "Still good" and the phone-width fix (2026-11-27). A material past
  the limit has a "Still good" button (and the amber note "All N still good" for several): the
  admin checked the supplier and the price stands, so the row is dated now with its price unchanged
  and a "confirmed still good" history row, all in one D1 batch (`confirmMaterialPrices`, `POST
  /rate-card/materials/confirm-prices`, admins; a retired material is a 400 and another shop's a
  404, nothing saved). Before, the only way to clear the warning was to re-type the same price,
  which the history then could not tell from a real change. The price-date column and the row
  buttons had widened the Materials table to 526 px, so the rate card scrolled sideways on a 390 px
  phone (`test/e2e/03-phone-width.spec.ts` failed on main); the table now scrolls in its own box like
  the other rate-card tables, and the buttons wrap. Worker tests in
  `test/worker/material-prices.test.ts` ("Still good").
- Material price lists, part 2a: "quotes this changes" (2026-11-27). When a material's card price
  moves, the Materials card lists every open quote (drafts and sent quotes not yet won, lost,
  expired or superseded) with a line priced at a price the card no longer has: per material, the
  quote (linked), customer, status, the price it was priced at and the move ("priced at $4.50/lb,
  up 8.0%"), a line count when several lines use it, and what to do (drafts: Re-price; sent: the
  customer saw the old price, revise if it matters). A "Moved by at least" filter (any change, 1,
  2, 5, 10%) hides small moves; a change of basis or a first price cannot be measured as a
  percentage and is always listed. Read only: nothing re-prices and sent quotes keep their price.
  `GET /rate-card/materials/price-impact?minPct=` (any member; newest 2,000 open quotes, says when
  it stopped; two queries, no IN list). Pure `src/shared/material-price-impact.ts`; unit, worker
  (`test/worker/material-price-impact.test.ts`: drafts and sent listed, won left out, threshold,
  Re-price clears it, roles, cross-tenant) and e2e (`test/e2e/13-material-price-impact.spec.ts`,
  including 390 px) tests. No migration.
- Material price lists, part 2b: a supplier's price sheet (2026-11-27; migration 0038). The
  Materials import (the rate-card "Import from a spreadsheet" card, kind Materials) takes an
  optional supplier and price-list date, typed by the admin; each history row the import writes
  (a new material, or a row whose price or basis changes) keeps both, and the History panel says
  "(imported by Pat, from Acme Metals's price list dated 2026-11-20)". A date that is not a real
  YYYY-MM-DD day refuses the import, nothing saved. Before saving, each row that changes a price
  shows the move ("Price: $4.86/lb, up 8.0% from $4.50/lb", per lb, per piece, per foot or a change
  of basis) and the open quotes priced at another price for that material, linked, with customer
  and status, and a line under the table counts them (drafts: Re-price after saving; sent quotes
  keep the price the customer saw). `POST /rate-card/materials/price-impact/preview` (admins, read
  only: prices that equal the card's and ids that are not the shop's are ignored, never an error).
  Fixed on the way: "quotes this changes" did not read `price_per_foot_cents`, so a per-foot
  material's price move listed no quotes. Pure `importPriceMoves` and `proposedPriceImpact` in
  `src/shared/material-price-impact.ts`, `priceListText` in `material-price.ts`; unit
  (`src/shared/material-price-import.test.ts`), worker (`test/worker/material-price-import.test.ts`:
  supplier and date kept, optional, bad dates refused, preview read only, roles, cross-tenant) and
  e2e (`test/e2e/14-supplier-price-sheet.spec.ts`, including 390 px) tests.
- Material price lists, part 2d: a per-foot row's bar setup edited in place (2026-11-27; no
  migration). A per-foot material's cut allowance, bar length and remnant could only be set when
  the row was added; a shop that switched to 20 ft bars or a wider saw blade had to retire the row
  and add it again, losing its price history. Each active per-foot row now has "Bar setup" beside
  New price: stock size, cut allowance, bar length, remnant (or scrap % when no bar length is set),
  and "Check a blank (in)", which says what a blank gets before anything is saved ("A 2.875 in
  blank: 3 in per part, 47 parts per bar now; 3.0625 in per part, 46 parts per bar with these
  settings", or that it is longer than the usable bar and the price would be blocked). Saving PUTs
  the row with the price untouched, so the price date and history do not move. A draft line priced
  with the old setup says so ("This line was priced with 1018 CRS at 0.125 in cut allowance, 144
  in bars (3 in remnant); the rate card now has 0.1875 in cut allowance, ... Re-price to use it.")
  after any price note; spellings the engine prices the same (no allowance and 0, a remnant on a row
  with no bar, scrap % with a bar) are not a change. Pure `src/shared/material-bar-setup.ts`
  (`barSetupMoved`, `blankCheckText`, `lineMaterialNotes`); unit, worker (in-place edit keeps the
  price date and history, re-counts parts per bar, estimator 403, other shop 404, remnant as long as
  the bar 400) and e2e (`test/e2e/16-material-bar-setup.spec.ts`, including 390 px) tests.
- Material price lists, part 2c: prices per cwt and per metre kept exactly (2026-11-27; migration
  0039). Steel service centers quote plate and structural by the hundredweight and metric mills by
  the metre; whole cents per lb or per foot could not hold $412.50/cwt ($4.125/lb) or $10.00/m
  ($3.048/ft), so the import used to refuse those columns. A per-lb material now keeps either a
  $/lb or a $/cwt price (`price_per_cwt_cents`), a per-foot material a $/ft or a $/metre price
  (`price_per_metre_cents`), never both (400). Costing derives the exact $/lb or $/ft
  (`lbPriceCents`, `footPriceCents` in `src/shared/material-price.ts`) and rounds only the line's
  material total, as before; the basis line shows the supplier's figure and the price it charges
  ("10 lb per part at $412.50/cwt ($4.125/lb)"). The Materials form has a "Price per" choice (lb
  or cwt, foot or metre), the table and New price use the card's unit, and the history and the
  "quotes this changes" moves read in it ("$440.00/cwt, up 6.7% from $412.50/cwt"). Re-entering
  the same price in the other unit dates it as a new price but does not flag open quotes for
  Re-price (`priceMoved`). The import reads "Price per cwt" / "Price/cwt" / "per 100 lb" and
  "Price per metre" / "per m" columns and basis cells ("per cwt", "per metre"); a sheet price in
  one unit clears the card's price in the other, a row with both is refused, and export and the
  workbook carry the two columns and read back as no change. Unit
  (`src/shared/material-price-cwt-metre.test.ts`) and worker
  (`test/worker/material-price-cwt-metre.test.ts`: D1 round trip, exact preview, history, both
  units refused, the import swapping $/lb for $/cwt, another shop) tests.
- Rate-card import (2026-11-25): an admin imports machines, materials or finishing ops from the
  shop's own sheet (.xlsx or CSV chosen on the rate-card page, or rows pasted from Excel/Google
  Sheets), read in the browser and never uploaded (`src/shared/sheet/`, copied from apps/payapps).
  `src/shared/rate-card-import.ts` finds the header under a title block, maps columns by name
  ("Shop rate ($/hr)", "Setup (hrs)", "Price per lb", "Lot minimum", "In-house?", "Lead time
  (weeks)"), and refuses what it cannot read for certain: a bare 0.05 for a percentage, $/kg or
  g/cm³ columns, a material "Price" that does not say per lb or per piece, a "Setup" column with no
  unit, negative or non-numeric amounts. Rows match the card by name (case and spacing ignored):
  a match updates only the columns the sheet has, a new name is added (a machine with no kind is
  "other", with a warning), a retired rate is made active again. The preview shows new / updates
  which fields / un-retires per row; `POST .../rate-card/import` re-plans and re-validates against
  the shop's own card and writes all rows in one D1 batch, or nothing (400 naming each row). Blank
  CSV templates per kind. Fixed on the way: `PATCH` of a machine or finishing op reset every field
  not sent to its default (zod fills defaults inside `.partial()`) and un-retired the row; the
  schemas are now fields (no defaults) + input (defaults).
- Rate-card export (2026-11-25): the import panel downloads the card's current machines, materials
  or finishing ops as a CSV (`exportRateCsv` in `src/shared/rate-card-import.ts`) in the layout the
  import reads back, with Pricing basis and Active columns, retired rates included. An unedited
  export imports as "no change" on every row; an edited price comes back as that one change; the
  same file loads another shop's empty card as new rates (tested per kind). UTF-8 with a BOM for
  Excel; a name starting with = + - @ is written with a leading apostrophe so a spreadsheet does not
  run it as a formula, and the import strips that apostrophe.
- Rate-card workbook (2026-11-26): "Download the whole rate card as one Excel file" on the import
  panel (open or closed) writes one .xlsx with a tab per sheet the import reads (Shop settings,
  Machines, Materials, Cut speeds, Removal rates, Drill feeds, Finishing), each tab exactly that
  kind's CSV export (`src/shared/rate-card-workbook.ts`). The writer is ours, no library
  (`src/shared/sheet/xlsx-write.ts`: plain XML parts, a hand-built ZIP, CompressionStream):
  amounts are real numbers Excel can sum ("95.00" keeps two decimals on screen), percentages are
  percent-formatted fractions, names and descriptions stay text ("1.50" in a stock description
  comes back "1.50"), a name starting with "=" is an inline string and never a formula, the header
  row is bold and frozen, and the same card gives the same bytes. Choosing the file on the import
  panel opens the tab for the kind already picked, and picking a tab by name sets the kind, so
  any edited tab imports back; every tab of an unedited workbook imports as "no change" and an
  edited price as that one change (`rate-card-workbook.test.ts`). Checked by hand in openpyxl and
  LibreOffice (formats 0.00, 0%, 0.00%; "=X" as text).
- Win/loss analytics (2026-11-25): a "Win/loss" page (`/app/:orgId/win-loss`, any member) over the
  last 90 days, 12 months or all time, counted from the shop's decided quotes by the pure
  `src/shared/win-loss.ts`: win rate (won / (won + lost), expired shown but not counted) and won
  value by customer (names matched by case and spacing), material (customer-supplied its own row),
  machine, and markup band (markup + minimum top-up over cost on each line's first break, the
  headline break); the cost-weighted markup of won vs lost quotes; lost reasons tallied; and "what
  price did we win at": each part's won and lost quotes, newest first, with every quantity break's
  unit price, linked to the quote. Rows under 5 decided quotes say "few". `GET
  /quotes/analytics?window=90|365|all` reads at most 2,000 quotes (two queries, no IN list) and says
  when it truncated. No migration.
- Win/loss analytics, part 2 (2026-11-25): the Win/loss page adds "Win rate by month" (calendar
  months of the decision date in UTC, oldest first, empty months between the first and last shown
  as zero rows, a bar per month, "few" under 5 decided; hidden with a single month) and "By
  estimator" (the member who created the quote, the same person the expiry email goes to; a
  deleted account counts as "Former member"). "Download CSV" (`GET
  /quotes/analytics.csv?window=90|365|all`, any member) gives one row per decided quote in the
  window, newest first: quote, customer, estimator, outcome, decided date, quoted total at the
  smallest quantity, won amount, cost-weighted markup %, lost reason, part numbers. Money is a plain
  decimal, a BOM makes Excel read UTF-8, and text a spreadsheet would run as a formula gets the
  rate-card export's leading apostrophe (`csvField`). Same query and 2,000-quote cap as the page
  (`X-Truncated: true` when it cut). `winLossCsv`, `monthRange` and `estimatorLabel` in
  `src/shared/win-loss.ts`; unit tests for the UTC month edge, gap filling, the 120-month cap, the
  former-member row and the CSV's quoting; a worker test for two estimators in two months, the CSV
  headers and BOM, a formula-shaped customer name, the window, and another shop. No migration.
- Win/loss analytics, part 3 (2026-11-25): "By routing" and "By part family" on the Win/loss page.
  A decided quote counts once for each of the shop's saved routings its lines used, matched the way
  routing suggestions match (`lineUsesRouting`: the routing's operations in order, by machine and
  label, so a routing applied and then tuned still counts); lines with operations that match no
  saved routing count under "No saved routing". A part family row counts the quotes whose lines used
  any routing tagged with that family (case and spacing ignored). Routings are read as they are
  today, so editing a routing changes which past lines match; the page says so. Both cards are
  hidden when the shop has no saved routings (or no families). The CSV gains a "Routings" column
  (routing names, then "No saved routing"). Pure engine in `src/shared/win-loss.ts`
  (`quoteRoutings`), unit tests plus a worker test that another shop's routing never shows.
- Win/loss analytics, part 4: the shop's time zone (2026-11-26). Rate card, "Time zone": an IANA
  name (a picker of the browser's zone list, a "Use this computer's" button), checked against Intl
  and stored in its canonical spelling (`shop_settings.time_zone`, migration 0026; null is UTC).
  The Win/loss page's months and the CSV's "Decided (<zone>)" date read that calendar, so a quote
  won at 7 pm on 31 October in Chicago counts in October, not November; stored instants stay UTC.
  The plan allowance and AI ceiling months stay UTC on purpose (docs/BILLING.md): one month edge
  for every shop keeps the counter one SQL key.
- Quote dates on the shop's calendar (2026-11-26): the same time zone now dates the quote. The PDF's
  "Date" (preview and the frozen sent copy), the valid-until day of a new quote or revision (the
  shop's today plus its valid days), the daily expiry job's "past its day" and the day-before
  email's "today"/"tomorrow" all read `shopDay` (`src/shared/time-zone.ts`), so a quote sent at
  8 pm in Chicago is dated that day and good for 30 days from it, and a shop at UTC+14 or UTC-11
  sees quotes expire on its own midnight's side of the 11:17 UTC cron. The sweeps stay one query
  each: candidates bounded by UTC's calendar (no zone is more than a day from it), then each
  checked against its shop's day; worker tests in `test/worker/quote-dates-time-zone.test.ts`.
- Win/loss by the routing a line was built from (2026-11-26). Lines record the saved routings they
  were built from (`quote_lines.routing_ids`, migration 0030): "Use routing" records only that one,
  "Add after" adds it, and saving a routing from the line or updating one from it records that
  routing; Save stores it with the line (the PATCH drops ids that are not this shop's routings).
  Revisions, repeat-part pre-fills and "Use these inputs" copies carry the record. "By routing",
  "By part family" and the CSV's "Routings" count the record, so a line built from "Plate" and tuned
  down to one op counts as "Plate", not as whatever routing it now resembles; a routing deleted since
  counts under "Routing since deleted"; lines with no record still match by operations.
- Inbound RFQ email (2026-11-25): each shop can turn on `rfq+{token}@{INBOUND_EMAIL_DOMAIN}` (`rfq-` until 2026-11-26)
  (admins turn it on, replace or stop it; every member sees it on the RFQs page). The worker's
  `email` handler parses the message with an own MIME reader (`src/shared/mime.ts`: folded and
  RFC 2047 headers, RFC 2231 file names, base64 and quoted-printable, charsets, nested multiparts,
  forwarded `message/rfc822`, HTML bodies to text without regex over markup) and stores an RFQ with
  the body and the attachments the upload form accepts; the rest is listed as intake notes. No AI
  read on arrival; one RFQ per Message-ID; 25 MB, 50 a day per shop. Migration 0007. Off until
  `INBOUND_EMAIL_DOMAIN` is set and the domain's mail is routed to the worker (docs/EMAIL.md).
  Arrival emails (2026-11-25, part 2): each member turns on "Email me when an RFQ arrives" for
  themselves on the RFQs page; a new emailed RFQ sends each of them a notice (subject, claimed
  sender, file count, a link), never the body or attachments, with stranger-supplied text defanged
  so it cannot carry links. Not on a redelivery; current members only; a failed send keeps the RFQ.
  Migration 0010 (`member_notifications`).

- Routing templates (2026-11-25): "Save these operations as a routing" names a line's operations
  (machine, op label, setup and cycle minutes) and finishing steps, with an optional part family;
  the line editor's "Routing templates" picker lists the shop's routings (the chosen family first)
  and "Use routing" replaces the line's operations and finishing, "Add after" appends them (finishing
  the line has is not added twice; past 30 operations it refuses rather than truncating). Material,
  blank, extras and quantities are never touched, and a routing holds no prices: applying only
  changes the editor's inputs, which preview and save at today's rate card. Every machine and
  finishing id must be on the shop's own card (400 otherwise); retired ones are flagged. One name per
  shop (409), 200 at most; viewers read, estimators write. `routings` table (migration 0006),
  `src/shared/routings.ts`, `services/routings`, `GET|POST /routings`, `PATCH|DELETE /routings/:id`.
- Routings, part 2 (2026-11-25): a **Routings** page (nav) lists the shop's routings grouped by
  part family, with a filter past five; **Edit** changes a routing in place (name, family, each
  operation's machine, label, setup and cycle minutes, add, remove and reorder operations, finishing
  checkboxes) and saves only the fields that changed (`routingPatchFrom`). A retired or deleted
  machine already on a routing stays visible and flagged instead of being silently swapped, and a
  save that would keep a deleted id is blocked in the form. On a quote line, **Update routing from
  this line** overwrites the chosen routing with the line's operations and finishing (shown only
  when they differ, `lineMatchesRouting`). Both send `ifUpdatedAt`, so a second estimator's stale
  copy gets a 409 ("Someone else changed ... Reload") rather than undoing the first edit. Quotes
  that already used a routing keep their own operations; it holds no prices.
- Routings, part 3: suggestions (2026-11-25): above the line's routing picker, up to three of the
  shop's routings are suggested from the line's material and description, each with the evidence it
  rests on ("Used on 3 earlier lines in Aluminum 6061-T6 plate (2 won); its name matches
  "bracket""). Evidence comes only from the shop's own records: earlier lines (its newest 1,000,
  superseded revisions and the line itself left out) whose operations contain the routing's, by
  machine and label in order, so a tuned cycle time or an appended routing still counts; and
  description words in the routing's name or family or in the descriptions of lines that used it.
  A routing with no evidence is never offered. Clicking one picks it; applying stays the normal
  "Use routing" step. `src/shared/routing-suggest.ts` (pure, unit-tested), `suggestRoutingsFor` in
  `services/routings`, `GET /routings/suggestions?materialId=&description=&lineId=` (viewer).
- Routings, part 4: material family (2026-11-25): a suggestion also counts earlier lines in another
  rate-card row of the same alloy, so a routing used on "6061 bar" is offered for "6061-T6 plate"
  ("Used on 2 earlier lines in other 6061 stock (1 won)"). `materialFamily` reads the family from
  the row's name only: the first numbered grade that is not a size (6061, 304 for 304L, 17-4, A36,
  C360, D2; tempers like -T651 dropped; decimals, fractions, 2x4 and numbers with a unit are sizes),
  or, with no number, the name's words without form words ("Delrin rod" and "Delrin plate" are
  "delrin"). No synonyms ("acetal" is not "delrin") and no family for a name like "Alloy 20", so a
  suggestion never rests on a guess about which materials are alike. Scored 2 per such line and 1
  more if won, between the same row (3 + 2) and other materials (1). Retired rows still give their
  old lines a family.
- Deploy pipeline (2026-11-25): `.github/workflows/jobshop-quote-deploy.yml` (manual, ported from
  payapps): checks, build, `scripts/provision.mjs` (creates D1 `jobshop-quote` and R2
  `jobshop-quote-files`, which is required here, and writes the deploy config with the database id
  and an optional custom domain), D1 migrations before the code, the Paddle catalog sync, `wrangler
  deploy` with production `APP_URL`, `EMAIL_FROM`, `BILLING_PROVIDER`, `INBOUND_EMAIL_DOMAIN`, secrets
  (Anthropic key, Paddle, AUTH_SECRET generated once) and a `/api/health` smoke test. `docs/DEPLOY.md`.
  Checked with `wrangler deploy --dry-run`; not yet run against the account.
- Legal pages (2026-11-25): Terms of Service, Privacy Policy, Refund Policy and Acceptable Use
  Policy in `docs/legal/*.md`, ported from payapps' drafts and rewritten for this app (prices come
  from the shop's own rate card; the AI's reading is a suggestion an estimator confirms; drawings and
  CAD are stored per shop; no ITAR/EAR/CUI uploads; Cloudflare incl. Workers AI, Anthropic and Paddle
  named as subprocessors, with exactly what the model sees for extraction and for cover notes; no
  training on customer data). Bundled into the Worker by `docs/legal/sync-documents.mjs` (a unit test
  fails on drift), public at `GET /api/legal` and `/api/legal/:key` and at `/legal/:key` in the SPA
  (copied safe markdown renderer, no raw HTML). Each user accepts the current `POLICY_VERSION` once
  (`legal_acceptance`, migration 0009; `POST /api/me/legal/accept` refuses a stale version):
  onboarding and the shop are behind the notice until then. Sign-up links the four documents; every
  signed-in page and the auth pages have them in the footer. Still drafts: the owner confirms the
  operator name and contact email, and counsel reviews them (`docs/DEPLOY.md`).
- Phone width (2026-11-25): no page of the signed-in app scrolls sideways on a 390 px screen.
  The cause was not the line editor's grid but the price table: a browser gives `<fieldset>`
  `min-inline-size: min-content`, so the nine-column table (476 px) stretched the whole line, and the
  page, to 509 px once a line had prices. `fieldset { min-inline-size: 0 }` in `styles.css`, explicit
  `grid-cols-1` tracks (minmax(0, 1fr)), and the table scrolls inside its own box with the Qty column
  pinned and a "Swipe the table for unit price and total" hint on phones. Operation rows stack two
  to a row below 640 px with a "Remove" button (the ✕ stays on wider screens); the extras row puts
  the label on its own line. The line's two-column layout starts at 1280 px instead of 1024 (at
  1024 the table was 12 px wider than its half). RFQ detail (460 px: card headers whose action
  buttons never wrapped, now `flex-wrap` in the shared `Card`) and Team (406 px: table now scrolls
  in its box) fixed too. `node scripts/phone-width.mjs` (with `pnpm demo` running; needs Playwright)
  seeds a priced quote and checks all 11 signed-in pages; it failed on the quote and RFQ pages
  before this change and passes after. Measured at 390, 640, 768, 1024, 1280 and 1440 px.
- Sheet-metal operations from a DXF (2026-11-25): machines take three optional rates, cut speed
  (in/min), pierce seconds and seconds per bend (rate-card form, CSV import with "IPM"/"feed rate"
  read as cut speed and a pierce or bend time in minutes refused, export round trip). A quote from an
  RFQ whose part has a DXF flat pattern starts with "Cut from DXF: 84.3 in at 300 in/min + 5 pierces
  × 1.5 s" on the one machine with a cut speed and "Bend from DXF: 2 bend lines × 8 s" on the one
  with a bend time; nothing when two machines qualify, the outline or holes are low confidence, or
  the bend lines are only dashed. Tested in the unit suite, against a generated inch DXF through the
  real parser, and end to end in workerd.

- Cut speed per material and thickness (2026-11-25, item 5): laser, waterjet and plasma speeds
  swing several-fold with alloy and gauge, so one speed per machine mis-timed most DXF parts. The
  rate card's new "Cut speeds by material" card stores a cutting machine's speed (and optionally
  its pierce time) on one material row; material rows already carry the sheet thickness, so a row
  is that alloy at that gauge (`cut_speeds`, migration 0018, one row per machine and material, PUT
  replaces). A DXF part quoted in that material is timed at that speed, labelled "(rate for A36
  plate 0.5 in)"; when only one machine has a speed for the material it gets the cut even if
  several machines have a default speed (before, two cutters meant no suggestion at all). With no
  row for the material, the machine's default speed applies as before. Rows on a retired machine
  are ignored; mills and other non-cutting machines are refused; another shop's machine, material
  or row is a 404. Speeds come only from the shop's own cut charts: none are assumed. Tested in the
  unit suite (`costing.test.ts`) and end to end in workerd (`test/worker/cut-speeds.test.ts`,
  including the cross-tenant and role checks).

- Cut speeds from the shop's cut chart (2026-11-25, item 5): a shop's speeds already live in a cut
  chart (a laser maker's table or the shop's own sheet), so typing them one pair at a time was the
  chore that kept the table empty. The rate-card import now takes "Cut speeds by material (cut
  chart)": a CSV, an .xlsx worksheet or a paste with Machine, Material and speed columns (pierce
  optional), each row matched by name to a cutting machine and a material already on the card
  (`src/shared/cut-speed-import.ts`, `POST /rate-card/cut-speeds/import`). Metric and feet charts
  convert by exact factors only (mm/min and m/min by 25.4, ft/min by 12, pierce ms by 1000), each
  noted on the row; in/sec, a pierce count and thickness columns are left out with the reason
  (thickness comes from the material row). An unknown, retired or non-cutting machine, an unknown
  material, a pair listed twice, a zero and a new pair without a speed are row errors, and one error
  saves nothing; rows that change nothing are not written. "Download the N speeds on the card now"
  exports them sorted by machine and thickness, guarded against spreadsheet formulas, and the export
  reads back as no change (a retired machine's unchanged rows included). Tested in the unit suite
  (`cut-speed-import.test.ts`) and in workerd (`test/worker/cut-speeds.test.ts`: all or nothing,
  estimator 403, another shop's names never resolve).

- CAD upload hardening (2026-11-25): STEP and DXF files over 1 MB (`INLINE_GEOMETRY_MAX_BYTES`) are
  stored without measuring, so a slow STEP cannot run the upload out of CPU (30 s per request, and an
  upload may carry 10 files). The RFQ's Source card says "Not measured yet" with a Measure button
  (estimators) that measures one file per request (`POST /rfqs/:id/files/:fileId/measure`); on
  success the RFQ's parts with no geometry are linked to it by extraction's rule (file name contains
  the part number, or the only file of a one-part RFQ), so a quote made afterwards gets the CAD
  suggestions. A file that gives nothing is marked once ("Could not measure this CAD file") and not
  offered again. Basis for 1 MB: 76 ms for a 166 KB STEP in Node (about 0.5 ms per KB), so ten 1 MB
  files stay near 5 s; a linear estimate, not a measurement of a large file. No migration.
  Measured 2026-11-27 (docs/GEOMETRY-LIMITS.md, geometry-large-step-timing): 15 real STEP files,
  0.4 to 12.9 MB (NIST test models, Onshape exports), timed in workerd at 0.03 to 0.19 ms per KB
  (12.9 MB in 1.3 s), so CPU never limits; memory does: the 12.9 MB file needed 198 MB of V8 heap
  against the isolate's 128 MB, and a request killed for memory cannot record its failure, so its
  Measure button would fail on every click. The STEP parser now keeps lists at exact size and names
  once (132 MB for that file, same results on all 36 files), and a CAD file over 6 MB
  (`MAX_MEASURE_BYTES`; every real file up to 6 MB fitted in 78 MB) is stored with the reason
  ("Over 6 MB, too large to measure here ...") and never offered Measure.
  `packages/cad-features/scripts/heap.ts` finds the heap a file needs.

- E2E Playwright suite (2026-11-25): `pnpm test:e2e` (`scripts/e2e-run.sh`, `playwright.config.ts`,
  `test/e2e/`), offline on a fresh local D1 built from the committed migrations (port 5198, state in
  `.wrangler/e2e`). `01-rfq-to-quote` drives the browser from sign-up through a typed rate card, a
  pasted RFQ (each extracted value shows its RFQ quote and starts unconfirmed), one confirmed part, a
  priced line checked cell by cell against figures worked by hand in the spec, the PDF, Mark sent and
  Won, to the quote log and win/loss. `02-tenant-isolation` checks a second shop gets 403/404 on
  every read and write of the first's RFQ, quote, PDF and rate card, and 401 signed out.
  `03-phone-width` is `scripts/phone-width.mjs` as a test; the script's page list held
  `/rate-card/import` and `/account`, which are not routes, so it had been measuring the "Page not
  found" screen and printing "ok" (the spec now fails on a page with no app layout and measures the
  import panel opened on the rate card). Seeded fault: dropping scrap from the material cost in
  `costing.ts` fails `01` on the price table. New CI job `e2e` in `jobshop-quote-ci`.
- Inbound RFQ email, sender allowlist (2026-11-25, migration 0021): admins list who may email RFQs
  in (an address or a whole `@domain`, with subdomains); empty accepts anyone. Mail passes on the
  envelope sender or the From header, so a shop forwarding from its own domain works; other mail is
  refused with a "contact the shop" reason before anything is stored. The last 10 refused senders
  show under the list with an "Allow" button. A noise filter, not authentication (docs/EMAIL.md).
  Pure parse/match in `src/shared/sender-allowlist.ts` (unit tests), five worker tests (roles,
  normalising, a bad entry saving nothing, refusal and both match paths, the refused list's order
  and cap, per-shop isolation).
- Inbound RFQ email, sender checks (2026-11-25, no migration): a listed address now counts only
  when Cloudflare Email Routing's own `Authentication-Results` (the first header, authserv-id
  `mx.cloudflare.net`, as Cloudflare's docs say) backs it: DMARC pass or an aligned DKIM pass for
  the From header, SPF pass for the envelope. A forged listed sender is refused with its own reason
  and shown as "failed SPF/DKIM/DMARC" without an "Allow" button; with no list, a DMARC failure
  becomes an intake note. Fails closed when the header is missing. RFC 8601 parser in
  `src/shared/sender-auth.ts` (10 unit tests: comments cannot smuggle a result, a joined
  `Headers.get` value keeps only the first header) and two worker tests (six forgeries refused,
  including a sender-written "pass" below Cloudflare's, a pass for another domain, and the real
  buyer through both header paths).

- Removal rate per material (2026-11-25, item 5): a mill clears aluminum several times faster than
  steel and far faster than titanium, so one removal rate per machine mis-timed every "Rough from
  CAD" suggestion outside the alloy it was measured in. The rate card's new "Removal rates by
  material" card stores a roughing machine's in³/min on one material row (`removal_rates`,
  migration 0022, one row per machine and material, PUT replaces, `PUT/DELETE
  /rate-card/removal-rates`). A STEP part quoted in that material is roughed at that rate, labelled
  "(rate for Aluminum 6061-T6 plate)"; when only one active machine has a rate for the material it
  gets the roughing even if several machines have a default rate (before, two rated machines meant
  no suggestion). With no row for the material, the machine's default rate applies as before; two
  machines with a rate for the same material leave the choice to the estimator. Rows on a retired
  machine are ignored; lasers and other non-roughing machines are refused (mills, lathes, mill-turn
  and Swiss, or any machine with a default rate); another shop's machine, material or row is a 404.
  Rates come only from the shop's own cuts: none are assumed. Tested in the unit suite
  (`costing.test.ts`) and end to end in workerd (`test/worker/removal-rates.test.ts`, including the
  cross-tenant and role checks).

- Peck time for deep holes (2026-11-26, item 5): deep holes (over 3×D) were only flagged in the
  drilling label, so a 6×D hole was quoted as one straight plunge and the estimator added the peck
  retracts by hand. Each machine now takes an optional peck depth in drill diameters (the G83 Q as a
  multiple of D) and seconds per peck (one retract to clear chips and back to depth) on the rate card
  and in its spreadsheet import and export ("Peck depth (xD)", "Peck (×D)", "Seconds per peck",
  "Peck time (s)"; a peck depth in inches or a time in minutes is refused with the reason rather
  than converted). With both set, "Drill from CAD" adds ceil(depth / (peck × D)) − 1 pecks per deep
  hole at that time and names them in the label ("+ 5 pecks × 2 s (1 deep, pecked every 1×D)");
  holes at or under 3×D drill in one plunge, and with either value missing nothing changes. A time
  per peck rather than a rapid rate: short retracts are bound by the machine's acceleration more than
  its rapid traverse, so one measured cycle is the better input. Pure `extraPecks` in
  `src/shared/costing.ts` (`costing.test.ts`), migration 0025, end to end in workerd
  (`test/worker/geometry.test.ts`, a zero peck depth refused).

- Removal rates and drill feeds from a spreadsheet (2026-11-26, item 5): both per-material tables
  were typed one machine-and-material pair at a time, the same chore that kept the cut-speed table
  empty until it took a CSV. The rate-card import now takes "Removal rates by material (roughing)"
  and "Drill feeds by material" sheets (`src/shared/material-rate-import.ts`, the same two pure
  steps as the cut chart, in the browser for the preview and again in the Worker): a CSV, a paste
  from Excel or Google Sheets, or a worksheet of an .xlsx, with columns machine, material and the
  value. Headers are read loosely ("Work center", "Alloy", "Material removal rate (in³/min)",
  "MRR", "Penetration feed IPM"); cm³/min and mm³/min convert by the exact inch (16.387064 cm³ to
  the in³) and mm/min by 25.4, each conversion shown on the row; a feed per revolution or per
  tooth is refused with the reason (it needs the spindle speed, which the app never assumes).
  Names match rows already on the card (case and spacing ignored), never create them; a laser in
  a removal-rate sheet or a drill feed for a saw is refused, as are duplicates, retired rows that
  change, new pairs without a value and values over the editor's limits. One bad row saves
  nothing (`POST /rate-card/removal-rates/import`, `POST /rate-card/drill-feeds/import`, admins
  only, one D1 batch); "download the N rates on the card now" exports the table with each
  machine's default as a read-only last column, and the export imports back as "no change".
  Tested in the unit suite (`material-rate-import.test.ts`) and in workerd
  (`test/worker/material-rate-import.test.ts`, including the role and cross-tenant checks).

- The RFQ's own email thread kept on the quote (2026-11-26, item 6): a quote emailed back to the
  buyer threaded on the RFQ's Message-ID alone, so a buyer whose RFQ was a reply (to an earlier
  quote, or inside their own purchasing thread) got a quote that a client which
  builds threads from the whole `References` chain could split off. Intake now stores the RFQ's chain
  (`rfqs.thread_references`, migration 0024: its `References`, else a lone `In-Reply-To`, RFC 5322
  § 3.6.4) and the quote's `References` is that chain then the RFQ's Message-ID, safe ids only, cut
  to 20 ids and 900 characters keeping the root and the newest (`src/shared/quote-email.ts`,
  docs/EMAIL.md). Tested in the unit suite (`quote-email.test.ts`, `mime.test.ts`) and in workerd
  (`test/worker/inbound-email.test.ts`, `test/worker/quote-email.test.ts`).

- Shop logo on the quote PDF (2026-11-26, the open question "whether quotes should carry the
  shop's logo"): an admin uploads a PNG or JPEG on the rate card ("Logo on quotes", with a
  preview); it prints at the top left of every quote PDF above the shop name, inside 2.5 x 0.75 in,
  shape kept, PNG transparency as a soft mask and a JPEG's EXIF orientation applied. The file is
  checked at upload by the same reader the PDF writer uses (`lib/pdf-image.ts`, ported from
  payapps' packet images: type from the bytes, at most 1 MB and 4 megapixels, 8-bit PNG), stored
  under `orgs/{orgId}/logo/` by content hash (the old file deleted on replace or remove), and
  `shop_settings.logo_key` (migration 0029) never leaves the Worker (`settings.hasLogo`). Sent
  quotes keep the PDF they were sent with. Shops with no logo get the same PDF as before. Next, if
  shops ask: the logo on the quote email's HTML signature too.
- Costing fixes from the 2026-11-26 quality audit (`portfolio/quality/audits/2026-11-26-jobshop-quote.json`
  in the public repository), done 2026-11-26: a new operation's cycle time starts blank and a
  cleared box stays blank (`cycleMinutesPerPart: null`, quote lines and routings), which blocks
  pricing (`operation_needs_cycle_time`) instead of costing free machine time; an operation with 0
  setup and 0 cycle is `operation_has_no_time`; a typed 0 cycle is still a setup-only operation.
  Fallout per line ("Fallout %", `falloutBps`, at most 50%): each break starts ceil(q / (1 − fallout))
  parts, and run time, per-part finishing, per-lb material and whole stock pieces are priced on the
  starts (setup, lot charges and extras stay per lot or per part shipped); the price table shows
  "start N" under the quantity and the basis prints the fallout. Unit-price rounding up is pinned
  by a hand-checked test (the audit's surviving ceil → round mutant now fails). Next from the same
  audit, if shops ask: a per-lot labor line for programming and first-article inspection (today a
  setup-only operation, which now prices at the labor markup); parts per bar from bar length, part
  length, parting kerf and remnant instead of typed by hand; a shop-wide default fallout (done
  2026-11-27, below).
  Re-audited 2026-11-28 (`portfolio/quality/audits/2026-11-28-jobshop-quote-reaudit.json` in the
  public repository): the fixes above hold. The open item it named, a cleared "Setup min" box sending 0
  and pricing no setup with no issue, was fixed 2026-12-01 (re-audit
  `2026-12-01-jobshop-quote-reaudit.json`): `setupMinutes` is nullable like the cycle time, a cleared
  box blocks pricing with `operation_needs_setup_time`, a typed 0 (a machine already set up) prices.
- Customer links: accept or decline online (2026-11-26, claim `quote-acceptance-link`). The quote
  email has a box (on by default) that adds "Accept or decline this quote online: <link>" under the
  footer, a clickable link in the HTML; "Copy a customer link" on the quote page makes one to send
  from the shop's own mail. The link opens `/q/<token>` without an account: the quote as sent
  (shop, customer, part numbers, descriptions, quoted quantities and prices, lead time, notes,
  terms; never rates, costs, markups or basis) and the exact PDF (`GET /api/quote-links/:token/pdf`,
  checked against its SHA-256). The customer picks one quoted quantity per part (or "not ordering
  this part"), types a name and an optional email, PO number and note, and accepts: the quote is
  marked won at the chosen breaks' total with that PO (`shared/customer-link.ts` `priceAcceptance`
  only picks breaks the sent quote carries; any other quantity is a 400 and a new quote). Declining
  marks it lost with "Declined online: <reason>", so the win/loss report shows where it came from.
  One answer per quote (the status moves out of "sent" in a conditional update, so two answers at
  once cannot both land); past the valid-until day, superseded, won or lost, the page shows that
  state and takes no answer. The estimators who made or emailed the quote are emailed the answer
  (parts, quantities, total, PO, note) when mail is on; the quote page shows it with each link's
  "opened" time (written at most hourly) and "Turn off this quote's links" (they 404 at once). Only
  the token's SHA-256 is stored (migration 0032, `quote_links`, `quote_responses`); an email's own
  link is turned off again if the send fails. The privacy policy says what the link shows and what
  the customer's answer stores (POLICY_VERSION 2026-11-26.4). Tests: `src/shared/customer-link.test.ts`,
  `test/worker/customer-link.test.ts` (no session, PDF hash, won/lost, one answer, refused quantity,
  expired, revoked and malformed tokens, roles, cross-tenant, the email's link and a failed send).
  Next, if shops ask: an e-signature line on acceptance, a reminder to a customer who opened but
  did not answer, and the accepted order as a job traveler.

- Job traveler (2026-11-26, every plan): once a quote is won, the quote page's "Job traveler" card
  prints the floor's copy (`GET /quotes/:id/traveler.pdf?due=YYYY-MM-DD&qty.<lineId>=N`), one sheet
  per part: customer, quote, PO and due date; quantity ordered and parts to start at the line's
  fallout; the material, its stock description, the blank and the stock pieces to pull (when parts
  per piece is set); every operation numbered 10, 20, 30 in the estimate's order with its work
  center, setup, cycle per part and run time on the starts; finishing after them (outside services
  named); final inspection; a sign-off line per step and a heat/lot box. No price, rate or markup
  appears. The quantity per part is the one the shop types (from the PO), else the break the customer
  picked when accepting online (a part they did not order is left off, and the card says which),
  else the line's only break; a multi-break line with none of these is refused with the part
  number, never guessed; a blank cycle time prints
  "not set" with a note and no total; a machine, material or finish no longer on the rate card is
  named as such (names come from the line's price-time snapshot first). Won quotes only (409
  before), viewers may print. Logic in `src/shared/traveler.ts`, PDF in
  `services/quotes/traveler-pdf.ts`. Next, if shops ask: a saved job (work order) with its own
  number and status, and a barcode per operation for shop-floor time tracking.
- Packing slip and certificate of conformance (2026-11-28, every plan, shipment-packing-slip-coc): a
  won quote's "Packing slip and certificate of conformance" card prints what goes in the box
  (`GET /quotes/:id/shipment.pdf?ship=YYYY-MM-DD&qty.<lineId>=N&lot.<lineId>=H123&signer=...&to=...&coc=0`).
  The packing slip: the shop's name, address and contact, customer, PO, quote and ship date, the
  ship-to (typed, up to 5 lines, else the customer and "Attn:" contact), per part the quantity ordered
  and shipped with "Partial shipment" when fewer, the piece count, and packed-by, received-by and
  boxes lines. The certificate (next page, `coc=0` leaves it out): per part the revision ("not given"
  when the quote has none), quantity shipped, material (or "Customer-supplied", or the rate card's
  "no longer on" name), outside processing by name (finishing marked as an outside service only), and
  the heat/lot typed (else a line to write on); then the shop's conformance statement to the PO,
  drawings and revisions over a blank signature line, with the signer's name and title if typed. No
  price, rate or markup on either. Quantities: the one typed (partial shipments), else the saved
  job's PO quantity, else the break accepted online (a part not accepted is left off), else the only
  break; a multi-break line with none is a 400 naming the part. The ship date: typed, else the job's
  shipped day, else today in the shop's zone. Bad values (a non-day, quantity 0, a lot over 60 or a
  signer over 80 characters, more than 5 address lines, `coc` other than 0/1, a line not on the
  quote) are 400s, never defaults; won quotes only (409), viewers may print, scoped by org. Logic in
  `src/shared/shipment.ts`, PDF in `services/quotes/shipment-pdf.ts`; `src/shared/shipment.test.ts`,
  `test/worker/shipment.test.ts`. A marketing page, `/certificate-of-conformance-software`, says
  what it does and does not do. Next, if shops ask: saved shipments (a slip number, partial shipments
  totalled against the order, and the job marked shipped when the last part goes), the material
  cert PDF attached behind the certificate, and a customer's own CoC wording per customer.
- QuickBooks Online, part 1 (2026-11-26, every plan; docs/QUICKBOOKS.md): an admin connects the
  shop's QuickBooks Online company on the rate card page (Intuit OAuth through `packages/qbo-sync`,
  single-use state bound to the admin, tokens sealed per shop, disconnect revokes), and an estimator
  sends a won quote as an invoice: number `Q1001`/`Q1001-R2`, the customer matched by name (an
  existing one never edited), one line per part under "Machined parts" at a quoted break's exact
  quantity, unit price and amount (picked, else accepted online, else the only break; a quantity
  never quoted is refused), and "Your PO ... Per our quote ..." printed on the invoice. Once per quote
  (`qbo_quote_invoices`, migration 0033), retried with a stable QuickBooks `requestid`, an invoice
  already there under the number reused only at the same total, refused when the company's home
  currency is not the shop's. Dark until the owner sets `JOBSHOP_QBO_*` (docs/DEPLOY.md). The package
  gained `customerMemo`, an invoice `requestId` and the company's `homeCurrency` (additive).
- QuickBooks Online, part 2a (2026-11-26; docs/QUICKBOOKS.md, "The invoice item"): an admin picks
  the shop's own item, and with it the income account sales post to, from the company's active
  Service and Non-inventory items (read live, the package's `listSaleItems`, as payapps does), on
  the rate card page's QuickBooks card; null goes back to "Machined parts". Checked on save (an
  Inventory, unknown or inactive item is refused) and again at send (an item made inactive since
  refuses the send, nothing written). Tied to the company it was chosen in (migration 0034), so a
  reconnect to another company falls back to the default. `GET /quickbooks/items`,
  `PUT /quickbooks/item` (admin).
- QuickBooks Online import file (2026-11-28; docs/QUICKBOOKS.md, "Without the connection"; bets.md
  growth path "QuickBooks invoicing"): the one-click send waits on the owner's Intuit keys, so a won
  quote's QuickBooks card now also downloads the same invoice as a CSV for QuickBooks Online's own
  invoice import (Settings, Import data, Invoices), with or without a connection. Same plan as the
  send (`planQuoteInvoice`: picked, accepted online or only break; never between breaks), number
  `Q1001`/`Q1001-R2`, customer, memo and item name ("Machined parts", or the shop's chosen item when
  connected); one row per line, money as plain decimals, MM/DD/YYYY dates, a due date from "Net N"
  in the quote terms (else 30 days, 0 to 365, changeable), formula-looking cells made inert.
  `POST /quotes/:id/quickbooks.csv` (any member: it holds only what the quote page shows), records
  nothing. `invoiceImportCsv`, `dueDaysFromTerms` in `src/shared/qbo-invoice.ts`; unit and worker
  tests. The site's `/quickbooks-invoices-from-quotes` module page describes it.
- Several won quotes in one QuickBooks file (2026-11-30, every plan, claim `quickbooks-invoicing-batch`;
  bets.md growth path "QuickBooks invoicing"; docs/QUICKBOOKS.md, "Several won quotes in one file").
  Why: bookkeepers invoice a week of wins at once, and one download per quote is the retyping chore
  the import files were meant to end. The quote log has a "Won quotes into QuickBooks, in one file"
  card: the 200 latest wins, each ready one ticked, a total, one due-date rule, and "Download for
  QuickBooks Online (.csv)" or, with the item and income account, "Download for QuickBooks Desktop
  (.iif)". One invoice per quote, planned exactly as its own file (accepted online, else only
  break); not ready, with the reason shown and the box disabled: several quantities and none
  accepted, the sample RFQ, already sent through the connection. `GET /quotes/invoice-batch`, `POST
  /quotes/quickbooks-batch.csv|.iif` (any member, records nothing; a 400 names every quote not ready;
  100 invoices and 1,000 rows a file; a Desktop customer name over 41 characters refused by quote).
  `invoicesImportCsv` and `invoicesIif` (the single-quote functions now call them),
  `services/quickbooks-batch.ts` (a fixed number of D1 statements however many quotes). Tests: unit
  (one invoice equals the single file; caps; a number twice) and `test/worker/quickbooks-batch.test.ts`.
  The site's `/quickbooks-invoices-from-quotes` page no longer says "no batch export". Not done: a
  record of which quotes were imported (landed next entry), a per-quote customer name in the batch
  IIF, a browser test.
- Which quotes went into a QuickBooks file (2026-11-30, every plan, claim `quickbooks-export-record`;
  docs/QUICKBOOKS.md, "Which quotes went into a file"). Why: without the connection nothing said which
  wins were already in last week's import, and the batch card ticked every ready quote, so the easy
  mistake was billing a customer twice. Every Online CSV and Desktop IIF download, single or batch,
  records each quote it carried (`qbo_file_exports`, migration 0057: format, invoice number, total,
  who, when; a newer download replaces it; a refused download records nothing). The batch card
  leaves those quotes unticked, notes the date, and resets after each download; the quote's own
  QuickBooks card says when it was downloaded and by whom. A reminder, never a refusal (a download
  is not an import). `services/quickbooks-exports.ts`; worker tests in
  `test/worker/quickbooks-batch.test.ts`. Not done: a per-quote customer name in the batch IIF (landed: "Customer names", below), a
  browser test, a "mark as not imported" action (landed next entry).
- "Not imported" for a QuickBooks file (2026-11-30, every plan, claim `quickbooks-export-unmark`;
  docs/QUICKBOOKS.md, "Which quotes went into a file"). Why: when an import failed or the file was
  never used, the only way to get the quote ticked again was another download, which wrote a false
  record. The quote's file note has "Mark as not imported" and each batch row a "not imported"
  link; `DELETE /quotes/:id/quickbooks-file` (any member, another shop's quote a 404, repeat a
  no-op) forgets the record and the batch card ticks the quote again. Also fixed the quote card's
  stale "Nothing is recorded here" line. `clearFileExport`, `clearQuoteFileExport`; worker test in
  `test/worker/quickbooks-batch.test.ts`. Not done: a per-quote customer name in the batch IIF (landed: "Customer names", below), a
  browser test, who cleared it (the row is deleted, not kept as history).
- Browser test for the batch QuickBooks file (2026-12-01, claim `quickbooks-batch-e2e`; closes the
  "a browser test" gap the three entries above left). Why: the worker tests check the file and the
  record, but nothing checked what the bookkeeper sees: which quotes the card ticks, that the
  download really reaches the browser (the blob link is revoked right after its click), and that the
  card re-reads the record afterwards. `test/e2e/30-quickbooks-batch-file.spec.ts`: three won quotes
  (two ready, one at two quantities with none accepted, disabled with its reason); untick one,
  download the Online CSV and read the saved file (only the ticked quote, by invoice number); the
  note and default ticks after it; "not imported" on the log; the Desktop IIF with the shop's item
  and income account names (two TRNS rows); both download buttons disabled with nothing left; the
  quote page's "Mark as not imported". Passes locally (5 s); with the card changed to tick quotes
  already in a file it fails, as it should. Not done: per-quote customer names (claimed by another
  run as `quickbooks-customer-names`).
- Customer names as the books spell them (2026-12-01, every plan, claim `quickbooks-customer-names`;
  docs/QUICKBOOKS.md, "Customer names as your books spell them"; closes the "per-quote customer
  name in the batch IIF" gap above). Why: QuickBooks (Online and Desktop) matches an imported
  invoice's customer by exact name and adds any name it lacks, so a quote for "Example Robotics"
  imported into books that say "Example Robotics, LLC" made a duplicate customer, and a company over
  Desktop's 41 characters could not go in a batch file at all. The name is typed once, on a quote's
  QuickBooks card (now above both downloads) or in the batch card's "Customer names in your
  QuickBooks" list (one row per customer in the ticked quotes; opens itself when one is too long),
  and remembered per customer (`qbo_customer_names`, migration 0059; keyed by the company with
  spaces collapsed and case folded) for every later CSV and IIF, single or batch. Blank forgets it;
  saved only after the file is built. `services/quickbooks-customers.ts`, `shared/qbo-customer.ts`;
  `test/worker/quickbooks-customers.test.ts`. Not done: the connection's one-click send still uses
  the quote's company (landed: `qbo-send-saved-customer`, above); picking from the connected company's customer list; a browser test (both landed: `qbo-customer-picker`, above).
- QuickBooks Desktop invoice file (2026-11-30; docs/QUICKBOOKS.md, "QuickBooks Desktop"; bets.md
  growth path "QuickBooks invoicing"): job shops run QuickBooks Desktop (Pro, Premier, Enterprise
  Manufacturing) as often as Online, and the Online connection and CSV reach none of them. A won
  quote's QuickBooks card now also downloads the same planned invoice as an IIF file for File,
  Utilities, Import, IIF Files: one TRNS row to Accounts Receivable, one SPL row per line (negative
  amount and quantity, exact rate) to the income account, balanced to the cent, every row on the
  invoice date, due date as for the CSV. Customer (41 characters), item and income account (31) are
  typed as the shop's lists name them, blank meaning the quote's customer, "Machined parts" and
  "Sales"; a longer name is refused, never cut (Desktop would add it as a new entry). Tabs, line
  breaks and double quotes in descriptions cannot break rows; bytes are Windows-1252, as Desktop
  reads IIF. `POST /quotes/:id/quickbooks.iif` (any member), records nothing. `invoiceIif`,
  `toWindows1252` in `src/shared/qbd-iif.ts`; unit and worker tests; the site's module page FAQ no
  longer says Desktop is unsupported. Not done: checked against Intuit's IIF overview and forum
  examples, not yet imported into a real Desktop company file (needs a Windows machine with
  QuickBooks Desktop); terms, class, sales tax lines and a customer's address are not written.

- Material priced by the foot (2026-11-27; migration 0037, bets.md growth path "material price lists"): bar,
  tube and extrusion are bought and price-listed by the foot, often in 12 ft bars, and turned parts
  are mostly cut from them, so per lb (needs a density and over- or under-counts the drop) and per
  stock piece (the estimator works out parts per bar by hand) both made the estimator do the
  arithmetic. A rate-card material can now be priced "by the foot": price per foot, a cut
  allowance (saw kerf and facing) added to each part's blank length, and optionally the bar length
  the shop buys and the remnant (chuck or bar-feeder drop) each bar leaves. With a bar length, a
  line is charged whole bars for the parts started (`barStockUse`: floor(usable / cut length),
  float-safe at an exact fit); without one, the length used plus the row's scrap %. The line's
  round or rectangular blank length is what is priced; a weight-only blank, a missing price and a
  cut longer than the usable bar block the price (`material_needs_length`,
  `material_bar_too_short`) instead of guessing. The basis line says it all ("2.875 in blank +
  0.125 in cut allowance = 3 in per part at $4.20/ft, bought in 144 in bars (3 in remnant): 47
  parts per bar, whole bars charged"). The rate-card import reads a supplier's price list: "Price
  per ft" / "$/ft" / "per lineal foot", "Bar length (in)", "Cut allowance" / "Kerf (in)",
  "Remnant (in)", a basis cell "per ft" / "by the foot", and infers per ft from the one price a
  row has; a length in feet or mm is left out with the exact conversion to make, never converted
  by guess (a price per cwt or per metre is now kept exactly: part 2c below). Export and the workbook carry the four columns and read back as no change.
  The traveler prints the cut list ("Cut 53 blanks at 3" (13.25 ft)") and the bars to pull.
  Price dates and history (#437) record the price per foot too. `src/shared/material-per-foot.test.ts`, `test/worker/material-per-foot.test.ts`
  (D1 round trip, whole-bar preview, refusals, the import and another shop).
- Default fallout (2026-11-27, the last open costing item of the 2026-11-26 quality audit that
  needed no shop to ask): "Default fallout %" in Shop and pricing rules (`defaultFalloutBps`,
  migration 0040, 0.01% to 50%; blank or 0 is none). Every new quote line from an RFQ and every
  "Add line" starts with it, so 100 good parts at 3% start 104 without the estimator typing it on
  each line; a line pre-filled from a won quote keeps that quote's own fallout. The settings sheet
  reads and exports it ("Default fallout", "Fallout %", "Reject rate", "Yield loss"; "(none)"
  clears it); "Yield" is refused ("a 97% yield is 3% fallout") and "Scrap" alone is refused because
  it could be a material's kerf and drop. `src/shared/settings-import.test.ts`,
  `test/worker/default-fallout.test.ts`.
- Shop load and lead time (2026-11-27, claim `shop-load-lead-time`; migration 0042). Why: the
  lead time on a quote was a fixed default ("3 weeks ARO") or the estimator's memory of how busy
  the floor is, and a shop that promises a date it cannot make loses the repeat order. A "Shop
  load" page (any member) puts the open jobs on the machines: won quotes not marked shipped (won
  in the last 90 days, or any with a due date saved, so an old win nobody closed does not book the
  machines forever), quantities as the traveler takes them (saved for the job, else the break the
  customer accepted online, else the only break). Jobs go in by due date (no date last, then the
  earlier win); each part's operations run in the estimate's order, an operation starting when its
  machine is free and the part's previous operation is done; the time is setup + cycle x starts
  (fallout included) at the machine's hours a day, Monday to Friday. Each job shows the day its
  machine work would be done and "after the due date" when it is late; each machine its open hours
  and the day it is booked until. A draft quote's "Lead time from shop load" card plans every
  quantity break behind all open jobs and prints the day, the working days and "N weeks ARO". It
  never guesses: a machine with no hours a day, a blank cycle time, a machine gone from the rate
  card or a multi-break win with no quantity saved is listed as "can't plan" with the reason and
  takes no capacity. Work already done on a job, finishing and outside services are not
  counted, and the page says so (holidays: the shop's closed days since 2026-11-30, below). A won quote's "Job" card saves the due date, the quantity ordered
  per multi-break part and the shipped day (estimators); admins set each machine's hours a day
  (0.5 to 24) on the shop load page. Kept in two new tables (`machine_capacity`, `quote_jobs`) so
  the rate-card import, export and workbook are unchanged. Privacy policy 2026-11-27.2 names the
  saved job fields and machine hours. Pure model `src/shared/shop-load.ts` (hand-worked examples in
  `src/shared/shop-load.test.ts`), `services/quotes/shop-load.ts`, routes
  `GET /shop-load`, `PUT /shop-load/machines/:id`, `GET /quotes/:id/lead-time`,
  `GET|PUT /quotes/:id/job`; `test/worker/shop-load.test.ts` (booked days, lead time behind the
  backlog, shipped jobs leaving, the saved quantity, refusals, roles and another shop). Next, if
  shops ask: work done per operation (from the traveler's sign-offs: done 2026-11-30, below; a
  barcode scan still open) so a job under way counts only what is left, a shop holiday calendar (done 2026-11-30, below), outside-service days per finishing
  op (the one-click lead time is done: next entry).
- Shop holidays (2026-11-30, claim `shop-holidays`; migration 0051). Why: shop load counted every
  weekday as a working day, so a quote sent in December promised the same "3 weeks ARO" whether or
  not the shop shuts for Christmas and New Year, and the dates the floor saw were a week early. An
  admin now lists the days the shop is closed on the Shop load page (typed with a name, or "Add that
  year's federal holidays", the 11 of 5 U.S.C. § 6103(a) on their observed days, then delete the ones
  the shop works; the list is a copy of payapps' `federal-holidays.ts`). Shop load, each break's
  lead time and the whole-order lead time skip them like a weekend; "N weeks ARO" is now counted in
  calendar weeks from the first working day to the ship day (the same answer as working days over 5
  when nothing is closed, checked for 40 lengths from three start days), so a holiday inside the
  span can add a week; the order card names the closed days it skipped. Up to 200 days per shop
  (a request past it is refused as a whole; inserts go 20 rows a statement, under D1's 100 bound
  values), a day already listed keeps its name, admins add and delete, everyone sees the list, scoped
  by org. Model `src/shared/shop-load.ts` (`ClosedDays`, `closedBetween`, `weeksAro`), table
  `shop_closed_days`, `POST /shop-load/closed-days`, `DELETE /shop-load/closed-days/:day`; tests in
  `src/shared/shop-load.test.ts`, `src/shared/federal-holidays.test.ts`, `test/worker/shop-load.test.ts`.
  Privacy policy names the list (shop data, not personal: no version bump). Next, if shops ask:
  half days and a second shift per machine.
- Operations done on a job (2026-11-30, claim `won-quote-job-traveler-ops-done`; migration 0052;
  bets.md growth path "won quote to job traveler"). Why: shop load counted every open job in full
  until it shipped, so a job whose milling was finished still booked the mill, the floor's dates ran
  late and every new quote's lead time was quoted behind work already done. The won quote's Job card
  now records, per part, how many of its operations are done in the estimate's order ("Through Op
  20 (Deburr)", "All, Op 30"), as the traveler's sign-off lines are initialled. Shop load plans only
  the rest: a finished operation takes no machine time, the next one can start today, the job shows
  "N of M ops done" and the hours left, and a job with every operation done leaves the machines
  ("mark it shipped when it ships") while staying open; each break's and the whole order's lead
  time move up with it. A finished operation's blank cycle time or deleted machine no longer keeps
  the job off the plan. Whole operations only: one under way counts in full until marked done, and
  the page says so. Kept as `quote_jobs.ops_done` (per line id; 0 is not stored), saved through the
  same `PUT /quotes/:id/job` (estimators; a count past the part's operations, a fraction or a line
  not on the quote is a 400, never clamped); a count read back for a line whose estimate has fewer
  operations is read as all. Privacy policy 2026-11-30.1 names it. `doneCount`, `remainingOps` in
  `src/shared/shop-load.ts`; tests in `src/shared/shop-load.test.ts` (hand-worked hours and days)
  and `test/worker/shop-load.test.ts` (D1 round trip, refusals, roles). The site's
  `/machine-shop-lead-time` page says it. Next, if shops ask: parts finished within an operation
  (so half a run counts half), and a barcode per operation on the traveler to record it from the
  floor.
- Whole-order lead time onto the quote (2026-11-29, claim `order-lead-time-to-quote`). Why: the
  card above planned each part alone behind the backlog, so a quote whose parts share a machine
  looked faster than it is, and the estimator still retyped the answer into the quote's lead time
  field and added finishing and shipping in their head. The card now also plans the whole quote as
  one order: every part at its largest break (the date then holds whichever break the customer
  picks), placed together so parts on one machine queue behind each other, plus the working days
  the estimator types for finishing, outside services and shipping (0 to 60, whole days; anything
  else is a 400, never rounded). It prints the machine-done day, the ship day and "N weeks ARO",
  and "Use as the quote's lead time" writes that text through the quote's own PATCH (estimators,
  draft quotes; the header's field takes the new value without losing other unsaved edits). A part
  that can't be planned leaves the order with no date and the reasons, as before. Model
  `orderLeadTime` in `src/shared/shop-load.ts` (hand-worked cases in `shop-load.test.ts`), the
  `order` field and `?extra=N` on `GET /quotes/:id/lead-time`; `test/worker/shop-load.test.ts`
  (two parts on one mill, 2 and 1 days alone, 3 together, 6 with 3 extra; bad counts refused). The
  site's `/machine-shop-lead-time` page says so.
- Tolerance check, part 1 (2026-11-28, the wedge "drawing in, priced quote out"): the RFQ review
  reads each part's tolerance text and, when the tightest tolerance is tighter than ±.005 in, shows
  its band (close, tight, precision), the full zone in inches and millimetres and what to check
  before pricing (finish passes and gauging; grinding, honing or a CMM). It reads ±, +/-, +-, one-sided
  limits (+.002/-.000), inches, mm and µm (comma decimals too), ISO 2768 classes (at the 6-30 mm
  value) and ISO 286 fits (at the 18-30 mm IT zone), skips angles, threads (M6x1) and roughness grades
  (N7), and follows the estimator's edits. It reads only: no price changes (docs/ARCHITECTURE.md, "No
  invented prices"). `src/shared/tolerance.ts`; unit tests, `test/e2e/18-tolerance-check.spec.ts`,
  and `test/unit/site-tolerance-example.test.ts` holding the site's /machining-tolerances guide to
  the reader.
- Tolerance check, part 2 (2026-11-28): the same note on the quote line, under "Operations" where
  the cycle times are set ("Part tolerance: ..."), from the RFQ part the line was made from (the RFQ
  page's own query and cache; `src/client/components/tolerance-check.tsx`). An ISO 286 fit with its
  nominal size written before it (Ø40 H7, 20H7, DIA 8 g6) is read at that size from ISO 286-1 table 1
  (IT5 to IT11, up to 500 mm; `IT_GRADES_UM`), in millimetres unless marked in inches or written
  inch-style (two or more decimals) in an inch text; over 500 mm is not read, and "ISO 286 H7" is not a
  286 mm size. The note then names the range ("IT7 for 30-50 mm") instead of the 18-30 mm
  assumption. Limit dimensions written as two sizes (.4995/.5000, 12.000-12.010 mm, 1.250 TO 1.255;
  same decimals, at least two, close together) are read as the zone between them. The
  /machining-tolerances guide prints the IT table, held to the reader's by
  `test/unit/site-tolerance-example.test.ts`; `test/e2e/18-tolerance-check.spec.ts` covers the quote line.
- Tolerance check, ISO 2768 at its size (2026-12-01, every plan, claim `iso-2768-at-size`; Next
  item 16's "ISO 2768 at the dimension's size when a tolerance line pairs a size with the class").
  Why: every ISO 2768 class was read at its 6-30 mm value, so "Ø80 ISO 2768-f" showed ±0.1 mm when the
  standard gives ±0.15 mm there, and "ISO 2768-f at 2" hid that fine is ±0.05 mm on a small feature.
  The reader now holds ISO 2768-1 table 1 for linear dimensions in full (eight size ranges, 0.5 to
  4000 mm, `ISO2768_LINEAR_MM`) and reads a size written before the class ("Ø40 ISO 2768-m", "120 mm
  per ISO 2768-f", "40: ISO 2768-c") or after it ("ISO 2768-m at 40", "@ Ø1500 mm"), in mm unless
  marked in inches or written inch-style in an inch text, as fits are. The note names the range ("for
  30-120 mm (ISO 2768-1)"). A number another read owns (±0.1), a scale (1:2), a thread (M40) or a
  temperature (at 20 °C) is not a size; where the table has no value (fine over 2000 mm, very coarse
  up to 3 mm, outside 0.5-4000 mm) the class is read at the 6-30 mm value, flagged as assumed, as
  before. The /machining-tolerances guide prints all eight columns, and its new "Ø80 ISO 2768-f"
  example runs through the reader (`test/unit/site-tolerance-example.test.ts` now holds the whole
  table to the reader's). Values: ISO 2768-1:1989 table 1, as the guide already printed for the first
  five ranges; the three larger ranges (400 to 4000 mm) are the same table's, written from the
  standard as widely reproduced and not re-read against a copy this run (the proxy refused outside
  hosts): check them against ISO 2768-1 when a run can. Tests: `src/shared/tolerance.test.ts`
  ("ISO 2768 at the size written with the class"). Not done: a size from the drawing's own dimension
  text (each untoleranced dimension at its own range).
- Tolerance check, ISO 2768 at the part's measured sizes (2026-12-01, every plan, claim
  `iso-2768-untoleranced-dims`; the entry above's "Not done", from the CAD side). Why: a drawing's
  title block usually says only "ISO 2768-m" for every untoleranced dimension, so the note fell back to
  the 6-30 mm value even when the part's CAD file had been measured: a 5 mm pin under ISO 2768-f is
  ±0.05 mm, half what the note said, and a 250 mm plate's long side is ±0.2 mm. With no size written
  beside the class, the check now reads it at the part's own sizes from its linked, measured CAD file
  (`partSizesFromGeometry`: the bounding box's sides and each hole diameter, only what the parser rates
  medium or high, so a file with an assumed unit gives nothing), at the size whose ± is smallest, and
  names the loosest ("ISO 2768-f, a 0.0079 in (0.20 mm) zone, at the part's 12.7 mm side (overall) from
  its CAD file (6-30 mm, ISO 2768-1); ±0.15 mm at its 101.6 mm side (overall)"). A size written with
  the class still wins; no CAD file keeps the 6-30 mm assumption. On the RFQ review (following the CAD
  file picker as it changes) and on the quote line. Reads only. Tests: `src/shared/tolerance.test.ts`
  ("ISO 2768 at the part's measured sizes", values by hand from table 1);
  `test/e2e/19-cad-hand-part.spec.ts` (a STEP plate measured by the offline server, both pages). Not
  done: the dimension text on a PDF drawing (each dimension at its own range); a measured size is the
  part's, not a claim that the print leaves that dimension untoleranced.
- Tolerance check, ISO 2768 at the drawing's own dimensions (2026-12-01, every plan, claim
  `iso-2768-drawing-dims`; the entry above's "Not done"). Why: the title block's class governs the
  dimensions the print leaves untoleranced, and the CAD file's box and holes are the part's sizes,
  not those dimensions; a drawing PDF with a text layer names them. `drawingSizesFromText`
  (`src/shared/drawing-sizes.ts`) reads a metric drawing's untoleranced linear dimensions: a number
  counts only on a line that holds nothing but dimensions once the first article reader's
  characteristics (toleranced dimensions, threads, GD&T, finishes) are taken out, so title blocks,
  notes, dates, scales and part numbers never count. Left out and said so: inch drawings, radii and
  chamfers (ISO 2768-1 table 2, not table 1), angles, reference dimensions in brackets, repeats
  (4X 10), a border's zone numbers, bare whole numbers below 3 and 1900-2100. The RFQ detail carries
  each PDF's `drawingSizes`; the RFQ review and the quote line read a class with no size at them
  (the drawing named for the part, or the only drawing on a one-part RFQ, the CAD file rule), ahead
  of the CAD sizes: "ISO 2768-m, a 0.0079 in (0.20 mm) zone, at the drawing's 1.5 mm dimension (text
  line 11) (0.5-3 mm, ISO 2768-1); ±0.3 mm at its 80 mm dimension (text line 3)". Reads only. Tests:
  `src/shared/drawing-sizes.test.ts` (values by hand from table 1), `test/worker/drawing-sizes.test.ts`
  (the RFQ detail: metric drawing, inch drawing, CAD file). Not done: basic dimensions (their box is
  not in the text, so a print full of them is read as untoleranced; every size names its text line
  for the estimator to check); a scanned drawing's OCR text; ISO 2768-1 table 2 for radii and
  chamfers; the angular table.
- Tolerance check, ISO 2768-1 table 2 for radii and chamfers on the drawing (2026-12-01, every plan,
  claim `iso-2768-radii-chamfers-angles`; the entry above's "Not done"). Why: a large plate whose
  lengths are all 30 mm or more, with R2 edges and 0.5 x 45° chamfers, was read at its smallest length
  (±0.3 mm under m) while the class allows ±0.2 mm at those edges; ISO 2768-1 gives broken edges
  (external radii and chamfer heights) their own table, looser than table 1 at the same size, so a
  radius can be a part's tightest general tolerance only when its lengths are all large.
  `drawingSizesFromText` now reads R and CR radii and chamfers by their height ("1 x 45°", "45° X
  0,5") on dimension-only lines as `feature: "edge"` sizes ("R2 mm radius (text line 4)"), and
  `iso2768AtPartSizes` reads those on `ISO2768_EDGE_MM` (0.5-3, 3-6, over 6 mm; f and m ±0.2/0.5/1,
  c and v ±0.4/1/2): "ISO 2768-m, a 0.0157 in (0.40 mm) zone, at the drawing's 0.5 mm chamfer (text
  line 6) (0.5-3 mm, ISO 2768-1 table 2); ±1 mm at its CR8 mm radius (text line 7)". Left out and said
  so: SR (a spherical surface, not an edge), repeats (4X R3), C-notation (C1 reads the same as a
  border zone reference), and the angular table (table 3 reads an angle at its shorter leg, which the
  text does not give). The /machining-tolerances guide prints table 2, held to the reader's by
  `test/unit/site-tolerance-example.test.ts`; catalogue re-exported. Values: ISO 2768-1 table 2 as
  widely reproduced, not re-read against a copy this run. Tests: `src/shared/drawing-sizes.test.ts`
  ("radii and chamfers, ISO 2768-1 table 2", `iso2768EdgePlusMinusMm`). Not done: an internal radius
  is read on the same table (a text layer cannot tell them apart; the label names it); the angular
  table; C-notation chamfers.

- First article list, part 1 (2026-11-28, every plan, fai-form3-draft): each drawing PDF with text
  on the RFQ page has a "First article list (CSV)" link (`GET /rfqs/:id/files/:fileId/form3.csv`):
  a draft of the characteristic list AS9102 Form 3 holds, numbered in reading order so the numbers
  can be the balloon numbers. It lists toleranced dimensions (±, +a/-b, limits like 1.0005/1.0000,
  angles) with lower and upper limits, geometric tolerances (word or symbol, 0 to the tolerance),
  threads (UN, NPT, metric; accept/reject), surface finish (Ra, RMS, as a maximum), each numbered
  drawing note, and the MATERIAL and FINISH lines; "4X" or "2 PL" repeats a row as 4.1 ... 4.4. The
  general tolerance block is shown in the header, never applied to a bare number, and bare numbers
  (dates, scale, drawing numbers) are not listed. The columns are Form 3's characteristic columns
  (Char. No., Reference Location, Characteristic Designator, Requirement, Results, Designed /
  Qualified Tooling, Nonconformance Number, as on customers' published Form 3 templates) plus the
  limits, unit, how to record it and the text line; location, designator and results stay blank for
  the inspector, and the header says it is a draft to check against the drawing. Formula cells are
  defused. Why: the shops bets #2 and #4 sell to owe AS9102 reports on aerospace and defense orders,
  and listing and numbering characteristics is the slow step; rivals charge $25 to $500 a month for
  it (portfolio/monetization/bets.md, bet #2 "First article"). `src/shared/fai-characteristics.ts`,
  unit tests beside it, `test/worker/fai-form3.test.ts` (route, no-text refusal, tenancy).
- First article balloons (2026-11-28, every plan, fai-balloons): beside the CSV, the RFQ page has a
  "Ballooned drawing (PDF)" link (`GET /rfqs/:id/files/:fileId/ballooned.pdf`): the drawing with a
  numbered balloon beside each characteristic of the Form 3 draft, drafted from the same stored text
  as the CSV so a balloon's number is the CSV row's number (a "4X" feature, rows 4.1 ... 4.4, gets one
  balloon "4" at its callout). Positions come from the PDF's own text layer: `readPdfLayout` in
  `src/shared/pdf-text.ts` now tracks the CTM, text matrices, glyph widths (/Widths, a CID font's /W)
  and form XObject matrices, and each characteristic's requirement is found there in reading order
  (the k-th one with the same text takes the k-th place). A balloon sits just before the text along
  the text's own direction (vertical dimensions too), steps back along the line when it would overlap
  another, sits before a note's number, and reads upright on a page with /Rotate. The original file
  is not rewritten: the balloons are an incremental update (new page revisions whose /Contents wrap
  the original streams in q ... Q, then one stroked-digit stream, so no font or resource is added),
  written as an xref table or, for a PDF 1.5 file, a cross-reference stream. A characteristic whose
  text is not found gets no balloon (`X-Balloons-Unplaced` names them) rather than a guessed place; a
  file with none found, a scan or an encrypted file is refused with a reason. Checked by rendering
  with poppler (`pdftoppm`) on a Chromium-printed drawing (`test/fixtures/pdf/bracket-drawing-chrome.pdf`),
  an object-stream/xref-stream file and a rotated page. `src/shared/fai-balloons.ts`, unit tests
  beside it, `test/worker/fai-balloons.test.ts` (route, original bytes kept, balloon count equals the
  CSV's rows, scan refusal, tenancy). Why: auto-ballooning is what the first-article tools charge
  their higher tiers for (bets.md, bet #2 "First article": 1factory's $75 tier).

- First article list, drawing zones (2026-11-28, fai-drawing-zone, every plan): Form 3's Reference
  Location filled from the drawing's zoned border. `shared/drawing-zones.ts` takes the text runs
  that are one letter or one number in the page's edge bands (10% of the width or height) and keeps,
  per axis, the longest chain of consecutive labels on one line, in order and evenly spaced (within
  25% of the median gap), with and without I and O; the direction comes from the labels, so ASME
  (letters up from the bottom, numbers from the right) and ISO (down from the top, from the left)
  both read. A zone's edges are the midpoints between labels; a characteristic's zone is where the
  middle of its matched text lies (the balloons' own match, `placeBalloons`, now records `zone`), a
  repeat's rows share the callout's, and a multi-page file prefixes the sheet (`SH2 C4`). No grid,
  no zone: fewer than three labels, uneven or out-of-order labels, labels drawn as lines. The CSV
  writes the zone where the inspector entered none (`form3Csv`'s `zones`) and its Draft line says
  so; the inspection screen shows it as each Zone field's placeholder and offers "Fill N zones from
  the drawing's border" (`FaiSheetDto.zones`, `services/rfq/balloons.ts drawingZones`: PDFs up to
  20 MB, never throws). Tests: `src/shared/drawing-zones.test.ts` (a Chromium-printed two-sheet
  drawing, ASME and ISO borders, `test/fixtures/pdf/zoned-drawing-chrome.pdf`; hand-made layouts for
  I/O skipping, too few, out of order, uneven, labels away from the edges) and
  `test/worker/fai-balloons.test.ts` (zones on the sheet and in the CSV, the inspector's zone kept,
  none without a border).

- First article balloons for the inspector's rows (2026-11-28, every plan, fai-added-row-balloons):
  what the inspector says on the first article screen now reaches the ballooned drawing. A row they
  add (a basic dimension, a finish the reader missed) gets a balloon with its own number where its
  requirement, typed as the drawing writes it, is found in the PDF's text layer, after every drafted
  row has taken its place (so it never lands on one), and its zone from the border; a text too short
  to place safely (under three characters with a digit, six without) or not found is named in
  `X-Balloons-Unplaced`, and the row says "not found in the drawing's text: balloon it by hand" (or
  "found on the drawing") once saved (`FaiSheetDto.addedFound`). A drafted row marked "not a
  characteristic" gets no balloon, and its text keeps its place so no other balloon moves; a repeat
  ("4X") keeps its one balloon until every row is marked. The screen links the ballooned drawing.
  `placeBalloons`'s `BalloonOptions` in `src/shared/fai-balloons.ts`, `balloonOptions` in
  `services/rfq/balloons.ts`; tests: `src/shared/fai-balloons.test.ts` (Ra 63 on the bracket drawing,
  which the reader merges into the position frame's line, placed beside its text; a drafted row's
  text, a one-letter text and an absent text left unplaced; skips) and
  `test/worker/fai-balloons.test.ts` (a [2.000] BASIC title-block line: balloon, zone A2 on the sheet
  and in the CSV, the absent row in the header, the first row's balloon dropped). Why: a ballooned
  drawing missing the inspector's own rows had to be finished by hand, which is the work it saves.

- First article balloons from a click (2026-11-28, every plan, fai-click-balloons): "place on
  drawing" on a first article row opens the drawing, rendered in the browser by pdf.js
  (`pdfjs-dist` 6.4.299, Apache-2.0, loaded only when the picker opens:
  `src/client/components/drawing-picker.tsx`), and a click saves the spot as `FaiEntry.at`
  (0-based page and a point in that page's PDF user space, through pdf.js's `convertToPdfPoint`, so
  zoom and page rotation do not matter). The ballooned drawing draws that row's balloon exactly
  there, whether its text was found or not, ahead of a typed zone; a drafted row's text still takes
  its place in the search, so no other balloon moves. A click off the page or on a sheet the file
  lacks is ignored. The clicked spot's zone is offered for the Reference Location, the row says
  "ballooned where you clicked", and the picker shows the other clicked balloons and can remove the
  spot. Named in `X-Balloons-By-Click`, `BalloonResult.byClick` and `FaiSheetDto.byClick`. Tests:
  `src/shared/fai-click-balloons.test.ts` (the real two-sheet zoned drawing: an added row on sheet 2
  with its zone, a drafted balloon moved with the rest kept, click beats zone, off-page and missing
  sheet ignored, a too-short added row, the PDF written; the schema), `test/worker/fai-balloons.test.ts`
  (saved through the screen's API, the header, a bad spot refused) and
  `test/e2e/19-fai-click-balloon.spec.ts` (Chromium renders the drawing, a click on the outline's
  corner saves (420, 450) within 2 pt, the ballooned PDF names it, removed again). Why: a dimension a
  CAD export drew as lines has no text to find, and most borders' zones are too coarse to mark one
  feature; every paid ballooning tool lets the inspector place a balloon by hand.

- First article on a scanned drawing (2026-11-28, every plan, fai-scanned-drawing): a PDF that the
  upload read without error but that gave no text (a scan) now opens the first article screen
  instead of being refused. Nothing is drafted, so the screen says so and the inspector adds each
  characteristic, clicks its place on the drawing (pdf.js renders the scan as it does any PDF) and
  saves; the ballooned drawing draws those balloons where clicked, the Form 3 CSV carries the rows
  and results, and Forms 1 and 2 are drafted from the RFQ's part, the shop, the won quote and the
  quote's outside services (only the drawing's own notes are missing). The ballooned PDF of a scan
  with no clicked rows is refused with what to do. A CAD file, or a PDF whose reading failed, is
  still refused. `scannedDrawing` in `src/worker/services/rfq/balloons.ts`, `FaiSheetDto.scanned`;
  the RFQ page shows "Inspect first article (scan: rows by hand)" beside the "likely a scan" note.
  Tests in `test/worker/fai-balloons.test.ts` (the scan fixture opened, two added rows clicked and
  judged, the ballooned PDF's header and its original bytes first, the CSV's rows, the forms; the
  predicate). Why: shops get many customer drawings as scans of old prints, and those were the ones
  the screen turned away; OCR of the scan is the next step, so rows need not be typed.

- Leader lines for clicked balloons (2026-11-28, every plan, fai-click-leaders): a clicked balloon was
  drawn centred on the click, and balloons are filled white, so it covered the very dimension or
  symbol the inspector clicked. Now the click is the leader's end: `besideClick` in
  `src/shared/fai-balloons.ts` puts the balloon on the nearest of three rings (2.4, 3.6 and 5 radii)
  around the spot, trying twelve directions with up-and-right as the sheet is displayed first (the
  page's /Rotate is applied), keeping on the page and taking the place clearest of the page's text,
  the balloons already placed and their leaders' ends. `balloonStream` draws a line from the
  balloon's edge to the spot with a small dot on it, before the balloons, so a balloon covers its
  leader's root. On a page too small for any ring the balloon goes on the spot as before.
  `BalloonPlacement.leader` carries the spot; the zone stays the click's (the feature's), not the
  balloon's. Tests: `src/shared/fai-click-balloons.test.ts` (on the real two-sheet drawing the
  balloon sits between 2 and 5 radii from the click with its leader there; up-right on a clear page;
  turned with /Rotate 90; off text and off an earlier balloon; inside the page at a corner; on the
  spot on a 12 pt page; the stream's line from the edge, the dot, the disc drawn after). Checked by
  eye: the fixture rendered with pdftoppm, two clicks 5 pt apart give two balloons on either side,
  each with its own leader. The marketing page's limit ("no leader lines yet") was rewritten to say
  text-placed balloons still have none.
- First article balloons from a typed zone (2026-11-28, every plan, fai-zone-balloons): a row whose
  text is not in the PDF's text layer (a dimension a CAD export drew as lines, an added row typed
  differently, a text too short to search) gets its balloon in the zone the inspector typed as its
  Zone / Reference Location, when that sheet's border has readable zone labels. The typed zone is
  read loosely (`parseZone` in `src/shared/drawing-zones.ts`: "C4", "c-4", "4C", "SH2 C4", "Sheet 2,
  C04"); on a multi-sheet file the sheet must be given, and anything else ("view A", "B3-B4") stays
  the inspector's text with no balloon. The zone's rectangle runs halfway to each neighbouring label
  (`zoneCell`); the balloon goes at the spot of a 9 x 9 search over the zone's inner part farthest
  from the page's text and from balloons already placed, ties to the zone's middle (`placeInZone` in
  `src/shared/fai-balloons.ts`), after every row found in the text has its place, so none moves. It
  marks the zone, not the feature, so it is named in `X-Balloons-By-Zone` and `BalloonResult.byZone`,
  and the row says "ballooned in zone C4, not at the feature: check it on the ballooned drawing"
  (`FaiSheetDto.byZone`); a row not found and with no zone typed now says to type one. A row found in
  the text keeps its place whatever zone is typed. Tests: `src/shared/fai-zone-balloons.test.ts`
  (typed forms, cell bounds, the real two-sheet zoned drawing: SH1 C5 inside its zone and clear of
  balloons, SH1 C4 clear of the 1/4-20 note, ISO sheet 2's F1, two rows typed into one zone
  staggered, no sheet on a two-sheet file refused; a hand-made sheet where a drafted dimension has no
  text) and `test/worker/fai-balloons.test.ts` (an added row typed "b-3" through the screen, the
  header and the CSV; "view A" unplaced). Why: on CAD exports that draw dimensions as geometry, the
  text reader finds few rows, and those were the drawings still ballooned entirely by hand.

- First article results, part 2a (2026-11-28, every plan, fai-results-screen): "Inspect first
  article" beside the CSV link opens the drafted list as a screen
  (`/app/:orgId/rfqs/:rfqId/files/:fileId/first-article`, `GET`/`PUT
  /rfqs/:id/files/:fileId/first-article`, estimator to save, viewer to read). Per row the inspector
  enters the zone, the key characteristic designator, the result (one or several readings), tooling
  and a nonconformance number, marks a false read "not a characteristic" (kept, not counted), and adds
  rows the text missed (requirement, limits, unit, measured or accept/reject), numbered after the
  draft. Each row is judged as they type, by the same code the server and CSV use
  (`src/shared/fai-results.ts`): every reading within the limits (inclusive) accepts, any one outside
  rejects and says which limit; a checked row needs accept or reject in words; an unreadable result
  stays open, never accepted; a reject without an NCR keeps the sheet incomplete. Saved per drawing
  file (`fai_inspections`, migration 0045), keyed by characteristic number (the draft is re-read from
  the file's text, which does not change). Once saved, the Form 3 CSV carries the results, a summary
  line, and a Verdict and Why column. Why: listing was the first slow step; judging 100+ rows by eye is
  the second, and a reject without an NCR is what gets a report sent back. Unit tests in
  `src/shared/fai-results.test.ts`, routes in `test/worker/fai-form3.test.ts`.

- First article Forms 1 and 2, part 2b (2026-11-28, every plan, fai-forms-1-2): the first article
  screen has a "Forms 1 and 2" card and a CSV (`GET /rfqs/:id/files/:fileId/first-article/forms`,
  `.../forms-1-2.csv`). Form 1 is filled from the RFQ's part (number, name, revision), the drawing's
  title block (drawing number and revision, "DWG NO: BRK-1001 REV B"), the shop's name and the PO
  number of the RFQ's won quote, each field saying where it came from; the serial number, report
  number, supplier code, process reference and signatures stay blank and say who fills them. Form 2
  lists every material, special process and functional test the drawing's text calls up, in Form 2's
  order: each specification found (AMS, AMS-QQ, MIL, QQ, ASTM, AWS, NAS 410) with the type, class,
  method or grade written after it, named by its family when the line has no process word (AMS 2700
  is a passivation, AMS 2759 a heat treat, ASTM E1417 a penetrant inspection), and the RFQ part's
  material and finish added where the drawing's text lacked them. A material or process with no
  specification on the drawing is flagged, never given a guessed one; drawing standards (ASME Y14.5,
  ISO 2768) are listed apart, not as Form 2 rows; a "PLATE" that is stock on the material line or a
  title is not read as plating. `src/shared/fai-forms.ts` (unit tests beside it),
  `src/worker/services/rfq/fai-forms.ts`, `test/worker/fai-forms.test.ts` (won-quote PO, CSV,
  scan refusal, tenancy). Why: Form 2 missing a process called up in a note is a common reason a
  report comes back, and re-reading the drawing for every spec is the slow part of it.
- First article Form 2 entries and outside services, part 2b (2026-11-28, every plan,
  fai-form2-outside-services): the part's finishing steps marked "outside service" on the rate card
  are matched to Form 2's process rows by process name (the rate card's general "Anodize" or
  "Plating" covers the drawing's "Hard anodize" or "Zinc plate"), and the row says "Outside service
  on the quote: Anodize - Acme"; a step the drawing's text did not call up is added as its own row
  with no specification and a check (the part needs that certificate, or the drawing was misread);
  a step whose name is no known process ("Laser mark") is listed under the table, not placed. The
  card's Special Process Supplier Code, Customer Approval Verification and Certificate of
  Conformance Number (a test's procedure and acceptance report numbers) are typed per row and
  saved per drawing file (`PUT /rfqs/:id/files/:fileId/first-article/forms`, estimators only,
  table `fai_form2`, migration 0046), keyed by the row's kind, name and specification so an entry
  stays on its row when rows above it change; rows the draft no longer has are dropped. The CSV
  fills those columns and gains "Outside Service on the Quote". `placeOutsideServices`,
  `keepForm2Entries` in `src/shared/fai-forms.ts` (unit tests beside it); the worker test covers a
  foreign shop's finishing-op id on the part (never read), the save, the CSV and tenancy.
- First article Form 2 vendors and supplier codes from the rate card (2026-11-28, every plan,
  fai-outside-vendor-codes): an outside-service finishing step on the rate card carries its vendor
  ("Acme Plating") and the customer's approval code for that vendor (Form 2's Special Process
  Supplier Code), on the add form or later through the row's "Vendor" button (`vendor`,
  `supplier_code` on `finishing_ops`, migration 0047; owners and admins only, 120 characters each).
  On Form 2 the step reads "Anodize - Acme Plating", and a special process row it matches (or adds)
  gets the code: it fills the row's supplier code box ("from the rate card") and the CSV wherever
  none was typed, and a typed code wins, so a customer that approves the vendor under its own code
  is entered once on that report. Two vendors on one row join their codes ("A1; B2"). A spreadsheet
  import that touches the step keeps both. `placeOutsideServices` and `withRateCardCodes` in
  `src/shared/fai-forms.ts` (unit tests beside it); the worker test covers the add, the edit, the
  fill, a typed code winning in the CSV and a too-long code refused. Not yet: vendor and code columns
  in the rate-card spreadsheet import and export (a "Vendor" header still reads as the outside
  flag), and clearing a card's code on one report other than by typing "N/A".

- First article rows from a scanned drawing by OCR (2026-11-28, fai-scan-ocr). A drawing PDF with no
  text layer shows "Read the scan" on the first article screen: each sheet (up to 10) is rendered by
  pdf.js at about 300 dpi (less on a large sheet, inside a 16-million-pixel canvas) and read by
  Tesseract 5 in WebAssembly with the English LSTM model, served by the app under /ocr/ (vite.config.ts
  `ocrAssets`, the same setup as PayApps' scanned SOV import), so the drawing never leaves the
  browser and no CDN is fetched (the e2e checks every request stays on the app's origin). The words
  are laid out as lines and run through the same drafter as text-layer drawings
  (`src/shared/fai-ocr.ts` `draftFromOcr`); each proposed row carries the point of its callout's
  first word in the page's PDF space, so once the inspector ticks and adds rows, they are added rows
  with a clicked spot and the ballooned PDF, Form 3 and Forms 1 and 2 follow with no server change.
  Rows with a word Tesseract was under 60% sure of are marked; two misreads seen on a real scan are
  put right and marked ("@.201" is "Ø.201"; a lone "+.005" or "£.005" after a bare number, with no
  minus side, is "±.005"); a second read offers only rows not already on the screen. Tested on
  `test/fixtures/pdf/bracket-drawing-scan.pdf` (the bracket drawing printed to a noisy, blurred,
  0.4°-turned 200 dpi JPEG) with the real engine in Node (`fai-ocr.test.ts`) and in Chromium
  (`test/e2e/20-fai-scan-ocr.spec.ts`): 11 of the 12 rows the text-layer copy drafts (the missing one
  the vertical "2.200 ±.005") plus "Ra 63", which the text-layer draft of the same drawing does not
  list; "POSITION Ø.010 A B C" reads without its datums.
- First article zones on a scanned drawing (2026-11-29, fai-ocr-zones, every plan). A scan has no text
  layer, so the border's zone letters and numbers were never read and every OCR-drafted row came in
  with a blank Zone (Form 3's Reference Location). Tesseract's sparse read of the whole sheet skips
  the labels: each is one glyph alone between two frame lines, and on the zoned test scan it read
  none of the 24. Now the upright read of each sheet also reads its border
  (`src/client/lib/ocr.ts` `readBorder`): `src/shared/zone-labels.ts` makes the rendered sheet black
  and white, finds the glyph-sized marks (4 to 30 points tall, not much wider than tall; frame lines
  followed to their end and dropped; two marks side by side joined as a "10") in the outer 10% of
  each side, and copies each mark's own pixels, and nothing near it, onto a white tile (a PGM, which
  the engine's image library reads in the browser and in Node alike) read as one line of capitals
  and digits. Cut out clean, all 24 read right in Node at 200 dpi; cropped from the picture with the
  frame lines in the crop, 4 of 24 were misread or empty, and each edge band read as one block lost
  most of them. The reads go to
  `zoneGridFromLabels` (`drawing-zones.ts`, the text-layer reader's own rules: a run of consecutive,
  evenly spaced labels on one line per axis), which now also merges both edges' runs when together
  they make one longer run, so a label misread on the top edge is filled from the bottom one; and a
  point beyond the labels read gets no zone (`zoneWithin`) rather than the nearest label's. Each
  proposed row's zone is where the middle of its words lies, as the text-layer reader names it; the
  scan reader shows it ("on its callout, sheet 1, zone C4") and adding the rows fills each row's
  Zone unless one is typed, "SH2 C4" on a drawing of several sheets. Measured on
  `test/fixtures/pdf/zoned-drawing-scan.pdf` (the zoned drawing's sheet 1 as a noisy, 0.4°-turned
  200 dpi scan): the grid A to D by 8 to 1, and "4.000 ±.005" D7, "1/4-20 UNC-2B" C4, both "2X Ø.250"
  rows B3, the zones the Chromium original's text layer gives; with the real engine in Node
  (`src/shared/zone-labels.test.ts`) and in Chromium (`test/e2e/20-fai-scan-ocr.spec.ts`, the
  saved rows' Zone). A border drawn as lines on a PDF that has a text layer is read since
  2026-11-29 (fai-stroked-zones, above).
- First article zones from a border drawn as outlines (2026-11-29, fai-stroked-zones, every plan). A
  CAD export often outlines its border's lettering, so the PDF's text layer carries the callouts but
  not the zone letters and numbers: the text reader found no grid and every row's Zone stayed blank,
  and the OCR border read only ran on scans. Now the sheet tells the screen which of the first ten
  sheets have no grid from their text (`bordersUnread`), and "Read the border's zones" renders just
  those sheets with pdf.js and reads each border mark alone with the same engine and code a scan's
  border uses (`src/client/lib/ocr.ts` `readBorders`; the sheet's own text is not read again). The
  grid is saved with the sheet (`fai_inspections.grids`, migration 0049; validated by
  `zoneGridSchema`: 3 to 26 single letters and 3 to 50 numbers, each with its position, sheets 0 to
  9; a later save merges over it sheet by sheet, a scan keeps none), and every zone reader on the
  server takes it where the text gives none (`sheetGrid` in `src/shared/drawing-zones.ts`): the
  rows' zones offered by "Fill zones", Form 3's Reference Location and the balloons placed by a
  typed zone. The text's own grid always wins. Fixture: `test/fixtures/pdf/zoned-drawing-outlined-border.pdf`
  (callouts as text, border labels as DejaVu Sans outlines; `scripts/fixtures/stroked-border-drawing.py`
  and `.mjs`). Tests: `src/shared/fai-saved-grids.test.ts` (no grid from the text, the four callouts
  in D7, C4, B3 and C6 from a saved grid, a typed zone ballooned on it, the text winning, the
  schema), `test/worker/fai-balloons.test.ts` (save, keep, CSV, a bad grid refused) and
  `test/e2e/22-fai-outlined-border.spec.ts` (Chromium, the real engine: the read says "zones A to D by
  1 to 8", and the saved rows' zones are D7, C4, B3 and C6). Not done: labels drawn as single-stroke
  lines (Hershey-style CAD fonts) are tested only through the scan path's mark finder, and a border
  read is offered only for sheets whose text has no grid at all, not for one whose text grid is
  partial.
- First article OCR reads text running up the sheet (2026-11-29, fai-ocr-vertical). Tesseract's
  sparse mode reads only text that runs across, so the scan's vertical "2.200 ±.005" (a part's
  height, dimensioned up the sheet as drawings do) was never drafted. Each sheet is now read twice
  (`src/client/lib/ocr.ts` `readSheet`): upright, and turned a quarter clockwise by pdf.js
  (`getViewport({ rotation: rotate + 90 })`, whose `convertToPdfPoint` maps the turned pixels back to
  the sheet, so balloons land on the text whichever way it was read). Turned, everything the upright
  read had runs up and comes back as noise (about 25 lines on the bracket scan), so
  `src/shared/fai-ocr.ts` `turnedLines` keeps a turned line only when it has a digit, its words
  average 70% confidence or more, and none of its words is half covered by words the upright read
  was sure of. Covered, not touched: upright, the vertical text comes back as a small sure fragment
  of its own (its "±" read as "+" by Tesseract in Node and as "+H" in Chromium at 300 dpi), and the
  first version of the rule, any overlap, dropped the dimension in the browser while the Node test
  passed. Measured on `bracket-drawing-scan.pdf`: one turned line kept of about 25 in Chromium, the
  dimension drafted as "2.200 ±.005" (2.195 to 2.205, marked unsure, its "+" put right as "±"),
  spotted at the text's foot; the e2e now asks for it, and the Node test runs the real engine on the
  scan turned and checks nothing is drafted twice. A read takes about twice as long (two passes a
  sheet). Text running down the sheet (turned the other way) is not read; no drawing in the fixtures
  prints it.

- Controlled data on an RFQ (2026-11-29, rfq-controlled-data). The Terms ("Controlled data") ask
  shops not to upload CUI or ITAR/EAR technical data, and nothing checked for it; a buyer's packet can
  carry a CUI banner the estimator never scrolled to. `src/shared/controlled-data.ts` reads the
  subject, email text and every file's text for CUI banners (`CUI`, `CUI//SP-CTI`, the long form,
  FOUO, NOFORN), ITAR and EAR notices (the acts, 22 CFR 120-130, 15 CFR 730-779, an ECCN, "whose
  export is restricted"), and DoD distribution statements B to F ("stop"), and for EAR99, DFARS
  252.204-7012, -7019/-7020, -7021/-7025, CMMC levels and NIST SP 800-171 ("check"). Capitals only for
  the acronyms (Italian "cui" is a word), and a phrase that says the opposite ("No ITAR", "non-CUI",
  "CUI: none", Distribution Statement A) never stops. `RfqDetailDto.controlled` carries the marks; the
  RFQ page's "Controlled data" card lists each with its line and what it means, offers "Remove
  <file>" and "Remove email text" (`DELETE /rfqs/:id/files/:fileId`, which deletes the stored bytes,
  the row, its first-article sheets and parts' geometry links, and `DELETE /rfqs/:id/body-text`,
  estimators and up), and for a flow-down links the free CMMC levels guide and the CMMC workspace (bet
  #4, same buyers). A "stop" mark keeps the RFQ away from the model: "Extract" uses the rule reader,
  counts no allowance and says why (`CONTROLLED_RULES_NOTE`). It reads words, not intent: the card and
  the marketing site's CMMC page say a file with no marking can still be controlled. Tests:
  `src/shared/controlled-data.test.ts` (10, legends, negations, false friends) and
  `test/worker/controlled-data.test.ts` (5, the model never called on a CUI-marked RFQ, removal by an
  estimator and not a viewer, the download 404 after). Next, if shops ask: the same scan at email
  intake, so a marked emailed RFQ is flagged in the list and the notification; a scan of OCR'd scans
  (today only the converter's text layer is read).

- **Prices for parts that cost cents (2026-11-30, ROADMAP Next #18).** A break priced under $1 each
  at a quantity divisible by 10 is priced to the tenth of a cent (`unitPriceMills` on the break,
  `shared/costing.ts`), so the total is exactly quantity × price each and rounding adds under a tenth
  of a cent a part instead of up to a cent (on the stamping guide's 15.392-cent bracket at 50,000:
  $4.18 on the line, where whole cents added $304.18, about 4%). Other breaks, and breaks saved before,
  stay in whole cents; `unitPriceCents` is still set (rounded up) for whole-cent readers. The price
  each prints as "$0.154" with "$154.00 per 1,000" beside it on the quote screen (tooltip), the PDF (a
  note under the table), the customer's acceptance page, the accepted-quote email, the cover-note facts
  and the QuickBooks preview. QuickBooks: the import CSV carries a three-decimal rate; the API sends
  quantity and amount without a unit price for such a line (QuickBooks shows amount ÷ quantity), since
  `packages/qbo-sync` takes whole-cent rates. `breakTotalAddsUp` replaces the two "total = unit ×
  quantity" checks. Tests: `src/shared/costing.test.ts` (hand-checked 11.875-cent part: $0.119, $119.00
  a 1,000, an odd quantity left in cents), `currency.test.ts`, `qbo-invoice.test.ts`; the stamping
  guide's mirror (`apps/jobshop-site/src/site/rush-example.ts`) follows the engine and its page now
  shows both roundings. Next, if shops ask: a shop setting to keep whole cents, or a price per 1,000 as
  the line's own unit.

## Next

3. **launch** (first deploy done 2026-11-27, run 46013246899; the run on
   `jobshop-quote.marisstella.app`, 46018975911, and `push: branches: [main]` done the same day, see
   Status; still open: inbound RFQ email and R2 below, AI and Paddle are the owner's) Operator and contact email are filled in and launch is agent-approved
   (`docs/legal/OPERATOR.md`, 2026-11-26); the deploy workflow is ported to oss-monorepo
   (`.github/workflows/priv-jobshop-quote-deploy.yml`, 2026-11-27, main-only, on push since the same day; its first run
   has its launch review, `docs/LAUNCH-REVIEW.md`, 2026-11-27; R2 no longer blocks it, since without the
   bucket files are kept in D1's `file_blobs`, `src/worker/ports/file-store.ts`, 2026-11-27, and on a
   free D1 that is 500 MB per database, so add R2 edit to the token before shops fill it); run `jobshop-quote-deploy` once, onboard the sender domain,
   pick `JOBSHOP_DOMAIN`, and add `push: branches: [main]` (docs/DEPLOY.md, "Before strangers sign
   up"). Inbound RFQs: set `JOBSHOP_INBOUND_EMAIL=on` and `CLOUDFLARE_EMAIL_ROUTING_TOKEN` (item 8).
4. Billing, part 4 (the RFQ page's 80%/100% banner for every member done 2026-11-25; the deploy
   workflow's Paddle catalog sync was already in `jobshop-quote-deploy.yml`, and since 2026-11-28 it
   reads the owner's shared Paddle key and sets up the notification destination and the `/pay`
   checkout page with its client-side token, as PayApps' does (jobshop-checkout-page, docs/BILLING.md;
   left for the owner: approve the host in Paddle, then `JOBSHOP_BILLING_PROVIDER=paddle`); the "you are at 100%"
   note on the New RFQ form itself done 2026-11-26; the per-RFQ "this package needs N reads and M
   are left" note before submit, pages counted in the browser by the worker's rule, done
   2026-11-26, docs/BILLING.md; the RFQ page already shows what the next read will count): splitting a
   large packet into one RFQ per part, if shops ask for it.
5. Geometry: `packages/cad-features` is wired in (`CadFeaturesGeometry`: STEP solids and ASCII DXF
   flat patterns, per-field confidence and flags shown on the RFQ; a solid's box pre-fills the blank
   and, with exactly one machine with a measured removal rate, a "Rough from CAD" operation; a DXF
   pre-fills "Cut from DXF" and "Bend from DXF" operations from the cut length, pierces and bend
   lines at the shop's cut speed, pierce seconds and seconds per bend, done 2026-11-25; a STEP solid's
   hole locations, counterbores counted once and bores over 1 in left out, pre-fill "Drill from CAD"
   at the machine's seconds per hole, done 2026-11-25; plus each hole's depth at the machine's drill
   feed in in/min, deep holes over 3×D counted in the label, done 2026-11-25; tapping: the estimator
   ticks which drill-sized hole sizes are threaded on the RFQ review and the quote adds "Tap from
   CAD" at the machine's seconds per tapped hole, done 2026-11-25). Next: tap size and pitch per
   ticked size (a per-size time, or rigid tapping from pitch and rpm) if one time per hole proves
   too coarse; drill feeds by material (rate card "Drill feeds by material", one in/min per
   drilling machine and material row, overriding the machine's default feed; a machine with a feed
   for the line's material becomes the drilling machine, done 2026-11-25; the same rows in the
   rate-card spreadsheet import/export done 2026-11-26; next: a split by diameter if one feed per material proves too
   coarse); peck time for deep holes (per-machine peck depth ×D and seconds per peck, done
   2026-11-26; next, if shops ask, a peck depth that shrinks with depth, G83 with a decreasing Q); a per-sheet
   material priced by nest yield (the sheet-metal blank from the DXF's flat size × the material row's
   sheet thickness done 2026-11-25; cut speed per material and thickness, and its CSV
   import/export from a cut chart, done 2026-11-25; parts per sheet from a rectangular nest of the
   flat pattern on the row's sheet width, length and nest gap, done 2026-11-26, `src/shared/nest.ts`,
   docs/ARCHITECTURE.md; next, if shops ask: the nest count offered on the quote line when the
   material is changed there (done 2026-12-06 with the drawing: "Use N per sheet"), a nest drawing on the quote (done 2026-12-06, `nest-drawing`), and true-shape nesting for L-shapes and
   rings); STL done 2026-11-26 (binary and ASCII meshes:
   box, area, and the volume of a closed mesh; an STL has no units, so it is read in assumed mm at
   low confidence, which suggests nothing, until an estimator picks millimetres or inches on the
   RFQ page and the file is measured again in that unit; the same chooser serves a DXF with no
   `$INSUNITS`); IGES done 2026-11-26 (ASCII fixed-format 5.x: units from the Global section,
   the box from trimmed faces (144/143 and 186 B-rep faces), measured by their model-space edges and,
   for B-spline faces, a grid kept inside the (u, v) trim loops, so an oversized trimmed plane does
   not inflate it; a curved face that may reach past what was measured flags
   `bbox-may-underestimate` with the most it can be off per axis, from the control points or the
   full sweep; no volume, ask for STEP; packages/cad-features/README.md, "IGES"); IGES holes done
   2026-11-26 (192, 120 and B-spline cylinders grouped by axis like STEP, a hole told from a boss by
   rays along the axis, checked on Open CASCADE's own trimmed, B-rep and NURBS output; the hole
   locations feed "Drill from CAD"; packages/cad-features/README.md, "IGES holes"); next: IGES
   from another exporter (SolidWorks, NX), cross holes through round parts, the
   parent-matrix rule checked against a real exporter's file, and holes from an STL mesh (cylinder
   fitting) if shops send STL for machined parts; removal rates by material (done 2026-11-25; from a CSV in the rate-card import
   done 2026-11-26). Hardening
   (size threshold done 2026-11-25): a queue consumer that measures large files in the background
   if shops find the Measure click a chore; real 10-15 MB STEP files timed in workerd, done
   2026-11-27 (docs/GEOMETRY-LIMITS.md: CPU is fine, memory is the limit, files over 6 MB are not
   measured); next, if shops send assemblies over 6 MB: free each body's sampled edges as it is
   done (`Sampler.cache` in step.ts), or measure large files in a container with more memory.
6. Email the quote, part 4 (signature, the estimator's copy and threading into the RFQ email done
   2026-11-25; the RFQ's own `References` chain kept ahead of its Message-ID, done 2026-11-26,
   docs/EMAIL.md): a per-estimator signature line if shops ask for one beyond the shop-level block.
8. Inbound RFQ email, part 2 (the quote email threaded to the customer's RFQ, and the optional
   per-shop sender allowlist with the last refused senders and an "Allow" button, done 2026-11-25;
   routing as code done 2026-11-26: a catch-all is apex-only, so addresses are `rfq+{token}@` on
   `rfq.marisstella.app`, matched by one literal rule with subaddressing, applied by
   `scripts/email-routing.mjs` from the deploy with `JOBSHOP_INBOUND_EMAIL=on`, docs/EMAIL.md
   "Routing as code"). Owner: the routing token and the variable. The sender check that reads
   Cloudflare's `Authentication-Results` (a listed address counts only when DMARC, an aligned
   DKIM signature or SPF backs it; a DMARC failure noted on unlisted shops' RFQs) is done
   2026-11-25 (docs/EMAIL.md, "Sender checks"). Next: check it against a real message through
   Email Routing once the inbound domain is live (the parser follows Cloudflare's documented
   example and RFC 8601; the live header's exact properties are not yet seen).
9. Routings, part 4 (suggestions from material and description done 2026-11-25): learn from which
   suggestion the estimator picked, if shops use them; match material by family ("6061" plate vs
   bar) rather than the exact rate-card row (done 2026-11-25: `materialFamily`; next, if shops ask,
   a family the shop sets per row when its names carry no grade). Repeat parts, part 4 (the stale label and the
   "won before at a different revision" prompt with both RFQs' files done 2026-11-25): a
   side-by-side drawing viewer in the app, if opening the two files in tabs proves a chore.
10. Win/loss analytics, part 4 (by estimator, by month, the CSV, and by routing and part family
    done 2026-11-25; the shop's own time zone for month edges done 2026-11-26, and for the dates
    printed on quotes, valid-until days, expiry and the expiry email's "tomorrow", done
    2026-11-26; and for the dates the app's pages print, the quote log, the RFQ list, "Sent" on a
    quote, part history, won-price dates and invite expiry, done 2026-11-26, `useShopDay`; routing
    rows from the routing a line was built from done 2026-11-26: `quote_lines.routing_ids`,
    migration 0030, set by "Use routing", "Add after", saving a routing from the line and updating
    one from it, carried by revisions, pre-fills and copied lines, "Routing since deleted" for a
    routing deleted since, older lines still matched by operations; docs/ARCHITECTURE.md, rule 11).
    The line shows which routing it is recorded as built from, and the estimator can take one off
    or clear the record, done 2026-11-26 (`recordedRoutings`, `withoutRouting` in
    `src/shared/routings.ts`; an emptied record counts under "No saved routing";
    `test/e2e/10-routing-record.spec.ts`). Next: whatever the first shops ask of the report.
11. Rate-card import, part 3 (settings from the same sheet done 2026-11-26: "Shop settings" in the
    import reads label/value rows anywhere on the sheet, so a block of markups above the machine
    table imports in one paste; "Markup" alone, "Margin" and "Minimum order" are left out with the
    reason, never mapped to the nearest setting; the export reads back unchanged;
    `src/shared/settings-import.ts`; the whole card as one .xlsx, a tab per kind, done 2026-11-26,
    `src/shared/rate-card-workbook.ts`; the default lead time and the quote terms as text rows, line
    breaks kept, and "(none)" to empty either, done 2026-11-26: a number setting refuses "(none)"
    and says what to write, "Payment terms" and "Lead time (days)" are left out with the reason, and
    a terms cell an unquoted CSV comma split is refused rather than cut). Currency, part 1 done
    2026-11-26: one currency per shop on the rate card (`shop_settings.currency`, twelve
    two-decimal ISO 4217 codes, null is USD; `src/shared/currency.ts`), printed on every page, the
    costing basis, the quote PDF ("Prices in EUR" once chosen; the PDF writer now carries `€` and
    `£`), the cover-note facts, the revision's change lines and the expiry email; the cover-note
    guard refuses a price in any listed currency; labels like "$/hour" follow it; nothing converts.
    The rate-card import reads `€`, `£`, `CA$`, `kr`, `zł` and ISO-code cells and headers in the
    shop's currency and refuses an amount or a money column marked in another, naming both (a bare
    `$` fits any dollar or peso shop), done 2026-11-26 (`splitCurrencyMark`, `headerCurrencyMark`;
    the settings sheet's minimum line charge too; docs/ARCHITECTURE.md, the currency paragraph).
    Next: several currencies in one shop (a quote's own currency with a typed rate) if a shop asks.
12. E2E suite, part 3 (part 1 done 2026-11-25; part 2 done 2026-11-26: a STEP file attached to
    an RFQ and measured by the real parser, its blank on the quote line, the quote email recorded
    offline, a revision and its changes view with the PDF summary, an invited estimator's role
    limits in the page and the API, and the rate-card spreadsheet import with an update).
    A DXF flat pattern's cut, bend and sheet-blank suggestions, measured by the real parser, and
    the win/loss CSV download are done 2026-11-26 (`test/e2e/08-dxf-and-csv.spec.ts`). A drawing
    PDF attached is done 2026-11-26 (`test/e2e/09-drawing-pdf.spec.ts`): the offline converter
    reads a real PDF's text (`src/shared/pdf-text.ts`: page tree in order, Flate content streams,
    object streams, ToUnicode maps for Chromium's and LibreOffice's subset fonts, title blocks drawn
    as form XObjects), so the material and finish an email leaves out come from the drawing with
    its line as the source; a PDF that gives no text (a scan) is flagged on the RFQ page ("no text
    read from it, likely a scan"). The same pass fixed page counting for object streams with an
    indirect `/Length` of two or more digits (the regex backtracked to a length of 1). Next: check
    production's Workers AI `toMarkdown` on a scanned drawing once a shop sends one (whether it
    returns OCR text or nothing decides whether the scan note shows in production).

13. QuickBooks Online, part 2 (part 1 done 2026-11-26, docs/QUICKBOOKS.md; the shop's own item
    and income account done 2026-11-26; the import file for shops without the connection done
    2026-11-28; several won quotes in one file, CSV or IIF, done 2026-11-30, quickbooks-invoicing-batch): an item per part family if shops ask, class and location for
    Plus and Advanced companies, and an estimate at "Mark sent" for shops that keep quotes in
    QuickBooks too; then, if shops ask, payments read back to mark the job paid.
14. Quote follow-up, part 3 (part 1 done 2026-11-26; part 2, the follow-up email drafted from the
    quote and sent threaded, done 2026-11-28; win rate by follow-ups logged and days to decision on
    the Win/loss page done 2026-12-01, win-rate-by-follow-ups; the shop-level follow-up template, with
    "Save as the shop's template" on the form, done 2026-12-01, quote-follow-up-template; the template
    and the signature in the settings spreadsheet done 2026-12-06, settings-sheet-template-signature;
    the later follow-up template done 2026-12-06, quote-follow-up-later-template, and in the settings
    spreadsheet, settings-sheet-later-template): more follow-up wording, if shops ask.
15. Material price lists, part 2 (part 1 done 2026-11-27: price dates, history, the stale-price
    warning, "New price"; "quotes this changes" done 2026-11-27; the supplier's sheet with supplier,
    date, the move per row and the quotes each change touches done 2026-11-27, part 2b): the
    supplier and date read from a title block on the sheet ("Supplier:", "Effective:") instead of
    typed, if shops' sheets carry them; rows matched by grade and size when the sheet's names differ
    from the card's (an alias per material), if shops ask; a list of stale materials and moved
    quotes in the weekly or morning email if shops ask.

15. Material price lists, part 2 (per-foot pricing done 2026-11-27; prices per cwt and per metre
    kept exactly done 2026-11-27, part 2c; the bar setup edited in place done 2026-11-27, part 2d):
    "quotes this changes" listing open quotes priced with another bar setup too (today only the
    draft line says so), if shops ask; several bar lengths per material (12 ft and 20 ft random lengths)
    with the cheapest whole-bar mix, if shops ask; a supplier's PDF price list read into the import
    preview, if shops send them.

16. Tolerance check, part 3 (part 2 done 2026-11-28: the note on the quote line, fits at the
    callout's size, limit dimensions; ISO 2768 at the size written with the class done 2026-12-01,
    iso-2768-at-size; at the drawing's untoleranced dimensions done 2026-12-01,
    iso-2768-drawing-dims): the tolerances read from a drawing PDF's dimension text (not only the labelled
    tolerance line; `fai-characteristics.ts` already finds them), and band limits an admin can set per
    shop, if shops ask.

17. First article list, part 2b (part 1, the results screen, part 2a, balloons on a copy of the
    drawing PDF, the drawing zone from the border's labels, and Forms 1 and 2 drafted, done
    2026-11-28; Form 2's entries saved per row and the quote's outside services on it, done
    2026-11-28; the vendor and its approval code saved on the rate card's outside-service step and
    filled into the row, done 2026-11-28; vendor and code columns in the rate-card spreadsheet
    import, export and workbook, done 2026-11-29, rate-card-vendor-columns); results for more than one
    part per sheet done 2026-11-29 (fai-multi-part-results: up to 10 serial numbers per sheet, a
    result per part per row, each part judged alone and the row rejecting by part name, per-part
    counts, a Results column per serial number in the CSV, the serial numbers on Form 1); a
    nonconformance number per part done 2026-11-29 (fai-nc-per-part: `partNcr` on the entry, the
    row's number standing for every rejecting part without its own, the reason naming the parts
    still without one, a Nonconformance Number column per serial number in the CSV, moved with its
    part when one is taken off); the ballooned PDF's document title naming the drawing and the sheet's serial numbers done 2026-11-29 (fai-ballooned-title: a new Info /Title as a UTF-16 hex string, the drawing's other Info entries kept). Zones: a border
    whose labels are drawn as outlines on a PDF with a text layer, read by OCR in the browser and
    saved with the sheet, done 2026-11-29 (fai-stroked-zones); next, if shops send them: a sheet whose
    text gives part of a grid (one axis as text, the other outlined) (a clicked row's zone is read
    at the click since 2026-11-28, fai-click-balloons). Balloons: a text-placed balloon that had to step past
    the balloons already there (a notes block, a title block) or was pulled in at the page's edge
    has a leader back to the gap before its callout since 2026-11-29 (fai-text-leaders: on the
    test bracket, note 2 and the FINISH line); next, if shops ask, a leader from a text-placed
    balloon to a feature far from its callout without a click (clicked balloons have leaders since
    2026-11-28, fai-click-leaders, and are the way to point at a feature today), and balloons on a scanned drawing
    (rows found in the text are ballooned since 2026-11-28, fai-added-row-balloons; rows with a
    typed zone in that zone, fai-zone-balloons; a balloon where the inspector clicks on the drawing,
    rendered by pdf.js on the screen, found or not, done 2026-11-28, fai-click-balloons). The
    clicked balloons make a scan workable without OCR, and a PDF with no text layer opens the
    screen with no drafted rows since 2026-11-28 (fai-scanned-drawing); OCR of the scan in the
    browser drafting its rows, each spotted on its callout, done 2026-11-28 (fai-scan-ocr); text
    running up the sheet read by a second pass on the sheet turned a quarter, done 2026-11-29
    (fai-ocr-vertical); text running down it by a third pass turned the other way, filtered against
    the upright read and the second pass's kept lines so a vertical dimension is drafted once, done
    2026-11-29 (fai-ocr-down: the scan with its height turned to run down drafts "2.200 ±.005"
    spotted at the text's top; the original scan's third pass adds nothing). Next there, if shops
    send scans: text at an angle other than a quarter turn (a whole sheet scanned crooked, 1° to
    8° either way, is measured and straightened before every read, its rows mapped back to the
    sheet as scanned, done 2026-11-29, fai-ocr-deskew: on the bracket scan turned 1.5° to 6°, all
    12 rows at 12 of 13 angles straightened against 6 of 13 read as scanned; "©.201" put right
    as "Ø.201"; a single callout printed at an angle on a straight sheet read on request, done
    2026-11-29, fai-ocr-angled: an "Also read text at an angle" box adds ten reads a sheet turned
    15° to 75° each way on a canvas the whole sheet fits, kept only where no earlier read had the
    text and with two digits or more; the 45° fixture's "2.200 ±.005" drafted once, spotted at its
    start, and the plain scan gains no row; off by default since it more than quadruples the
    read); datum letters joined to
    the tolerance ("@.010ABC") split back into the frame's datums, done 2026-11-29 (fai-ocr-datums: run
    on to the tolerance or in a word of their own, only after a geometric tolerance's symbol or name,
    the real scan's "POSITION Ø.010 A B C" now drafted whole); the scan's zoned border read, each
    mark alone, and the rows' Zone filled from it, done 2026-11-29 (fai-ocr-zones). The text-layer draft of
    `test/fixtures/pdf/bracket-drawing-chrome.pdf` missed its "Ra 63" row and the frame's datum C,
    because the reader glued two callouts printed on one baseline ("A B CRa 63"); a string drawn
    more than an em back from the last one's end now starts a new line, and one more than an em
    past it a new word, measured with the font's own widths, done 2026-11-29 (fai-surface-finish).

## Open questions for the owner

- QuickBooks invoices are on every plan in early access; say if they should be a Shop plan feature.
- Price point and plan limits: built as per-shop with an RFQ allowance (the pricing page's
  proposal, docs/BILLING.md); say if per-estimator-seat pricing should replace it.
