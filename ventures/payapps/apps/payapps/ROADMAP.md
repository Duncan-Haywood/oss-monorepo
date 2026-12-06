# PayApps — Roadmap

Status: **live on the Free plan** (2026-11-27). Live at https://payapps.marisstella.app since run 45963162134 (PR #19642,
custom domain; workers.dev is off). The first live deploy, run 45949861746, was on workers.dev. The smoke test answered
`{"ok":true,"app":"payapps","email":true}`, so sign-up email works. The Cloudflare token has no Workers
R2 Storage edit, so there is no bucket; since 2026-11-27 (files-without-r2) attachments work anyway, kept
in D1's `file_blobs` (`src/worker/ports/file-store.ts`) at 50 MB per company and 300 MB in all, with
`/api/health` answering `"fileStore": "d1"` and storage lines above 50 MB reading "(50 MB for now)"
(docs/DEPLOY.md, step 3). Add R2 edit to the token before companies fill it; files then move to R2 with
nothing to copy. No customers yet. Paid plans are dark
(`BILLING_PROVIDER=none`) until the Paddle key and catalog sync are in place.

## Done (this MVP)

- Florida's claim of lien: its one-year life and the owner's notice of contest (2026-12-06, Crew and
  up, editors save, fl-lien-duration; closes "the claim's one-year life (§ 713.22(1)) and the owner's
  shortening of it" from the entry below). A recorded claim had a serve-by day and then nothing: no
  date said when the lien ends, and a sub served with an owner's notice of contest had no record and no
  countdown, though § 713.22(2) says the lien of a lienor who "fails to institute a suit to enforce his
  or her lien within 60 days after service of such notice is extinguished automatically". Now the
  claim of lien panel shows the day the lien ends, one year after recording (§ 713.22(1),
  `flLienEnforceBy` in `packages/lien-waivers/src/fl-lien.ts`; a 29 February recording runs to 28
  February, never later), and saves the day an owner's notice of contest was served on you
  (`projects.fl_lien_contest_served_on`, migration 0132; the same `PUT .../notices/fl/claim-of-lien/recorded`,
  `contestServedOn` omitted keeps the saved day, refused before the recording day or with no
  recording, cleared with the recording), showing the 60-day suit-by day (`flContestSuitBy`). While
  money is owed (unpaid plus retainage), the cash page and weekly email say so (`flLienLifeText`,
  `src/shared/cash-report.ts`): the year's end in its last 60 days, with the note that an amended claim
  showing a later last day furnished starts the year again; after a contest, the suit-by day from the
  day served, and for 30 days after it that the lien was extinguished unless suit was brought. Calendar
  days, never moved past a weekend or holiday. Job history logs the contest day. Statute snapshot:
  `packages/lien-waivers/sources/fl-713-22.txt` (Florida Senate, 2026 Florida Statutes, fetched
  2026-12-06), every phrase the code quotes checked against it in `test/fl-lien.test.ts`. A date, no
  personal data, so no privacy change. Tests: `packages/lien-waivers/test/fl-lien.test.ts`,
  `src/shared/cash-report.test.ts` (window edges, nothing owed, the contest's 60 days and after),
  `test/worker/fl-lien-recorded.test.ts` (saved and returned, the cash page's wording before and after
  the contest, kept when omitted, refused before recording, history), `test/unit/fl-claim-of-lien.test.tsx`.
  The marketing site and llms.txt say so. Not done: the lis pendens § 713.22(1) wants for a lien
  continued by suit against later purchasers; the court's 20-day order to show cause (§ 713.21(4));
  a bond posted to transfer the lien (§ 713.24); the termination rule of § 713.08(5); weekends and
  holidays.
- Florida's Contractor's Final Payment Affidavit drafted from the job (2026-12-02, Crew and up to print,
  fl-final-payment-affidavit; closes "Florida's contractor's final payment affidavit (§ 713.06(3)(d))"
  from the claim of lien entry's "Not done"). A Florida contractor (the company with the direct
  contract with the owner, which is what a small GC or a sub working straight for an owner is) must
  give the owner this sworn affidavit when final payment comes due, and at least 5 days before suing on
  its lien; without it "The contractor shall have no lien or right of action against the owner". Under
  "Notices served (Florida)", beside the claim of lien, "Draft the final payment affidavit" prints the
  statute's form whole, word for word (`packages/lien-waivers/src/fl-final-affidavit.ts`, snapshot
  `sources/fl-713-06-3d.txt`, fetched from the Florida Senate's 2026 Statutes): the company as
  contractor, the job's owner (or the party billed when no owner is saved, and the panel says so),
  what the sent pay apps leave unpaid plus the retainage held as the final payment, and one line per
  vendor on the job's subcontracts and purchase orders (each once, case-insensitive). PayApps records
  what is committed and invoiced to a vendor, not what has been paid, so no amount is guessed: each
  line waits for the amount still due, a vendor paid in full is deleted, and "None" prints "None.".
  Lines are read as a name then an amount ("Bay Drywall Inc. $1,200.00", "Sunbelt Supply - 340.50")
  and printed as "Name: $amount"; a line without an amount is refused, naming it. The notes quote §
  713.06(3)(d)1, 2 and 5 (each quote checked against the snapshot). Nothing is saved, so no privacy
  change. Routes `GET .../notices/fl/final-affidavit`, `POST .../notices/fl/final-affidavit.pdf`
  (`services/payapps/fl-final-affidavit.ts`). Tests: `packages/lien-waivers/test/fl-final-affidavit.test.ts`
  (the whole form against the snapshot, every quote, the lienor list's parsing and refusals),
  `test/worker/fl-final-affidavit.test.ts` (prefill with and without an owner and commitments, the
  plan gate, the unfilled prefill refused, the PDF, None, field errors, tenant isolation); form fields
  pinned in `test/fixtures/form-fields.json`. The marketing site and llms.txt say so. Not done: the
  same affidavit for a progress payment (§ 713.06(3)(c)1, the statute's form is worded for the final
  one); amounts from bills paid, once PayApps records payments to vendors; who among the vendors served
  a Notice to Owner (PayApps logs the notices the company serves, not those it receives).
- Florida's Claim of Lien as recorded, with the 15-day service reminder (2026-12-02, Crew and up, editors save,
  fl-claim-of-lien-recorded; closes the first "Not done" of fl-claim-of-lien below). The claim's draft
  ended at printing: once the clerk recorded it nothing kept the day, and nothing reminded the sub that
  § 713.08(4)(c) wants it "served on the owner ... before recording or within 15 days after recording"
  (late, it is "voidable to the extent that the failure or delay is shown to have been prejudicial").
  The claim of lien panel now saves the day recorded, the clerk's reference (official records book and
  page or instrument number) and the day served on the owner (`projects.fl_lien_recorded_on`,
  `fl_lien_recording`, `fl_lien_served_on`, migration 0129; `PUT .../notices/fl/claim-of-lien/recorded`,
  a null day clearing all three, a served day refused without a recorded one) and shows the serve-by
  day (`flLienServeBy`). Recorded and not served, the cash page and weekly email say to serve it "in N
  days, by" the 15th day, and after it that the claim was due and is voidable only as far as the delay
  prejudiced someone (`flLienServeText`, `src/shared/cash-report.ts`); a recorded claim ends the Florida
  lien deadline's "record by" line, as a filed Texas affidavit does. The job history logs each change
  (`fl_lien_recorded_set`). Job dates and a public-record reference, no personal data, so no privacy
  change. Tests: `test/worker/fl-lien-recorded.test.ts` (plan gate, the saved record and serve-by day,
  the in-window and late wording, the record-by line gone, served stops it, history once per change,
  input, viewer and tenant gates), `test/unit/fl-claim-of-lien.test.tsx`. The marketing site, llms.txt
  and the Florida Notice to Owner guide say so. Not done: the claim's one-year life (§ 713.22(1)) and
  the owner's shortening of it (done 2026-12-06, fl-lien-duration, entry above; the shortening is the
  § 713.22(2) notice of contest); the termination rule of § 713.08(5); Florida's contractor's final
  payment affidavit (§ 713.06(3)(d)); public jobs (§ 255.05 bond claims).
  the owner's shortening of it (§ 713.21(4)) from the recorded day, once those sections' text is in
  `packages/lien-waivers/sources/`; the termination rule of § 713.08(5); Florida's contractor's final
  payment affidavit (§ 713.06(3)(d), done 2026-12-02, fl-final-payment-affidavit); public jobs (§ 255.05 bond claims).
- Florida's Claim of Lien drafted from the job (2026-12-01, Crew and up to print, fl-claim-of-lien;
  closes the claim-of-lien half of the Florida Notice to Owner entry's "Not done"). A Florida sub
  that is not paid records a claim of lien within 90 days of its last day (Fla. Stat. § 713.08(5)) and
  serves it on the owner within 15 days of recording ((4)(c)); PayApps printed the Notice to Owner and
  logged its service but left the claim itself to a blank form. Under "Notices served (Florida)",
  "Draft the claim of lien" now prints § 713.08(3)'s form whole, word for word, its required warning
  first (`packages/lien-waivers/src/fl-lien.ts`, snapshot `sources/fl-713-08.txt`, fetched from the
  Florida Senate's 2026 Statutes), filled from the job: the company as lienor (its saved address on
  one line), the GC as the party contracted with, the owner, the property's county, the contract sum
  to date on the latest sent pay app as the "total value", what the sent pay apps leave unpaid plus
  the retainage held as the amount unpaid, the first day furnished (saved for the Notice to Owner) and
  the last (saved on the lien deadline panel), and the earliest Notice to Owner, contractor's copy and
  subcontractor's copy in the log, each with the day it counts as served (fl-service.ts's rule: on
  mailing within 40 days, else on delivery) and how it went with its tracking number. The legal
  description and the notary's county are typed; blank optional lines print rules, as the statute's
  "(if required)" clauses expect. The panel shows the 90-day record-by day (`flLienRecordBy`) and says
  when no Notice to Owner is recorded. The package refuses an amount that is not dollars, nothing
  unpaid, more unpaid than the total value, and a last day before the first; the notes quote §§
  713.08(1)-(5) (each quote checked against the snapshot) and name § 713.31's fraudulent-lien rule.
  Nothing is saved, so no privacy change. Routes `GET .../notices/fl/claim-of-lien`, `POST
  .../notices/fl/claim-of-lien.pdf` (`services/payapps/fl-claim-of-lien.ts`; `txAppBalances` now also
  returns the latest sent contract sum to date). Tests: `packages/lien-waivers/test/fl-lien.test.ts`
  (the whole form against the snapshot, the warning first, the captions, every quote, the checks, the
  90 and 15 days across a leap day and a year end), `test/worker/fl-claim-of-lien.test.ts` (prefill,
  served days by mail and by carrier, plan gate, PDF, field errors, tenant isolation),
  `test/unit/fl-claim-of-lien.test.tsx`; form fields pinned in `test/fixtures/form-fields.json`. The
  marketing site, llms.txt and the Florida Notice to Owner guide say so. Why: Florida has the second
  most specialty-trade establishments (44,445, bets.md), and the claim of lien is what the Notice to
  Owner protects. Not done: (the claim as recorded with the 15-day service reminder, done 2026-12-02,
  fl-claim-of-lien-recorded) the termination rule of § 713.08(5), Florida's contractor's
  final payment affidavit (§ 713.06(3)(d), done 2026-12-02, fl-final-payment-affidavit), and public jobs (§ 255.05 bond claims).
- The company's address on the proposal and the other documents sent to the GC (2026-12-01, every
  plan, company-address-estimate-pdfs; closes the second "Not done" of company-address-g702-sworn
  below). The address and phone saved under Company details reached the G702 and the change order
  request only; the proposal (the first document a GC sees from a sub), the RFI, the submittal
  transmittal, the daily report, the T&M ticket and the close-out transmittal printed the company's
  name alone. Each now prints the same small line under the name (`contractorContact` from
  `application-pdf.ts`: address and "Tel." phone, the phone dropped first when the column is too
  narrow, nothing when neither is saved), its loader reading the two columns
  (`loadEstimateDocument`, `loadCloseoutBinder`, `loadSubmittalTransmittal`, `loadRfiDocument`,
  `loadDailyReportDocument`, `loadTmTicketDocument`). Nothing new is stored; privacy policy version
  2026-12-01.5 lists where the address is printed. Test: `test/worker/company-address-documents.test.ts`
  downloads all six through their routes, before (no "Tel.") and after saving (the line, after the
  name). Not done: the CSV summary's address row; the WIP, schedule, punch list and lookahead PDFs
  (internal documents) keep the name alone; a phone that does not fit is dropped, not wrapped.
- The takeoff's material list imports without its member check (2026-12-01, every plan, hand-off-estimating-takeoff-to-estimate-page): "Import from a spreadsheet" on an estimate now recognises the framing takeoff's material list by its exact header (`section,item,size,length,qty,unit,note[,cost]`) and leaves out its "Members cut from those boards" rows (the pieces the boards are cut into, already paid for in the boards) and its unpriced measurements in sq ft, ft or squares, each with a reason and one note. Before, the worked house's list came in as 34 lines, 15 of them $0 lines to "price", which would bill the lumber twice, and a $0 schedule-of-values line on winning; now 19. Any other sheet keeps every row, and a priced measurement is kept. `src/shared/estimate-import.ts`; tests: `estimate-import.test.ts` and `takeoff-handoff-parity.test.ts`, which runs the takeoff's real output (ventures/residential-takeoff) through import, estimate and `jobFromEstimate` and pins the figures its front-door page quotes.
- The company's address on the G702, the change order request and the sworn statement (2026-12-01,
  every plan, company-address-g702-sworn; closes part of company-address-prefill's "Not done"). The
  address and phone saved under People and company → Company details filled the state forms only; the
  G702 summary and the change order request printed the contractor's name alone under "From
  (contractor)", and a new sworn statement opened with "Your address" blank. Now both PDFs print one
  small line under the name, the address on one line and "Tel." with the phone after it, the phone
  dropped first when the column is too narrow for both, nothing when neither is saved
  (`contactLine` in `src/shared/company-contact.ts`, `contractorContact` in
  `services/export/application-pdf.ts`; `loadApplicationDocument` and `loadChangeOrderRequest` read
  the two columns), and a new sworn statement's "From" takes the saved address (a saved draft keeps
  its own). Nothing new is stored; privacy policy version 2026-12-01.3 says where the address is now printed. Tests: `test/unit/contractor-address-pdf.test.ts` (the line, its
  place inside the parties box, the long address, nothing when unset), `test/unit/change-order.test.ts`,
  `src/shared/sworn-statement.test.ts`, `test/worker/company-address.test.ts` (the real G702 route).
  Not done: the CSV summary has no address row (its rows are a stable layout spreadsheets read); the
  estimate, closeout transmittal and daily report PDFs still print the name alone.
- The 300A as OSHA's Injury Tracking Application upload file (2026-12-01, every plan, editors only,
  osha-ita-csv; closes "a CSV in the Injury Tracking Application's upload format" from the entry below).
  A construction company with 20 to 249 employees files the 300A electronically by March 2 (§ 1904.41),
  and the log already held every total, so filing meant retyping them into OSHA's web form. The 300A
  section now builds the CSV ITA's "Upload CSV" takes: OSHA's 28 columns in the order of its
  "Establishment and Form 300A" data dictionary (`docs/sources/osha-ita-300a-csv-dictionary.txt`,
  read from osha.gov 2026-12-01; the test checks the column list against the dictionary's table and
  each quoted rule word for word), the size class from the peak headcount (1, 21, 22, 3), 1 or 2 for
  "had cases", the totals G to M(6), values with commas or quotes quoted. Every dictionary check runs
  before the download: what OSHA rejects (EIN not nine digits, PO box, ZIP not five or nine digits,
  NAICS not six digits, no average or hours, 8,760 hours or more per average employee, days away
  without a days-away case, as when a death has days typed) keeps the button off with the reason;
  what OSHA only questions (under 500 hours per employee, an average of 25,000 or more, no more
  employees than cases) is listed as a warning. The file is built in the browser, because it needs
  the EIN and PayApps never keeps an EIN (the W-9 rule): the EIN is typed beside the button, used and
  dropped, and the year schema has no field for it (a worker test sends one and gets 400). The year's
  facts now take the address in OSHA's parts (street, city, state, ZIP; migration 0122), joined into
  the 300A's one address line; a line saved before stays until the parts are typed.
  `src/shared/osha-ita.ts`, `src/client/components/osha-ita-upload.tsx`; tests
  `src/shared/osha-ita.test.ts`, `test/unit/osha-ita-upload.test.tsx` (the row as downloaded, no
  fetch made), `test/worker/osha-log.test.ts` (the parts saved and joined, an EIN refused). Not done:
  a file for several establishments (PayApps keeps one log per company), the 300 and 301 case-data
  CSV for NAICS 2381 at 100 or more, and a check of the file on OSHA's test site
  (preview.osha.gov/injuryreporting/ita needs an ITA account, which only the owner can open).

- California proof of notice lists the receipts on file (2026-12-01, Crew and up, with lien waivers;
  ca-proof-receipts-listed; the "Not done" of California notices part 3 and the Next list's
  California preliminary notice part 4). The § 8118 proof of notice declaration printed § 8118(b)'s
  checklist of mail documents to attach, but not which of them the sub had already kept with the
  record, so whoever filed it had to open the job to see what to staple on. The PDF now adds
  "Documents on file for this notice (attach a copy of each)": each file kept with the notice
  record, oldest first, by name and kind (mailing receipt, proof of delivery, other); the signed
  declaration is left out, being the proof itself. No files, no list. `caProofOfNotice`'s
  `filesKept` (`packages/lien-waivers/src/ca-proof.ts`), `noticeFilesKept`
  (`services/payapps/notice-files.ts`, read after the record's org and job check). Tests:
  `packages/lien-waivers/test/ca-proof.test.ts` (order, placement, blank names, none),
  `test/worker/ca-notice-files.test.ts` (two receipts and a signed copy uploaded; the PDF lists the
  two in order, not the signed one). Not done: Code Civ. Proc. § 2015.5's perjury sentence (its
  official text is still not in the snapshot).
- The company's own address and phone, saved once (2026-12-01, every plan, company-address-prefill).
  Every state form PayApps fills asks for the claimant, and many ask more than the name: Michigan's
  and Missouri's waivers (`claimantAddress`, `claimantPhone`, `signerAddress`, `signerPhone`), the
  Florida Notice to Owner (`lienorAddress`), the Arizona, Michigan and Ohio notices, Wyoming's
  "Name, address and telephone number" (`claimantContact`), California's "Your company: name,
  address" (`claimant`), the Miller Act notice and the Texas lien affidavit (§ 53.054(a)(7), "the
  claimant's name, mailing address"). PayApps filled only the name, so a sub typed its own address
  on every form. Now `organization.mailing_address` and `organization.phone` (migration 0121) are set
  by an admin under People and company → Company details (`GET`/`PATCH /api/orgs/:orgId/company`,
  any member reads, admins write; a blank clears, a field left out is kept, 300 and 40 characters)
  and fill those blanks (`src/shared/company-contact.ts`: the address blanks, and name then address
  one per line in the one-blank fields). Forms that ask the name only (Texas notices of claim,
  `claimantName`) keep the name. A form with an address blank and no saved address links to where to
  save it (`CompanyAddressHint`). Tests: `src/shared/company-contact.test.ts` (each key is still a
  field on some state's form, so a renamed field fails here), `test/worker/company-address.test.ts`
  (MI, MO, FL, WY, CA, TX waivers, notices, affidavit and Miller prefills; editor refused; another
  company refused). Not done: the sworn statement's "From" address and the G702's contractor block
  do not read it yet; a separate physical address (Texas affidavit) is the user's to add.
- The RFI's "Answered:" line kept with the response (2026-12-01, every plan, rfi-answered-keep;
  closes the "Not done" of payapp-pdf-keep-together below). The RFI PDF printed the response line by
  line with room for one line each, then "Answered: <who>, <date>" 18 pt lower, so when the
  response's last line filled the page the answer's name and date, and "Priced by change order"
  under it, opened the next page alone. `rfi-export.ts`'s `block` now takes the room what follows
  needs (33 pt, 45 with a change order line) and moves the response's last line to the next page
  with it; a one-line response takes the "Response" heading along, so the heading never sits alone
  either. Test: `test/unit/rfi-pdf-keep.test.ts` lengthens the question from 1 to 110 lines for
  responses of 1, 2 and 5 lines, with and without a change order, and checks the answered line, the
  change order line and the response's last line share a page above the footer band; all six cases
  fail on the previous printer (first at a 26 to 30 line question).
- OSHA 300A summary as a page to sign and post (2026-12-01, every plan, editors only,
  osha-300a-pdf; the first "Not done" of the OSHA 300 log entry below). "Print the 2026 300A summary
  (PDF)" on the log page, `GET .../osha-log/:year-300a.pdf`: one landscape page laid out like OSHA's
  Form 300A, the log's totals under the 300's column letters (cases G to J, days K and L, types M1 to
  M6, zeros when there were none), and the establishment, address, industry (from the NAICS code's
  construction subsector), NAICS, annual average employees, hours worked, and the executive's name,
  title and date with a line to sign. Part 1904 allows an equivalent form with "the same information"
  (§ 1904.29(a), (b)(4), now in `docs/sources/29-cfr-1904-excerpts.txt` with (b)(4) and (b)(5) of
  § 1904.32); the certification sentence is § 1904.32(b)(3)'s in the first person. No seal or agency
  mark, no names. While anything the summary needs is missing, a "DRAFT - not ready to post" band
  names it. `src/worker/services/export/osha-300a-pdf.ts`; tests beside it (totals, zeros, draft,
  industry, the quotes in the source) and in `test/worker/osha-log.test.ts` (download, viewer 403,
  another company's draft counts none of A's cases). The licenses page on the marketing site says so.
  Not done: the company phone (saved since company-address-prefill) on the signature line, one summary per
  establishment for a site lasting a year or more.

- The OSHA 301 incident report for every case on the log (2026-12-01, every plan, editors only,
  osha-301; closes "the 301 incident report" in osha-300-log's "Not done" below). § 1904.29(b)(2)
  asks a 301 "or an equivalent form" for each recordable case, within the log's seven days, and
  (b)(4)-(5) let a computer keep it if it prints a form with "the same information". "301 report" on
  a case's row opens every numbered field of OSHA's Form 301 (Rev. 04/2004) under its own number and
  label: the employee's address, birth date, date hired and sex; the physician, the facility (asked
  only when treatment was away from the worksite), emergency room and overnight in-patient (with the
  § 1904.39 24-hour reminder); the times, the four case questions with OSHA's prompts and examples,
  and the date of death (asked only for a death); and "Completed by". Fields 1, 10 and 11 come from
  the case. Refused: a time that is not HH:MM, a time with "cannot be determined", a hire date after
  the injury or before the birth date, a date of death on a case not checked as a death or before the
  injury, a completion date before the injury. Warned, not refused: the employee's name, a phone
  number or an SSN in fields 14 to 17, which the form asks to keep free of PII. The PDF prints the
  whole report, or with `?copy=representative` only the "Information about the case" section (fields
  10 to 18) an authorized employee representative gets under § 1904.35(b)(2)(v)(B), with the name and
  every other field left out. The form's text (OSHA's forms package, PDF of 2025-08-05) and the part
  1904 passages are in `docs/sources/osha-form-301.txt`; `src/shared/osha-301.test.ts` checks every
  quote, label and prompt against it. `src/shared/osha-301.ts`, `services/payapps/osha-301.ts`,
  `services/export/osha-301-pdf.ts`, `routes/org/osha-301.ts`, `components/osha-301-panel.tsx`,
  migration 0124 (`osha_incident_reports`, one JSON row per case, deleted with it); tests
  `src/shared/osha-301.test.ts`, `test/worker/osha-301.test.ts` (blank, save, PUT clears, both PDF
  copies and what the representative's leaves out, refusals, PII warning, deleted with the case,
  viewer 403, another company's case 404), `test/unit/osha-301-panel.test.tsx`. Not done: a 301
  started from the "Add a case" form in one step, a 301 laid out on OSHA's own page, and the 301
  fields in an Injury Tracking Application case-data upload (2381 at 100+ employees only).
- OSHA 300 injury and illness log and the 300A summary (2026-12-01, every plan, editors only,
  osha-300-log). A GC's prequalification asks for the OSHA 300A (a Licenses document kind since
  company-documents), but nothing in PayApps kept the log it summarises. `/orgs/:orgId/osha-log`
  keeps one company log with every job's cases on it (29 CFR 1904.30(b)(1): short-term sites may
  share one): case number per year (next free by default), name, job title, date, job and place,
  description, the most serious outcome, days away and days of transfer or restriction (0 to 180,
  § 1904.7(b)(3)(vii)'s cap), type (Form 300's six columns) and, for a privacy concern case, which of
  § 1904.29(b)(7)'s six kinds; the log and its CSV print "Privacy case" in place of the name, which stays
  in the row as the confidential list. A case is refused when its outcome disagrees with its days
  (days away outrank a transfer, § 1904.7(b)(4)) or an injury is made private "on request" (illnesses
  only). The year's 300A totals, the posting dates (Feb 1 to Apr 30), the five-year keep date, and
  the year's facts (establishment, NAICS, peak and average employees, hours, the executive's
  certification) saved per year, with what is still missing; who keeps (more than ten employees last
  year, § 1904.1) and who files electronically by March 2 (§ 1904.41: 300A at 20-249 in NAICS 23, or
  250+; 300 and 301 at 100+ in 2381 only), construction codes only, other codes sent to the
  appendices. Every rule is quoted from part 1904 as read from the eCFR (`docs/sources/29-cfr-1904-excerpts.txt`,
  checked word for word by `src/shared/osha-log.test.ts`). Editors only, since the rows are employee
  health information; nothing is filed with OSHA and recordability stays the employer's call, which the
  page says. `src/shared/osha-log.ts`, `services/payapps/osha-log.ts`, `routes/org/osha-log.ts`, migration
  0120; tests `src/shared/osha-log.test.ts`, `test/worker/osha-log.test.ts` (numbering, refusals, totals,
  CSV without the private name, coverage, viewer 403, tenant isolation, another company's job refused).
  Not done: the 301 incident report (the 300A PDF is done, osha-300a-pdf, entry above), a CSV in the Injury Tracking
  Application's upload format (done 2026-12-01, osha-ita-csv, above), one log per establishment for a company with a site lasting a year or more.

- The state picker in the waiver and notice panels, preselected from the job (2026-12-01, picker on
  every plan, the panels Crew and up, waiver-notice-state-picker; closes the first "Not done" note
  of new-job-state-picker-address below). Both panels asked the job's state again in a two-letter
  box, so a sub who had set the state on the job typed it a second time, and a typo printed nothing.
  Now each uses the same picker (`state-select.tsx`, new `lead` prop) led by the states the panel
  covers: "Statutory waiver form in PayApps" (the package's `STATUTORY_STATES`, sent as
  `statutoryStates` on the waiver overview) and "Statutory notice in PayApps" (the notice
  overview's `states`). Both overviews now fall back to the job's `lienState` when no `?state=` is
  given (the waiver panel still prefers the last waiver's state on the job); a saved code the
  package does not know is ignored, not a 400. Tests: `src/shared/us-states.test.ts`
  (`stateOptionGroupsLedBy`), `test/unit/state-select-lead.test.tsx`,
  `test/worker/job-state-default.test.ts`. Not done: the address still does not prefill the state
  forms' property-description blanks.
- Change order and pay application PDFs kept together (2026-12-01, every plan,
  payapp-pdf-keep-together; the "Not done" of notice-block-one-page below). The waiver printers'
  keep rules checked against the change order, RFI and pay application printers, which lay out by
  hand. Three gaps, all fixed: (1) the change order's "Total of this change order" printed under
  the last schedule-of-values line even when that line was the last that fitted, so it ran 17 pt
  into the footer band, 5 pt above the footer rule; the last line now keeps room for the total and
  moves to the next page with it. (2) "Based on RFI(s)" kept 40 pt below it but the first RFI's
  subject and answer date need 46, so on a 6 pt window the heading sat alone at the foot of a page;
  it now keeps 46. (3) A continuation sheet page could start with a unit-price line's quantity row
  ("300 CY this period; ..."), split from its line on the page before; `continuationChunks` ends
  such a page one row early. The RFI PDF's own blocks already kept their headings with a line of
  what follows (checked; no change). Tests: `test/unit/export-pdf-keep.test.ts` walks the table end
  over 70 lengths and the RFI heading over 141 description lengths, and checks every page split of
  80 continuation schedules; the first three cases fail on the previous printer. Not done: the RFI
  PDF's "Answered:" line can still start a page apart from the response's last line.
- Notices and signatures kept on one page (2026-12-01, every plan, notice-block-one-page; closes the
  California preliminary notice's "keeping the boldface statement on one page"). Every waiver and
  notice PDF (`waiver-pdf.ts`, `keepHeights`) now moves to a new page, before printing, anything a
  reader takes as one piece that would otherwise break across pages and fits on one: a run of
  consecutive notice blocks with the title or heading just above it (California's "NOTICE TO PROPERTY
  OWNER", § 8202(a)(3), is a title and three notice paragraphs; Texas's two warnings; Florida's), a
  signature block (its lines no longer split from each other), and a heading with at least two lines
  of what follows. A run too tall for one page keeps each notice paragraph whole instead; a single
  block taller than a page flows as before. Tests: `test/unit/waiver-pdf-keep.test.ts` pushes each
  piece down the page one paragraph at a time (61 positions) and checks it lands on one page; all
  three cases fail on the previous printer. (The change order, RFI and pay application PDFs: checked
  in the entry above.)
- The job's address with its town and state on every form (2026-12-01, every plan,
  job-address-prefills-forms; closes the second "Not done" of new-job-state-picker-address below).
  Since new-job-place the job keeps its street address (`location`), city or town and state in
  separate fields, so the waivers and notices printed "12 Elm St" with no town: Georgia's and
  Mississippi's waivers take "the street address of the project" as the property description, and a
  street alone identifies nothing. `jobAddress` (`src/shared/property-place.ts`) joins them,
  "12 Elm St, Atlanta, GA", without repeating a town or state the typed address already names
  (whole words, any case) and without inventing one when there is no street address. It fills every
  waiver's job location and job description and the Georgia, Mississippi and Massachusetts property
  description (`waivers.ts`), the Wyoming notice's address, California's and Texas' site and project
  description, Ohio's property location (`notices.ts`, which now loads the job's state), California's
  proof of notice and the Miller Act notice's project. The ZIP code stays whatever was typed. Legal
  descriptions (Missouri, Arizona, the Texas affidavit) are still left to the user: a street address
  is not one. Tests: `src/shared/property-place.test.ts` (`jobAddress`: joining, no repeats, whole
  words only, no address from the town alone, regex characters in a town's name),
  `test/worker/job-address-prefill.test.ts` (GA waiver and WY notice overviews before and after the
  street is saved, an address already naming its town).
- A state picker and the job's street address (2026-12-01, every plan, new-job-state-picker-address;
  closes both "Not done" notes of new-job-place below). The new-job form and the job page's lien
  panel ask the property's state from a list of the fifty states and DC (`src/shared/us-states.ts`,
  `src/client/components/state-select.tsx`) in place of a two-letter box, grouped "Lien deadline
  counted" (the `LIEN_DEADLINE_STATES`) and "No lien deadline in PayApps yet", so a sub sees before
  saving whether the job will get a deadline and cannot save a typo like "GE" that turned the
  deadline off. A saved code that is not on the list stays as an option ("PR (as saved)"), so
  opening the panel never clears it. Both forms also ask the job's street address (`location`):
  the change order, RFI, daily report, schedule and delay-log PDFs printed it, but no form set it,
  so their "Location" line was always empty outside the sample job. Tests:
  `src/shared/us-states.test.ts`, `src/shared/property-place.test.ts` (the address in the create
  body), `test/unit/lien-deadline-panel.test.tsx` (the picker's groups, the unlisted code, the
  address in the PATCH), `test/worker/property-place.test.ts` (POST and PATCH keep the address).
  Not done: the waiver and notice panels' own "Job's state" boxes (`waivers.tsx`,
  `lien-notices.tsx`) are still two-letter inputs; the address does not yet prefill the state
  forms' property-description blanks.
- Notice to Owner, Florida, part 3c: who hired you, so the contractor's copy joins the reminder
  (2026-11-30, Crew and up, fl-notice-company-tier). § 713.06(2)(a): "A sub-subcontractor or a
  materialman to a subcontractor must serve a copy of the notice on the contractor as a prerequisite
  to perfecting a lien", and a materialman to a sub-subcontractor "shall serve the notice to owner on
  the subcontractor if the materialman knows the name and address of the subcontractor". The
  reminder could only wait on the owner, since PayApps did not know the tier, so a second-tier sub
  who served the owner saw the reminder clear while the copy that also conditions the lien was
  never sent. Now "Who hired you on this job" sits under the first-furnished date (the contractor,
  a subcontractor, a sub-subcontractor; per job, since a company's tier changes from job to job,
  hence not a company setting as the note below proposed). From a subcontractor down the log's
  `missing`, the cash page and the weekly email wait on the owner and the contractor's copy, worded
  for both, either or the late case ("change who hired you" when the copy is all that is missing);
  hired by the contractor names no copy; a supplier to a sub-subcontractor is told about the
  subcontractor's notice, which never holds the reminder open (it turns on what the supplier knows);
  nothing saved keeps the old owner-only reminder with the copy named as conditional. Rule
  `flReminderRecipients` and `FL_TIERS` in packages/lien-waivers `fl-service.ts` (the three
  sentences checked word for word against `sources/fl-713-06.txt`); column `projects.fl_tier`
  (migration 0118); `PUT .../notices/fl/tier` (editors; job history "Hired by (Florida Notice to
  Owner) set to ..." or "cleared", once per change). Tests: `test/worker/fl-notice-tier.test.ts`
  (plan gate, the wordings per tier, recording the copy ends it, deleting the owner's brings it
  back, late wording, history count, bad input, viewer 403, other org 404) and
  `packages/lien-waivers/test/fl-service.test.ts`. The customer post's "In PayApps" section says so.

- Joint checks in QuickBooks: the supplier's share as a bill payment (2026-11-30, every plan with
  QuickBooks, editors, joint-check-bill-payment). Before, the whole joint check went to the invoice and
  the supplier's share showed nowhere in the books, so the supplier's bill stayed open and the bank
  account read as if the company kept all of it. Under a joint-check payment in the pay app's
  QuickBooks panel, once the check itself is in QuickBooks, "Send as a bill payment" offers the
  vendor named like the supplier (`matchVendor`: case, punctuation and "Inc."/"LLC" ignored), its open
  bills with the oldest covering the share ticked (`suggestBills`) and the company's bank accounts,
  and writes one QuickBooks `BillPayment` by check: the share spread over the bills picked, oldest
  first (`allocateJointShare`, `src/shared/joint-share.ts`), dated the day the check came in, with its
  check number. Refused with nothing sent: the check not yet in QuickBooks, bills owing less than the
  share (no vendor prepayment is left behind), a bill the older ones already cover, an unknown
  vendor, bank or bill, a second send. "Already in QuickBooks" records one entered by hand. One row
  in `qbo_joint_share_syncs` (migration 0117), a history line, and the delete-payment warning names
  both. `packages/qbo-sync` gained `listVendors`, `listOpenBills`, `listBankAccounts`, `payBills` and
  `getBillPayment` (QuickBooks adapter and fake), field names from Intuit's v3 schema (`Finance.xsd`
  in Intuit's Java SDK, read 2026-11-30); docs/QUICKBOOKS.md, "Joint checks". Tests:
  `packages/qbo-sync/test/bill-payment.test.ts`, `src/shared/joint-share.test.ts`,
  `test/worker/quickbooks-joint-share.test.ts`. Not done: checked against a QuickBooks sandbox
  company (no Intuit keys in the session); the share paid by credit card (`PayType` `CreditCard`) or
  as a vendor credit, if contractors ask.
- County and city or town on the job (2026-11-30, every plan, job-county-town). The lien deadline
  panel asks the property's county and city or town beside its state, and every form that had
  them typed by hand now starts filled: Georgia's and Mississippi's waivers (the heading's COUNTY
  OF and the city and county the improvements are in) and the Georgia affidavit of nonpayment built
  from them, Massachusetts' § 32(4) partial waiver ("____ COUNTY", city or town), Arizona's
  preliminary twenty day notice ("____ County, Arizona"), Michigan's notice of furnishing
  (recording county) and the Texas lien affidavit (the county whose clerk it is filed with). The
  county is saved without the word "County" ("Travis County" -> "Travis"), since each form prints it;
  a blank clears either. The heading county is where the paper is signed, usually the property's,
  so the user changes it on the form when not. `projects.property_county`, `property_city`
  (migration 0117), `src/shared/property-place.ts` (`countyName`, `propertyPlacePrefill`), job
  history labels. Tests: `src/shared/property-place.test.ts`, `test/unit/lien-deadline-panel.test.tsx`
  (saved and shown), `test/worker/property-place.test.ts` (PATCH, the GA waiver, AZ notice and TX
  affidavit prefills, history, 400 on length, cross-tenant). Why: a sub on a Georgia job typed the
  county three times per pay app (waiver heading, property county, affidavit). The county on the
  new-job form: done 2026-11-30 (new-job-place), next entry.
- State, county and city or town on the new-job form (2026-11-30, every plan, new-job-place). The
  "New project" form asks the property's state (two letters), county and city or town, all optional,
  so a job starts with its lien deadline rules and the county and town blanks of every state form
  already known instead of waiting for the lien panel on the job page. The create endpoint already
  took them (`projectSchema`); the form now sends them through `newJobPlace`
  (`src/shared/property-place.ts`: state upper-cased, a state that is not two letters refused in
  words before the request, blanks as null), and the server keeps the county without "County".
  Tests: `src/shared/property-place.test.ts` (the helper and the create schema),
  `test/worker/property-place.test.ts` (POST saves all three). Not done: a state picker in place of
  the two-letter box; the job's street address (`location`) on the form.
- Notice to Owner, Florida, part 3b: a notice returned undelivered (2026-11-30, Crew and up,
  fl-notice-returned-mail). § 713.18(3)(a) makes a document served "on the date of mailing or
  shipping" when it went to the last address in the notice of commencement (failing one, the building
  permit application or the last known address) and came back "refused", "moved, not forwardable",
  "unclaimed" or otherwise undeliverable through no fault of the sender. Before this, a notice mailed
  after the 40 days, or sent by carrier, waited on a delivery date that a returned envelope never
  brings, so the log said "Enter the delivery date" forever and the notice looked unserved. Now each
  mailed or carried record has "Came back undelivered (§ 713.18(3))" (Not returned, or one of the four
  ways); picking one makes it served on the day it went, checked against the 45 days like any other
  (late is still late), with the address condition and "keep the returned envelope" in the line.
  Rules in packages/lien-waivers `fl-service.ts` (`FL_RETURN_REASONS`, basis `returned`; § 713.18(2)'s
  basis stands when both apply; refused for a hand delivery or posting and beside a delivery date),
  quoted against the Senate's text in `sources/fl-713-06.txt` (`test/fl-service.test.ts`). Column
  `fl_notice_sends.returned_as` (migration 0117); `returnedAs` on `POST .../notices/fl/sends` and on
  the `PATCH` (either key alone; a key left out keeps its value); job history "returned unclaimed
  (§ 713.18(3)), served as of ..." and "no longer marked returned". Tests:
  `test/worker/fl-notice-returned.test.ts` (wait then served, cleared, history once, carrier, late,
  hand delivery and posting refused, delivery date refused, empty PATCH, viewer 403, other org 404),
  `test/unit/fl-notice-log.test.tsx` (the select, the PATCH body, no delivery prompt once returned,
  no return on a hand delivery or a delivered notice). Not done: whether the record's address really
  is the one (3)(a)1 names (PayApps does not hold the notice of commencement; the text states it as
  the condition), and (3)(b)'s completed address.

- Notice to Owner, Florida, part 3a: files per record (2026-11-30, Crew and up, fl-notice-files). Each
  Florida Notice to Owner in "Notices served (Florida)" keeps its own files: the mail log or USPS
  tracking records that § 713.18(2)(c) makes the condition of service on mailing, the evidence of
  delivery (§ 713.18(1)(b): return receipt, USPS or carrier delivery record, signed receipt), an
  envelope returned refused, unclaimed or not forwardable (§ 713.18(3)), and the notice as served
  ("Attach mail log or proof" on the record, "Mail log and proof (2)" once it has some). Same rules as
  the California, Miller and Texas notice files: the extension allow-list, 10 files a notice, the
  company's one storage limit (`usedBytes` counts them), downloads as attachments with nosniff. Table
  `fl_notice_files` (migration 0117), keys under `.../projects/{id}/fl-notices/{sendId}/`; deleting
  the record deletes its objects first, deleting the job its whole prefix. Endpoints
  `GET/POST .../notices/fl/sends/:id/attachments` and `GET/DELETE .../attachments/:fileId`; each file
  added or removed lands in the job history with the notice's own description. The send DTO gains
  `fileCount` (kept when a delivery date is saved). `test/worker/fl-notice-files.test.ts` (list,
  count, download headers, history text, shared storage total, record and job delete, delivery date,
  viewer and plan gates, tenant isolation). Why: Florida has the second most specialty-trade
  establishments (44,445, bets.md), and a lien claimant proves service of the notice, often a year
  later in a foreclosure, with exactly these papers; the log said to keep them but had nowhere to put
  them. § 713.18(3)'s returned-mail rule done 2026-11-30 (fl-notice-returned-mail, above); the
  tier, so the contractor's copy joins the reminder, done 2026-11-30 (fl-notice-company-tier, above).

- Massachusetts notice of contract on the job (2026-11-30, waiver-form-preselect; every plan to save it,
  Crew and up to print waivers): the Massachusetts counterpart of the property type above. Section 32(4)'s
  partial waiver is the form for a sub who filed or recorded a notice of contract (c. 254 § 2), and the
  user had to know to switch to it on every progress waiver. On a Massachusetts conditional progress
  waiver, "Which form" now asks once (Not said / Yes / No), saves it on the job
  (`projects.ma_notice_of_contract`, migration 0113; `PATCH .../projects/:id` with `maNoticeOfContract`;
  job history names it), and starts on § 32(4)'s form for a yes and the general form for a no, with the
  reason shown; the user can pick the other. Rules in `src/shared/ma-notice-of-contract.ts` (`pickMaForm`,
  pure, beside `pickForm`), unit test beside it, worker test `test/worker/ma-notice-of-contract.test.ts`
  (yes, no, not known, other PATCH, bad value, history, tenant isolation). The question on the job page
  itself done 2026-11-30 (ma-notice-of-contract-on-job-page): the lien deadline panel's form asks it on a
  private Massachusetts job, or once saved, and sends it in the PATCH only while shown, so a job carries
  the answer before its first waiver (`test/unit/lien-deadline-panel.test.tsx`).
- Property type on the job (2026-11-30, job-property-type; every plan to save it, Crew and up to print
  waivers): the Missouri waivers part 1 left the statutory residential form for the user to find. A job
  now records what kind of property it is: new residential construction, a repair, remodel or addition
  to an existing home, or other work (`projects.property_type`, migration 0112; `PATCH .../projects/:id`
  with `propertyType`; job history names the change). It is asked once, where it matters: under "Which
  form" on a Missouri unconditional final waiver. New residential construction starts that waiver on
  the § 429.016.27 form and says why; a remodel (§ 429.013) or other work starts it on the general
  form; not said keeps the general form first, as before. The user can still pick the other one. Rules
  in `src/shared/property-type.ts` (`pickForm`, pure; `lienResidential` is not reused, since the lien
  deadline's "residential" counts a home remodel and Missouri's form does not). Unit test beside it;
  worker test in `test/worker/waivers.test.ts`. Part 2 (2026-11-30, job-property-type-on-job-page): the
  job page asks it too, in the lien deadline panel's form ("What kind of property"), on a private job
  in a state whose waiver form turns on it (`PROPERTY_TYPE_STATES`) or once saved, so it can be set
  before the first waiver and changed or cleared later; sent in the job's PATCH only while shown, so
  saving another state's dates never clears it (`test/unit/lien-deadline-panel.test.tsx`). Not done:
  other states whose rules turn on the property type (residential lien deadlines read
  `lienResidential`).
- Outbound, part 2 (2026-11-30, wa-public-works-trades): the trade each prospect works. The list reads the
  journey-level trades filed on each intent (data.wa.gov `h95x-vpyj`, grouped per intent and trade over the
  window's ids) and names each company's main trade, its top three with jobs and workers, and the trade in a
  contractor's words as the `Industry` the sales agent's draft quotes ("works in construction - electrical").
  3,165 of 3,543 kept companies (89%) have one; the registration said "General" for 2,495. The score is
  unchanged. Figures and columns: [outbound/README.md](../../outbound/README.md), "The trade each company works".
- Outbound, part 1 (2026-11-30, wa-public-works-prospects): who to ask first. `ventures/sales-agent/sources/wa-public-works.mjs`
  reads L&I's public-works intent filings (data.wa.gov `t9je-9qwa`) and the contractor registrations (`m8qx-ubtq`)
  and ranks the Washington subcontractors on public jobs: 6,969 filed in the year to 2026-11-30, 3,537 kept (two or
  more jobs, active, a business, an email on file), 2,135 with a subcontract of $50,000+. The CSV feeds the sales
  agent's `--crm` research step (drafts into an approval queue; `outbound/offer.example.json` names the PWIA XML and
  the free job). Written only outside the repository; nothing is sent. Next: trades from the wages filed, other
  states' filings, and the `from=outbound/wa-public-works` tag once a send is switched on ([outbound/README.md](../../outbound/README.md)).
- Sign-up spellings (2026-11-30, signup-aliases): `/signup` and `/sign-up` (the other products' spellings,
  which a visitor may carry over) showed "Not Found"; they now open "Create an account" at `/?signup`, keeping
  `from=` so the sign-up is still counted to the page that sent it (`src/client/lib/signup-entry.ts`,
  applied by `src/client/entry.ts` before the router reads the address). Checked in a browser on the
  built client.
- Orgs, members (add existing users by email), roles
- Projects with GC, contract sum, retainage % (work and stored materials)
- Schedule of values (single + bulk add), locked after the first submitted pay app
- Change orders that add/deduct on existing lines or create new lines; approval dating rules
- Monthly pay applications: work this period, stored materials, retainage held/released, rate changes
- Application summary + continuation sheet as PDF (own layout, "not an AIA document") and CSV
- Draft → submitted → certified → paid workflow; immutable history
- Plans and billing, dark ([docs/BILLING.md](docs/BILLING.md)): Free (1 active job), Solo $99,
  Crew $179, Company $249; active-job and seat limits; Paddle checkout, portal and signed webhook
  via `packages/billing`; Paddle catalog as code (`billing/paddle-catalog.json`); Billing page
- Lien waivers per pay app (Crew and up): track conditional/unconditional, progress/final waivers
  against each application, prefilled from the job and the amount due, marked sent; print the
  state's statutory form where `packages/lien-waivers` has its verified text (Arizona,
  § 33-1008; Florida, § 713.20; Michigan, § 570.1115; Nevada, § 108.2457; Texas, § 53.284; Utah,
  § 38-1a-802; Wyoming, § 29-10-101(b), all added 2026-11-25; Georgia, O.C.G.A. § 44-14-366(d)
  and (e), added 2026-11-26; Mississippi, Miss. Code Ann. § 85-7-433(1) and (2), added 2026-11-26;
  Missouri's residential unconditional final form, § 429.016.27,
  as a choice) and its
  general form in states with no statutory form. Utah has no unconditional statutory form:
  those waivers are tracked with that reason, and a paid Utah pay app is offered Utah's
  conditional form, which takes effect once the check is paid. Florida is the mirror: its two
  forms (§ 713.20(4), (5)) carry no condition, so they print as the unconditional waivers, and a
  conditional Florida waiver (§ 713.20(7) allows the condition but gives no wording) is tracked
  with that reason; before payment PayApps never suggests the unconditional form. Readable and
  printable after a downgrade; creating or changing needs Crew.
  Michigan (2026-11-25): its partial and full waivers (§ 570.1115(9)) print as the progress and
  final kinds, with the statute's blanks (other contracting party, what the contract provides,
  property, amount and through date, address and telephone) and its "(circle one) does does not"
  left for the signer to circle.
- Schedule of values import from the contractor's own spreadsheet (2026-11-25): .xlsx or CSV
  (comma, tab or semicolon, decimal commas read by shape), read in the browser with no library and
  never uploaded. Finds the table under a title block (one- to three-row headers, column-letter
  rows), leaves out division headings, subtotals, totals and change-order lines (each listed with
  its row), checks the sheet's own total against its lines and the import against the contract sum,
  names the cell for an Excel error or a non-amount, and posts the confirmed lines to the bulk
  endpoint. Reader ported from the public pay-application generator (`src/shared/sov-import/`).
  Also: rows pasted from Excel or Google Sheets, and a copy of another job's original lines (with or
  without amounts); tested on the public site's own free SOV template (pay-app-guides).
- SOV import from a PDF (2026-11-25): the bid breakdown, SOV or continuation sheet a GC, an estimating
  program or Excel's "Save as PDF" printed, read in the browser like the .xlsx (never uploaded). Text
  comes from the PDF's own content streams (`src/shared/pdf/text.ts`: text operators, form XObjects,
  page rotation; ToUnicode maps, WinAnsi/MacRoman/Standard encodings and /Differences, glyph widths),
  then `sov-import/pdf.ts` rebuilds rows (a wrapped header or description is one row) and columns
  (from the data lines' numbers and text, a centred header kept whole, an item number at the right of
  its cell joined to CO-1 at the left), joins pages whose columns line up, drops a header repeated on
  page 2 and "Page 2 of 3" lines, and hands the grid to the same `findSov` (sources "page 2, line 14").
  A scan, a PDF that needs a password to open or fonts with no character map end with a message to choose the .xlsx or
  CSV instead; nothing is guessed. The opening-balance fill takes the same PDFs. Tested on PDFs
  printed by Chromium and LibreOffice (`test/fixtures/README.md`). The reader moved from
  `services/export/pdf-merge/` to `src/shared/pdf/` so the browser can use it.
- Pay application as an Excel workbook (2026-11-28, pay-app-xlsx, every plan). "Excel" on the pay
  application page downloads `<job>-payapp-<n>.xlsx` (`GET .../pay-apps/:id/application.xlsx`): an
  "Application summary" sheet (the job's header, lines 1 to 9, the retainage rates, the change order
  summary, the not-an-AIA-document notice) and a "Continuation sheet" (columns A to I lettered as on the
  standard form, the release column, quantities on a unit-price job, totals), for GCs who ask for the
  pay app "in Excel" and subs who keep their own copy in a spreadsheet. Amounts are numbers; G = D + E +
  F, % = G / C, H = C - G, every total, and summary lines 3, 4 (pointing at the continuation sheet's G
  total), 5, 6, 8 and 9 are live formulas saved with PayApps' own figure, and a formula is written only
  where PayApps' figure equals it to the cent (else the figure alone), so the workbook never disagrees
  with the PDF. Checked: LibreOffice opens it and recalculates to the same figures; the app's own
  "Fill from your last continuation sheet" import reads it back (application number, period, work to
  date per line), so a job billed here can move to another account. Writer: `writeXlsxBook` in
  `src/shared/gc-export/xlsx-write.ts` (several sheets, formula cells, bold and percent styles, no
  library); export `src/worker/services/export/xlsx.ts`, tests beside it. Not done: the GC's own
  Excel template filled cell by cell (Trimble Pay's is, under GC portal exports); a signature or
  notary block (the PDF has them).
- All of a company's data in one download (2026-11-29, company-data-export, every plan, admins). "Your data" on
  the Billing page downloads `<company>-payapps-export-<date>.zip` (`GET /api/orgs/:orgId/export`): README.txt
  (what each file is, the units, what was left out and why), data.json (every table's rows, with the API's
  keys), `csv/<table>.csv` (one spreadsheet per table; a cell starting = + - @ is prefixed with ' so a
  spreadsheet never runs it) and files.csv (every attached file, the record it belongs to and whether it is
  in the ZIP). "With attached files" (`?files=1`) adds them under `files/<table>/<id>-<name>`, up to 25 MB
  in all (`EXPORT_FILE_BYTES_CAP`; the Worker builds the ZIP in memory), the rest marked "not included" in
  files.csv. The tables are read from the Drizzle schema, so a new table with `org_id` is exported with no
  change here; one without it must be named in `EXCLUDED_TABLES` (with its reason, printed in the README) or
  `SPECIAL_TABLES` (organization, members with name and email, invitations), or
  `test/worker/company-export.test.ts` fails. Credential columns (`tokens_enc`, `token_hash`, `state_hash`,
  anything named token, secret or password) and storage keys are never written. Why: buyers ask whether they
  can leave with their data before they put a year of billing into a tool, and the Privacy Policy now says
  they can. Code: `src/worker/services/export/company-export.ts`, `src/worker/routes/org/export.ts`. Not
  done: more than 25 MB of files in one download (a streamed ZIP, once a company has that much), an import
  of this ZIP into another company (moving a company between accounts), if people ask.
- Mid-job start (2026-11-25): a job already billed elsewhere (a spreadsheet, other software)
  records its last application as the opening balance: its number (the first one here is the next
  number), its period end, its line 6 (carried into line 7), optional line 5a, and work completed
  to date per line (carried into column D). Change orders approved by that period count as
  previous. If the line 5a entered differs from the retainage recomputed at the first application's
  rate, a non-blocking warning names the gap and says to enter an earlier release or set the rate.
  Editable only until the first application here exists (`PUT/DELETE .../projects/:id/opening`).

- Account email (2026-11-25): email verification (required on production/HTTPS), password reset
  (1-hour single-use link, signs out everywhere) and an "already have an account" notice, sent
  through Cloudflare Email Service (`EMAIL` binding + `EMAIL_FROM`), per-user throttles in D1,
  pages `/verify-email`, `/forgot-password`, `/reset-password`. Ported from apps/grants
  ([docs/EMAIL.md](docs/EMAIL.md)).

- Invitations (2026-11-25): admins invite anyone by email, with or without an account, as admin,
  editor or viewer, from a new People page (`/orgs/:orgId/team`, which also changes roles and
  removes members). The invitee signs up or signs in with that address and accepts on the home page
  (the email links to `/invitations`). No bearer token: only a signed-in user whose verified email
  is the invited address can see or accept it. 7-day expiry; re-inviting replaces the pending one;
  pending invitations count toward the plan's users and the limit is checked again on accept;
  20 invitation emails per company per hour ([docs/EMAIL.md](docs/EMAIL.md)).
- Cash and retainage report (2026-11-25): `/orgs/:orgId/cash` and `GET .../reports/cash(.csv)`
  across every job: applied, paid and still owed on sent applications (GC-certified amount where
  entered), aged 0-30/31-60/61-90/90+ days from the application date, retainage held and since when,
  and jobs whose work is complete with retainage still held ("bill the retainage"), sorted by money
  owed. Pure math in `src/shared/cash-report.ts`, computed on read like everything else.
- Partial payments (2026-11-25): each check or transfer received against a sent application is
  recorded (amount, date received, check number or reference) on the pay-app page. The cash report
  counts what came in as paid and ages only the balance, flags an application paid short after 30
  days, and the application turns paid when the payments reach the certified amount (else line 8).
  A payment larger than the balance, dated in the future or on a draft is refused; deleting a payment
  from a paid application reopens it; a certification below the money already received is refused.
  "Mark paid in full" still records the whole application as paid. Rules in `src/shared/payments.ts`.
- Joint checks (2026-11-28, joint-check-payments, every plan): a payment can be a joint check, made out
  to the company and a supplier. "Joint check" on the payment form takes the supplier and its share; the
  whole check is recorded against the application (the GC paid all of it), and the share is kept on the
  payment (`pay_app_payments.joint_payee`, `joint_payee_cents`, migration 0100). The payments table says
  "Joint check with ABC Supply: $X to them, $Y kept"; the cash page's Paid tile and the cash CSV's last
  column ("Paid by joint check to suppliers") count the shares apart from the cash kept; the history
  names the supplier and share. A supplier paid this way with no unconditional waiver on the
  application's lower-tier list is offered "Add to lower-tier waivers": one click lists it as an
  unconditional progress waiver for the amount it was paid, through the period end, with the check
  numbers in its note (Crew and up, as the list is). A share above the check, a share with no supplier
  or a supplier with no share is refused (`jointShareProblem`). Whether an endorsement without a
  written split waives the supplier's claim is state law: the free guide
  (`pay-app-guides/joint-checks.html`) explains it, the app decides nothing about it. The share sent
  to QuickBooks as a bill payment is done (2026-11-30, next entry). Not done: a joint check agreement
  per job, if contractors ask.

- Legal pages (2026-11-25): Terms of Service, Privacy Policy, Refund Policy and Acceptable Use
  Policy as drafts in `docs/legal/*.md`, bundled by `docs/legal/sync-documents.mjs` (a unit test
  fails on drift), served publicly at `GET /api/legal(/:key)` and `/legal/:key`, linked from the
  footer and the sign-up form. Each user accepts the current `POLICY_VERSION` before using the app
  (`POST /api/me/legal/accept`, `legal_acceptance` table, shown on `/api/me`); bumping the version
  asks everyone again. Terms say the contractor checks every figure, the forms are not AIA
  documents and the waiver forms are not legal advice; Privacy lists Cloudflare and Paddle as the
  only subprocessors (no AI provider). Ported from apps/grants' legal module.
- Durable auth rate limits (2026-11-25): `middleware/auth-rate-limit.ts` counts in D1 in front of
  Better Auth's per-isolate memory limiter. Per client IP on every auth POST (sign-in 20/15 min,
  sign-up 10/h, reset request 10/h, reset 20/h, verification resend 10/h, others 60/15 min) and
  per account on failed password sign-ins from any IP (10/15 min, keyed by a SHA-256 of the
  address; successful sign-ins never count, so a lock lasts one window at most). 429 with
  Retry-After; fails open on a D1 error. On wherever the deploy is hardened (production/HTTPS).

- Attachments (2026-11-25): files on each pay application (backup such as stored-material
  invoices, certified payroll and insurance certificates; job photos; the signed application the GC
  returns) in the R2 bucket `FILES` (`payapps-files`), rows in `pay_app_attachments`, keys under
  `orgs/{orgId}/projects/{projectId}/pay-apps/{payAppId}/`. Up to 15 MB a file and 40 a pay app;
  storage by plan (Free 250 MB, Solo 5 GB, Crew 20 GB, Company 50 GB). PDF, photos (JPEG, PNG, HEIC,
  WebP), spreadsheets, Word and text only: the stored type comes from the extension, never the
  browser, and downloads are always `attachment` with nosniff, so an upload never renders on our
  origin. Viewers read and download; editors add and delete; deleting a draft pay app or a job
  clears its stored files. Without the bucket the list still reads and uploads answer 503. Rules in
  `src/shared/attachments.ts`, service `services/payapps/attachments.ts`.
- Pay terms and due dates (2026-11-25): each job takes its subcontract's pay terms, in days after
  the application date (`projects.pay_terms_days`, migration 0008; set on the new-job form or the
  job page, blank means not set). The cash report dates every unpaid application (due = application
  date + terms), totals what is past due and what is expected in the next 30 days, and the follow-up
  names the most overdue application, its due date and how late it is, with a paid-short variant.
  A job without terms keeps the 30-days-old rule and its money is reported apart, so the forecast
  never guesses. CSV gains pay terms, past due and next-30-days columns. Math in
  `src/shared/cash-report.ts`.
  From the period end (2026-11-25): a job's terms count from the application date (default, "net
  30") or from the end of the period billed ("30 days after the end of the month"), chosen beside
  the days on the job page and the new-job form (`projects.pay_terms_basis`, migration 0019). The
  cash report, its follow-up text ("30 days after the period end"), the weekly email and the
  QuickBooks invoice's due date all use the same date (`payDueOn`); aging still counts from the
  application date. CSV gains a "Pay terms count from" column.

- QuickBooks Online (2026-11-25, Crew and up): an admin connects the company on
  `/orgs/:orgId/quickbooks` (Intuit OAuth, single-use state bound to that admin, tokens AES-GCM
  encrypted under `QBO_TOKEN_KEY`), and each sent pay application gets a "Send to QuickBooks" panel
  that previews and creates its invoice to the GC: one line per SOV line for the column G change,
  one retainage line to a Retainage Receivable account, total always line 8, numbered
  `PA<job>-<nn>`, due by the job's pay terms, sent once (retries find it by number). Dark until the
  owner sets the QBO secrets ([docs/QUICKBOOKS.md](docs/QUICKBOOKS.md)); built on
  `packages/qbo-sync`.
- Unconditional waivers owed (2026-11-25): once an application is paid (in full, or marked paid)
  and a conditional waiver on it was marked sent, PayApps asks for the unconditional waiver of the
  same scope: an amber note on the pay-app page (with the unconditional kind preselected), a line
  in the cash report's next steps, a count above the job table and a CSV column. A saved but unsent
  unconditional waiver is named as such; a sent unconditional final waiver also settles progress;
  an application paid short is asked only for the money received (see "check received short" below); Utah,
  whose statute has no unconditional form, is never asked. Computed on read from the waiver rows,
  no migration. Rules in `src/shared/waiver-followup.ts`.
  Amounts count (2026-11-25, PR 55): when the application was paid in more than one check and the
  sent unconditional waivers add up to less than was paid, the rest is still owed (the second
  check's waiver), named with its amount, and the waiver form is prefilled with that remainder.

- QuickBooks payments (2026-11-25, Crew and up): each payment received on a sent application goes to
  QuickBooks as a payment from the GC applied to its invoice (date received, check number as the
  reference), once (`qbo_payment_syncs`, migration 0010). Before each send the invoice's open
  balance in QuickBooks must equal the total less the payments already sent, else nothing is sent
  and both figures are shown; "Already in QuickBooks" records a check entered there by hand.
  Sends carry a stable `requestid` idempotency key; deleting a payment that is in QuickBooks asks
  first ([docs/QUICKBOOKS.md](docs/QUICKBOOKS.md), "Payments received").
  Sent as soon as recorded (2026-11-25, QuickBooks part 3): an admin can turn on, per company, sending
  each payment the moment it is recorded (payment form, mark paid with a date, unrecorded money), on
  applications whose invoice is already in QuickBooks, through the same checks as the button. A
  refusal never blocks the record; the reason shows under the payment form and the payment waits in
  the panel. Off by default (`qbo_connections.auto_send_payments`, migration 0030).

- Retainage release by percentage or amount (2026-11-25): on a draft pay application, release a
  share of the retainage held (say 50% at substantial completion, or 100% for the final retainage
  billing) or a dollar amount the GC approved, across every line, the complete lines (work to date
  reaches the scheduled value) or lines chosen. The release is split across lines in proportion to
  what each holds by largest remainder, so it totals to the cent and never exceeds a line's
  retainage; it replaces what those lines already release on this application. Preview first, then
  apply (`POST .../pay-apps/:payAppId/retainage-release`). Pure planner in
  `src/shared/retainage-release.ts`.

- Change orders waiting for approval (2026-11-25): each change order records the date its request
  went to the GC (on the form, or "Date sent" on a pending one; never in the future; migration 0011).
  The cash report lists every pending change order across jobs with its amount and how long it has
  waited (from the date sent, else the date entered), totals the pending additions (work that cannot
  be billed until approved; deductions are listed but not added), and past 30 days the job's next
  step names the oldest one and asks the GC for the signed change order. CSV gains two columns.
  Rules in `src/shared/cash-report.ts` (`pendingChanges`, `pendingChangeText`).
- Change order request PDF (2026-11-25, every plan): a "PDF" link on each change order downloads
  the document to send the GC (`GET .../projects/:id/change-orders/:coId/request.pdf`, viewers
  too): the parties and job, the scope in the contractor's words, the price by schedule-of-values
  line (new line or change to an existing one, deductions in parentheses), the contract sum
  before it (original plus every other approved change order) and if approved, the other pending
  change orders named as not included, and signature blocks for both sides. Dated the day sent
  when recorded, else today; an approved one prints as "Change Order" with its approval date and a
  rejected one carries a banner. Our own layout, "Not an AIA document" on every page. Model in
  `src/shared/change-order-request.ts`, PDF in `services/export/change-order-pdf.ts`.
  Contract time (2026-11-25): each change order records the time it asks for in calendar days
  (`change_orders.schedule_days`, migration 0012; 0 = no change, blank = not stated), on the new
  change order form or "Time" on a pending one (`PUT .../:coId/schedule`), shown on the job page and
  printed on the request as its own "Contract time" line, stated either way, since many
  subcontracts treat silence about time as giving up the claim for it.

- Closing a balance paid short (2026-11-25, every plan): when the GC pays an application short and
  the rest will not come, an editor closes the balance on the pay-app page as a backcharge,
  disputed or written off, with the date and an optional note (`POST .../pay-apps/:id/close-short`;
  `DELETE` reopens it; migration 0013). The application turns paid; the balance at that moment is
  recorded and counted as neither paid nor owed: the cash report lists it under its reason with
  totals per job and across jobs (CSV gains three columns), a disputed balance gets a next step,
  and the unconditional waiver asked for and prefilled covers only the money received. Deleting a
  payment from a closed application reopens it and clears the close. Nothing goes to QuickBooks
  (the page says to record a credit memo there). Rules in `src/shared/payments.ts`.
- Pay application history (2026-11-25, every plan): every change to an application is one
  append-only row in `pay_app_events` (migration 0014) with who made it and when: created, header
  fields changed (only the ones that actually changed), entries saved (with line 8), retainage
  release applied, submitted, certified, marked paid, each payment recorded or deleted (amount, date,
  check number, the status it left), a balance closed short or reopened, lien waivers prepared,
  marked sent or deleted, files attached or removed, and QuickBooks sends. A "History" panel on the
  pay-app page (with a CSV for a dispute file, oldest first) and a job-wide one on the job page,
  where a deleted draft's history stays. Written by the routes after the change succeeds, best effort
  (a failed write is logged, never shown); never read by the math. Any member reads it. Sentences in
  `src/shared/pay-app-history.ts`, service `services/payapps/history.ts`.
- Per-line retainage rates (2026-11-25, every plan): a schedule-of-values line can carry its own
  retainage rate (the "Retainage" column on the job page: blank follows each application, 0 for a
  bond or insurance line the subcontract bills without retainage, or any rate up to 100%). The rate
  is held on the line's work and stored materials in every application, whatever the application's
  rates, so a job-wide cut to 5% leaves it alone. Lines 5a and 5b say which lines were held at their
  own rate on the pay-app page, the PDF and the summary CSV. Locked once a submitted application
  holds anything on the line; a line with nothing billed yet stays open (migration 0015).
- Sample job (2026-11-25, every plan): onboarding for a company with no jobs yet. "Try a sample
  job" on the empty Projects page (`POST /api/orgs/:orgId/projects/sample`, editors; one per company,
  asking again returns it) adds an electrical subcontract three months in: seven SOV lines (the bond
  at 0% retainage), CO-1 approved (adds a line), CO-2 pending past 30 days, application #1 paid in
  full, #2 paid $1,250 short, #3 sent and unpaid, and this month's draft to fill in. Dates are
  relative to the day it is added, so the cash report always has aging, a paid-short balance and a
  change order to chase. Built through the same services as a real job (`services/payapps/sample.ts`,
  plan in `src/shared/sample-job.ts`), all or nothing. `projects.is_sample` (migration 0016): it
  never counts toward the plan's active jobs, every page of its application PDFs says "SAMPLE DATA -
  NOT A REAL APPLICATION", as do its summary and continuation CSVs (a row of their own below the
  table) and every page of its change order PDFs ("NOT A REAL CHANGE ORDER") and lien waiver PDFs, its page carries a banner and a "Remove the sample job" button (admins).
  Never sent to QuickBooks (409), so invented numbers cannot reach real books. No history rows are written: nobody did those things.
- Getting started (2026-11-25, every plan): a checklist above the job list on the Projects page,
  from sign-up to the first payment: add a job, enter the schedule of values, start a pay
  application, send it (submitted or later), record the GC's payment (a payment row or paid), plus
  two optional steps (invite a project manager or bookkeeper; connect QuickBooks, which links to
  Billing below Crew). Computed on read from the company's own rows (`GET /api/orgs/:orgId/
  getting-started`, any member), never ticked by hand, and the sample job never counts. Each open
  step links to the job or application where it is done; the card disappears once the five
  required steps are done, and "Hide" dismisses it in that browser. Rules in
  `src/shared/getting-started.ts`, counts in `services/payapps/getting-started.ts`.
- Job page on a phone (2026-11-27, payapps-job-page-order): a first-run walk of sign-up and the sample job
  at 390 px found the pay applications 4,795 px down a 6,200 px page, under the RFIs, schedule, punch
  list and close-out, while the sample banner says "open an application". They now come first once a
  job has one (after the schedule of values before that, since an application needs it; 764 px on
  the sample job), an "On this page" bar under the header links every section, the banner's
  "application" links to the list, and the change order form stacks two to a row on a phone instead
  of seven boxes in one (they had shrunk to "Desc" and "Amo"). `src/client/pages/project.tsx`;
  `test/e2e/03-phone-width.spec.ts` checks the order, the jump link and the form's width.
- Sample job, part 2 (2026-11-25): its lien waiver PDFs are marked "SAMPLE DATA - NOT A REAL LIEN
  WAIVER" on every page, above the form and outside its body (CSVs and change order PDFs: PR 69).
- Mid-job start from the last continuation sheet (2026-11-25, every plan): on the opening-balance form,
  "Fill from your last continuation sheet" reads the .xlsx or CSV of the last application sent elsewhere
  (G703 or the contractor's own layout) in the browser, never uploaded, through the SOV import's reader,
  which now also returns each row's columns D, E, F, G and retainage, the change-order rows, and the
  application number and period end from the title block. Each sheet row (contract lines and change-order
  rows) is matched to one of the job's lines by item number, then by description, only where exactly one
  row and one line share the key; work completed is D + E (else G less F), so stored materials are never
  carried. Line 6 is filled from G less retainage over every row, line 5a from the retainage column only
  when nothing is stored. Listed, never guessed: rows with work that match no line or more than one,
  unreadable cells, work above a line's scheduled value, scheduled values or descriptions that differ,
  and rows where D + E + F is not G. Nothing is saved until the contractor checks and saves. Pure
  matcher in `src/shared/sov-import/opening.ts`; tested on the LibreOffice-saved G703 fixture.
  Follow-up (2026-11-25): the public site's free template works end to end. When there is no usable
  retainage column (formulas with no saved result, as the template's generator and other non-calculating
  programs write them), line 5 is worked out from the title block's "Retainage on work, %" and "on stored
  materials, %" the way the template's own formula does (per line, ROUND((D + E) x rate + F x stored rate,
  2)), and a note says so; a saved retainage column always wins. A cell that could not be read is a high
  warning only when it leaves a line's work unknown; uncalculated G and retainage cells beside readable D
  and E are one note naming the cells, other unreadable cells there a medium check. Component test for the
  fill (nothing sent until Save; the PUT body is exactly what the form shows).
- QuickBooks, your own item (2026-11-25, Crew and up): an admin chooses which of the company's own
  QuickBooks items (active Service or Non-inventory, posting to an income account; never the
  Retainage item) the work lines are billed with, read live from QuickBooks on the QuickBooks page
  (`GET .../quickbooks/items`, `PUT .../quickbooks/invoice-item`; migration 0017). The send re-reads
  the item and stops, sending nothing, if it was made inactive; null goes back to "Contract
  Billing"; connecting a different QuickBooks company clears the choice. `packages/qbo-sync` gains
  `getItem` and `listSaleItems` ([docs/QUICKBOOKS.md](docs/QUICKBOOKS.md), "Your own item").
- Work billed on a change order not yet approved (2026-11-25, every plan): when a line is billed
  above its approved scheduled value and a change order adding to that line does not count in this
  application, the draft's "Check before submitting" list names it instead of the plain overbilling
  note: still pending (hold the excess until the GC signs, or mark it approved with the signing date)
  or approved after the period end (it counts from the first application ending on or after that
  date). Says when the line would still be over with it counted, and names rejected change orders on
  the line. Not blocking. `uncountedChangesOnLine` and the warning in `src/shared/payapp-math.ts`.
- Deploy workflow (2026-11-25): `.github/workflows/payapps-deploy.yml`, by hand only until launch.
  Checks, build, `scripts/provision.mjs` (creates D1 `payapps` and R2 `payapps-files` when missing,
  writes the deploy config with the database id, drops the R2 binding if R2 is off), migrations before
  the code goes live, Paddle catalog sync, `wrangler deploy` on workers.dev or `PAYAPPS_DOMAIN`, the
  `PAYAPPS_*` secrets copied over, `AUTH_SECRET` generated once, and a health smoke test that warns
  when account mail is off ([docs/DEPLOY.md](docs/DEPLOY.md)).
- Weekly "money to chase" email (2026-11-25, every plan): each member can turn on, for themselves,
  a Monday email with the company's cash-report next steps (applications past due or paid short,
  retainage to bill on finished work, unconditional waivers owed, change orders waiting past 30
  days, disputed balances), checkbox and preview on the Cash and retainage page
  (`GET/PUT /api/orgs/:orgId/digest`, `cash_digest_subscriptions`, migration 0018). The Worker's
  first cron (`0 13 * * 1`) sends it; no email in a week with nothing to chase; never the sample
  job; once a week per member even when a run is retried; members removed or unconfirmed get
  nothing. Selection in `src/shared/cash-digest.ts`, send in `services/payapps/digest.ts`
  ([docs/EMAIL.md](docs/EMAIL.md), "Weekly money to chase email").
  Choice of weekday (2026-11-25): each member picks the day (Sunday to Saturday, Monday by default)
  next to the checkbox, and the page shows the next day the list goes. The cron now runs daily at
  13:00 UTC and mails only the members whose day it is; the 6-day rule still holds, so moving the day
  after this week's email waits for the next week. The getting-started reminder stays on Mondays.
  `cash_digest_subscriptions.weekday` (migration 0024); `nextDigestDay` in `src/shared/cash-digest.ts`.
  One-click unsubscribe (2026-11-25): a signed "Stop this weekly email" link in every email (page
  `/unsubscribe`, no sign-in) and RFC 8058 `List-Unsubscribe` / `List-Unsubscribe-Post` headers so
  mail apps show their own button; the link stops only that member's email for that company
  (`src/worker/lib/unsubscribe-token.ts`, `routes/unsubscribe.ts`).

- Follow-up emails to the GC (2026-11-25, every plan): on the Cash and retainage page, a draft email
  for each unpaid application, written only from the report's figures (job, application number and
  date, period billed, amount owed, the due date under the job's pay terms and its basis, payments
  received). Four drafts chosen by the same rules as the report: not yet due (is it in for
  processing, is anything missing), past due (reminder), more than 30 days past due (second request
  asking for a payment date), and paid short (what is the balance held for). Past-due and paid-short
  applications are listed; ones not yet due on request. Signed with the user's name and company,
  editable, then copied or opened in the user's own mail program (`mailto:` with no recipient).
  PayApps sends nothing and the draft claims no attachment, lien right or legal step. Pure drafting
  in `src/shared/follow-up-email.ts`, panel in `src/client/components/follow-up-emails.tsx`.
  Addressed (2026-11-25): each job takes the GC's billing contact (accounts payable or the project
  accountant), a name and an email (`projects.gc_billing_name`, `gc_billing_email`, migration 0020),
  on the new-job form or "GC billing contact" on the job page; a blank field clears it and anything
  that is not one address is refused (400). The drafts greet the contact by name (else "<GC>
  accounts payable") and fill a "To" field that goes into the `mailto:` link, percent-encoded so an
  address cannot add a recipient or a header; without a contact the draft links to the job page to
  add one. The sample job's contact is `ap@example.com` (reserved, reaches no one). Still nothing
  is sent from PayApps.

- Weekly email links to the follow-up drafts (2026-11-25): the Monday email counts the unpaid
  applications with a draft waiting (past due or paid short, every job, including those cut by the
  15-job cap) and links to `/orgs/:orgId/cash#follow-ups`; the cash page scrolls to the drafts on that
  hash once the report loads. Privacy draft lists the GC billing contact (PR 80) among job data.
  Per application (2026-11-25): under each listed job, the email links each past-due or paid-short
  application to its own draft ("Draft email for application #3 (second request)",
  `/orgs/:orgId/cash#follow-up-<payAppId>`); the cash page opens that draft and scrolls to it, shows
  it even when it is no longer past due, and says so when the application has since been paid.
  `CashDigestJob.drafts`, `followUpAnchor` in `src/shared/cash-digest.ts`.

- GC billing contact, part 2 (2026-11-25): the job's GC billing contact is the QuickBooks invoice's
  own billing email (`BillEmail`, per invoice, not on the shared customer; one plain address of at
  most 100 characters, else left off with a note), shown in the invoice preview; and the application
  PDF prints "Attn: name, email" under "To (general contractor)". `packages/qbo-sync` gains
  `InvoiceInput.billEmail` with its own check. The change order request PDF does not carry it: see "Change order files" below.

- Job history (2026-11-25, every plan): the job itself gets the same append-only log as its pay
  applications, in `job_events` (migration 0021): job created and its terms changed (the fields
  that actually changed; the contract sum's before and after), schedule-of-values lines added (one,
  or a bulk import with count and total), changed (scheduled value and per-line retainage before and
  after; reordering alone is not recorded) and deleted, the opening balance set or removed, and each
  change order entered (net amount, description, date sent, contract time), its date sent or
  contract time changed, approved (with the date), rejected or deleted (its number and amount kept).
  A "Job history" panel on the job page with a CSV (`GET .../projects/:id/history(.csv)`, any
  member). Written by the routes after the change succeeds, best effort; unchanged values and
  refused changes write nothing; the sample job writes none. Sentences in `src/shared/job-history.ts`,
  service `services/payapps/job-history.ts`.

- Getting started, part 2 (2026-11-25, every plan): two emails from the checklist. A welcome email
  when a verified user creates their first company (the five required steps, the sample job, the
  mid-job start, a link to the checklist), and one reminder per company from the Monday cron, 5 to 60
  days after it was created, when it has a real job but no application marked sent: what is done, the
  next open step with a link to the job or draft where it is done, and on a started draft, "mark it
  submitted". Owners with a verified address only; each email claimed once per company in
  `onboarding_emails` (migration 0022), retried after a failed send. Words in
  `src/shared/onboarding-email.ts`, sends in `services/payapps/onboarding.ts` ([docs/EMAIL.md](docs/EMAIL.md)).

- Change order files (2026-11-25, every plan): each change order keeps its own files, the backup a GC
  asks for before signing (supplier quotes, T&M tickets, invoices), photos of the condition and the
  signed change order when it comes back, on any status. "Files" on its row on the job page opens the
  same panel as a pay application's attachments (`GET/POST .../projects/:id/change-orders/:coId/
  attachments`, `GET/DELETE .../attachments/:attachmentId`; viewers read, editors add and delete).
  Rows in `change_order_attachments` (migration 0023), objects under
  `orgs/{orgId}/projects/{projectId}/change-orders/{coId}/`; same type allow-list, 15 MB a file,
  20 a change order, and one storage limit per plan counted across pay-app and change-order files.
  The request PDF lists the files as "Backup attached" (name and kind; the signed copy is left out,
  being the GC's answer), so the GC can tell whether everything arrived. Each file added or removed
  is a job history row. Deleting the change order or the job clears its stored objects. Service
  `services/payapps/change-order-attachments.ts`. Not done: the GC billing contact on the request
  PDF, on purpose: billing contacts are accounts payable, while a change order request goes to the
  GC's project manager (a PM contact per job would be the right field, if asked for).

- Backup packets (2026-11-25): one PDF to send the GC. Pay application: the application, an index
  page, then its backup files (`GET .../pay-apps/:payAppId/packet.pdf`, "PDF with backup" on the
  pay-app page; the attachments panel ticks which files go in, `?files=` in order). By default every
  file but the signed application, backup first, then photos, then other, oldest first. Change order:
  the request, an index, then its files except the signed copy, in the request's "Backup attached"
  order (`GET .../change-orders/:coId/packet.pdf`, "PDF + backup" on the row). PDFs go in page for
  page (content, fonts, images and filled form fields copied byte for byte), JPEG and PNG photos one
  to a page in their EXIF orientation (PNG transparency kept), and every page is stamped "Application
  #7 - page 12 of 40" upright whatever the page's rotation. Files that cannot go in (spreadsheets,
  Word, HEIC and WebP photos, PDFs that need a password to open or cannot be read) are listed on the index with the reason
  and what to do. Limits: 40 MB of files read per packet, 500 pages per PDF; streamed out without
  joining. No dependency: our own PDF reader in `services/export/pdf-merge/` (xref tables and
  streams, object streams, incremental updates, a recovery scan for damaged files, depth limits for
  hostile ones). Checked on files from pdfTeX, Microsoft Print to PDF, Adobe PDF Library, Skia
  (Chrome), ReportLab, Matplotlib and LibreOffice by rendering with poppler and diffing every page
  against its original: identical apart from the stamp.
- HEIC and WebP photos in the packet (2026-11-25, Backup packets part 3, every plan): the upload
  form converts a HEIC or WebP photo to JPEG in the browser before sending it, when the browser can
  read it (Safari reads HEIC, where iPhone photos come from; every current browser reads WebP), so
  it goes in the one-PDF packet instead of the "send separately" list. Same name with .jpg, same file
  time; the picture upright as the decoder shows it (EXIF orientation applied), transparency on
  white, JPEG quality 0.9. Photos over 12 megapixels are scaled to 4032 x 3024's area, under iOS
  Safari's 16.7-megapixel canvas limit and the 15 MB file limit. The EXIF metadata inside the file
  (camera, GPS, capture time) is not carried over. A browser that cannot read the file uploads the
  original as before; the packet's note for a HEIC now says to attach it from Safari. The panel
  lists what it converted. Nothing leaves the browser to convert. `client/lib/packet-photo.ts`,
  `convertibleToJpeg`/`convertedSize` in `src/shared/attachments.ts`; checked in Chromium with a real
  WebP (1200 x 800 to a JPEG the packet's `readJpeg` reads; 5000 x 4000 scaled to 3903 x 3123; an
  undecodable HEIC passed through unchanged). Not checked on a real iPhone yet.
- HEIC photos from Chrome, Edge and Firefox (2026-11-27, Backup packets part 3, every plan): where the
  browser cannot open a HEIC as an image, the upload form now decodes it with the browser's own HEVC
  video decoder through WebCodecs (the device's decoder, so no HEVC code is bundled or licensed) and
  converts it to JPEG as Safari's path does. `src/shared/heif.ts` reads the HEIF container with no
  dependency: the primary item as one HEVC image or a grid of tiles (iPhones use 512 x 512), each
  item's bytes from iloc (file or idat), and the hvcC, ispe, clap, irot and imir properties, with
  limits (1,024 tiles, 16,384 pixels a side); it builds the WebCodecs codec string from the hvcC.
  `src/client/lib/heic-webcodecs.ts` feeds each tile as a key frame, draws each decoded frame at its
  grid place straight onto a canvas at the JPEG's size (so a 48-megapixel photo never needs a
  48-megapixel canvas), then crops, turns and mirrors. If the browser has no VideoDecoder, says it
  cannot decode the profile, or a tile fails or never comes out, the original HEIC is uploaded as
  before; the packet's note now names Chrome and Edge too. Checked in Chromium by
  `test/fixtures/pdf-sources/heic-webcodecs-check.cjs`: this Chromium has no HEVC decoder, so ffmpeg
  decodes exactly the bytes our parser hands the stub decoder, and everything else is the real code;
  on four libheif HEICs (3 x 2 grids plain, turned and transposed, and one single image) and the
  64 x 48 clap fixture, ours matches libheif's decode at 40.9 to 48.1 dB PSNR at full size and 34.8
  to 35.8 dB scaled to 37%, and the wrong orientation scores 8.4 dB. Not yet checked on a device
  with a hardware HEVC decoder or with a real iPhone photo; colour profiles are not applied (an
  iPhone's Display P3 shows a little less saturated).
- Packet order (2026-11-25): the pay-app attachments panel lists the files ticked "In packet" under
  "Packet order"; drag a row (desktop) or use the up and down arrows (phone, keyboard) to put the
  backup in the order the GC asks for, and the download sends `?files=` in that order, so the
  index page and the pages follow it. Unticking drops a file; a newly ticked or uploaded file joins
  at the end; "Back to the usual order" restores backup, photos, other. The order is kept while the
  page is open, not saved (`packetIds`/`moveId` in `client/components/attachments.tsx`,
  `test/unit/packet-order.test.tsx`).

- Pay-when-paid terms (2026-11-25, every plan): a job's pay terms can count from the day the owner
  pays the GC for the work ("within 7 days after Contractor receives payment from Owner"), a third
  choice beside the application date and the period end (`projects.pay_terms_basis` "owner_paid").
  Each sent application then records the day the owner paid the GC, as the GC reports it
  (`pay_apps.owner_paid_on`, migration 0025; `PUT .../pay-apps/:id/owner-paid`, editors; null clears
  it; refused on a draft, on a job with other terms, in the future and before the period began). Until
  it is recorded the application has no due date: PayApps never guesses when the owner pays. Its money
  is reported apart ("waiting on the owner's payment": a tile note, a job-row note, a CSV column, a
  line in the weekly email), out of past due and the 30-day forecast, and after 30 days the next step
  and a new follow-up draft ask the GC whether the owner has paid for that period and on what date.
  Once recorded, the due date, past due, forecast, follow-up drafts and the QuickBooks invoice's due
  date count from it. Each date recorded or cleared is a history row. PayApps states no view on
  whether a pay-when-paid or pay-if-paid clause is enforceable. Rules in `src/shared/cash-report.ts`
  (`payDueOn`, `awaitingOwner`) and `src/shared/payments.ts` (`ownerPaidProblem`); panel
  `src/client/components/owner-payment.tsx`.
  Outer limit (2026-11-25, pay-when-paid part 2): many pay-when-paid clauses add "and in any event
  within 90 days". A pay-when-paid job takes that limit in days from the application date
  (`projects.pay_terms_outer_days`, migration 0026; 1 to 365, blank for none, set beside the terms on
  the job page and the new-job form, ignored under the other bases). Each application is then due on
  the earlier of the owner's payment plus the days and the application date plus the limit, and by
  the limit alone while the owner's payment is unrecorded, so it counts in past due and the 30-day
  forecast instead of waiting undated. Until it is past due, the next step and the "owner" draft still
  ask the GC whether the owner has paid (an earlier payment makes it due sooner) and name the outer
  date; once past due it is chased like any late application. The terms phrase in the cash report,
  drafts and job page reads "7 days after the owner pays the GC, and in any event within 90 days of
  the application date"; the pay-app panel and the QuickBooks due date use the same date
  (`payDueOn`, `dueByOuterLimit`); CSV gains the limit's column. PayApps still states no view on
  whether the clause is enforceable.
  Several applications at once (2026-11-25, pay-when-paid part 3): when the GC says one owner
  payment covered more than one period, the job page's "Owner's payment for several applications"
  panel lists the sent applications, ticks the ones still waiting (no date, money owed), and records
  one date on every ticked one (`PUT .../projects/:id/pay-apps/owner-paid` with `payAppIds` and
  `ownerPaidOn`, editors, up to 50). All or nothing: each application must pass the one-application
  rule, and the first refusal names its number. Each application whose date changed gets its own
  history row naming the others ("together with applications #1 and #3"); the same date again
  writes nothing. Clearing stays on the application's own page. `ownerPaidManyProblem` in
  `src/shared/payments.ts`, panel `OwnerPaymentsBulk` in `src/client/components/owner-payment.tsx`.

- Mark paid records the payment (2026-11-25, every plan): "Mark paid in full" asks for the date the
  money came in and the check number, and records the balance still owed as one payment
  (`POST .../mark-paid` with `receivedOn`, `reference`), which turns the application paid by the
  usual rule. The payment then shows on the pay-app page, goes to QuickBooks like any other (Crew and
  up) and dates the history ("now paid in full"). Left blank, it only marks the application paid, as
  before. An application already marked paid with no payment behind (part of) the money shows that
  amount (`unrecordedCents` on the pay app) and records it as one payment later
  (`POST .../payments/unrecorded`; the server works out the amount, never a balance closed short).
  Rules `unrecordedPaidCents` and `unrecordedPaymentProblem` in `src/shared/payments.ts`.

- Unconditional waiver for a check received short (2026-11-25, Crew and up for the forms): when a
  sent application has some money in and some still owed, and its conditional progress waiver went
  out, PayApps asks for the unconditional progress waiver for the money received so far, less the
  unconditional progress waivers already sent, without waiting for the whole application to be paid
  (GCs often hold the next check until it is in). The pay-app page preselects that kind and prefills
  the amount received, the cash report and the weekly email count it, and the wording says never to
  waive the balance still owed. Never a final waiver while money is owed; an unconditional final
  already sent, or one with no amount on record, settles it; Utah is still left out. When the rest
  comes in, the existing rule asks only for the later check's waiver. `partialPaymentWaiver` in
  `src/shared/waiver-followup.ts`.

- Getting started, part 3 (2026-11-25, every plan): a reminder for a company that signed up but never
  added a job ("Add your first job to PayApps"), once, from the Monday cron, 3 to 30 days after the
  company was created, while it has no real job (a sample job alone still counts as none): the ways in
  (a new job with its schedule of values from a spreadsheet, a mid-job start from the last
  continuation sheet, the sample job), linking the Projects page. Both reminders now carry a signed
  one-click stop for that member and company (`/unsubscribe?list=onboarding`, RFC 8058 headers to
  `POST /api/unsubscribe/onboarding`), signed over its own label so it cannot stop the weekly email,
  stored as a `stop:<userId>` row in `onboarding_emails` (no migration). Stopped owners are skipped,
  and a company whose owners all stopped is not claimed. `noJobEmailContent` in
  `src/shared/onboarding-email.ts`, `sendNoJobReminders` in `services/payapps/onboarding.ts`
  ([docs/EMAIL.md](docs/EMAIL.md)).

- Change order history (2026-11-25, every plan): "History" on each change order's row on the job page
  opens that change order's own history, newest first: entered, date sent, contract time, approved or
  rejected, files added or removed, with who and when (`GET .../projects/:id/change-orders/:coId/
  history`, any member; the job history's rows for that change order, so nothing new is written). A
  deleted change order answers 404; its rows stay in the job history. Handy when a GC disputes when a
  change order went out or who approved it. Its own CSV for the dispute file, oldest first
  (`.../history.csv`, "Download CSV" in the panel, named `change-order-<number>-history.csv`).

- GC project manager and change order emails (2026-11-25): each job takes the GC's project manager
  (name and email, `projects.gc_pm_name`/`gc_pm_email`, migration 0027) beside the billing contact,
  on the new-job form and the job page. Change order requests go to the PM, pay applications to the
  billing contact: the request PDF prints "Attn: <PM>" under the GC (never the billing contact), and
  each pending change order gets "Email" on its row, a draft to the PM from the change order as
  entered: a request to review and sign when no date sent is recorded, a follow-up counting the
  days since it was sent otherwise. The draft states the price (add or deduct), the contract-time
  sentence from the PDF and the contract sum before and after (approved change orders only), never
  claims an attachment, and is copied or opened in the contractor's own mail program; nothing is
  sent from PayApps. Pure drafting in `src/shared/change-order-email.ts`; the sample job has a
  sample PM at example.com.

- Change orders, last emailed (2026-11-25): copying or opening a pending change order's email draft
  records the day on its row ("last emailed 2026-11-20 (5 days ago)", `change_orders.last_emailed_on`,
  migration 0028) and a row in its history saying which draft and that sending is not recorded
  (`POST .../change-orders/:coId/emailed`, editors, pending only). A later follow-up names the last
  one ("and on my follow-up of 2026-11-18") when it came after the date sent and before today. After
  a request on a change order with no date sent, the draft offers "Record as sent today", so the next
  draft is a follow-up and the cash report ages it from the right day. Nothing treats an opened draft
  as proof of sending. `lastChase` and `lastEmailedText` in `src/shared/change-order-email.ts`. Copy
  then "Open in my email" (or a second copy) the same day writes no second history row for the
  same draft kind, so the dispute file does not read as two emails.
  In the cash report and the weekly email (2026-11-25, change orders part 6): a pending change
  order's next step names the last follow-up emailed from PayApps when it came after the date sent
  ("Last follow-up emailed from here on 2026-11-20 (5 days ago)"), so a contractor reading Monday's
  list knows whether the PM was already chased this week. With no date sent recorded and a request
  already drafted, it asks for the date sent instead, so the change order is aged from the right
  day. The cash page's pending table shows "last emailed" under the wait and the CSV's pending
  column adds it. `lastFollowUp` in `src/shared/cash-report.ts`; no migration.
- Weekly email at the member's own hour (2026-11-25, weekly email part 3): the Cash and retainage
  page picks the hour (0-23) beside the weekday, read in the member's IANA time zone; turning it on
  sends the browser's zone and 7:00, and a saved zone that differs from the device's gets a
  one-click "Use <zone> time". The cron runs hourly and sends from the chosen hour on the member's
  own weekday (a missed run still sends later that day); the 6-day guard and `last_sent_on` count
  local days. Rows from before keep Monday 13:00 UTC; the Monday getting-started reminders run only
  on the 13:00 UTC run. `hour` and `time_zone` on `cash_digest_subscriptions` (migration 0029);
  `localClock`, `digestDueDay` in `src/shared/cash-digest.ts`.
- Getting started, part 4 (2026-11-25, every plan): the reminders' stop as a switch in the app.
  Owners see "Email me a reminder about the next step" under the checklist on the Projects page
  (there is no account settings page; the checklist is where the reminders' steps live); off writes
  the same `stop:<userId>` row as the email's one-click link, on deletes it, so a stop pressed in an
  email can be undone. `GET/PUT /api/orgs/:orgId/getting-started/reminders`, `myReminderSetting`/
  `setMyReminders` in `services/payapps/onboarding.ts`; no migration (docs/EMAIL.md).
- Payments not yet in QuickBooks, on the cash report (2026-11-25, QuickBooks part 4): a card lists
  every payment on an invoice already in QuickBooks that is not there yet (a refused automatic send,
  or one never sent), oldest first across jobs, with Send to QuickBooks and Already in QuickBooks
  for editors through the pay application's own route and checks. Invoices in another company are
  flagged; the sample job is left out. `unsentPayments` in `services/quickbooks.ts`,
  `GET /api/orgs/:orgId/quickbooks/unsent-payments`; no migration (docs/QUICKBOOKS.md).
- Balance closed short as a QuickBooks credit memo (2026-11-25, cash report part 4): on the pay
  application's QuickBooks panel an editor sends the backcharge, dispute or write-off as a credit
  memo to the GC (`CR` + the invoice number's tail, dated the day closed, on the invoice's work
  item) applied to the invoice, once every payment is there and the open balance in QuickBooks is
  exactly the amount closed short (plus any certified-below-billed difference, as a second line).
  QuickBooks applying the credit itself is read back and used; applied to another invoice, the panel
  says to move it; a retry records an existing memo; "Already in QuickBooks" marks one entered by
  hand; reopening asks first. `src/shared/qbo-credit.ts`, `sendShortCredit`, migration 0032,
  `createCreditMemo`/`applyCreditMemo` in packages/qbo-sync (docs/QUICKBOOKS.md).

- An item per job in QuickBooks (2026-11-25, QuickBooks part 5): below the company's item on the
  QuickBooks page, admins give a job its own item (service work or a tenant improvement billed to
  another income account). Checked like the company's item, it wins over it at send time; made
  inactive, it stops that job's sends only, with a 409 naming the job. Tied to the QuickBooks
  company it was chosen in. `projects.qbo_item_*` (migration 0031), `setJobInvoiceItem` in
  `services/quickbooks.ts`, `PUT /api/orgs/:orgId/quickbooks/job-items/:projectId`
  (docs/QUICKBOOKS.md, "An item per job").

- Photos from a phone camera (2026-11-25, Attachments part 2, every plan): "Take a photo" under
  "Add files" on a pay application's attachments and on each change order's files. On a phone it
  opens the rear camera (`capture="environment"`) and asks for JPEG or PNG, so the shot also fits
  the one-PDF backup packet (not checked on a real phone yet; a phone that still sends HEIC gets the
  packet's usual "send separately" note). The
  picture is saved as a photo whatever the Kind list says, and renamed from the phone's "image.jpg"
  to its capture time, "Photo 2026-11-25 14.05.09.jpg" (`cameraPhotoName` in
  `src/shared/attachments.ts`). Same upload route and checks; no server change, no migration.

- Large photos shrunk before upload (2026-11-25, Attachments part 3, every plan): "Make large photos
  smaller before upload", on by default and remembered per browser, redraws a JPEG over 1 MB with
  its long side at 2560 pixels (quality 0.85; over 250 dpi across a letter page) and sends it only
  if that saves a fifth or more. A phone's 12-megapixel 2.5 to 5 MB photo typically lands under
  1 MB, so the free plan's 250 MB holds several times more photos, each sends faster from a job
  site, and a 48-megapixel photo over the 15 MB limit now goes up instead of being refused. The
  capture time is kept: DateTimeOriginal, OffsetTimeOriginal and DateTime are read from the
  original's EXIF and written into the smaller JPEG (`src/shared/photo-exif.ts`, no image library);
  the picture is drawn upright, so no orientation tag, and the camera, GPS and other EXIF are left
  out. HEIC and WebP being converted are drawn at the same size. PNGs (often screenshots or drawings)
  are never touched; untick the box to send photos at full size. Ships before storage use per plan
  is measured (the Next item's condition): it costs the contractor nothing they cannot turn off and
  stretches the free plan, so it did not need to wait. Checked in Chromium with a 4032 x 3024 JPEG
  (EXIF orientation 6, 7 MB of noise, the worst case for JPEG) written by Pillow: 1920 x 2560
  upright, 1.8 MB, and Pillow reads back the times with no GPS, model or orientation. Not checked on
  a real phone yet. `shrinkable`/`shrunkSize` in `src/shared/attachments.ts`, `client/lib/packet-photo.ts`;
  tests `src/shared/photo-exif.test.ts` (fixture `test/fixtures/exif-photo-pillow.jpg`) and
  `test/unit/packet-photo.test.ts`. No server change, no migration.

- Capture time kept on converted HEIC and WebP photos (2026-11-25, Attachments part 4, every
  plan): an iPhone photo attached from Safari is HEIC, and converting it to JPEG for the packet used
  to drop when it was taken, the one fact a job photo proves. The upload form now reads
  DateTimeOriginal, OffsetTimeOriginal and DateTime from the original and writes them into the JPEG,
  as the shrink step already did for JPEGs; the note says "with the time it was taken kept". The
  EXIF is found where each format keeps it, by hand with no image library: a HEIC's 'Exif' item via
  the meta box's iinf and iloc (ISO/IEC 23008-12 and 14496-12; extents in the file or in idat, 64-bit
  box sizes, iloc versions 0 to 2) and a WebP's RIFF "EXIF" chunk. Camera, GPS and the rest of the
  EXIF are still left out. Shipped without waiting for someone to ask (the Next item's condition):
  HEIC is the main way iPhone photos arrive, and losing their time silently is worse than the small
  parser. Checked in Chromium with a WebP written by Pillow (browser decoder, shrink on): the JPEG
  reads back 2026:11:24 16:42:30 -08:00. HEIC conversion itself still needs Safari, so the HEIC side
  is checked against a libheif-written file in unit tests only; not checked on a real iPhone yet.
  `photoCaptureTime`/`heifExif`/`webpExif` in `src/shared/photo-exif.ts`, `client/lib/packet-photo.ts`;
  tests `src/shared/photo-exif.test.ts` (fixtures `exif-photo-libheif.heic`, `exif-photo-pillow.webp`)
  and `test/unit/packet-photo.test.ts`. No server change, no migration.

- Mid-job start, unmatched rows placed by hand (2026-11-25, every plan): when the fill from the last
  continuation sheet lists rows with work that matched no line or more than one (a change-order row
  that added to an existing line, two rows that share a description), the fill report offers a line
  picker for each one. The row's work is added on top of what the chosen line shows; moving it or
  choosing "Not on a line" takes the same amount back off (never below $0.00), so figures typed by
  hand on other lines stay. A line pushed above its scheduled value is named under the pickers.
  Still nothing is saved until Save. `placeUnmatched` and `overScheduled` in
  `src/shared/sov-import/opening.ts`; no server change, no migration.

- Mid-job start, the summary sheet (2026-11-25, every plan): when the workbook of the last application has its
  summary page (G702, or the contractor's own "Application summary") on another tab, the fill reads it by line
  label, never by position: lines 4, 5a, 5b, 5, 6, 7 and 8, the application number and period end, the amount being
  the last dollar cell right of the label (never the rate before it or a column note). Line 6 and line 5a come from
  there, so stored materials no longer leave 5a blank; 5a is line 5 less 5b when only those are stated. A summary
  that disagrees with the continuation sheet (or with itself: 5a + 5b vs 5, 4 less 5 vs 6) still wins, with a check
  naming both figures; a summary for another application or period is not used at all (high check). Uncalculated
  cells are named, never read as $0.00. `findSummary` in `src/shared/sov-import/summary.ts`, attached by `pickSov`;
  no server change, no migration.

- Mid-job start, the summary page of a PDF (2026-11-25, every plan): a PDF of the last application (the G702
  page and the continuation sheet, printed or saved from Excel, a web tool or the free template) gives line 6,
  5a, 5b and the application number from its summary page, as the workbook's summary tab does. Each page is read
  line by line with a cell per phrase (split at leader dots and after each dollar figure), and on a printed page
  the amount is the first dollar figure right of the label, so the architect's "AMOUNT CERTIFIED" beside line 6
  and a "10" typed in the 5a blank are never taken. A summary page is kept out of the continuation sheet's table
  (its 5a and 5b lines used to join it and blur the columns). Two reader fixes found on the way: kerned letters
  Chromium draws as two runs ("RET" "AINAGE") are one word again, and G703 column letters printed in the label's
  cell ("A Item No.") no longer hide the item column. The free template's combined "Application no. / period
  to" label is read in workbooks too. `summaryPages` in `src/shared/sov-import/pdf.ts`; fixture
  `test/fixtures/g702-g703-chrome.pdf`; no server change, no migration.

- A QuickBooks class and location per job (2026-11-26, QuickBooks part 7, Crew plan and up with
  QuickBooks): for companies on QuickBooks Plus or Advanced that run their profit and loss by class
  or location, the QuickBooks page gives each job a class and a location, read live from the
  company with its own word for locations ("Division", "Property"). Invoices carry the class on
  every line or on the invoice, as the company tracks it, and the location on the invoice; the
  credit memo for a balance closed short does the same. A choice made inactive stops that job's
  send with a 409; a kind the company stopped tracking is left off; another QuickBooks company
  ignores it. `getTrackingPrefs`, `listClasses`/`getClass` and `listLocations`/`getLocation` in
  `packages/qbo-sync`; `quickbooksTracking`/`setJobTracking`/`sendTracking` in
  `services/quickbooks.ts`; `projects.qbo_class_*`/`qbo_location_*` (migration 0052);
  `GET`/`PUT /api/orgs/:orgId/quickbooks/tracking[/:projectId]` (docs/QUICKBOOKS.md, "Class and
  location per job"). The transaction-level class is still to check in a sandbox company.

- An item per schedule-of-values line in QuickBooks (2026-11-25, QuickBooks part 6): "Lines" on
  each job of the QuickBooks page gives any line its own item (equipment, labor and a design fee on
  one job to different income accounts). Order at send time: line, job, company, default; each item
  used is read again, and an inactive one stops only invoices that bill that line, with a 409 naming
  it. The pay application's preview names a line's item when it differs. `sov_lines.qbo_item_*`
  (migration 0033), `setLineInvoiceItem`/`listLineItems` in `services/quickbooks.ts`,
  `PUT /api/orgs/:orgId/quickbooks/job-items/:projectId/lines/:sovLineId`
  (docs/QUICKBOOKS.md, "An item per line").

- Every standard non-image PDF filter (2026-11-25, Backup packets part 3 and SOV import from a PDF,
  every plan): the PDF reader decoded only FlateDecode, so a file whose streams use the other filters
  in ISO 32000-1 section 7.4 lost its text in the SOV import and opening-balance fill (no runs read),
  and one with LZW-compressed object or cross-reference streams was refused as "damaged: its page
  list could not be found" by the packet. `src/shared/pdf/filters.ts` now has ASCIIHexDecode,
  ASCII85Decode (with or without the PostScript "<~" frame), LZWDecode (9-12 bit codes, table reset,
  /EarlyChange 0 or 1) and RunLengthDecode, and the TIFF predictor 2 (1, 2, 4, 8 and 16 bits) beside
  the PNG ones, in any chain and under the abbreviated names; each stops at the same 64 MB budget as
  inflate, so a small hostile stream cannot exhaust memory. Image-only filters (DCT, JPX, JBIG2,
  CCITT) are still not decoded, on purpose: nothing reads image samples and pages are copied with
  their images as they are. Checked on five files built by a separate Python encoder (base64.a85encode,
  an LZW and a RunLength encoder; LZW object and xref streams with the TIFF predictor): poppler reads
  all five; before the change our reader read no text from four and refused the fifth; after it, all
  five read without the recovery scan, give the same 93 text runs, and their packet pages rendered by
  poppler differ from the originals only in the five rows of the page stamp. Unit tests use the
  specification's own LZW example and fail on the old reader.
- Restricted PDFs (2026-11-25, Backup packets part 2 and SOV import from a PDF part 2, every plan): a
  PDF that opens without a password but carries an owner password restricting changes, copying or
  printing (bank statements, insurance certificates, supplier invoices and LibreOffice or Acrobat
  "restrict editing" exports) now goes into the backup packet page for page and feeds the PDF SOV
  import and the opening-balance fill, instead of "send it separately". The Standard security handler
  in `src/shared/pdf/crypt.ts`: revisions 2-4 (RC4 40 to 128 bit, AES-128 with crypt filters) and 5-6
  (AES-256), MD5, RC4 and AES decryption in plain TypeScript, SHA-2 and the revision 6 hash through
  Web Crypto, so it runs in the browser and the Worker with no dependency. Objects decrypt as the
  reader reads them (cross-reference streams, the encryption dictionary and, under
  /EncryptMetadata false, the XMP metadata left alone; /Identity crypt filters dropped), the copy is
  written unencrypted, and a damaged cross-reference is rebuilt before the key is worked out. A PDF
  that needs a password to open is still refused ("needs a password to open"; PayApps never asks for
  or tries one), as is a certificate or plug-in handler. The permission flags are not enforced, as
  pdf.js, poppler and qpdf do not enforce them for reading: the pages are the contractor's own
  backup, copied unchanged. Checked on files encrypted by pypdf (all five methods) and a LibreOffice
  export with restricted permissions: text identical to the originals, and packets rendered by
  poppler identical pixel for pixel to packets of the unencrypted files.
- Ruled tables (2026-11-25, SOV import from a PDF part 2, every plan): a schedule of values printed with
  every cell bordered is now read by its borders. `src/shared/pdf/text.ts` keeps the straight rules a
  page paints (a stroked line, as LibreOffice draws a border, or a thin filled rectangle, as Chromium
  does; white paint, backgrounds and curves left out) and honours rectangular clip paths, dropping the
  glyphs a viewer hides (a spreadsheet prints a cut-off cell's whole text and clips it at the border).
  `sov-import/pdf.ts` takes the vertical rules that cross at least 60% of the data lines as the column
  edges, puts each word in the cell its middle falls in, and never joins two runs across a border. A
  table ruled only in part (two amounts of one line between the same two rules, or an amount across a
  rule, on more than 10% of lines) falls back to the text-position columns, as does an unruled one.
  The note says "columns from its cell borders". Before this, a dense bordered sheet whose description
  was cut off at its border failed outright ("Scope 1 framing and (page 1, line 5) is not a dollar
  amount ("dry1,037,311.50")"): checked on a LibreOffice sheet and two Chromium layouts (3 of 4 failed
  before, 4 of 4 read now); the Chrome bid breakdown fixture, which is bordered too, reads the same
  48 lines either way.
- Rows from horizontal rules (2026-11-25, SOV import from a PDF part 3, every plan): a sheet with a
  rule under each row and its cells top-aligned (many estimating exports and "clean" spreadsheet
  styles) wraps a long description onto a second line a full line below the first, as far as the next
  item sits, so the line-spacing reader made the wrapped part a row of its own and the import dropped
  it: item 2 of the new fixture read "Temporary power , lighting and distribution for the duration of",
  with "the project, including removal at closeout" lost and no warning. `sov-import/pdf.ts` now takes
  the horizontal rules that run across at least 80% of the data lines' width (joined end to end, as
  Chromium paints them a cell at a time; an underline under an amount is not one) and, when they
  divide at least 60% of neighbouring data lines, makes the lines between two rules one row. A band
  that still holds two data lines (a rule left out), and the title and footer outside the ruled
  stretch, are split by spacing as before; rules only under the header and the last line leave the
  spacing reader in charge. The note says "rows from the rules between them" (or "rows and columns
  from its cell borders" for a fully bordered sheet). A comma kerned under the word before it is part
  of that word ("power, lighting"). Fixture `sov-hrules-chrome.pdf` (30 lines, 3 with wrapped
  descriptions); every earlier PDF fixture reads the same lines as before.
- Searchable scans (2026-11-26, SOV import from a PDF part 3, every plan): a schedule of values
  scanned to a "searchable PDF" (the OCR setting on most office scanners, Adobe Scan, Microsoft Lens)
  carries an invisible text layer over the page picture, which the reader already read, but the
  import failed on it: a sheet lies a little tilted on the glass, so a line's words climb or fall
  across the page (0.4 degrees moves the amount at the right edge 3.7 points off its item number,
  past the 3 points that still count as one line) and the header and amounts came apart ("Could not
  find the table header"). `src/shared/pdf/text.ts` now counts text drawn invisibly (rendering modes 3
  and 7); when most of a file's text is, `sov-import/pdf.ts` treats it as a scan: it measures each
  page's tilt from the slope between neighbouring words on a line (weighted median; steeper than about
  5 degrees is a slant, not a tilt) and levels the page, and drops the table borders OCR reads as
  characters ("|", "[", a lone ")"). For every PDF, a count inside a description that arrives as a word
  of its own ("scope item 1 (branch circuits)") stays in the description instead of making a column
  of figures, and a table's header words a little further apart than a space ("Cost" "Code") stay one
  phrase; a header repeated on page 2 with a smudge read beside it ("Seyi Bid Amount") is left out like
  an exact repeat. The note says the lines came from the scan's OCR and to check every amount and
  description against the paper; a scan that still fails says to rescan straight at 300 dpi or
  choose the spreadsheet; a scan with no text layer says to save it as a searchable PDF. Still read in
  the browser, nothing uploaded, no dependency. Checked on the Chrome bid breakdown rasterised, tilted
  and read by Tesseract 5.3.4 (`test/fixtures/pdf-sources/scan-fixtures.sh`): at 0.4 degrees and 200
  dpi and at -1.5 degrees and 300 dpi both failed before and now read all 48 lines and the
  $1,120,223.00 total, matching the sheet's own total; also checked by hand at 0 and -0.8 degrees
  (300 dpi, read) and at 2.5 degrees, or 1.5 degrees at 150 dpi, where Tesseract's own text is too
  garbled (fails with the rescan message). Printed PDFs are not levelled or cleaned (a sparse summary
  page could pair words across lines into a false tilt), and every earlier fixture reads as before.
  OCR misreads stay misreads: in both fixtures "Temporary power" comes back as noise and an item
  number can lose a space ("26 1500"); the sheet-total check and the review screen are the guard.
- Misread pointer for scans (2026-11-26, SOV import from a PDF part 4, first half, every plan): a
  scan's OCR can read one digit as a look-alike (an 8 as a 3, a 6 as a 5) and the figure still reads
  as a dollar amount, so the only sign was "the lines add up to $X, the sheet says $Y" with no line to
  look at. When a scanned schedule of values does not add up to its own totals row,
  `src/shared/sov-import/misread.ts` tries every line's amount, and the totals row's, with one digit
  swapped for a look-alike (our own table of glyph look-alikes, not a measured confusion matrix), and
  a second "high" check names the one to three figures whose swap makes the lines add up: "The scan
  probably misread one figure: 2 Drywall hang and tape (page 1, line 3) reads $8,500.00; $3,500.00 if
  an 8 there is a 3 on the paper". On a mid-job start from a scanned continuation sheet, a row whose
  D + E + F is not G names the cell (or cells) one look-alike would put right, inside the existing
  "columns disagree" check. Nothing is corrected: the figure stays as read and the contractor checks
  the paper. More than three suspects (a round gap that many lines could explain) names none.
  Printed PDFs and spreadsheets are unchanged (a printed figure is not a misread). Tests:
  `misread.test.ts`, and a hand-built scan in `scan.test.ts`. Not checked against a real Tesseract
  misread of an amount (neither scan fixture misreads one).
- Misread pointer, the H and % columns (2026-11-26, SOV import from a PDF part 4, second half, every
  plan): on a continuation sheet D + E + F = G alone often leaves two suspects (E read wrong, or G),
  and a misread scheduled value (C) was never seen per row at all. The balance to finish (H, C - G)
  and the % (G / C) columns are now read into each row's billing (`balanceCents`, `percent` as
  printed, with its precision), leniently: a blank or text cell is left out, never an import error,
  and neither is ever imported. `misreadsInRow` keeps only a swap after which every relation the row
  has holds (D + E + F = G, C - G = H, G / C within one unit of the printed %'s last digit, a bare
  "0.45" also read as a fraction), so in the tests E vs G, G vs E and a C that the sum cannot see
  each pin to one cell. The mid-job start's "columns disagree" check now also names a row whose
  C - G is not its H ("C - G = $15,125.50, H = $10,125.50"), on every sheet, since H = C - G is the
  form's own formula; a sheet that leaves H blank raises nothing. On a scanned sheet's totals
  pointer, a line whose own row agrees with its C as read (or would disagree with the swapped C) is
  dropped from the suspects: two equal lines either of which could explain the total are told apart
  by their H. Tests: `misread-columns.test.ts`. Still not checked against a real Tesseract misread.

- Scans with no text layer, read by OCR in the browser (2026-11-26, SOV import from a PDF part 4,
  every plan): a schedule of values scanned with the scanner's OCR off is pictures only, and the import
  stopped with "save it as a searchable PDF". It now reads it. `src/shared/pdf/text.ts` keeps each page's
  pictures (image XObjects, by reference) and where they land on the page; `src/shared/pdf/images.ts`
  turns the largest into a file an OCR engine reads: the scanner's JPEG as it is (DCTDecode), a
  black-and-white CCITT G3/G4 page (CCITTFaxDecode, the usual office black-and-white scan) wrapped in a
  one-strip TIFF, and Flate/LZW/raw samples (grey, RGB, CMYK, indexed; 1 to 16 bits) written as a PNM.
  JPEG 2000 and JBIG2 pictures are named and refused ("the picture is JBIG2"), and pictures over 60
  million pixels are left out. `src/shared/sov-import/ocr.ts` sends each page (up to 10) to the engine
  the caller passes and lays the words it returns on the page along their line's baseline, through the
  picture's placement, as the text runs a searchable scan's layer gives (each word ending in a space,
  as Tesseract's own layer does), so the page is levelled, cleaned and read exactly as a searchable
  scan is, misread pointer included. One OCR fix is made, and said: an amount read "9.200.00" (the
  thousands comma read as a full stop, which no locale writes) is read as 9,200.00 with a note to check
  it. The engine in the app is Tesseract 5 in WebAssembly (tesseract.js 7.0.0, Apache-2.0, with the
  English `4.0.0_best_int` model from @tesseract.js-data/eng 1.0.0, MIT), loaded only when such a scan
  is chosen and served by the app itself under `/ocr/` (`vite.config.ts` emits the worker, the three
  LSTM-only builds and the model into the build and serves them in `vite dev`), so the file still
  never leaves the browser and no CDN is fetched: about 3.9 MB of engine and 2.9 MB of model on the
  first scan. Page segmentation is set to automatic (3): tesseract.js's default, one block (6), ran
  the ruled table's rows into each other. The import and the opening-balance screens show "Reading the
  scan's text, page 1 of 2". Checked: `test/fixtures/sov-scan-pictures-jpeg.pdf` (the 300 dpi, -1.5
  degree grey scan with its text layer left out) and `sov-scan-pictures-g4.pdf` (the same sheet as a
  black-and-white G4 scan) both import all 48 lines and the sheet's own $1,120,223.00 total, in Node
  (`ocr.test.ts`, the same engine and model) and in Chromium through `vite dev` (8.5 s for the first,
  engine load included, 5 s for the second; every request to the app's own origin). OCR misreads
  remain: the grey scan's first cost code comes back "011000", and on the G4 scan the cost codes read
  too unevenly to make a column, so its lines are numbered in order. The worker (server) never runs
  OCR; it passes no engine and keeps the old message. Pages past the tenth are not read. Scans on
  their side: next entry.
- Scans on their side or upside down, read by OCR (2026-11-26, SOV import from a PDF part 5, every
  plan): a sheet fed into the scanner sideways or upside down, or a landscape picture placed turned
  on a portrait page, read nothing or garbage. Tesseract 5 reads text running down a picture (a
  quarter turn clockwise) by itself but returns its lines as running down, and not text running up
  or upside down (checked on the fixture's page: 93 mean confidence upright and turned clockwise,
  50 turned anticlockwise or upside down). Now `runsFromOcr` reads each line in the direction its
  baseline runs and maps the words through the picture's placement whichever way it is turned; the
  way most of the page's characters then run as displayed decides how the page is turned to read
  left to right, as a person turns the paper (a lone sideways word, a stamp, is still left out). A
  read whose words are mostly unsure (under 60% of characters at Tesseract confidence 60 or more)
  is read again half turned (`upsideDown`, tesseract.js's `rotateRadians: Math.PI`, the same size so
  the boxes map straight back) and the surer read kept, which makes text running up or upside down
  into the two ways Tesseract reads: one extra read, about 3 s, only on such a page. The import says
  "Page 1 of the scan lies on its side or upside down, so it was read turned the right way up." A
  picture stored on its side but placed upright says nothing, since the page looks right.
  Tesseract's own orientation check (OSD) was not used: it needs the legacy engine and its
  `osd.traineddata`, which the LSTM-only build the app serves does not have. Checked: the new
  `test/fixtures/sov-scan-pictures-sideways.pdf` (the G4 sheet, page 1 turned clockwise and shown
  on its side, page 2 turned anticlockwise and placed upright) imports all 48 lines and
  $1,120,223.00 through the real engine in Node (`ocr.test.ts`, 6.5 s, three reads); the upright
  fixtures read as before, with no second read. Not checked in a browser this run (the client
  passes the same option to the same tesseract.js build).
- Notary block (2026-11-25, every plan): some GCs and owners, and some public jobs, want the pay
  application signed before a notary. A job's "Notary block on the application PDF" switch (job page,
  or `notaryBlock` on the new-job and job PATCH API; `projects.notary_block`, migration 0035; recorded in
  the job history) prints a generic jurat under the signatures on the summary page: state and county,
  "subscribed and sworn to (or affirmed) before me on (date) by (name of the contractor's signer)",
  notary signature and commission expiry, and a seal box. Our own words, no state's statutory form; a
  line says a notary whose state prescribes its own certificate wording may attach that instead. With
  the block on, the summary rows and gaps tighten so it fits on page 1 above the footer even with the
  own-rate note (`test/unit/notary-block.test.ts` checks every baseline and box against the footer);
  with it off, page 1 is unchanged apart from the own-rate note, moved 3 pt down off line 9's rule
  (it touched before).

- Mid-job start, retainage released per line before the move (2026-11-25, Mid-job start part 3, every
  plan): a job moved here after some retainage was already paid out (a finished line released in
  full, say) records that release on each line of the opening balance ("Some retainage was already
  released on certain lines" shows the column). It counts as released before the first application
  here, so column I and line 5 start from what is still held, and billing the rest of a job here
  gives the same applications as billing every one here (tested). Before, the only way was to enter
  it as released on the first application here, which printed it as this period's release. The
  `opening_retainage_differs` check subtracts it and now points to the per-line field; a release
  above what the line held is flagged as on any application; none is accepted on a line with no work
  (400). `sov_lines.opening_released_cents` (migration 0034), `releasedCents` on `PUT
  .../projects/:id/opening`. Filling it from the last continuation sheet's retainage column done
  2026-12-01 (opening-release-fill): "Fill from your last continuation sheet" now compares each
  matched row with work and nothing stored against the job's rate (the line's own rate when it has
  one) and fills the gap as released before the move, opening the column; a finished line held at
  $0.00 shows its whole retainage as released. The sheet shows what is held, not why it is lower, so
  when every row with work holds one same lower rate (two rows or more) it is read as a rate
  difference: nothing is filled per line and the note says the old line 5a is carried as a whole
  (`openingCarry`). Rows with stored materials are not compared (the column covers them too). The
  contractor sees each line's held and due figures in the fill report and saves by hand
  (`releasedBeforeMove` in `src/shared/sov-import/opening.ts`; tests in `opening.test.ts` and
  `test/unit/opening-balance.test.tsx`). Not done: a summary-sheet-only fill (no per-row column)
  still leaves releases to the proportional carry.

- Lien waivers: Missouri (2026-11-25, Crew and up). Mo. Rev. Stat. § 429.016.27, read on the Missouri
  Revisor's site (snapshot `packages/lien-waivers/sources/mo-429-016.txt`), prescribes one form: an
  unconditional final waiver, valid on residential real property only "if it is on a form that is
  substantially as follows" (new residential construction, homes of four units or fewer,
  condominiums, townhouses; not a remodel of an owner-occupied home, which § 429.013 covers, and not
  commercial work). So Missouri left the list of statutory-form states: a Missouri job gets the
  general forms, with notes naming § 429.016, and the residential form is offered beside the general
  unconditional final one ("Which form", with when it applies). PayApps never picks it from the job,
  since it does not know the property type. The waiver keeps the chosen form's id (`formId` on
  `POST .../waivers`, checked against the state and kind); `alternativeForms`, `allForms` and
  `formById` in `packages/lien-waivers`. The property-type field that preselects it landed 2026-11-30
  ("Property type on the job", above).

- Lien waivers: Wyoming (2026-11-25, Crew and up). Wyo. Stat. § 29-10-101(b), read in the Wyoming
  Legislature's Title 29 PDF (snapshot `packages/lien-waivers/sources/wy-29-10-101.txt`), gives one
  "LIEN WAIVER" form, which a Wyoming waiver "shall" substantially follow. It acknowledges the
  payment received, so it prints for both unconditional kinds; the conditional kinds are tracked
  with the reason, as in Florida. Its retainage blank is prefilled from the application's total
  retainage (`retainageHeldCents`); "has not been paid the sum of" (`unpaidCents`) is the user's to
  enter. It ends in a notary acknowledgment left blank for the notary. The preliminary notice of
  right to lien (§ 29-10-101(a)) followed the same day (next entry).
- Preliminary notice of right to lien: Wyoming (2026-11-25, Crew and up, with lien waivers). The job
  page's "Preliminary notice of right to lien" panel prints Wyo. Stat. § 29-10-101(a)'s "NOTICE TO
  OWNER", which "shall be sent to the record owner of the property", word for word from the
  snapshot already in `packages/lien-waivers/sources/wy-29-10-101.txt` (the whole of subsection (a)
  is checked against it in `test/notices.test.ts`, headings included). Prefilled from the job (name,
  location) and the company name; the user adds the address and phone, the work, and the legal
  description (left blank, it prints a rule to fill by hand). The notice says "A form of lien waiver
  is attached", so § 29-10-101(b)'s waiver prints blank on page 2. The panel names the job's owner
  as entered and says to check the county record. Nothing is saved (POST
  `/projects/:id/notices/notice.pdf` returns the PDF; viewers may print), no migration. PayApps
  states no deadline: the deadline is in § 29-2-112, which is not in the snapshot and was not
  reachable from this session (wyoleg.gov answered 403 to the proxy), so the notes quote the form's
  own "within the time periods specified in W.S. 29-2-112" and send the reader there or to counsel.
  `noticeForms`/`noticeById`/`renderNotice` in `packages/lien-waivers/src/notices.ts` (a state with
  no encoded notice gets none), `noticePdf` beside `waiverPdf`, `services/payapps/notices.ts`,
  `client/components/lien-notices.tsx`. Also fixed: `wrapText` turned a line break in a multiline
  value into "?" (it now starts a new line on every PDF). Not done: § 29-2-112's deadline from the
  first work date, a record of when a notice was sent, and other states' notices (California's
  preliminary notice once leginfo is reachable).

- Fix (2026-11-25): editing a job no longer resets its retainage. `updateProjectSchema` was
  `projectSchema.partial()`, and zod 4 fills a `.default()` even under `.partial()`, so turning on
  the notary block, setting pay terms, editing the GC billing contact or closing the job set both
  retainage rates back to 10%, and changing the work rate reset the stored-materials rate. The
  patch schema is now built from the fields without defaults (`test/worker/project-patch.test.ts`).

- Lien waivers: California (2026-11-25, Crew and up, the largest market). The four forms of Cal.
  Civ. Code §§ 8132 (conditional progress), 8134 (unconditional progress), 8136 (conditional final)
  and 8138 (unconditional final), word for word. leginfo.legislature.ca.gov still answers 403 to the
  cloud proxy, but the Legislative Counsel's official bulk download
  (`downloads.leginfo.legislature.ca.gov/pubinfo_2025.zip`, 1.2 GB) does: its central directory, the
  `LAW_SECTION_TBL` table and the ten section files of Article 3 (§§ 8120-8138) were read by HTTP
  range request, about 7 MB in all (snapshot `packages/lien-waivers/sources/ca-8132-8138.txt`). Each
  section is as added in 2010 (SB 189), operative 1 Jul 2012, with no later amendment listed. The
  forms keep the statute's headings (Identifying Information, Conditional/Unconditional Waiver and
  Release, Exceptions, Signature) and blanks; the job, GC, owner, through date, check and amount
  prefill from the pay app as for the other states. § 8132's item (3), earlier conditional waivers
  not yet paid, is two optional blanks the user fills (dates, amounts); the final forms' "Disputed
  claims for extras in the amount of" is an optional amount. Notices print bold at the page's
  largest size, as §§ 8134 and 8138 require for the "Notice to Claimant". Notes quote § 8124 (a
  waiver releases the owner, lender or surety only if in substantially the statutory form and signed;
  a conditional one also needs evidence of payment). `src/ca.ts`, `test/ca.test.ts`, a California
  case in `test/whole-form.test.ts`; four one-phrase edits (e.g. "rescission, abandonment, or
  breach" to "rescission or breach", "does not affect the following" to "any of the following") each
  failed 2-5 tests. Georgia replaces California as the "tracked, never printed" case in
  `test/worker/waivers.test.ts`.
- Lien waivers: California part 2 (2026-11-25). § 8132's exception (3), "progress payments for
  which the claimant has previously given a conditional waiver and release but has not received
  payment", now prefills: every earlier application on the job that still owes money and whose
  conditional progress waiver was marked sent gives one entry, oldest first, dated by the waiver's
  signature date (else the day it was sent) and valued at what is still owed on that application
  today (expected less payments recorded, so a partial check shrinks it and a paid application
  drops off). Draft waivers, the current application, later ones and another state's waivers do not
  count. The user can still edit both blanks before saving. `priorUnpaidConditional` in
  `src/worker/services/payapps/waivers.ts`; a worker test bills three applications and walks the
  draft, partial-payment and paid cases through to the printed form.

- Preliminary notice: California (2026-11-25, Crew and up, with lien waivers). The job page's
  "Preliminary notice of right to lien" panel now prints California's preliminary notice for private
  works (Cal. Civ. Code §§ 8102, 8200-8216), the notice a sub or supplier gives the owner, the direct
  contractor and the construction lender before it can record a lien, give a stop payment notice or
  claim on a payment bond (§ 8200). California sets the contents, not a form: each § 8102/§ 8202 item
  under its statutory phrase, then § 8202(a)(3)'s "NOTICE TO PROPERTY OWNER" word for word in bold.
  Prefilled from the job: the owner, the GC and its address (as direct contractor and as the party the
  work is for), the site and its address, the company, and the estimate of the total price (contract
  sum plus approved change orders; pending ones left out). The user adds the relationship to the
  parties, the work, and optionally the lender, the demand and unpaid laborers (left off the notice when
  blank). The notes quote the 20-day rule (§ 8204) without computing a date, and say how to serve it
  and prove it (§§ 8106, 8110, 8118). Text from the Legislative Counsel's bulk download (snapshot
  `packages/lien-waivers/sources/ca-8102-8216.txt`). Footer prints "§§" as "Secs.". Not done: a record
  of when and how each notice was sent, the § 8118 proof of notice declaration, the first-furnished date
  and its 20-day reminder, the public works notice (§ 9300 ff.), and keeping the boldface statement on one
  page (done 2026-12-01, notice-block-one-page).

- Preliminary notice: California, part 2 (2026-11-25, Crew and up). Under the notice on the job page
  ("Notices given (California)"): enter the day the company first furnished work and PayApps shows
  the last day to give the notice, 20 calendar days later (Cal. Civ. Code § 8204(a); not moved for a
  weekend or holiday). Record each notice given, one per person (§ 8200(a): owner, direct contractor,
  lender): who and their address, how (personal delivery; registered, certified or express mail;
  overnight carrier; left and mailed under Code Civ. Proc. § 415.20, per §§ 8106, 8110), the day,
  where, and the tracking number. Each record shows when the notice is complete (§ 8116; five days
  after mailing for § 415.20) and whether it was on time; a late one says the first day of work it
  still covers (20 days before service, § 8204(a)). Each prints a § 8118 proof of notice declaration
  PDF: the three § 8118(a) items and, for a mailed notice, § 8118(b)'s receipt and tracking documents
  word for word as a checklist, with a declarant line. The cash page and the weekly email remind
  ("due in 5 days, by ...", then "was due ...") until the owner and the direct contractor each have a
  notice recorded, or the date is cleared; the lender never holds it open, since it is owed only "if
  any". Pure rules and the declaration in `packages/lien-waivers/src/ca-proof.ts`
  (`test/ca-proof.test.ts` checks them against the snapshot); records in `lien_notice_sends`
  (migration 0036); worker test `test/worker/ca-notice-log.test.ts`. Not done: the declaration's
  "under penalty of perjury" sentence (Code Civ. Proc. § 2015.5 is not in the snapshot and the
  Legislative Counsel's hosts answered 403 this run; the UI and the PDF say to add it), records in the
  job history, and attaching the scanned receipt to the record.

- Preliminary notice: California, part 3 (2026-11-26, Crew and up). The job history now records
  the notices: setting or clearing the day first furnished (a save that changes nothing writes
  nothing), each notice recorded as given (to whom, how, the day, the tracking number) and each record
  deleted, under "Preliminary notice" in the job history CSV. Each record keeps its own files
  ("Attach receipt" on the record): the post office's or carrier's receipt for the mailing, the return
  receipt, tracking record or returned envelope (the documents § 8118(b) says go with a mailed
  notice's proof of notice declaration) and the signed declaration; up to 10 per record, the same
  types, 15 MB file size and company storage limit as pay-app and change-order files, served as
  downloads with nosniff. Files added and removed are in the history; deleting the record deletes its
  files' objects first (keys under `orgs/{orgId}/projects/{projectId}/notices/{sendId}/`, so
  deleting the job clears them too). A company that drops below Crew still lists and downloads the
  proof it kept. Rows in `lien_notice_files` (migration 0042); service
  `services/payapps/notice-files.ts`; worker test `test/worker/ca-notice-files.test.ts`. Not done:
  listing the attached receipts on the § 8118 proof PDF (done 2026-12-01, ca-proof-receipts-listed),
  and the § 2015.5 perjury sentence.

- Lien deadline per job (2026-11-27, every plan; job-lien-deadlines). The job page's "Lien deadline"
  panel takes the property's state, whether the job is residential (where the state has a shorter
  clock for a home), the day this company last furnished labor or materials and, for California and
  Arizona, the project's completion and a recorded notice of completion (`projects.lien_state`,
  `lien_residential`, `last_furnished_on`, `work_completed_on`, `notice_of_completion_on`, migration
  0086, saved through the job's PATCH and listed in the job history). It shows the last day to record
  or file the lien in ten states (AZ § 33-993, CA § 8414, CO § 38-22-109, FL § 713.08(5), GA
  § 44-14-361.1, NC § 44A-12(b), NY Lien Law § 10, OH § 1311.06(B), TX § 53.052, WA § 60.04.091),
  rules ported from the free mechanics-lien-deadline-calculator, whose timing was checked against the
  statute text on 2026-11-25. Always the safe side: with no last-furnished date it counts from the
  start of the latest application that bills work (the last day of work is on or after it) and says
  so; a completion-based state with no completion date counts from last furnishing; a weekend date
  moves back to the Friday. The cash page, its CSV ("Lien deadline" column) and the weekly email name
  it on a job that still owes money (retainage included) within 45 days of the date and up to 30
  after, once the date rests on an entered last day or the work is complete (an active job's
  estimate moves every month, so it would only nag). Why: a sub's unpaid balance is only as safe as
  its lien rights, and SubLien sells this tracking from $199/mo (bets.md). Rules in
  `src/shared/lien-deadline.ts`; tests `src/shared/lien-deadline.test.ts` (every state's date by
  hand), `test/worker/lien-deadline.test.ts`, `test/unit/lien-deadline-panel.test.tsx`. Also fixed:
  the cash CSV's Total row was one column short since "Pay terms count from" was added, so its past
  due total sat under that header. Not done: holidays, public jobs (bond claims), states beyond the
  ten (six more done 2026-11-27, below), the notice of intent dates (Colorado) as their own reminder,
  and a lien recorded on the job.

- Lien deadline, six more states (2026-11-27, every plan; lien-deadline-more-states): Michigan (MCL
  570.1111(1), 90 days after last furnishing), Minnesota (§ 514.08 subd. 1, 120 days, statement
  filed and served), Nevada (NRS 108.226(1), 90 days after the latest of completion and last
  furnishing, 40 after a notice of completion), Oregon (ORS 87.035(1), 75 days after last furnishing
  or completion, whichever is earlier), Utah (§ 38-1a-502(1), 180 days after final completion, 90
  after a notice of completion) and Virginia (§ 43-4, 90 days from the end of the month of last
  furnishing, never later than 90 after completion). Each read whole on the legislature's own site
  that day. A new rule type `earlier_of_completion` (Oregon, Virginia) uses an entered completion
  date even when it is before the sub's last day, and without one counts completion's days from the
  last day (the earliest completion can be). `lienDateFields()` decides which completion dates the
  panel asks for (Virginia and Oregon have no notice of completion). Missouri read and left out:
  § 429.080 counts six months from when the indebtedness accrued, a date PayApps does not hold.
  Tests: every new state's date worked by hand in `src/shared/lien-deadline.test.ts`; the panel's
  fields in `test/unit/lien-deadline-panel.test.tsx`. Still not done: holidays, the other states
  (Illinois and Pennsylvania's statute hosts did not answer from the session), and the free
  calculator, which still has ten.

  Free front door caught up 2026-11-28 (lien-calculator-sixteen-states): the six are in
  `ventures/mechanics-lien-deadline-calculator/calc.mjs` with the same rules, so the parity test now
  holds all sixteen states equal on its grid (it asserts at least sixteen shared).

  Nine more states 2026-11-28 (lien-deadline-nine-states), in this app and the free calculator
  together: Delaware (25 Del. C. § 2711(b), subs 120 days after last labor or delivery), Idaho
  (§ 45-507(2), 90 days), Kansas (K.S.A. 60-1103(a)(1), subs 3 months; 4 for a contractor with the
  owner, 60-1102(a)), Maryland (Real Prop. § 9-105(a), petition in circuit court 180 days, with the
  sub's 120-day notice of intention, § 9-104(a), in the notes), Montana (MCA 71-3-535(1), 90 days,
  or after a notice of completion, noted), Nebraska (§ 52-137(1), 120 days), North Dakota
  (35-27-13, 90 days), South Carolina (§ 29-5-90, serve and file in 90 days) and South Dakota
  (44-9-15, 120 days). Each section read on the state's own code site that day; excerpts and URLs
  in `ventures/mechanics-lien-deadline-calculator/sources/2026-11-28-nine-states.md`. All are
  "days/months after last furnishing", so the panel asks no completion date for them. Iowa read and
  left out (§ 572.9's two years and ninety days; what a late lien reaches is in sections not read).
  Not reachable from the session: Illinois, Pennsylvania, Wisconsin, Connecticut, New Hampshire,
  West Virginia, Massachusetts; Tennessee's code has no official free host. The parity test now
  asserts every carried state is shared with the free calculator. Next, if contractors in them ask:
  Illinois, Pennsylvania, New Jersey, Massachusetts, Tennessee, Indiana and Wisconsin, each from
  statute text (`python3 portfolio/smb/cbp_counts.py 238 --by-state` ranks the states by specialty
  contractors).

  Five more 2026-11-28 (lien-deadline-five-states), thirty in all, in this app and the free
  calculator together: Alabama (Ala. Code § 35-11-215, subs 4 months; notice to the owner before
  filing, § 35-11-218), Alaska (AS 34.35.068(a), 120 days; the 15-day clock after a recorded notice
  of completion in the notes), Maine (10 M.R.S. § 3255(1), the court action within 120 days),
  Rhode Island (§ 34-28-4(a), the notice of intention mailed and filed within 200 days; the notes
  say it reaches only the last 200 days' work) and Wyoming (W.S. 29-2-106(a), 120 days after the
  earlier of the last day and substantial completion, `earlier_of_completion` like Oregon, so the
  panel asks for completion; the 20-day notice of intention, 29-2-107, in the notes and dated in
  the calculator). Excerpts in `ventures/mechanics-lien-deadline-calculator/sources/2026-11-28-five-states.md`.
  Vermont read and left out (9 V.S.A. § 1921(c) counts from when payment became due). Not served to
  the session: Kentucky, Indiana (script-only, nothing rendered headless), Oklahoma (bot check),
  Louisiana and New Mexico (no section index reached); Alabama's site is script-rendered and was
  read with headless Chromium.

  Kentucky and the District of Columbia 2026-11-28 (lien-deadline-ky-dc), thirty-one states and DC
  in all, in this app and the free calculator together: Kentucky (KRS 376.080(1), the statement 6
  months after the last day, a copy mailed to the owner within 7 days; the notice to the owner by a
  sub with no contract with the owner, 120 days after the last item, 75 under $1,000 or on an
  owner-occupied home, KRS 376.010(4)-(5), in the notes and dated in the calculator), read from the
  LRC's section PDFs (chapter index `chapter.aspx?id=39141`, which the earlier run had not found),
  and the District of Columbia (D.C. Code § 40-301.02(a)(1) with § 40-303.01, the notice of intent
  90 days after the earlier of completion or termination of the project, a `completion` rule with
  no notice of completion: `nocDays` is now optional, and the panel asks for completion only).
  Excerpts in `ventures/mechanics-lien-deadline-calculator/sources/2026-11-28-ky-dc.md`. Next, if
  contractors there ask: Indiana, Oklahoma, Louisiana, New Mexico, Illinois, New Jersey,
  Massachusetts, Tennessee and Wisconsin, each from statute text.

  Pennsylvania 2026-11-29 (lien-deadline-pennsylvania), thirty-two states and DC in all, in this app
  and the free calculator together: the Mechanics' Lien Law of 1963 § 502(a) (49 P.S. § 1502), the
  claim filed with the prothonotary 6 months after the completion of the claimant's work, notice of
  the filing served on the owner within 1 month; the sub's formal notice of intention at least 30
  days before filing (§ 501(b.1)), the searchable-project Notice of Furnishing (§ 501.3(b)), the
  $500 floor and the paid-in-full home exception (§ 301) in the notes, the notice dated in the
  calculator. Read from the act's text on palegis.us (the `view-statute?...&iFrame=true` URL serves
  the whole act as text; the plain page is a shell). Excerpts in
  `ventures/mechanics-lien-deadline-calculator/sources/2026-11-29-pennsylvania.md`. Tried and not
  served to the session that day: Wisconsin, West Virginia, Connecticut, Illinois, Massachusetts and
  New Hampshire (connection reset, 503 or empty reply), Oklahoma (bot check).
- Notices of claim: Texas, part 3, retainage (2026-11-27, Crew and up;
  texas-notices-of-claim-part-3-retainage). Under the Texas log, "Retainage (§ 53.057)" saves the day
  this company's contract was completed, terminated or abandoned and the day the original contract
  (the GC's) ended, with which of the three (`projects.tx_contract_ended_on`, `tx_original_ended_on`,
  `tx_original_ended_how`, migration 0089, `PUT .../notices/tx/retainage-dates`; a future date is
  refused, since a planned date would start the clock early). From them `txRetainageDeadlines`
  (`src/shared/tx-notices.ts`) gives the notice of claim for unpaid retainage, 30 days after the
  company's contract ended or, if sooner, after the original contract was terminated or abandoned (a
  completed original contract does not start it, § 53.057(a-1)(2)), and the lien affidavit for
  retainage, the 15th day of the third month after the month the original contract ended
  (§ 53.052(d)); both roll past weekends and Texas legal holidays (§ 53.003(e)). While the latest
  sent pay app holds retainage, the cash page and weekly email remind about the notice from the day
  its start is saved until both recipients have a retainage notice recorded (and for 30 days after a
  missed date), and about the affidavit in the 30 days before its date; closed jobs included, since a
  finished job holding retainage is when it matters. The text says the notice is not needed for
  retainage already claimed in a monthly notice (§ 53.057(a)). Job history: dates set and cleared.
  Tests: `src/shared/tx-notices.test.ts` (dates by hand from 1 January 2027, a Friday; the Memorial
  Day and Sunday rolls; the windows) and `test/worker/tx-notice-log.test.ts` (the HTTP API, the
  reminder stopping per recipient, refusals, history, role and tenant gates).
- Notices of claim: Texas, part 4, the retainage lien affidavit filed (2026-11-28, Crew and up;
  tx-affidavit-filed). The reminder to file the § 53.052(d) affidavit used to run for its last 30 days
  with no way to say it was done. Under "Retainage (§ 53.057)", "Lien affidavit for retainage filed"
  saves the day it was filed with the county clerk and the clerk's instrument number
  (`projects.tx_affidavit_filed_on`, `tx_affidavit_recording`, migration 0097,
  `PUT .../notices/tx/affidavit-filing`; a future day is refused; a null day clears both, and the job
  history keeps each change). The filing stops that reminder. From it, `txRetainageDeadlines` gives
  the § 53.055 copies to the owner and the original contractor, due the fifth day after filing
  (`txAffidavitCopyDue` in `packages/lien-waivers/src/tx-dates.ts`, rolled past weekends and Texas
  legal holidays, § 53.003(e)), each recorded in the log as a "Copy of the filed lien affidavit"
  notice (a new kind, `affidavit-copy`, timed on or late against that date), and the § 53.158(a)
  suit to foreclose, the first anniversary of the last day to file (`txForeclosureSuitDue`, counted
  from the unextended 15th so it can only remind early; the
  (a-2) recorded extension is named, not modelled). While retainage is held, the cash page and the
  weekly email name who still needs a copy from the filing day until 30 days after its date, and the
  suit in its last 60 days; a filing after the § 53.052(d) date shows as late on the job. Sections
  53.055 and 53.158 were added to `packages/lien-waivers/sources/tx-53-notices.txt` from the
  Legislature's chapter file (fetched 2026-11-28) and the tests check the quoted phrases against it.
  Tests: `packages/lien-waivers/test/tx-notice.test.ts`, `src/shared/tx-notices.test.ts`,
  `test/worker/tx-notice-log.test.ts`. Not legal advice.
- Notices of claim: Texas, part 2 (2026-11-27, Crew and up; texas-notices-of-claim-part-2). Under
  the Texas notices, "Notices of claim sent (Texas)": the job is tracked as a residential construction
  project or not (`projects.tx_project_kind`, migration 0084), which turns on the rest. The months
  the job's sent pay apps leave unpaid are listed (a period spanning two months lists both; the
  balance is not split), each with its § 53.056(a-1) date and who has no notice recorded for it
  (`src/shared/tx-notices.ts`). Each notice is recorded per recipient (owner or reputed owner,
  original contractor) and, for § 53.056, per month (`tx_notice_sends`): how it went (certified mail,
  in person, traceable private delivery, § 53.003(b)), the day sent, the mail or tracking number and
  the claim amount; `txSendTiming` says on time or late (certified mail complies on deposit,
  § 53.003(c)). The cash page and weekly email remind from 30 days before each unpaid month's date
  until both recipients have one, and for 30 days after a missed one, at most three a job. Texas
  legal holidays: `txLegalHoliday` follows Gov't Code § 662.021 (the national holidays of
  § 662.003(a) and the state holidays of (b)(1)-(6), not 24 or 26 December), so every Texas date now
  rolls past a holiday as § 53.003(e) says; part 1's dates could be a day early (15 February 2027,
  Presidents' Day, is now 16 February). Snapshot `packages/lien-waivers/sources/tx-gv-662.txt`.
  Job history: tracking set or stopped, recorded, deleted. Tests: `packages/lien-waivers/test/
  tx-notice.test.ts` (every 2027 legal holiday against the snapshot, exactly 15 that year, the roll,
  the timing), `src/shared/tx-notices.test.ts` (months, windows, cap) and
  `test/worker/tx-notice-log.test.ts` (unpaid month from a real pay app, reminder narrowing and
  stopping, residential, history, plan and role gates, tenant isolation). Not done: the retainage
  notice's 30 days from a saved completion date, files per record (the green card), and a notice
  date by work month that the pay app's lines rather than its period say.

- Notices of claim: Texas (2026-11-27, Crew and up, with lien waivers; texas-notice-of-claim). The
  job page's "Preliminary notice of right to lien" panel, for a Texas job, offers both of the notices a
  sub or supplier ("a claimant other than an original contractor") must send to keep a lien under
  Tex. Prop. Code ch. 53 as amended by H.B. 2237 (original contracts from 2022-01-01), with a picker:
  the monthly NOTICE OF CLAIM FOR UNPAID LABOR OR MATERIALS (§ 53.056(a-2)) and the NOTICE OF CLAIM
  FOR UNPAID RETAINAGE (§ 53.057(a-2)), each the statute's whole form word for word (its two warnings
  bold, the seven lines, the contact person and address under their captions). Prefilled: today's
  date, the job and its address, the company, the GC as original contractor. Below them, "Texas
  deadlines" (browser only, nothing saved): one notice date per unpaid month (15th of the third month
  after, second on a residential construction project, § 53.001(10)), the lien affidavit date
  (§ 53.052(b)-(c)), the retainage notice (30 days, § 53.057(a-1)) and the retainage affidavit
  (§ 53.052(d)); each moved past a weekend per § 53.003(e) but not past a legal holiday (so a date
  can be early, never late). Snapshot `packages/lien-waivers/sources/tx-53-notices.txt` (§§ 53.001
  excerpt, 53.003, 53.052, 53.056, 53.057, Texas Legislature chapter file read 2026-11-27);
  `src/tx-notice.ts`, `src/tx-dates.ts` (aliased `@lien-waivers/tx-dates` for the browser),
  `test/tx-notice.test.ts` (both whole forms and every quoted phrase against the snapshot, the dates
  by hand; two one-phrase mutants fail it), worker case in `test/worker/notices.test.ts`. Why: Texas
  has the third most specialty-trade establishments (34,243, bets.md) and the notice is monthly, so
  every unpaid month is a deadline a sub can miss. Not done: a log of notices sent with reminders on
  the cash page (as Florida's), the months filled from the job's unpaid pay apps, Texas legal
  holidays, pre-2022 contracts, public-works bond claims (Gov't Code ch. 2253), the lien affidavit.

- Notice to Owner: Florida (2026-11-27, Crew and up, with lien waivers; florida-notice-to-owner).
  The job page's "Preliminary notice of right to lien" panel prints Fla. Stat. § 713.06(2)(c)'s
  Notice to Owner, the notice a sub, sub-sub or supplier not in privity with the owner must serve
  before it can perfect a lien ("the failure to serve the notice, or to timely serve it, is a complete
  defense"). The statute's whole form, word for word: the three capital warnings (bold), "To", the
  services, the property, "under an order given by", the "IMPORTANT INFORMATION FOR YOUR PROTECTION"
  text, the lienor's signature, name and address, and "Copies to". Prefilled from the job: the owner,
  the site, the GC as who gave the order and as the first copy (§ 713.06(2)(a) requires the copy from
  a sub-sub or a supplier to a sub), and the company name. Enter the first day of work and the panel
  shows the last day to serve it (45 calendar days, § 713.06(2)(a)) and the last day to mail it so
  service counts on mailing (40 days, by registered, Global Express Guaranteed or certified mail with
  a mail log or USPS tracking, § 713.18(2)); not moved for weekends or holidays, and not saved. The
  notes quote §§ 713.06(2) and 713.18 (how to serve; who gets copies; the building permit when there
  is no notice of commencement). Text from the Florida Senate's 2026 Florida Statutes, read
  2026-11-27 (snapshot `packages/lien-waivers/sources/fl-713-06.txt`); `test/fl-notice.test.ts`
  compares the whole printed form and every quoted phrase with it (four one-phrase edits each fail
  it). `packages/lien-waivers/src/fl-notice.ts`, worker case in `test/worker/notices.test.ts`. Why:
  Florida has the second most specialty-trade establishments (44,445, bets.md), and a late Notice to
  Owner loses the lien outright. Not done: a record of each notice served (as California's log), the
  45-day reminder in the cash page and the weekly email, the combined notice to contractor on bonded
  and public jobs (§ 255.05, § 713.23), and the notice of nonpayment and claim of lien (§ 713.08)
  (the claim of lien drafted from the job done 2026-12-01, fl-claim-of-lien, entry at the top).

- Notice to Owner: Florida, part 2 (2026-11-27, Crew and up;
  notice-to-owner-florida-part-2-part-1). Under the Florida notice, "Notices served (Florida)": the
  first day of work is saved with the job (`projects.fl_first_furnished_on`, migration 0082), so the
  45-day serve-by and 40-day mail-by dates stay put, and each notice or copy is recorded per person
  (`fl_notice_sends`): the owner, the contractor, the subcontractor (from a supplier to a sub-sub), the
  notice of commencement's designee, the lender (§ 713.06(2)(a), (b), (d)); how it went (certified,
  registered or Global Express Guaranteed mail, hand delivery, common carrier, posting, § 713.18(1));
  the day sent, the delivery date from the evidence of delivery, and the mail or tracking number. The
  package's `flNoticeService` (`packages/lien-waivers/src/fl-service.ts`) says when each counts as
  served: on mailing for the three mail services within the 40 days (§ 713.18(2)), otherwise on
  delivery, entered later on the record (PATCH) when the green card or tracking comes back; on time
  against the 45 days, or late with § 713.06(2)(a)'s "complete defense" sentence. Moving the first day
  re-reads every record. The cash page and weekly email remind until a notice to the owner is recorded
  (`flNoticeText` in `src/shared/cash-report.ts`), worded for three windows: mail by day 40, serve by
  day 45 (hand delivery or a carrier is safer then), and past day 45 (what is lost, and clear the date
  if you contract with the owner directly). The contractor's copy does not hold the reminder open:
  only a sub-sub or a supplier to a sub owes it, which PayApps cannot know, so the reminder names it.
  Job history: first day set or cleared, recorded, delivery date set, deleted. Tests:
  `packages/lien-waivers/test/fl-service.test.ts` (every quoted phrase against the snapshot, each
  rule) and `test/worker/fl-notice-log.test.ts` (dates, reminder wordings, mailing vs delivery,
  re-reading, history, plan and role gates, tenant isolation). Not done: files per record (the mail
  log or tracking printout § 713.18(2)(c) says to keep, as California's records hold receipts),
  § 713.18(3)'s returned-mail rule, and a company setting for its tier so the contractor's copy can
  join the reminder.

- GC portal exports, part 1: Procore's subcontractor SOV template (2026-11-25). On the job page, under
  the schedule of values, "Procore subcontractor SOV": choose the CSV template the GC's Procore
  commitment gives (Subcontractor Schedule of Values tab, Edit SSOV, Import CSV, Download CSV
  Template), place each base-contract line under one of the GC's SOV positions (all of them when there
  is one position; otherwise a guess by unique amount, then shared words), see each position's total
  against the GC's amount, and download the filled template for the GC's Import CSV. The file is read
  and written in the browser. The template's own header, column order, delimiter (comma or semicolon),
  rows above the header and the GC's cells are kept; only Subcontractor SOV Description and Amount are
  written, amounts as plain numbers ("40000.00", no commas or $), 0.00 for a position with nothing
  under it, per Procore's help page "Import a Subcontractor Schedule of Values from a CSV" (read
  2026-11-25). Change order lines are left out (Procore keeps commitment change orders apart from SOV
  positions). Pure code in `src/shared/gc-export/procore-ssov.ts` (tests beside it), UI in
  `src/client/components/procore-ssov.tsx` (`test/unit/procore-ssov.test.tsx`). Not checked against a
  live Procore project: the column names come from the help page, and the reader accepts small
  variations ("Position Number", "Sub Amount").

- GC portal exports, part 2a: a Procore invoice sheet (2026-11-26). Procore's subcontractor invoice
  is typed in by hand (the commitment, Create Invoice); its help pages offer no CSV import for it. On
  each pay application, "Procore invoice sheet" lists, per SOV line, the amounts to enter: Work
  Completed This Period (column E), Materials Presently Stored (F, Procore's older form) and New
  Materials Stored (the newer form: only materials added this period), each with a copy button, plus
  % complete, totals and a CSV worksheet. New stored materials are F's rise since the previous
  application here (all of F on a job's first application); where F fell, or the job opened mid-way,
  the sheet says "check" and asks for the delivery records instead of guessing. Change order lines
  are marked. Wording from Procore's "Create a New Subcontractor Invoice as an Invoice Contact"
  (support.procore.com did not resolve from the build session: read through the search index,
  2026-11-26; recheck the column names on the live page). Pure code
  `src/shared/gc-export/procore-invoice.ts` (tests beside it), UI
  `src/client/components/procore-invoice.tsx` (`test/unit/procore-invoice.test.tsx`). Not checked
  against a live Procore project.

- GC portal exports, part 2b: the Procore invoice by SOV position (2026-11-26, every plan). Many
  GCs' Procore invoices list the commitment's own SOV positions, not the subcontractor's detail
  lines (the detail appears only when the GC turned on the subcontractor SOV), so the sub types one
  amount per position. The Procore subcontractor SOV filler on the job page now saves the placement
  with the job ("Save for the invoice sheet": the GC's positions, their descriptions and amounts, and
  which base-contract line sits under which; `projects.procore_ssov`, JSON, migration 0039;
  `PUT/DELETE .../projects/:id/procore-ssov`, editors, validated against the job's own base lines and
  the positions sent, recorded in the job history). Loading the GC's template again preselects the
  saved choices. Each pay application's Procore invoice sheet then totals by position: work this
  period, materials presently stored, new materials stored ("check" when any line under it is
  unknown) and % complete (G over the placed lines' scheduled values), with every position kept
  (zeros when nothing is under it), change order lines listed apart, lines added since the placement
  named as not placed, and positions whose GC amount differs from the placed lines' total flagged;
  a CSV of the same, and one click back to the per-line view. Pure code
  `src/shared/gc-export/procore-placement.ts` (tests beside it); worker test
  `test/worker/procore-ssov.test.ts`. Not checked against a live Procore project; how the GC's form
  shows commitment change orders (one line each is assumed, as Procore's commitment change orders
  are kept apart from the SOV positions) is to be confirmed with the first customer on Procore.
- GC portal exports, part 2c: Oracle Textura's billing upload (2026-11-26, every plan). Textura lets a
  subcontractor fill the invoice from a file: Progress tab, More → Upload Billing Amounts → This Period
  Billing Amounts → Download Template, then upload the saved CSV. On each pay application, "Textura
  billing upload" takes that template (CSV, or the Excel file as Textura gives it, read from its first
  sheet), matches each Textura row to a line of the application (phase code = item number, else the
  same description, else the only line whose scheduled value equals the row's budget; a line goes on
  one row; any row can be re-matched or left as Textura wrote it), and writes Work This Period (G703
  column E) and Material Stored This Period (materials newly stored: the stored balance's rise, as the
  Procore sheet works it out; left for the person, and said so, when the balance fell or the job opened
  mid-way). Every other cell, the rows above the header, the delimiter and unmatched rows are written
  back unchanged; amounts as plain numbers. Retention cells are left alone (Textura "will override the
  amounts in the file" that miss the draw's retention settings). Flags: lines billed this period on no
  row, budgets that differ from the scheduled value, stored materials with no column for them (bill
  them on Textura's Stored Materials tab), the To Date template chosen by mistake; a line on two rows,
  or no work column, blocks the download. Oracle does not publish the template's headings, so columns
  are found from Textura's field names ("Work This Period", "Material Stored This Period", per the
  Subcontractor Billing Workflow Guide, North America, read 2026-11-26) and the person can point at
  another column. Pure code `src/shared/gc-export/textura-billing.ts` (tests beside it), UI
  `src/client/components/textura-billing.tsx` (`test/unit/textura-billing.test.tsx`). Not checked
  against a live Textura project or a real downloaded template: confirm the headings with the first
  customer on Textura. The To Date upload is part 2d; GCPay is part 3.
- GC portal exports, part 2d: Textura's To Date billing upload (2026-11-26, every plan). The same
  panel now takes the template from Upload Billing Amounts → To Date Billing Amounts ("Amounts billed
  until the current billing period"), read as To Date from its headings (a heading with "to date" and
  none with "this period") or by the person's choice of upload. It fills Textura's "Completed to
  Date" with G703 column G (work completed plus materials presently stored), as Oracle's "Progress and
  Retention Tab Fields Overview" describes it as "the total monetary value ... for the current and
  previous periods" and says entering Material Stored This Period adjusts it; a stored-to-date
  column, where the template has one, gets column F. "Previously"/previous, retention, balance, net
  and % columns are never filled. Because To Date needs only balances, it fills lines whose stored
  materials went down or whose job opened mid-way, which the This Period file leaves for the person.
  New flag: a matched row where the template already shows more completed to date than this
  application (the upload would bill a negative period). Pure code and tests in
  `src/shared/gc-export/textura-billing.ts`; UI test `test/unit/textura-billing.test.tsx`. Not checked
  against a live Textura project or a real downloaded To Date template: confirm the headings with the
  first customer on Textura.
- GC portal exports, part 3: GCPay's schedule of values upload (2026-11-26, every plan). When a GC on
  GCPay enters the contract amount (a "constrained" SOV), the sub enters the breakdown by hand or with
  Line Items → Upload, which takes an Excel file only and reads "item number, description, & value"
  and nothing else ("A standard Schedule of Values will be 3 columns: Item Number, Description,
  Value"); the lines must add up to the GC's contract amount before GCPay lets the sub submit, and
  change orders are added by the GC after the base SOV is approved (GCPay Subcontractor Training
  Guide, Rev. 12/19, as published by a GC for its subs, read 2026-11-26). On the job page, "GCPay SOV
  (Excel)" downloads a one-sheet .xlsx with exactly those three columns, the base contract's lines in
  the job's order (item numbers kept as text, values as numbers), and says before the download
  whether the lines add up to the original contract sum, which lines have no item number (GCPay's
  Auto Number can fill them) and which numbers repeat. The workbook is written with no library
  (`src/shared/gc-export/xlsx-write.ts`: a stored ZIP, round-tripped through the app's own reader and
  opened with openpyxl when built). Pure code `src/shared/gc-export/gcpay-sov.ts` (tests beside it),
  UI `src/client/components/gcpay-sov.tsx` (`test/unit/gcpay-sov.test.tsx`). GCPay's billing is typed
  into its "$ This Period" column; the guide describes no billing upload, so none is built. The unit
  price SOV (five columns) is not built. Not checked against a live GCPay project or the GC's own
  template: if GCPay refuses the file, the panel says to paste the rows into the template GCPay offers.
- GC portal exports, part 4: Trimble Pay's (Flashtract's) SOV bulk upload (2026-11-27, every plan). An
  invited sub builds the SOV under the GC's contract by hand or with Bulk upload, which takes the
  Flashtract template downloaded from the Upload Spreadsheet window: "Fill out columns A, B, and C
  completely", rows 1 and 2 unchanged, no blank rows, no section header rows, no current period values;
  lines must sum to the current contract value and every line needs a description; with accounting lines
  each group sums to its value (Trimble help, "SOV - Upload a Template" and "Set up a Schedule of
  Values", invited subcontractors, read 2026-11-27). The page does not name the three columns, so on the
  job page "Trimble Pay SOV" takes the template itself (.xlsx, or .csv saved from it), keeps rows 1 and 2
  cell for cell, reads which of A to C is item number, description and value from the header (row 2
  decides, row 1 where row 2 is blank; a reading two columns share is dropped; the last role is
  inferred when two are known), lets the person change each, and writes the lines from row 3 in the
  same format. Checks: total against the current contract (original sum plus approved change orders,
  change order lines included) or the original only, lines with no description or item number,
  repeated numbers, and example rows the download replaces. Pure code
  `src/shared/gc-export/trimble-pay-sov.ts` (tests beside it), UI
  `src/client/components/trimble-pay-sov.tsx` (`test/unit/trimble-pay-sov.test.tsx`). Not checked
  against a live Trimble Pay contract or a real Flashtract template; no billing upload is built (the
  help describes none for subs). Not built: uploading into accounting-line groups one at a time (one
  file per group) if a customer's GC uses them.
- Lien waivers: Massachusetts (2026-11-26, Crew and up). Mass. Gen. Laws c. 254, § 32, read on the
  General Court's site (snapshot `packages/lien-waivers/sources/ma-254-32.txt`), voids agreements that
  bar filing a notice of contract or enforcing a lien, except four; the fourth is its "Partial Waiver
  and Subordination of Lien", for a person who has filed or recorded a notice of contract under § 2.
  A Massachusetts job gets the general forms, with a note naming § 32, and the statutory form is
  offered beside the general conditional progress one ("Which form", with when it applies). Its
  header is the pay application itself, so PayApps fills lines 1-8 from the G702 summary (original
  contract, net approved change orders, adjusted contract, completed and stored, retainage, earned
  less retainage, previous certificates, current payment due), line 9 from the job's pending change
  orders, the application number and date, the property (job name and address), and the payment in
  words and figures; the words follow the figures as the user edits them, unless the user writes
  their own (`typeValue` in `src/client/components/waivers.tsx`). Disputed claims and the lender are
  the user's; the county and town come from the job since 2026-11-30 (job-county-town, entry at the
  top). The signer dates the perjury line by hand. The notice-of-contract field on the job came
  2026-11-30 (waiver-form-preselect).
- Lien waivers: Georgia (2026-11-26, Crew and up). O.C.G.A. § 44-14-366 is published officially only
  through LexisNexis, so its text was rebuilt from the Acts that wrote it, SB 315 (2020, in force
  1 Jan 2021) and SB 143 (2021), as passed and published by the State: struck and underlined words told
  apart by the PDFs' drawn rules, every change read against the bill (snapshot
  `packages/lien-waivers/sources/ga-44-14-366.txt`). Georgia's interim-payment form ((d)) is offered
  for both progress kinds and its final-payment form ((e)) for both final kinds, since neither is
  conditional: each waives upon receipt, and becomes effective anyway 90 days after signing unless an
  affidavit of nonpayment is filed first ((g)(2)), which the form's notes spell out. The statute
  requires "at least 12 point font", so a Georgia waiver PDF prints every block at 12 pt. Prefilled:
  the contractor (the GC), project title, owner, property (job name and address), the amount and the
  through date; county, city and what was furnished are the user's. Dated by hand under seal, with
  witness and address lines as printed. Not done: a pointer to the official Code.
- Lien waivers: Georgia part 2, the 90 days and the affidavit of nonpayment (2026-11-26). A Georgia
  waiver is conclusively effective 90 days after it was signed even when the money never came, unless
  the claimant files an affidavit of nonpayment in the property's county first (O.C.G.A.
  § 44-14-366(g)(2)). A sent Georgia waiver whose amount the payments recorded on its application do
  not cover now shows, on the pay app's waiver list, the day its 90 days end and the amount unpaid
  (`src/shared/ga-waiver-clock.ts`, pure; the day it was marked sent stands in for the day it was
  signed, since Georgia's forms are dated by hand). The cash page and the weekly email name it from
  30 days before the end to 30 days after. One click opens the affidavit, the statute's (g)(2) form as
  SB 143 (2021) rewrote it (`packages/lien-waivers/src/ga-affidavit.ts`, every sentence checked
  against the snapshot), prefilled from the waiver (county, contractor, work, project, city, county,
  owner, property, claimant) plus the waiver's date and amount and the amount unpaid; printed at 12 pt
  (Crew and up; nothing saved). The package refuses an unpaid amount of zero or more than the waiver's.
  Not done: weekends and holidays (90 calendar days are counted).
- Lien waivers: Georgia part 3, the affidavit recorded as filed (2026-11-26, Crew and up). On the
  waiver's Georgia note an editor records the affidavit of nonpayment as filed: the day (not in the
  future), the county ("Fulton County" is kept as "Fulton") and the clerk's book and page or
  instrument number (`lien_waivers.ga_affidavit_*`, migration 0038; `PUT/DELETE
  .../waivers/:id/ga-affidavit/filing`, only on a Georgia waiver marked sent). Recording it stops the
  90-day reminder and starts the seven days the affidavit's closing paragraph gives to send the
  owner a copy by registered or certified mail or statutory overnight delivery (and the contractor,
  when the filer has no contract with the owner and a notice of commencement was filed): the pay
  app, the cash page and the weekly email name the copy's last day until the copy is recorded (day,
  method, tracking number). Then the waiver reads as suspended until payment in full
  ((g)(5)) and leaves the cash report's next steps. A filing dated after the 90 days ended is kept
  but the text says the statute asks for it before, and to ask counsel. Once the payments cover the
  waiver after a filing, the pay app says that on request the sub must swear in recordable form that
  payment in full was received, which voids the affidavit once recorded ((g)(3)); that affidavit has
  no statutory form, so nothing is printed. History records the filing, the copy and a cleared
  filing. Rules in `src/shared/ga-waiver-clock.ts` (`stage`, `filing`, `gaClockNeedsAction`).
  Not done: the copy to the contractor recorded apart from the owner's; a reminder to record the
  (g)(3) affidavit once signed; weekends and holidays.
- Lien waivers: Georgia part 4, the contractor's copy and the affidavit of payment (2026-11-26, Crew
  and up). The affidavit's closing paragraph sends a copy "TO THE CONTRACTOR AT THE ADDRESS SHOWN ON
  THE NOTICE OF COMMENCEMENT" when the filer "IS NOT IN PRIVITY OF CONTRACT WITH THE PROPERTY OWNER
  AND A NOTICE OF COMMENCEMENT IS FILED". PayApps cannot know either fact, so on a recorded filing
  the user answers once (owed, or not owed) and, when owed, records that copy apart from the owner's
  (day, how, tracking; the statute names the three methods for the owner's copy only, so "another
  way" is allowed here). `PUT/DELETE .../waivers/:id/ga-affidavit/contractor-copy`. The filing stays
  in the cash report and the weekly email until both copies are settled; an unanswered question on
  a filing whose owner's copy was already sent brings it back once, by design. After the payments
  cover the waiver, the (g)(3) affidavit that payment in full was received is recorded as signed
  (the cash report then asks to record it in the filing's county) and as recorded (day, book and
  page or instrument number), and the waiver reads as released: the affidavit of nonpayment is void.
  `PUT/DELETE .../ga-affidavit/paid-affidavit`, refused until the money covers the waiver; nothing is
  printed, since (g)(3) gives no form. Migration 0040 (`lien_waivers.ga_affidavit_contractor_copy*`,
  `ga_paid_affidavit_*`); clearing the filing clears both. History records each. Rules in
  `src/shared/ga-waiver-clock.ts` (stage `released`, `gaContractorCopyPending`).
  Not done: weekends and holidays.
- Lien waivers: Georgia part 5, the job's notice of commencement (2026-11-26, Crew and up to record
  copies; the job fields on every plan). A job records whether a notice of commencement (O.C.G.A.
  § 44-14-361.5) was filed (yes, no, or not known) and the contractor's name and address as the
  notice shows them (`projects.ga_noc_filed`, `projects.ga_noc_contractor`, migration 0041; `PATCH
  .../projects/:id` with `gaNocFiled`, `gaNocContractor`). The waiver list carries them (`gaNoc`). On
  an affidavit's unanswered contractor-copy question the job's answer is asked once, where it
  matters, and then picks the suggested button: filed suggests "owed" (a sub billing the GC usually
  has no contract with the owner), not filed suggests "not owed". The user still clicks: privity is
  theirs to know, and nothing is answered for them. Once owed, the notice's address is shown where
  the copy is recorded. Job history records the change.
  The fields on the job page itself done 2026-12-01 (ga-noc-on-job-page): the lien deadline panel
  asks "Was a notice of commencement filed" on a private Georgia job, or once saved, with the
  contractor's name and address shown only after a yes (cleared on a no or not known, as the
  affidavit's question does), and sends them in the PATCH only while shown; saving the panel also
  refreshes the waiver list, which carries the answer (`test/unit/lien-deadline-panel.test.tsx`).
  Not done: weekends and holidays.
- Lien waivers: Georgia part 6, weekends and holidays (2026-12-01, every plan that sees the clock,
  ga-ninety-days-business-day). Georgia's 90 days still count in calendar days, but a 90th day on a
  Saturday, a Sunday or an observed federal holiday now also names the last business day on or
  before it (`fileBy`, from `actByOnOrBefore` in `src/shared/federal-holidays.ts`, the act-by rule
  the lien deadlines use), since the county clerk's office is usually closed that day: the cash
  report, the weekly email, the pay app's waiver list and the affidavit panel say "file by" that
  day, and once it has passed with the 90th day still ahead, say to ask the clerk and counsel. The
  owner's copy gets the same (`filing.copySendBy`) when its seventh day lands on a closed day. The
  day is never moved later: PayApps has not read O.C.G.A. § 1-3-1, and the earlier day is safe
  whichever way it reads; the text says Georgia's own state and county holidays can differ and to
  check the clerk's hours. Tests: `src/shared/ga-waiver-clock.test.ts` (Saturday, Sunday, an
  observed Independence Day after a weekend, Thanksgiving, a business day, Mississippi untouched,
  the passed file-by day, the copy's Saturday seventh day). Not done: O.C.G.A. § 1-3-1 read and
  snapshotted (Georgia's sites were not tried this run), Georgia's § 1-4-1 state holidays.

- GC billing cutoff (2026-11-26, every plan): GCs commonly take pay applications by a day of the month
  ("by the 25th for that month's draw"), and one that arrives late can wait a whole cycle. Each job
  takes that day (`projects.billing_day`, migration 0037; 1-31, 31 meaning the last day, a shorter
  month's last day otherwise), set beside the pay terms on the job page (or on `POST .../projects`).
  The job page shows the next cutoff and whether this cycle's application went out ("sent" means it
  left draft after the previous cutoff). The cash page and the weekly email get a next step within 7
  days of a cutoff with nothing sent (naming the waiting draft, or saying none is started without
  assuming there is work to bill), and after a missed one: a draft dated on or before a cutoff that
  passed with nothing sent in its cycle. A cycle with nothing drafted is never called missed; closed
  jobs and jobs whose work is complete get no reminder. Pure rules in `src/shared/billing-cutoff.ts`.

- Lien waivers: Mississippi part 2, the sixty days and the affidavit of nonpayment (2026-11-26). A
  Mississippi waiver (either statutory form) is deemed paid in full 60 days after it was signed even
  when the money never came, unless the claimant first files an affidavit of nonpayment
  (§ 85-7-433(3)) in the property's county and sends the owner a copy (§ 85-7-419(5)(b)). It runs on
  Georgia's clock and screens, with Mississippi's numbers and citations held in `NONPAYMENT_RULES`
  (`src/shared/ga-waiver-clock.ts`): the 60 days on the pay app's waiver list and in the cash report
  (from 30 days before the end), the affidavit printed from `msAffidavitOfNonpayment` prefilled from
  the waiver (no unpaid-amount blank: the statute has none), the filing and its copy to the owner
  within two days, the suspension once copied ((5)(e)), and the affidavit of payment in full signed
  and recorded after payment ((5)(c)), which reads the filing void. Mississippi's affidavit names no
  copy to a contractor, so that question is never shown and its endpoints refuse a Mississippi
  waiver. Same endpoints (`.../waivers/:id/ga-affidavit...`) and columns as Georgia's, no migration;
  history entries now carry the state. The count is checked against the package's `msSixtyDays` and
  `msAffidavitCopyDueOn` (`src/shared/ms-waiver-clock.test.ts`, `test/worker/ms-affidavit.test.ts`).

- Insurance certificates (2026-11-26, every plan): `/orgs/:orgId/insurance` keeps the company's own
  certificates of insurance, typed from each certificate: coverage (general liability, commercial auto,
  workers' compensation, umbrella/excess, professional, pollution, builder's risk, other), an optional
  name, insurer, policy number, effective and expiry dates and notes. Each is listed with its status on
  today's date: expired on and after the expiry day (PayApps does not know the hour a policy ends, so
  the day itself counts as expired), expiring within 30 days, else current. Editors add, edit, archive
  (a renewed or dropped policy, never warned about again) and delete; viewers read. The Projects page
  shows a one-line note while an active certificate is expired or expiring, and a draft pay
  application lists every certificate expired on its application date or expiring within 30 days after
  it, since many GCs hold payment while the certificate on file has lapsed. It reads only the typed
  dates: no coverage, limits or subcontract requirements are checked, and the page says so. Rules in
  `src/shared/insurance.ts`, service `services/insurance.ts`, table `insurance_certificates`
  (migration 0044); up to 200 a company. The privacy policy lists the new data (policy version
  2026-11-26.4).
- Insurance certificates in the weekly email (2026-11-26): the "money to chase" email lists every
  active certificate expired or expiring within 30 days of its date under "Insurance certificates to
  renew", soonest first (at most 10, the rest counted), with a summary line and a link to the
  insurance page; the Cash page's preview counts them. The send rule changed with it: a certificate to
  renew is enough to send the email, since it belongs to the company and not to any job's next steps.
  Rules in `src/shared/cash-digest.ts`; `docs/EMAIL.md` has the send rules.

- Insurance certificates, part 2 (2026-11-26, every plan): each certificate keeps its files, the
  certificate PDF the agent sends (usually an ACORD 25), the endorsements a subcontract asks for
  with it (additional insured, waiver of subrogation) and the policy pages, up to 10 a certificate.
  "Files (n)" on the insurance page opens the same upload panel as a pay application's (type and
  size rules, phone camera, HEIC/WebP to JPEG); the files count in the company's one storage limit,
  are served as attachments with nosniff, and go when the certificate is deleted. A draft pay
  application lists the files of every active certificate under "Insurance certificates on file",
  each one click from its backup ("Add to backup" copies it, so it goes in the one-PDF packet and
  survives the certificate's file being deleted); one already attached under the same name reads
  "In the backup". Endpoints `/insurance/:id/attachments[/:fileId]` and
  `.../pay-apps/:id/attachments/from-insurance`; service `services/insurance-files.ts`, table
  `insurance_certificate_files` (migration 0045). Privacy policy version 2026-11-26.5 names the new
  files. Tests: `test/worker/insurance-files.test.ts` (storage, purge, copy, roles, two companies),
  `test/unit/insurance-note.test.tsx` (the offer).
- Insurance certificates, part 3 (2026-11-26, every plan): each certificate records which jobs' GCs
  hold it (the certificate holder on an ACORD 25), with the date it was sent when typed. "Sent to…"
  on the insurance page ticks the jobs (open ones first) and saves the list; a renewal is offered the
  jobs of the archived certificate of the same coverage it replaces. Under each certificate: "Held by
  Peak GC and Sierra Builders", or, while it is expired or expiring, "Send the renewal to ...", each
  GC once however many of its jobs. A draft pay application marks the certificate files its GC
  holds ("GC has it, sent ...") and names the active certificates not recorded as sent to that GC;
  it says nothing until the company records a holder somewhere, since an empty list means the
  feature is unused. The weekly email's renewal lines name the GCs. Endpoint
  `PUT /insurance/:id/holders` (editors; the list is replaced in one batch; a job of another company
  is not found); service `services/insurance-holders.ts`, table `insurance_certificate_projects`
  (migration 0046, gone with the job or the certificate). Privacy policy version 2026-11-26.6 names
  the new data. Tests: `test/worker/insurance-holders.test.ts`, `src/shared/insurance.test.ts`,
  `src/shared/cash-digest.test.ts`, `test/unit/insurance-note.test.tsx`.
- Insurance certificates, part 4 (2026-11-26, every plan): each certificate keeps its limits (each
  occurrence and aggregate, labelled per coverage: combined single limit for auto, employer's
  liability for workers' comp) and the wording it shows (additional insured, waiver of subrogation,
  primary and non-contributory). Each job keeps what its subcontract requires, one row a coverage
  ("Insurance the subcontract requires" on the job page), checked against the certificates on file:
  "Met" (by which certificate, "with the umbrella" when one made up the limit) or "Gap" with each
  reason in words: no certificate, expired, not yet started, a limit below the requirement (both
  figures), a limit not typed (never assumed met), an endorsement not shown. An umbrella in force
  counts toward a limit only where the row says the GC accepts it. A draft pay application lists the
  job's gaps on its own date under the insurance note (a lapsed certificate is said once). PayApps
  reads what was typed from the certificate, not the policy, and says so. Rules in
  `src/shared/insurance-requirements.ts`; endpoints `GET/PUT /insurance/requirements/:projectId`
  (editors replace the list in one batch; another company's job is not found); service
  `services/insurance-requirements.ts`, table `project_insurance_requirements` and five columns on
  `insurance_certificates` (migration 0047). Privacy policy version 2026-11-26.7 names the new data.
  Tests: `src/shared/insurance-requirements.test.ts`, `test/worker/insurance-requirements.test.ts`,
  `test/unit/insurance-requirements-ui.test.tsx`.
- Insurance certificates, part 5 (2026-11-26, every plan): "Email GCs" on an active certificate not
  yet expired drafts one email a GC holding it, or, before anyone is recorded on it, each GC that held
  the earlier certificate of the same coverage it renews (archived or not). A renewal says the policy
  renewed, names the old expiry date and lists that GC's jobs; a first send asks the GC to keep it on
  file. The facts are only those typed from the certificate (coverage, insurer, policy number, policy
  period, limits with their per-coverage labels, endorsements); the draft never says a file is
  attached (the page asks the contractor to attach the PDF from Files). Addressed to the GC project
  manager when all of that GC's jobs name the same one, else blank with the addresses seen. Copy or
  "Open in my email", then "Record as sent today" (editors) saves that GC's jobs as holders of this
  certificate dated today through the existing `PUT /insurance/:id/holders`, so its pay applications
  show the certificate on file. An expiring certificate's "Send the renewal to ..." line points at the
  renewal's row when one is typed in. Nothing new is stored. Pure rules in
  `src/shared/insurance-renewal-email.ts`; component `components/insurance-renewal-email.tsx`. Tests:
  `src/shared/insurance-renewal-email.test.ts`, `test/unit/insurance-renewal-email.test.tsx`.
- Insurance certificates, part 6 (2026-11-26, every plan): "Read from the subcontract's insurance
  exhibit" in the job's requirements form takes the exhibit as a PDF (a scan with no text layer read by
  the same in-browser OCR as the SOV import), a text file or pasted text, read in the browser and never
  uploaded. Deterministic, no model: each coverage named opens a block, limits are read from the label
  beside each amount (before it on a table line, after it in prose; "each occurrence and aggregate"
  sets both), and labels the form does not keep (products-completed operations aggregate, personal and
  advertising injury, medical expense, each employee, deductibles, contract-size thresholds) set
  nothing. Endorsements go to the coverages their sentence names, or every liability coverage on "all
  policies" (workers' comp only when named, and only the waiver); "not required" ticks nothing; "may
  be satisfied by a combination of primary and umbrella" lets the umbrella count. Two amounts for one
  limit keep the first and say so; an amount with no label is listed for the person to place. The
  form is filled (limits replaced where the exhibit gives one, endorsements ticked, never unticked)
  with each value and the sentence it came from listed above it; nothing is saved until Save. Nothing
  new is stored. Pure reader `src/shared/insurance-exhibit.ts`. Tests:
  `src/shared/insurance-exhibit.test.ts` (prose and table exhibits written for the tests, a hand-built
  PDF), `test/unit/insurance-requirements-ui.test.tsx`.
- Insurance certificates, part 7a (2026-11-26, every plan): exhibits that set limits by contract
  size. A contract-size condition ("Subcontracts over $1,000,000 and up to $5,000,000:", "$2,000,000
  for subcontracts under $1,000,000", "Subcontract Amount: $0 - $500,000", "$5,000,000 or more")
  opens a tier; a limit belongs to the condition right after it, else the one before it in its
  sentence, else the last tier heading, until another tier or "regardless of contract amount". The
  job's original contract sum (from the job page) picks the tier: other tiers' limits are set aside,
  each in a note with its tier, and the job's tier replaces a limit read with no tier. Without a
  contract sum the first is kept and a note asks for it; a sum no tier holds says so. Table rows
  ("Umbrella Liability: $2,000,000") and headings ending in ":" are no longer joined to the long line
  above them. Thresholds are never limits. Change orders do not move a job between tiers (the
  original sum decides), which the reader's notes leave to the person. Tests: the
  "limits by contract size" block in `src/shared/insurance-exhibit.test.ts` and the tiered case in
  `test/unit/insurance-requirements-ui.test.tsx`.

- Job costing, part 1 (2026-11-26, Crew and up; readable on every plan): the start of the suite past
  billing. Per job (`/orgs/:orgId/projects/:projectId/job-cost`): a cost budget per schedule-of-values
  line (its own table, so it can be revised after billing locks the SOV), costs entered one at a time
  or pasted from a spreadsheet or accounting export (date, amount, labor/material/equipment/
  subcontract/other, item number, description; rows that do not read are listed, never guessed), and
  the job-cost report: budget, cost, remaining, cost % against billed % per line (over budget red,
  cost more than ten points ahead of billing amber), cost by category, and the WIP figures by
  cost-to-cost percent complete: estimate at completion (each line's budget, or its cost when higher,
  plus costs on no line), percent complete, earned revenue, over/under billing against column G of
  the latest sent application (drafts never move it; costs dated after its period end listed apart),
  gross profit to date and projected gross profit and margin. Nothing is worked out until every line
  with a scheduled value has a budget; a projected loss is flagged with a note to ask the accountant.
  Org-wide WIP schedule (`/orgs/:orgId/wip`, active jobs, sample job left out, totals over jobs whose
  estimate is complete) and CSVs of both. Pure math `src/shared/job-cost.ts` (hand-worked example in
  its test); service `services/payapps/job-cost.ts`; routes `routes/org/job-cost.ts` and
  `GET /reports/wip(.csv)`; tables `job_cost_budgets`, `job_cost_entries` (migration 0048); plan
  flag `jobCosting`, gate `assertJobCosting`. Privacy policy version 2026-11-26.8 names the new data.
  Tests: `src/shared/job-cost.test.ts`, `test/worker/job-cost.test.ts` (plan gate, viewer read-only,
  cross-tenant).
- Job costing, part 2, the revised estimate (2026-11-26, job-costing-part-2-cost-to-complete): a
  cost to complete per line typed by the project manager next to its budget ("Edit budgets and
  estimates"), dated the day it changes. The line's estimate at completion becomes its cost through
  that day plus the cost to complete (never below the cost to date, so later costs use it up), and
  percent complete, earned revenue, over/under billing and projected gross profit follow it on the
  job page, the WIP schedule and both CSVs. Each line shows its estimate against the budget (red when
  over); flags: a revised estimate over budget, and a cost to complete used up by later costs (the
  estimate then holds at the cost to date until a new figure is typed). Blank keeps the budget as the
  estimate. Migration 0049; privacy policy 2026-11-26.9 names the estimates. Hand-worked example in
  `src/shared/job-cost.test.ts`; route test in `test/worker/job-cost.test.ts`.
- Job costing, part 2, costs from QuickBooks (2026-11-26, job-costing-part-2-qbo-costs): "Costs
  from QuickBooks" on the job-cost page links a job to the QuickBooks customer or job its expenses
  are tagged to, reads the Bill, Purchase (check, cash, card) and VendorCredit lines tagged to it in
  a date range (credits negative, a suggested category from the account or item name), and imports
  the ticked ones as costs on the line and category chosen. Amounts are re-read from QuickBooks on
  import; a line is never imported twice (`job_cost_entries.qbo_source`, unique per org); a bill
  changed since import shows both figures. Read only toward QuickBooks. Reader in
  `packages/qbo-sync/src/costs.ts` (with a fake cost book); migration 0051; privacy policy
  2026-11-26.11 names what is stored. Tests: `packages/qbo-sync/test/costs.test.ts`,
  `test/worker/job-cost-qbo.test.ts`, `test/unit/job-cost-qbo.test.tsx`; docs/QUICKBOOKS.md, "Job
  costs from QuickBooks".
- Job costing, part 3, purchase orders from QuickBooks (2026-11-26,
  job-costing-part-3-qbo-purchase-orders): "Read purchase orders" under Costs from QuickBooks lists
  the `PurchaseOrder` lines tagged to the job's customer (Open ticked, Closed not, closed by hand
  said so) and imports the ticked ones as commitments ("PO <number>", vendor, order date, amount
  re-read from QuickBooks; Subcontract category makes a subcontract), never twice
  (`job_cost_commitments.qbo_source`, unique per org). A bill or check made from an order (its
  line's `LinkedTxn` of type `PurchaseOrder`) keeps that link (`job_cost_entries.qbo_po_source`)
  and is put on the commitment whichever is imported first, so the open amount is not counted on
  top of the bill; a cost moved off an order by hand stays off. Migration 0053; privacy policy
  2026-11-26.12 names purchase orders. Tests: `packages/qbo-sync/test/costs.test.ts`,
  `src/shared/job-cost-qbo.test.ts`, `test/worker/job-cost-qbo-po.test.ts`,
  `test/unit/job-cost-qbo-po.test.tsx`; docs/QUICKBOOKS.md, "Purchase orders from QuickBooks".

- Job costing, part 2, committed costs (2026-11-26, job-costing-part-2-committed-costs): purchase
  orders and lower-tier subcontracts per job ("Purchase orders and subcontracts" on the job-cost page:
  type, number, vendor, date, amount, category, line or none; change amount for a change order to it;
  delete keeps the costs entered against it). A cost can be put against one ("Against", which fills
  its line, category and vendor); each commitment shows committed, invoiced to date and open. The open
  amount is cost still to come, so a line's estimate at completion is never below cost to date plus
  its open commitments (basis "committed"; flagged when that passes the budget or the revised
  estimate), and one on no line adds its open amount to the job's estimate; percent complete, earned
  revenue, over/under billing and the WIP schedule follow. Over-invoiced commitments are flagged and
  never lower the estimate; commitments dated after the billed period are left out. Job-cost CSV
  gains committed/open per line, a commitments section and the commitment on each cost. Migration
  0050; privacy policy 2026-11-26.10 names them. Hand-worked example in `src/shared/job-cost.test.ts`
  ("committed costs"); routes, tenancy and the plan gate in `test/worker/job-cost-commitments.test.ts`.

- Job costing, part 2, the WIP schedule as a PDF (2026-11-26; readable on every plan, like the
  screen): "PDF for your surety or bank" on `/orgs/:orgId/wip` downloads `GET /reports/wip.pdf`,
  US Letter landscape, our own layout (no surety's form): per active job the contract to date,
  estimated cost and gross profit at completion, cost to date, percent complete, earned revenue,
  billed to date, over billed, under billed, cost to complete and revenue still to earn (contract -
  earned), each as of its latest sent application (number and period end printed); a job waiting on
  a budget prints a note with its contract, cost and billing and is left out of the totals; totals
  (percent complete = total cost / total estimate), net over or under billing, a blank review block
  (name, title, date, signature) for the company, and the not-financial-statements notice and page
  numbers on every page; a job whose estimate uses typed costs to complete says how many lines are
  re-estimated. Nothing new is computed except sums and backlog. `services/export/wip-pdf.ts`;
  tests `test/unit/wip-pdf.test.ts`, `test/worker/job-cost.test.ts` (download, viewer, cross-tenant).

- Job costing, part 3, labor from a payroll report (2026-11-26, job-costing-part-3-payroll-report):
  "Labor from a payroll report" under Costs on the job-cost page reads the CSV a payroll service
  exports (payroll by job: pay or work date, employee, job/customer/class/department, cost code,
  hours, gross pay, employer taxes, employer contributions) in the browser. The header is found
  under report title lines and its columns matched by name (each can be changed by hand); the job is
  preselected when the report names it; subtotal, total and zero rows are skipped and counted; a
  date or amount that does not read is listed with its row, and a cost code that is not an item
  number on the job blocks the import. Each pay date becomes one labor cost per line (from the cost
  code, or on the line picked): wages + employer taxes + contributions + the contractor's own burden
  percent on wages, which is never assumed (blank counts only the report's figures). Only the sums
  are sent (vendor "Payroll", a count of employees and hours, no names); each carries a reference
  `Payroll <date> item|line <n>`, and `POST .../job-cost/entries` with `skipExistingReferences`
  skips any the job already has, so importing a report twice adds nothing (a corrected report needs
  the old cost edited or deleted first; the preview greys out dates already in). No migration; no
  new stored data. `src/shared/payroll-report.ts`, `src/client/components/payroll-import.tsx`;
  tests `src/shared/payroll-report.test.ts`, `test/unit/payroll-import.test.tsx`,
  `test/worker/job-cost.test.ts` ("skips entries whose reference ...").

- Certified payroll, part 1 (2026-11-26, certified-payroll-wh347, every plan): the job's
  Davis-Bacon weekly certified payroll at `/orgs/:orgId/projects/:projectId/certified-payroll`
  (linked from the job page) in the columns of DOL's optional Form WH-347 (Rev. January 2025, OMB
  1235-0008), read from the form and DOL's instructions (www.dol.gov/agencies/whd/forms/wh347instr,
  2026-11-26). Header (final box, prime/sub, project and contract no., payroll no., wage
  determination(s), week ending, business name and address); per worker the entry number, names, ID
  (a full SSN is refused), J or RA with the apprentice's level, one row per classification worked
  under one entry number, ST and OT hours for the seven days ending on the week-ending date, rates,
  cash in lieu per hour, gross for this project (blank = hours x rates + 6C), gross for all work
  (blank = this project), tax, FICA and other deductions. Computed: column 5, 6B (the worker's total
  hourly credit on page 2 x the row's hours), 6C, deduction total, net (column 9). Page 2: the six
  statements word for word (boxes 1, 2, 3 and 6 always checked, 4 when anyone is paid as an
  apprentice, 5 when any fringe is credited or paid in cash, or set by hand), three apprenticeship
  programs (OA/SAA), six fringe plans (funded or not) with each worker's hourly credit, remarks (each
  "other" deduction named), a blank signature and date (DOL refuses copied signatures), the
  falsification warning, and an addendum page past eight credited workers or long remarks. Errors
  block the PDF (full SSN, over 24 h a day, deductions over gross, 7B under 7A, missing rates, an
  apprentice with no program); warnings print (over 40 ST hours under CWHSSA, OT under 1.5x, a rate or
  fringe under the wage determination's figure typed for the row, an unfunded plan needing approval
  under 29 CFR 5.28, an unnamed other deduction). Nothing is stored: `POST
  .../projects/:id/certified-payroll.pdf` checks the job is the org's and renders; the draft (crew,
  rates, plans) stays in the browser's localStorage, "Start next week" bumps the payroll number and
  date and clears hours and deductions. `src/shared/certified-payroll.ts`,
  `services/export/certified-payroll-pdf.ts`, `src/client/pages/certified-payroll.tsx`; tests
  `src/shared/certified-payroll.test.ts`, `services/export/certified-payroll-pdf.test.ts`,
  `test/unit/certified-payroll-page.test.tsx`, `test/worker/certified-payroll.test.ts` (viewer,
  cross-tenant). Why: subs on public work file this every week, usually in a spreadsheet or a
  separate tool (LCPtracker and the like on the GC's side), and it sits next to the pay app on the
  same job. The Privacy Policy says so (payroll data processed only to print, not stored; the draft
  in the browser), POLICY_VERSION 2026-11-26.13.
- Unit-price lines (2026-11-26, unit-price-sov-lines): a schedule-of-values line can carry a unit, a
  unit price (to six decimals) and, on the base contract, a contract quantity (to three), with the
  scheduled value checked to equal quantity × unit price to the cent (`sov_lines.unit`,
  `unit_price_micros`, `quantity_milli`, migration 0055). Each month a unit-price line is billed by the
  quantity installed (`pay_app_lines.quantity_this_period_milli`); the work this period is always that
  quantity × unit price, rounded half away from zero, and the server refuses an entry whose cents
  differ. The pay-app page, the continuation CSV (five columns after the standard ones) and the PDF
  (a quantities row under the line) show this period's and the to-date quantity; work entered in
  dollars before a line had a price (or a mid-job opening balance) is read back at the price and
  marked "about". Change-order lines take a unit and price but no quantity. The unit price and
  contract quantity lock once a pay app is submitted; a line with no price may still get one. GCPay's
  unit-price SOV upload (Item Number, Description, Units, Unit Description, Unit Value; a lump-sum
  line as 1 LS) downloads from the GCPay panel. Pure rules in `src/shared/unit-price.ts`. Why:
  site work, paving, utility, concrete and landscaping subcontracts are written by unit price, and
  their GCs' forms and portals ask for quantities. Next, if people ask: the quantity added by a
  change order (today a CO adds dollars), quantities in the SOV import, and stored materials by
  quantity.
- Certified payroll, part 2, hours from a time report (2026-11-26,
  certified-payroll-part-2-saved-crew claim; built as the "fill the week from a report" half): "Hours
  from a time report" in the Workers section of the certified payroll page reads a CSV with one row
  per employee and day worked (QuickBooks time activities, Gusto/ADP/Paychex time-card detail, a
  payroll-by-job report with a work date) in the browser. Header found under title lines, columns
  matched by name and changeable (work date, employee or last/first name columns, job, total or
  regular hours, overtime hours, pay type, classification); the job preselected by name. Each day's
  straight time and overtime go on that day of the week ending on the form's date; overtime comes
  out of total hours, or from a pay type (overtime, OT, 1.5x); double time (DT, 2x) is left out and listed per worker, since the form's overtime row has one rate (2026-11-26, private PR after #289); holiday, vacation, PTO,
  sick and other non-work pay types are left out and named. A date column headed pay date, check
  date, period end or week ending is refused (it cannot say which day the hours were worked, and
  spreading them would invent them); a plain "Date" with every row on one day is warned about; a
  day over 24 hours, an hour that does not read and OT above total are listed and block the fill.
  Workers are matched by last and first name (any case): their rows keep classification and rates,
  hours are replaced, a typed gross on a changed row is cleared; a new classification gets a row;
  a name not on the form is added (ID, rates to type); the empty starter worker is dropped; workers
  with no hours in the report are kept at zero and named. Rates, deductions and gross are never
  read. Nothing is sent: the file stays in the browser like the rest of the page (Privacy Policy
  sentence added; not a change in substance, so no POLICY_VERSION bump).
  `src/shared/certified-payroll-import.ts`, `src/client/components/timesheet-import.tsx`; tests
  `src/shared/certified-payroll-import.test.ts`, `test/unit/timesheet-import.test.tsx`. Why: the
  hours by day are the slowest part of the weekly WH-347 and already sit in the sub's time or
  payroll system. Saving the crew on the server stays an "if people ask" item: the page's promise
  is that workers' names and ID numbers are not stored.

- Certified payroll, part 3a: California DIR eCPR XML (2026-11-26, certified-payroll-ca-dir-ecpr,
  every plan). A "California public work" section on the certified payroll page makes the same week
  as the eCPR file (schema 2.0) the DIR Public Works portal takes; DIR accepts version 1 files only
  until 13 January 2027 (V2 FAQ), so every California prevailing-wage contractor's payroll software
  has to move by then. Read from dir.ca.gov on 2026-11-26: the XSD, the commented blank file, the
  sample, "eCPR XML Guidelines V2" and the FAQ. Adds what DIR asks and the WH-347 does not: the
  PWCR (10 digits) and DIR project ID, the awarding body, a statement of non-performance (no
  employees in the file), each worker's middle name, home address, full SSN or ITIN, check number
  or CASH, travel and subsistence and notes, each row's craft, apprentice period (1-10, read from
  the WH-347 level text when it starts with one) and doubletime hours and rate. Deductions are split,
  never re-totalled: state tax out of the WH-347 withholding, SDI, fund admin, savings and dues out
  of its "other", so the PDF and the XML carry the same deductions and net. Fringe: each plan's
  hourly credit under the DIR category picked per plan (guessed from its type), cash in lieu under
  "other" paid to the employee, and a box for "no fringe recorded means paid in the wage" (DIR
  requires one of the two paid flags). Checks DIR's upload rules (lengths, patterns, unique SSNs,
  24 hours a day with doubletime, a period for every apprentice, 500 employees) and the
  source-of-truth totals it stores unchecked. Doubletime is added to gross in the XML only (the
  WH-347 has no doubletime column), with a warning saying so. Built in the browser: SSNs and ITINs
  are held in the page's memory only, never saved in the draft or sent to the Worker; the other
  extras are saved with the draft (Privacy Policy sentence added; data stays on the device, so no
  POLICY_VERSION bump). The output validates against DIR's XSD with xmllint (the XSD is DIR's file
  and not vendored: `ECPR_XSD=<path> pnpm test:unit` runs that check). `src/shared/ca-ecpr.ts`,
  `src/client/components/ca-ecpr-section.tsx`; tests `src/shared/ca-ecpr.test.ts`,
  `test/unit/certified-payroll-page.test.tsx`. Next, if California customers ask: import the
  addresses and SSNs from a payroll export instead of typing them each session, and the portal's
  draft-upload errors checked against a real upload (DIR's classification names are not published:
  an unrecognized one becomes "Other").

- Certified payroll, part 3b: New York NYSDOL bulk-upload XML (2026-11-27, certified-payroll-ny-nysdol-xml,
  every plan). A "New York public work" section on the certified payroll page makes the same week
  as the XML file the NYSDOL Certified Payroll portal takes by bulk upload (electronic filing required
  for Article 8 public work since 1 January 2026). Read from dol.ny.gov on 2026-11-27: the XSD
  ("Version 2.0", NYDOL_CertPayroll UPDATED.xsd), the sample, the Bulk Upload Formatting Guide and its
  XML Work Classification List (261 names, vendored as `src/shared/ny-classifications.ts`; the portal
  rejects any other name). Adds what NYSDOL asks and the WH-347 does not: the PRC number (10
  characters), the worker's address with the state spelled out (two letters are expanded), the SSN's
  last four (from the WH-347 ID no. when it is four digits) or else the date of birth, never both, the
  New York registered-apprentice flag (from RA, changeable), a classification from the list per row
  (hyphen/en-dash and case near misses matched to the list's spelling), deductions by type (state and
  local tax out of the withholding, disability/PFL and dues out of "other", the rest under the
  WH-347's description) and supplements per classification by NYSDOL type (guessed from the plan,
  changeable; overtime rate the same or time and a half per plan; cash in lieu as "Other Benefit
  (Type)" with an explanation). Checks the XSD's limits (lengths, 999.99 wage rates, 9,999.99 per
  deduction, 10 deductions, 50 supplements, 500 employees) and the guide's common errors (duplicate
  employee, both identifiers). Gross in the file is the WH-347's 7B and net its column 9, so they
  agree with the PDF. Dates of birth are held in the page's memory only; the other extras are saved
  with the draft in the browser (Privacy Policy sentence added; data stays on the device, so no
  POLICY_VERSION bump). Output validates against NYSDOL's XSD with xmllint (`NY_CPR_XSD=<path> pnpm
  test:unit`; the XSD is NYSDOL's file and not vendored). `src/shared/ny-cpr.ts`,
  `src/client/components/ny-cpr-section.tsx`; tests `src/shared/ny-cpr.test.ts`,
  `test/unit/certified-payroll-page.test.tsx`. Next, if New York customers ask: a real test upload's
  errors checked, and the classification list refreshed when NYSDOL republishes it.

- Certified payroll, part 3c: Washington L&I PWIA XML (2026-11-27, certified-payroll-wa-lni-xml, every
  plan). A "Washington public works" section on the certified payroll page makes the same week as the
  XML file L&I's Prevailing Wage Intent and Affidavit system takes ("Submit Payroll in XML File";
  online filing at least monthly on all public works). Read on 2026-11-27: L&I's schema
  (`lni.wa.gov/licensing-permits/_docs/xmlschema.xsd`, last modified 2020-06-23; the link is in
  LCPtracker's WA guide, the PWIA portal links it behind a login), the XML Payroll Upload Guide
  (January 2020) and the trade code list the schema links ("CP Trade Codes + Description.xlsx", 99
  codes, the same set as the schema's patterns; vendored with the schema's 39 counties as
  `src/shared/wa-codes.ts`). Adds what L&I asks and the WH-347 does not: the Intent ID, the full SSN
  (held in page memory only, checked against the SSA's never-issued patterns the schema documents,
  duplicates refused), the home address (two-letter state), per row the trade code and county (the
  job's or the row's own, matched case-insensitively and written in Title Case as the guide asks)
  and L&I's job classification (default the WH-347's), the apprentice's ARTS ID, state (WA/OR/MT/AK),
  occupation, step and step hours for RA rows (no jobClass, as the schema says), fringe plans into
  L&I's five fixed benefit fields by type (guessed, changeable; plans of one type add up; other plans
  and cash in lieu as named tradeBenefits), a per-row "overtime is double time" switch, optional
  gender/ethnicity/veteran status, and a no-work week (noWorkPerformFlag, no employees; next week
  clears it). Obsolete elements (WageId, apprentice program IDs) are left out, as the guide asks.
  Gross pay is the WH-347's 7B, FICA and withholding its own, "other" under its description, so the
  PDF and the XML agree. Output validates against L&I's schema with xmllint (`WA_CPR_XSD=<path> pnpm
  test:unit`; the schema is L&I's file and not vendored). Privacy Policy sentence added (data stays
  on the device, no POLICY_VERSION bump). `src/shared/wa-cpr.ts`,
  `src/client/components/wa-cpr-section.tsx`; tests `src/shared/wa-cpr.test.ts`,
  `test/unit/certified-payroll-page.test.tsx`. Next, if Washington customers ask: a real PWIA upload's
  step 4 and 5 messages checked, several weeks in one file (the schema allows it), and an amendment
  flag.

- Certified payroll, part 3d: Illinois IDOL Certified Transcript of Payroll CSV (2026-11-27,
  certified-payroll-il-ctp-upload, every plan). An "Illinois public works" section on the certified
  payroll page makes the same week as the CSV the IDOL CTP portal takes by Full Import, in the 102
  columns of IDOL's own template (`Full-CTP-Upload.xlsx` on labor.illinois.gov, read 2026-11-27, its
  misspelt "Wednsday"/"Satday" headers and repeated names kept, since the portal wants the template's
  column names and order). One row per worker per classification (IDOL FAQ 7); each day's hours
  under its own weekday whatever day the week ends (FAQ 13); hours on other projects that week as
  the "non-prevailing" columns, their gross as 7B less 7A, net split by gross unless typed; fringe
  credits by IDOL's five hourly columns (guessed from the plan, changeable); double time, AddOT15 and
  AddOT20 where typed; dates MM/DD/YYYY as the training slides show. Checks the slides' required
  fields (project county, contractor contact, phone and email, the public body). Race, ethnicity,
  gender and veteran status (asked by the Act; FAQ 15) are held in the page's memory only; the other
  extras are saved with the draft in the browser (Privacy Policy sentence added; no POLICY_VERSION
  bump, as for New York). `src/shared/il-ctp.ts`, `src/client/components/il-ctp-section.tsx`; tests
  `src/shared/il-ctp.test.ts`, `test/unit/certified-payroll-page.test.tsx`. Not yet checked against
  a real upload: IDOL's template does not list the race, ethnicity and gender values its portal
  accepts (its sample row has "Chinese" / "Y" / "M"), so those are typed as the worker gives them.
  Next, if Illinois customers ask: the accepted values from a real upload's errors, and IDOL's
  classification names offered as a list from the county's rate sheet.

- Certified payroll, part 3e: New Jersey MW-562 for the NJ Wage Hub (2026-11-27, certified-payroll-nj-mw562,
  every plan). A "New Jersey public works" section on the certified payroll page fills NJDOL's own fillable
  MW-562 (revision 2/25) with the same week; the NJ Wage Hub takes "an electronically filled out MW-562"
  dropped into its Add Certified Payroll window (NJDOL's Contractor User Guide, 03/06/2026, Part 6 C;
  online submission required on all public works since August 2024, P.L. 2023, c.138). Why the PDF and
  not the Hub's CSV template: `njwages.nj.gov` (where the template zip lives) answered 403 from this
  session, directly and through the Internet Archive, while the MW-562 on `www.nj.gov` (the file the
  Wage Hub FAQ links as "the latest version") downloaded. The form is NJDOL's and is not kept here: the
  contractor downloads the blank from NJDOL's link and chooses it, and the browser fills it
  (`src/shared/pdf/form-fill.ts`, a general AcroForm filler on the existing PDF reader: fields by
  qualified name, text and check boxes, an incremental update with its own xref table or stream, an
  appearance stream per filled field plus /NeedAppearances; refuses encrypted or damaged forms, unknown
  names and values past MaxLen). The form's 555 field names are irregular row to row, so
  `scripts/nj-mw562-fields.py` maps them by position into `src/shared/nj-mw562-fields.ts`; a chosen file
  whose fields differ is refused with a message (`mw562Problem`). Adds what the MW-562 asks and the
  WH-347 does not: FEIN, NJ public works contractor registration number, the date wages were paid, per
  worker the address, sex (M/F/N), race (the form's key) and ethnicity (H/N), the NJ income tax split
  out of the WH-347 withholding (federal is the rest), an optional job title; fringe credits go to
  section 4(c) one row per worker by the form's benefit types (health, vacation/holiday, training,
  pension, other by name), boxes 4(a)/4(b) from funded plans and cash in lieu. The electronic-signature
  box is ticked only when the contractor ticks "I sign electronically" (with today's date). Refused: a
  week not ending on Saturday (the form's columns run Sunday to Saturday) and more than 10 rows (the Hub
  keeps only the last submission for a week, so a second sheet would replace the first). Checked on
  NJDOL's real file (`NJ_MW562=<path> pnpm test:unit`; `NJ_MW562_OUT` writes the filled copy): values
  read back by our reader and by pypdf, pages rendered with poppler. Not yet tried on a live Wage Hub
  upload. `src/shared/nj-cpr.ts`, `src/client/components/nj-cpr-section.tsx`; tests
  `src/shared/nj-cpr.test.ts`, `src/shared/pdf/form-fill.test.ts`, `test/unit/certified-payroll-page.test.tsx`.
  Next, if New Jersey customers ask: what a real upload reads back (and whether blank day cells need a 0),
  the Hub's CSV template once njwages.nj.gov answers (for crews past 10 rows), and more than one sheet a week if the Hub ever keeps them all.

- Certified payroll, part 3f: Oregon public works due dates and the 25% hold (2026-11-27,
  certified-payroll-oregon-wh38, every plan). Oregon takes no state upload: each contractor files a
  certified statement for each week with the public agency, monthly "by the fifth business day of the
  following month" (ORS 279C.845(4)), and a late filing lets the next tier up hold 25% of what was earned
  (the agency from the prime, (7); the prime from a first-tier sub, (8)); OAR 839-025-0010(4)-(6) counts
  it on the unpaid amount earned since the last filing, on top of other retainage, released within 14 days
  of filing. An "Oregon public works" section on the certified payroll page dates the week on screen: the
  month it files with (a split week goes with the earlier month, the later date named too, since the
  statute does not say), the due date counted Monday to Friday less ORS 187.010's holidays (with (2)'s
  Saturday/Sunday shifts; Governor-appointed days unknown, which can only make a date earlier), the
  holidays it skipped and the days left; the prime / first-tier / lower-tier choice (defaulting from the
  payroll's prime/sub), the 25% at stake on an amount typed, and the release date once a filing date is
  entered; what BOLI wants with a WH-347 (the WH-38's signed certification, OAR 839-025-0010(3)(a); each
  worker's address, (3); fringe by plan; the Enhanced WH-38's demographics on a qualifying agency's
  contract over $3 million). It does not print the WH-38: `WH-38 2.19.25.pdf`, which BOLI's handbook
  links, answered with an HTML page from this session. Sources read 2026-11-27 on oregonlegislature.gov
  (ORS 279C.845, 187.010), secure.sos.state.or.us (OAR 839-025-0010) and oregon.gov/boli (PWR Laws
  Handbook, 6.5.26 edition). Saved with the draft in the browser; nothing sent to the server.
  `src/shared/or-pwr.ts` (dates worked by hand in `or-pwr.test.ts`), `src/client/components/or-pwr-section.tsx`,
  `test/unit/certified-payroll-page.test.tsx`. Front door: certified-payroll-calculator's
  `oregon-certified-payroll-wh38-due-dates.html` with the 2027 due-date table. Next, if Oregon customers
  ask: the WH-38 filled once BOLI's file downloads, the hold on the cash report for a prime's subs who
  have not filed, and the apprenticeship utilization share on enhanced reporting jobs.

- State coverage in the owner's metrics (2026-11-29, state-coverage-metrics): `GET /api/admin/metrics`
  now carries `coverage`, one row per rule set and state the jobs name: lien-deadline for a private
  job, bond-claim and retainage-cap for a state or local public job (federal jobs are under the
  Miller Act everywhere and are not counted), each with jobs, companies, paying companies and
  whether PayApps has that state's rules. Uncovered rows with companies on them sort first, so the
  dozen state items below that wait "if contractors ask" (bond claims in AR, CT, GA, HI, IN, MS, NH,
  NM, TN, VT, WV, WI; more lien deadline and retainage cap states) can be picked by a count instead
  of a guess. Cross-tenant, so it selects ids, the two-letter state, the public-owner kind and plan
  status only (a test checks a job's name never appears). Contract: `Coverage` in
  `packages/admin-metrics`; code `src/worker/services/admin/coverage.ts`. Next: show it in the
  owner console beside the activation table, and name the top uncovered state in the weekly
  owner summary, once a real company is counted.
- Getting started, part 5 (2026-11-26): where companies stall, in the owner's metrics.
  `GET /api/admin/metrics` now carries `activation`: for every company, and for those that signed
  up inside the window, how many reached each checklist step (job, schedule of values, pay
  application, sent, paid, plus the two optional ones) and how many are stuck on each required step
  (the first one not done), decided by the same `gettingStarted()` rules the company's own checklist
  uses, the sample job excluded. Cross-tenant, so it selects ids, statuses and counts only (a test
  checks a job's and GC's names never appear in the answer). The owner console shows it as a
  "Getting started" table under the product's card. Contract: `ActivationFunnel` in
  `packages/admin-metrics` (optional, so other products send nothing until they have steps); code
  `services/admin/activation.ts`. Why: the onboarding emails (parts 2 to 4) exist to move people
  past a step; this is how the owner sees which step to fix first once strangers sign up.
- Sign-ups by source (2026-11-27, signup-source): which of our pages brings accounts that bill. The
  42 pay-app guides, the free construction tools and the marketing site link to
  `/?signup&from=<page>`; until now the app read `signup` and dropped `from`. The browser keeps the
  first `from` in local storage (14 days; sign-up usually finishes in another tab through the
  confirmation email), posts it once after sign-in (`POST /api/me/signup-source`), and the account
  keeps it in `signup_source` (one row per user, only while the account is under 14 days old, never
  replaced). Only our own page names in shape (`[a-z0-9._/-]`, no `..`, at most 80) are taken:
  never a URL, a referrer header or a cookie; nothing is kept under Do Not Track or Global Privacy
  Control. `GET /api/admin/metrics` carries `sources`: per page,
  sign-ups (all and in the window), verified, with a company, whose company sent a pay application
  on a real job, and paying now, with "(none)" last; ids, statuses and page names only (a test
  checks job, GC and email never appear). Privacy Policy says so (`POLICY_VERSION` 2026-11-27.5).
  Contract: `SignupSources` in `packages/admin-metrics` (optional). Code `shared/signup-source.ts`,
  `client/lib/signup-source.ts`, `services/signup-source.ts`, `services/admin/sources.ts`. Next:
  the owner console (private-monorepo) shows `sources` as a table next to "Getting started"; until
  then it is in the JSON the agents' `ADMIN_METRICS_TOKEN` reads.
- RFI log (2026-11-26, every plan, rfi-log): requests for information to the GC, numbered per job
  (one past the highest used; a deleted number is not reused), with the subject, the question, the
  sheet/detail/spec reference, the contractor's proposed solution, the date sent, the response date
  (offered seven calendar days after the date sent and editable, since subcontracts differ), and
  the answer with who gave it and when. Cost and time impact each none, possible or yes (null: not
  stated). Status for today: not sent, open, overdue (its response date has passed) or answered,
  with days outstanding and days overdue; an answered RFI with a cost or time impact and no change
  order linked is flagged "needs a change order" until one on the same job is picked (deleting the
  change order unlinks it). Each RFI prints as a PDF (our layout; a blank response box with
  "responded by" and impact tick boxes until answered, then the answer) with an email draft to the
  GC's PM to send it or chase it past due; the log downloads as CSV. Table `rfis` (migration 0056),
  `src/shared/rfi.ts` (pure rules), `services/payapps/rfis.ts`, `routes/org/rfis.ts` at
  `/api/orgs/:orgId/projects/:projectId/rfis`, `components/rfis.tsx` on the job page. Why: RFIs are
  where a sub's unpriced extra work starts (an answer that adds scope) and the bet's suite grows
  into RFIs (portfolio bets.md, #1).
- RFIs, part 2a: RFI events in the job history (2026-11-26, every plan, rfis-part-2-history):
  entered (with the date sent, or "not sent yet"), sent and date-sent cleared, answered (with who
  answered, as entered) and the answer date changed or cleared, a change order linked, relinked or
  unlinked (by its number), any other field changed (named, with the new response due date), and
  deleted (number and subject kept). Each is a `job_events` row with the RFI as subject, written by
  `routes/org/rfis.ts` after the change succeeds and never for the sample job; the job history
  CSV's "About" column reads "RFI 001". The diff is pure (`rfiEvents` in `src/shared/job-history.ts`).
  A change order deleted while linked unlinks the RFI without an RFI row (its own deletion row is
  there). Why: when an answer added scope, the dispute is over when the RFI went out and when the
  GC answered; the log keeps today's dates, the history keeps who entered which date and when.

- Submittal log, part 1 (2026-11-26): per job, numbered submittals (spec section, type, the
  GC's own number), sent, required-back and returned dates, the GC's action, and resubmittals as
  the next revision with the first one kept on the log. From a needed-on-site date, a lead time and
  review days it works back the last day to send each one and flags late-to-send, overdue-back and
  delivery-at-risk submittals; a CSV of the log with those columns. On every plan; migration 0057;
  `src/shared/submittals.ts`, docs/SUBMITTALS.md. Why: approval of shop drawings and product data
  gates material release for every specialty sub, and a late one is the commonest way a lead time
  turns into a schedule claim against the sub.

- RFIs, part 2, overdue across jobs (2026-11-26, every plan, rfis-part-2-overdue): RFIs sent and
  past the response date entered for them, with no answer, on the company's active jobs are listed
  in the weekly email (most days overdue first, ten by name and the rest counted, each linked to its
  job's RFI log at `#rfis`; an overdue RFI alone is enough to send the email, the sample job is left
  out) and in a box on the projects page. Only entered dates decide it: an RFI with no response date
  is never overdue. `overdueRfis` in `src/shared/rfi.ts`, `companyRfiInputs` in
  `services/payapps/rfis.ts`, `GET /api/orgs/:orgId/rfis/overdue` (`routes/org/company-rfis.ts`),
  `OverdueRfisAlert` in `components/rfis.tsx`. No migration. Why: a late answer holds the work it
  covers and is the usual start of a delay claim or a change order, and a sub with ten jobs does not
  open ten RFI logs to find it.
- RFIs, part 2d: a change order started from an answered RFI (2026-11-26, every plan,
  rfis-part-2-change-order-from-rfi): an answered RFI with no change order linked shows "Start a
  change order" on its row and in its details. It fills the change order form with "RFI 004:
  <subject>" (cut to the 300 characters a new schedule-of-values line takes) and scrolls to it; the
  contractor picks the line and enters the amount and days, since nothing is priced for them.
  Saving sends `rfiId` with `POST .../change-orders`, which checks the RFI first (on this job, 404
  otherwise; answered, 400; not already priced, 409) so a refused link creates no change order, then
  links it and writes "change order created" and "RFI linked to CO" to the job history.
  `canStartChangeOrder` and `changeOrderDraftFromRfi` in `src/shared/rfi.ts`. No migration. Why:
  the money a sub most often loses on RFIs is the extra work an answer asked for that nobody priced,
  and the step between "answered" and "change order sent" is where it gets dropped.
- RFIs, part 3: the RFI's answer and files carried onto the change order request (2026-11-28, every
  plan, rfi-answer-on-change-order): a change order that RFIs are linked to prints "Based on RFI"
  under its scope, each RFI by number with its subject, who answered and when (or "Not answered
  yet"), and the first eight lines of the answer (the rest is in the RFI itself). The request's
  "Backup attached" list adds, after the change order's own files, each RFI as "RFI 003: question
  and answer" and every file kept with it, the GC's response included, since the response is what
  the change order rests on; "PDF + backup" merges the same entries in the same order (the RFI PDF
  made fresh, then its files). An RFI unlinked from the change order drops out of both.
  `rfiBackup` in `src/shared/change-order-request.ts`, `rfisForChangeOrder` in
  `services/payapps/rfis.ts`, `buildChangeOrderPacket` in `services/payapps/packet.ts`. No
  migration. Why: a GC's PM reviewing a change order asks "where did this scope come from?"; the
  answer that asked for the work, on the request and in the packet, saves a round of email and the
  week it costs before the change order is signed and billable.

- Submittal transmittal (2026-11-26): a cover sheet PDF per submittal, every member, every plan:
  to the GC and PM, from the company, dated the sent day (or the print day), what is enclosed, the
  action requested as checkboxes (picked on the page; record for close-out documents and approval
  otherwise), the return-by date, the needed-on-site date and lead time, the revision it replaces
  with the GC's action on it, remarks, and a reviewer's stamp box. No migration;
  `services/export/submittal-transmittal-pdf.ts`, docs/SUBMITTALS.md. Why: a sub sends every
  submittal under a transmittal, and one that states the needed-on-site date puts the reviewer on
  notice of the schedule, which is the record a sub needs if a late review becomes a delay claim.

- RFI files (2026-11-26, every plan, rfis-part-2-attachments): each RFI keeps its own files, the
  marked-up sheet or detail the question is about, photos of the condition, and the response that
  comes back (a sketch, an ASI, the RFI returned answered). "Files" on the RFI's row opens the same
  panel as a change order's (`GET/POST .../projects/:id/rfis/:rfiId/attachments`,
  `GET/DELETE .../attachments/:fileId`; every member reads, editors add and delete), with a count on
  the row. The RFI PDF lists the files sent with it under "Attached" (name and kind; the response is
  left out, being the GC's), and "PDF + files" (`.../rfis/:rfiId/packet.pdf`) is the RFI, an index
  and those files in one PDF, through the same packet code as a change order. Same type allow-list,
  15 MB a file, 20 an RFI, one storage limit per plan counted across every kind of file. Each file
  added or removed is a job history row ("RFI 001: file attached, ..."). Deleting the RFI or the job
  clears its stored objects. Table `rfi_files` (migration 0058), `services/payapps/rfi-files.ts`,
  `RFI_CATEGORY_LABELS` in `src/shared/attachments.ts`. Why: an RFI about a clash is read against
  the marked-up sheet, and the GC answers with a sketch; a sub that keeps both with the RFI has the
  record in one place when the answer becomes a change order or a delay claim.

- Submittals to chase across jobs (2026-11-26, every plan, submittals-part-2-overdue): the
  newest revision of each submittal on the company's active jobs that is overdue back from the GC,
  late to send for the material to arrive on time, or returned for resubmittal with no next
  revision entered, delivery-at-risk first, then most days late. Listed in the weekly email
  ("Submittals to chase", ten by name and the rest counted, each linked to its job's submittal log;
  one alone is enough to send the email, the sample job left out) and in a box on the projects
  page (the browser's date, so it turns over at the user's midnight). Only typed dates decide it.
  `submittalsToChase` in `src/shared/submittals.ts`, `companySubmittalInputs` in
  `services/payapps/submittals.ts`, `GET /api/orgs/:orgId/submittals/to-chase`
  (`routes/org/company-submittals.ts`), `SubmittalsToChaseAlert` in
  `components/submittals-to-chase.tsx`. No migration. Why: a sub with ten jobs does not open ten
  logs to find the shop drawing that is holding a material release.
- **Submittals, part 2c: files with a submittal** (2026-11-26, submittals-part-2-attachments). Each
  revision keeps its own files: product data, shop drawings, sample photos and the stamped copy
  returned, under the same rules and company storage limit as pay-app files. The transmittal lists
  every file but the returned copy under "Files enclosed", and "With files" (`packet.pdf`) is the
  transmittal, an index and those files as one PDF, through the pay app's packet code.
  `submittal_files` (migration 0059), `services/payapps/submittal-files.ts`, routes in
  `routes/org/submittals.ts`, a Files row on the submittal log (`AttachmentsPanel`, holder
  `submittal`). Why: a sub sends the reviewer the transmittal and the drawings together; keeping
  them apart meant a second tool for the part the GC actually reviews.
- **Submittals, part 3a: a register imported from the GC's register or the spec sections**
  (2026-11-26, submittals-part-3-register-import, every plan). "Import from the register or the
  spec" reads, in the browser, the GC's register (.xlsx, CSV or a printed PDF: spec section, number,
  title, type, due and on-site dates, lead and review times in calendar days or weeks) or the spec
  sections' SUBMITTALS articles (each lettered paragraph a row, typed from its label, the
  procedures section left out), shows the rows to check, and adds the kept ones as the next numbers
  in one transaction. Business-day times, unreadable dates and unknown types stay in the notes,
  never guessed; rows already on the log are unticked. `src/shared/submittal-import.ts`,
  `submittal-import-file.ts`, `POST .../submittals/import`, `components/submittal-import.tsx`,
  docs/SUBMITTALS.md. No migration. Why: a sub's first hour on a job is typing the spec's
  submittal list into a log by hand; the spec already lists every one.
- **Submittals, part 3c: the spec reader** (2026-11-26, submittals-part-3-spec-register). The
  import's spec path now runs on `src/shared/spec-submittals.ts`. It reads federal UFGS sections'
  `SD-nn` lists as well as SectionFormat articles, reads up to 400 pages per PDF (`extractText`
  takes `maxPages` and reports the file's page count), drops running headers and footers by where
  they sit on the page, and leaves all of Division 01 out. Measured on the 54 trade sections of the
  2019 UFGS package: 865 of 869 tagged items found, none extra (docs/SUBMITTALS.md).

- **Submittals, part 3b: the returned stamp read from the PDF** (2026-11-26,
  submittals-part-3-returned-stamp). "Read the stamp" in a submittal's edit form reads the
  reviewer's action and date from the stamped copy (an attached one, or a PDF picked from the
  computer), in the browser, and fills Returned and GC's action for the user to save. Reads stamp
  annotations (Bluebeam, Acrobat: `extractText(..., { annotations: true })` in `@shared/pdf/text`
  now runs each stamp's appearance stream into page coordinates) and stamps flattened into the page;
  the ticked box when the tick is text; the labelled date, else the annotation's placed date. Says
  so, and fills nothing, for drawn ticks, disagreeing stamps, several dates, a date outside the
  submittal's window, or a scan. `src/shared/submittal-stamp.ts`, `components/stamp-reader.tsx`,
  docs/SUBMITTALS.md "Reading the stamp". Why: the stamped copy is the one record of what came
  back, and typing its action and date off it is the chore left after part 2 attached it.

- **Punch list, part 1** (2026-11-26, every plan, punch-list): per job, the items the GC, architect,
  owner or an inspector listed at a walk-through (or the sub's own walk), numbered P-001 on (one past
  the highest on the list), with the location, who listed it, the dates listed and due, when it was
  fixed and by whom, and when the GC accepted it and who. Status for today: open, overdue (its due
  date has passed), done and awaiting back-check, accepted, or "not ours" with the reason (another
  trade's work, built as drawn), which keeps it out of the count until the GC accepts it. The
  summary counts each and the accepted share of the items that count; when every one is accepted
  the job page says so, with the note that many subcontracts release retainage once the punch list
  and close-out documents are in. A list pasted from the GC's email is read one item per line
  (numbering dropped, the location split off before a tab, " - " or ": ", nothing else guessed) and
  added all or nothing (`POST .../punch-list/bulk`, a date problem names its line). "Fixed today" and
  "Accepted today" on each row; one back-check email draft to the GC's PM lists every fixed item and
  how many are still open. The list prints as a landscape PDF (all, or `?only=open` for what is
  left) with a column for the GC's initials, and as CSV. Table `punch_items` (migration 0061),
  `src/shared/punch-list.ts` (pure rules), `services/payapps/punch-list.ts`,
  `routes/org/punch-list.ts` at `/api/orgs/:orgId/projects/:projectId/punch-list`,
  `services/export/punch-list-export.ts`, `components/punch-list.tsx` on the job page; privacy
  policy 2026-11-26.17 names the items. Why: close-out is where a sub's retainage (often 5-10% of
  the contract) waits, and the punch list is the usual gate; Procore, Buildertrend and Contractor
  Foreman all carry one, and the bet's suite grows into it (portfolio bets.md, #1).
- **Punch list, part 2a: photos per item** (2026-11-28, every plan, punch-list-photos): each punch
  item keeps up to 10 files, "Before: the item as listed", "After: the item fixed" and the GC's
  marked-up sheet (the stored categories photo, signed and backup; `PUNCH_CATEGORY_LABELS`), taken
  with the phone's camera from a "Photos (n)" link on the row. Same rules as the RFI files: type from
  the extension allow-list, downloads as attachments with nosniff, the company's one storage limit,
  objects under `orgs/{org}/projects/{job}/punch/{item}/` cleared when the item or the job goes.
  The list's DTO, CSV ("Photos kept") and PDF ("(2 photos kept)") carry the count; each photo added
  or removed is a job-history row ("Punch item P-004: photo attached, ..."). Table
  `punch_item_files` (migration 0091), `services/payapps/punch-item-files.ts`, routes under
  `/punch-list/:itemId/attachments`; privacy policy 2026-11-28.1 names the photos. Why: before and
  after photos are what settles a back-check or a "not ours" dispute, and every competing punch tool
  (Procore, Buildertrend, Fieldwire) has them; the item had waited "if people ask", but a punch list
  without photos is below the bar a buyer compares against.
- **Punch list, part 2b: overdue items in the weekly email** (2026-11-28, every plan,
  punch-overdue-weekly-email): the "money to chase" email lists, per active job, the punch items past
  the due date the contractor entered and not marked fixed, accepted or "not ours": how many, the
  longest-overdue item with its location and due date, and the retainage the cash report says the job
  holds, linked to the job page's punch list, the longest overdue first, at most 10 jobs. Alone enough
  to send the email; fixed items waiting on the GC's back-check never count. Rules in
  `punchOverdueByJob` (`src/shared/punch-list.ts`), inputs from `companyPunchInputs`; the Cash page's
  preview line counts them; docs/EMAIL.md; privacy policy 2026-11-28.3. Why: the punch list gates the
  retainage release (often 5 to 10% of the contract), and the overdue item was visible only on each
  job's own page, so a PM running several jobs found it when the GC held the release.
- **Punch list, part 2c: photos in the punch list PDF** (2026-11-28, every plan, punch-list-pdf-photos):
  "PDF + photos" and "What is left + photos" next to the list's PDF links (shown once an item has a
  photo) download one PDF: the punch list, an index, then each printed item's photos in item order,
  before, after, the marked-up sheet, then other, oldest first within each, each named on the index
  as "P-004 (Room 104): Before". The "what is left" packet keeps only the items still to fix or awaiting
  back-check and their photos. Same packet rules as the daily report and T&M packets (JPEG/PNG one to
  a page, PDFs as uploaded, a file over the size budget or unreadable listed as left out). Route
  `GET .../punch-list/punch-list-with-photos.pdf[?only=open]`, `buildPunchListPacket` and
  `punchPacketFiles` in `services/payapps/packet.ts`. Why: the GC walks the back-check from one
  document, and a "not ours" or "already fixed" item is settled by the photo beside its number, not a
  separate download per item.
- **Close-out, part 1** (2026-11-26, every plan, closeout-checklist): per job, the close-out documents
  the subcontract asks for, each with its kind (warranty, O&M manuals, as-builts, attic stock, final
  lien waiver, consent of surety, owner training, test and start-up reports, final inspection
  sign-off, other), where the requirement comes from ("Subcontract Exhibit D", "Spec 01 78 00"), and
  the dates due, sent and accepted (and by whom), or "not required" with the reason, which keeps it out
  of the count. "Add the standard list" adds warranty, O&M manuals, as-builts, attic stock, final
  inspection and final waiver, plus consent of surety when the job is marked bonded, skipping kinds the
  job already has (`POST .../closeout/standard`). The checklist is read with the punch list and the
  retainage on the latest pay application sent (the cash report's reading: held, and whether that
  application bills the whole contract), and lists in words what still stands between the job and its
  retainage: work left to bill, punch items not accepted, documents not sent. Once nothing does, an
  email draft to the GC's PM asks for the release, stating the amount held, the punch list's state and
  each document with its dates; it says what was delivered, never that the subcontract's conditions
  are met. Table `closeout_items` (migration 0067), `src/shared/closeout.ts` (pure rules),
  `services/payapps/closeout.ts`, `routes/org/closeout.ts` at
  `/api/orgs/:orgId/projects/:projectId/closeout`, `components/closeout.tsx` on the job page under the
  punch list; privacy policy 2026-11-26.21 names the documents; payapps-site features and llms.txt.
  Why: the punch list's own note said retainage waits on "the punch list and close-out documents", and
  only the first was tracked; retainage is often 5-10% of a subcontract and a sub's last and slowest
  money (portfolio bets.md, #1).
- **Close-out, part 2: the documents and the binder** (2026-11-26, every plan,
  closeout-part-2-documents-binder): each close-out document keeps its files under the RFI files'
  rules (the document as sent, photos such as attic stock delivered, and the GC's receipt or
  acceptance; 30 per document, the company's one storage limit, PDF and photos only, nosniff
  downloads), with "Files (n)" on each checklist row. "Download the close-out binder" makes one PDF
  for the GC (`GET .../closeout/binder.pdf`): a close-out transmittal listing every document with
  its kind, where it is required and the dates due, sent and accepted (or "not required" with the
  reason), numbered, then the files enclosed; an index; then each required document's files in
  checklist order (not the GC's receipt, not a not-required document's files). The transmittal lists
  what is enclosed; it never says close-out is complete. Adding and removing a file writes the job
  history. Table `closeout_files` (migration 0070), `services/payapps/closeout-files.ts`,
  `services/export/closeout-transmittal-pdf.ts`, `buildCloseoutBinder` in `services/payapps/packet.ts`,
  routes in `routes/org/closeout.ts`; privacy policy 2026-11-26.23 names close-out files;
  payapps-site features and llms.txt. Why: a GC's close-out is a stack of documents, and the sub's
  retainage waits on getting all of them to the GC in one delivery it can check off; Procore and
  Buildertrend keep close-out documents with files, and part 1 tracked only their dates
  (portfolio bets.md, #1).
- **Close-out, part 4: the checklist's events in the job history** (2026-12-01, every plan,
  closeout-history-events): adding a close-out document, the standard list (one row naming what it
  added), and each change now write the job history, as RFIs do: sent to the GC (and a re-dated or
  cleared sent date, with the date it replaced), accepted by the GC and by whom (a new name on the
  same day is its own row), acceptance taken off, marked not required with the reason, required
  again (with the reason it had), removal from the checklist, and any other field as one "changed"
  row naming the fields (name, kind, where it is required, due date, note). Values sent back
  unchanged write nothing; the sample job writes nothing. Rules in `closeoutEvents`
  (`src/shared/job-history.ts`, pure, `src/shared/job-history-closeout.test.ts`); the route reads
  the document before and after (`getCloseoutItem`), `routes/org/closeout.ts`; worker test in
  `test/worker/closeout.test.ts`. Why: retainage is the sub's last and slowest money, and a GC that
  says a warranty letter or the as-builts never arrived is answered by when it was sent, when and by
  whom it was accepted, and who marked a document not required and why; until now the history kept
  only the files (portfolio bets.md, #1).
- **Close-out, part 3: retainage waiting on close-out** (2026-11-27, every plan,
  closeout-part-3-cash-report): on the cash report, a finished job with retainage held now reads its
  close-out checklist with its punch list (the job page's `closeoutReadiness`). While punch items or
  documents are open, its next step says "waiting on close-out" and names them (2 punch list items
  not accepted, 1 document still to send); once nothing is, it says the checklist is in and points
  to the release request drafted there. A new total, `retainageWaitingOnCloseoutCents`, splits the
  "Retainage on finished jobs" tile and the weekly email's retainage line into what can be asked for
  now and what waits on close-out; the CSV gets a "Retainage waiting on close-out" column. A job
  with neither list started keeps the plain "bill the retainage" step, so a company that does not
  keep the checklist is not told its money waits on one. Two queries per company
  (`closeoutReadinessByJob` in `services/payapps/cash.ts`); nothing stored. Why: retainage on
  finished work is a sub's last and slowest money, and the cash report said "bill it now" on jobs
  the job page knew were not ready (portfolio bets.md, #1).
- Daily reports, part 1 (2026-11-26, every plan, daily-reports-part-1): one field log per job and day
  (`/orgs/:orgId/projects/:projectId/daily-reports`, linked from the job page): weather and high/low °F
  as typed (no weather service), hours lost to weather or a delay, crew lines (company, trade, workers,
  hours each) with workers and man-hours totalled, work performed, delays, equipment, deliveries,
  visitors and inspections, safety and notes, and who wrote and last changed it. The log counts
  reports, man-hours and days with hours lost, and lists the weekdays since the first report with none
  (through yesterday; holidays are not known, and the page says so); "New, with the crew from <date>"
  copies the latest crew and equipment. A PDF per report, one PDF for a date range (up to three
  months: a week for the GC, a month with the pay app), and the log as CSV. Table `daily_reports`
  (migration 0060), `src/shared/daily-reports.ts`, `services/payapps/daily-reports.ts`,
  `routes/org/daily-reports.ts`, `services/export/daily-report-export.ts`, `pages/daily-reports.tsx`,
  docs/DAILY-REPORTS.md; also on the marketing site's features page and llms.txt. Why: a GC's dispute
  over a change order, a delay or a pay app turns on what happened on site that day, and the suite
  grows past billing (portfolio bets.md, #1); daily logs are a standard module of the construction suites
  the bet compares against.
- Daily reports, part 3a (2026-11-27, every plan, daily-reports-part-3-missing-weekdays): the weekly
  email's "Weekdays without a daily report": each active job with weekdays missing from its log in the
  7 days before the email, among jobs with a report in the 14 days through it, most days first, 10
  listed and the rest counted, each linked to the job's log; the summary line counts the days and
  jobs and the cash page's preview names them. Never enough alone to send the email (a sub is often
  not on site every weekday). `dailyReportGaps` in `src/shared/daily-reports.ts`,
  `companyDailyReportJobs` in `services/payapps/daily-reports.ts`; docs/DAILY-REPORTS.md, "In the
  weekly email". Nothing new is stored.
- Daily reports, part 2 (2026-11-26, every plan, daily-reports-part-2-attachments): photos and files
  per report through the shared attachments panel (camera, shrink-before-upload, HEIC/WebP to JPEG),
  up to 30 per report on the plan's one storage limit, with "Photos (n)" on the log and "PDF + photos"
  (`.../daily-reports/:reportId/packet.pdf`: the report, an index, then its files, not a signed copy).
  Job history rows for each report entered, changed (fields named, a moved date with both dates) and
  deleted, and each file attached or removed. Table `daily_report_files` (migration 0065),
  `services/payapps/daily-report-files.ts`, `dailyReportEvents` in `src/shared/job-history.ts`;
  privacy policy 2026-11-26.19 names the files. Why: photos are the part of a field log a sub leans on
  in a delay or extra-work claim, and the suites it competes with (Procore, Buildertrend, Contractor
  Foreman) attach them to the daily log.
- Estimates, part 1 (2026-11-26, every plan, estimates-part-1): the bid before the job. A company's
  estimates (`/orgs/:orgId/estimates`, numbered EST-0001.. per company) priced from cost lines (labor,
  material, equipment, subcontract, other: quantity, unit, unit cost to six decimals) that roll up into
  bid items; markup set per category and sales tax the contractor pays on material added before its
  markup. Pure math in `src/shared/estimate.ts`, rounded once per bid item and category so the total is
  exactly the sum of the items and each item exactly its cost plus tax plus markup (hand-worked and
  random-line tests). Draft, sent (dated), lost and won, with the open pipeline and hit rate on the
  list; a proposal PDF for the GC with prices only (no costs or markup), includes, excludes, notes, the
  date it lapses and an acceptance block. "Won: start the job" creates the job through the normal
  paths (so the plan's active-job limit applies, and a refused job leaves the bid unwon): GC, contact,
  location and contract sum from the estimate, one schedule-of-values line per bid item at its price,
  and on Crew and up each line's job-cost budget at the item's cost with tax. A won estimate's lines are
  locked as the record of what was bid. Tests: `src/shared/estimate.test.ts`,
  `test/unit/estimates-page.test.ts`, `test/worker/estimates.test.ts` (flow, win, Free plan, roles,
  cross-tenant).
- Estimates, part 2, spreadsheet import (2026-11-26, every plan, estimates-part-2-spreadsheet-import):
  "Import from a spreadsheet" on an estimate reads a bid sheet, a supplier's quote or the takeoff's
  material list (`materialListCsv`: section as the bid item, item, size and length as the description,
  its Warning row carried into the notes) from .xlsx or CSV, or rows pasted from Excel or Google
  Sheets, in the browser (the file is never uploaded). Columns are found by header under a title block;
  a heading row with no numbers names the bid item for the lines under it when there is no bid item
  column; a sheet with a unit cost or total per category (material, labor, equipment, sub) gives one
  line per priced category. A total alone is a lump sum (1 LS); a total with a quantity gives the unit
  cost (flagged, and flagged again when the extension is a cent off); a quantity with no cost comes in
  at $0 and is flagged to be priced; totals, negatives and unreadable cells are left out with the
  reason. The kept lines go into the editor and are saved with "Save lines". Pure reader
  `src/shared/estimate-import.ts` (hand-worked tests in `estimate-import.test.ts`), panel
  `src/client/components/estimate-import.tsx`.
- Estimates, part 2, alternates (2026-11-26, every plan, estimates-part-2-alternates): any bid item can
  be an add alternate (priced on the proposal, left out of the base bid) or a deduct alternate (in the
  base bid, taken out if the GC accepts the deduction); a substitution is a deduct plus an add.
  Alternates share one numbering (Alternate No. 1, 2, ..), the page shows the base bid and what the
  adds and deducts come to, and the proposal PDF prints "Base bid" and an Alternates section with a box
  per alternate to tick. "Won: start the job" asks which alternates the GC accepted: the job's
  schedule of values is the base bid less the accepted deducts plus the accepted adds, renumbered 1..m,
  with the contract sum exactly their total; the accepted ones are kept with the won estimate. Saved
  with the lines (PUT .../lines `alternates`; left out keeps them, a renamed item's is dropped).
  Migration 0064 (`estimate_alternates`). Tests: `src/shared/estimate.test.ts` (hand-worked and
  random), `test/worker/estimates.test.ts` (flow, PDF, win with alternates, cross-tenant).
- Estimates, part 2, price list (2026-11-26, every plan, estimates-part-2-price-list): a company price
  list (`/orgs/:orgId/price-list`, linked from Estimates) of material prices, labor and equipment
  rates and sub quotes (category, description, unit, unit cost, optional code and source note), up to
  5,000 per company and one per category, description and unit (matched without case or extra
  spaces). Typed, or read from a supplier's price sheet with the estimate import's reader (in the
  browser; the file is never uploaded). On an estimate: "Add from the price list" (search by any
  word, by category) adds a line under the last bid item with the quantity left to type; "Save lines
  to the price list" adds new prices and updates matching ones (a code or note left blank keeps the
  saved one; a price given twice at different costs keeps the last and names it); "Use list prices"
  appears when lines differ from the list and sets them to it, for the person to check and save. A
  line copies the cost, so changing the list never changes a saved estimate. Table
  `price_list_items` (migration 0068), pure matching in `src/shared/price-list.ts`,
  `services/payapps/price-list.ts`, `routes/org/price-list.ts`, `pages/price-list.tsx`; privacy
  policy lists estimates and the price list. Tests: `src/shared/price-list.test.ts`,
  `test/unit/estimates-page.test.ts`, `test/worker/price-list.test.ts` (CRUD, key clash, merge over
  the D1 statement size, roles, cross-tenant). Why: estimators reprice the same few hundred items on
  every bid, and reusing a saved catalog of costs is the step from a spreadsheet to estimating
  software that the contractor suites in portfolio bets.md (#1) are compared on.
- Estimates, part 2, bid-day email (2026-11-26, every plan, estimates-part-2-bid-followup): "Email the
  proposal" on a draft estimate and "Follow up by email" on a sent one draft an email to the GC
  estimator on the estimate (greeting the GC's estimating team, recipient blank, without one), from
  the saved estimate only: the job and location, the bid due date while it is ahead, the base bid (or
  bid price) and each alternate by number with its add or deduct, and the date the proposal is open
  until as the PDF prints it (from the date sent, else today). The follow-up gives the date sent and
  the days since, asks where the bid stands, whether anything is needed and, if it went to someone
  else, the result; past the open date it says so and offers to confirm or update the pricing. No
  attachment is claimed (the person attaches the PDF), nothing is sent from PayApps, and after the
  proposal draft is copied or opened it offers "Mark sent today". Won and lost estimates get none. The
  header form now reads markups to 500%, as the API takes them (other percents stay 0 to 100%). Pure
  `src/shared/estimate-email.ts` (hand-worked tests), panel `src/client/components/estimate-email.tsx`
  (render test), `parsePercentToBps(input, maxBps)`. Why: submitting the bid and chasing it
  afterwards is the email a sub writes for every bid, and the draft starts it from the saved numbers.
- Estimates, part 2, budget by cost type (2026-11-26, Crew and up to change, every plan reads,
  estimates-part-2-cost-lines-to-job-budget): a job made from a won estimate starts each schedule-of-
  values line's budget split the way it was bid, the bid item's labor, material (with its sales tax),
  equipment, subcontract and other cost, and the job-cost page's "Budget by cost type" compares each
  type with the costs entered on the line in that type (cost to date to the report's as-of date,
  remaining, cost %; red and an issue line when a type is over, including a cost in a type the line
  was bid with none of). Any line can be split or re-split by hand ("Split by cost type"), which sets
  the line's budget to the split's sum and keeps its cost to complete; a line budget changed alone
  later shows the difference as "not split" rather than spreading it by a guessed ratio; clearing a
  line's budget clears its split. The line budget, not the split, still drives the estimate at
  completion and WIP. Table `job_cost_type_budgets` (migration 0071), pure
  `src/shared/cost-type-budget.ts`, `PUT .../job-cost/cost-type-budgets`,
  `src/client/components/cost-type-budgets.tsx`. Tests: `src/shared/cost-type-budget.test.ts`,
  `test/unit/cost-type-budgets-ui.test.tsx`, `test/worker/job-cost-types.test.ts` (save, sum, clear,
  win split, plan gate, viewer, cross-tenant). Why: subs track labor against the hours they bid more
  than anything else, and a line total hides labor running over while material comes in under;
  carrying the bid's own breakdown means nobody retypes it. Not done: estimate cost lines carried as
  purchase orders (an estimate line has no PO number to commit to), and a cost code below the cost
  type. Subcontracts from the subs' quotes are done (2026-11-28, next entry).
- Estimates, part 2, suppliers' quotes to purchase orders (2026-12-01, every plan writes the name, Crew
  and up makes the orders, estimate-supplier-quote-purchase-orders): the "material supplier's quote carried
  as a purchase order" Next item and the "estimate cost lines carried as purchase orders" Not done of the
  cost-type budgets entry, taken as table stakes (an estimating tool that turns the won bid into the job
  and its subcontracts but makes the buyer retype every supplier quote as a PO leaves the job's cost to
  come short by the material, usually its largest line). Material and equipment lines now keep a vendor
  as subcontract lines do ("Supplier", "Rental house" on the form; `VENDOR_CATEGORIES`, no migration:
  `estimate_lines.vendor` already existed). When the bid is
  won on a plan with job costing, each supplier on a bid item in the job becomes one purchase order per
  cost type on that item's schedule-of-values line: the lines' cost as bid, no markup, plus on material
  its share of the item's sales tax (item tax × the order's material / the item's material, rounded
  down with BigInt, so the orders never pass the tax the bid carried and a supplier of all the item's
  material gets exactly it), reference "Quote on EST-0007", committed the day the bid was won. The win
  panel lists them with a box to leave them off (`purchaseOrders: false`); the response counts
  `purchaseOrdersAdded`. Pure `purchaseOrdersFromEstimate` in `src/shared/estimate.ts`; inserted in
  `winEstimate` beside the subcontracts. Tests: `src/shared/estimate.test.ts` (hand-worked two-supplier
  split, one supplier exact, 200 random estimates never over the tax, alternates, $0),
  `test/unit/estimates-page.test.ts` (which categories send a vendor), `test/worker/estimates.test.ts`
  (Crew win makes a material PO with its tax and an equipment PO on the right lines; opt-out). The
  estimating page on the marketing site says so (catalogue re-exported). Not done: a supplier column
  read by the spreadsheet import (landed next entry), the PO number a
  person gives the order once placed (landed 2026-12-01, commitment-po-number-edit, below).

- Estimates, part 2, the supplier or sub read by the spreadsheet import (2026-12-01, every plan,
  estimate-import-supplier): the import now reads a "Supplier", "Vendor", "Quoted by", "Subcontractor
  name", "Rental house" or "Distributor" column into the line's vendor, and a "Supplier or sub for
  these lines" box sets one name for a file that has none (a supplier's own quote, the takeoff's
  material list); a row's own cell wins over the box. Kept on material, equipment and subcontract lines
  only (a cell on a labor or other line is left off and counted in the notes); a bid-sheet row with
  costs in two of those categories (material and sub on one row) gets no name, flagged, since one name
  cannot be both quotes' company; a name over 200 characters is shortened and flagged. The preview
  shows a "Supplier or sub" column when any line has one; the price list's import has no box (its
  items keep no supplier). From the editor the name rides the existing save, so the won bid's purchase
  orders and subcontracts (entries above) come straight from the imported file. Pure, in
  `src/shared/estimate-import.ts` (`defaultVendor` option, `vendor` field); `estimate-import.tsx`.
  Tests: `src/shared/estimate-import.test.ts` (column on three categories and off labor, the box and a
  row's own cell, the takeoff list, a two-category row, the length cap),
  `test/unit/estimate-import-supplier.test.tsx` (typed box to `onAdd`, no box on the price list). The
  estimating page on the marketing site says so (catalogue re-exported). Why: the purchase orders from
  a won bid are only as good as the supplier names on its lines, and the lines mostly arrive by import.
  Not done: matching a typed name against the suppliers already on the company's jobs (two spellings
  of one supplier make two orders, as typed names do today); landed next entry.

- Estimates, part 2, a bid's subs and suppliers matched to the company's own (2026-12-01, every plan
  sees the suggestions, Crew and up makes the commitments, estimate-vendor-match-known): the Not done
  of the entry above. A won bid's subcontracts and purchase orders now take the spelling the company
  already uses on its jobs' commitments (typed or from QuickBooks; the most used spelling first, then
  the most recent, at most 500), matched on the certificates' `vendorKey` (case, punctuation, "&" as
  "and" and suffixes such as "Inc.", "LLC" and a dotted "L.L.C." ignored), so "abc supply, inc." and
  "A.B.C. Supply Co" on two lines make one order written "ABC Supply". Within a bid the same key joins
  lines too (before, only case-blind), and a name new to the company keeps the bid's first spelling
  across every item. A different company is never merged ("ABC Supply West" stays its own), and no
  amount moves (100 random spellings total exactly what one spelling does). The editor suggests the
  known names on a line's supplier or sub box and says "On your jobs as ABC Supply; the won job uses
  that name" when a typed name will be rewritten; the win panel's preview uses the same names.
  `EstimateDetailDto.knownVendors`; pure `vendorSpeller` and `knownSpelling` in
  `src/shared/estimate.ts`, an optional `knownVendors` argument on `subcontractsFromEstimate` and
  `purchaseOrdersFromEstimate`; `knownVendors` (one grouped query) in
  `src/worker/services/payapps/estimates.ts`. Tests: `src/shared/estimate.test.ts` (spellings,
  suffix-only names, first known spelling wins, one order and one subcontract per company, the
  random no-amount-change check, the editor hint), `test/worker/estimates.test.ts` (a second won bid
  writes the first job's spellings; another company's vendors are never offered). The estimating
  page on the marketing site says so (catalogue re-exported). Why: the job-cost page, lower-tier
  waivers and certificate gaps all key on the commitment's vendor, so two spellings of one supplier
  split its spend, its waivers and its insurance check in two. Not done: the same matching when a
  person types a commitment on the job-cost page, and merging two spellings already saved.

- Subs and suppliers, two saved spellings of one company merged (2026-12-01, every member reads,
  Crew and up merges, as job costing is, vendor-spellings-merge): the second Not done of the entry
  above. A new company page, `/orgs/$orgId/vendors` ("Subs and suppliers", linked beside "Subs'
  insurance"), lists every sub and supplier saved on the company's purchase orders and subcontracts,
  cost entries and sub certificates, one row per company on the certificates' `vendorKey`, with where
  each is saved and its committed total. A company saved two or more ways ("ABC Supply" on two
  orders, "abc supply, inc." on one order and its invoice, "A.B.C. Supply Co" on a certificate) is
  listed first with each spelling and its uses; pick the one to keep (offered: the spelling on the
  most orders and subcontracts, as `knownVendors` picks for a won bid, then the most used, then the
  most recent) and "Merge" renames the others on every job in one batch, names and `updatedAt` only,
  so the job-cost totals are unchanged (the worker test compares them). Names that read as different
  companies ("Fergusen" into "Ferguson", a typo) merge only with `sameCompany: true`, so "ABC Supply
  West" is never folded in by a slip; a spelling no row carries is refused, as is another company's
  name. Lower-tier waivers keep the party name they were requested under (a waiver is a record of
  what was sent and signed, and the waiver list already matches on `vendorKey`). Pure
  `vendorGroups` and `planMerge` in `src/shared/vendor-spellings.ts`; `vendorDirectory` and
  `mergeVendorSpellings` in `src/worker/services/payapps/vendors.ts`; `GET /api/orgs/:orgId/vendors`,
  `POST .../vendors/merge` (`vendorMergeSchema`) in `src/worker/routes/org/vendors.ts`;
  `src/client/pages/vendors.tsx`. Tests: `src/shared/vendor-spellings.test.ts` (grouping, never a
  different company, one spelling across tables and spaces, the kept spelling, 100 random spellings
  total exactly, the merge checks), `test/worker/vendor-spellings.test.ts` (two jobs, a cost and a
  certificate merged, totals unchanged; the cross-company confirmation; the plan gate and the viewer
  role; another company's names neither read nor renamed), `test/unit/vendor-merge.test.tsx` (the
  form posts the picked spelling). The job-cost section of the marketing site says so (catalogue
  re-exported). Why: the job-cost page, lower-tier waivers and certificate gaps all key on the
  vendor, so a company saved two ways splits its spend, its waivers and its insurance check in two,
  and before this the only fix was editing each order by hand on each job. Not done: the same merge on open
  estimates' bid lines (a won bid already takes the merged spelling through `knownVendors`; landed
  2026-12-01, vendor-merge-estimate-lines, next entry), and a
  QuickBooks vendor id kept with the name so a later import matches by id rather than spelling
  (landed 2026-12-01, qbo-vendor-id, below).

- Subs and suppliers, the merge reaches open estimates' bid lines (2026-12-01, every member reads,
  Crew and up merges, vendor-merge-estimate-lines): the first Not done of the entry above. The
  Subs and suppliers page now also reads the supplier or sub on the lines of the company's draft and
  sent estimates ("2 lines on open bids" beside a spelling), so a spelling typed or imported on a bid
  is listed with the company's other spellings, and a supplier quoted on a bid but never ordered from
  is listed too. "Merge" renames those lines in the same batch (vendor only; the estimate is touched,
  as saving its lines does), so the bid shows the kept name before it is won, not only the job it
  makes. Won and lost estimates keep their lines as bid (a won bid's names already went to its job's
  commitments, which the merge rewrites), so a spelling saved only on a lost bid is not offered and a
  merge naming only it is refused. The bid-line count does not change which spelling is offered to
  keep: the one on the most orders and subcontracts still wins, then the most used. One grouped query
  for the list and one per slice of spellings for the count, the estimate ids taken by subquery (no
  growing IN list); no migration. `bidLines` on `VendorSpellingUse`, `VendorGroup` and
  `VendorMergeResultDto`; `openBidLines` in `src/worker/services/payapps/vendors.ts`. Tests:
  `src/shared/vendor-spellings.test.ts` (counts, a bid-only supplier, orders beat bid lines for the
  kept spelling), `test/worker/vendor-spellings.test.ts` (a draft and a sent bid renamed with totals
  unchanged, a lost bid's line left as bid, a lost-only spelling refused),
  `test/unit/vendor-merge.test.tsx` (the wording). The job-cost section of the marketing site says so
  (catalogue re-exported). Why: estimators type supplier names on bids before any order exists, and a
  bid carried with "abc supply, inc." while the jobs say "ABC Supply" kept showing the stray spelling
  on the bid's lines until the bid was won. Not done: the editor offering a merge
  from the bid itself (today it suggests the known spelling as you type; landed 2026-12-01,
  estimate-vendor-use-known, next entry).

- Estimates, the company's spelling put on a bid's lines in one click (2026-12-01, every plan,
  estimate-vendor-use-known): the Not done of the entry above. The editor already said "On your jobs
  as ABC Supply; the won job uses that name" under a line typed "abc supply, inc.", but the bid kept
  the stray spelling until it was won (or until someone ran the company-wide merge). Now that hint
  has a button, "Use that name on this bid" (or "on the 3 lines" when other lines name the same
  company), and above the lines a note counts every line spelled differently from the jobs with
  "Use your jobs' spellings" to fix them all; both change the editor's rows, saved with Save lines
  as any edit is. Only lines on material, equipment and subcontract keep a supplier; a name new to
  the company, one already spelled its way, a blank and a different company on the key ("ABC Supply
  West") are left alone, and only the vendor moves, so no amount does. Hidden on a won bid (its lines
  are locked). Pure `withKnownSpellings` (optional `onlyKey`, a `vendorKey`) in `src/shared/estimate.ts`,
  on `knownSpelling`. Tests: `src/shared/estimate.test.ts` (three spellings rewritten and five lines
  left, amounts unchanged, input not mutated, one company only, nothing known, a second pass changes
  nothing). The estimating section of the marketing site says so (catalogue re-exported). Why: a bid's
  lines are printed nowhere by vendor, but the estimator reads them, and the merge page was the only
  other way to tidy a bid. Not done: no component test renders the estimate page's buttons (the page
  needs the router and query client; the logic is in the pure function), and no e2e test.

- Subs and suppliers, QuickBooks vendor ids kept on imports (2026-12-01, Crew and up, as job costing
  is, qbo-vendor-id): the "QuickBooks vendor id kept with the name" Not done of the merge entry
  above. Costs and purchase orders imported from QuickBooks now keep the vendor they were paid to
  (`qbo_vendor_id`, "<realm>:<vendor id>", migration 0127; a check's or card charge's payee only
  when QuickBooks types it "Vendor", since an employee's or customer's id can equal a vendor's), and
  a later import of the same vendor is saved under the name already saved for it here: renamed on
  the job-cost page or merged on the Subs and suppliers page (the most recently changed row wins),
  even after the vendor is renamed in QuickBooks. A vendor new to the import takes the company's
  spelling of the same company from its purchase orders and subcontracts (`knownVendors` and
  `vendorKey`, as a won bid does), so "abc supply, inc." in QuickBooks lands as "ABC Supply" and
  "ABC Supply West" stays its own. Before importing, the list says "Imported as ABC Supply, the name
  on your jobs" under such a line (`savedAs` on both line DTOs). Amounts, dates and numbers stay
  QuickBooks'. `vendorId` on `ExpenseLine` and `PurchaseOrderLine` in `packages/qbo-sync` (both
  product copies; the fake takes an explicit `vendorId` to model a rename); pure
  `importedVendorName`, `qboVendorRef`, `savedAs` and `savedAsNote` in `src/shared/qbo-vendor.ts`;
  `savedVendorNames` and `vendorNamer` in `src/worker/services/payapps/job-cost-qbo.ts`. Tests:
  `packages/qbo-sync/test/costs.test.ts` (the id on bills, credits and orders; never an employee's or
  customer's; one id across a rename in the fake), `src/shared/qbo-vendor.test.ts`,
  `test/worker/job-cost-qbo-vendor.test.ts` (the id saved on a cost and an order; a rename here then
  in QuickBooks; the company spelling for a new vendor and never a different company; the merged
  spelling on the next import; another company's saved names never read),
  `test/unit/job-cost-qbo.test.tsx` (the note, not on an imported line). `docs/QUICKBOOKS.md` says
  so. Why: the job-cost page, lower-tier waivers and certificate gaps all key on the vendor name, and
  every import from QuickBooks used to bring back the books' spelling, undoing a merge the next time
  the bookkeeper entered a bill. Not done: rows imported before this carry no id (matched by name
  only); the Subs and suppliers page does not yet show which spellings came from QuickBooks.

- Purchase orders and subcontracts edited on the job-cost page (2026-12-01, Crew and up, as job costing
  is, commitment-po-number-edit): the "PO number a person gives the order once placed" Not done of the
  suppliers'-quotes entry above. A won bid makes each supplier's order with the reference "Quote on
  EST-0007"; the page's only edit was the amount, so the supplier's real PO number could not be typed
  without deleting the order and retyping it (losing the costs matched to it). "Change amount" is now
  "Edit": PO or subcontract number, vendor, note and amount in one row, sending only what changed
  through the existing `PATCH .../job-cost/commitments/:id` (no API or migration change; a blank
  number or note clears it, the API's caps are checked before sending). An order made from the bid and
  not yet numbered says so under its name ("once the order is placed, click Edit and type its PO
  number"), to editors only. Pure `commitmentPatch`/`awaitingPoNumber` in
  `src/client/components/commitment-edit.ts`. Tests: `test/unit/commitment-edit.test.tsx` (only the
  changed field sent, blank to null, a change order with a new name, every refusal, the bid-made
  check, the page's Edit to one PATCH, a viewer sees no prompt), `test/worker/job-cost-commitments.test.ts`
  (number, vendor and note patched and in the CSV export). Why: a buyer reconciles supplier invoices
  by PO number; an order that carries only "Quote on EST-0007" cannot be matched to the invoice that
  names PO-88213.

- Lower-tier waivers and sub certificates, a typed name matched to the company's own spelling
  (2026-12-01, every plan that has the page, known-vendor-waivers): the commitment-vendor-match Not done.
  The pay application's lower-tier waiver list now suggests the company's subs and suppliers in its
  "Supplier or sub-subcontractor" box (`JobCostDto.knownVendors`, which the panel already fetched,
  plus the parties on the last application's list), and a typed spelling of one ("A.B.C. Supply Co"
  for "ABC Supply") shows "On your jobs as ABC Supply. Use that name". This one matters more than the
  job-cost box did: the waiver rows match parties on `lowerTierPartyKey`, which keeps "Inc." and "Co",
  so a typed "ABC Supply Inc" did not match the "ABC Supply" purchase order (the order stayed offered as
  a party still to add) or the address saved under the other spelling. The subs' certificate form
  offers the open subcontracts' own spelling ("On your subcontracts as ..."); its gaps already match on
  `vendorKey`, so there the hint keeps the certificate list and the "Subs to chase" names consistent.
  Nothing is rewritten without the click. `KnownVendorsList` takes a datalist id and `KnownVendorHint` a
  lead-in (`src/client/components/known-vendor.tsx`); no API or migration change. Tests:
  `test/unit/lower-tier-waivers-ui.test.tsx` (the list, the exact and unknown names unhinted, the click,
  a last-application party matched, a name sent as typed), `test/unit/sub-certificate-known-vendor.test.tsx`.
  Features page re-exported. Not done: matching the waiver list's own `lowerTierPartyKey` to `vendorKey`
  (it would merge rows already saved under two spellings, so it needs the merge tool's review step).

- Estimates, part 2, a revised takeoff against the bid (2026-12-01, every plan, the change order on any
  plan that has change orders; hand-off-estimating-revised-takeoff, bet #6's "hand-off to estimating in
  #1" growth topic): the plans change after the bid went out or was won, the takeoff is re-run, and
  the estimator had no way to see the difference short of comparing two sheets by eye. "Compare a
  revised takeoff" on an estimate reads the revised material list (the takeoff's CSV, a supplier's
  sheet or pasted rows, through the estimate import, in the browser) and lists each line added,
  taken off or changed in quantity, matched on bid item, category, description and unit (case and
  spacing ignored, several lines with one key added up). A line on both sides keeps the bid's unit
  cost (a different price in the file is flagged, not used: the change is priced at the rates the
  contract was built on; a key bid at two unit costs is priced at their average, flagged); a new
  line takes the file's price, or $0 flagged; a line the file no longer has comes off at its bid
  cost, but only in the categories the file carries (typed labor stays as bid, and a note says to
  re-price it) and only in bid items the file has rows for (a bid item the file never mentions is
  listed and kept unless "Take off bid items the file has no rows for" is ticked). Each bid item's
  price change is `computeEstimate` after minus before, so it carries the bid's tax and markup
  exactly (200 random revisions match the estimate's own totals). An open estimate's "Apply" puts
  the revised lines in the editor (saved with Save lines). A won one shows "Create pending change
  order", numbered after the job's last (`nextChangeOrderNumber`), one item per bid item in the job
  whose price moved on the schedule-of-values line of that name, else a new line, described
  "Revised takeoff against EST-0007: Framing +$92.40"; an add alternate the GC did not take is
  shown greyed and left out. No API or migration change: it posts the existing
  `POST .../change-orders`. Pure `compareTakeoff`, `changeOrderItemsFromRevision`,
  `revisionDescription` in `src/shared/takeoff-revision.ts`; `src/client/components/takeoff-revision.tsx`
  on `pages/estimates.tsx`. Tests: `src/shared/takeoff-revision.test.ts` (hand-worked changed, removed
  and added lines with tax and markup, missing items kept or taken off, nothing moved, mixed unit
  costs, unpriced new lines, alternates, 200 random revisions, the takeoff CSV read through the
  import, the change order items and description), `test/unit/takeoff-revision-ui.test.tsx` (apply to
  an open bid, one change order from a won bid). The estimating section of the marketing site says so
  (catalogue re-exported). Why: a plan revision is where a sub's margin leaks: the quantities move,
  nobody re-prices the bid line by line, and the change order goes in late, low or not at all. Not
  done: the job's cost budgets moved with the change order (they move only when it is approved and
  re-budgeted by hand today), labor scaled from the material change, and the takeoff page sending its
  list straight to a job without a file.

- Estimates, part 2, the takeoff plan kept on the estimate (2026-12-01, every plan; takeoff-plan-on-job,
  the "Not done" above and bet #6's suite step 3, "the plan kept on the job itself, so the re-run
  happens there without a file"): "Compare a revised takeoff" now offers to keep the residential
  takeoff's plan file (the JSON its page saves with "Save plan file") on the estimate. Kept, it shows
  its name and date and a "Re-run the takeoff from the kept plan" button: the takeoff runs in this
  browser on the copied takeoff modules (`src/client/vendor/takeoff/`, loaded only on that click) and
  its material list goes through the estimate import into the same comparison a chosen CSV does, so
  the same plan gives the same lines either way (tested). When the plans change, the revised plan
  replaces the kept one ("Replace it with a revised plan") and the re-run compares it; "Remove the
  kept plan" drops it. The server stores the text and never runs it: one row per estimate in
  `estimate_takeoff_plans` (migration 0125, deleted with the estimate), `GET/PUT/DELETE
  /api/orgs/:orgId/estimates/:id/takeoff-plan` (members read, editors write; a JSON object with a
  `walls` list, at most 512 KB). The copy is `node apps/payapps/scripts/sync-takeoff.mjs` from
  `ventures/residential-takeoff/apps/wall-framing-takeoff/planlist.mjs` and what it imports (the deploy
  checks out this venture alone, so it cannot import across ventures); `src/shared/takeoff-vendor-parity.test.ts`
  fails in `payapps CI` when the copy and its source differ. (The import's skipping of the list's
  "Members cut from those boards" and measurement rows, landed the same day by takeoff-to-estimate,
  applies to the re-run too.)
  Tests: `test/worker/estimate-takeoff-plan.test.ts` (keep, replace, remove; not a plan, over the size,
  an extra key refused; viewers read and cannot write; another company's route 404; deleted with the
  estimate), `test/unit/takeoff-plan-rerun.test.ts` (re-run equals the exported CSV's lines, a longer
  wall moves the comparison, a refused plan says why, the file check), `test/unit/kept-takeoff-plan-ui.test.tsx`
  (keep, re-run into the comparison, replace, remove, a CSV refused before sending). Not done: the plan kept on the won job's own
  page (it stays on the estimate the job came from), a plan edited in the suite rather than re-chosen,
  and the free edition of the takeoff (`ventures/wall-framing-takeoff`) has no `planlist.mjs`.

- Estimates, part 2, the kept takeoff plan edited in the suite (2026-12-02, every plan;
  takeoff-plan-edit, the entry above's "Not done: a plan edited in the suite rather than re-chosen",
  and bet #6's suite step 3 "the plan edited inside the suite"). Why: a change order on a house is
  usually a wall lengthened, a window added or widened, a door moved or taken out; before this the
  estimator had to open the takeoff page, load the plan, edit it, save the file and choose it again.
  "Edit the plan here" (beside "Re-run the takeoff from the kept plan") opens a form of the plan's
  walls (name, length) and each wall's windows and doors (offset from the wall's start, width,
  height), with add and remove for openings and walls, the stud spacing and length, and "Edit the
  plan JSON instead" for anything else. Lengths take feet and inches or inches (the takeoff's own
  reader). Only moved values are written back, in inches; everything the form does not show (roof,
  floor, siding, headers, stock, prices) is carried through untouched. A new opening takes the header
  of the plan's narrowest opening at least as wide (else the widest), since the takeoff refuses an
  opening without one unless the plan has a header table; a new wall takes the first wall's stud.
  "Save the edited plan and re-run" runs the takeoff on the edit in the browser first and keeps it
  (as "<name> (edited).json") only when the takeoff accepts it, so a window past its wall's end is
  refused with the takeoff's own message and nothing is sent. The re-run goes into the comparison,
  and a won job's pending change order description ends with the edits in words ("Plan changes: Left
  wall 24' 0\" to 32' 0\"; Left: window \"Bed 2\" added, 3' 0\" x 4' 0\" at 8' 0\" (2x8 header)"). The
  editor and the takeoff's length reader load only when opened. Code: `src/client/lib/plan-edit.ts`,
  `src/client/components/takeoff-plan-editor.tsx`, `revisionDescription`'s `planChanges`.
  Tests: `test/unit/plan-edit.test.ts` (form read, untouched plan unchanged, only moved values written,
  header pick, removed wall, refusals by name, the edited plan re-runs to more boards),
  `test/unit/kept-takeoff-plan-ui.test.tsx` (edit, keep as edited, re-run into the comparison; a bad
  length and a takeoff-refused window keep nothing), `src/shared/takeoff-revision.test.ts`. Not done:
  roof, floor and siding fields in the form (the JSON view covers them), a header sized from the span
  rather than copied, and the editor on the won job's own page.

- Estimates, part 2, a revised takeoff's labor scaled with its material (2026-12-01, every plan, as
  the revised takeoff is; revised-takeoff-labor-scaled): the second Not done of the entry above. A
  "Scale labor with each bid item's material" box on "Compare a revised takeoff" scales each bid
  item's labor lines by that item's material cost after over before (both priced as the comparison
  prices them: bid unit costs on kept lines, the file's on new ones), each line keeping its unit cost
  and its quantity rounded to the thousandth, so 20% more framing material is 1.2 LS of framing
  labor. Every scaled line is listed as a change with "scaled with the bid item's material, +20.0%:
  check the hours" (crews do not track material exactly); a bid item whose material all came off
  loses its labor too; one with labor and no bid material is left as bid and named in a note; a file
  that carries its own labor is compared line by line and nothing is scaled (a note says so), as is a
  file with no material. Off by default. The change order and the applied lines carry the scaled labor
  through the same `computeEstimate` difference, so the bid's tax and markup on labor follow. Pure
  `scaleLabor` option on `compareTakeoff` (`scaleLaborLines` in `src/shared/takeoff-revision.ts`);
  the box in `takeoff-revision.tsx`. Tests: `src/shared/takeoff-revision.test.ts` (hand-worked
  780/700 on a lump sum, all material off, labor with no material, unmoved and unmentioned items, a
  file with labor or no material, 200 random bids matching the estimate's totals with each labor line
  within half a thousandth of the material ratio), `test/unit/takeoff-revision-ui.test.tsx` (the box,
  +$492.40, the applied lines). The estimating section of the marketing site and the estimating post
  say so (catalogue re-exported). Why: the takeoff carries material only, so a plan revision priced
  through it moved material and left the labor, usually the larger number on a sub's bid, as bid.
  Not done: a labor-hours model per unit (hours per stud, per square) from the company's own past
  jobs, if people ask; the cost budgets moving with the change order (claimed separately,
  change-order-budget-move).

- Change orders carry their cost, and approval moves the job's cost budgets (2026-12-01, the
  budget on every plan's change orders, the move on plans with job costing, Crew and up;
  change-order-budget-move): the first Not done of the revised-takeoff entry above ("the job's cost
  budgets moved with the change order"). Each change order item takes an optional `budgetCents`
  (cost with tax, no markup: the figure a won bid budgets the line at) and `budgetSplit` by cost
  type (must add up, else 400). A change order made from a revised takeoff fills both from
  `budgetByCategory` after minus before per bid item (`budgetDeltaCents`, `budgetDeltaByCategory`
  on `TakeoffItemDelta`); the job page's change order form has an optional "Cost budget change"
  box. Approving moves each line's budget in the same D1 batch as the approval
  (`planBudgetMoves`): a split line type by type (the split still sums), an unsplit change on a
  split line moves the line only (the rest shows "not split", as a hand-typed change does), a line
  the change order created gets the change as its budget; a line with no budget, or a move taking
  the line or a type below $0, is left and the change order says "moved the cost budgets +$250.00
  of +$500.00: re-budget the rest by hand". Pending and rejected change orders and plans without
  job costing move nothing. `change_orders.budget_moved_cents` records what moved (migration
  0126, with `change_order_items.budget_cents`/`budget_split`). Pure
  `src/shared/change-order-budget.ts`. Tests: `src/shared/change-order-budget.test.ts` (split,
  unsplit, several items on a line, new line, no budget, below $0, the note, and 200 random
  revisions where each line's budget after approval equals what `jobFromEstimate` on the revised
  bid sets), `test/worker/change-order-budget.test.ts` (approve moves split, unsplit and new-line
  budgets; skips; rejected, none stated and the free plan move nothing; a split that does not add
  up is refused), `test/unit/takeoff-revision-ui.test.tsx` (the change order carries the budget,
  the note). The change order and job-cost sections of the marketing site say so (catalogue
  re-exported). Why: the price side of a change order moved the contract while the cost side
  stayed at the bid, so every approved extra read as an overrun on the job-cost report and the WIP
  schedule until someone re-budgeted the line by hand. Not done: a cost to complete the PM typed is
  not moved (it is a forecast dated when typed); the budget box takes one figure, not a split, on a
  hand-typed change order.

- Job-cost page, a typed vendor matched to the company's own spelling (2026-12-01, Crew and up, as job
  costing is, commitment-vendor-match): the first half of the estimate-vendor-match-known Not done
  ("the same matching when a person types a commitment on the job-cost page"). `JobCostDto` now
  carries `knownVendors` (the same grouped query the estimate editor uses, moved from
  `services/payapps/estimates.ts` to `services/payapps/job-cost.ts`, which estimates imports, so no
  circular import). The vendor boxes on the job-cost page (a new purchase order or subcontract, a saved
  one's Edit row, and a new cost) suggest those names, and a typed spelling of one ("A.B.C. Supply Co"
  for "ABC Supply", matched on `vendorKey` by the shared `knownSpelling`) shows "On your jobs as ABC
  Supply. Use that name": one click puts the company's spelling in the box. Nothing is rewritten
  without the click, unlike the won bid's automatic match, because a person typing a name may mean a
  different company the key would merge, and a "Use" button is reversible where a silent rewrite is
  not. `src/client/components/known-vendor.tsx` (`KnownVendorsList`, `KnownVendorHint`). Tests:
  `test/unit/job-cost-known-vendor.test.tsx` (the list, no hint for the exact or an unknown company,
  the click, a typed name sent as typed, the Edit row, an older response with no list),
  `test/worker/job-cost-commitments.test.ts` (most used first, another company's never listed). The
  job-cost section of the marketing site says so (catalogue re-exported). Why: lower-tier waivers,
  certificate gaps and the job-cost totals group by the commitment's vendor, and the commitments typed
  on this page bypassed the matching the won bid gets. Merging two spellings already saved landed in
  parallel (vendor-spellings-merge, PR #21041). The same hint on the lower-tier waiver and certificate
  pages done 2026-12-01 (known-vendor-waivers).

- Estimates, part 2, subs' quotes to subcontracts (2026-11-28, every plan writes the name, Crew and up
  makes the subcontracts, estimate-sub-quote-commitments): a subcontract line on an estimate keeps the
  sub whose quote it carries (`estimate_lines.vendor`, migration 0095; ignored on other categories,
  trimmed and single-spaced). When the bid is won on a plan with job costing, each sub named on a bid
  item that is in the job (the accepted alternates decide, as for the SOV) becomes one lower-tier
  subcontract on that item's schedule-of-values line: the sum of that sub's lines as bid (cost, no
  markup), the sub's name matched case-blind with the first spelling kept, the lines' descriptions
  joined, reference "Quote on EST-0007", committed on the day the bid was won. The win panel lists them
  with a box to leave them off (`subcontracts: false`); a $0 quote makes none. They are ordinary
  commitments afterwards: the job-cost page counts the uninvoiced part as cost to come and a person
  edits the amount once the subcontract is signed. Pure `subcontractsFromEstimate` and `lineVendor` in
  `src/shared/estimate.ts`; inserted in batches in `winEstimate`. Tests: `src/shared/estimate.test.ts`
  (grouping, alternates, $0, trimming), `test/unit/estimates-page.test.ts` (the form keeps the name on
  subcontract lines only), `test/worker/estimates.test.ts` (Crew win makes the subcontract on the right
  line; opt-out and Free make none). Why: the sub's quote is the number the bid was built on, and
  without it the job's cost to come starts empty until someone retypes every subcontract.

- T&M tickets, part 1 (2026-11-26, every plan, tm-tickets): extra work written up per job
  (`/orgs/:orgId/projects/:projectId/tm-tickets`, linked from the job page): a numbered ticket (the
  next free number or a paper book's), the date, the work, location, who directed it and a reference;
  labor (trade, workers, hours each, rate), material (quantity, unit, unit cost) and equipment (hours,
  rate) lines, each rate optional until priced; labor, material and equipment markups. The GC's
  representative signs on the device (a drawn signature stored as JPEG and printed on the PDF) or on
  paper; once signed the work and quantities are locked and only prices, markups, reference and notes
  change. Signed, priced tickets (one or many) become one pending change order on an existing or new
  SOV line, linked back to the tickets and freed if it is deleted. The log leads with the signed work
  not yet on a change order (count, total, oldest date). A priced PDF and a field copy per ticket, a
  change order's tickets as one backup PDF, the log as CSV. The PDF writer embeds JPEG images. Table
  `tm_tickets` (migration 0063), `src/shared/tm-tickets.ts`, `services/payapps/tm-tickets.ts`,
  `routes/org/tm-tickets.ts`, `services/export/tm-ticket-export.ts`, `pages/tm-tickets.tsx`,
  docs/TM-TICKETS.md; marketing features page and llms.txt; privacy policy 2026-11-26.18 lists tickets
  and signature images. Why: extra work is hard to get paid for without a signed, priced, submitted ticket (unsigned, unpriced
  or never-submitted tickets), it feeds the change orders and pay apps this product already bills, and
  T&M tickets are a standard module of the field suites bet #1 grows into (portfolio bets.md).

- T&M tickets, part 2: the rate sheet and the weekly email (2026-11-26, every plan,
  tm-tickets-part-2-rate-sheet-weekly-email): one rate sheet per job (labor per man-hour by trade,
  equipment per hour, material per unit, the three markups, where the rates come from), saved whole
  by `PUT .../tm-tickets/rate-sheet` and drafted in one click from the rates already on the job's
  tickets. New tickets start with its markups and "Fill blank rates" takes its rates first; it never
  reprices a ticket, but a ticket not yet billed lists each rate or markup that differs from it. The
  weekly "money to chase" email lists signed tickets on no change order per job (numbers, priced
  total, unpriced count, oldest work date), linked to the job's T&M page, and they alone send it.
  Table `tm_rate_sheets` (migration 0066), `src/shared/tm-tickets.ts` (rate sheet and
  `ticketsToBill`), `pages/tm-rate-sheet.tsx`, docs/TM-TICKETS.md and docs/EMAIL.md. Tests:
  `src/shared/tm-rate-sheet.test.ts`, `src/shared/cash-digest.test.ts`,
  `test/unit/tm-rate-sheet-page.test.ts`, `test/unit/tm-rate-sheet-ui.test.tsx`,
  `test/worker/tm-tickets.test.ts` (save, replace, refuse, viewer, cross-tenant, email preview and
  render). Why: a T&M exhibit fixes the rates and markups, and a GC sends back a ticket priced off
  them; signed work nobody has billed is the money this product exists to collect.

- T&M tickets, part 2: photos and files per ticket, and the job history (2026-11-26, every plan,
  tm-tickets-part-2-attachments-history): the attachments panel on each ticket (photos of the work by
  default, material backup, a scan of a paper-signed ticket; 20 per ticket, the company's one storage
  limit, open on signed and billed tickets), "PDF + photos" (the priced ticket, an index, then its
  files) and "CO backup + photos" (every ticket on a change order, then each ticket's files, named by
  ticket). The job history gains ticket rows: written up, changed (quantities apart from rates),
  signed (who, title, date, drawn or on paper), signature taken off, billed on a change order (per
  ticket, with its total), deleted, and files attached and removed. Table `tm_ticket_files`
  (migration 0072), `services/payapps/tm-ticket-files.ts`, `buildTmTicketPacket` in
  `services/payapps/packet.ts`, `tmTicketEvents` in `src/shared/job-history.ts`, docs/TM-TICKETS.md;
  the privacy policy names T&M tickets among the records files attach to (POLICY_VERSION
  2026-11-26.24). Tests: `src/shared/job-history-tm.test.ts`, `test/worker/tm-ticket-files.test.ts`.
  Why: a GC disputing T&M hours asks for photos of the work and the material receipts, and a ticket's
  history (when it was signed, what changed after) is what a claim over extra work turns on.

- T&M tickets, part 3a: the signature by emailed link (2026-11-29, every plan, tm-remote-signature):
  "Send to sign" on an unsigned ticket emails the GC's representative a link (`/sign/tm/<token>`, no
  account) to read the work and quantities, never the prices, and sign with a finger. 32-byte token,
  only its SHA-256 stored; 14 days, used once; a newer link, a withdrawal, a device signature, a change
  order or a change to the work or quantities after sending (`signedFactsKey`) closes it, and the page
  says which. A drawn signature and a ticked statement are required. The ticket keeps the address and
  time (`signed_remote_email`, `signed_remote_at`, migration 0102 with `tm_sign_requests`), the PDF
  prints them, the sender gets an email when it is signed, and the job history has the request, the
  withdrawal and the signature "through the link emailed to ...". 30 requests an hour per company, 5
  a day per ticket, none from the sample job. `services/payapps/tm-sign-requests.ts`,
  `routes/tm-sign.ts`, `pages/tm-sign.tsx`, `components/signature-pad.tsx` (shared with the on-device
  form); docs/TM-TICKETS.md, "Signing by email link"; privacy policy 2026-11-29.1; marketing T&M page
  and llms.txt. Tests: `test/worker/tm-sign-requests.test.ts`. Why: the superintendent who directed the
  work has often left by the time it is done, and an unsigned ticket is the one a GC disputes.

- Lower-tier waivers, part 1 (2026-11-26, Crew and up to change, every plan to read,
  lower-tier-waivers): on each pay application, the lien waivers the contractor collects from its own
  suppliers and sub-subcontractors to hand the GC with its own. The panel offers the job's purchase-order
  and subcontract vendors (one per vendor, ticked when something is invoiced to date) and the parties on
  the last application's list, added in one go through the period end with the waiver kind chosen;
  parties typed by hand too. Each row is owed, asked (days waiting) or received, with an amount, a note,
  "Copy request" and an "Email" draft in our own words (the job, the GC, the kind, through date and
  amount); the summary names who still owes one. Nothing is sent from PayApps and nothing decides what a
  contract or state requires. Table `lower_tier_waivers` (migration 0067), `src/shared/lower-tier-waivers.ts`,
  `services/payapps/lower-tier-waivers.ts`, `routes/org/lower-tier-waivers.ts`,
  `components/lower-tier-waivers.tsx`. Tests: `src/shared/lower-tier-waivers.test.ts`,
  `test/unit/lower-tier-waivers-ui.test.tsx`, `test/worker/lower-tier-waivers.test.ts` (Crew gate, flow,
  all-or-nothing batch, last list offered, viewer, cross-tenant, a deleted draft takes its list). Why:
  GCs commonly hold a sub's payment until its suppliers' and sub-subs' waivers are in, and the
  sub-side tools priced in bets.md sell waiver collection.

- Lower-tier waivers, part 2 (2026-11-26, still out across jobs;
  lower-tier-waivers-part-2-outstanding-across-jobs): the projects page lists every pay application on
  an active job with lower-tier waivers not received (`lowerTierToChase`, longest wait first: the
  parties, how many are out, days since the oldest request, how many not asked yet), each linked to
  its pay application's lower-tier panel, and the weekly "money to chase" email carries the same list
  (at most 10, enough alone to send it; the sample job never; docs/EMAIL.md). Read-only for every
  member on every plan; closed jobs drop off.
- Lower-tier waivers, part 2 (2026-11-26, the received file; lower-tier-waivers-part-2-received-file):
  "Attach signed" on a row files the waiver the party sent back (a PDF, JPEG or PNG, so the packet can
  include it) as one of the pay application's attachments with the row's id, so it shows under
  Attachments, goes in the backup packet with the other backup (upload order) and is named "Lower-tier
  waiver: <party>" in the packet's index; the row is marked received today unless a date was already
  entered, and lists its files as download links. Filing needs the same plan as changing the list
  (Crew and up, 402 otherwise) and a row on that company's job and that pay application (404
  otherwise); removing a row keeps its files as ordinary backup. Column
  `pay_app_attachments.lower_tier_waiver_id` (migration 0073, no foreign key: cleared by the row's
  delete, cascaded with the pay app). Tests: `test/worker/lower-tier-waivers.test.ts` (filed, received,
  kept date, listed, packet index, kept on delete; another app's row, another company's row, Free),
  `test/unit/lower-tier-waivers-ui.test.tsx` (the multipart upload with the row id, the file link, the
  packet-type check). Why: the GC wants the signed lower-tier waivers in the same packet as the
  application, and a row that says "received" with no file is the gap a GC's payment hold turns on.
- Lower-tier waivers, part 2 (2026-11-26, the party's email; lower-tier-waivers-part-2-party-email):
  each row keeps the party's email address (`lower_tier_waivers.party_email`, migration 0074; blank
  clears, checked as an address, 400 otherwise). The list also returns the company's address book
  (`partyEmails`, the newest address per party across every job, matched as party names are, bounded
  to the newest 2,000 rows), so "Email" opens the request draft addressed to the party when the row or
  any earlier row for it has one, the suggestions show the address they will be added with, and a row
  added without an address (field left out, not cleared) is saved with the party's address. The add
  form takes an optional address; "Email address"/"Change address" on a row sets or clears it.
  Nothing is sent from PayApps. Rules `lowerTierPartyEmails` and `lowerTierEmailFor` in
  `src/shared/lower-tier-waivers.ts`. Tests: `src/shared/lower-tier-waivers.test.ts` (newest wins,
  name matching, inherited keys), `test/worker/lower-tier-waivers.test.ts` (saved, bad address, filled
  on a later row, cleared on purpose, kept on rename, another company's book empty),
  `test/unit/lower-tier-waivers-ui.test.tsx` (the mailto addressed from the book, the PATCH, the typed
  address on add). Why: the request is the step that gets skipped; a draft that opens addressed is one
  click instead of a lookup in the contractor's inbox for the supplier's AP address, every month.
- Company documents, part 1 (2026-11-26, compliance-documents-licenses-w9, every plan): the
  compliance papers other than insurance that GCs ask a subcontractor for, at
  `/orgs/:orgId/documents` ("Licenses" on the Projects page): contractor's licenses (state, class,
  number, board), business license, W-9, the surety's bonding letter (capacity as typed), safety
  program, EMR letter, OSHA 300A summary, DBE/MBE/WBE certification, other. The expiry date is
  optional (a W-9 has none: "No expiry date", never warned about); with one, the insurance page's
  rules apply (expired on and after the day, expiring within 30 days). A W-9 keeps no number: its
  number is the company's EIN or SSN, so the API refuses one on add and on an edit (also turning a
  numbered document into a W-9), and the form says why. Editors add, edit, archive and delete;
  viewers read. The Projects page shows a one-line note while an active document is expired or
  expiring; a draft pay application lists any lapsed by its date or expiring within 30 days after.
  "For a prequalification form" lists the active documents as text to paste into a GC's
  subcontractor prequalification form (licenses first; an expired one listed and marked EXPIRED). It
  reads only what was typed and does not check a license with the state board; the page says so.
  Rules in `src/shared/company-documents.ts`; endpoints `GET/POST /documents`, `PATCH/DELETE
  /documents/:id`; service `services/company-documents.ts`, table `company_documents` (migration
  0075), up to 200 a company. Privacy policy version 2026-11-26.25 names the new data. Tests:
  `src/shared/company-documents.test.ts`, `test/worker/company-documents.test.ts` (roles, W-9
  number refused, two companies), `test/unit/documents-note.test.tsx`.
- Company documents, part 2, files (2026-11-26, company-documents-part-2-files, every plan): each
  document keeps up to 10 files (the license card or board printout, the bonding letter PDF, the EMR
  letter), with the insurance page's attachment rules (type allow-list, 15 MB, the company's one
  storage limit, downloads as attachments with nosniff). "Files (n)" / "Add the file" on each row of
  the documents page. A signed W-9 shows the EIN or SSN, so its file is kept only by the
  contractor's choice: the page explains and asks for a tick first, and the Worker refuses the upload
  without `keepTaxId=yes`; the typed record still never holds the number, and a document with files
  cannot be changed into a W-9. A draft pay application offers the active documents' files as backup
  ("Licenses and documents on file", an expired or expiring one marked), copied so either can be
  deleted alone. Deleting a document deletes its objects. Endpoints `GET/POST
  /documents/:id/attachments`, `GET/DELETE /documents/:id/attachments/:fileId`, `POST
  .../pay-apps/:payAppId/attachments/from-documents`; service `services/company-document-files.ts`,
  table `company_document_files` (migration 0076), keys `orgs/{orgId}/documents/{documentId}/`.
  Privacy policy version 2026-11-26.26 names the files and the W-9 choice. Tests:
  `test/worker/company-document-files.test.ts` (W-9 consent, storage, cascade, copy, roles, two
  companies), `test/unit/documents-note.test.tsx` (the offer, the W-9 tick).
- Company documents, part 3, holders (2026-11-30, company-documents-part-3-holders, every plan): each
  company document records which jobs' GCs have been sent it, with the date when typed, as the
  insurance page records certificate holders. "Sent to…" on the documents page ticks the jobs (open
  ones first) and saves the list; a renewal is offered the jobs of the archived document of the same
  kind and state or city it replaces (`renewedDocument`). Under each document: "Held by Peak GC and
  Sierra Builders", or, while it is expired or expiring, "Send the renewal to ...", each GC once
  however many of its jobs. A draft pay application marks the document files its GC holds ("GC has
  it, sent ...") and names the active documents not recorded as sent to that GC; it says nothing
  until the company records a holder on some document (`jobDocuments`). The weekly email's renewal
  lines and the deadline calendar name the GCs. Endpoint `PUT /documents/:id/holders` (editors; the
  list is replaced in one batch; a job of another company is not found); service
  `services/company-document-holders.ts`, table `company_document_projects` (migration 0110, gone
  with the job or the document). Privacy policy version 2026-11-30.1 names the new data. Tests:
  `test/worker/company-document-holders.test.ts` (list, replace, cascade, weekly email, roles, two
  companies), `src/shared/company-documents.test.ts`, `src/shared/cash-digest.test.ts`,
  `test/unit/documents-note.test.tsx`. Why: a GC's prequalification packet asks for the license,
  W-9 and bonding letter up front and again when one lapses; knowing who holds the old copy turns the
  renewal from a search of sent mail into one list.
- Company documents, part 5, renewals to send (2026-11-30, company-documents-part-5-batch-renewal-email,
  every plan): a "Renewals to send" panel on the documents page, shown only while some GC that held an
  older document has not been sent its renewal. One combined draft a GC naming every renewed document
  it still needs (each with its facts as typed, "the copy you hold expired/expires" on the old date and
  the GC's jobs waiting for it), so a contractor who renews a license, a bonding letter and a W-9
  together sends each GC one email instead of three. A single document keeps the part 4 wording; a W-9
  in the batch keeps the tax-form line and names no number. "Record as sent today" PUTs each named
  document's holders with that GC's waiting jobs dated today, and the GC drops off the list. Logic
  `pendingRenewalEmails` in `src/shared/document-renewal-email.ts`, panel `PendingRenewalsPanel` in
  `src/client/components/document-renewal-email.tsx`. No new data, no new route. Tests:
  `src/shared/document-renewal-email.test.ts`, `test/unit/pending-renewals.test.tsx`.
- Company documents, part 4, renewal email (2026-11-30, company-documents-part-4-renewal-email, every
  plan): "Email GCs" on a license, W-9, bonding letter or any other company document that is active,
  not expired, and held by some job's GC (or renews an older document of the same kind and state or
  city that was: archived, or still active with an earlier expiry). One draft a GC, each GC once
  however many of its jobs, addressed to the GC project manager its jobs agree on; "renewal" says the
  copy they hold expired (or expires) on its date and asks them to replace it, "current" asks them to
  keep it on file. The draft states only what was typed (name, classification, number, issuer, dates,
  the jobs), never that a file is attached and never that a license is in good standing. A W-9 names
  no number (the tax ID is never stored), says "updated W-9", and the panel reminds the contractor that
  the signed form shows the tax ID. Copy, "Open in my email", then "Record as sent today" saves today's
  date on that GC's jobs through `PUT /documents/:id/holders`, so the pay application shows the GC has
  it. The draft card is the insurance page's (`GcDraft`); both address GCs through `gcRecipients`
  (`src/shared/insurance-renewal-email.ts`). Logic `src/shared/document-renewal-email.ts`, panel
  `src/client/components/document-renewal-email.tsx`. No new data stored, so no privacy change. Tests:
  `src/shared/document-renewal-email.test.ts`, `test/unit/document-renewal-email.test.tsx`. Why: the
  holders (part 3) told the contractor who needs the renewed license; this turns that list into the
  emails, as insurance renewals already were.
- Job schedule, part 1 (2026-11-27, every plan, job-schedule-part-1): the job's own schedule, the
  piece the contractor suites in portfolio bets.md (#1) all carry and PayApps lacked. Activities
  (`/orgs/:orgId/projects/:projectId/schedule`, A-001.. per job, never renumbered) with the trade or
  crew, start and finish dates as typed, percent complete, and optionally the activity each waits for
  (finish to start) with a lag in workdays. Status for today (not started, in progress, done, late
  start, past finish); an activity starting before what it waits for finishes is flagged with its
  earliest start; a predecessor loop is refused; a deleted predecessor leaves what waited on it in
  place, flagged. "Move with what follows" shifts an activity and everything downstream of it (not
  the finished ones) by N workdays in one batch, so a slip on the GC's schedule is one step; start
  and finish each move by workdays so lengths hold. The three-week lookahead (this week's Monday on;
  `?weeks=` 1 to 6) is drawn as bars over the workdays on the job page and printed as a landscape
  PDF for the GC's coordination meeting (late work shown to today); the whole schedule downloads as
  CSV. Weekends are not workdays; holidays are not known, and the screen and PDF say so. Pure math
  in `src/shared/schedule.ts` (hand-worked calendar tests in `schedule.test.ts`),
  `services/payapps/schedule.ts`, `services/export/schedule-export.ts`, `routes/org/schedule.ts`,
  `components/job-schedule.tsx`. Migration 0077 (`schedule_activities`); privacy policy 2026-11-27.1
  names the schedule. Tests: `test/worker/schedule.test.ts` (flow, shift, loop, PDF and CSV, roles,
  cross-tenant).
- Job schedule, part 2: the crew lookahead (2026-11-27, every plan, job-schedule-part-2-crew-lookahead):
  who is where next week. `/orgs/:orgId/crews` lists every active job's open activities (not done,
  starting by the window's end, late ones from before it kept) grouped by the trade or crew typed on
  them, matched with capitals and extra spaces ignored ("Crew A" and " crew  a" are one crew), named
  crews A to Z then "No trade or crew named". Each crew's activities are bars over the workdays
  (`?weeks=` 1 to 6, two by default: this week and next), linked to the job's schedule, and the
  workdays a named crew has work on two or more jobs are listed ("a crew can split": dates, not a
  judgment). Downloads as a landscape PDF for the Monday crew meeting. The bar of an activity past
  its finish runs to today, as on the job lookahead. Read-only; no new table or stored data (so no
  privacy policy change); up to 3,000 open activities read, the earliest starts first, with a note
  when more exist. More than one active job needs a paid plan, so this is where the Crew plan's
  extra jobs show. Pure grouping in `src/shared/schedule.ts` (`crewLookahead`, hand-worked tests in
  `schedule.test.ts`), `services/payapps/crew-lookahead.ts`, `services/export/crew-lookahead-export.ts`,
  `routes/org/company-schedule.ts` (`GET /api/orgs/:orgId/schedule/crews` and `/crews.pdf`),
  `pages/crews.tsx`; linked from the company page and each job's schedule. Tests:
  `test/worker/crew-lookahead.test.ts` (grouping, overlap day, closed job, weeks, PDF, viewer,
  cross-tenant).
- Job schedule, part 2: company holidays (2026-11-27, every plan, job-schedule-part-2-holidays): the
  weekdays a company's crews do not work, left out of every job schedule's workday counts, the
  "waits for" check and earliest start, "Move with what follows", the percent complete weighted by
  workdays, and both lookaheads' day columns (job and crew, screen and PDF, each naming the holidays
  it left out). Listed under the crew lookahead (`/orgs/:orgId/crews`): editors type a date and a
  name, or add the federal list for this year or next (the eleven legal public holidays of
  5 U.S.C. § 6103(a), moved to the day OPM observes a weekend one: Saturday to the Friday before,
  Sunday to the Monday after; New Year's Day on a Saturday listed with the year before) and delete
  the days their crews work. Nothing is assumed: with none listed only weekends are skipped, as
  before. A date already listed keeps its name; up to 200 per company. New table
  `company_holidays` (migration 0078; company calendar data, no personal data, so no privacy policy
  change). Pure math in `src/shared/schedule.ts` (`HolidayCalendar` as an optional last argument to
  every workday function, `federalHolidays`; tests in `schedule-holidays.test.ts`, the federal
  lists checked against OPM's 2026 and 2027 tables), `services/payapps/holidays.ts`,
  `GET/POST /api/orgs/:orgId/schedule/holidays` and `DELETE .../holidays/:id`
  (`routes/org/company-schedule.ts`). Tests: `test/worker/company-holidays.test.ts` (duplicates,
  bad dates, workdays, the check and the shift over holidays, the crew lookahead and PDF, viewer
  read-only, cross-tenant). Daily reports' missing-day list still counts weekdays only (since
  fixed, below).
- Daily reports: the missing days skip the company's holidays (2026-11-27, every plan,
  daily-reports-missing-days-holidays): the log's "weekdays without a report", the date a new
  report starts on and the weekly email's "weekdays without a daily report" line all leave out the
  holidays listed on the crews page (the calendar the schedule's workdays read), so Thanksgiving is
  no longer a gap a foreman is told to write up. The log names the holidays it left out and links to
  the list; a report written on a holiday still counts, and a day off not listed still shows. Pure
  math in `src/shared/daily-reports.ts` (`missingWeekdays`, `summarizeDailyReports`,
  `suggestedReportDate` and `dailyReportGaps` take the `HolidayCalendar` as an optional last
  argument); `dailyReportLog` and `previewDigest` load the company's calendar (filtered by org_id).
  Tests: `src/shared/daily-reports.test.ts`, `test/worker/daily-reports.test.ts` (another company's
  holiday is not applied) and `test/worker/digest.test.ts`. No schema change. Why: a GC that asks
  for a report every workday does not ask for one on the company's holiday, and a list that flags
  every holiday teaches people to ignore it (portfolio bets.md, #1).
- Job schedule, part 2: the GC's P6 schedule imported (2026-11-27, every plan,
  job-schedule-part-2-xer-import): the GC's Primavera P6 export (.xer) is read in the browser (never
  uploaded) and the sub ticks its own activities, found by P6 activity ID, name or WBS. Each keeps
  P6's days (actual once started or complete, else remaining, early, then planned), percent
  complete (100 when complete, physical percent held to 99 while open), and of its finish-to-start
  links to activities on the job the driving one (latest start) as the predecessor, lag hours turned
  into workdays at its calendar's hours a day; the other links (SS, FF, SF, a second FS, links to
  activities left out) are named in the notes. Level-of-effort and WBS summary activities are left
  out with a count; an export with several projects offers the one with the most activities first.
  The GC's next update, imported the same way, matches by P6 activity ID (new column
  `schedule_activities.source_code`, migration 0079) and updates name, dates, percent and
  predecessor, keeping the contractor's trade and notes; new ones are added. One batch after the
  usual checks (loop, dates, the 1,000-activity limit). The CSV gains a "P6 activity ID" column.
  Privacy policy 2026-11-27.3 names the P6 ID and the browser-only read. Reader ported from the
  xer-schedule-check tool: `src/shared/xer.ts`, mapping in `src/shared/schedule-xer.ts`
  (hand-worked XER in `schedule-xer.test.ts`), `importActivities` in
  `services/payapps/schedule.ts`, `POST .../schedule/import`, `components/schedule-import.tsx`.
  Tests: `test/worker/schedule-import.test.ts` (add, update from a later export, loop, limits,
  roles, cross-tenant).
- Job schedule, part 2: delays against an activity (2026-11-27, every plan,
  job-schedule-part-2-delays): a daily report names the schedule activity its lost hours held up
  ("Activity it held up", next to the hours lost; new column `daily_reports.delay_activity_id`,
  migration 0080, set null when the activity is deleted so the report keeps its hours, untied). The
  job schedule lists the delays by activity (days, hours lost, first and last day, reports without
  hours counted apart) and prints the delay log as a PDF, for one activity or all, in a date range:
  each day's hours, weather and the delay as the foreman wrote it. On a change order's files,
  "Attach the delay log" prints it with the change order's number, description and requested time
  and keeps it as backup (the same file rules and storage limit as an upload; job history "file
  added"). Only sums and counts: nothing turns hours into days or says how much time a delay earns,
  and the log says it is not a notice of delay. Pure grouping in `src/shared/schedule-delays.ts`
  (tests beside it), `services/payapps/schedule-delays.ts`, `services/export/delay-log-export.ts`,
  `GET .../schedule/delays(.pdf)`, `POST .../change-orders/:coId/delay-backup`,
  `components/schedule-delays.tsx`. Tests: `test/worker/schedule-delays.test.ts` (tie, untie,
  delete keeps the report, filters, PDF text, attach, viewer read-only, another company's activity
  refused, cross-tenant 404s).

- Job schedule, part 2: the delay log's days as the change order's time (2026-11-29, every plan,
  delay-days-co-time). Under "Attach the delay log" on a change order's files, the form says how many
  days the picked log covers (the activity and date range as picked; a date with two reports counts
  once) and, on a pending change order, "Ask for N calendar days" sets the contract time it requests
  to that count through the existing `PUT .../change-orders/:coId/schedule` (job history "contract
  time"), or says the change order already asks for that many. Nothing is set without the click, and
  the button's note says whether those days earn time is for the subcontract and the GC; hours are
  still never turned into days. `delayDaysPicked` in `src/shared/schedule-delays.ts` (tests beside
  it); `test/unit/delay-backup-time.test.tsx` (count, click, the activity pick, no button once
  approved).

- Crew timesheets, part 1 (2026-11-27, hours on every plan, posting with job costing,
  job-cost-timesheets-part-1): the company's crew list (name, trade, hourly rate; inactive rather than
  deleted once a worker has hours), each worker's hours by day on a job and schedule-of-values line
  for a workweek starting on the day the company picks (fixed once hours exist), overtime past 40
  hours at 1.5 times the rate falling on the hours after the 40th (federal FLSA only; the page says
  state rules are not applied), wages split to the cent across rows, and "Post to job costs": one
  labor cost per job and line, wages plus a typed burden percent, posted once per week by reference
  through `addEntries`. Payroll CSV and a time detail CSV that the certified payroll import reads
  back. Tables `crew_members`, `time_entries`, `timesheet_settings` (migration 0081),
  docs/TIMESHEETS.md, privacy policy 2026-11-27.4, marketing site features page and llms.txt. Why:
  payroll reports and QuickBooks bring labor in weeks after it is worked, and time tracking is a
  standard module of the suites the bet compares against (JobTread, Contractor Foreman, Knowify).
- Browser e2e suite, part 1 (2026-11-27, payapps-e2e-suite): `pnpm test:e2e` (Playwright, offline,
  README "Browser tests") walks a stranger's first pay application from the guides' sign-up link to a
  paid application, keeps two companies apart by page and API, and holds every page on that path to a
  390 px phone width; CI job `payapps (browser e2e)`. Found and fixed on the way: the company page was
  859 px wide on a phone (ten links in one unwrapped row) and the job page 567 px (three tables with no
  scroll box), so a new user's first screen scrolled sideways; the pre-submit checks printed money as
  "$250000.00" (now "$250,000.00", as the page and PDF do); a returning user's home page offered "Add
  your company" under the company they already had (now "Add another company", with what it is for).
  Next, if it earns its time: the change-order and second-application path, the sample job, and an
  invited PM through the email link.
- Browser e2e suite, part 2 (2026-11-27, payapps-e2e-second-month): `test/e2e/04-second-month.spec.ts`
  bills month 1 with board stored on site, has it paid, approves a change order that adds a line, then
  bills month 2 and checks every G702 line and the continuation CSV by hand (column D carries only
  work, the stored board moves into E when hung, line 2 carries the change order, line 7 the first
  certificate). Found and fixed: approving a change order the GC signed on or before the end of a pay
  app already submitted was refused ("Approval date must be after ..."), and the approval prompt
  defaults to today while a new pay app's period ends today, so the first change order approved after
  billing failed with the default date and could only go through with a false one. Now the true date
  is kept and the change order bills from the day after the submitted period (`countsFrom`, migration
  0090; the job page says "bills from ..."; the overbilling note names both dates), and the submitted
  application, its PDF and its certificate stay as sent. Next, if it earns its time: the sample job and
  an invited PM through the email link.

- Crew timesheets, part 2a (2026-11-27, every plan, timesheets-part-2-certified-payroll-fill): the
  certified payroll page's "Fill hours from PayApps timesheets" reads the job's week straight from
  the timesheets (`GET .../projects/:id/certified-payroll/timesheet-hours`,
  `src/shared/timesheet-certified.ts`) instead of the time.csv export and import; two workweeks when
  the payroll week straddles them; other jobs' hours and missing trades named. docs/TIMESHEETS.md.

- Interest on late payment (2026-11-27, every plan; prompt-pay-interest). The job page's
  "Late-payment interest" setting takes a rate a month or a year, whether a part month counts as a
  whole one ("per month or a fraction thereof"), and where the rate comes from in the contractor's
  words (`projects.late_interest_bps`, `late_interest_per`, `late_interest_method`,
  `late_interest_source`, migration 0088, saved through the job's PATCH; a monthly rate above 5% or a
  yearly one above 60% is refused as a typo). "Fill from a statute" offers the four prompt payment
  statutes whose rate the free guide read from the legislature's text (Tex. Prop. Code § 28.004 1.5% a
  month; 815 ILCS 603/10 10% a year; N.C. Gen. Stat. § 22C-5 1% a month or part; Va. Code § 2.2-4354
  1% a month, public work), each linked with what to check; PayApps never decides a statute applies.
  The cash report (`src/shared/late-interest.ts`, `OutstandingApp.interestCents`) shows the simple
  interest accrued since the due date on each past-due application, on the balance still owed after
  each payment from the day it came in (30-day months, 365-day years), per job and in total; the
  second follow-up request and a past-due balance request state the rate, its source and the amount
  (the first reminder stays friendly and leaves it out).
- Every page fits a phone (2026-11-27, phone-width-all-pages): a sweep of all 24 signed-in routes at
  390 px found the submittal log 417 px wide (its "Transmittals ask the GC" select sized to its longest
  option). Selects are now capped at their container (`styles.css`), the header keeps "PayApps" and
  "Sign out" from wrapping beside a long email, and the signed-in home page has an h1.
  `test/e2e/03-phone-width.spec.ts` now walks the job's six logs and eleven company pages too, not
  only the first-pay-app path.

- Public jobs, part 1 (2026-11-27, every plan, public-jobs-part-1): the lien deadline panel asks who
  owns the job (a private owner, a state or local public body, the federal government). Public
  property cannot be liened, so a public job no longer shows or reminds about a lien date that does
  not apply. A federal job counts the Miller Act payment bond instead (40 U.S.C. § 3133(b), rules
  ported from pay-app-guides' `millerbond.mjs`): the 90-day written notice to the prime when the
  company contracted with one of the prime's subcontractors (or did not say: sending it never hurts),
  the first day to sue (day 91) and the one-year limit; a first-tier sub gets the suit limit as its
  date, and a claimant below the second tier is told the bond does not cover it (J.W. Bateson, 1978).
  The date is estimated from billing until the last day is entered, moves back to the Friday on a
  weekend, and reaches the cash page, its CSV and the weekly email 45 days ahead like a lien date.
  A state or local job checks the job's retainage (the latest application's work and stored rates,
  and any line's own rate) against the state's cap on public work in the 23 states of the
  retainage-explained guide's table (16 until 2026-11-28, when Delaware, Idaho, Iowa at 3%, Kansas,
  Maine, Missouri and Ohio were added from each statute page, text in
  `ventures/pay-app-guides/sources/retainage-caps.txt`; Ohio holds 4% on labor and allows 8% on
  stored materials, and its § 153.13 no longer stops retainage at 50% since 2025-09-30), each with its statute linked: over, above the cap but allowed
  in a stated case (New York without bonds), within the cap but above a lower stage (after 50%
  complete, a $5M+ Texas prime), or within; it says whether the statute also limits what the prime
  holds from its subs. Migration 0087 (`public_owner`, `miller_tier`). Rules
  `src/shared/public-jobs.ts`; tests `src/shared/public-jobs.test.ts` (dates by hand), the Miller
  Act case in `test/worker/lien-deadline.test.ts` and `test/unit/lien-deadline-panel.test.tsx`.
  Why: public work is where retainage caps and bond claims decide whether a sub gets paid, and the
  cap check names money the GC may be holding without a right to. Not done: state bond-claim
  ("little Miller Act") notice and suit dates, the Miller Act notice drafted from the job, prompt
  payment interest on public jobs.
- Public jobs, part 2a (2026-11-27, Crew and up, public-jobs-part-2-miller-notice): the Miller Act
  90-day notice drafted from a federal job. In the lien deadline panel, once the job is federal and
  the company did not contract with the prime itself (second tier, or not saved: sending it never
  hurts), "Draft the notice" fills the company, the job, the GC on the job as the party the work was
  furnished to (on a second-tier job, the prime's sub it bills), the saved last day and the unpaid
  amount from the cash report (billed and not paid plus retainage held, shown separately so it can
  be corrected), and the user types the prime's name and address; it prints as a PDF through the
  notice printer. The statute sets contents, not a form, so, as with California's notice, each
  heading is § 3133(b)(2)'s or (b)(4)'s own phrase and the title, layout and one-sentence statement
  of the claim are PayApps' wording, which the notes say; the notes quote who needs it, when, what it
  must say, how to serve it ((b)(2)(A)-(B)), the certified bond copy ((a)) and the suit. Wording in
  `packages/lien-waivers/src/us-miller.ts`, checked against a GPO snapshot
  (`sources/us-40-3133.txt`, read 2026-11-27) in `test/miller-notice.test.ts`; endpoints
  `GET .../notices/miller` and `POST .../notices/miller.pdf` (`services/payapps/miller-notice.ts`,
  `test/worker/miller-notice.test.ts`: tiers, prefill, plan gate, PDF, field errors, a non-federal
  job refused, tenant isolation). Printing saves nothing. Why: the 90-day notice is the step a
  second-tier sub most often misses, and the job already holds every fact it needs but the prime's
  address. Not done: a log of notices sent (as Texas and Florida keep), state bond-claim dates.

- Public jobs, part 2b (2026-11-27, every plan, state-bond-claims-part-1): state "little Miller Act"
  bond claim steps on a state or local public job, in Texas (Gov't Code ch. 2253), Florida (§ 255.05),
  New York (State Fin. Law § 137), Virginia (§ 2.2-4341), Washington (RCW 39.08.030, .065), Arizona
  (§ 34-223), North Carolina (§§ 44A-27, 44A-28) and Ohio (§ 153.56), each read on the legislature's
  own site on 2026-11-27 (excerpts in `ventures/pay-app-guides/sources/state-bond-claims.txt`).
  `stateBondClaim` in `src/shared/public-jobs.ts` lists each statute's steps in order: who takes it
  (everyone, or only a claimant not in contract with the prime), what to do, the rule in words, the
  citation, and a date where the statute counts from a day PayApps has: the saved last day, or the
  public body's acceptance (a new date field on a state or local job, kept in `work_completed_on`, the
  column California and Arizona use for completion, so no migration). Texas counts the 15th of the
  2nd and 3rd months after the last month; New York's suit, Washington's notice and Ohio's statement
  and suit count from acceptance; steps that run from the first day of work or the day a notice is
  mailed (Florida's 45-day notice, Arizona's twenty-day notice, North Carolina's notice of public
  subcontract, Ohio's notice of furnishing, Texas's suit) are listed undated with what they wait
  for. Weekends move back to the Friday before. The "who you contracted with" choice the Miller Act
  uses is now saved on state and local jobs too; not said shows the notices (the safe side), and
  below the second tier a note says coverage turns on how the state reads "subcontractor". The
  panel's summary line shows the next bond date. Tests: `src/shared/state-bond.test.ts` (dates worked
  by hand from each statute) and `test/unit/lien-deadline-panel.test.tsx` (steps shown, acceptance
  saved, unsupported state). The public guide `ventures/pay-app-guides/state-payment-bond-claims.html`
  carries the same table. Not done: California (its site refuses the proxy), and the other states.
- Public jobs, part 2c (2026-11-27, every plan, state-bond-claims-part-2): the cash page and the
  weekly email name a state or local job's next dated bond claim step 45 days ahead
  (`LIEN_REMIND_DAYS`) while money is owed, as they do the Miller Act's: `stateBondText` in
  `src/shared/lien-deadline.ts`, fed by `stateBond` on the cash report's job input
  (`services/payapps/cash.ts` runs `stateBondClaim` on a `state_local` job). A step passed in the last
  30 days leads instead, with the next step still open (usually the suit) and "ask a construction
  attorney". The line says when a notice applies only to a claimant not in contract with the prime
  (the tier not said) and when a weekend moved the date. Dated steps rest only on entered days (the
  last day, the acceptance), never on billing, so a job still billing is not nagged. Tests: the
  reminder block in `src/shared/state-bond.test.ts` (worked dates: 45 days out, today, tomorrow,
  passed, first tier, New York's Saturday) and a Virginia job through `/reports/cash` in
  `test/worker/lien-deadline.test.ts`.
- Public jobs, part 2d (2026-11-27, every plan, state-bond-claims-more-states): five more states'
  bond claim steps, read on each legislature's own site on 2026-11-27 (excerpts appended to
  `ventures/pay-app-guides/sources/state-bond-claims.txt`): Massachusetts (ch. 149, § 29: the 65-day
  notice for a sub's sub, the petition within a year of the last day), Michigan (MCL 129.207, .209: the
  30-day start notice and the 90-day notice to the prime and the governmental unit; the suit runs from
  final payment to the prime, which PayApps does not have, so it waits undated), Minnesota (§ 574.31:
  everyone, first tier included, serves the surety and the contractor within 120 days; suit within a
  year), Nevada (NRS 339.035, .055: the 30-day and 90-day notices, suit within a year) and Oregon
  (ORS 279C.600-.610: everyone notifies the contractor and the contracting agency within 180 days; suit
  within two years). Thirteen states in `STATE_BOND_RULES`; the cash page and weekly email pick them up
  with no other change. Worked dates in `src/shared/state-bond.test.ts` (Massachusetts' Sunday, the
  Oregon two-year suit); the public guide gains five rows, its test checks each link's host.
- Public jobs, part 2e (2026-11-27, every plan, state-bond-claims-id-md-mo-ut): four more states'
  bond claim steps, read on each legislature's own site on 2026-11-27 (excerpts appended to
  `ventures/pay-app-guides/sources/state-bond-claims.txt`): Idaho (§ 54-1927: the 90-day notice for a
  sub's sub; suit within a year of the last day, or for a sub of the prime a year from final payment
  due under the subcontract, which PayApps does not have, so it shows the earlier last-day date),
  Maryland (State Fin. & Proc. §§ 17-108, 17-109: the 90-day notice; suit within a year of final
  acceptance), Missouri (§ 107.170.2: a 90-day notice from remote material suppliers only; the section
  names no suit limit, and a note says so) and Utah (§ 63G-6a-1103(4): suit within a year of the last
  day; § 38-1b-202: every sub not in contract with the owner files a preliminary notice with the State
  Construction Registry within 20 days of starting, listed undated; a note on the 2026 amendment that
  lets the facilities division skip the bond). Seventeen states in `STATE_BOND_RULES`. Worked dates in
  `src/shared/state-bond.test.ts`; the public guide and the customer post gain the rows. Not done:
  California (claimed separately), Georgia, Pennsylvania, Illinois and Connecticut (their sites
  refused or timed out through the proxy on 2026-11-27), New Jersey, Colorado and the rest.

- Retainage caps, Montana and Nebraska (2026-12-02, retainage-caps-ne-ri, every plan): two more
  rows in `RETAINAGE_CAPS`, 33 states, each read on the legislature's own site, text in
  `ventures/pay-app-guides/sources/retainage-caps.txt`. Montana (Mont. Code Ann. § 18-2-316): 5% on
  state, county, city and school district construction contracts, and the owner's rate is the most
  the prime may hold from a sub (flows down); § 28-2-2110 sets the same for private jobs (in the
  note). Nebraska (Neb. Rev. Stat. § 45-1204(1), the Construction Prompt Pay Act): 10%, then no
  more than 5% of later payments once the scope is 50% complete with assurances, binding owners,
  contractors and subs alike (flows down); political subdivisions and private owners, not State of
  Nebraska contracts (§ 45-1202). The guide's table, the Montana and Nebraska bond pages (now with a
  retainage section), the marketing site's count and the 2026-11-27 customer post (its table rebuilt
  from the guide's 33 rows) follow. Rhode Island stays out for the reason already given (the slug
  names it because it was the first candidate). Tried and not added: Wisconsin, Connecticut and New
  Hampshire (the proxy refused their statute sites), Hawaii and Tennessee (403), Alaska (AS
  36.90.250 sets interest on retainage, no cap). Tests in `public-jobs.test.ts`.
- Retainage caps, Louisiana, Maryland, Colorado, Wyoming and New Jersey (2026-11-28,
  retainage-caps-co-la-md-ok, every plan): five more rows in `RETAINAGE_CAPS`, 31 states, each read on
  the state's own site (New Jersey from the Legislature's full-text statutes file). Louisiana (R.S.
  38:2248(A)): 10% under $500,000 and 5% at $500,000 or more, modeled as Texas's size step. Maryland
  (State Fin. & Proc. § 13-225): 5% on a State contract with full bonds, flowing down. Colorado (C.R.S.
  § 24-91-103(1)(a)): at least 95% paid on contracts over $150,000, the threshold in the cap text.
  Wyoming (W.S. 16-6-702(b)): 5%. New Jersey (N.J.S.A. 40A:11-16.3, 18A:18A-40.3): 2% on local
  contracts over $100,000, with 5% as the school-board exception. The public guide's table, its
  sources file and the customer post gain the rows. Left out with reasons: Rhode Island (§ 37-12-10
  caps 5% only under $500,000), Vermont (no rate), Oklahoma (oscn.net served a Turnstile challenge),
  Kentucky (claimed by another run for its bond rules). Tests in `public-jobs.test.ts`.
- Retainage caps, South Carolina and North Dakota (2026-11-28, retainage-caps-sc-nd, every plan):
  S.C. Code § 11-35-3030(4) (3.5% of each progress payment, in a contract or subcontract, so it
  flows down; each division's retainage released when certified complete, the prime passes it on
  within ten days) and N.D. Cent. Code § 48-01.2-13 (10% of each estimate until 50% complete, then
  none unless unsatisfactory progress is documented), each read on the legislature's own site, text
  in `ventures/pay-app-guides/sources/retainage-caps.txt`. Twenty-five states in `RETAINAGE_CAPS`
  and the retainage guide's table; `pct` now prints 3.5% rather than 3.50%. Tests in
  `src/shared/public-jobs.test.ts` and `ventures/pay-app-guides/page.test.mjs`.
- State bond claims, Colorado, Iowa and Maine (2026-11-28, state-bond-claims-co-ia-me, every plan):
  Maine (14 M.R.S. § 871(4): a sub's sub's 90-day notice; suit within a year of the last day),
  Iowa (ch. 573: a sub's worker or supplier notifies the prime within 30 days of first furnishing,
  listed undated; every claimant files a sworn claim with the letting body within 30 days of final
  acceptance, § 573.10(1); the action after day 30 and by day 60, § 573.16(1); notes on the 95%
  early-release variant, § 573.15A, and the contractor's demand to sue) and Colorado (§ 38-26-107:
  the verified statement by final settlement and the suit within 90 days of the published settlement
  date, both listed undated since PayApps has no settlement date; § 38-26-105(1)'s six-month limit on
  local bonds as a note; read from the 2024 printout, the latest the General Assembly serves).
  Twenty states in `STATE_BOND_RULES`. Not done: Pennsylvania, Illinois, New Jersey and Kansas (their
  sites refused the proxy or showed a bot check on 2026-11-28). Found on the way: Iowa Code 2026,
  § 573.12(1), caps public retainage at 3% and lets the prime hold no more from a sub (2025 Acts,
  ch. 29); Iowa is not in `RETAINAGE_CAPS` or the retainage guide yet. A settlement-date field on a
  Colorado job would date its two steps.
- State bond claims, Kansas, Delaware, Nebraska and Rhode Island (2026-11-28,
  state-bond-claims-ks-de-ri-ne, every plan), each read on the legislature's own site that day
  (excerpts appended to `ventures/pay-app-guides/sources/state-bond-claims.txt`): Rhode Island
  (§ 37-12-2: a sub's sub's 90-day notice by certified mail; § 37-12-5: suit within two years of the
  last day, or the bond's longer limit), Nebraska (§ 52-118.01: a sub's sub's notice within four
  calendar months, counted by a new `addMonths` that clamps to the month's last day; § 52-118.02: suit
  within a year of final settlement of the prime contract, listed undated), Kansas (K.S.A. 60-1111(b):
  no notice; suit within six months of completion of the improvement, undated) and Delaware
  (29 Del. C. § 6962(d)(9)d: no notice; suit within three years of the last work on the contract, or
  one year after the contractor ceased work if the bond so provides, undated, with a note that a suit
  within a year of your own last day is inside either). Twenty-five states in `STATE_BOND_RULES` (Louisiana landed the same day).
  Not done: Pennsylvania, Illinois, New Jersey, Connecticut, West Virginia (refused or timed out
  through the proxy), South Dakota (ch. 5-21 ties the claimant's suit to the public body's own suit
  window; needs a careful read). A
  completion-date field on a Kansas job would date its one step.

- State bond claims, Alaska and Wyoming (2026-11-28, state-bond-claims-ak-wy, every plan), each read
  on the legislature's own site that day (excerpts appended to
  `ventures/pay-app-guides/sources/state-bond-claims.txt`): Alaska (AS 36.25.020(b): a sub's sub's
  90-day notice by registered mail, dated; (c): suit within a year of final settlement of the
  contract, listed undated; notes on the bond covering half the contract up to $1M, 40% to $5M, then
  $2.5M, and the AS 08.18.151 registration rule) and Wyoming (W.S. 16-6-113, 16-6-115: no notice
  before suit from any tier, notice of the action to the obligee, suit within a year of the posted
  final completion date, undated; notes on the forty-first-day retainage payment after substantial
  completion and the § 16-6-117 disputed-claim filing). Thirty-one states in `STATE_BOND_RULES` with Montana, North Dakota, South Carolina and South Dakota (PR #20046, the same day).
  Not done: Hawaii (403), Connecticut, West Virginia (no answer), Oklahoma (oscn.net served no
  section), New Mexico (403 via justia; nmonesource not tried), Vermont (no general little Miller
  Act found on the day).

- State bond claims, Louisiana (2026-11-28, state-bond-claims-louisiana): La. R.S. 38:2242(B) and
  38:2247(A), read on legis.la.gov: the sworn statement filed with the public body and recorded with
  the parish recorder of mortgages, and a sub's sub's notice to the contractor, each within 45 days
  of the recordation of acceptance (or of default), and suit within one year of it; all three dated
  from the job's acceptance date, nothing from the last day. Notes: the supplier's 45/90-day surety
  payment route (§ 38:2247(B), (C)), the 75-day notice of nonpayment (§ 38:2242(F)), 10% attorney's
  fees (§ 38:2246) and the $25,000 bond threshold (§ 38:2241(A)(2)). Twenty-one states. Probed the
  same day and still out: Oklahoma (oscn.net shows a Turnstile bot check), Alabama (no official text
  reachable), Hawaii and New Mexico (403).

- State bond claims, Montana, North Dakota, South Carolina and South Dakota (2026-11-28,
  state-bond-claims-mt-nd-sc-sd, every plan), each read on the legislature's own site that day
  (excerpts appended to `ventures/pay-app-guides/sources/state-bond-claims.txt`): South Carolina
  (§ 11-35-3030(2)(c): a remote claimant's 90-day notice; (d): suit within a year of the last day;
  a note on the notice of furnishing that lifts the cap on a remote claim, and that local bodies with
  their own procurement codes may differ), North Dakota (§ 48-01.2-11: a sub's sub's 90-day notice
  by registered mail; § 48-01.2-12: suit within a year of completion and acceptance, dated from the
  acceptance date), Montana (§ 18-2-204: everyone files a notice of claim with the public body
  within 90 days after acceptance, dated; § 18-2-206: a supplier to a sub notifies the contractor
  within 30 days of first delivery, undated; no suit limit in part 2, said in a note) and South
  Dakota (§ 5-21-6: no notice; one suit in the public body's name, not before six months after
  complete performance and final settlement and within a year after, undated; § 5-21-2's 90 days
  from acceptance when no bond was taken, in a note). Twenty-nine states in `STATE_BOND_RULES`.
  Not done: Pennsylvania, Illinois, New Jersey, Connecticut, West Virginia, New Hampshire and Hawaii
  (refused, 403 or timed out through the proxy on 2026-11-28); Georgia, Tennessee, Alabama,
  Arkansas and Mississippi publish their codes only through a vendor's site; Alaska, Kentucky,
  Indiana, Oklahoma, New Mexico, Wyoming, Vermont and Wisconsin not read yet.
- State bond claims and retainage cap, Alabama (2026-11-28, state-bond-claims-alabama, every plan):
  Ala. Code § 39-1-1 read on alison.legislature.state.al.us that day (the code page is a script-rendered
  app: a curl gets only the shell, a headless browser gets the text; so Alabama is not vendor-only, as
  the entry above said). Everyone, first tier included, gives the surety written notice of the amount
  and nature of the claim, and the suit waits 45 days after it and must come within a year of final
  settlement of the contract (§ 39-1-1(b)): one undated step, waiting on final settlement, with notes
  on attorney fees and interest after 45 days unpaid, the contractor's three-week published notice of
  completion and the 30 days after it before settlement (§ 39-1-1(f)), the $100,000 bond threshold and
  the certified copy on application. The retainage check gains Alabama's § 39-2-12(c): 5%, and none
  withheld once 50% complete (`lowerBps: 0`, so a job at 5% reads "within, but the rate drops to 0%"),
  no retainage on ALDOT road contracts in the note. Thirty-two states in `STATE_BOND_RULES` (with Alaska and Wyoming, merged the same hour), 26 in
  `RETAINAGE_CAPS`. Tests in `src/shared/state-bond.test.ts` and `src/shared/public-jobs.test.ts`; the
  public bond guide, the retainage guide, both customer posts, llms-answers and the construction page
  gain the rows. Not read here: Oklahoma (oscn.net answers with a Turnstile challenge), Indiana
  (iga.in.gov renders empty headless), Tennessee, Arkansas and Mississippi (codes on a vendor's site),
  New Mexico and Hawaii (403), Wisconsin, West Virginia, Connecticut and Georgia (no answer).
- State bond claims, California (2026-11-28, state-bond-claims-california-civ-9100, every plan): the
  biggest state for subs, with two remedies on public work. Cal. Civ. Code §§ 9300, 9304: the
  preliminary notice for anyone not in contract with the direct contractor (undated; it reaches back
  20 days); § 9356: everyone's stop payment notice to the public body; § 9502: the suit to enforce
  it within 90 days after the stop payment notice period ends; § 9558: the bond suit within six
  months after that period. All three are dated from the job's acceptance date as if the notice of
  completion were recorded that day (§ 9356(a), 30 days; § 9204 lets it be recorded on the day of
  completion), the earliest they can fall; a note gives the 90-day rule when none is recorded,
  completion by 60 days' cessation (§ 9200), the $10 for the public body's notice of the time to sue
  (§ 9362) and the late route to the bond (§ 9560). leginfo.legislature.ca.gov refused the proxy
  (403) again, so the text was read from california.public.law's republication, which names leginfo
  as its source, and the rule's notes and the guide say so (excerpts appended to
  `ventures/pay-app-guides/sources/state-bond-claims.txt`). Thirty-three states in `STATE_BOND_RULES` with Alaska, Wyoming and Alabama.
  Worked dates in `src/shared/state-bond.test.ts` (a Monday acceptance; a Friday one whose day 30
  is a Sunday); the public guide and the customer post gain the row. Next, if contractors mark
  California public jobs: date from the recorded notice of completion when the job has one (the
  `notice_of_completion_on` column the private-job panel already keeps, today cleared on public
  jobs), and re-read the sections on leginfo once it answers.
- State bond claims, Oklahoma and the District of Columbia (2026-11-28, state-bond-claims-ok-in-vt,
  every plan). 61 O.S. §§ 1, 2 read on oscn.net (it answered a plain fetch this time, no Turnstile
  challenge) and D.C. Code §§ 2-201.01 to 2-201.03 on code.dccouncil.gov that day; excerpts appended
  to `ventures/pay-app-guides/sources/state-bond-claims.txt`. Oklahoma: anyone in contract with a
  subcontractor "regardless of tier" gives the contractor and the surety written notice within 90
  days of the last day (§ 2(B)(1)); everyone files a claim or sues within one year, or two years
  once a claim was filed within the first (§ 2(A)): three dated steps. Because the statute names
  every tier, a new optional `anyTier` on `StateBondRule` replaces the remote-tier caution ("turns on
  how the state reads subcontractor") with the statute's own words. D.C. copies the Miller Act: a
  sub's sub's 90-day registered-mail notice and a one-year suit, both from the last day, in the
  District's name in the Superior Court; notes give the $25,000 threshold, the half-the-contract
  bond amount and the Mayor's waiver. Thirty-four states and D.C. in `STATE_BOND_RULES`. Tests in
  `src/shared/state-bond.test.ts` (worked dates, a Saturday anniversary moved to Friday, the remote
  note); the public guide, its FAQ, llms-answers, the customer post and the construction page gain
  the rows. Not done: Indiana (iga.in.gov serves only an empty JavaScript shell, its bundle URL
  included, through the proxy) and Vermont (no payment bond claim statute found in Title 29's
  chapters; not added rather than guessed). Still unreached: New Mexico (nmonesource 403 headless),
  Hawaii (403), Connecticut and West Virginia (no answer).
- Public jobs, part 2 (2026-11-28, every plan, state-bond-claims-pennsylvania): Pennsylvania and New
  Jersey bond claim steps, thirty-six states and D.C. in `STATE_BOND_RULES`. Pennsylvania: one entry for both
  bond laws (Act 385 of 1967 § 4 for local bodies, 62 Pa.C.S. § 903(d) for Commonwealth agencies; the
  same steps), the sub's sub's notice 90 days after the last day, and the one-year suit of 42 Pa.C.S.
  § 5523(3) listed undated, since the statute names no day to count from (the note says to count
  from the last day to be safe). New Jersey (N.J.S.A. 2A:44-143 to -146): the sub's sub's notice
  before starting work (undated), everyone's statement to the sureties and the suit, both one year
  from the last day. Texts read on palegis.us and from the Legislature's full statutes file
  (pub.njleg.gov), excerpts appended to `ventures/pay-app-guides/sources/state-bond-claims.txt`; the
  guide and the customer post gain both rows. Tests that used PA as the unsupported state now use GA.
  Next, if asked: Illinois (30 ILCS 550; ilga.gov did not answer), Georgia and Tennessee (codes only
  on hosts that refused), Indiana, Wisconsin.

- State bond claims, Kentucky (2026-11-28, state-bond-claims-kentucky, every plan): Kentucky's
  remedy on state, county and city work is not a bond claim but a lien on the funds the public body
  owes the contractor (KRS 376.210), read on apps.legislature.ky.gov that day with KRS 45A.190,
  .195, .435 and .440, whose payment bonds set no claim dates (excerpts appended to
  `ventures/pay-app-guides/sources/state-bond-claims.txt`). Three steps for everyone: the verified
  lien statement with the county clerk of the owner's seat of government, dated 60 days after the
  end of the month of the last day (§ 376.230(1) says "whichever is later" of that and substantial
  completion, so the 60 days are the safe, earlier date); the attested copy delivered to the
  public body with the certified-mail letter to the contractor (§ 376.240); the suit within six
  months of filing, or 30 days after a protest notice (§§ 376.260(1), 376.250(4)), both undated
  because they count from the filing day. Two optional `StateBondRule` fields, `remedy` and
  `security`, let the panel heading and the cash page and weekly-email reminder say "lien on public
  funds" instead of "payment bond claim" and drop "there is no lien on public work". Thirty-seven
  states and D.C. in `STATE_BOND_RULES`. Tests in `src/shared/state-bond.test.ts` (a July last day,
  a March one whose day falls on a Saturday, the reminder wording). The guide, its FAQ,
  llms-answers, the customer post and the construction page gain the row. Next, if contractors mark
  Kentucky public jobs: a "filed on" date for the lien statement so the suit is dated, and a draft
  statement (§ 376.230(1)'s contents). Still unread: Illinois, Wisconsin, Connecticut, West
  Virginia, New Hampshire (no answer through the proxy, 2026-11-28), Indiana (JS shell), Hawaii and
  New Mexico (403), Georgia, Tennessee, Arkansas and Mississippi (vendor sites, 403); Vermont has no
  bond claim statute found.
- Kentucky lien statement filing day (2026-11-29, every plan, kentucky-lien-filed-on): a Kentucky
  state or local job takes the day the lien statement on public funds was filed with the county
  clerk ("Lien statement filed with the county clerk on", in the public job's panel; new column
  `projects.ky_lien_filed_on`, migration 0104). With it entered, the filing step reads "filed on"
  and leaves the reminders, the delivery to the public body (KRS 376.240) reads "now", and the
  suit of KRS 376.260(1) is dated six months from the filing (`addMonths`, a day the month lacks
  becomes its last day, a weekend or federal holiday moves to the business day before), so the cash
  page and the weekly email name the suit 45 days ahead while money is owed. Statute text already in
  `ventures/pay-app-guides/sources/state-bond-claims.txt`; no new source read. Saved through the
  job's PATCH only on a Kentucky public job (null otherwise), in the job's history and the company
  data export. Tests: `src/shared/state-bond.test.ts` (a 31 August filing, six months to Sunday 28
  February, act by Friday 26 February; the reminder 37 days out; other states ignore the field)
  and `test/unit/lien-deadline-panel.test.tsx` (the field saves, the suit is dated, VA shows no
  field). The Kentucky guide page says the app dates the suit from the filing day. Next, if
  contractors mark Kentucky public jobs: the protest notice's mailing day, which dates the 30-day
  suit of § 376.250(4), and a draft lien statement (§ 376.230(1)'s contents).

- Public jobs, part 2 (2026-11-28, Crew and up, miller-notice-log): a log of the Miller Act 90-day
  notices sent, under the notice draft on a federal job. Each notice is recorded with the prime's name
  and address, how it went (certified or registered mail, a courier that records delivery, served the
  way a summons is served under § 3133(b)(2)(B), or "another way", which is flagged), the mail or
  tracking number, the amount claimed, and its delivery date once the receipt is back (PATCH later).
  PayApps counts a notice as given the day it was delivered (or served), not mailed: § 3133(b)(2) asks
  for notice "within 90 days" verified by a third party and says nothing that makes mailing enough
  (`src/shared/miller-log.ts`, `millerNoticeTiming`, worked in `src/shared/miller-log.test.ts`). Once a
  notice by a named method is delivered on or before the notice's due date, `lienDeadline`
  (`millerNotices`, loaded in `loadBundle` for federal jobs only) moves the job's date on to the
  one-year suit limit, so the job page, the cash page and the weekly email stop asking for the notice;
  a late or undelivered one keeps the notice date, and the log calls a late one late. Recording,
  the delivery date and deleting land in the job history. Table `miller_notice_sends` (migration
  0098); endpoints `POST/PATCH/DELETE .../notices/miller/sends[/:id]`, editors only, the job must be
  federal to record (`test/worker/miller-notice-log.test.ts`: plan gate, federal check, dates on
  delivery, the suit date and the cash page, a late notice, history text, delete, viewer 403, tenant
  isolation). The Miller Act guide (`ventures/pay-app-guides/miller-act-payment-bond-claims.html`)
  gained a "keep the proof of delivery" item. Why: the 90-day notice is the step a second-tier sub
  most often misses, and the proof that it arrived in time is what a surety asks for first. Not done:
  files (the scanned receipt) attached to a notice, as California's notices have (done below).
- Public jobs, part 2, Miller notice receipts (2026-11-28, Crew and up, miller-notice-receipt): each
  Miller Act notice in the log keeps its own files: the mailing receipt, the return receipt or the
  carrier's delivery record, the process server's proof of service, and a copy of the notice as sent
  ("Attach receipt or proof" on the record, "Receipts and proof (2)" once it has some). Same rules as
  California's notice files: the extension allow-list, 10 files a notice, the company's one storage
  limit (`usedBytes` now counts them), downloads as attachments with nosniff. Table
  `miller_notice_files` (migration 0099), keys under `.../projects/{id}/miller-notices/{sendId}/`;
  deleting the record deletes its objects, deleting the job its whole prefix. Endpoints
  `GET/POST .../notices/miller/sends/:id/attachments` and `GET/DELETE .../attachments/:fileId`
  (editors and Crew to add or remove; any member reads, a downgraded company too); each file added
  or removed lands in the job history. The send DTO gains `fileCount`. The CA upload and download
  code moved into two helpers both routes use (`noticeUpload`, `noticeFileResponse`).
  `test/worker/miller-notice-files.test.ts`: list, count, download headers, history text, storage
  total shared with California's files, record and job delete, viewer and plan gates, tenant
  isolation. Why: § 3133(b)(2)(A) asks for written, third-party verification of delivery, and that
  record is the first thing a surety asks for; it now sits with the notice it proves.
- Public jobs, part 2, California's recorded notice of completion (2026-11-28, every plan,
  ca-notice-of-completion-recorded): a California public job takes the day a notice of completion,
  acceptance or cessation was recorded (the job's existing `noticeOfCompletionOn` column, no
  migration), and the stop payment notice (§ 9356(a), 30 days), its suit (§ 9502(b)) and the bond suit
  (§ 9558) count from it instead of from acceptance, the earliest-case stand-in. New dated step for a
  claimant not in contract with the prime: written notice to the surety and the bond principal within
  15 days after the recording if the preliminary notice was missed (§ 9560(b), (c)), with the § 9560(d)
  exceptions in the notes. Without a recording the dates still count from acceptance, never late. Both
  the job page and the cash page and weekly email pass the date (`stateBondClaim`'s
  `completionRecordedOn`; other states ignore it). Tests in `src/shared/state-bond.test.ts`.
- Public jobs, part 2, California with no notice of completion recorded (2026-11-29, every plan,
  ca-no-notice-recorded): a California public job takes a "None was recorded" mark beside the
  recording date (`noNoticeOfCompletion`, migration 0105). Once the 15 days after completion in which
  the public body may record one have passed (§ 9204(a), counted against today, so the earlier dates
  stand through the fifteenth day), the stop payment notice counts 90 days from completion
  (§ 9356(b)), the late notice to the surety 75 days (§ 9560(b)), and the § 9502(b) and § 9558 suits
  from the end of that 90-day period; a note says why and points to § 9200's 60-day cessation. A
  recording date entered wins over the mark. The job page and the cash page and weekly email pass it
  (`stateBondClaim`'s `noNoticeRecorded` and `today`; other states ignore both). Read from the
  excerpts already in `ventures/pay-app-guides/sources/state-bond-claims.txt`; tests in
  `src/shared/state-bond.test.ts` and `test/unit/lien-deadline-panel.test.tsx`.
- Public jobs, part 2, West Virginia (2026-12-01, every plan, state-bond-claims-west-virginia): W. Va. Code
  § 38-2-39, read on code.wvlegislature.gov (which timed out for the 2026-11-27 to 29 runs and answered
  this day), with § 5-22-1(e) for the payment bond on bid construction contracts. The statute sets no
  notice and no suit date, so `STATE_BOND_RULES.WV` has one undated step for everyone ("make your claim
  on the payment bond as the bond's own terms say", waiting on "the bond's own claim terms") and notes on
  what it does say: no lien on public buildings or their land, the bond recorded with the clerk of the
  county court (so a copy is there), its amount, the cash or securities alternative, and PayApps'
  suggestion, labelled as not the statute's, to give written notice by certified mail as soon as
  payment is late. `remoteTier` quotes "delivered to him" (the contractor) for the tier question
  instead of the generic caution. The front door gains `west-virginia-payment-bond-claims.html` (nav,
  hub row and counts, llms.txt, sitemap), and its sign-up paragraph no longer says the job page dates
  the steps for a state where nothing can be dated from the job's days (Alabama, Colorado, Delaware,
  Kansas, South Dakota, Wyoming and West Virginia; `neverDated` in `bond-states.mjs`). The customer post
  gains a West Virginia section; the marketing site says forty states (catalogue re-exported). Tests:
  `src/shared/state-bond.test.ts` (WV on every tier, nothing dated, the remote-tier words, the notes),
  `pay-app-guides/page.test.mjs` (hub row on the official host, the source excerpt). Not done:
  Connecticut, New Hampshire, Wisconsin and Illinois still time out; Arkansas, Georgia, Tennessee and
  Mississippi publish only through Lexis (403); Indiana not tried this run; Vermont has no
  general little Miller Act (entries below).
- Public jobs, part 2, New Mexico (2026-11-29, every plan, state-bond-claims-new-mexico): NMSA 1978,
  §§ 13-4-18, 13-4-19, read on NMOneSource, the New Mexico Compilation Commission's official
  compilation (Chapter 13 as its PDF). Two steps: the 90-day notice to the contractor by registered
  mail from a claimant not in contract with it (dated from the last day), and the suit within one
  year after the final settlement the public body sets (undated: it waits on that day, as Alaska's
  does). Notes: the 90-day wait before suit, the notice to the obligee once suit begins and the
  30-day bar on judgment, the $25,000 bond threshold and the payment bond's cut to no less than 50%,
  the certified settlement statement (§ 13-4-19(E)), and the annotation on third-tier suppliers.
  The front door gains `new-mexico-payment-bond-claims.html` and the hub's row, FAQ and counts (39
  states and D.C.); the customer post gains a New Mexico section.
- Public jobs, part 2, Hawaii (2026-11-29, every plan, state-bond-claims-hawaii): HRS §§ 103D-324,
  103D-325, read on data.capitol.hawaii.gov (capitol.hawaii.gov returns 403 through the proxy). Two
  dated steps, both for everyone: the notice to the contractor and the surety within 90 days of the
  last day (a condition of the suit), and the suit within one year, which the statute counts from the
  last labor or material on the whole contract, dated here from the company's own last day (never
  later). Notes: service by registered or certified mail or as a summons, the 90-day wait before suit,
  the $25,000 bond threshold, the State's priority on the bond and the certified copy (§ 103D-325(b)).
  The front door gains `hawaii-payment-bond-claims.html` and the hub's row, FAQ and counts (38 states
  and D.C.); the customer post gains a Hawaii section. Indiana and Vermont were left to the run that
  claimed them (state-bond-claims-in-vt); Connecticut, West Virginia, New Hampshire, Illinois and
  Wisconsin timed out, and Lexis (where Arkansas, Georgia, Tennessee and Mississippi publish their
  codes), Justia and FindLaw returned 403, on 2026-11-29.
- Public jobs, part 2 audit (2026-11-28, every plan, state-bond-claims-audit): all 37 jurisdictions in
  `STATE_BOND_RULES` re-read against the excerpts in `ventures/pay-app-guides/sources/state-bond-claims.txt`
  (every step's day count, start day, who gives it, recipient and citation; every note). One date was
  wrong: Texas's retainage notice (§ 2253.046) counts from final completion of the contract, but was
  dated from the acceptance, which can come later, so the date shown could pass the real deadline. It
  now counts from the earlier of the last day and the acceptance (completion falls between them), never
  late. Notes fixed: Louisiana's § 38:2242(F) supplier notice gains "or by the end of the statutory lien
  period if that comes first" and its recipients; a remote-tier claimant in Alabama and Wyoming now reads
  the statute's own "any person" words instead of a caution that misdescribed them, and in Massachusetts
  the § 29 words that stop at the GC's own sub's subs (`remoteTier`); Minnesota's notice form is no longer
  called sworn, nor Oregon's signed, which the excerpts do not say. Claims the excerpts do not hold
  (statute sections cited in notes but never excerpted, e.g. Iowa § 573.15A, Alaska 36.25.025) are listed
  in `docs/reports/2026-11-28-state-bond-claims-audit.md` for the next run with network access to excerpt.
- Public jobs, part 2 front door (2026-11-28, state-bond-pages): one public page per state in
  `STATE_BOND_RULES` (37 states and the District of Columbia) at
  `https://marisstella.app/pay-app-guides/<state>-payment-bond-claims.html` (Kentucky:
  `kentucky-public-job-lien-on-funds.html`), generated by `ventures/pay-app-guides/bond-states.mjs`
  from this file: the steps in order, the notes, an FAQ, and a calculator running a type-stripped copy
  of `public-jobs.ts` (`bondrules.mjs`), so the guide dates a job exactly as the job page does, each
  page ending in a sign-up link tagged `from=pay-app-guides/<page>`. A rule change here makes
  `bond-states.test.mjs` fail until `node bond-states.mjs` is rerun. No new states: every state statute
  host still refused the connection from the cloud session on 2026-11-28 (cga.ct.gov, gencourt.state.nh.us,
  code.wvlegislature.gov, capitol.hawaii.gov, legislature.vermont.gov, iga.in.gov, arkleg.state.ar.us,
  nmonesource.com, law.justia.com); the twelve missing (AR, CT, GA, HI, IN, MS, NH, NM, TN, VT, WV, WI)
  wait for a run that can read them.
- Late-payment interest, part 2 (2026-11-27, paid-late-interest, every plan): an application paid
  in full after its due date, on a job with a late-payment rate, keeps the interest it earned from the
  due date to the last payment (`paidLateApps` in `src/shared/cash-report.ts`, on what was paid, net
  of a balance closed short). The cash page lists each one paid in the last 365 days under "Interest
  earned on late payments", with a draft email asking the GC to add it to the next payment
  (`paidLateInterestEmail`), and the job's next steps name it. The cash CSV gains four columns at the
  end (the rate, interest on past-due applications, interest on applications paid late, and which).
  An application only marked paid, with payments short of what it paid, is left out: its pay date is
  not known.
- Late-payment interest, part 3a (2026-11-28, interest-settlement, every plan): each application on
  "Interest earned on late payments" can be marked billed (on the next application or a separate
  invoice) or waived, with the day and an optional note (`PUT .../pay-apps/:id/late-interest`,
  `services/payapps/interest-settlement.ts`, migration 0092). A marked one leaves the list and the
  job's next steps, and sits under "Billed or waived" with the interest figure of the day it was
  marked and an undo; the totals gain `paidLateBilledCents`. Refused for an application not on the
  paid-late list, a future day or one before the last payment; deleting a payment (the application
  reopens) clears the mark. The history logs each mark and undo; the cash CSV's last column names
  billed or waived ones.
- Late-payment interest, part 3b (2026-11-28, late-interest-part-3b-qbo-invoice, Crew and up): on
  the cash page's paid-late list, "Invoice in QuickBooks" sends the interest as its own invoice to
  the GC, numbered `LI` + the application's invoice tail, one line on a "Late Payment Interest" item
  that states the balance, due and paid dates, days late and the rate with its source, and marks the
  interest billed if it was not ("Already in QuickBooks" records one typed by hand). Refused for
  waived interest; a retry finds the invoice by number (`sendInterestInvoice`,
  `src/shared/qbo-interest.ts`, migration 0094; docs/QUICKBOOKS.md, "Late-payment interest").
- Late-payment interest, four more statutes (2026-11-28, prompt-pay-four-states, every plan): "Fill
  from a statute" on the job page now offers Minnesota (Minn. Stat. § 337.10, subd. 3: 1.5% a month,
  10 days), Ohio (Ohio Rev. Code § 4113.61: 18% a year from the 11th day), New York (Gen. Bus. Law
  §§ 756-a, 756-b: 1% a month or part, 7 days, private projects of $150,000 or more) and Kansas
  (K.S.A. 16-1803(f), (g): 18% a year, 7 business days, the preset's note saying to set the pay terms
  to match), each read whole on the state's own code site that day (excerpts in
  `ventures/pay-app-guides/sources/2026-11-28-prompt-pay-four-states.md`); eight in all. The free
  guide's table and calculator gained the same rows (Kansas in the table only, since the calculator
  counts calendar days). Read and left out: Maine, Vermont and Delaware (a changing rate set
  elsewhere), Missouri (a ceiling a court may award). Not modelled: Minnesota's $10 monthly minimum.
- Fix, retainage rate cut after a line's release (2026-11-27, retainage-rate-cut): a line whose
  retainage was released in full (10% of $10,000, $1,000 released) went to -$500 when a later
  application cut the rate to 5% (the common "5% after half complete") or to 0% for the final
  billing. Line 5b showed the -$500 with no stored materials, the current payment due paid it out a
  second time, and the blocking "released exceeds held" warning stopped the application from being
  submitted. Now a release an earlier application held enough to cover is capped at what the line
  holds at the new rate (`acceptedReleased` in `src/shared/payapp-math.ts`), so the line stays at
  zero; a release entered this period, or an opening release never checked, above what the line
  holds is still flagged. Four tests in `payapp-math.test.ts` ("a line released in full, then the
  rate is cut"), including a 0% final application paying exactly the contract sum.

- New job page leads with the schedule of values (2026-11-28, new-job-page-empty-modules-collapsed):
  a walk of the first session (sign up, add a job) showed a new job's page at ~2,930 px on a laptop
  and ~4,530 px on a phone, five empty entry forms (RFIs, schedule, punch list, close-out's two)
  stacked under the schedule of values and the first pay application. An empty RFI log, schedule,
  punch list or close-out list now shows its one-line explanation and a start button ("Log an RFI",
  "Add your first activity", "Start the punch list", "List the close-out documents"); the form opens
  on the button (cursor in its first field), on the jump links at the top of the job or a link with
  the module's anchor (the weekly email's `#rfis`), and stays open once anything is in it
  (`src/client/components/start-open.tsx`). Same page now ~2,280 px and ~3,290 px. Checked in
  `test/e2e/01-first-pay-app.spec.ts`.
- Preliminary notice: Arizona (2026-11-28, az-preliminary-twenty-day-notice, Crew and up, with lien
  waivers). The job page's "Preliminary notice of right to lien" panel now prints Arizona's preliminary
  twenty day notice (Ariz. Rev. Stat. § 33-992.01), the notice every sub, supplier and design
  professional (not a wage laborer) serves on the owner, the original contractor, the lender and the
  party it contracted with "as a necessary prerequisite to the validity of any claim of lien".
  Subsection D prescribes a whole form, so it prints whole: every caption in the statute's words, the
  boldface Notice to Property Owner, the two ten-day paragraphs at the page's largest type, and the
  § 33-992.02(1) acknowledgment of receipt where the form says to insert it. Prefilled from the job:
  owner, GC and address (as original contractor and as the party contracted with), site, company and
  the estimate (contract sum plus approved change orders); the user adds the company's address, the
  work, the county and, optionally, the lender and legal description. `packages/lien-waivers/src/az-notice.ts`,
  snapshot `sources/az-33-992.txt` (azleg.gov, read 2026-11-28), checked word for word by
  `test/az-notice.test.ts`; API test in `test/worker/notices.test.ts`. Not yet: counting Arizona's 20
  days on the job and a log of notices mailed (as California's), and the § 33-992.02(2) affidavit of
  mailing.
- Notice of furnishing: Michigan (2026-11-28, mi-notice-of-furnishing, Crew and up, with lien
  waivers). The job page's "Preliminary notice of right to lien" panel now prints Michigan's notice of
  furnishing (Mich. Comp. Laws § 570.1109), which every sub and supplier serves on the designee and
  the general contractor named in the notice of commencement within 20 days after first furnishing;
  a claim of lien must carry its proof of service (§ 570.1111(4)), and a late one loses the earlier
  work to the extent the owner paid on a sworn statement or waiver (§ 570.1109(6)). Subsection 4
  prescribes the form, so it prints whole: each blank's parenthesised caption, the liber/page/county
  sentence "or (a copy of which is attached to this notice)", and the WARNING TO OWNER in bold.
  Prefilled: the GC as the other contracting party and the company's name; the designee is left for
  the user (it comes from the notice of commencement, which PayApps does not hold). Liber, page and
  county are optional (blank prints lines, for a home's unrecorded notice of commencement attached
  instead). `packages/lien-waivers/src/mi-notice.ts`, snapshot `sources/mi-570-1108-1109.txt`
  (legislature.mi.gov, read 2026-11-28), checked word for word by `test/mi-notice.test.ts`; API test in
  `test/worker/notices.test.ts`. Front door: `ventures/pay-app-guides/michigan-notice-of-furnishing.html`.
  Not yet: counting the 20 days on the job (with §§ 570.1108(10), (11)'s delays), a log of notices
  served with the certified mail receipts, the proof of service the claim of lien attaches, and the
  laborer's notices (§ 570.1109(2), (3)).
- Notice of furnishing: Ohio (2026-11-28, oh-notice-of-furnishing, Crew and up, with lien waivers). The
  job page's preliminary notice panel now prints Ohio's notice of furnishing (Ohio Rev. Code § 1311.05),
  which a sub or material supplier serves on the owner's designee and the original contractor named in
  a recorded notice of commencement within 21 days after first furnishing; a late one keeps only the 21
  days before service and after (§ 1311.05(D)). Division (B) prescribes the form, so it prints whole:
  the "(For use in connection with improvements to property other than public improvements)" line,
  each blank's caption, and the WARNING TO OWNER in bold; a line is added for the original contractor's
  address and the date, which the statute prints without one. Prefilled: the original contractor, its
  address, the GC as the other contracting party, the job's location and the company's name; the
  designee and the date first furnished are left for the user. `packages/lien-waivers/src/oh-notice.ts`,
  snapshot `sources/oh-1311.txt` (codes.ohio.gov, read 2026-11-28), checked word for word by
  `test/oh-notice.test.ts`; API test in `test/worker/notices.test.ts`. Front door:
  `ventures/pay-app-guides/ohio-notice-of-furnishing.html` (with a 21-day calculator and the § 1311.04(I),
  (J) extensions). Not yet: counting the 21 days on the job, a log of notices served, and the public
  improvement notice to the principal contractor (§ 1311.261).
- Deadlines skip federal holidays (2026-11-28, lien-deadline-holidays): the lien deadline, the Miller
  Act notice and suit dates and every state bond claim step now step their act-by date back past an
  observed federal holiday (5 U.S.C. § 6103(a), OPM's weekend rule) as well as a weekend, since the
  recorder or clerk is closed then; the earlier date is always safe whether or not a state rolls a
  deadline forward. The job panel and the cash page say which holiday moved it ("the statute's date,
  2026-11-26, is Thanksgiving Day, a federal holiday"). The list moved to `src/shared/federal-holidays.ts`
  (no imports; the job schedule re-exports it), and the free mechanics lien deadline calculator got the
  same rule, so the parity grid still holds. State-only holidays (Cesar Chavez Day, the day after
  Thanksgiving in many counties) are not modeled. Found while checking: Texas's second bond notice
  for a November 2026 last day falls on Washington's Birthday 2027 and was shown as that Monday.
- Sworn statement saved with the job (2026-11-28, every plan, sworn-statement-saved): the statement's
  parties, paid and owing columns were kept in one browser's storage, so the next month's statement
  started blank on any other computer and for anyone else in the company. Now an editor's changes are
  saved with the job as they type (`PUT .../sworn-statement/draft`, one row per job in
  `sworn_statement_drafts`, migration 0094, replaced whole on each save; `swornDraftSchema` in
  `src/shared/sworn-statement.ts` takes a half-typed list that printing would refuse, with the same money
  and 300-row limits), everyone in the company reads it, and the page says who saved it last and when.
  A viewer's changes stay in their browser; a draft kept in a browser before this is picked up once and
  saved. "Clear" deletes it for everyone. Tests: `test/worker/sworn-statement.test.ts` (save, read as a
  viewer, replace, clear, half-typed, refusals, viewer 403, another company 404) and
  `test/e2e/05-sworn-draft.spec.ts` (typed, browser storage wiped, still there; cleared).
- Sworn statement checked against the last one kept (2026-11-28, every plan, sworn-statement-compare):
  whoever releases a draw reads the statements side by side, so the statement being typed is now
  checked against the copy kept for the previous pay application (`compareWithPrevious` in
  `src/shared/sworn-statement.ts`; the previous copy is the newest one whose `swornCopyKey` differs, so a
  reprint of this pay application is not compared with itself). Warnings: a party listed last time and
  missing now, a party's paid to date going down, its paid + owing + retainage going down (own forces
  left out, several rows for one party added together), and a statement date before the last one's.
  Shown as "Against the statement given ..." beside the live checks. Tests:
  `src/shared/sworn-statement.test.ts` and `test/e2e/06-sworn-compare.spec.ts` (downloaded and kept,
  next month's lower paid flagged, fixed and cleared).
- Sworn statement kept per pay application (2026-11-28, every plan, sworn-statement-copies): the draft
  moves on each month ("Start next month" carries owing into paid), so the statement a lender or title
  company was sent for pay app 4 could not be printed again once pay app 5's figures were typed. Now an
  editor's "Download PDF" also keeps the statement as that pay application's copy
  (`POST .../sworn-statement/copies`, `sworn_statement_copies`, migration 0096): the full print schema
  and the same error checks, so a copy is only ever a statement that printed. One copy per job and pay
  application (`swornCopyKey`: the pay application as named, ignoring case and spacing, else the
  statement date), so downloading a corrected statement again replaces it; up to 240 per job. A
  "Statements kept" table under the form lists them newest first (pay app, date, given to, parties,
  owing, balance, who kept it), prints each again from what was kept (`GET .../copies/:id/statement.pdf`,
  everyone in the company), opens one back into the form to correct it, and lets editors remove one.
  Tests: `test/worker/sworn-statement.test.ts` (keep, replace for the same pay app, a second month,
  reprint after the draft moved on, refusals, viewer lists and prints but gets 403 on keep and remove,
  another company 404 on all four routes) and `swornCopyKey` in `src/shared/sworn-statement.test.ts`.
  Next, if people ask: the kept statement attached to the pay application's backup packet.

- Lien waivers: Mississippi part 3, the time computation (2026-11-28, ms-time-computation). § 85-7-425
  counts time under the lien article by Miss. Code Ann. § 1-3-67, now read (FindLaw's copy; the official
  LexisNexis Code still out of reach), with § 3-3-7(1)'s ten legal holidays (a Sunday holiday makes the
  Monday one; Confederate Memorial Day included, the Friday after Thanksgiving not), in
  `packages/lien-waivers/src/ms-dates.ts` (no imports, aliased `@lien-waivers/ms-dates` for the browser)
  and `sources/ms-1-3-67-and-3-3-7.txt`. A waiver whose 60th day is a Saturday, Sunday or legal holiday
  shows the day the period runs to (`lastDay` on the clock; the countdown still runs to the 60th day), on
  the pay app, in the cash report and the weekly email; on the closed days in between it says the
  period is still open rather than ended; an affidavit filed on the moved day is not late. The two days
  to the owner's copy leave out the weekends and holidays in between (filed Friday, due Tuesday).
  A county's own holiday and a clerk's office closed for other reasons are not known, and can only make
  the true day later. Georgia (O.C.G.A. § 1-3-1 not read) still counts calendar days. Tests:
  `test/ms-dates.test.ts` in the package, `src/shared/ms-waiver-clock.test.ts` here.

- Pencil draft review (2026-11-28, pencil-draft): many GCs want each sub's month as an unsigned
  "pencil" a few days before the official application, mark it up and expect the official copy on
  their figures. A draft's PDF and PDF with backup print as the pencil copy with `?pencil=1` (every
  page marked "PENCIL DRAFT - FOR GC REVIEW, NOT FOR PAYMENT", file named `-pencil`; ignored once
  submitted). The draft's "Pencil draft for the GC" panel takes the GC's figures per line (work this
  period and stored materials), typed or pasted as a column from the GC's sheet, shows each line's
  change before retainage against the draft as it was when the markup was opened, puts the GC's
  figures in the continuation sheet in one step (a unit-price line the GC changed is kept in
  dollars; retainage released untouched; Save then recomputes line 8 with per-line rates), and drafts
  the cover note listing the revised lines (`src/shared/pencil-review.ts`,
  `src/client/components/pencil-review.tsx`). Next, if contractors ask: the GC's markup saved with
  the draft (it lives in the page until saved into the lines), and reading it from the GC's returned
  spreadsheet with the SOV import's reader instead of a pasted column. Front door: the pencil draft
  section of pay-app-guides' how-to-fill-out-a-pay-application page, and since 2026-12-01 (pencil-draw)
  its own page, `pay-app-guides/pencil-draw.html`, with a free in-browser reconciler and cover note.
- Texas notices of claim, part 5, receipts per record (2026-11-29, Crew and up, tx-notice-receipt):
  each Texas notice in the log (a month's § 53.056 notice, the § 53.057 retainage notice, a § 53.055
  copy of the filed affidavit) keeps its own files: the certified mail receipt, the return receipt,
  tracking record or signed hand-delivery receipt (§ 53.003(b)), the file-stamped affidavit, and a
  copy of the notice as sent ("Attach receipt or proof" on the record, "Receipts and proof (2)" once
  it has some). Same rules as the Miller and California notice files: the extension allow-list, 10
  files a notice, the company's one storage limit (`usedBytes` counts them), downloads as
  attachments with nosniff. Table `tx_notice_files` (migration 0101), keys under
  `.../projects/{id}/tx-notices/{sendId}/`; deleting the record deletes its objects first, deleting
  the job its whole prefix. Endpoints `GET/POST .../notices/tx/sends/:id/attachments` and
  `GET/DELETE .../attachments/:fileId`; each file added or removed lands in the job history with the
  notice's own description. The send DTO gains `fileCount`. `test/worker/tx-notice-files.test.ts`
  (list, count, download headers, history text, shared storage total, record and job delete, viewer
  and plan gates, tenant isolation). The Texas lien notice guide names it. Why: the lien affidavit
  must state "the date each notice of the claim was sent to the owner and the method by which the
  notice was sent" (§ 53.054(a)(8)), so the receipt is what the claim rests on months later.
- Texas notices of claim, part 6, the lien affidavit for unpaid work filed (2026-11-29, Crew and up,
  tx-lien-affidavit-filed). Part 4 tracked only the retainage affidavit (§ 53.052(d)); the affidavit
  most subs file is the one for unpaid labor or materials (§ 53.052(b), (c)), and until now the job's
  Texas lien deadline line kept saying "file by" after it was filed. Under the Texas log, "Lien
  affidavit for unpaid work" shows the last day to file from the job's saved last day of work (the
  15th day of the fourth month after, third on a residential project; `txLienAffidavitDue`) and saves
  the day it was filed and the clerk's instrument number (`projects.tx_lien_affidavit_filed_on`,
  `tx_lien_affidavit_recording`, migration 0106, `PUT .../notices/tx/lien-affidavit-filing`; a future
  day is refused, null clears both, the job history keeps each change). The filing ends the job's
  Texas lien deadline line on the cash page and in the weekly email (the date stays on the job), and
  starts its own § 53.055 copies, recorded as a new notice kind, "Copy of the filed lien affidavit for
  unpaid work" (`lien-affidavit-copy`, timed against its own filing day; a retainage copy does not
  count for it, and the retainage copy is now labelled "for retainage"), and the § 53.158(a) suit,
  60 days ahead while the job's sent pay apps have a balance (`txWorkAffidavit`,
  `txWorkAffidavitTexts` in `src/shared/tx-notices.ts`). A filing after the date shows as late. Not
  modelled: § 53.052(b)(2)'s specially fabricated materials (the panel says to count from that month
  if it is later). Tests: `packages/lien-waivers/test/tx-notice.test.ts` (the two § 53.052 phrases
  against the snapshot, the dates, the new kind's timing), `src/shared/tx-notices.test.ts` (dates by
  hand from 10 March 2027, the Saturday suit anniversary, the copies' window, residential, late) and
  `test/worker/tx-notice-log.test.ts` (the lien line until filed and gone after, the copies, the
  retainage copy not counting, refusals, history, role and tenant gates). Not legal advice.
- Installable app, part 1 (2026-11-29, every plan, payapps-installable-app): PayApps installs to a
  phone's home screen or a desktop as its own window (`public/manifest.webmanifest`, icons in
  `public/icons/` incl. a maskable one and the Apple touch icon), with an "Install app" button in the
  header when Chrome, Edge or Android offer their prompt (`src/client/lib/pwa.ts`; Safari and Firefox
  use their own Add to Home Screen menu). A service worker generated at build time
  (`src/client/pwa/service-worker.ts`, emitted as `/sw.js` by `pwaServiceWorker` in `vite.config.ts`,
  production builds only) caches the app shell and the build's hashed files (about 1.8 MB) on
  install, serves page loads network first with the shell as the offline fallback, and drops the
  previous deploy's cache on activate. It never touches `/api/*`, `/pay/*`, `/ocr/*`, other origins
  or non-GET requests, so Cache Storage holds no company data and sign-out leaves nothing to clear.
  Offline, a banner says nothing loads or saves until the connection is back. Tests:
  `src/client/pwa/service-worker.test.ts` (the routing table, the precache list, and the generated
  worker run against a fake service-worker global: install, activate, an API request left alone, the
  offline fallback). Checked by hand in Chromium against `pnpm preview`: the worker controls the page,
  58 entries cached, none under `/api/`, and an offline reload shows the shell and the banner. Why:
  daily reports, T&M tickets and punch-list photos are filled in on the job site, often on a phone with
  poor signal; an icon on the home screen is how a field app gets opened at all. Part 2 is the next
  entry.
- Installable app, part 2 (2026-11-29, every plan, payapps-offline-drafts): a new daily report or
  T&M ticket is kept on the device while it is typed, and one saved with no signal waits in a device
  outbox and goes to the server by itself when the connection is back (`src/client/lib/outbox.ts`,
  `components/device-draft.tsx`, `components/outbox-panel.tsx`). The draft is saved to local storage
  on every change, under the signed-in user, company and job, and offered back ("Continue it" or
  "Discard") when the page is opened again; Save and Cancel clear it. Save checks the form with the
  same rules as online first, then, when the browser is offline or the request never reaches the
  server (fetch's TypeError, not a server answer), queues the exact request body. A strip under the
  offline banner on every page lists what waits and sends it when the app opens, when the browser
  reports the connection back, when the app returns to the front and every 30 s, one send at a time,
  oldest first, only for the user who wrote it. A 401, 408, 429 or 5xx stops the run and waits; any
  other refusal (a report already there for that day, a ticket number taken meanwhile) stays listed
  with the server's message and "Edit" (the form goes back as the page's draft), "Try again" or
  "Discard"; nothing is dropped without the user's say. A replay whose first try did land answers
  the same 409 (one report per day, one number per ticket), never a duplicate. A new ticket's number
  starts past any ticket already waiting for that job. Sign-out asks first when anything waits, then
  clears the drafts and the outbox; `/api/me` failing for lack of signal no longer reads as signed
  out (it throws, so the last answer is kept). Tests: `src/client/lib/outbox.test.ts` (order,
  refusal, lost connection, transient answers, one flush at a time, Edit, ticket numbers, drafts,
  sign-out) and `test/unit/offline-daily-report.test.tsx` (a save with no network queued, a draft
  surviving the page, the strip sending and showing a 409). Left out, next if contractors ask: pages
  opened for the first time offline (the service worker still caches no company data, so a job page
  needs one load with signal), photos taken offline (they need the saved report's id), and edits to
  an existing report offline.

- Deadline calendar feed (2026-11-29, deadline-calendar-feed, every plan, any member for themselves): "Deadlines in
  your calendar" on the cash page makes a private iCalendar link (`/api/calendar/<token>.ics`, plus a webcal:// one
  that opens the calendar app) to subscribe to from Google Calendar, Outlook or Apple Calendar. All-day events with
  stable UIDs, so an update moves the event instead of copying it: each unpaid application on its due date by the
  job's pay terms with the amount still owed (pay-when-paid ones waiting on the owner are left off, never guessed),
  each job's lien or bond claim date to act by (and the Miller Act suit date when the notice is the date shown) with
  a 14-day alarm, insurance certificates and company documents expiring (30-day alarm), RFIs and submittals due back,
  the last day to send a submittal (submitBy), and punch list and close-out items due. 90 days back to two years
  ahead; the sample job never. Every date is one the app already computes (`deadlineEvents` in
  `src/shared/deadline-calendar.ts` reads the cash report and the digest's inputs), so the calendar cannot disagree
  with the page. The token (256 bits) is the credential a calendar app sends: only its SHA-256 is stored
  (`calendar_feeds`, migration 0107; the company export drops the `token_hash` column like every credential column), the link is shown once, a new link
  stops the old one, "Turn off" deletes it, and the feed answers 404 once the member leaves the company or for any
  unknown token, without saying which. `lastFetchedAt` (written at most hourly) tells the member whether a calendar
  has picked it up. Tests: `src/shared/deadline-calendar.test.ts` (events, RFC 5545 escaping and folding),
  `test/worker/calendar-feed.test.ts` (no session, hash only, replace, leave, sample job). Not done, if people ask:
  Georgia and Mississippi waiver 90/60-day clocks, state bond claim step dates and Texas monthly notice dates as
  their own events (they show on the cash page and in the weekly email today); a company-wide feed for an office
  calendar; per-kind filters.
- Subcontractors' insurance, part 1 (2026-11-30, every plan,
  subcontractor-compliance-documents-lower-tier-certificates): `/orgs/:orgId/sub-insurance` keeps the
  certificates of insurance the company collects from its own lower-tier subs, typed from each ACORD
  25: the sub's name (suggested from the subcontracts on the cost pages), coverage, insurer, policy
  number, the job it was issued for or every job (a blanket certificate), dates, additional insured,
  waiver of subrogation, an email for renewals and notes; status on today's date by the company
  certificate rule (expired on the day, expiring 30 days before); archived when renewed. Every
  lower-tier subcontract on an open job (job-cost commitments of kind "subcontract") is checked for a
  current general liability and workers' compensation certificate from that sub, the names matched
  with case, punctuation and company suffixes ignored ("Ace Drywall, Inc." = "Ace Drywall LLC"):
  "Subs to chase" lists each sub's missing, expired and expiring coverages with an "Email a request"
  mailto (the contractor's own email program; PayApps sends nothing), and the Projects page shows a
  one-line note while any is open. Why: a contractor answers for its subs' insurance (an uninsured
  sub's injury lands on its workers' comp policy, and the insurer's premium audit bills an uninsured
  sub's payroll), and small GCs pay COI-tracking tools for exactly this list; the subcontracts were
  already typed for job costing. Endpoints `GET/POST /api/orgs/:orgId/sub-certificates`,
  `PATCH/DELETE .../:id` (editors; a job of another company is not found); pure rules
  `src/shared/sub-certificates.ts`, service `services/sub-certificates.ts`, table `sub_certificates`
  (migration 0111; in the company export by its `org_id`). Privacy policy version 2026-11-30.2 names
  the new data. Tests: `src/shared/sub-certificates.test.ts` (name matching, gaps, ordering, the
  email), `test/worker/sub-certificates.test.ts` (flow, closed jobs, archive, validation, roles, two
  companies). Not done, if people ask: the subs' gaps in the weekly email (done 2026-12-01, part 3), a warning on a
  commitment's cost entry when its sub has a gap, limits checked against what the GC's contract flows
  down, subs' W-9s and licenses (files kept with each certificate done 2026-11-30, next entry).
- Subcontractors' insurance, part 2, files per certificate (2026-11-30, every plan,
  sub-certificate-files): each certificate on `/orgs/:orgId/sub-insurance` keeps its own files, the
  ACORD 25 PDF the sub's agent sent and the additional insured and waiver of subrogation
  endorsements, through the same files panel as the company's own certificates ("Add the PDF", then
  "Files (n)"; every member downloads, editors add and delete). Same type allow-list, nosniff
  attachment downloads, 10 files per certificate and the company's one storage limit as every other
  file. Deleting the certificate deletes its objects; deleting a job deletes the objects of the
  certificates issued for that job (read before the job goes, purged after, so a failed delete keeps
  them); a blanket certificate stays. `files` on each certificate in the list. Endpoints
  `GET/POST /api/orgs/:orgId/sub-certificates/:id/attachments`, `GET/DELETE .../attachments/:fileId`;
  service `services/sub-certificate-files.ts`, table `sub_certificate_files` (migration 0119; in the
  company export by its `org_id`), keys under `orgs/{orgId}/sub-insurance/{certificateId}/`. Privacy
  policy version 2026-11-30.3 names the files. Why: a typed record says what a certificate claims,
  and the premium auditor, the GC and the company's own insurer each ask for the certificate itself;
  every COI-tracking tool small GCs pay for keeps the PDF. Test: `test/worker/sub-certificate-files.test.ts`
  (list, download headers, the files on the list and on an edit, type and kind refusals, the shared
  storage total, certificate delete, job delete keeping a blanket certificate's file, viewer and
  editor gates, tenant isolation). Not done, if people ask: reading the typed fields from the
  uploaded ACORD 25 (the company certificates' exhibit reader reads requirements, not certificates).
- Subcontractors' insurance, part 3, in the weekly email (2026-12-01, every plan,
  sub-insurance-weekly-email): the first "Not done" of part 1. The weekly "money to chase" email
  lists the lower-tier subs whose general liability or workers' compensation certificate is
  missing, expired or expiring for a subcontract on an open job, one line a sub ("Ace Drywall:
  general liability expired 2026-11-20 (Mesa Clinic, Oak Ave); no workers' compensation
  certificate for Mesa Clinic."), a lapsed blanket certificate once with every job it covers, at
  most four phrases a sub, missing first, then expired, then expiring, capped at 10 subs with the
  rest counted, a summary line and a link to `/sub-insurance`; the cash page's preview counts them.
  An expired or expiring one sends the email on its own. A missing one is listed (and sends it)
  only once the company keeps any sub certificate (archived included): subcontracts are typed for
  job costing by companies that track subs' insurance elsewhere, and a weekly list of every sub
  they never entered would teach them to ignore the email. The sample job is left out. Rules in
  `src/shared/cash-digest.ts` (`subs`, `MAX_DIGEST_SUBS`) and `src/shared/sub-certificates.ts`
  (`subsToChase`, `subToChaseText`); inputs `companySubInsuranceInputs` in
  `services/sub-certificates.ts`. No new data, so no privacy policy change. Tests:
  `src/shared/cash-digest.test.ts` ("cashDigest subs' insurance": sends alone, quiet when current,
  missing only with a certificate on file, order and cap), `src/shared/sub-certificates.test.ts`
  (grouping, the phrase cap), `test/worker/digest.test.ts` (mailed and escaped; a company with
  subcontracts and no sub certificates gets nothing), `test/unit/cash-page.test.tsx` (preview).
  Not done, if people ask: the warning on a commitment's cost entry when its sub has a gap (done
  2026-12-01, part 5).
- Subcontractors' insurance, part 4, flow-down limits (2026-12-01, every plan,
  sub-insurance-flow-down-limits): the "limits checked against what the GC's contract flows down"
  Not done of part 1. A job's insurance requirement line (Insurance the subcontract requires) gains
  "Your subs on this job must carry it too (flows down)"; each subcontract on that job is then
  checked for that coverage (joining GL and workers' comp, so a flowed-down auto line asks subs for
  an auto certificate) and the sub's current certificate against its limits and endorsements, with
  the same rules as the company's own (`checkRequirements`: a limit not typed is "not recorded",
  never met; the sub's umbrella counts only when the line says so). A short certificate is the new
  problem "short" ("Below requirements" on Subs to chase, with each shortfall listed; ranked after
  expired and before expiring, and shown instead of expiring), in the weekly email ("general
  liability below the job's requirements (Mesa Clinic)", counted in the summary) and in the
  drafted request ("- General liability: each occurrence $1,000,000, additional insured for Mesa
  Clinic (the certificate we have does not show all of it)"). Sub certificates gain the each
  occurrence and aggregate limits and primary and non-contributory (typed, optional). Nothing flows
  down until ticked: many subcontracts accept lower limits from lower tiers. Migration 0123
  (`project_insurance_requirements.flows_down`; `sub_certificates.each_occurrence_cents`,
  `aggregate_cents`, `primary_noncontributory`); no new kind of data (the privacy policy already
  covers what is typed from each certificate). `flowDownShortfalls` and `FlowDowns` in
  `src/shared/sub-certificates.ts`, `flowDownRequirements` in `services/insurance-requirements.ts`.
  Why: GCs' subcontracts make the contractor flow the same insurance to its subs, and a sub at
  $500,000 on a job that requires $1,000,000 is the gap a GC's or the insurer's audit finds; COI
  tools for small GCs check limits, not just dates. Tests: `src/shared/sub-certificates.test.ts`
  ("with flowed-down requirements": met, short limit and endorsement, not recorded, one job only,
  umbrella, an added coverage, expired vs short vs expiring, order, email and phrase),
  `test/worker/sub-certificates.test.ts` (a requirement not flowed down is quiet, flowed down is
  short, the renewal clears it, a negative limit refused), `test/worker/insurance-requirements.test.ts`.
  The insurance section of the marketing site says so (catalogue re-exported). Not done, if people
  ask: the warning on a commitment's cost entry when its sub has a gap (done 2026-12-01, part 5),
  reading limits from the sub's uploaded ACORD 25.
- Subcontractors' insurance, part 5, on the job-cost page (2026-12-01, every plan,
  sub-insurance-gap-on-cost-entry): the "Not done" of parts 3 and 4. `GET .../job-cost` carries
  `subInsuranceGaps`, the job's own lower-tier subs with a general liability or workers'
  compensation certificate (or a flowed-down coverage, part 4) missing, expired, short of the job's
  requirements or expiring (`jobSubCertificateGaps`: the weekly
  email's rule, so a missing one counts only once the company keeps any sub certificate; a closed
  job has none). Each subcontract on the job-cost page whose sub has a gap says so under its name
  ("Ace Drywall: workers' compensation expired 2026-11-20. Get a current certificate before paying
  them."), and the "Add cost" form says it again for the vendor picked or typed, matched by
  `vendorKey` (any spelling), before the cost is saved; an expiring-only gap asks for the renewal
  before the next payment instead. Both link to `/sub-insurance`. It warns and never blocks: the
  contractor may have the renewal in hand or a reason to pay. Rules `jobSubCertificateGaps`,
  `gapsForVendor`, `payWarningText` in `src/shared/sub-certificates.ts`; component
  `SubInsuranceWarning` in `src/client/pages/job-cost.tsx`. No new data, so no privacy policy
  change. Marketing site features bullet and llms.txt updated (catalogue re-exported). Tests:
  `src/shared/sub-certificates.test.ts`, `test/unit/commitment-edit.test.tsx`,
  `test/worker/sub-certificates.test.ts` (the job's gaps, other job, closed job). Why: the
  insurance check matters at the moment of paying the sub (an uninsured sub's payroll lands on the
  contractor's premium audit), and the job-cost page is where that sub's invoice is entered; COI
  tools small GCs pay for flag the sub at payment time for the same reason. Not done, if people ask:
  the same note on a QuickBooks bill import line for that sub (done 2026-12-02, part 6, next
  entry), subs' W-9s and licenses (done 2026-12-04, below).
- Subcontractors' insurance, part 6, on QuickBooks bill import (2026-12-02, every plan with
  QuickBooks, qbo-bill-sub-insurance): the first "Not done" of part 5. Under "Costs from
  QuickBooks", each bill, check or card line not yet imported whose vendor is one of the job's subs
  with a gap carries the job-cost page's warning ("Ace Drywall: workers' compensation expired
  2026-11-20. Get a current certificate before paying them." and the Subs' insurance link), matched
  by `vendorKey` (QuickBooks' "ACE Drywall, Inc." is the subcontract's "Ace Drywall"). While a
  ticked line is from such a sub, a line under "Import n as costs" names the subs once each and says
  importing records the cost and the certificates are checked before the bill is paid. A credit
  (vendor credit, card credit) and an already imported line say nothing. Warns, never blocks. The
  bookkeeper enters most subs' invoices in QuickBooks, not on the cost form, so without this the
  part 5 warning was never seen for them. `vendorsWithGaps`, `importGapText` in
  `src/shared/sub-certificates.ts`; `SubInsuranceWarning` moved to
  `src/client/components/sub-insurance-warning.tsx` (re-exported from the job-cost page). No new
  data, so no privacy policy change. Marketing features and llms.txt say so (catalogue
  re-exported). Tests: `src/shared/sub-certificates.test.ts` ("vendorsWithGaps and
  importGapText"), `test/unit/job-cost-qbo.test.tsx` (rows warned in two spellings, credit and
  imported line quiet, the import line goes when the sub's lines are unticked). Not done, if people
  ask: a sub's bill whose vendor has no subcontract typed on the job is not checked (gaps come from
  the job's subcontracts, as in parts 1 to 5); purchase order lines (a PO imported as a subcontract
  is warned on its row once imported).
- Subcontractors' W-9s and licenses (2026-12-04, every plan, sub-w9-licenses): the subs' insurance
  page gains a "W-9s and licenses" section (`#sub-documents`) where the contractor records each
  lower-tier sub's W-9 (that it has one and the date signed; the TIN is never stored and the schema
  refuses a number on a W-9, including by editing a numbered license into one) and its contractor's
  licenses, business licenses or other dated papers (class, state, number, issue and expiry dates).
  Every vendor of a subcontract on an open job without an active W-9 is listed under "W-9s and
  licenses to chase" (names matched as `vendorKey` matches them); a license is never reported
  missing (which trades and states need one varies too much), only one typed that is expired or
  expires within 30 days, per kind, class and state, with a renewal on file in force (or starting by
  the expiry day) quieting it. "Email a request" drafts the ask (the W-9 line asks for a secure
  upload or mail, since a signed W-9 shows the TIN). The job-cost page's subcontract and "Add cost"
  warnings say it again for that sub ("no W-9 on file; CA contractor's license expired ...") once the
  company keeps any sub document, the certificates' rule. Endpoints `GET/POST
  /api/orgs/:orgId/sub-documents`, `PATCH/DELETE .../:id` (editors); pure rules
  `src/shared/sub-documents.ts`, service `services/sub-documents.ts`, table `sub_documents`
  (migration 0128; in the company export by its `org_id`); component
  `components/sub-documents.tsx`. Privacy policy version 2026-12-04.1 names the new data. Marketing
  site's licenses module and llms.txt updated (catalogue re-exported). Tests:
  `src/shared/sub-documents.test.ts`, `test/worker/sub-documents.test.ts`. Why: a contractor that
  pays a sub needs its TIN for the 1099-NEC and can owe backup withholding without one, and GCs and
  owners ask that lower tiers be licensed; COI-tracking tools small GCs pay for collect the W-9 and
  license next to the certificate. Not done, if people ask: files kept with each sub document (done
  2026-12-06, "files per record" entry below), the subs' W-9 and license gaps in
  the weekly email (done 2026-12-06, next entry), (the 1099-NEC list from the job costs is done, year-end 1099 list below), and a sourced guide section (irs.gov
  was unreachable from the session).
- Subcontractors' W-9s and licenses in the weekly email (2026-12-06, every plan,
  subcontractor-compliance-documents-weekly-email): the "weekly email" Not done of the entry above.
  The "money to chase" email gains "Subs' W-9s and licenses to chase": one line a lower-tier sub
  on an open job with no W-9 on file or a license (or other dated paper) expired or expiring within
  30 days ("Ace Drywall, Inc.: no W-9 on file; CA contractor's license (C-9) expired 2026-11-20
  (Mesa Clinic, Oak Ave)."), missing first, then expired, then expiring, at most four phrases a sub
  and the sub's open jobs once, capped at 10 subs with the rest counted, a summary line ("2 subs, 1
  with no W-9 on file and 1 with a license expired") and a link to `/sub-insurance#sub-documents`;
  the Cash page's preview counts them. An expired or expiring license sends the email on its own;
  a missing W-9 is listed (and sends it) only once the company keeps any sub document (archived
  included), the certificates' rule, so a company that keeps W-9s elsewhere is not told about every
  sub weekly. The sample job is left out. Also fixed: a license named for a city or county ("Mesa
  business license") was lowered to "mesa business license" mid-sentence in the gap message, the
  payment warning and the request email; only the kind's own label is lowered now. Rules
  `subDocumentsToChase`, `subDocumentsToChaseText` in `src/shared/sub-documents.ts` and
  `subDocuments`, `MAX_DIGEST_SUB_DOCUMENTS` in `src/shared/cash-digest.ts`; inputs
  `companySubDocumentInputs` in `services/sub-documents.ts`. No new data, so no privacy policy
  change. Marketing site's licenses module and llms.txt updated (catalogue re-exported). Tests:
  `src/shared/cash-digest.test.ts` ("cashDigest subs' W-9s and licenses": sends alone, quiet when
  current, missing only with a document on file, independent of certificates, order and cap),
  `src/shared/sub-documents.test.ts` (grouping, phrase cap, "today"), `test/worker/digest.test.ts`
  (mailed and escaped; a company with subcontracts and no sub documents gets nothing),
  `test/unit/cash-page.test.tsx` (preview). Why: the weekly email is where a contractor sees what
  to collect before the next payment run, and a missing W-9 found in January (1099-NEC season)
  is too late to have asked for it cheaply; COI-tracking tools small GCs pay for send the same
  reminder. Not done, if people ask: an .ics reminder for a sub license's expiry (files kept with
  each sub document done 2026-12-06, next entry).
- Subcontractors' W-9s and licenses, files per record (2026-12-06, every plan,
  subcontractor-compliance-documents-sub-document-files): the "files" Not done of the two entries
  above. Each record in the subs' "W-9s and licenses" section keeps up to 10 files (the sub's
  license card or the board's printout, a business license, the signed W-9), through the same files
  panel as the subs' certificates ("Add the file", then "Files (n)"; every member downloads, editors
  add and delete). A signed W-9 shows the sub's EIN or SSN, so, as for the company's own W-9, its
  file is kept only by the contractor's choice: the panel explains and asks for a tick first, and
  the Worker refuses the upload without `keepTaxId=yes`; the typed record still never holds the
  number, and a record with files cannot be edited into a W-9 (delete the files or add the W-9 as a
  new record). Same type allow-list, nosniff attachment downloads and the company's one storage
  limit (`usedBytes` now counts these files). Deleting the record deletes its objects. `files` on
  each record in the list and on an edit's answer. Endpoints `GET/POST
  /api/orgs/:orgId/sub-documents/:id/attachments`, `GET/DELETE .../attachments/:fileId`; service
  `services/sub-document-files.ts`, table `sub_document_files` (migration 0130; in the company
  export by its `org_id`), keys under `orgs/{orgId}/sub-documents/{documentId}/`; rule
  `subDocumentFileProblem` in `src/shared/sub-documents.ts`. Privacy policy version 2026-12-06.1
  names the files. Marketing site's licenses module, the SEO summary and llms.txt updated
  (catalogue re-exported). Why: a typed record says what a paper claims; the GC's prequalification,
  the 1099 preparer and the premium auditor ask for the paper itself, and the COI-tracking tools
  small GCs pay for keep the W-9 and license file next to the certificate. Test:
  `test/worker/sub-document-files.test.ts` (list, download headers, files on the list and on an
  edit, W-9 consent and the record still numberless, no edit into a W-9 with files, type and
  category refusals, the shared storage total, record delete, viewer and editor gates, tenant
  isolation). Not done, if people ask: offering a sub's files as pay-application backup (the
  company's own documents do this; GCs ask for the company's papers, rarely its subs').
- Year-end 1099 list (2026-12-03, every member reads; the costs come from job costing, Crew and up,
  year-end-1099-subs): "Year-end 1099 list" on `/orgs/:orgId/vendors` (Subs and suppliers) sums
  each sub's Subcontract costs for a calendar year across every job, grouped by company on
  `vendorKey` ("Ace Drywall, Inc." and "ace drywall llc" are one row, the other spellings shown),
  credits netted, and marks the subs at or over that year's 1099-NEC threshold: $600 for payments
  through 2025, $2,000 for payments after 2025 (One Big Beautiful Bill Act § 70433, amending IRC
  6041(a)), with a note from 2027 that the IRS indexes it. It names the due date (January 31, or
  the Monday after a weekend: 2027-02-01 for 2026), shows other categories (material, equipment)
  beside it without counting them, says how much subcontract cost has no sub named, and downloads
  a CSV (formula-safe) with empty TIN, address and corporation columns to fill from the W-9s, since
  PayApps never stores a tax ID. It opens on last year in January and February (filing season),
  this year otherwise; years from the first cost to now. The page says what it does not know: costs
  carry the date incurred, not paid; payments to a corporation usually need no 1099-NEC; card and
  payment-app payments go on a 1099-K. Why: every contractor with subs files 1099-NECs by
  January 31 and builds this list by hand from its books; the subs and their invoices were
  already typed or imported for job costing, and the 2026 threshold change means last year's
  list is the wrong one to copy. No new data and no migration, so no privacy policy change.
  Endpoint `GET /api/orgs/:orgId/vendors/1099?year=YYYY` (a year outside the offered range is
  400); rules `src/shared/form-1099.ts`, service `services/payapps/form-1099.ts`, component
  `src/client/components/form-1099.tsx`. Marketing site job-cost bullet and llms.txt updated
  (catalogue re-exported). Tests: `src/shared/form-1099.test.ts` (threshold by year, due date on
  a weekend, years offered, grouping, credits, CSV), `test/worker/form-1099.test.ts` (two jobs and
  two spellings, the year boundary, unnamed costs, bad years, a viewer, two companies). Not done,
  if people ask: a paid date on costs (QuickBooks bills carry one), the corporation box from the
  sub's W-9 once PR #21194's sub W-9s land, the IRS's indexed figure for 2027, 1099-MISC rents for
  equipment.

## Must do before a public launch

- Done 2026-11-27 (run 45949861746): the deploy sets `EMAIL_FROM` and `GET /api/health` answers
  `"email": true` (docs/EMAIL.md); the deploy workflow ran once by hand (`priv-payapps-deploy.yml` in
  oss-monorepo). Done 2026-11-27: it runs on every merge to main that touches `ventures/payapps/`
  (Markdown-only changes excepted), so merged fixes reach the live app without a hand dispatch
- Done 2026-11-26: operator (Maris Stella Labs LLC, Colorado) and contact email filled in; launch is
  agent-approved under `docs/legal/OPERATOR.md` (no attorney review; open checks listed there)
- Done 2026-11-27 (payapps-site-legal): the marketing site at https://marisstella.app/payapps/ has
  static Terms of Service, Refund Policy and Acceptable Use pages next to pricing and privacy, rendered
  from this app's `docs/legal/*.md` (`apps/payapps-site`, `pnpm sync:legal`; a drift test fails when
  they differ), linked from every footer and from the pricing note, for Paddle's website review
- Owner: Paddle secrets and a notification destination (docs/BILLING.md, "Turning it on"); the
  deploy workflow runs the Paddle catalog sync. Done 2026-11-27 (paddle-checkout-page): the checkout
  page Paddle opens, `/pay/<org>` with Paddle.js (`src/worker/routes/pay.ts`), its client-side token
  and the account's default payment link as code (`packages/billing/src/paddle-checkout-page.ts`, the
  deploy's "Paddle checkout page" step), and each transaction's own `checkout.url`; Paddle checkout
  stays off without the token. Left for the owner: approve `payapps.marisstella.app` in Paddle's
  Website approval (no API), give the key `client_token.*` and `checkout_settings.*` if the deploy log
  asks, and set `PAYAPPS_BILLING_PROVIDER=paddle`
- Owner: an Intuit developer app, its keys and redirect URI, and `QBO_TOKEN_KEY`
  (docs/QUICKBOOKS.md, "Turning it on"); check one invoice in a sandbox company first
- Marketing site with the pricing table (`apps/payapps-site`, PR #18) reading `/api/billing/plans`.
  Done 2026-11-27: the site is "PayApps" (no longer "PayPencil") and has the launch switch the guides
  have: `APP_URL`/`PAID_PLANS_ON` in `apps/payapps-site/src/shared/site.ts` (or the build's env) turn
  every page from early access into "open now, free on one job" with sign-up links tagged
  `from=payapps-site/<page>`; a workers.dev address is refused. `APP_URL` is set to
  https://payapps.marisstella.app (the app's custom domain, PR #19642), so the built site says "open
  now". Served from 2026-11-27 (payapps-site-served): https://marisstella.app/payapps/ is a static
  copy, `apps/payapps-site/catalogue-export/` (`pnpm export:catalogue`; a unit test fails on drift),
  that the catalogue build copies in without its free-tool chrome (`platform/pages/payapps-site.mjs`)
  and lists in the root sitemap index. It has no early-access pages: the app is open, and no Worker
  is behind the copy. Left: set `PAID_PLANS_ON` here and in `cta.mjs` the day checkout is live, then
  re-export
- Done 2026-11-28 (payapps-site-module-pages): the marketing site has a landing page per built module (16, from
  pay application and lien waiver software to T&M tickets), each with the plan that includes it, the free guides on the
  topic and a sign-up link tagged `from=payapps-site/module/<feature>`, in the sitemap and llms.txt, linked from the
  features page (`apps/payapps-site/src/shared/modules.ts`). Done 2026-11-28 (payapps-site-module-pages-part-2): four more for
  the built modules that had none (job schedule and three-week lookahead, crew timesheets, close-out documents, lower-tier
  waivers), 20 in all. Next: read which module pages bring sign-ups once the
  `from` tags have counts, and give the leaders a still from `pnpm stills`
- Done 2026-11-27 (launch-signups-open): the free guides point at sign-up (`APP_URL` in
  `ventures/pay-app-guides/cta.mjs`, now https://payapps.marisstella.app; 42 pages say "open now", name
  what the Free plan leaves out and link to `/?signup&from=pay-app-guides/<page>`; `state-forms.mjs`
  runs its pages through `cta.mjs` so a rebuild cannot revert them); the construction industry page
  shows the suite as "Open · free on one job" with a Start free link and the paid-only modules; the
  in-app strip reads the public plan list (`src/client/lib/launch-notice.ts`). Left: set
  `PAID_PLANS_ON` in cta.mjs once checkout is live (the strip follows by itself)

- Done 2026-11-30 (g702-line-7-certified; quality audit 2026-11-30 defect 0): line 7 is now the sum
  of earlier certificates: the GC's certified amount where one is recorded, else that application's
  line 8 (so with no cut it is still the previous line 6). A cut is billed again on the next line 8,
  once (`previousCertificateGapCents` on the summary; the pay-app page says so under the summary, and
  since line-7-certified, 2026-11-30, so do the documents the GC receives: the PDF, the summary CSV and
  the Excel workbook relabel line 7 "amounts certified" and carry the same note, `certificateGapNote`), and
  the QuickBooks invoice carries it on its own `certificate_gap` line to the contract income item, so
  the retainage line stays the change in line 5. A certificate counts in a later application only if
  it was recorded by the time that one was submitted (`certificateCounts`), so a late certificate never
  changes a sent application; it reaches the next draft. Done 2026-11-30
  (qbo-certificate-gap-credit-memo): when a cut is billed again and the earlier application is not
  closed short, its QuickBooks panel offers "Credit the cut in QuickBooks": a `CG` credit memo for the
  cut applied to the earlier invoice, so A/R there counts the cut once (on the invoice that bills it
  now); a later short close credits only the short, and an application closed short leaves the cut to
  its own credit's second line (`sendCertificateCredit`, `planQboCertificateCredit`, migration 0109,
  docs/QUICKBOOKS.md "A cut on the certificate").
  Also left: a GC who marks up the continuation sheet line by line (their approved figures as column D)
  rather than cutting the total; the total-level carry gives the same line 8 (if people ask).
- Done 2026-11-30 (launch-open-quality-audit-2026-11; quality audit 2026-11-30 defect 1): a job moved
  in mid-way carries the old line 5a when it is below what the rate in force gives on the work carried
  over (a lower rate on the early work, or a release nobody entered): the gap counts as released before
  the move, spread over the lines in proportion to their retainage by largest remainder
  (`openingCarry`), so the first application here no longer withholds it again and a later rate cut
  never takes a line below zero. The warning stays (non-blocking) and says what was carried and where
  to enter the real per-line releases. A higher old figure is not carried: the rate in force applies to
  all work to date, and the warning says the difference is released, so check it with the GC.
  Defect 2 (a mixed change order classed by its net) kept as is: a change order changes the contract
  sum by one net amount (the G701 form states "increased" or "decreased by"), and the G702 summary
  lists change orders, not their lines; additions less deductions give the same line 2 either way.
- **Material price escalation front door** (2026-12-01, material-price-escalation): `pay-app-guides/material-price-escalation.html` and `escalation.mjs` work an escalation clause per material (threshold paid on the excess or in full, two-way, cap on increases, markup on a net increase, notice date) and draft the change order request; the approved result goes into PayApps as an ordinary change order line or deduction. Not done: escalation inside the app (a saved clause per job and a monthly index check), if contractors ask.
- State bond claims, Arkansas (2026-12-06, arkansas-payment-bond-claims, every plan). Read from Act 986
  of 2021 (House Bill 1855) on arkleg.state.ar.us, rendered page by page because the PDF marks
  deletions by strike-through; the as-amended §§ 18-44-503, 18-44-508 and 22-9-403 appended to
  `ventures/pay-app-guides/sources/state-bond-claims.txt`. Bond required over $50,000 (§ 18-44-503(a));
  anyone with no contract with the bonded contractor notifies the contractor and its surety within
  90 days after its last day (§ 18-44-508(d)); the suit within one year from final payment or the
  prime stopping work, whichever is first (§ 18-44-508(b)), listed undated with the day it waits for.
  Forty-three states and D.C. in `STATE_BOND_RULES`; test in `src/shared/state-bond.test.ts`. The bond
  pages' generator now writes "an Arizona"/"an Ohio" and "the District of Columbia" (it wrote "a Ohio").
  Not done: Tennessee (no free official host); amendments to the Arkansas sections by the 2023 or 2025
  sessions not checked.
- State bond claims, Mississippi (2026-12-05, state-bond-claims-ar-ms-tn, every plan). Miss. Code
  Ann. § 31-5-51 read in 2024 House Bill 1060 and § 31-5-53 in 2004 House Bill 1581, both reprinted
  in full on billstatus.ls.state.ms.us (the code itself is only on a commercial host, which refused
  the proxy); excerpts appended to `ventures/pay-app-guides/sources/state-bond-claims.txt`. A sub's
  sub or sub's supplier notifies the contractor within 90 days of its last day (§ 31-5-51(3)),
  everyone sues within one year of their own last day (§ 31-5-53(b)); `remoteTier` quotes
  § 31-5-51(4)'s list of protected persons, which stops at the sub's sub. Forty-one states and D.C.
  in `STATE_BOND_RULES`; test in `src/shared/state-bond.test.ts` (worked dates, first tier, remote
  note); the hub table, its FAQ, the new state page, llms.txt, llms-answers, the construction page
  and the customer post gain the row. Not done: Tennessee (T.C.A. §§ 12-4-201 to -206) and Arkansas
  (Ark. Code §§ 22-9-401 to -405, amended 2021): neither legislature prints its code and Justia,
  FindLaw, Casetext and Lexis refused or rate-limited the proxy, so not written from summaries. Also
  open: the 2024 bill's threshold change in § 31-5-51(5) not confirmed as enacted (the notes do not
  state a threshold).

## Next (suite, by promise)

- Late-payment interest, part 3c (part 3b, the interest as its own QuickBooks invoice, done
  2026-11-28; the weekly email's totals of interest accrued and earned, done 2026-11-28,
  late-interest-weekly-email): adding it as a line on the next pay application instead, if
  contractors ask.
- Crew timesheets, part 2 (the week's hours filling the certified payroll page directly, done
  2026-11-27, timesheets-part-2-certified-payroll-fill): a foreman entering hours from a phone for the crew on one job, an
  approval step before posting, and state daily overtime (California first) as an opt-in rule, if
  contractors ask
- Job schedule, part 2 (part 1, activities, the sequence check, the shift and the lookahead PDF,
  done 2026-11-27; the crew lookahead across every job and the company's holidays left out of
  workdays, done 2026-11-27; the daily reports' missing days skipping the company's holidays, done
  2026-11-27): a GC's schedule read from its PDF export into activities, done 2026-12-06
  (schedule-pdf-import, `src/shared/schedule-pdf.ts`: the table P6 or Microsoft Project prints, WBS bands
  by indent, "A" actual marks, wrapped names, percent and predecessors when printed; checked on made-up
  sheets and one Chromium-printed P6-style layout, `test/fixtures/schedule-p6-chrome.pdf`, not yet on a
  real GC's PDF; next, if contractors send them: a real P6 and Project print re-benched, and OCR for a
  scanned schedule) (the P6/XER import is done
  2026-11-27; delays against an activity from the daily reports' lost hours, with the delay log as
  change order backup, done 2026-11-27, job-schedule-part-2-delays; the delay log's days as
  calendar days on the change order's time, done 2026-11-29, delay-days-co-time); next, if
  contractors ask: working days instead of report days, counted on the job's workweek and holidays
- Company documents, part 6 (one email a GC naming every renewed document done 2026-11-30,
  company-documents-part-5-batch-renewal-email): insurance certificates in the same combined email
  (a renewed general liability certificate and a renewed license to the same GC at once), if
  contractors renew them together
- Lower-tier waivers, part 3 (part 2, the received file, the list across jobs and the party's email,
  done 2026-11-26): the vendor's email read from QuickBooks with its purchase orders, if people ask
- Estimates, part 2 (the spreadsheet and takeoff import, alternates, the company price list with
  labor rates, the bid-day email drafts, markups to 500% in the form and each line's budget split by
  cost type as bid are done, 2026-11-26): a sub quote on the estimate carried to the job as a
  subcontract commitment is done 2026-11-28 (estimate-sub-quote-commitments); a material supplier's
  quote carried as a purchase order is done 2026-12-01 (estimate-supplier-quote-purchase-orders); "last emailed" on an estimate (as change orders
  keep it) is done 2026-12-06 (estimate-last-emailed: copying or opening the GC email draft records the day,
  shown on the estimate and under the status in the list; won and lost estimates refuse it). Next, if
  people ask: a row per draft in an estimate history, as change orders keep one
- Lien waivers: Mississippi part 4, if asked: a county's own holiday (§ 3-3-7(2), Mardi Gras on the
  coast) chosen per job, so the moved 60th day can count it (part 3, § 1-3-67, done 2026-11-28). California
  preliminary notice part 4: Code Civ. Proc. § 2015.5's perjury sentence on the § 8118 declaration
  once the official text is reachable (part 3, the job history and the receipts kept with each
  record, done 2026-11-26; the receipts listed on the proof PDF, done 2026-12-01)
- Job costing, part 3 is done (2026-11-26): lines picked by class when a company tracks jobs by
  class instead of customer (bills, checks, card charges, vendor credits, journal entries and
  purchase orders, job-costing-part-3-by-class; docs/QUICKBOOKS.md). Next, if people ask: a class
  and its sub-classes read together. Payroll journal entries a payroll service posts to QuickBooks per
  job (read with the other QuickBooks costs, 2026-11-26), labor from a payroll report upload, purchase orders read from QuickBooks as
  commitments (with the bills made from them counted against them), costs from QuickBooks bills,
  checks, card charges and vendor credits by customer/job, the revised estimate per line, the WIP
  schedule as a PDF and committed costs are done (2026-11-26)
- QuickBooks, part 8: a class per schedule-of-values line (like the item per line), if people ask
  (part 7, a class and a location per job on invoices and credit memos, done 2026-11-26; costs read
  by class are job costing part 3)
- SOV import from a PDF, part 6: JBIG2 pictures and more than ten pages, if people ask (scans with
  no text layer, on their side or upside down included, are read by OCR in the browser since
  2026-11-26)
- State-specific pay-application forms (beyond the notary block; the contractor's sworn statement for
  Illinois 770 ILCS 60/5 and Michigan MCL 570.1110, and a lender's or title company's draw, done
  2026-11-26: `src/shared/sworn-statement.ts`, the job's "Sworn statement" page, parties prefilled from
  its purchase orders and subcontracts with invoiced to date as a cross-check, checked against the
  contract sum and the pay app's amount due, PDF with our own affirmation and a generic jurat; the
  draft saved with the job instead of in the browser, done 2026-11-28, sworn-statement-saved; a copy
  kept per pay application, done 2026-11-28, sworn-statement-copies. Next, if people ask: the
  Michigan statutory form's own wording once the section can be read in full); GC portal export formats, part 4:
  other portals (Trimble Pay/Flashtract, Siteline) if customers bill through
  them. Parts 1 to 3 (Procore SSOV and invoice sheet, Textura's two billing uploads, GCPay's SOV
  upload) are done
- Backup packets, part 3 (HEIC from Chrome, Edge and Firefox through WebCodecs done 2026-11-27): check
  it on a Windows PC and an Android phone with a real iPhone photo; save a packet order with the pay
  app if people ask for it to survive a reload
- Getting started, part 6: once real companies are counted (part 5, 2026-11-26), change the step most of them
  stall on; per-step time from sign-up if counts alone do not say why
- Insurance certificates, part 7: the exhibit reader checked against real GC exhibits once customers
  share them (part 6, reading the exhibit's PDF or text into the form, and part 7a, limits by
  contract size picked by the job's contract sum, done 2026-11-26), a tier read from a two-column
  table with the contract sizes in one column if exhibits laid out that way turn up; per-holder endorsements (a certificate that names one GC as
  additional insured and not another) if one certificate a coverage proves too coarse; a separate
  insurance-compliance contact per GC if PMs turn out to be the wrong recipient (parts 3 to 6, the
  holders, the job's requirements, the renewal email and reading the exhibit, done 2026-11-26)
- Certified payroll, part 3: the hours from a QuickBooks Time or payroll connection instead of a
  CSV, if people ask (a by-day CSV fills the week since 2026-11-26), save the crew and rates with the job instead of the
  browser if people ask, other states' prevailing-wage formats once their official specs are read (California's DIR eCPR
  XML, schema 2.0, done 2026-11-26: part 3a; New York's NYSDOL XML done 2026-11-27: part 3b;
  Washington's L&I XML done 2026-11-27: part 3c; Illinois' IDOL CTP CSV done 2026-11-27: part 3d;
  New Jersey's Wage Hub MW-562 done 2026-11-27: part 3e; its CSV template once njwages.nj.gov answers; Oregon's due dates and 25% hold done 2026-11-27: part 3f, the WH-38 itself once BOLI's file downloads), and the upload formats of the compliance
  systems GCs use (LCPtracker and the like) if GCs ask
- History, part 3: history for the job's waivers outside a pay app, if those ever exist
- Notice to Owner, Florida, part 3b (part 2, the notices served per person, the saved first day and
  the reminder, done 2026-11-27; part 3a, files per record, done 2026-11-30, fl-notice-files): the
  company's tier so the contractor's copy joins the reminder, and § 713.18(3)'s returned-mail rule,
  if contractors use the log
- Texas notices of claim, part 8 (part 7, the § 53.054 lien affidavit itself drafted from the job,
  done 2026-11-29, tx-lien-affidavit-draft: "Draft the affidavit" in the "Lien affidavit for unpaid
  work" box fills the company, the unpaid amount on sent pay apps, the owner, the GC as employer and
  original contractor, the unpaid months (item 3) and each notice of claim logged as sent to the owner
  with its date and method (item 8); the county and the legal description are typed; an original
  contractor leaves items 3 and 8 off; a homestead prints § 53.254(f)'s notice first; each heading is
  § 53.054(a)'s phrase, checked against `packages/lien-waivers/sources/tx-53-054.txt`; routes
  `GET/POST .../notices/tx/lien-affidavit(.pdf)`, tests `test/worker/tx-lien-affidavit.test.ts`,
  `test/unit/tx-lien-affidavit.test.tsx`, `packages/lien-waivers/test/tx-affidavit.test.ts`; the
  same draft for the retainage affidavit, done 2026-11-30, tx-retainage-affidavit-draft: "Draft the
  retainage affidavit" in the "Retainage (§ 53.057)" box prints the § 53.054 items claiming a lien
  for unpaid retainage (§ 53.052(d)), filled with the retainage held on the latest sent pay app, every
  month the sent pay apps bill, "completed on <day>" from the original contract's saved end and the
  notices of claim to the owner; months, notices and the contract's end are required there (a
  retainage claimant is never the original contractor); the notes quote §§ 53.052(d) and 53.057(a),
  (f), checked against `sources/tx-53-notices.txt`; `GET .../lien-affidavit?kind=retainage`, the PDF
  with `retainage: true`): the filed affidavit's copies sent from the app, if contractors use the draft
- RFIs, part 4: (part 3, the RFI's answer and files on the change order request and in its packet,
  done 2026-11-28, rfi-answer-on-change-order) an RFI's daily report or photos from the same day
  offered as change order backup, if people ask
- Close-out, part 5: (part 4, the checklist's events in the job history, done 2026-12-01,
  closeout-history-events) a document's own history on its checklist row (the job history filtered
  to it, as one change order's history is), if contractors ask.
- Punch list, part 2 (2a, photos per item and their history rows, 2b, items overdue across jobs
  in the weekly email, and 2c, the photos in one PDF with the list, done 2026-11-28): punch events
  beyond photos in the job history, and a line on the
  retainage-release pay application naming the punch list's state, if people ask; a GC's punch list
  PDF read into items (text layer) once customers share real ones
- Submittals, part 4: spec sections from a scan, and OCR of a scanned stamp with no text layer (the
  SOV import's Tesseract path), if people ask (part 3a, the register import; part 3b, the returned
  stamp read from the PDF; and the spec reader for UFGS SD lists and up to 400 pages, all done
  2026-11-26)
- Daily reports, part 3b (part 3a, the "weekdays without a daily report" line in the weekly email, is
  done 2026-11-27; a report picked as backup on a change order, done 2026-11-29,
  daily-report-co-backup: "Daily report backup" in a change order's files prints the chosen report,
  with its photos and files after it by default or alone, and keeps it as a pricing-backup file, so it
  is in the request's backup list, the change order packet and its history; a copy as of then, like
  the delay log; route `POST .../change-orders/:coId/daily-report-backup`, test
  `test/worker/daily-report-co-backup.test.ts`): the same on an RFI, if contractors ask; the
  company's holidays left out of the missing days, if a holiday listed as missing turns out to annoy
- T&M tickets, part 3 (part 2 is done 2026-11-26: the rate sheet, the weekly-email line, photos and
  files per ticket with the "PDF + photos" and "CO backup + photos" packets, and ticket rows in the
  job history; part 3a, the signature by emailed link, done 2026-11-29, tm-remote-signature; a rate
  sheet copied from another job, done 2026-11-29, tm-rate-sheet-copy; a daily report's own crew
  started as a ticket, done 2026-11-29, tm-from-daily-report; a company default sheet that jobs with none of their own use,
  done 2026-11-29, tm-company-rate-sheet): the default edited from a company settings page instead
  of a job's T&M page, if contractors ask (a reminder to the sender before a
  signing link expires and the signer's own copy of what they signed, done 2026-11-29,
  tm-sign-copy-and-reminder; the signed ticket's PDF attached to that copy and downloadable from the
  signed link, done 2026-11-29, tm-signer-copy)
- Public jobs, part 2 (part 1 done 2026-11-27: the owner on the job, Miller Act dates, the 16-state
  retainage cap check; part 2a, the Miller Act notice drafted from the job, done 2026-11-27; the log
  of Miller notices sent with the delivery date, done 2026-11-28, miller-notice-log; the scanned
  receipt attached to a logged Miller notice, done 2026-11-28, miller-notice-receipt); state bond claims
  part 2 (part 1, eight states on the job page, and the next bond date on the cash page and weekly
  email 45 days ahead, done 2026-11-27; MA, MI, MN, NV and OR added 2026-11-27, part 2d);
  California's stop payment notice and bond claim done 2026-11-28 (the recorded notice of completion
  as its own date, and the § 9560 late notice to the surety, done 2026-11-28; the 90- and 75-day
  dates when none is ever recorded, from a "no notice recorded" mark, done 2026-11-29,
  ca-no-notice-recorded);
  more states, each read from the statute page (Louisiana added 2026-11-28; MT, ND, SC and SD 2026-11-28; Alabama 2026-11-28; Hawaii 2026-11-29, state-bond-claims-hawaii; New Mexico 2026-11-29, state-bond-claims-new-mexico; West Virginia 2026-12-01, state-bond-claims-west-virginia; Connecticut 2026-12-03, state-bond-claims-connecticut, C.G.S. § 49-42: the 180-day notice of claim to the surety and the one-year suit, both from the last day; Illinois tried first, ilga.gov returned 403 to every request), if contractors mark public jobs (ilga.gov and
  docs.legis.wisconsin.gov timed out and legis.state.pa.us returned 403 on 2026-11-27)
