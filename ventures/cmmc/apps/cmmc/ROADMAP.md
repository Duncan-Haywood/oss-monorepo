# CMMC Workspace roadmap

Bet #4 in the public repository's `portfolio/monetization/bets.md`. Claim an item before building it:
`python3 platform/ci/roadmap_claim.py cmmc` (in the public repository) lists the Next items below.

Status: **live on the free Level 1 plan** (2026-11-27). First production deploy: cmmc-deploy run
46022366507 (manual, main at bae2bd14), straight onto https://cmmc.marisstella.app; `/api/health`
answered `{"ok":true,"app":"cmmc-workspace","billing":false,"email":true,"files":"d1"}`. AI drafts are
off (no `CMMC_ANTHROPIC_API_KEY`, the owner's choice), Level 2 and Level 2 + Quality are dark (no
Paddle secrets), evidence is kept in D1. The machine-shop guides, the products page and the
manufacturing tool doors link to `/signup?from=<page>` (`src/client/lib/auth-mode.ts`, 2026-11-27).
No customers yet ([../../DEPLOY.md](../../DEPLOY.md), "First deploy").

## Done

- Supplier review history as one CSV (2026-12-06, supplier-review-history-csv, readable on every plan): the
  supplier review history entry's "Not done: history in the supplier CSV export". Why: a registrar auditing ISO
  9001 8.4.1 or AS9100D 8.4.1.1 c asks for the record of supplier evaluations across all suppliers and years,
  and until now it could be read only one supplier at a time on screen. "Download every review (CSV)" under the
  pass marks returns `supplier-reviews.csv` (`GET /suppliers/performance-reviews/export.csv`, every member,
  tenant-scoped): Supplier, Reviewed, Decision, Recorded, grouped by supplier A to Z and newest review first,
  with the UTC day each review was typed in, so a review entered late from a paper file shows as such; formula
  cells guarded. It is a separate file, not columns on the flow-down `suppliers-cmmc-flowdown.csv`, whose one
  row per supplier other tools read. `supplierReviewsCsv` in `src/shared/supplier-receipts.ts`. Tests: the
  `supplierReviewsCsv` cases in `src/shared/supplier-receipts.test.ts` (order, formula guard, empty), the CSV
  case in `test/worker/supplier-review.test.ts` (a viewer downloads it, another org's review is absent) and the
  link in `Receipts.test.tsx`. Built without a shop asking (every Next item waits on demand). Not done: a
  per-supplier page; the reviews in a zipped audit pack.
- Suspect parts: receipts and NCRs from the same PO or lot (2026-12-06, suspect-parts-same-lot, readable on every plan
  like the register): the reminders' "Not done: the receiving inspection or NCR raised from the same lot", as links
  first. Why: once a lot is suspect the shop's next question is where else those pieces went, and the register showed
  the PO as text only, so answering it meant searching the Receiving log and the NCR log by hand. Each register row now
  lists the receiving-log deliveries on the same PO (case and spaces ignored) from the same supplier (any supplier when
  the row names none), and the NCRs those deliveries name or that mention the lot (3+ characters, in the part number,
  job or description, same or blank supplier). A delivery accepted in full is flagged "check where these pieces went",
  a rejection with no NCR and an open NCR are flagged too; the app never decides a record is affected. Plain matching
  only, no fuzzy guesses. `src/shared/suspect-related.ts` (pure), wired in `suspectList`; tests
  `src/shared/suspect-related.test.ts`, `SuspectParts.test.tsx`, `test/worker/suspect-parts.test.ts` (match, flags,
  tenant scope). The marketing page's "In the workspace" paragraph says so. Not done: reminder emails for those
  follow-ups (the suspect reminder could count them), and links that open the matched receipt or NCR in its tab.

- Family pages on the marketing site (2026-12-06, cmmc-family-pages, front door): 14 pages at
  `/cmmc-<family>-requirements` (for searches like "CMMC access control requirements" or "NIST 800-171 audit and
  accountability"), between the Level 2 hub and the 110 requirement pages. Each lists the family's requirements word
  for word with points, partial credit, POA&M verdict, objectives count and Rev. 3 fate, its totals, the Level 1
  requirements drawn from it and the free templates that reach into it, all computed from data the site already
  tests (`apps/cmmc-site/src/family-pages.mjs`, `test/family-pages.test.mjs`). Not done: no per-family evidence
  checklist beyond the one-line "usually shows" example; templates still missing for a few requirements (PR #21426
  lists them).
- First article inspection log (2026-12-02, as9100-additions-first-article, Level 2 + Quality to record, readable on
  every plan): the in-app record behind the AS9100D 8.5.1.3 row (production process verification), whose prompt asks
  for a first article per new part or revision and the rule for when it is redone, and the app home for the free FAI
  checker on the machine-shop guides site. Why: an aerospace auditor asks which revisions of which parts have a
  current first article and why each one was run; the reports live in a folder per job and nothing tied them to the
  revision on the floor. A First article inspections card on the ISO 9001 tab: one row per first article (part
  number, revision, serial, customer, PO or job, full or partial, reason from the free guide's list of triggers, the
  full FAI a partial updates, dates, characteristic counts, result, NCR, customer approval), the newest first article
  of each part and revision counting and older ones superseded, a check per row (rejected with no NCR, rejected and
  not rerun, customer rejected, partial with no full FAI named, open, waiting on the customer, current), a table with
  one line per part and revision, a summary (revisions current, first-pass acceptance, rejected characteristics),
  CSV. The app never says a first article is required: the customer's PO clauses decide. `first_article` table
  (migration 0040), `src/shared/first-articles.ts`, `services/first-articles/index.ts`,
  `client/views/FirstArticles.tsx`; tests in `src/shared/first-articles.test.ts` (hand-worked supersession, checks,
  rules, summary, CSV), `test/worker/first-articles.test.ts` (D1 round trip, numbering, rules, tenants, plan, roles)
  and `FirstArticles.test.tsx`. Not done: a shop-set lapse period that flags a revision whose last first article is
  older than it (customers differ, so no default), the 8.5.1.3 row's readiness reading the log, an NCR picked from the
  NCRs tab instead of typed, an import of an existing FAI log or of Job Shop Quote's Form 1 header, attaching the
  report PDF as an evidence file, and the management review counting first-pass acceptance.
- Supplier review history (2026-12-03, supplier-review-history, Level 2 + Quality to record, readable on every
  plan): the supplier review entry's "Not done: a review history (only the latest review is kept; the audit log has
  each one)". ISO 9001 8.4.1 asks for retained documented information of supplier evaluations, and a registrar asks
  for last year's as well as this year's; until now recording a review overwrote the last one. Each review is now a
  `supplier_review` row (migration 0038, which copies each supplier's existing latest review in as its first row);
  the supplier row keeps the latest by date, so a review from last year typed in late from the paper file never
  pulls the next review date back, and the same date and decision recorded twice (a double click) is kept once (up
  to 200 per supplier). `GET /suppliers/:id/performance-reviews` (every member, tenant-scoped, 404 for another
  org's supplier) and an "All reviews" toggle on the performance table's review cell. Tests:
  `test/worker/supplier-review.test.ts` (order, late older review, double click, viewer read, tenants) and
  `Receipts.test.tsx` (the list). Not done: a per-supplier page, review dates in the calendar file (PR #21424),
  history in the supplier CSV export, editing or deleting a recorded review (the audit log is the correction trail).
- Suspect parts report dates in the due-dates calendar (2026-12-06, suspect-parts-ics): the suspect parts
  reminders' "Not done: an .ics alarm for the report date". Why: the email goes to admins and owners only, while
  whoever sends the notice may work from a calendar instead, and the workspace's .ics file and
  subscribable link already carry every other due date. Each date with open items still to report (the rows the
  email reminds about: open, not shown authentic, notice or GIDEP report outstanding) is one all-day event with a
  count, alarms 14 and 3 days ahead (the email's stages; the 60-day alarm the other dates use would fire on the day
  aware), never the part, lot, supplier or reference. `suspectReportDates` in `src/shared/suspect-reminders.ts`;
  unit tests for the grouping and the event, a worker test that the file carries the date and none of the row's
  text. Not done: reminders for the receiving inspection or NCR raised from the same lot.

- Risk and opportunity register (2026-12-06, risk-register, Level 2 + Quality to record, readable on every plan):
  ISO 9001 6.1 and, for cyber rows, NIST SP 800-171 3.11.1, in the app. Why: every ISO 9001 registrar asks a shop
  to show its risks and opportunities, the actions taken and whether they worked, and a Level 2 assessor asks for
  the defined frequency and the dated assessments (3.11.1[a], [b]); until now the app pointed at a free
  spreadsheet (the risk assessment template below, whose "Next, if shops ask" named this). A competitor QMS ships
  one as table stakes. A "Risks and opportunities" card on the Mgmt review tab beside the quality objectives:
  likelihood and impact 1 to 5 before and after the action, treatment fitted to the kind, owner, due and done
  dates, the effect check, assessed date and interval, corrective-action reference, closed date. The first check
  that applies (no action, no owner, past due, re-assessment due, done with no effect check), a 5 x 5 grid of
  the open risks, "Re-assessed today", CSV export. The management review's risks input now carries the
  register's figures (`riskReviewLines`), so a finalised review keeps them. `src/shared/risk-register.ts`,
  `services/risk-register`, `RiskRegister.tsx`; unit, view and worker tests (D1 round trip, rules, the review's
  lines, tenants, plan gate, roles). Privacy Policy 2026-12-06.1. Not done: a vulnerability and scan log in the
  app (3.11.2, 3.11.3; still the template's), the register in the SSP's 3.11.1 text and on the calendar feed,
  an import of the template's Risks sheet, and the ISO 9001 tab's 6.1 row linking to it.

- FOD log (2026-12-05, as9100-additions-fod-log, Level 2 + Quality to record, readable on every plan): the
  record behind the foreign object prevention AS9100D adds inside ISO 9001 8.5.4 (Preservation), the
  "8.5.4 foreign objects" part of the AS9100 additions item below. Why: an aerospace auditor asks a machine
  shop to show its FOD walks, tool control and what happened when something was found; shops keep that on
  a clipboard by the shadow board, and nothing says which cell nobody has walked in a month. A "FOD log"
  card on the NCRs tab: one row per walk or sweep, close-out inspection, tool count, lost tool or item, or
  foreign object found in a part or by a customer (number FOD-001 if blank, date, area as the shop names
  it, who, result clear/found/missing, what, part or job, reached a part, action, NCR number, closed
  date). The check is the first that applies: still missing, reached a part with no NCR, nothing said
  about what was done, open, clear, closed; rows needing action list first. Each area (matched ignoring
  case and spacing) shows its last check and its checks and finds over twelve months, with "Log a check"
  on the row; an area is flagged after 30 days without a check, which the card says is the app's flag,
  not the standard's. The form will not save a clear lost item, a clear find in a part, or a clear check
  that reached a part. CSV export with formula cells guarded. No standard text is quoted (the clause
  number and heading only, from docs/SOURCES.md's existing "AS9100D" notes). `src/shared/fod-log.ts`,
  `services/fod-log`, routes `/fod-log`, migration 0039 (`fod_check`), `FodLog.tsx`; tests
  `src/shared/fod-log.test.ts`, `FodLog.test.tsx`, `test/worker/fod-log.test.ts` (round trip, rules,
  tenants, plan gate, roles). README and the marketing site's records list say so. Not done: a FOD
  check linked to the NCR record itself (the number is kept as written), a tool-crib checkout register,
  a FOD-rate objective fed from the log on the Objectives tab, and an import of an existing FOD
  spreadsheet, if shops ask.

- Suspect parts reminders (2026-12-06, suspect-parts-reminder, readable on every plan like the register): the
  register's "Not done: a reminder email before the 60 days end". Why: a suspect lot's notice and GIDEP report are
  due 60 days from the day aware (FAR 52.246-26 (b)(2) and (b)(4), where flowed down), and the register showed the
  date but nobody was told; a spreadsheet cannot remind anyone, which is the reason to keep the register in the app.
  The daily cron emails admins and owners 14 and 3 days before an open item's report date, and once (up to 30 days)
  after it passes, while the notice or the GIDEP report is unrecorded; closed rows and rows shown authentic get
  nothing. One message per member per org per day; each (item, report date, stage) claimed in
  `suspect_reminder_sent` first (migration 0037, which also adds `member_notifications.suspect_reminders`). Own
  switch on the Suspect and counterfeit parts card and its own signed one-click unsubscribe list. The marketing
  page's "In the workspace" paragraph says so. `src/shared/suspect-reminders.ts`,
  `services/suspect-parts/reminders.ts`; tests `src/shared/suspect-reminders.test.ts`,
  `test/worker/suspect-reminders.test.ts` (stages, missed days, once only, recipients, opt-out, the cross-list
  signature, a deleted row). docs/EMAIL.md, "Suspect parts reminders". Not done: an .ics alarm for the report date (done: entry above, 2026-12-06),
  and reminders for the receiving inspection or NCR raised from the same lot.
- Suspect parts register import (2026-12-05, suspect-parts-import, preview on every plan, adding on Level 2 + Quality):
  the register's "Not done: an import of the template's Suspect items sheet". Why: the free counterfeit parts register
  on the marketing site is the front door to this register, and a shop that started there had to retype every row,
  open 60-day clocks included, to move in. "Import a register" on the Suspect and counterfeit parts card reads the
  template's workbook (the Suspect items sheet picked in the browser, only that sheet sent), the register's own CSV, or
  a shop's own sheet with other headers ("Date found", "Part number", "Vendor", "Heat", "Reason"; day-first dates
  detected or picked). Nothing is guessed that an auditor or contracting officer reads as a record: a row needs the
  date aware (not in the future), the item and why it is suspect; report numbers are kept and new ones numbered after
  them; a number already in the register is left alone, so the register's own export reads back as no change; a
  notice, GIDEP or closing date comes in only between the date aware and today; "Used" only when shown authentic and a
  closing only with a disposition other than Held, otherwise the row comes in open with the file's words in its
  notes; Report by and Check are never read. The preview shows each row's number, Report by and the check it will
  get. `src/shared/suspect-import.ts`, `services/suspect-parts/import.ts`, `POST /suspect-parts/import`,
  `client/views/SuspectImport.tsx`; tests in `src/shared/suspect-import.test.ts`, `test/unit/counterfeit-template-
  import.test.ts` (the site's real workbook, blank and filled, with and without cached formula results, every list
  phrase), `test/worker/suspect-import.test.ts` (preview, apply, re-import, own export, plan, roles, tenants) and
  `SuspectImport.test.tsx`. Not done: the Sources and Screening sheets into the app (no register for them yet).
- Contract review checklist (2026-12-02, contract-review, marketing site, bet #4 front door): a free
  `contract-review-log.xlsx` at `/contract-review-checklist` (`apps/cmmc-site/src/contract-review.mjs`), for the
  search "contract review checklist" / "ISO 9001 order review form" job shops make. Why: ISO 9001 8.2.3 and
  8.2.4 are on the workspace's clause checklist with no free template behind them, and order review is where a
  shop first meets a CUI or ITAR drawing, so the page ties the quality buyer to the CMMC product. One row per
  PO or PO revision: seven checks (quote, drawing, material, capability, outside processes, quality clauses,
  date) answered Yes/No/N/A/Asked customer, CUI or FCI, ITAR/EAR, questions, decision with who and when, and
  for a revised PO the date the job paperwork was updated. A worked-out status (awaiting review, waiting on
  customer, decision not signed, changes not written down, accepted with checks open, change not passed to the
  floor, accepted, declined, on hold), days to review, and a Summary; `test/contract-review.test.mjs`
  recalculates eleven orders in LibreOffice. Not done: the workspace does not import the log or keep order
  reviews itself (the page says so); no AS9100 8.2.x additions (SAE text not in the repository).
- Suspect and counterfeit parts register (2026-12-01, suspect-parts-register, Level 2 + Quality to record, readable
  on every plan): the in-app side of the AS9100D 8.1.4 row, which until now pointed at the Suppliers tab with nothing
  there for it, and the app home for the free counterfeit parts register on the marketing site (counterfeit-parts-
  prevention, PR #20852). Why: a suspect lot at an aerospace shop has a 60-day clock (FAR 52.246-26 (b)(2) and (b)(4),
  where flowed down) and an auditor asks for the record; a spreadsheet cannot remind anyone. A Suspect and counterfeit
  parts card on the Suppliers tab with the template's Suspect items fields, lists and Check (same words, same order),
  Report by worked out, open rows first, a summary line (open, needing action, due to report in 14 days), CSV in the
  template's column order. App rules beyond the template: report dates not before the date aware or in the future;
  "Used" only once shown authentic; closing needs a disposition other than Held. `suspect_part` table (migration
  0036), `src/shared/suspect-parts.ts`, `services/suspect-parts/index.ts`, `client/views/SuspectParts.tsx`; tests in
  `src/shared/suspect-parts.test.ts` (hand-worked dates and checks), `test/worker/suspect-parts.test.ts` (D1 round trip,
  numbering, rules, tenants, plan, roles) and `SuspectParts.test.tsx`. Not done: an import of the template's Suspect
  items sheet (done 2026-12-05, suspect-parts-import, entry above), the Sources and Screening sheets in the
  app, a suspect item raised straight from a receiving-log row or into an NCR, the 8.1.4 row's readiness reading the
  register (the reminder email before the 60 days end is done, 2026-12-06), and the management review counting the period's suspect items.
- Supplier review: pass marks and periodic review (2026-12-01, as9100-additions-supplier-review, Level 2 +
  Quality to record, readable on every plan): the receiving log's "Not done: a shop-set pass mark that flags a
  supplier for review", and the AS9100 additions topic's supplier part. Why: AS9100D 8.4.1.1 c asks for a
  periodic review of each supplier's conformity and on-time delivery (IAQG's clarification table, row 8.4.1.1,
  already hashed in docs/SOURCES.md), and ISO 9001 8.4.1 for re-evaluation against criteria the shop sets; the
  log had the figures but nothing compared them or said when a supplier was last reviewed. An admin sets the
  shop's own on-time and accepted marks (each optional, none suggested) and an interval of 3, 6, 12 or 24
  months; each supplier's row on the performance table flags below a mark, never reviewed, review overdue,
  and shows the next review date (amber within 30 days); an editor records the review's date and decision.
  The management review's supplier input gains the suppliers below the marks and the reviews due today.
  Migration 0035 (three `org_profile` columns, two `supplier` columns), `supplierReviews` and
  `supplierReviewFacts` in `src/shared/supplier-receipts.ts`, `PUT /supplier-receipts/settings`,
  `POST /suppliers/:id/performance-review`; tests in `supplier-receipts.test.ts` (unit, boundary and
  month-end cases), `test/worker/supplier-review.test.ts` (D1 round trip, plan, roles, tenants, review facts)
  and `Receipts.test.tsx`. Not done: review dates in the calendar file, a review history (only the latest
  review is kept; the audit log has each one), a per-supplier page, an approved-supplier status that follows
  the decision.
- Answers for a prime's supplier questionnaire (2026-12-01, supplier-questionnaire-answers, every plan; Level 2
  rows once the workspace or its latest affirmation is Level 2): every year a prime, or its supply-chain portal,
  asks each sub the same questions, and the answers were spread over five tabs. A card on the Affirmations tab
  answers them from the records alone (`customerAnswers`, `src/shared/customer-answers.ts`): legal name and CAGE;
  level, status and CMMC Status Date (flagged when the latest affirmation is another level than the workspace's, or
  Conditional); the latest affirmation and official; the SPRS score beside the workspace's score today (flagged
  when they differ or the workspace cannot score); due dates from `affirmationSchedule` (flagged when overdue);
  open POA&M items, late ones and the 180-day closeout date; 3.12.4; cloud services holding CUI and their FedRAMP
  basis; the incident plan's DIBNet filer and certificate state; and flow-down from `checkSuppliers`. Each answer
  names the tab it came from, and an empty record says "not recorded" with what to add, never a guess. Downloads:
  Word for the prime (question and answer, escaped so a shop's text cannot forge a cell) and CSV with basis,
  source, state and to-do (formula-guarded). `GET /customer-answers`, `.csv`, `.docx`; reads only, every member,
  404 across orgs. No migration. Tests: `src/shared/customer-answers.test.ts` (complete Level 2, empty workspace,
  score mismatch, Conditional with late POA&M items, overdue affirmation, CUI cloud with no basis and expired
  certificate, supplier gap, Level 1), `test/worker/customer-answers.test.ts` (records from five tabs, both
  downloads, viewer, cross-tenant), `src/client/views/CustomerAnswers.test.tsx`. Why: a prime's questionnaire is
  where a sub's CMMC work meets the customer who pays it; answering it in minutes from records that are already
  kept is the visible payoff of keeping them. Not done: the prime's own spreadsheet layout (each portal differs),
  and a shareable read-only link for the prime.

- Objective gaps on the dashboard (2026-12-01, objective-evidence-gaps-dashboard, every plan): the
  evidence-per-objective entry's "Not done: objective-level gaps on the dashboard (it still checks per requirement)".
  A requirement whose files are all tagged to other objectives passed the dashboard's check while its own page
  warned "Marked met with no evidence", so a shop working from the dashboard never saw it. `evidenceCoverage`
  (`src/shared/controls/evidence-coverage.ts`) takes per-requirement backing and returns
  `objectivesWithoutEvidence` (requirement, NIST number, the met objectives no tagged file names) and
  `objectivesMetWithoutEvidence`: any status but not applicable, left out when the requirement is already in
  `withoutEvidence`; anything untagged (a file, a link, a kept artifact, a provider's CRM) backs every objective,
  and for Level 2 a Level 1 file on the same NIST number counts whole or by its tags.
  `evidenceBackingByControl` (services/evidence) replaces `evidenceCountsByControl` and returns count, whole and
  tagged per requirement in one pass; `GET /score` passes it. The dashboard's missing-evidence note gains a second
  list, and the requirements filter gains "Objective met, no evidence". The requirement page now counts a kept
  artifact as backing the whole requirement, as the dashboard does (it warned before). Tests:
  `evidence-coverage.test.ts` (unit and worker: tagged file, tagged and untagged link, kept artifact),
  `Dashboard.test.tsx`. Not done: a provider's CRM still does not clear the requirement page's per-objective
  warning (the page has no CRM flag per provider), and the SSP does not mention objective gaps (it goes to the
  assessor).
- Quality objectives template (2026-12-01, quality-objectives-template, marketing site):
  `/iso-9001-quality-objectives-template` and a free `iso-9001-quality-objectives-template.xlsx`, the front door
  for the Objectives register: an Objectives sheet (up to 50, `MAX_OBJECTIVES_PER_ORG`) and a Results sheet whose
  first eight headers are `objectivesCsv`'s, counting months as `objectiveStanding` and `missedRun` do (met,
  missing for ended months with no result, the current month only once recorded, retired objectives expected to
  their retired month, two consecutive misses flagged for a corrective action), a Summary and a Read me with six
  example objectives (four are `FEED_DEFAULTS` measures word for word; targets labelled examples). Linked from
  home, what it does and the management review template. Test: `apps/cmmc-site/test/quality-objectives.test.mjs`
  (reads the app's source for limits, headers, messages and measures; LibreOffice recalculation). Not done: an
  import of the Results sheet into the register (the app has no objectives import; build it if shops ask).
- On-time delivery from a shipments export (2026-12-01, objective-from-shipments, Level 2 + Quality to record,
  preview on every plan): the customer half of the "supplier on-time delivery" gap objective-from-gauges-suppliers
  left, and the objective most small shops track first and primes score them on. The app holds no shipments, so
  rather than a second shipping log, "Fill from a shipments file" on a typed objective reads the order-line export
  the shop's ERP or shipping log already makes (.xlsx or CSV): each ended month gets lines shipped on or before
  the promised date / lines shipped, with up to three late lines named in its note ("SO-1003/1 (promised
  2026-10-20, shipped 2026-10-31, 11 days late)"). Header words pick the promised date (promise or commit
  first, then due, then required or requested, then scheduled), the ship date (never a header naming a plan,
  so "Requested ship date" is not when it shipped), the order, job or packing slip with its line number, and the
  customer. Rules (`src/shared/shipments-import.ts`, pure): no ship date is not shipped (counted once, left out);
  a ship date after today, a shipped line with no promise and an unreadable date are left out and named; the
  month is the ship month and the current month waits until it ends; lines, not pieces; 0 to 30 days' grace the
  shop chooses; one customer's figure on its own for a prime's scorecard. The preview lists each month with the
  typed result it would replace (a confirm before replacing); months before the objective's first month or after
  it was retired are left out and said so; a fed objective refuses (409). One update, one audit entry
  (`quality_objective.results_import`). No migration. `POST /quality-objectives/:id/shipments-import`,
  `importShipments` in `services/quality-objectives`, `src/client/views/ShipmentsImport.tsx`. Tests:
  `src/shared/shipments-import.test.ts`, `test/worker/shipments-import.test.ts`,
  `src/client/views/ShipmentsImport.test.tsx`. Not done: header words checked against real ERP exports once
  shops send theirs; an early-shipment window (some primes count more than N days early as not on time);
  pieces-weighted on-time (supplier on-time delivery now comes from the receiving log, supplier-receiving-log); a free on-time delivery
  template on the marketing site whose columns the import reads.
- Receiving log and supplier performance (2026-12-01, supplier-receiving-log, Level 2 + Quality to record, readable on
  every plan): the first "Not done" of objective-from-gauges-suppliers ("supplier on-time delivery ... needs a
  receiving log first"). Why: ISO 9001 8.4 asks a shop to monitor its suppliers' performance, AS9100D names on-time
  delivery, and the management review's "Supplier performance" input had only the CMMC flow-down gaps and
  supplier CAs to say. The Suppliers tab gains a Receiving log card: each delivery's supplier, PO, item, promised
  date (optional), received date, pieces and pieces rejected at receiving (and the NCR for them); per supplier over
  the last 365 days, worst first, the on-time share (over deliveries with a promised date), late count and mean
  days late, accepted share, and rejected deliveries with no NCR named. Two objective feeds, `sup_on_time` and
  `sup_rejected` (no migration: `feed` is text), by the month each delivery arrived; the review's supplier input
  gains the period's deliveries, on-time share, late deliveries by supplier and pieces rejected. CSV export.
  `supplier_receipt` table (migration 0034, cascades with its supplier), `src/shared/supplier-receipts.ts`,
  `services/suppliers/receipts.ts`, `client/views/Receipts.tsx`; tests in `supplier-receipts.test.ts` (unit, hand-
  worked), `test/worker/supplier-receipts.test.ts` (D1 round trip, tenants, plan, roles, cascade, objective feed,
  review) and `Receipts.test.tsx`. Not done: an import of a receiving log the shop already keeps in Excel, a
  receipt raised straight into an NCR (the NCR number is typed), open POs (a delivery not yet in is not counted
  until it arrives), a shop-set pass mark that flags a supplier for review, a per-supplier page.

- Audit schedule Summary counts clause ranges (2026-12-01, audit-schedule-summary-ranges, cmmc-site): the "Summary does
  not count ranges" the template entry below left. Why: a shop that plans "Clauses 4-6" or "8.5 to 9.1" in one audit
  saw sections 5 and 6 (or 9) marked "No" on the free workbook's Summary while the workspace's import read them as
  covered, so the sheet told them to plan audits they already had. A hidden "Clause reading" sheet now reads each row's
  clauses cell as the import does, as far as plain formulas can (spaces, "ISO 9001", "clause", "section" dropped; "to",
  "through" and dashes as a range; ",", "/", "&", "and" as separators; up to 8 parts per cell) into the first and last
  section of each part, and the Summary counts a section when any part reaches it. No LET, TEXTSPLIT or REGEX, so it
  still opens in older Excel, Sheets and LibreOffice. `CLAUSE_EXAMPLES` in `apps/cmmc-site/src/audit-schedule.mjs`
  holds fourteen cells and the sections they read to; LibreOffice recalculates them in
  `apps/cmmc-site/test/audit-schedule.test.mjs` (and fails with one expected section removed), and
  `test/unit/audit-schedule-template.test.ts` checks the same list against `parseAuditClauses`. Not done: a reversed
  range inside one section ("4.4-4.1") still counts its section on the sheet where the import notes it as unknown; more
  than 8 parts in one cell are not counted.

- Free security assessment and continuous monitoring template on the marketing site (2026-12-01,
  security-assessment-monitoring-template; front door for 3.12.1 and 3.12.3, 5 points each, never on a POA&M):
  `/cmmc-continuous-monitoring-template` and `cmmc-security-assessment-continuous-monitoring-template.xlsx`
  (`apps/cmmc-site/src/security-assessment.mjs`). A Schedule sheet prefilled with the 14 families (requirement
  count and points from `sprs.mjs`) for the shop's own frequency in days, whose Check reads the Assessments log
  (a complete row for the family or for All within the frequency: Never assessed, Assessment overdue, In order);
  an Assessments log (date, family, requirements, SP 800-171A method, assessor, result, findings, POA&M item: a
  result short of Effective is not complete until both are written); a Monitoring sheet (activity, requirements
  watched, every N days, owner, last done, last result, follow-up). SP 800-171 sets no frequency: the yearly cycle
  and the nine suggested checks are labelled ours. Linked from CA.L2-3.12.1, CA.L2-3.12.3 and home; the SSP post
  gains a section. `test/security-assessment.test.mjs` (LibreOffice recalculates every Check and the Summary). Not
  done: the app has no per-family assessment schedule or monitoring list (it keeps the three-yearly
  self-assessment and annual affirmation dates); build one if shops ask.
- Free internal audit schedule template (2026-12-01, internal-audit-schedule-template): the "no free audit schedule
  template on the marketing site yet" that internal-audit-schedule-import below left. `/internal-audit-schedule-template`
  on cmmc-site serves `internal-audit-schedule-template.xlsx`: an Audit programme sheet whose eight headers are the
  ones "Download programme (CSV)" writes (`auditProgrammeCsv`), so template, import and export are one layout; a
  worked-out Check per row in the import's order (no planned date, scope or auditor: left out; done only with a date
  done not in the future; cancelled; a month typed as text flagged; then overdue, due within 30 days or planned); a
  Summary with done in the last 12 months, still to do, overdue, and a table of sections 4 to 10 covered when audited
  in the last 12 months or planned (`AUDIT_COVERAGE_MONTHS`, per section rather than the app's per clause); a Read me.
  Linked from home, What it does and the management review template. Tests: `apps/cmmc-site/test/audit-schedule.test.mjs`
  (headers are the export's, LibreOffice recalculates twelve rows and the coverage table, "All" covers every section,
  the build serves it in the sitemap and llms.txt), `test/unit/audit-schedule-template.test.ts` (the browser's reader
  picks the sheet, each header on its own field, statuses, sections and window are the app's, filled rows import as
  the Check says, a text month reads as its last day). Not done: the Summary does not count ranges ("4.1-4.4"), which
  the import reads; the import reads the month-grid layout since 2026-12-01 (audit-schedule-month-grid).

- Provider CRM files count as evidence (2026-12-01, crm-evidence-coverage, every plan to read, Level 2 to record
  providers): closes part of the evidence-per-control entry's "Not done: files attached through other tabs". A
  provider's customer responsibility matrix linked as a file on the Providers tab now counts, in
  `evidenceCountsByControl` (services/evidence), for each requirement the CRM gives wholly to the provider, so a
  shop whose cloud email provider carries SC.L2-3.13.11 is not told to upload the same matrix to every requirement.
  A shared requirement is not counted (the shop's own part still needs its own file), a provider marked with no
  CRM file counts for nothing, and the join on `evidence.org_id` keeps another org's file id from counting.
  Deleting the file clears the link (existing `unlinkProviderEvidence`) and the requirements are uncovered again.
  Dashboard note and the marketing site's features line say so. Test: `test/worker/evidence-coverage.test.ts`
  ("counts a provider's CRM file ..."). Not done: the service description file is not counted (it describes the
  service, not who carries which requirement); a policy's approved text is not counted as a file (it covers the
  policy part of a requirement only); a CRM file is not tagged to assessment objectives, so it does not back an objective marked met.
- Internal audit schedule as a month grid (2026-12-01, audit-schedule-month-grid, preview on every plan, recording
  on Level 2 + Quality): the "a schedule laid out as a month grid ... is refused rather than read" that
  internal-audit-schedule-import below left. "Import an audit schedule" now also reads the layout many shops keep:
  one row per process or clause group, a column per month, a mark in each month it is audited. A header row with
  three or more month headings ("Jan", "January", "Jan 2026", "Jan-26", "2026-01", or a date on the 1st, which is
  how Excel keeps a heading formatted as a month; `parseGridMonth`) beside an audit, process or clauses column is
  read as a grid (`findMonthGrid`); each mark is one planned audit on the month's last day, as a month in the list
  is, or on the day when the cell holds a full date in that month (a date in another month's column is left out,
  noted). A bare number is a mark, not a day. The year comes from the headings or from the one year written above
  them; no year, two years, mixed headings or month names out of calendar order (a July-to-June year) refuse the
  file with a message saying how to fix it, since a wrong year moves every audit twelve months. A done mark ("C",
  "Done", a tick) comes in planned with a note (the grid gives no date done, and the list's rule is a date or
  nothing); "Cancelled" comes in cancelled. Auditor, audit, process, clauses and notes columns are read as in the
  list; status and date-done columns are not. Same title and planned date as an audit on the programme is left
  alone, so a grid imported twice is no change. `planGridImport` in `src/shared/audit-import.ts` (the scope and
  title reading moved to `readScope`, shared with the list); the preview's row key is line and date, since a grid
  row gives several audits. Tests: `src/shared/audit-import.test.ts` (headings, the grid with a title-row year,
  dates in and out of their month, done and cancelled marks, a row with no auditor, headings with years across a
  July-to-June year, the four refusals, bare numbers, a list with a Month column still read as a list),
  `test/worker/audit-import.test.ts` (a grid previewed, applied with the auditor linked, re-read as no change). The
  README, the marketing site's what-it-does line and an FAQ on `/internal-audit-schedule-template` say so. Not done:
  a grid with one column per week or quarter; the free template stays one audit per row; checked against
  invented grids only, not a shop's real file.
- Audit schedule import and programme CSV (2026-12-01, internal-audit-schedule-import): the "same for internal
  audits" a master list entry left as Next. "Import an audit schedule" on the Audits tab reads the internal audit
  programme a shop keeps in Excel (or CSV), one audit per row, into planned, done or cancelled audits, so the
  dashboard card, the calendar file and clause coverage work from the first day; "Download programme (CSV)"
  exports the programme in the columns the import reads (read back, it changes nothing). The rules
  (`src/shared/audit-import.ts`, pure): a row needs a planned date, a scope and an auditor, as the form does; a
  month with no day is read as its last day; clauses read as numbers, sections, ranges or "All", the rest named
  and left out; done only with a date done not in the future; an auditor linked only when one member's name or
  email matches, else kept as an outside auditor; same title and planned date as an audit on the programme is
  left alone. `services/internal-audits/audit-import.ts`, `POST /audits/import`, `GET /audits/export.csv`,
  `src/client/views/AuditImport.tsx`. Tests: `src/shared/audit-import.test.ts` (clauses, months, a schedule
  under a title row, done and future dates, the export read back), `test/worker/audit-import.test.ts` (preview,
  apply, coverage from a done audit, export and the same file twice as no change, the plan gate, viewers,
  tenants), `Audits.test.tsx`. Not done: a schedule laid out as a month grid (one column per month, an X per
  audit) is refused rather than read (read since 2026-12-01, audit-schedule-month-grid, above); findings from past audits are not imported; no free audit schedule
  template on the marketing site yet (its columns would be the export's).

- Quality objectives filled from the gauge list (2026-12-01, objective-from-gauges-suppliers, Level 2 + Quality to set,
  readable on every plan): the first "Not done" of objective-from-ncr-log below. Two more feeds, no migration (`feed`
  is text): `cal_on_time` (each calibration due date falling in an ended month is met when the gauge's next
  calibration is on or before it; the month's figure is the share met, 100% when nothing fell due; a missed date on
  a gauge since taken out of use is left out, since the list keeps no status history) and `cal_out_of_tolerance`
  (calibrations done in the month found out of tolerance). Notes name the late gauges and due dates. The form
  now fills the direction too (at least 100% for on time). `calibrationsDue`/`gaugeFeedMonth`/`derivedMonth` in
  `src/shared/quality-objectives.ts`, `feedCalibrations` in the calibration service; tests in
  `quality-objectives.test.ts` and `test/worker/quality-objectives.test.ts`. Not done: supplier on-time delivery
  (the supplier list keeps CMMC status, not deliveries, so there is nothing to read yet: it needs a receiving log
  first; done 2026-12-01, supplier-receiving-log, above), a per-org currency label.
- Evidence per assessment objective (2026-12-01, evidence-per-objective, Level 2 plan to tag a Level 2 requirement's
  files, Level 1 free): closes "Implemented with no evidence"'s "a file tagged to 3.1.1[a] rather than the
  requirement" and the evidence-links entry's "links to an assessment objective". Taken as table stakes rather than
  "once assessors ask": a C3PAO decides MET per SP 800-171A objective and asks for the artifact behind each, so a
  workspace that only knows "this requirement has a file" leaves the shop to map objectives by hand the week before.
  A file on a requirement backs the whole requirement until it is tagged to some of its objectives; the tags live
  on the file for the requirement it was uploaded to and on the link for a linked requirement (`objective_ids` on
  `evidence` and `control_evidence_link`, migration 0033), so one policy can back 3.1.1[a] and 3.1.2[b].
  `PUT /controls/:controlId/evidence/:evidenceId/objectives {objectiveIds}` (editor; empty list = whole
  requirement; ids from another requirement are a 400, a file not on the requirement a 404). The requirement
  page's objectives list names the files behind each objective (or how many whole-requirement files back it) and
  warns on every objective marked met with nothing behind it; each file has a "Backs ..." picker.
  `objectiveEvidence`/`normaliseObjectiveIds` in `src/shared/controls/objective-evidence.ts`; tests in
  `objective-evidence.test.ts` and `test/worker/evidence-objectives.test.ts`. Not done: objective tags on kept
  artifacts (hash only) and on the artifact hash list, objective-level gaps on the dashboard (it still checks per
  requirement), and a tag picker at upload time.
- Free employee offboarding checklist on the marketing site (2026-12-01, offboarding-checklist-template; front
  door for the People page): `/cmmc-offboarding-checklist` and `cmmc-offboarding-checklist.xlsx`
  (`apps/cmmc-site/src/offboarding-checklist.mjs`). One row per person who leaves or transfers (the app's
  `DEPARTURE_LABEL` words), four Yes/No questions and a date per step: access removed, shared passwords changed,
  devices and media back, keys collected or codes changed, CUI files handed over, a transfer's new access set. A
  worked-out Check names the first open step; access more than one day after the last day is flagged unless Notes
  says why (our default; SP 800-171 Rev. 2 sets no limit, and the page says so). The Read me maps 3.9.2's three
  SP 800-171A objectives from `official-text.json`. Linked from PS.L2-3.9.2, the training records page and home.
  `test/offboarding-checklist.test.mjs` (17 rows recalculated in LibreOffice). Not done: no import into the People
  page (the app keeps one "access removed on" date per person, not each step); the steps as a per-person checklist
  in the app if shops ask.
- Remote access and wireless template (2026-12-01, remote-access-register, marketing site; front door for the Level 2
  plan): `/cmmc-remote-access-wireless-template` and a free `cmmc-remote-access-wireless-template.xlsx` for the
  seven requirements no free template covered yet, AC.L2-3.1.12 to 3.1.17 and SC.L2-3.13.7 (23 points of the 110
  between them; four are 5-point requirements that cannot wait on a POA&M). A Remote access sheet lists every way in
  from outside, blocked ones included (VPN, remote desktop gateway, the IT provider's remote support tool, the machine
  builder's line, web sign-in) with its access control point, encryption and FIPS validation, MFA, session control and
  monitoring, split tunneling and authorized admin work; a Wireless sheet lists every Wi-Fi network with its
  authorization date, authentication and encryption, and does not ask a guest network kept apart from the CUI systems
  for strong settings. The 17 SP 800-171A objectives come from `official-text.json`; points and POA&M verdicts from
  `sprs.mjs`/`poam-rules.mjs`. Linked from the seven requirement pages. `apps/cmmc-site/src/remote-access.mjs`,
  `test/remote-access.test.mjs` (LibreOffice recalculation of every Check branch and the Summary). Not done: a register
  inside the app (the file is evidence on 3.1.12 and linked to the others today), if shops ask; per-session remote
  logs stay in the maintenance log (3.7.5).

- Quality objectives filled from the NCR log (2026-12-01, objective-from-ncr-log, Level 2 + Quality to set,
  readable on every plan): closes ncr-cost's "a cost objective that fills its months from the log by itself".
  An objective's "Results come from" is typed (the default) or one of three NCR-log figures: NCRs raised,
  pieces found nonconforming (the NCR quantity) or cost of nonconforming parts (cents / 100, uncosted NCRs
  counted as nothing and said so in the note). `quality_objective.feed`, migration 0032; `feed` on POST/PATCH.
  Every ended month from the first month to the retired month takes the log's figure by found date (the current
  month waits until it ends, so an at-most target is not "met" on the 3rd); a month with no NCRs is a zero. The
  results are stored and re-derived on every read of the register, the CSV and the management review
  (`syncFed`, written only when a figure changed, not audited; the switch is), so an NCR edited or backdated
  shows at once; a corrective action raised on a run of missed months keeps its link. Typed results are refused
  (409) on a fed objective; switching back to typed keeps the log's figures. Picking a feed on the form fills
  the log's measure and unit and an at-most target. `feedMonth`/`feedResults` in
  `src/shared/quality-objectives.ts`; tests in `quality-objectives.test.ts`, `views/Objectives.test.tsx` and
  `test/worker/quality-objectives.test.ts`. Not done: other figures already in the app (gauges calibrated on
  time from the Gauges tab, supplier on-time from the supplier list), a per-org currency label.
- NCR log template cost column (2026-12-01, ncr-log-template-cost, marketing site): the first "Not done" of
  ncr-cost below. The free `ncr-log-template.xlsx` gains an optional Cost column (after Date closed, before the two
  worked-out columns; a decimal of at least 0, shown #,##0.00 with no currency sign) that the workspace's import
  reads as `costCents`. Its Summary adds the cost recorded over twelve months, how many NCRs carry one, the cost by
  disposition, and a cost-by-month block (this month and the eleven before, oldest first, by month found) whose
  figures go straight into a scrap-cost objective. Recalculated in LibreOffice in `cmmc-site/test/ncr-log.test.mjs`
  (an older NCR's cost stays out); `test/unit/ncr-log-import.test.ts` imports 1250.5 as 125050 cents and a blank
  as null. Two shared styles (money, inputMoney) appended to `assessment-sheet.mjs` STYLES. Not done: the
  objective feed (PR 20916) and a per-org currency label.
- One evidence file, several requirements (2026-12-01, evidence-per-control-shared-files; growth path "evidence per
  control"): a file uploaded to one requirement can be linked to any other from that requirement's Evidence card
  ("Link a file you already uploaded"), the way the ISO 9001 clauses already shared files. Table stakes: one
  policy, roster or screenshot routinely backs several of the 110 requirements, and re-uploading it put the same
  bytes on the artifact hash list twice under different rows. `control_evidence_link` (migration 0031; unique per
  org, requirement and file; cascades with the file). `POST /controls/:controlId/evidence-links {evidenceId}`
  (editor; the Level 2 plan for a Level 2 requirement, as uploading needs; a link to the requirement the file was
  uploaded to is a 200 no-op) and `DELETE /evidence-links/:linkId` (removes the link only; any plan). The
  requirement page lists linked files after its own, marked "linked from <requirement>" with Unlink instead of
  Delete; deleting the file removes its links. The SSP's "Evidence files on record" counts linked files (each file
  once per requirement), the AI statement and procedure drafts see linked files' titles, and the artifact hash
  list's Requirement column names every requirement ("AC.L2-3.1.1; AC.L2-3.1.2"). Test:
  `test/worker/evidence-links.test.ts`. Not done: linking a kept artifact (hash only) to several requirements,
  and a bulk "link to these requirements" picker on upload, if shops ask; links to an assessment objective
  rather than a whole requirement once assessors ask for objective-level evidence.
- Cost of nonconforming parts (2026-12-01, ncr-cost, Level 2 + Quality to record, readable on every plan): the
  "scrap cost per NCR for the quality objectives" from Nonconforming parts, part 2, taken as table stakes (every QMS
  a quality manager compares sells a cost-of-poor-quality figure). An NCR carries an optional cost in cents of the
  shop's own currency (`nonconforming_report.cost_cents`, migration 0030; `costCents` on POST/PATCH, null clears;
  shown with no currency sign and never converted). `ncrCostSummary` totals the NCRs found in a window by
  disposition, costliest part (case-insensitive part number) and calendar month, counting only costed NCRs and
  saying how many are not; `GET /ncrs` returns it for twelve calendar months (this month and the eleven before it, `costWindowStart`; thirteen before the 2026-12-01 re-audit),
  shown as a card on the NCRs tab whose monthly figures go straight into a scrap-cost objective; the management
  review's nonconformities input gains one line for its period. The CSV gains a Cost column, and the import reads
  a cost column ("Cost", "Scrap cost ($)", "COPQ", not "Cost center"), noting a cell that is not an amount and
  importing the NCR without it. `parseMoney` reads "1,250.50", "$1,250", "80 USD" and refuses "80,50" (a comma
  is a thousands mark here). Unit tests in `src/shared/nonconforming.test.ts`, `ncr-import.test.ts`,
  `views/Ncrs.test.tsx`; worker test in `test/worker/nonconforming.test.ts`. Not done: a Cost column in the
  site's free NCR log template (its formula columns sit after the imported ones, so it needs the LibreOffice
  recalculation test redone); a cost objective that fills its months from the log by itself rather than by
  copying; a per-org currency label.

- Counterfeit parts front door (2026-12-01, counterfeit-parts-prevention, marketing site): the "counterfeit-parts register
  on the 8.1.4 row" from ISO 9001 part 3's Next item, started as a free page and workbook rather than an app feature nobody
  has asked for yet. `/counterfeit-parts-prevention` says which rules reach a small shop (FAR 52.246-26 for any item, bar
  stock and fasteners included, flowed down for higher-level quality and critical items and not for commercial products;
  DFARS 252.246-7008 and -7007 for electronic parts, 7007 only from CAS-covered primes and never in small business
  set-asides), the 60-day notice and GIDEP report, and the twelve 7007(c) areas as an outline for a small shop's
  procedure, all quoted from eCFR text saved in `apps/cmmc-site/fixtures/counterfeit/` (hash-pinned). The free
  `counterfeit-parts-register.xlsx` keeps suspect items with their report-by date and a check, sources in the 7008 order,
  and alert screening. `apps/cmmc-site/src/counterfeit-parts.mjs`, `test/counterfeit-parts.test.mjs` (LibreOffice
  recalculation). Not done: a register inside the app (the 8.1.4 row takes the file as evidence today), if aerospace
  shops ask; the GIDEP report itself stays with the shop.

- Free management review template (2026-12-01, management-review-template, front door for the Level 2 + Quality
  plan): the marketing site's `/iso-9001-management-review-template` serves a free .xlsx of the minutes, with this
  app's twelve inputs and three decisions in its order and words (`apps/cmmc-site/src/management-review.mjs`;
  `test/unit/management-review-template.test.ts` fails if `REVIEW_INPUTS`/`REVIEW_OUTPUTS`, the 12-month interval
  or the 100-action limit drift), an Actions sheet, and a Summary that names the first gap in `finaliseProblems`'
  order (dates, held, present, inputs, decisions, actions), recalculated in LibreOffice in seven cases. Linked
  from home, what it does and the 2026-11-28 management review post. Not done: an import of past reviews from
  the file into the Mgmt review tab (no shop has asked), and AS9100's on-time delivery input as its own row.

- Implemented with no evidence (2026-12-01, evidence-per-control-implemented-without-evidence, every plan): the
  "evidence per control" growth topic, started where the ISO side already was. The clause checklist has flagged
  "in place with no evidence file" since 2026-11-25; the CMMC requirements, the wedge, had no such check, so a shop
  could mark all 110 implemented, see a score, and meet the gap at the assessment. `evidenceCoverage` (pure,
  `src/shared/controls/evidence-coverage.ts`) lists the requirements whose status is "implemented" with no
  uploaded or linked file and no kept artifact (not applicable needs a reason, not a file, so it is left out); for Level 2
  a file on the Level 1 requirement mapped to the same NIST number counts, so a shop that started on Level 1 is
  not told to upload twice. `evidenceCountsByControl` (services/evidence) counts per requirement in SQL, no names
  leave the query. `GET /score` returns `evidenceCoverage` beside the score (which it never changes); the
  dashboard shows the first eight with a link to the requirements, and the requirements list gains an
  "Implemented, no evidence" filter. Marketing site's features list says so. Tests:
  `src/shared/controls/evidence-coverage.test.ts`, `test/worker/evidence-coverage.test.ts` (uploads, kept
  artifacts, another org's files never counted), `views/Dashboard.test.tsx`. Not done: evidence per assessment
  objective (a file tagged to 3.1.1[a] rather than the requirement), files attached through other tabs (a
  policy's or provider's file counts only when it is on or linked to the requirement), and the line in the SSP's
  self-assessment summary, left out because the SSP goes to the assessor.

- Onboarding in the owner's metrics (2026-11-30, sample-workspace-funnel): the Sample workspace entry's "Not done:
  counting how many sign-ups open the sample before their own". `GET /api/admin/metrics` now carries `activation`,
  the getting-started checklist counted across organizations (reached and stalled per step, all and created in the
  window; assets and colleague optional because only some checklists have them), each org decided by
  `gettingStartedSteps()` from grouped counts with the plan resolved by the new pure `planFor()`, and the profile's
  text tested for "filled" inside SQL so it never leaves the database; and `sampleWorkspace`, counted by account:
  opened (all, in the window), still open, a real organization after, before or not at all, and real-org accounts
  that never opened it. The opening is kept in a new `sample_opening` table (migration 0029, backfilled from the
  samples that exist), because removing a sample deletes its organization and audit rows. Code
  `services/admin/activation.ts`; test `test/worker/admin-activation.test.ts` (three orgs at three stages, a sample
  left out, a wrong-level affirmation, no tenant text in the body, an opening that survives removal and reopening).
  Not done: showing both in the operator console, which is not in this repository; the opening is per account
  (the first sample of either level), so Level 1 and Level 2 openings are not told apart, and "opened before
  upgrading" (the Level 2 sample's note) needs the paid plans on to mean anything.

- Getting-started reminder emails (2026-11-30, cmmc-getting-started-emails): the getting-started checklist's other
  "Next, if sign-ups stall", the two emails Job Shop Quote and PayApps send. From the daily cron after the
  affirmation reminders: "Start the Level n self-assessment" once, 3 to 30 days after an organization is created,
  while nothing is assessed (the Controls tab or "Import spreadsheet"); "Next for <org>: <step>" once, 7 to 60 days
  after, when something is assessed and the checklist is open, listing what is done and linking the next step's tab.
  Owners only, on by default, a switch under the dashboard checklist (`GET|PUT .../getting-started/emails`,
  `member_notifications.getting_started`), a signed one-click stop link signed for its own list
  (`/api/unsubscribe/getting-started`, the `/unsubscribe` page reads `list=getting-started`). Claimed in
  `onboarding_email_sent` before the send (migration 0028), released when no owner was reached; samples never get
  one. Privacy Policy says so (POLICY_VERSION 2026-11-30.1). `src/shared/onboarding-email.ts`,
  `services/getting-started/reminders.ts`; tests `src/shared/onboarding-email.test.ts`,
  `test/worker/getting-started-reminders.test.ts`; rules in docs/EMAIL.md. Not done: counting which step shops
  stall on, once sign-ups are counted (the counting is in the owner's metrics, done the same day,
  sample-workspace-funnel, above).

- Level 2 sample workspace (2026-11-30, cmmc-level2-sample, every plan; closes the sample workspace's first "not
  done"): "Open the Level 2 sample" beside "Open the sample shop" (`POST /api/me/sample-workspace` with
  `{"level":2}`) opens the same made-up shop now holding CUI in an enclave, with all 110 requirements recorded
  (a statement for each implemented one, a "Sample:" note on each gap), so a free-plan shop reads what the paid
  plan produces: SPRS score 98, the SSP and a six-item POA&M. The gaps teach the rules: 3.13.11 takes the reduced
  3-point deduction (encryption not FIPS-validated), four 1-point requirements are open and on the POA&M, and
  3.11.2 (5 points) is partly in place, so the conditional check lists it as the one blocker. Read only on the
  free plan (the existing Level 2 gate, unchanged; a PATCH gets 402); POA&M dates count from the day it is
  opened, so none starts overdue. No product is named, so the sample claims no product's validation. Marker
  `{"sample":true,"level":2}` (every existing sample check still matches); `/api/me` memberships carry
  `sampleLevel`; one of each level per account. The banner says the score, why it is not Conditional and that
  it is read only on the plan. `src/shared/sample-workspace-level2.ts`; tests in
  `sample-workspace-level2.test.ts` (score, blocker, POA&M eligibility), `test/worker/sample-workspace.test.ts`
  and `Sample.test.tsx`. Not done: counting how many free sign-ups open it before upgrading.

- Sample workspace (2026-11-30, cmmc-sample-workspace): the getting-started checklist's "Next, if sign-ups stall".
  "Open the sample shop" on the Create-your-organization card (`POST /api/me/sample-workspace`; it sits under
  `/api/me` because every `/api/orgs/<x>` path is an organization id behind requireOrg) opens a separate
  organization for a made-up 18-person CNC shop at Level 1: the system profile filled, all 15 requirements
  recorded (11 implemented with a statement, 2 partial, 1 not implemented, 1 not assessed, each gap with a
  next-step note), so the dashboard, getting-started card and SSP have something to show. Data in
  `src/shared/sample-workspace.ts`, written in one batch (`src/worker/services/orgs/sample.ts`). Marked only by
  `organization.metadata = {"sample":true}` (no migration). One per account; refused a checkout and new
  members; left out of the operator's org counts, active orgs and account lists (`notSampleOrg()` in
  `services/admin/metrics.ts`); its SSP says "SAMPLE DATA" under the title. A banner above every tab says what
  it is, with "Create your own organization" and, for its owner, "Remove the sample" (`DELETE /api/orgs/:orgId`,
  owner only, refuses any organization that is not a sample, deletes uploaded files first, then the
  organization and its rows by cascade). Tests: `src/shared/sample-workspace.test.ts`,
  `test/worker/sample-workspace.test.ts`. Not done: a Level 2 sample (done the same day, cmmc-level2-sample, above), and counting how many sign-ups open the sample before their own (done the same day, sample-workspace-funnel, above).

- Corrective-action log import (2026-11-30, corrective-action-log-import): onboarding for a shop that already keeps a
  CAR or CAPA spreadsheet. "Import a corrective-action log" on the Audits tab reads it (.xlsx sheet in the browser,
  or CSV, the log's own export included) into the clause 10.2 log, like the NCR, gauge and document imports: preview
  on every plan, apply on Level 2 + Quality, one `corrective_action.import` audit entry. A row needs the date raised
  and the nonconformity; the shop's CAR numbers are kept, rows without one get CA-nnnn after them, numbers already
  in the log are left alone (the export reads back as no change). Stages follow the form's rules: an action done
  only with a root cause, a check or closing only on top of an action done and dated no earlier, never in the
  future; "Closed" in a status cell alone is noted, not read. A closed row with no "what was checked" says so in
  its notes in words rather than inventing a check. The owner is linked only when a name or email is exactly one
  member's. `src/shared/ca-import.ts`, `services/internal-audits/import.ts`, `src/client/views/CaImport.tsx`; tests
  `src/shared/ca-import.test.ts`, `test/worker/ca-import.test.ts`. The free CAPA log template followed the same day
  (capa-log-template): `ventures/machine-shop-guides/corrective-action-log-template.html` and `.xlsx`, the
  export's 17 columns plus "Checked by", Check due and Stage as formulas, overdue shading, linked from this
  dialog; `src/shared/ca-log-template.test.ts` runs the blank file and a filled copy through this import. Not
  done: checking the header words against real CAPA logs once shops send theirs.

- Getting-started checklist (2026-11-30, cmmc-getting-started): onboarding for a shop that has just signed up. The
  dashboard opens with "Getting started: n of m done", each step ticked from the shop's own records, never by hand:
  the system profile (legal name, system name and description filled), every requirement of the level assessed
  ("3 of 15 assessed"), a first evidence file, the asset inventory (Level 2), a colleague added or invited (plans
  with more than one seat, so the free plan is not nudged toward a seat it does not have) and the SPRS affirmation
  recorded at that level. Each open step has "Open", which goes to the tab it is done on. A plan that cannot record
  Level 2 gets the Level 1 list, so every step shown can be done on it. The card is gone once every step is done,
  and "Hide" removes it in that browser (localStorage, wrapped so blocked storage only hides it for the visit).
  `GET /api/orgs/:orgId/getting-started` (every member; counts only), `src/shared/getting-started.ts`, unit tests in
  `src/shared/getting-started.test.ts` and `src/client/views/Dashboard.test.tsx`, the route in
  `test/worker/getting-started.test.ts` (each step from its record, the free plan's list, tenant isolation). Why:
  a new shop landed on a dashboard of cards with no word on where to start; PayApps, Job Shop Quote and
  Seller Books all have a first-run path. Next, if sign-ups stall: a sample workspace like PayApps' sample job, and
  the getting-started emails PayApps sends.

- SSP as a Word document (2026-11-30, ssp-docx): the SSP tab's "Download Word" (`GET .../ssp/download.docx?level=`)
  gives `ssp-level-<n>.docx`, the format primes and assessors take, beside the Markdown download that was the only
  one. Written from the same Markdown with no library (`src/shared/docx.ts`, stored ZIP from `src/shared/zip-write.ts`,
  copied from PayApps): the title, the not-a-certification notice in a box, sections as Word's own Heading 1 to 3 (the
  110 requirements are Heading 3, so the navigation pane and an inserted table of contents list them), bullets, the
  asset, provider and POA&M tables with a header row repeated on each page, and a footer with the plan's title, level,
  date and "Page n of m". The renderer's escapes (a shop's `## text` or `|`) stay text; an underscore inside a word and
  an unpaired marker print as written; control characters a paste can carry are dropped so Word never refuses the file.
  Checked: every part passes xmllint, LibreOffice opens it and prints a 26-page Level 2 plan (unit tests in
  `src/shared/docx.test.ts`, the route in `test/worker/ssp-docx.test.ts`). The free SSP template page says the
  workspace's plan downloads as .docx. Next, if shops ask: the POA&M and the policy manual as .docx the same way.

- Document master list template (2026-11-30, document-master-list-template, marketing site):
  `/document-master-list-template` and a free `document-master-list-template.xlsx` for ISO 9001 clause 7.5, the
  quality side's first record an auditor asks for and the one ISO import with no free template until now: a Master
  list sheet (400 rows) whose headers are the master list import's own (`src/shared/documents-import.ts`
  HEADER_HINTS), the app's type, status and 12/24/36-month interval words in its drop-downs, the next review worked
  out as the import does (the later of approval and last review plus the interval, month ends clamped), and an
  Auditor's check per row (obsolete, not released, external not recorded, released with no approver, review overdue
  or due within 60 days) that the import never reads; a Summary and a Read me. `apps/cmmc-site/src/document-master-list.mjs`;
  `test/document-master-list.test.mjs` recalculates twelve cases in LibreOffice, `test/unit/document-master-list-import.test.ts`
  here imports it with the app's reader. Linked from home and What it does. Next, if shops ask: the same for internal audits (their import done 2026-12-01, internal-audit-schedule-import; the free template not yet).

- Sign-up spellings (2026-11-30, signup-aliases): `/?signup` (PayApps' spelling) opened Sign in; it now
  opens Create account like `/signup` (`?signup=0`, `false` or `no` excepted), and `/SignUp` in any case
  does too (`src/client/lib/auth-mode.ts`). Checked in a browser on the built client.
- Risk assessment template (2026-11-29, risk-assessment-template, marketing site): `/cmmc-risk-assessment-template`
  and a free `cmmc-risk-assessment-template.xlsx` for RA.L2-3.11.1-3.11.3: a risk register, a vulnerability list with
  a worked-out Fix by, a scan log (scheduled or new-vulnerability; systems, applications or both) and a Settings sheet
  holding the defined frequencies the SP 800-171A objectives ask for (our defaults). Linked from the three RA
  requirement pages, home and the SSP template post. Next, if shops ask: a scan log inside the app
  (the risk register is in, 2026-12-06, risk-register), with the scan due date in the calendar.
- Incident response plan template (2026-11-29, incident-response-plan-template, marketing site):
  `/cmmc-incident-response-plan-template` and a free `cmmc-incident-response-plan-template.xlsx` for 3.6.1-3.6.3:
  the Incident response tab's own fields (lead, DIBNet reporter, certificate holder and expiry, officials and
  authorities told, a procedure per activity, test interval, approval), a Contacts and a Tests sheet, a Summary of
  the gaps that stop approval (the same list as `approvalProblems()`) and the next test date. Phases and test kinds
  checked against `src/shared/incident-response.ts`; nine DFARS 7012 quotes against the saved clause. Linked from
  the IR requirement pages, home and the SSP template post. No import: typed in, or kept as evidence on 3.6.1.
- Asset inventory template (2026-11-29, asset-inventory-template, marketing site): `/cmmc-asset-inventory-template`
  and a free `cmmc-asset-inventory-template.xlsx`: an Asset list sheet whose imported headers are `assetsCsv`'s export
  header in order (Asset, Category, Specialized asset type, Type, Location, Provided by, Owner, Notes), its category and
  kind lists the app's labels, plus four columns the import skips (Make and model, Software or firmware version and
  Last reviewed on for 3.4.1's inventory; On the network diagram for table 3's diagram line), a Check today in
  `checkInventory`/`categoryProblem` order then the diagram and the review interval, a Summary per category with
  `checkInventory`'s whole-list messages and a Read me with table 3 word for word and the six 3.4.1 objectives.
  Linked from home, what it does and CM.L2-3.4.1. Tests: `apps/cmmc-site/test/asset-inventory.test.mjs`
  (LibreOffice recalculation), `test/unit/asset-inventory-import.test.ts` (the app's importer on the published
  file). Next, if shops ask: make, model and version as asset fields in the app, so 3.4.1's inventory lives there too.
- Training records template (2026-11-29, training-records-template, marketing site): `/cmmc-training-records-template`
  and a free `cmmc-training-records-template.xlsx` for AT.L2-3.2.1-3.2.3 and PS.L2-3.9.1-3.9.2: a People sheet
  whose first nineteen headers are `personnelCsv`'s export header word for word (so the roster import reads every
  column but the worked-out ones), a Next due per training (EDATE on the Summary's interval, default 12 months,
  "Not trained", blank where it does not apply), a Check today in `checkPersonnel`'s order, a Summary per
  requirement and a Read me mapping the 13 SP 800-171A objectives (from official-text.json). Linked from home,
  what it does and the five requirement pages. Tests: `apps/cmmc-site/test/training-records.test.mjs` (LibreOffice
  recalculation), `test/unit/training-records-import.test.ts` (the app's importer on the published file). Next,
  if shops ask: the interval read from the file's Summary into the org's refresher setting on import.
- Configuration management template (2026-11-30, configuration-baseline-template, marketing site):
  `/cmmc-configuration-management-template` and a free `cmmc-configuration-management-template.xlsx` for
  CM.L2-3.4.1-3.4.9: Baselines (one per kind of system, with the ports, protocols and services needed and what is
  turned off, how settings are enforced and when the systems were last checked), a Change log whose Check compares
  the impact-analysis, decision and made-on dates (3.4.3, 3.4.4), a Software allow-list or deny-list (3.4.8), and a
  Settings sheet for the choices SP 800-171A asks to be defined (policy, who installs and how monitored, change
  restrictions and their approval; 12-month review, our default). Summary and a Read me mapping the 44 objectives
  (from official-text.json). Linked from home and the nine CM requirement pages. Kept as evidence, no import. Test:
  `apps/cmmc-site/test/config-management.test.mjs` (LibreOffice recalculation). Next, if shops ask: baselines and a
  change log inside the app, systems picked from the asset inventory.
- Audit log review template (2026-11-30, audit-log-review-template, marketing site): `/cmmc-audit-log-review-template`
  and a free `cmmc-audit-log-review-template.xlsx` for AU.L2-3.3.1 to AU.L2-3.3.9, the first template for the Audit
  and Accountability family (15 points; 3.3.1, 3.3.2 and 3.3.5 cannot sit on a POA&M): a Log sources sheet with a
  Check per source (user named, days kept against the retention, protected, clock synced, failure alert, managers,
  event types review), a Reviews sheet (log reviews, event types reviews, alert tests, with what was found and
  done), a Settings sheet for the ten things SP 800-171A asks to be defined (our default numbers), a Summary and a
  Read me mapping the 29 objectives. Linked from home and the nine AU pages; kept as evidence, no import. Test:
  `apps/cmmc-site/test/audit-log.test.mjs` (LibreOffice recalculation, the DFARS 7012(e) quotation against the
  saved clause). Next, if shops ask: a log review record inside the app, sources picked from the asset inventory.
- Patch and antivirus log template (2026-11-30, flaw-remediation-log-template, marketing site):
  `/cmmc-patch-and-antivirus-log-template` and a free `cmmc-patch-and-antivirus-log-template.xlsx` for SI.L1-b.1.xii
  to SI.L1-b.1.xv (NIST SP 800-171 3.14.1, 3.14.2, 3.14.4, 3.14.5), the last Level 1 family with no template: a
  Settings sheet for the identify, report and correct-by-severity time frames and the scan frequency SP 800-171A asks
  to be specified (our defaults; fix windows shared with the risk assessment template), a Flaws sheet with a
  worked-out Fix by and a Check, a Protection sheet (product or None with a reason, real-time scanning, automatic
  updates, definitions date, scheduled and last full scan), a Summary and a Read me mapping the 12 objectives.
  Linked from home and the eight SI pages (L1 and L2); kept as evidence, no import. Test:
  `apps/cmmc-site/test/patch-antivirus-log.test.mjs` (LibreOffice recalculation). Next, if shops ask: an import of a
  Microsoft Defender or Intune device export into the Protection sheet, and flaws tracked inside the app.
  Security alerts added 2026-12-03 (security-alert-log): Alerts and Sources sheets for NIST SP 800-171 3.14.3 (Level 2
  only, one of the 9 requirement pages with no template link listed in PR #21426), three Settings rows (act within 7
  days, check a hand-read source every 7, a subscription quiet after 60: our defaults), Summary rows and a verdict
  step; the 3.14.3 page now links the file. LibreOffice recalculates 10 alert and 8 source rows. Not done: no real
  shop's alert feed tried, and nothing in the app reads the sheets (kept as evidence).
- User access list template (2026-11-30, user-access-list-template, marketing site): `/cmmc-user-access-list-template`
  and a free `cmmc-user-access-list-template.xlsx` for AC.L1-b.1.i, AC.L1-b.1.ii, IA.L1-b.1.v and IA.L1-b.1.vi
  (NIST SP 800-171 3.1.1, 3.1.2, 3.5.1, 3.5.2): an Accounts sheet (person or process, system, username, kind,
  role, approval, sign-in check, still needed, disabled, yearly review as our default), a Devices sheet (type,
  owner, how it is verified, still in use, removed) and a Roles sheet (what each role may and may not do; the
  Accounts Role column picks from it and flags one it does not define), each with a worked-out Check, a Summary
  and a Read me mapping the 14 SP 800-171A objectives (from level1Requirements(), FCI read for CUI). Linked from
  home and the four requirement pages; kept as evidence, no import. Test: `apps/cmmc-site/test/access-list.test.mjs`
  (LibreOffice recalculation). Next, if shops ask: an import from a Microsoft 365 or Google Workspace user export.
- External systems and network boundary template (2026-11-30, external-connections-template, marketing site):
  `/cmmc-external-systems-boundary-template` and a free `cmmc-external-systems-boundary-template.xlsx` for
  AC.L1-b.1.iii, AC.L1-b.1.iv, SC.L1-b.1.x and SC.L1-b.1.xi (NIST SP 800-171 3.1.20, 3.1.22, 3.13.1, 3.13.5): an
  External systems sheet (kind, connection or use, contract information on it, how verified, how limited, approval,
  ended, yearly review as our default; a personal account holding contract information is flagged, our reading),
  Publishers and Post reviews (poster checked against Publishers, a review dated after the post and contract
  information posted anyway flagged), and Boundaries (internet edge, key internal, public-facing subnetwork; device,
  monitoring, control, protection, separation), each with a worked-out Check, a Summary and a Read me mapping the 21
  SP 800-171A objectives. With the access list, visitor log and sanitization log, and the SI log once PR #20606
  (open at the time) lands, every Level 1 requirement but PE.L1-b.1.viii has a template. Linked from home and the eight requirement pages; kept as
  evidence, no import. Test: `apps/cmmc-site/test/boundary-register.test.mjs` (LibreOffice recalculation). Next, if
  shops ask: the external systems list inside the app, fed from the SSP's external service provider table.
- Maintenance log template (2026-11-30, maintenance-log-template, marketing site): `/cmmc-maintenance-log-template`
  and a free `cmmc-maintenance-log-template.xlsx` for MA.L2-3.7.1-3.7.6: a Maintenance log sheet (one row per
  job, on site, remote or off site: who did it, access authorization and who supervised, approved tools,
  diagnostic media scanned, MFA and closed session for remote jobs, sanitized first for off-site jobs) and a
  People and tools sheet (technicians, providers, tools, remote access methods and techniques allowed, who
  approved them, yearly review as our default), each with a worked-out Check, a Summary and a Read me mapping
  the ten SP 800-171A objectives (from official-text.json). Linked from home and the six MA requirement pages;
  3.7.3's how-it-was-wiped detail points to the media sanitization log. Kept as evidence, no import. Test:
  `apps/cmmc-site/test/maintenance-log.test.mjs` (LibreOffice recalculation). Next, if shops ask: a maintenance
  log inside the app, its systems picked from the asset inventory.
- Removable media log template (2026-11-30, media-protection-log-template, marketing site):
  `/cmmc-removable-media-log-template` and a free `cmmc-removable-media-log-template.xlsx` for MP.L2-3.8.1, 3.8.2
  and 3.8.4 to 3.8.9 (3.8.3 has the sanitization log): a Media register (number, named owner, holds, CUI marked,
  distribution limitation, encryption, locked place, users, machines it may go in, status, last seen; Check flags no
  owner, unmarked CUI, encryption not FIPS-validated, lost, retired with no sanitization record, not seen in 12
  months, the last labelled our default) and a Transport log (who carried it, to whom, protected by, due back,
  received by; Check reads the register row so CUI that left unprotected or claimed encryption the stick lacks is
  flagged), a Summary and a Read me mapping the 13 SP 800-171A objectives (from official-text.json). Linked from
  home, the CNC machines page (whose USB stick station now points here) and the eight requirement pages. Kept as
  evidence, no import. Test: `apps/cmmc-site/test/media-protection.test.mjs` (LibreOffice recalculation). Next, if
  shops ask: a media register inside the app, its machines picked from the asset inventory.
- Identification and authentication template (2026-11-30, authentication-policy-template, marketing site):
  `/cmmc-identification-authentication-template` and a free `cmmc-identification-authentication-template.xlsx`
  for IA.L2-3.5.3 to IA.L2-3.5.11: a Settings sheet with the values SP 800-171A asks to be defined or specified
  (identifier reuse period, inactivity period, minimum length and complexity, change of characters, generations
  remembered, MFA methods; all labelled our defaults, with who approved them), an Accounts sheet (privileged,
  local and network sign-in, MFA on each, replay resistance, status, last sign-in checked against the inactivity
  period) and a Systems sheet (password settings checked against Settings, temporary passwords, stored and sent
  protected, hidden as typed, identifiers not reused, idle accounts disabled; single sign-on rows name the system
  they sign in through), each with a worked-out Check, a Summary and a Read me mapping the 19 SP 800-171A
  objectives (from official-text.json). Linked from home and the nine IA Level 2 requirement pages; 3.5.1/3.5.2
  stay in the user access list. Kept as evidence, no import. Test: `apps/cmmc-site/test/authentication.test.mjs`
  (LibreOffice recalculation, default and stricter Settings). Next, if shops ask: the accounts list inside the
  app, read from a Microsoft 365 or Google Workspace sign-in report export.
- Physical access list template (2026-11-30, physical-access-list-template, marketing site):
  `/cmmc-physical-access-list-template` and a free `cmmc-physical-access-list-template.xlsx` for PE.L1-b.1.viii
  (NIST SP 800-171 3.10.1), the last Level 1 requirement with no template, plus two columns marked Level 2 for 3.10.2:
  an Areas sheet (what is there, contract information there or not, how entry is limited, who approves, how it is
  watched, power/network/cooling protected, last walk-through) and a People allowed sheet (areas by name or All, key
  or badge, who authorized and when, still needed, removed on, last reviewed), each with a worked-out Check (an area
  holding contract information that is not limited, has no approver or that nobody still allowed may enter; someone
  who no longer needs access but is not removed; yearly review as our default), a Summary and a Read me mapping the
  eight SP 800-171A objectives. Every Level 1 requirement now has a free template. Linked from home, PE.L1-b.1.viii
  and the 3.10.1 and 3.10.2 pages; kept as evidence, no import. Test: `apps/cmmc-site/test/physical-access.test.mjs`
  (LibreOffice recalculation). Next, if shops ask: the areas and people inside the app, people picked from the user
  access list.
- Visitor log template (2026-11-29, visitor-log-template, marketing site): `/cmmc-visitor-log-template` and
  a free `cmmc-visitor-log-template.xlsx` for PE.L1-b.1.ix (NIST SP 800-171 3.10.3-3.10.5): a Visitor log
  sheet (escort, sign-out, visitor badge) and an Access devices sheet (keys, badges, codes by label, holder,
  returned or revoked, holder left, yearly inventory as our default), each with a worked-out Check, a
  Summary and a Read me mapping the six SP 800-171A objectives (from official-text.json) to where the file
  shows them. Linked from the PE.L1-b.1.ix page and home; kept as evidence on the requirement, no import.
  Next, if shops ask: a visitor log inside the app (sign-in on a tablet at the front door).
- NCR log import and the free NCR log template (2026-11-29, ncr-log-import, preview on every plan, adding on
  Level 2 + Quality): "Import an NCR log" on the NCRs tab reads the red-tag spreadsheet a shop keeps now
  (.xlsx sheet or CSV, the log's own export included) into the NCR log. Needs the date found, what is wrong,
  part or job and a whole-number quantity per row; keeps the shop's own NCR numbers (rows without one are
  numbered NCR-nnnn after them; a number already in the log is left alone, so re-importing changes nothing);
  each later stage (disposition, re-inspection, closing) comes in only when `validateNcr` accepts it, else the
  NCR comes in at the step before with the file's words in its disposition notes; a corrective-action number
  is linked only when that CA is in the workspace's log. One D1 batch, one audit entry.
  `src/shared/ncr-import.ts`, `services/nonconforming/import.ts`, `views/NcrImport.tsx`; unit and worker
  tests. The marketing site's `/ncr-log-template` (`apps/cmmc-site/src/ncr-log.mjs`) serves a free .xlsx
  whose headers the import reads, its status column worked out to `ncrStatus` (LibreOffice-recalculated in
  `test/ncr-log.test.mjs`; read by the app's importer in `test/unit/ncr-log-import.test.ts`).

- AS9100D aerospace additions, part 1 (2026-11-29, as9100-additions-part-1, Level 2 + Quality to record,
  readable on every plan): the eight numbered sub-clauses AS9100D adds with no ISO 9001 counterpart (8.1.1
  operational risk management, 8.1.2 configuration management, 8.1.3 product safety, 8.1.4 prevention of
  counterfeit parts, 8.4.1.1 the approved supplier list and its review, 8.5.1.1 production equipment, tools
  and programs, 8.5.1.2 special processes, 8.5.1.3 production process verification) as their own block on
  the ISO 9001 tab, collapsed until opened or started. Same status, owner, notes and evidence as an ISO
  clause, with a pointer to the tab where the records usually already live (Suppliers, Gauges, Documents,
  People). Own readiness figure; the ISO 9001 percentage, the dashboard card and the internal audits'
  clause list are unchanged. The gap report gains an AS9100D section once a row is started. Numbers from
  two IAQG documents and the licensed EN 9100:2018 preview, hashed in docs/SOURCES.md ("AS9100D"); not
  checked against a full copy, and the page says so; three headings are our description and say so. No
  migration (ids `as9100d-<number>` in the existing tables). `src/shared/quality/as9100d.ts`, unit and
  worker tests.
- Nonconforming parts (2026-11-29, nonconforming-parts-log, Level 2 + Quality): the ISO 9001 8.7 NCR log a
  machine shop keeps as red tags or a spreadsheet, on its own NCRs tab. Where found, part/rev, job, pieces,
  what is wrong, containment; disposition (use as is, rework, repair, scrap, return to supplier) with who and
  when; re-inspection required to close rework and repair; closed NCRs change only by reopening. A customer
  approval prompt (never a rule) on use-as-is and repair. "Raise a corrective action" opens CA-nnnn drafted
  from the NCR and links it back. Repeat parts (2+ NCRs in twelve months) listed; the management review's
  nonconformities input counts the period's NCRs. CSV export. Migration 0026. `src/shared/nonconforming.ts`,
  `src/worker/services/nonconforming`, `src/client/views/Ncrs.tsx`; tests in all three layers.
- Kept artifacts (2026-11-30, artifact-hash-only-records, Level 1 on every plan, Level 2 with the Level 2
  plan): closes the hash list's "not done". A requirement's page has "Kept on your systems" beside Evidence:
  the browser hashes the chosen file with Web Crypto (refused over 2 GB before reading, since `digest` takes
  the whole buffer) and posts only the name, size, SHA-256 and a free-text "where it is kept"
  (`POST .../evidence/kept`, JSON; the server lower-cases the hash, refuses anything not 64 hex characters,
  strips the path from the name with `safeFileName`). Table `kept_artifact`, migration 0027. Those lines join
  the artifact hash CSV and the `.sha256` file, with a new "Where the file is" column ("Uploaded to this
  workspace" / "Kept on your systems: ..."); "Uploaded" is now "Added". The SSP's evidence count per
  requirement includes them. Editors record and remove; removal is audited. The form says the name, title and
  location are stored, so keep CUI out of them. `src/client/views/KeptArtifacts.tsx`; tests in
  `test/worker/artifact-list.test.ts` (tenancy, plan gate, viewer refused, CSV and manifest) and
  `KeptArtifacts.test.tsx` (FIPS 180-4 "abc" vector, the body sent has no file). Not done: a kept file's
  location checked again later (the app cannot see the shop's drive; `sha256sum -c` on the .sha256 file does).
- Artifact hash list (2026-11-29, artifact-hash-list, every plan): 32 CFR 170.17(c)(4) asks the shop for "a
  list of the artifact names, the return value of the hashing algorithm, and the hashing algorithm" for the
  C3PAO to upload to eMASS, and 170.16(c)(4)/170.17(c)(4) keep the evidence six years from the CMMC Status
  Date (read on the eCFR versioner API, 2026-11-01 point in time, 29 Nov 2026; the text is saved in
  `apps/cmmc-site/fixtures/cfr170/`, hash-pinned in that site's `test/artifact-hashes.test.mjs`). Every
  upload already stored its SHA-256, so "Artifact hashes (CSV)" on the Controls tab
  (`GET .../evidence/artifact-list.csv`) lists name, hash, algorithm first, then the requirement, title,
  size, upload date and "keep until" (six years from the latest status date on the Affirmations page on or
  after the upload; a February 29 status date keeps to March 1), and flags one name for two contents or the
  same file twice. ".sha256" (`.../evidence/artifact-list.sha256`) is the same hashes in `sha256sum -c`
  format for the copies kept on the shop's own drive. Pure in `src/shared/artifact-list.ts`. Front door: the
  free in-browser hasher at https://marisstella.app/cmmc/cmmc-artifact-hashing, for files with CUI that
  never come here. Hashing files that live only in the shop's systems from inside the app: done 2026-11-30, kept artifacts (artifact-hash-only-records, above).
- Incidents, part 3a (2026-11-29, ssp-incident-response, Level 2 SSP): the SSP's 3.6.1, 3.6.2 and 3.6.3
  requirements each print one line from the Incidents tab, as of the day it is generated, beside the evidence
  count and the People tab's lines: whether the plan is approved and on what date, how many of the six 3.6.1
  activities have a written procedure and which do not; that incidents go in the register with the 7012(c)
  72-hour clock, whether the authorities and the officials told are listed, and the medium assurance
  certificate's state (no holder, no expiry date, expires, within 60 days, expired); the last test, the next
  due date (overdue marked) and the interval, said to be the shop's choice. The SSP goes to primes and
  assessors, so the lines carry no names, contacts, incident count or titles (tests check all four).
  `irSspLines` in `src/shared/incident-response.ts`, `renderSsp({ incidentResponse })`; unit, render and
  worker tests.

- Incident response plan and tests (2026-11-28, incident-response-plan, every plan): Incidents, part 2. Under
  the register, one plan per org for 3.6.1 and 3.6.2[c]-[d]: lead, deputy, who files on DIBNet, who holds the
  DFARS 252.204-7012(c)(3) medium assurance certificate and its expiry (quoted verbatim from the DITA source the
  register pins; hash in `incident-response.test.ts`), the officials and authorities told (prefilled with what
  7012 names), contacts, and a procedure per 3.6.1 phase, each tied to its 800-171A objective letter (checked
  against the control library in the test). Approval is an admin step refused until every phase and both lists
  are written; any edit returns the plan to draft. Tests for 3.6.3 (tabletop, walkthrough, simulation, a real
  incident reviewed): date (not in the future), scenario, participants, phases exercised, findings, actions with
  owner and due/done dates. The next test date is the latest test plus the shop's interval (6/12/24 months, 12 by
  default; NIST sets none and every text says so). An objectives list (3.6.1[a]-[g], 3.6.2[a]-[d], 3.6.3[a]) says
  which records evidence each one; the dashboard's incident card gets a readiness line; the calendar file and link
  get the next test, the certificate's expiry and open actions per date (counts only). Plan and test downloads as
  Markdown. `src/shared/incident-response.ts`, `services/incident-response`, migration 0025,
  `src/client/views/IncidentResponse.tsx`. Privacy and Terms updated (POLICY_VERSION 2026-11-28.7).

- Cyber incident register (2026-11-28, incident-register, every plan): an Incidents tab and a dashboard card for
  NIST SP 800-171 3.6.1 and 3.6.2 (5 points each in the SPRS score) and the two DFARS 252.204-7012 clocks: the
  report to DIBNet within 72 hours of discovery (paragraph (a)) and images kept at least 90 days from the report
  (paragraph (e)). Each incident records whether the clause is in the contract and what it affected (which says
  whether paragraph (c) applies), role and higher tier, discovery and report times (instants in UTC; the browser
  shows its own time zone), the DoD report number and when the higher tier got it, a paragraph-cited checklist
  (steps drop out by role, malware and cloud answers), a timeline, the close date and lessons learned. The
  stage (report due, no 7012 report owed, keep images, open, closed) and the checks (report overdue or late, no
  report number, a sub's higher tier untold, closed inside the hold, closed with steps unticked) are read from
  the row. CSV of the register, a Markdown record per incident (the 3.6.2 evidence), and the day each image
  hold ends in the calendar file and link (a count per day, no titles). On every plan on purpose: the 72-hour
  clock is not a paid feature. Editors record; only admins delete (an incident is evidence). Quotes re-read
  2026-11-28 from GSA's DITA source and pinned by hash; the logic is the front door's
  (`ventures/machine-shop-guides/incident.mjs`) ported to instants. `src/shared/incidents.ts`,
  `services/incidents`, migration 0020, `src/client/views/Incidents.tsx`. Privacy and Terms updated
  (POLICY_VERSION 2026-11-28.2).

- Visits counted (2026-11-28, cmmc-web-analytics): the app's CSP (`public/_headers`) refused the Cloudflare
  Web Analytics beacon the zone injects (a "violates script-src 'self'" console error on every page), so the
  live app's visits went uncounted while PayApps, Seller Books and Job Shop Quote reported theirs. It now allows
  `https://static.cloudflareinsights.com` in `script-src` and `https://cloudflareinsights.com` in `connect-src`,
  nothing else; `test/unit/headers.test.ts` holds both and the rest of the policy. Checked in Chromium against
  the live page with the new header: the beacon loads and `/cdn-cgi/rum` answers 204.
- Account email (2026-11-25): confirm the address at sign-up (sign-in refused until then), reset a
  password by email (1 hour, single use, signs out everywhere), "you already have an account" mail,
  per-user send throttles in D1, `email` in `/api/health` and a smoke-test warning, and an admin can
  no longer add an unconfirmed account to an organization ([docs/EMAIL.md](docs/EMAIL.md)). Ported
  from apps/jobshop-quote. Mail goes out once the owner onboards the sender domain.
- Workspace (2026-11-25): Level 1 and Level 2 control library checked against the official text,
  per-control status, objectives, evidence, AI-drafted implementation statements that stay drafts
  until accepted, SPRS score, SSP, POA&M with conditional-status checks (README.md).
- Billing, part 1 (2026-11-25): plans (Level 1 free; Level 2 $249; Level 2 Team $399; comp), the
  margin test and Paddle catalog, Paddle checkout and portal shipped dark, the signed webhook, the
  limits (Level 2 recording, seats, AI drafts per month, evidence storage) and the Billing tab
  ([docs/BILLING.md](docs/BILLING.md)).
- Billing, part 2: legal pages (2026-11-25). Terms, Privacy, Refund and Acceptable Use drafts in
  `docs/legal/*.md`, ported from `apps/jobshop-quote` and rewritten for self-assessment: not a
  certification, not a C3PAO, not DoD-endorsed; the affirming official decides what goes into SPRS
  and the app submits nothing; AI drafts stay drafts until accepted; not a CUI enclave (no CUI,
  ITAR or EAR data); liability capped at 12 months' fees and excludes lost contracts. The privacy
  policy names Cloudflare, Anthropic and Paddle and lists exactly what "Draft with AI" sends (the
  requirement, profile, status, notes and evidence *titles*, never evidence contents), and says the
  app sends no email today. Public at `GET /api/legal[/:key]` and `/legal/:key` in the SPA (links on
  sign-up, the sign-in page and every page's footer). Each user accepts `POLICY_VERSION` once
  (migration 0002, `legal_acceptance`) before the workspace opens; `POST /api/orgs` answers 403
  `legal_not_accepted` until then, so the gate holds server-side too. A unit test keeps the bundle
  equal to the markdown, checks the key phrases, and fails if Job Shop Quote or PayApps wording
  survives the port.

- Controls page, read only on the free plan (2026-11-25). `GET /api/orgs/:orgId` now names the
  plan whose limits apply (`plan: {key, name, level2}`); on a plan without Level 2 the Controls
  page shows Level 2 requirements, objectives and anything already recorded without the status,
  notes, draft and evidence forms, under a note that says so, with "See Level 2 plans" (to the
  Billing tab) for admins and "ask an admin" for everyone else. The server's 402 stays the gate.
- Annual affirmation record (2026-11-25). An `affirmation` table (migration 0003) holds what the
  affirming official entered in SPRS: level, kind (after a self-assessment, annual, after a POA&M
  closeout), Final or Conditional status and its date, the date affirmed, the official's name,
  title and contact (the content 32 CFR 170.22(a)(2)(i) requires), the score entered and the score
  the workspace computed at that moment (a difference is shown). `src/shared/affirmation.ts`
  works out what falls due next, quoting § 170.22, § 170.15(a)(1) and § 170.16(a)(1) as read on
  eCFR the same day: the annual affirmation a year after the last one, the Level 1 self-assessment
  a year after the status date, the Level 2 one three years after the assessment's status date (a
  closeout does not restart that clock), and a Conditional status's closeout 180 days after its
  date; February 29 moves to the 28th so a reminder is never a day late. The Affirmations tab and
  a dashboard card show them, amber within 60 days and red when past. Admins record and delete
  (audited); Level 1 records on every plan, Level 2 needs the Level 2 plan. The reminder is
  in-app only: the app sends no email (privacy policy), so an emailed reminder waits on the app
  sending email at all. The privacy policy lists the new fields.
- Affirmation due dates as a calendar file (2026-11-25). "Add these dates to your calendar (.ics)"
  on the Affirmations tab downloads `GET /affirmations/calendar.ics` (any member, tenant-scoped):
  one all-day event per due date with alarms 60 and 7 days ahead, each carrying the eCFR basis and
  a note that it is a planning aid and the app submits nothing to SPRS. UIDs are fixed per org,
  level and deadline, so re-importing after a new affirmation moves the events in calendars that
  honour UIDs. RFC 5545 escaping and 75-octet folding in `src/shared/affirmation-ics.ts`, unit
  tested; a worker test checks the dates and that another org gets a 404. No email, no new data.
- Affirmation reminder email (2026-11-25). A daily cron (`23 11 * * *`, `src/worker/index.ts`) emails
  each admin and owner 60 and 7 days before an annual affirmation, self-assessment or POA&M closeout
  falls due, from the same schedule the page shows (`services/affirmations/reminders.ts`, stages in
  `src/shared/affirmation-reminders.ts`). Each (org, level, deadline, due date, stage) is claimed in
  `affirmation_reminder_sent` before sending, so overlapping runs never send twice, and a missed day
  sends on the next run; overdue dates get no email. One message per member, each with a signed
  RFC 8058 one-click stop link (`/api/unsubscribe/affirmation-reminders`, HMAC under AUTH_SECRET,
  ported from payapps) and the `/unsubscribe` page; the Affirmations tab has the same switch
  (`member_notifications`, on by default). The privacy policy says so (POLICY_VERSION
  2026-11-25.3). Unit tests for the stages, wording and token; worker tests for both stages, no
  repeats, roles, opt-out, the stop link (tampered links 404) and cross-tenant access.

- Affirmation calendar subscription link (2026-11-25). Admins make a private link on the
  Affirmations tab (`POST /affirmations/calendar-feed`) that Google Calendar, Outlook or Apple
  Calendar subscribes to (`GET /api/calendar/<token>.ics`, no session; webcal:// offered too), so a
  new affirmation moves the dates without a re-download. Same file as the download. The token is
  32 random bytes shown once; only its SHA-256 is stored (migration 0006,
  `affirmation_calendar_feed`); "Make a new link" replaces it (the old link 404s at once) and "Turn
  the link off" deletes it, both audited. The page shows who made it and when a calendar last
  fetched it (written at most hourly). The privacy policy says who can read the link
  (POLICY_VERSION 2026-11-25.4); docs/SECURITY.md, "Calendar subscription link". Unit tests for the
  token shape; worker tests for the subscription, reset, delete, roles, cross-tenant access and 404s.

- ISO 9001:2015 clause checklist on the same evidence (2026-11-25). The 47 requirement clauses
  (4.1 to 10.3) as static data with the app's own "what shops usually keep" prompts and no ISO text
  (`src/shared/quality/`, docs/SOURCES.md, "ISO 9001"); per-org status, owner and notes (migration
  0004, `quality_clause_record`); not applicable needs a reason. Evidence is shared: files on a
  related CMMC requirement show under the clause, and any file can be linked
  (`quality_evidence_link`; deleting a file removes its links). Readiness by section (partial counts
  half, floored), clauses in place with no file, and a Markdown gap report at `/quality/report`. The
  ISO 9001 tab is readable on every plan; recording needs the $399 plan, renamed "Level 2 + Quality"
  (key still `team`). ISO 9001, part 2 (2026-11-26): the 47 numbers and headings checked against the
  contents page of ISO 9001:2015(E), fifth edition, in the publisher-licensed preview on
  standards.iteh.ai: all numbers present, 42 headings verbatim, the five "General" subclauses
  prefixed with their parent; `checkedAgainstCopy` is true and the page no longer says "not checked";
  `iso9001-contents.test.ts` pins the rows to the contents page (docs/SOURCES.md, "ISO 9001").

- Billing, part 3: deploy (2026-11-25). `.github/workflows/cmmc-deploy.yml`, by hand only, ported
  from jobshop-quote's: checks, build, `scripts/provision.mjs` (D1 and the required R2 bucket, the
  deploy config with the database id; tested pure parts in `scripts/provision.test.mjs`, run by
  cmmc-ci), migrations before the code, the Paddle catalog sync that passes the price ids read back
  as `BILLING_PRICE_IDS`, `wrangler deploy` with `APP_ENV=production` and `FAKE_EXTERNALS=false`,
  secrets copied (a generated `AUTH_SECRET` never overwritten) and a smoke test on `/api/health`,
  which now answers `app: "cmmc-workspace"` and whether checkout is on (`billing`). Checked with
  `wrangler deploy --dry-run`; the workflow has not run ([docs/DEPLOY.md](docs/DEPLOY.md)).
- ISO 9001 clause owners and a dashboard card (2026-11-25). Each clause takes an owner from the
  org's members (saved on change; someone outside the org is refused); viewers see the name.
  Readiness lists open items (gaps, partly in place) nobody owns, on the ISO page, the dashboard
  and the gap report, which gains an Owner column (names from this org's members only). The
  dashboard's ISO card shows percent in place, gaps and the unowned list on Level 2 + Quality, and
  a one-line pointer to the readable checklist on other plans.
- Import from a spreadsheet (2026-11-26). "Import CSV" on the Controls page reads a self-assessment
  sheet saved as CSV (comma, semicolon or tab; title rows and family headings above or between the
  rows are skipped). The requirement column is found by its contents: CMMC ids (AC.L2-3.1.1), NIST
  numbers (3.1.1) or, for Level 1, AC.L1-b.1.i, (b)(1)(i) and the NIST numbers behind each FAR item.
  Status, owner (matched by e-mail to members), notes and implementation statement columns are found
  by header; status by contents when no header says so. Only listed phrases count as a status (Met,
  Not met, Partially implemented, N/A, Planned...); anything else, a duplicate row, a Level 2 id in
  a Level 1 import or an unknown member is listed by line and left out. Blank cells never overwrite.
  `POST /controls/import {level, csv, apply}` previews (any editor, any plan) or applies (Level 2
  needs the Level 2 plan) in D1 batches with one `control.import` audit entry. Partial credit for
  3.5.3 and 3.13.11 is still picked by hand. `src/shared/controls/csv-import.ts`.
- Import part 2, the workbook itself (2026-11-26). "Import spreadsheet" also takes the .xlsx: it is
  read in the browser with no library (the reader from apps/payapps, `src/shared/xlsx.ts`), the sheet
  with the most requirement ids is chosen (a "Sheet" picker shows every tab and its id count), and
  only that sheet goes to the same endpoint as CSV, so one reader decides everything. Rows keep their
  Excel numbers ("Row 14"); formulas count by their saved result, and one saved without a result is
  named by row. An old .xls, a password-protected or ZIP64 workbook gets a message to save it as .xlsx
  or CSV. Tested on a workbook LibreOffice wrote (`test/fixtures/README.md`).
  `src/shared/controls/sheet-import.ts`.

- Import part 3, the POA&M sheet (2026-11-26). "Import spreadsheet" on the POA&M page takes the
  shop's existing POA&M as .xlsx (read in the browser by the same reader, the sheet with the most
  requirement ids chosen) or CSV. The requirement column is found by its contents (the ids the
  control import reads); weakness, scheduled completion, remediation, milestones, responsible and
  status by header. A row needs a weakness and a date; dates are read only as 2026-12-31,
  12/31/2026 (month first, the US form), 31 Dec 2026, Dec 31, 2026 or an Excel date number, and
  31/12/2026 is listed, never swapped. Status reads open or closed phrases only ("risk accepted" is
  listed). Same requirement and same weakness (case and punctuation ignored) as an existing item
  updates only the fields the row fills that differ, so a re-import changes nothing; two such rows
  in one sheet keep the first. The preview shows each row new or updated with its 32 CFR 170.21
  eligibility as the requirement is recorded now (an ineligible item is still imported, as adding
  one by hand is). `POST /poam/import {level, csv, apply}`: preview for any editor, applying Level 2
  items needs the Level 2 plan, one D1 batch and one `poam.import` audit entry.
  `src/shared/controls/poam-import.ts`, `src/worker/services/poam/import.ts`.

- Overdue notice (2026-11-26). The daily reminder run also sends admins and owners one email once
  an annual affirmation, self-assessment or POA&M closeout date has passed with no newer affirmation
  recorded (stage 0 in `affirmation_reminder_sent`, so it goes once per due date and overlapping
  runs never repeat it), only while the date passed at most 30 days ago, so a date that lapsed long
  before the workspace was set up does not start mailing. It names the date and its eCFR basis, says
  how long ago it passed, and asks the admin to record the affirmation if the official already
  entered it in SPRS, with the same planning-aid caveat and stop link. Passed dates lead a message
  that also lists coming ones. The checkbox, docs/EMAIL.md and the privacy policy say so
  (POLICY_VERSION 2026-11-26.4). Unit tests for the stage window and wording; a worker test for the
  one notice, no repeat, and no notice past 30 days.

- Asset inventory (2026-11-26). The Assets tab (migration 0008, `asset`) lists each asset with its
  Level 2 scoping category from 32 CFR 170.19(c) (CUI, Security Protection, Contractor Risk Managed,
  Specialized with its kind, Out-of-Scope), type, location, provider, owner and notes. Pure checks in
  `src/shared/assets.ts` flag no CUI asset, no security protection asset, a specialized asset with no
  kind, and CRMA/specialized/out-of-scope assets with no management note or reason. The Level 2 SSP
  prints the inventory by category under "2. System boundary"; CSV export (formula guard). Readable
  on every plan, recording needs Level 2, deleting never gated; audited; cross-tenant test. Each
  category shows the rule's own description and the six Specialized Asset kinds in the rule's words,
  copied from the public scoping worksheet's pinned quotes (`ventures/machine-shop-guides/scope.mjs`,
  read on eCFR 2026-11-25; eCFR was unreachable from this session). Privacy policy lists the new
  fields (POLICY_VERSION 2026-11-26.5).

- External service providers (2026-11-26). The Providers tab (migration 0009, `service_provider`)
  scopes each outside provider by table 4 to 32 CFR 170.19(c)(2)(i): CUI, Security Protection Data
  or neither, and cloud provider or not, each cell quoted verbatim (read on eCFR 2026-11-26; quotes
  hash-pinned in `src/shared/service-providers.test.ts`). It records services, the FedRAMP basis
  for a cloud provider holding CUI, where the service description and customer responsibility matrix
  are kept, notes, and the Level 2 requirements the CRM assigns to the provider or shares. The
  Level 2 SSP prints a provider table under the system boundary and an "External service providers"
  line on each requirement they carry. Pure checks; same plan gate, roles and audit as the assets;
  cross-tenant test. Privacy policy lists the fields (POLICY_VERSION 2026-11-26.6).

- Asset inventory, part 2: import (2026-11-26). "Import spreadsheet" on the Assets tab reads an
  asset list (.xlsx read in the browser, the sheet with the most readable rows picked; or CSV), this
  inventory's own CSV export (formula guard undone) and the CSV the public scoping worksheet exports
  (tested on its real `inventoryCsv(exampleScope())` output, `test/fixtures/`). Name and category are
  found by header; the category only from its own cell (this app's labels, the worksheet's, or
  CUI/SPA/CRMA/OOS), never inferred from a device type, so a row without one is listed and left out,
  as are the worksheet's "Not resolved" rows. A specialized asset's kind comes from its column or a
  worksheet kind naming exactly one kind ("IoT / IIoT device" names two: listed, not picked). The
  worksheet's CRMA policy and out-of-scope separation columns go into the notes the inventory check
  asks for. Same name (case and punctuation ignored) updates only the fields that differ, so
  re-importing changes nothing; the 2,000-asset cap is checked before applying. Preview on any plan,
  apply needs Level 2; one `asset.import` audit entry; cross-tenant test.

- Asset inventory, part 2: the scoping worksheet's saved file (2026-11-26). The same "Import
  spreadsheet" also takes the JSON file the public worksheet's "Save as a file (JSON)" writes (format
  `machine-shop-guides/cmmc-scope`). That file holds answers, not categories, so the worksheet's Level
  2 `normaliseScope` and `classify` are ported to `src/shared/scope-worksheet.ts` (the category
  decision only) and checked against the worksheet's own results for every combination of answers
  per kind (456 cases, `test/fixtures/scoping-worksheet-classify.json`). A "Not resolved" asset is
  listed with the worksheet's open question; an IoT / IIoT asset is listed, not picked; the asset's
  place in the worksheet's list is its line ("Asset 12" in the preview). A Level 1 file is read by its
  CUI answers with a note; another JSON file or broken JSON is refused with a reason. The worksheet
  kind becomes the type; policy and separation go into the notes as from the CSV. The example shop's
  JSON and CSV import to the same categories (unit test); worker test for preview, apply and a
  re-import that changes nothing.

- External service providers, part 2 (2026-11-26): the service description and CRM can each be one
  of the org's evidence files (migration 0010, `service_description_evidence_id` and
  `crm_evidence_id`), picked on the Providers form beside the typed reference; either one satisfies
  the check. Another org's file or a missing id is refused; deleting the file clears the link. The
  SSP prints the file by title and SHA-256 prefix. The Controls list and each Level 2
  requirement's page show "Carried by X; shared with Y" from the providers' marks (non-ESPs never).
  Worker tests cover linking, cross-tenant refusal, unlink on delete and the Controls lines.

- Asset inventory, network diagram (2026-11-26). Table 3 to 32 CFR 170.19(c)(1) gives the CUI,
  Security Protection, Contractor Risk Managed and Specialized Asset rows the same line, "Document
  in the network diagram of the CMMC Assessment Scope." (re-read on eCFR 2026-11-26, same file
  sha256 69465e2b...f197). The Assets tab's "Network diagram" card links one of the org's evidence
  files (migration 0011, `org_profile.network_diagram_evidence_id`), picked from those uploaded or
  uploaded there with the no-CUI attestation. The inventory check asks for it when an in-scope asset
  is listed (out-of-scope assets alone never); the Level 2 SSP names it under the asset inventory
  heading by title, file name and SHA-256 prefix, or says it is not yet linked and quotes the rule.
  Another org's file or a missing id is refused; deleting the file clears the link; linking needs the
  Level 2 plan, unlinking does not; both audited. Worker tests cover all of it plus roles and plan.

- POA&M import, day/month dates (2026-11-26): numeric dates are read in one order for the whole
  date column. Left to the sheet, it is day/month/year when some cell can only be day first
  (31/12/2026, or dots: 31.12.2026) and none can only be month first, said in a note naming the
  line; otherwise month/day/year as before. A "Dates like 03/04/2026 are" picker on the import
  overrules it (route field `dateOrder`, `mdy`/`dmy`), and the preview says how many numeric dates
  were read which way. A cell that does not fit the column's order is listed with a hint, never
  swapped on its own. `readDateOrder` and `numericDateOrder` in `src/shared/controls/poam-import.ts`.

- External service providers, part 3, the CRM read into the marks (2026-11-26): "Fill from the
  matrix" on the Providers form reads the provider's customer responsibility matrix (.xlsx in the
  browser, the sheet with the most requirement ids picked, or CSV) into the Provider/Shared marks.
  Two layouts: one responsibility column (Customer, Provider, Shared, Inherited, Hybrid, N/A, the
  provider's own name) or a column per party (Customer, Provider or the provider's name, Shared)
  marked with an X or holding that party's description, "None" and "N/A" counting as unmarked. Ids
  are CMMC ids, Rev. 2 numbers or 800-171A objectives (3.1.1[a]) counted for their requirement; a
  requirement whose rows disagree is marked shared and the disagreement listed. A Rev. 3 matrix
  (03.01.01) is refused with the reason; unreadable cells are listed by line and left out;
  requirements the file does not list keep their marks. Nothing leaves the browser until the
  provider is saved, and the PATCH checks the marks again. `src/shared/crm-import.ts`.

- External service providers, part 3, the provider's files uploaded on its form (2026-11-26): the
  service description and CRM fields each have "Upload a file here": the file goes to the org's
  evidence with no requirement attached (POST /evidence, the same no-CUI attestation), is picked in
  that field at once, and the link is kept when the provider is saved. After "Fill from the matrix"
  the CRM field offers the matrix just read ("Keep the matrix you read as this file"), so one file
  choice fills the marks and keeps the document. A .csv the browser labels
  `application/vnd.ms-excel` (Windows) or an untyped .xlsx is sent as its extension's type instead
  of being refused. `src/client/views/EvidenceUpload.tsx`, tested in `EvidenceUpload.test.tsx`.

- Security policies (2026-11-26). A Policies tab (migration 0012, `security_policy` and
  `security_policy_event`) with one written policy per NIST SP 800-171 Rev. 2 family: a starter text
  that restates the family's requirements in their official wording and copies in accepted
  implementation statements as procedures (never AI drafts), an owner, a review interval (6/12/24/36
  months; NIST sets none), admin approval that keeps the exact approved text, revisions as drafts
  while the approved version stays in force, "Reviewed, no changes", history, downloads (one, any
  approved version, or the whole manual) and SSP section 8. Read on every plan; writing needs the
  Level 2 plan. Privacy policy lists the new records (POLICY_VERSION 2026-11-26.7).
  `src/shared/security-policies.ts`, `services/security-policies`, `views/Policies.tsx`; unit and
  worker tests including roles, plan gate and cross-tenant reads.

- Security policies, part 2: review dates in the calendar and on the dashboard (2026-11-26). Each
  approved policy's next review date is an all-day event in the same `.ics` file and subscribable
  link as the affirmation dates (UID per org and family, so a review moves it; alarms 60 and 7 days
  ahead, matching the Policies tab's amber window). Only the family's fixed name goes in, never the
  policy's title, text or owner; the privacy policy and docs/SECURITY.md say so (POLICY_VERSION
  2026-11-26.8). The Policies tab links the file once a policy is in force. A dashboard card (Level 2
  target) shows how many families have an approved policy, drafts not yet approved, and overdue
  then due-soon reviews by date. `renderAffirmationCalendar({ policyReviews })`,
  `policyReviewDates`, `PoliciesCard`; unit, component and worker tests (no title or text in the
  file, a draft adds no event, the subscribed link, cross-tenant).

- Security policies, part 3: "Draft with AI" for a procedure (2026-11-26). On the Policies tab, each
  requirement of the open family has "Draft with AI" (editors, Level 2 plan): numbered steps from
  that requirement's notes, accepted statement, evidence titles and the service providers recorded
  as carrying it, with `[CONFIRM: …]` and a question for every missing fact and a question for any
  number not in the inputs (step numbers aside). The policy owner's name is never sent; the model is
  told only whether there is one. Drafts live in `policy_procedure_draft` (migration 0013, one per
  requirement, a new draft replaces the old), never in the policy text, the template, the SSP or a
  download. "Put in the policy and save" is enabled once every placeholder is resolved: it puts the
  edited text under the requirement's `### 3.x.y` heading (`replaceProcedure`, headings in the text
  escaped; a missing heading is reported, not guessed), saves (an approved policy starts its next
  version as a draft) and discards the draft. Approve shows how many `[CONFIRM: …]` remain in the
  text. Each draft is a `policy.procedure_draft` audit row and counts against the plan's AI drafts
  a month (402 before the model is called). Terms and Privacy Policy say what the model sees
  (POLICY_VERSION 2026-11-26.9). `services/drafting/procedure*.ts`, `views/Policies.tsx`; unit,
  component and worker tests (plan gate, viewer, allowance, other family, cross-tenant).

- Personnel and training records (2026-11-26). A People tab (migration 0014, `person`, and
  `org_profile.training_refresh_months`) records who uses the systems in scope: job title, optional
  email, access to systems containing CUI, security duties and which, when and how they were
  screened (method only), when access was granted, the last security awareness (3.2.1), role-based
  (3.2.2, people with security duties only) and insider threat (3.2.3) training, and for a departure
  or transfer when access and credentials were removed (3.9.2). Next due dates follow the org's
  refresher interval (admin setting, 6/12/24/36 months, default 12; NIST sets none and the page says
  so); 31 January plus a month is the last day of February, never 1 March. Checks name each gap
  with its requirement (training missing or overdue, screening missing or after access, duties not
  described, nobody with security duties, departure with no removal date) and count coverage per
  requirement, quoting it from the control library; counts set no status. Future dates refused;
  CSV export with next due dates and a formula guard. Read on every plan, record on Level 2, delete
  on any plan; writes audited. The privacy policy lists the fields (POLICY_VERSION 2026-11-26.10).
  `src/shared/personnel.ts`, `services/personnel`, `views/People.tsx`; unit tests (dates, states,
  checks, CSV) and worker tests (checks, interval, roles, plan gate, audit, cross-tenant).

- Personnel, part 2: roster and training completion import (2026-11-26). "Import roster or
  completions" on the People tab reads a roster (CSV, an .xlsx sheet read in the browser, or the
  page's own export) or a training provider's completion report. Columns by header (name or first
  and last, email, job title, yes/no CUI access and security duties, each date); people matched by
  email, else by name (a same-name row with a different email is a new person). Blank cells keep;
  a training date only moves forward, so last year's export never undoes this year's training.
  A completion report (a completion date column, one row per course, a status other than
  completed or passed left out) updates only people already listed and records a course only for
  the trainings the person ticks for it, never read from the course title; the latest completion
  per person wins. Dates use the POA&M reader (one order per file, detected or chosen); future
  dates refused; each result re-validated with the People rules before it is saved. Preview on any
  plan, apply on Level 2, one batch and one `person.import` audit row. No new fields, so the
  privacy policy is unchanged. `src/shared/personnel-import.ts`, `services/personnel/import.ts`,
  `views/PeopleImport.tsx`; unit, component and worker tests (matching, forward-only dates, course
  choice, plan gate, viewer, cross-tenant).

- Personnel, part 3: training due dates in the calendar and on the dashboard (2026-11-26). The
  calendar file and the subscribable link carry each training refresher date as one all-day event
  per training and date, "Training due: Security awareness (AT.L2-3.2.1), 3 people", with the
  same 60- and 7-day alarms. Counts only, never names, so the link stays free of personal data; UID
  per org, training and date. Current people and trainings that apply to them only (role-based for
  people with security duties); someone with no date yet has no refresher date and is listed on the
  dashboard instead. A Level 2 dashboard card counts overdue, due within 30 days and no date
  recorded, and lists them in that order (overdue oldest first, up to 8 lines). `GET /people` adds
  `attention`. The privacy policy and docs/SECURITY.md say what the link now carries
  (POLICY_VERSION 2026-11-26.11). `trainingDueDates`, `trainingAttention` in
  `src/shared/personnel.ts`, `renderAffirmationCalendar({ trainingDue })`, `TrainingCard`; unit,
  component and worker tests (grouping, names left out, interval, order, feed).

- Subcontractors and suppliers (2026-11-26). A Suppliers tab (migration 0015, `supplier`) lists the shops
  an org sends drawings, specs or contract information to: what the order sends (CUI, FCI only or neither),
  whether it is for COTS items, the CMMC level flowed down (the shop's choice: 32 CFR 170.23 could not be
  read, docs/SOURCES.md, "Suppliers"), the supplier's status (the seven in DFARS 252.204-7021's definition),
  its date, the latest affirmation, CMMC UIDs (10 letters and digits each), whether the PO carries the
  clause and its reference, and the dates the status was checked and the order awarded. Checks quote the
  clause (12 verbatim quotes, hash-pinned): status at the level "or higher", "current" per paragraph (a)
  (Conditional 180 days, Final L1 one year, Final L2/L3 three years, affirmation one year; amber within 60
  days), CUI flowed at Level 1, the clause missing ((f)(1), not for COTS or orders with no FCI or CUI), no
  status check or one after award ((f)(2)). CSV export with the "current through" date and a formula
  guard. FCI-only Level 1 flow-down records on every plan; CUI or a Level 2 or 3 requirement needs the
  Level 2 plan; writes audited. The privacy policy lists the fields (POLICY_VERSION 2026-11-26.12).
  `src/shared/suppliers.ts`, `services/suppliers`, `views/Suppliers.tsx`; unit, component and worker tests
  (currency edges, level order, validation, plan gate, roles, audit, cross-tenant).
- Suppliers, part 3: current-through dates in the calendar and on the dashboard (2026-11-26).
  `supplierDueDates` groups the suppliers the clause applies to by the last day their CMMC status or
  their affirmation is current (paragraph (a)), one event per date and part with a count and a UID
  per org, part and date, alarms 60 and 7 days ahead, in both the downloaded .ics and the subscribable
  link; never a supplier's name, so a leaked link does not list the supply chain (docs/SECURITY.md).
  `supplierAttention` feeds a dashboard card on every plan: not current first, then running out within
  60 days, then status or a date missing, with "N / M with no open gap". Privacy Policy updated
  (POLICY_VERSION 2026-11-26.13). Unit, component and worker tests (feed and file carry the events and
  no name; the dashboard list order).
- Suppliers, part 4: the level suggested from 32 CFR 170.23 (2026-11-26). eCFR answered once asked for a
  compressed response; its text is quoted in `FLOWDOWN_RULE_QUOTES` (6 verbatim quotes, hash-pinned,
  docs/SOURCES.md). `suggestFlowdownLevel` applies (a)(1)-(4) from what the order sends and the prime
  contract's level; the form shows the suggestion with the paragraph's words and a "Use" button, and the
  "choose the level" gap names the minimum. FCI-only orders flowed down above Level 1 get a note, not a gap.
  No migration: the prime contract's level is a form-only input.
- Suppliers, part 5: the approved-supplier list imported (2026-11-28, supplier-list-import). "Import a
  supplier list" on the Suppliers tab reads the shop's ASL (.xlsx, read in the browser with only the
  chosen sheet sent, or CSV) and this register's own CSV export, which reads back with no change. Columns
  by header (Supplier/Vendor/Subcontractor, what they supply, information flowed, COTS, level flowed
  down, CMMC status and its date, latest affirmation, UIDs, clause, PO, checked and awarded dates, notes),
  under a title block; a row with the same name updates that supplier's filled, differing fields only.
  What the order sends is never guessed: read from a cell that says CUI, FCI or neither (a "CUI?" yes/no
  column counts its yes only), else the row is left out until the person picks, for the whole file,
  what such rows send. An ASL's "Status" (Approved, Conditional) is the shop's approval, so only a
  header saying CMMC is read as the CMMC status, and a status or level that does not name its stage and
  assessor ("Level 2") is left blank with a note. Unreadable or future dates, bad UIDs and yes/no cells
  blank only that field; a CMMC Status Date with no status or an affirmation before the status date is
  blanked, and each row is checked with the form's own `validateSupplier`. Numeric dates use the POA&M
  import's day/month rule with a choice. Preview on any plan; applying needs the Level 2 plan when a row
  records CUI or Level 2/3, as the form does; one D1 batch, one `supplier.import` audit entry, 500 cap.
  No migration, no new stored field. `src/shared/suppliers-import.ts`, `services/suppliers/import.ts`,
  `views/SupplierImport.tsx`; unit, component and worker tests (round trip, re-import changes nothing,
  plan gate, roles, tenants).

- Personnel, part 4: counts in the SSP (2026-11-26). On Level 2, each of AT.L2-3.2.1-3.2.3 and
  PS.L2-3.9.1-3.9.2 in the SSP's requirement section carries one line from the People tab, dated
  the day it was generated: the coverage count ("2 of 3 current people have up-to-date security
  awareness training"), the refresher interval for the three trainings (the org's choice, and that
  NIST sets none), and how many open gaps the People tab lists. A zero says what it means ("No
  departures or transfers recorded"); an empty roster says none are recorded. Counts only, never
  names or emails, since the SSP goes to primes and assessors; no new fields, so the privacy policy
  is unchanged. `personnelLine` in `services/ssp/render.ts`; unit tests (line, interval, gaps,
  empty roster, Level 1) and a worker test (counts through `/ssp`, no names).

- ISO 9001 document control, part 1 (2026-11-26): the master list (clause 7.5) on a new Documents
  tab. Each controlled document has a number (unique per org), title, type, origin (ours, or issued by a
  customer, standards body or supplier, with who issued it), working revision, status (draft / released /
  obsolete), the revision in force, owner, where the controlled copy is kept, a 12/24/36-month or no
  periodic review, and notes. Release records the approver (a member, default the actor), approval and
  effective dates (not in the future, effect not before approval) and a change summary (required after
  the first release); "Start rev" opens the next revision as a draft (A to B, Z to AA, 01 to 02, "Rev C"
  to "Rev D") while the last released one stays in force; a released revision is never edited in place,
  and a revision name is never released twice. "Reviewed" moves the review date on; "Withdraw" marks it
  obsolete with a reason and keeps it, with its history; only never-released drafts can be deleted.
  History per document (`controlled_document_event`, migration 0016), the master list as CSV (formula
  guard, approver and owner names), and checks: never released, review overdue or due within 60 days,
  no approver, no location, no owner. Readable on every plan; recording needs Level 2 + Quality, as the
  checklist does; writes audited; tenant-scoped. No ISO text (docs/SOURCES.md, "Document control"). The
  privacy policy lists the fields (POLICY_VERSION 2026-11-26.14). `src/shared/document-control.ts`,
  `services/documents`, `views/Documents.tsx`; unit tests and worker tests (lifecycle, plan gate, roles,
  cross-tenant). This makes the site's "document control" line on the Level 2 + Quality plan true;
  internal audits and corrective actions on the same line followed the same day (below).

- ISO 9001 internal audits and corrective actions, part 1 (2026-11-26): a new Audits tab. The audit
  programme (clause 9.2): each audit's title, clauses (from the 47-clause list) or process in scope,
  planned date, auditor (a member, or an outside auditor by name), done date and summary, or cancelled
  (kept). Findings per audit graded major / minor nonconformity, observation or opportunity for
  improvement, each with a clause and what was seen. A finding opens one corrective action (clause
  10.2), numbered CA-0001 per org, raised on the audit's date; actions can also be logged from a customer
  complaint, a return, a supplier, the shop floor or a customer audit. Each records the nonconformity,
  the immediate correction, root cause, action, owner, due and done dates (root cause required before
  done), a check date (90 days after the action by default), and the effectiveness check: effective
  closes it, not effective keeps it open and a changed action clears the check for a new one (the old
  result kept in the notes). Checks: audit overdue or within 30 days, an auditor who owns a clause in
  scope on the ISO 9001 checklist (audits own work), nonconformity with no corrective action, applicable
  clauses (the checklist's not-applicable ones left out) not audited in 12 months and not planned,
  action or check overdue or within 14 days, not effective, no owner or due date. Corrective-action log
  CSV (formula guard). Audits with linked actions, findings with an action and closed actions are never
  deleted. Tables `internal_audit`, `audit_finding`, `corrective_action` (migration 0017); readable on
  every plan, recording on Level 2 + Quality; writes audited; tenant-scoped. Privacy policy lists the
  fields (POLICY_VERSION 2026-11-26.15). No ISO text (docs/SOURCES.md, "Internal audits and corrective
  actions"). `src/shared/internal-audits.ts`, `services/internal-audits`, `views/Audits.tsx`; unit tests
  and worker tests (lifecycle, not-effective retry, independence check, plan gate, roles, cross-tenant).
  With document control, this makes the site's Level 2 + Quality line (document control, internal
  audits and corrective actions) true.

- Evidence without R2 (2026-11-27, cmmc-files-without-r2): the shared Cloudflare token is refused on
  R2 ("Authentication error [code: 10000]", PayApps run 45947552522), and `provision.mjs` stopped the
  deploy there, so `cmmc-deploy` could not have succeeded. Now `ctx.files` is R2 when `FILES` is bound,
  else D1's `file_blobs` (1 MiB chunks written in one batch, a torn read refused; migration 0018);
  reads fall back to D1 after R2 is bound, so nothing is copied. `provision.mjs` deploys without the
  bucket on "not enabled" or code 10000 and writes `files=r2|d1` to the job output; `/api/health`
  answers `"files": "r2" | "d1"`. Ported from Job Shop Quote (PR #19749), live that way since its first
  deploy. `test/worker/file-store.test.ts` uploads, downloads and deletes evidence with no bucket.

- The marketing site opens and is served (2026-11-27, cmmc-site-served). The app went live at
  `https://cmmc.marisstella.app` (cmmc-deploy run 46022366507: `/api/health` ok, email on, files in D1,
  billing dark). `apps/cmmc-site/src/launch.mjs` is the one switch (`APP_URL`, `PAID_PLANS_ON`): open,
  every page's call to action and the header link "Start free" to `/signup?from=cmmc-site/<page>` and
  "Sign in"; the early-access pages and form are gone; pricing shows the app's own plans
  (`src/plans.mjs`, which `test/plans.test.mjs` checks against `src/shared/plans.ts`: names,
  descriptions, prices, annual prices, feature lines), the paid ones "not on sale yet"; the privacy
  notice says the site keeps nothing and links the app's policy; the security page no longer says
  files are in R2 and names the app's four roles; a no-warranty footer. The old proposed prices
  ($39/$149/$249) were meant to appear nowhere; the pre-launch pricing branch and `docs/PRICING.md` kept
  them until 2026-11-28, when `platform/ci/check_price_claims.py` found them and both moved to the catalog. The catalogue builds the site straight from source
  (`platform/pages/cmmc-site.mjs`, no committed export) into `marisstella.app/cmmc/`, listed in the
  sitemap index. On that static host the SPRS calculator scores in the browser: `build.mjs` ships
  `sprs.mjs` itself as `sprs.js` with the official data inlined, and `sprs-page.js` applies it to the
  page (ticks kept, result, noindex), the same functions the Worker runs (tested equal); the submit
  button sends `calc=1`, so "nothing ticked" scores 110 instead of showing no result. The app's sign-in
  screen opens on "Create account" at `/signup` or `?mode=signup` (`src/client/lib/auth-mode.ts`).
- Internal audits, part 3, the audit report (2026-11-28, audit-report): "Download audit report" on
  each audit in the Audits tab, `GET /audits/:id/report.md` (every member, tenant-scoped, no-store).
  Status and dates, auditor (member or outside) and the independence line (names the clauses in scope
  the auditor owns on the checklist), scope by clause number and heading, the summary, every finding
  ordered major, minor, observation, improvement, with what was seen and the corrective action it
  opened (reference, stage, due or closed date, owner) or "none opened yet" for a nonconformity, what is
  still open for that audit (the Audits tab's own checks), and blank sign-off lines. The record clause
  9.2 asks a shop to keep for each audit's results, built from what the workspace holds; no ISO text.
  Typed text is quoted line by line with Markdown characters escaped, so a summary starting "#" or "---"
  stays text. `auditReportMarkdown` in `src/shared/internal-audits.ts`, `auditReport` in
  `services/internal-audits`; unit, worker (viewer reads, other tenant 404) and view tests.

- Enduring exceptions and temporary deficiencies (2026-11-28, cmmc-enduring-exceptions; the medium
  defect the 2026-11-26 and 2026-11-28 audits left open): an implemented Level 2 requirement can carry
  an enduring exception (described with its mitigations) or a temporary deficiency (its operational plan
  of action), 32 CFR 170.24(b)(1)(i)-(ii). With a non-blank description it scores MET even with an
  objective not met, is listed in `exceptions` rather than `objectiveConflicts`, and the SSP prints the
  description under the requirement and the list in section 5. Level 1 ignores it and the API refuses
  it there; any status but Implemented clears the kind and keeps the text. Migration 0023. Control
  import now counts its bound values per row from the table (the new column took a row from 7 to 8
  and broke the 110-row import), `test/worker/control-import.test.ts`. Audit:
  `portfolio/quality/audits/2026-11-28-cmmc-reaudit-b.json`.

- Enduring exceptions, part 2 (2026-11-28, cmmc-enduring-exceptions-part-2): 32 CFR 170.24(b)(1)(i),
  (ii), (c)(2)(i)(B)(5) and the 170.4 definitions of "Enduring Exception" and "Temporary deficiency"
  re-read on eCFR and pinned verbatim in `official-text.json` (`exceptionRules`), extracted by
  `scripts/extract_official_text.py` (the rest of the file was re-extracted unchanged); the first
  audit's reading matched. Neither kind counts on 3.12.4, the SSP itself (`EXCEPTION_REFUSED_NIST_IDS`):
  the API refuses it, the score and the SSP ignore one saved before, and the requirement page says why.
- Login banner front door (2026-12-01, login-banner-template): `/cmmc-login-banner` on the marketing site, for
  searches such as "CMMC login banner" and "AC.L2-3.1.9": the requirement and objectives, NIST's discussion
  (humans-only, secondary notices, posters in lieu of a banner, counsel approves the wording), Microsoft's two
  "Interactive logon: Message title/text" settings and their Group Policy location, OpenSSH's `Banner`, and a free
  in-browser builder for the text (company, optional contact, CUI and export-controlled lines). Linked from the
  AC.L2-3.1.9 page (a home link was dropped: that paragraph conflicted with three parallel runs). Not done: macOS steps (Apple's support pages were rate limited from the session), a
  banner field in the app's SSP for 3.1.9, if shops ask.
- Terms, Privacy Policy, Refund Policy and Acceptable Use on the marketing site (2026-12-01, claim
  `cmmc-site-legal`; jobshop-quote's `jobshop-site-legal` entry left "CMMC's marketing site has the same gap").
  Why: Paddle's account verification reads pricing, terms, privacy and a refund policy on the merchant's
  domain, and that review is what stands between the Level 2 plans and a paying shop. Before this,
  https://marisstella.app/cmmc/terms and `/refunds` answered 404, and the app's `/legal/*` pages are a
  single-page app a reviewer without JavaScript sees as an empty shell. `apps/cmmc-site/src/legal.mjs` now
  renders this app's own `docs/legal/{terms,refunds,privacy,acceptable-use}.md` (the text the app asks users
  to accept, so there is one source) to static `/terms`, `/refunds`, `/privacy-policy` and `/acceptable-use`
  on the open build, linked from every footer, the pricing page and the site's privacy notice, and listed in
  the sitemap and llms.txt. `apps/cmmc-site/test/legal.test.mjs` checks every heading, list item, table cell
  and paragraph of each document reaches its page. Not done: Seller Books' site (its own open PR #20977).

- Word for every document (2026-12-03, docx-every-document): the internal audit report, management review minutes, ISO
  9001 self-check, the policy manual and each policy version, the incident response plan, each incident record and each
  incident response test record download as Word beside their Markdown, at the same path ending `.docx` (one helper,
  `docFile` in `src/worker/routes/org/index.ts`, picks the format from the path and runs the SSP's writer,
  `src/shared/docx.ts`). Each tab's button now offers "(Word)" first and "Markdown" beside it. Before this only the SSP
  and the supplier answers had a Word file, and a shop handing minutes or an audit report to a registrar had a .md file
  most of them cannot open. Tests: each route's worker test reads the .docx back (`test/worker/docx-download.ts`). Not
  done: the POA&M as .docx (it is a CSV/table export today) and opening each new file in Word itself (the writer was
  checked in LibreOffice when the SSP shipped, 2026-11-30).

## Must do before a public launch

- Done 2026-11-27: `cmmc-deploy` ran by hand twice (46022366507, 46040310064; [docs/DEPLOY.md](docs/DEPLOY.md)),
  and now runs on every merge that touches `ventures/cmmc/` (Markdown excepted; cmmc-deploy-on-merge)
- Owner: Paddle secrets and a notification destination (docs/BILLING.md, "Turning it on")
- Done 2026-11-26: operator (Maris Stella Labs LLC, Colorado) and contact email filled in; launch is
  agent-approved under `docs/legal/OPERATOR.md`. No attorney review (open checks listed there)

- ISO 9001 dates in the calendar and on the dashboard (2026-11-27). The downloaded `.ics` and the
  subscribable link carry controlled documents' review dates (one event per date, "Document review
  due: 3 controlled documents"), planned internal audits, and each open corrective action's next
  date: its action due date until the action is done (or again after a check found it did not
  work), then the date to check it worked (`caNextDate`); one event per kind and date with a count,
  UID per org, kind and date, the same 60- and 7-day alarms. Never a document's or audit's title or a
  nonconformity's text, which can name a customer, part or person (docs/SECURITY.md). An "ISO 9001
  dates" dashboard card on Level 2 + Quality merges document reviews (60 days), audits (30) and
  corrective actions (14), overdue first, oldest first, up to 8 lines, from `needingReview` and the
  new `attention` on GET /audits (`qualityAttention`). The Affirmations tab and the Privacy Policy say
  what the file and link now carry (POLICY_VERSION 2026-11-27.1). `qualityDueDates`,
  `qualityAttention` in `src/shared/internal-audits.ts`, `renderAffirmationCalendar({ documentReviews,
  qualityDue })`, `QualityDatesCard`; unit, component and worker tests (stages, grouping, windows,
  order, no titles in the file or link, cross-tenant).

- DFARS cyber clauses page (2026-11-27, cmmc-site): `/dfars-cybersecurity-clauses` on the marketing site
  takes the eight clauses a defense PO lists (FAR 52.204-21; DFARS 252.204-7008, -7012, -7019, -7020,
  -7021, -7024, -7025): provision or clause, what each asks, the clocks (72 hours, 90 days, 3 years,
  14 business days, 1 year / 3 years / 180 days, 10 Nov 2028 from DFARS 204.7504) and what flows down,
  each quotation checked word for word against the eCFR text saved in `apps/cmmc-site/fixtures/dfars/`
  (hashes pinned, `test/dfars-clauses.test.mjs`). The Level 1 vs Level 2 explainer links to it. A front
  door for "DFARS 7019 vs 7020" style searches, ending on the free Level 1 sign-up.

- Self-assessment spreadsheet (2026-11-28, cmmc-site): `/cmmc-self-assessment-spreadsheet` gives away
  `cmmc-level-2-self-assessment.xlsx`, built with the site (`src/assessment-sheet.mjs`, nothing committed):
  all 110 requirements with points and POA&M rule, a Status list, partial credit on 3.5.3 and 3.13.11,
  points lost and "must close first" per row, and a Score sheet (SPRS score, counts, Final/Conditional/neither,
  points lost by family). `test/assessment-sheet.test.mjs` recalculates seven cases in LibreOffice against
  `sprs.mjs` `score()`; `test/unit/assessment-sheet-import.test.ts` here reads it with `readWorkbookForImport`
  and `planImport` (110 rows, each column on its field). Linked from the SPRS calculator and the Level 2 page.
  Next: read whether its `from=` sign-ups lead to Level 2 once checkout is on; a Level 1 version if asked.

- POA&M template (2026-11-28, cmmc-site): `/cmmc-poam-template` gives away `cmmc-poam-template.xlsx`, built
  with the site (`src/poam-template.mjs`, nothing committed): 60 item rows with the columns the POA&M
  "Import spreadsheet" reads (Requirement, Weakness, Remediation plan, Milestones, Responsible, Scheduled
  completion, Status), and worked out per row: points while open (3.13.11 at 3), "On a POA&M?" from
  `poamVerdict` and a Check (not allowed, missing weakness or date, after the 180-day close-out). A Summary
  sheet takes the conditional status date and gives the deadline, open items, points, score with them open
  and the verdict. The requirement lists sit on a Rules sheet as `|3.1.1|...|` strings so the importer's
  most-ids sheet choice always lands on the POA&M sheet. `test/poam-template.test.mjs` recalculates seven
  cases in LibreOffice, every one of the 110 ids among them; `test/unit/poam-template-import.test.ts` here
  imports it with `readWorkbookForImport` and `planPoamImport` (text and Excel-number dates). Linked from
  the POA&M rules page. Next: the same `from=` read once checkout is on.

- Customer responsibility matrix page (2026-11-28, cmmc-customer-responsibility-matrix, cmmc-site):
  `/cmmc-customer-responsibility-matrix` is a free reader for the matrix an MSP or cloud provider sends.
  It runs this app's own `planCrmImport` (and the sheet, id and xlsx readers it uses) in the browser:
  `browserCrmModules()` in `apps/cmmc-site/src/crm-reader.mjs` strips the types from
  `src/shared/{crm-import,controls/csv-import,controls/level1,controls/level2,controls/sheet-import,xlsx}.ts`
  at site build time (Node's `module.stripTypeScriptTypes`) and renames the imports to flat files, so the
  page and the Providers screen read a matrix the same way and a fix here reaches both. The result puts
  each of the 110 requirements with the provider, shared, the shop, or "not in the matrix", with SPRS
  points (the four groups hold all 313), lists and a CSV. The 32 CFR 170.19 quotations are
  `ESP_QUOTES` word for word (test checks it), the DFARS 7012(b)(2)(ii)(D) line is in the saved clause.
  Linked from "What it does". Recording providers stays on Level 2. Next: read its `from=` sign-ups once
  counted; the per-party X layout as a second example if people bring that layout.

- Document control, part 3b: master list import (2026-11-28, document-master-list-import). "Import a
  master list" on the Documents tab reads the list a shop keeps now (.xlsx, read in the browser with only
  the chosen sheet sent, or CSV, this register's own export included): number and title required; type
  (its cell, else the title's own words such as "Work Instruction", else Other), origin and issuer,
  revision, status, approver and approval date, effective date, last review, next review or interval
  (12/24/36 months only), owner, location, notes. A revision counts as released only with its approval
  date; otherwise the row is a draft, which the register shows as never released. Approvers and owners
  are matched to members by name or email when exactly one matches; an unmatched approver's name stays in
  the history and the approver is blank (the existing "no approver" gap). Each release, last review and
  withdrawal gets its history row, marked as recorded from the import; an obsolete row with no withdrawal
  date is dated the import day and says so. Numbers already listed are left alone, so re-importing the
  list or the export changes nothing. Preview on every plan (a free shop sees its own list ready to
  import), adding on Level 2 + Quality; one audit entry. `src/shared/documents-import.ts`,
  `services/documents/import.ts`, `POST /documents/import`, `DocumentImport.tsx`; unit, component and
  worker tests. Header words are this app's reading of common shop lists, not checked against real files.

- Document control, part 3c: the controlled copy of a revision (2026-11-28,
  document-controlled-copy-evidence). Releasing a revision can link one of the org's evidence files
  (picked or uploaded in the release form) as its controlled copy; "Link file" / "Change file" does it
  later for the revision in force (an imported list, a file uploaded after approval). The release's
  history row keeps the file's name and SHA-256, so the history says which file was approved for each
  revision; deleting the evidence file unlinks the document and drops the id from the history but keeps
  the name and hash. The next revision starts with no file (the old file is not that revision). The
  master list CSV gains "Controlled copy (evidence)" and "Controlled copy SHA-256" (named so the import
  does not read them as the location, and re-importing the export still changes nothing). The "no
  location" note is raised only when neither a location nor a file is given. Only this org's files
  link (400 otherwise), editors on Level 2 + Quality; audited as `document.file_link` /
  `document.file_unlink`. Migration 0019; `services/documents` (`setDocumentFile`,
  `unlinkDocumentEvidence`), `PUT /documents/:id/file`, `Documents.tsx`; unit and worker tests.
  Privacy policy wording updated to say the files can now be held as evidence (no version bump: evidence
  files were already covered).

- Gauges and calibration, part 1 (2026-11-28, gauge-calibration-register): the ISO 9001 7.1.5 gauge list
  for machine shops, the module bet #4's ISO 9001 checklist prompt named but nothing kept. A Gauges tab: each
  gauge's id (unique per org), kind, serial, range, location, owner (company, employee's own, customer's),
  status (in use, reference only, out of service, retired) and interval in months; each calibration with as
  found / as left, who did it, certificate number, traceability and the certificate as an evidence file (name
  and SHA-256 kept); due dates in calendar months; a removed gauge goes out of service and a repaired one
  comes back. Checks: never calibrated, overdue, due in 30 days, every out-of-tolerance result with no impact
  record (the window since the previous calibration named), no certificate or traceability on the last lab
  calibration. Recall list, counts, gauge list CSV. Kept, never deleted once calibrated. Migration 0021;
  `src/shared/calibration.ts`, `services/calibration`, `/gauges` routes, `Gauges.tsx`; unit, component and
  worker tests. Privacy policy lists the new fields (POLICY_VERSION 2026-11-28.3); docs/SOURCES.md,
  "Calibration".

- Management review, part 1 (2026-11-28, management-review): the ISO 9001 9.3 record every certified shop
  produces once a year, and the one the workspace's other quality records feed. A "Mgmt review" tab: start a
  review on a meeting date (the period runs from the day after the last final review's period, else twelve
  months back); each of the twelve inputs (9.3.2 a to f, our own wording, no ISO text) shows the figures the
  workspace works out for the period: the last review's actions done, open and past due; complaints and
  returns logged as corrective actions; corrective actions raised by source, closed, open, past due, found not
  effective; internal audits done, findings by grade, planned audits missed; gauges in use, calibrations,
  out-of-tolerance results without an impact record, gauges overdue; supplier problems and gaps on the CMMC
  flow-down register; cyber incidents. Each line says it counts logged records only. A note per input, the
  three outputs (9.3.3), actions with owner and due date. Finalising refuses minutes with an input neither
  figured nor noted, an output left blank, an action without owner or date, a future meeting or no one named;
  then the figures are kept as they stood and only an action's done date changes. Next due (twelve months or a
  set date), open and overdue actions, minutes as Markdown. Migration 0022; `src/shared/management-review.ts`,
  `services/management-review`, `/reviews` routes, `Reviews.tsx`; unit and worker tests. Privacy lists the
  new fields (POLICY_VERSION 2026-11-28.5); docs/SOURCES.md, "Management review".
- Management review, part 2 (2026-11-28, management-review-due-dates): the next review's due date (from the
  latest final review's own next date, else 12 months on) goes into the downloaded `.ics` and the subscribable
  link as one "Management review due" event per org (its UID carries no date, so a new review moves it), and
  open actions from final reviews as one event per due date with a count ("Management review action due: 2
  actions"), same 60- and 7-day alarms, never an action's text or owner (`reviewDueDates`). A "Management
  review" dashboard card on Level 2 + Quality: next due date (amber within 30 days, red past it, or "none
  finalised yet"), drafts waiting, open and past-due actions, and the actions past due or due within 30 days
  with their owners (`reviewActionsDue`, `GET /reviews/summary`, which reads only the review rows, not the
  records a draft's figures need). A draft's actions count nowhere until the minutes are final. Privacy and
  the calendar pages say the link carries these counts (POLICY_VERSION 2026-11-28.6); unit, component and
  worker tests.

- Gauges and calibration, part 2 (2026-11-28, gauges-and-calibration-part-2-part-1-the): calibration due
  dates in the calendar. The downloaded `.ics` and the subscribable link carry one event per date for gauges
  in use falling due ("Calibration due: 3 gauges", UID per org and date, the same 60- and 7-day alarms),
  never a gauge's id, description or location; reference-only, out-of-service and retired gauges and gauges
  never calibrated add no event (the last show on the recall list). A "Gauge calibration" dashboard card on
  Level 2 + Quality: in use / overdue / due within 30 days / never calibrated counts, the recall list's first
  8 lines in its order (overdue oldest first, due soon, never), and the out-of-tolerance results with no
  impact record. The Affirmations tab, the Privacy Policy (POLICY_VERSION 2026-11-28.4) and docs/SECURITY.md
  say what the file and link now carry. `calibrationDueDates` in `src/shared/calibration.ts`,
  `calibrationDueDatesFor` in `services/calibration`, `renderAffirmationCalendar({ calibrationDue })`,
  `CalibrationCard`; unit, component and worker tests (grouping, skipped states, no gauge ids in the file
  or link, cross-tenant).

- Level 1 requirement pages (2026-11-29, level-1-requirement-pages, cmmc-site): one page per Level 1 requirement at
  `/ac-l1-b-1-i` and so on (the Level 1 page's anchors), for searches by requirement id: FAR text, objectives read as
  FCI, our evidence example, and the Level 2 requirements it matches with their SPRS points, all from
  `level1-requirements.mjs` and `requirement-pages.mjs`. Linked from the Level 1 hub and from each Level 2 page's "Also
  in Level 1?" line. Each page's sign-up is tagged with its own path. Next: read which of them bring sign-ups once the
  `from=` tags have counts.

- Management review, part 4a (2026-11-30, management-review-corrective-action, Level 2 + Quality): a quality
  objective that missed its target two months running (the latest results, in consecutive calendar months; a
  met month or a month with no result ends the run) shows "Raise a corrective action" on the register. It opens
  CA-nnnn in the corrective-action log against clause 6.2, source "Other", raised today, its nonconformity
  drafted from the objective, its target, each missed month's figure and note; the number is written on the
  run's latest month (in the results JSON, no migration) and shown on the register and the results table. One
  link per run: a second press is refused while the action exists; deleting it frees the run; a corrected
  figure keeps the link; a run that ends and starts again raises its own. Two months is this register's
  default, not a rule of ISO 9001. `missedRun` and `correctiveActionFromObjective` in
  `src/shared/quality-objectives.ts`, `raiseObjectiveCorrectiveAction` in `services/quality-objectives`,
  `POST /quality-objectives/:id/corrective-action`; unit, component and worker tests.

## Outbound

- Part 1 (2026-11-30, dod-machine-shop-prospects): who to ask first. `ventures/sales-agent/sources/dod-small-shops.mjs`
  reads USAspending.gov's award search for DoD contracts to small businesses under ten manufacturing NAICS codes
  and ranks the recipients: 2,305 US companies in the year to 2026-11-30 (1,223 aircraft parts, 561 fabricated
  metal, 160 machine shops), 963 with an award in the last 180 days. No email or website in the source, so a
  person finds the contact. Figures, API caps worked around and next steps:
  [../../outbound/README.md](../../outbound/README.md).

## Next

- Management review, part 4 (part 1 done 2026-11-28; part 2, the next review's due date and open review
  actions in the calendar file, the subscribable link and a dashboard card, done 2026-11-28,
  management-review-due-dates; part 3, quality objectives kept as their own records with a result per
  month so input 9.3.2 c 2 fills itself, and a results CSV, done 2026-11-28, quality-objectives; part 4a,
  "Raise a corrective action" from an objective missed two months running, done 2026-11-30): the same
  from a review action, a reminder in the calendar file when last month's result is not in, if shops ask
- Gauges and calibration, part 4 (the free gauge calibration log template on the marketing site, its headers the
  import's, done 2026-11-29, gauge-calibration-log-template; part 1, the list, calibrations, out-of-tolerance impact and the CSV, done
  2026-11-28; part 2, due dates in the calendar file and link and the dashboard card, done 2026-11-28;
  part 3, an existing gauge list from CSV/.xlsx with last calibrations recorded only where their result is
  known, done 2026-11-28; the "Raise a corrective action" button that opens CA-nnnn from an
  out-of-tolerance result and writes its number on the calibration, done 2026-11-28): AS9100 and
  customer flow-down asks (gauge R&R records), and the gauge's CA stage (closed or not) shown on the
  calibration, if shops ask
- Incidents, part 3 (part 1, the register, and part 2, the response plan and tests, done 2026-11-28; the SSP's
  3.6.x lines from the plan and tests done 2026-11-29): evidence files linked to an incident or a test, and a
  test action raised as a corrective action, if shops ask
- Internal audits, part 4 (calendar dates and the dashboard card done 2026-11-27; the audit report
  done 2026-11-28): evidence files linked to a finding or an effectiveness check, and the report as a
  PDF, if shops ask
- Document control, part 3 (review dates in the calendar and the dashboard done 2026-11-27; the
  master list import done 2026-11-28; the controlled copy file per revision done 2026-11-28): check the
  import's header words against real master lists once shops send theirs; a "file changed since
  release" warning if shops replace files in place (today a new upload is a new evidence row, so the
  recorded SHA-256 already pins the released bytes)
- Nonconforming parts, part 2 (part 1, the NCR log, done 2026-11-29; the NCR log import and the free
  template, done 2026-11-29, ncr-log-import): check the import's header words against real NCR logs once
  shops send theirs; photos and inspection reports as
  evidence files on an NCR, an NCR raised from an out-of-tolerance gauge's affected parts, and a printable red
  tag, if shops ask (cost per NCR done 2026-12-01, ncr-cost)
- ISO 9001, part 3 (the headings checked against the 2015 contents page done 2026-11-26; AS9100D's own
  sub-clauses done 2026-11-29, as9100-additions-part-1): AS9100D, part 2: the additions inside ISO
  clauses (9.1.2 on-time delivery, 8.5.4 foreign objects (its log done 2026-12-05, as9100-additions-fod-log) and the rest) as notes on the ISO rows, and
  the three headings that are our description, once a full copy or a source printing them is in hand;
  a first article inspection log (done 2026-12-02, as9100-additions-first-article) and a counterfeit-parts
  register (done 2026-12-01, suspect-parts-register); filter the clause list to "mine" once
  shops with several owners ask
- Import, part 4 (the POA&M sheet and its day/month date order done 2026-11-26): check the header
  phrases of both imports against a real NIST SSP/POA&M template or a prime's questionnaire once
  shops send real files
- Affirmation reminders, part 4 (the subscribable calendar link done 2026-11-25; the one overdue
  notice done 2026-11-26): the reminder email goes out only once the owner onboards the sender
  domain (docs/EMAIL.md); a per-member choice of stages if admins find three emails per date too many
- Asset inventory, part 2 (an existing asset list from CSV/.xlsx, this inventory's own export and
  the scoping worksheet's CSV export done 2026-11-26, `src/shared/assets-import.ts`; the worksheet's
  saved JSON file done 2026-11-26, `src/shared/scope-worksheet.ts`, its Level 2 `classify` ported and
  pinned against the worksheet's own results in `test/fixtures/scoping-worksheet-classify.json`):
  regenerate that fixture when the public worksheet's questions change. External service
  providers, part 3 (part 2, evidence-file links and the Controls page line, done 2026-11-26): read
  a provider's CRM spreadsheet into the requirement marks done 2026-11-26 (`src/shared/crm-import.ts`):
  check its header and cell words against real CRMs (Microsoft's GCC High matrix, an MSP's) once
  shops share them; uploading the service description or CRM straight from the Providers form done
  2026-11-26 (`EvidenceUpload.tsx`).
- Security policies, part 2 (review dates in the calendar file and the subscribable link, and a
  dashboard card, done 2026-11-26): the reminder email for review dates (the same 60/7-day stages as
  the affirmations) once the owner onboards the sender domain; "Draft with AI" for a procedure done
  2026-11-26 (part 3), next "Draft all missing" for a whole family if shops find one at a time slow;
  the policy manual as a PDF if shops ask for one
- Personnel, part 5 (the 3.2 and 3.9 counts in the SSP done 2026-11-26): a saved
  course-to-training choice per provider if shops import monthly
- Suppliers, part 2 (the register checked against DFARS 252.204-7021 done 2026-11-26; calendar and dashboard
  done 2026-11-26; the level suggested from 32 CFR 170.23, quoted from eCFR, done 2026-11-26, part 4): save
  the prime contract's level per supplier (a form-only input now) if shops flow down under several primes;
  the supplier list import (part 5, done 2026-11-28; the free approved supplier list template on the
  marketing site, its CMMC headers the import's and its ISO 9001 8.4 columns kept in the file, done 2026-11-29,
  approved-supplier-list-template): check its header words against real ASLs once shops share them; import the
  ISO approval columns too if shops ask
- Enduring exceptions, part 3 (part 2, the eCFR text pinned and 3.12.4 refused, done 2026-11-28):
  carry temporary deficiencies into a dated operational-plan-of-action list with review dates if
  shops ask
