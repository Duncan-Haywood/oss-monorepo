# Sources, versions and verification status

All requirement, objective and scoring text comes from US government works, which are public domain
(17 U.S.C. § 105). Citations live in code at `src/shared/controls/sources.ts`.

| Data | Source | Version |
| --- | --- | --- |
| Level 1 requirements (15) | FAR 52.204-21(b)(1)(i)–(xv), adopted by 32 CFR 170.14(c)(2) | FAR clause as codified |
| Level 2 requirements (110) | NIST SP 800-171 Rev. 2, adopted by 32 CFR 170.14(c)(3) | Rev. 2, Feb 2020 (updated Jan 28, 2021) |
| Assessment objectives (320) | NIST SP 800-171A | June 2018 |
| Point values 5/3/1, partial credit for 3.5.3 and 3.13.11, no score without an SSP | NIST SP 800-171 DoD Assessment Methodology, Annex A; 32 CFR 170.24 | v1.2.1, June 24, 2020 |
| Enduring exceptions and temporary deficiencies assessed MET (Level 2) | 32 CFR 170.24(b)(1)(i)-(ii); definitions in 32 CFR 170.4 | Final rule 89 FR 83092. Re-read on eCFR on 2026-11-28 and pinned verbatim in `src/shared/controls/official-text.json` (`exceptionRules`: 170.24(b)(1)(i), (ii), (c)(2)(i)(B)(5) and the two 170.4 definitions) by `scripts/extract_official_text.py`; `scoring.test.ts` checks the labels against it. Neither kind is accepted on 3.12.4, the SSP itself (170.24(b)(1)(i), (c)(2)(i)(B)(5)). The eCFR versioner API needs `Accept-Encoding: gzip` (it returns 406 without it); the renderer API does not. |
| POA&M rules (≥ 88, 1-point items, excluded six, 180 days) | 32 CFR 170.21 | Final rule 89 FR 83092, Oct 15, 2024, effective Dec 16, 2024 |

## Level 2 baseline: Rev. 2, not Rev. 3

Recorded 2026-11-24: CMMC Level 2 references **NIST SP 800-171 Rev. 2** (32 CFR 170.14(c)(3)). NIST published
Rev. 3 in May 2024, and DoD class deviation 2024-O0013 kept DFARS 252.204-7012 on Rev. 2. The CMMC DFARS
rule (48 CFR) took effect Nov 10, 2025 (phase 1).

Confirmed 2026-11-25 on eCFR: 32 CFR 170.14(c)(3) reads "The security requirements in CMMC Level 2 are
identical to the requirements in NIST SP 800-171 R2." The class deviation was not re-read (dodcio.defense.gov and
acq.osd.mil refuse this environment's proxy); the regulation is the controlling text.

## Level 1: 15, not 17

32 CFR 170 counts **15** Level 1 requirements, one per FAR item. Older CMMC material split FAR item (ix) into three
practices (3.10.3, 3.10.4, 3.10.5) and counted 17. The library keeps 15 requirements and lists the 17 underlying
SP 800-171 numbers (tested).

## Verification, 2026-11-25

The library was transcribed on 2026-11-24 while the official hosts were blocked. On 2026-11-25 csrc.nist.gov,
nvlpubs.nist.gov and ecfr.gov were reachable, and every item was compared with them:

| Check | Source read | Result |
| --- | --- | --- |
| 110 requirement statements, basic/derived | NIST's `sp800-171r2-security-reqs.xlsx` (Rev. 2, updates of Jan 28, 2021) | 110 of 110 match; 110 of 110 kinds match (the spreadsheet's footnote markers and missing final periods are its own, not text) |
| 320 assessment objectives | NIST SP 800-171A PDF (June 2018) | 318 of 320 matched; **3.13.14[a] and [b] wrote "VoIP" for "Voice over Internet Protocol (VoIP)"**: fixed |
| 15 Level 1 requirements | FAR 52.204-21(b)(1)(i)–(xv), eCFR renderer | 14 of 15 matched; **(xv) was paraphrased** ("periodic and real-time scans of organizational information systems and files"): fixed to the FAR wording |
| Level 1 objectives (59) and their mapping | 32 CFR 170.15(c)(1)(i)–(ii), eCFR | mapping matches Table 2; **objectives said CUI where the rule says to read FCI** (3.1.22[b], [d], [e]; 3.8.3[a], [b]): fixed in `level1.ts` and tested |
| Point values | 32 CFR 170.24(c)(2)(i)(B), eCFR (it lists every 5- and 3-point requirement by number) | 110 of 110 match: 42 listed at 5 plus 3.5.3 and 3.13.11 (5, or 3 when partial), 14 at 3, 3.12.4 unscored, the rest 1 |
| POA&M rules | 32 CFR 170.21(a)(2) and (b), eCFR | match `scoring.ts`: score/110 ≥ 0.8 (88), only 1-point items except 3.13.11 at 3 when encryption is not FIPS-validated, the six excluded requirements, 180-day closeout |
| ESP scoping (table 4 to 170.19(c)(2)(i)) and SSP/CRM documentation ((c)(2)(ii)): the seven `ESP_QUOTES` in `src/shared/service-providers.ts` | 32 CFR 170.19, read in full from the eCFR versioner API, `https://www.ecfr.gov/api/versioner/v1/full/2026-11-20/title-32.xml?part=170&section=170.19`, on 2026-11-26 (amended 16 Dec 2024; file sha256 `69465e2bd4fc5a15247db28a15728a36aa2988ad32c1d3c08ad6299de084f197`, the same file the public scoping worksheet read on 2026-11-25) | 7 of 7 are verbatim substrings of the file's text, checked by script; `service-providers.test.ts` pins their hash. The FedRAMP basis line cites DFARS 252.204-7012(b)(2)(ii)(D) in the app's own words, not quoted |

The DoD Assessment Methodology v1.2.1 PDF itself was not opened (dodcio.defense.gov and acq.osd.mil refuse
this environment); 32 CFR 170.24 is the codified version of its values and governs CMMC.

`scripts/extract_official_text.py` downloads those sources and writes
`src/shared/controls/official-text.json`; `src/shared/controls/official-text.test.ts` fails if any requirement,
objective, Level 1 item or weight drifts from it. Re-run the script (`--check` reports drift without writing)
when NIST, the FAR or 32 CFR 170 change, and fix the library until the test passes.

## What the tests prove, and what they do not

`src/shared/controls/library.test.ts` checks the structure against published totals: 110 requirements, the
per-family counts (AC 22 … SI 7), 320 objectives, 15 Level 1 items mapping to 17 requirements, and weights of
44 × 5, 14 × 3, 51 × 1 plus the unscored SSP, giving the methodology's documented minimum of −203. Those totals
agreeing is strong evidence the structure is right. `official-text.test.ts` covers the wording (above).

## Still to check

1. The DoD Assessment Methodology v1.2.1 PDF and class deviation 2024-O0013, from a network that reaches
   dodcio.defense.gov or acq.osd.mil (the codified rules they feed into are verified above).
2. Re-read https://dodcio.defense.gov/CMMC/ for program news (phase dates) before launch copy cites them.

## ISO 9001 (`src/shared/quality/iso9001.ts`)

Added 2026-11-25. ISO 9001 is a copyrighted ISO standard, not a government work, so the rules differ
from the CMMC library above:

- **No requirement text.** Only the clause numbers and headings of clauses 4 to 10 of ISO 9001:2015
  (its table of contents) appear. Each clause's `prompt` ("what shops usually keep") is this app's
  own wording, a reminder of what records to gather, and the UI says so beside it. A shop needs its own
  copy of the standard.
- **Checked against the contents page (2026-11-26).** The 47 numbers and headings were first
  written from the 2015 edition's published structure on 2026-11-25, when the session could not
  reach iso.org. On 2026-11-26 they were compared with the contents page of ISO 9001:2015(E), fifth
  edition 2015-09-15, as printed in the publisher-licensed preview at
  <https://standards.iteh.ai/catalog/standards/iso/9563cbca-c505-47c0-ba11-9c961f5a927e/iso-9001-2015>
  (iso.org, its Online Browsing Platform and ANSI's preview PDFs returned 403 through the session's
  proxy). Result: all 47 numbers appear in the contents; 42 headings match word for word; the five
  "General" subclauses (7.1.1, 7.5.1, 8.4.1, 9.1.1, 10.1) are shown as "<parent heading>: general"
  so the row reads on its own. The contents page lists 66 numbered entries under clauses 4 to 10; the
  19 not given rows of their own are parents whose subclauses are rows (7.1, 7.5, 8.2, 8.4, 8.5,
  9.1) or subclauses folded into one parent row because a small shop keeps one set of records for
  them (5.1.1/5.1.2 in 5.1, 5.2.1/5.2.2 in 5.2, 8.3.1 to 8.3.6 in 8.3, 9.3.1 to 9.3.3 in 9.3). The
  contents page stops at three levels, so 7.1.5.1/7.1.5.2 (seen in the preview's body) sit in the
  7.1.5 row. `ISO9001_VERIFICATION.checkedAgainstCopy` is now `true`, with `checkedOn` and
  `checkedAgainst`; `src/shared/quality/iso9001-contents.test.ts` holds the contents page's numbers
  and headings (headings only, the same table-of-contents stance as the library) and fails if a row
  drifts from it.
- **Related CMMC requirements are judgement.** `relatedControls` names requirements whose documents
  often serve the clause too (training records for 7.2 and AT.L2-3.2.2; internal audit for 9.2 and
  CA.L2-3.12.1; corrective action for 10.2 and CA.L2-3.12.2; customer property for 8.5.3 and
  MP.L2-3.8.1 / AC.L2-3.1.3, since customer drawings are often CUI). It is a pointer to reuse a
  file, never an equivalence, and the UI says "meeting one never means meeting the other". A unit
  test checks every id exists in the library.
- **AS9100D:** its own sub-clauses are now rows of their own (next section). Its additions inside these
  ISO clauses (bold italic in the standard) are still not listed.

## AS9100D (`src/shared/quality/as9100d.ts`)

Added 2026-11-29 (as9100-additions-part-1). AS9100D is SAE's and EN 9100:2018 is CEN's (prepared by
ASD-STAN); both include ISO 9001 text under ISO's permission. All three are copyrighted, so the rule is
the same as for ISO 9001: numbers and short headings only, and prompts in this app's words. A unit test
fails if a prompt says "shall".

What was read, 2026-11-29, through the session's proxy (excerpts in `test/fixtures/as9100d-sources.txt`,
which `src/shared/quality/as9100d.test.ts` checks every number and checked heading against):

| Source | SHA-256 | What it gave |
| --- | --- | --- |
| IAQG, "IA9100 Key Change Summary", November 2023 (<https://iaqg.org/wp-content/uploads/2019/10/IA9100-Key-Changes-Clause-View.pdf>), the clause-by-clause comparison of the coming IA9100 against 9100:2016 | `aafae67e3de8fc80ed024a3dbdd3b229614d16614e94cef0178ca8e5187d4d8e` | 8.1.1 to 8.1.4 with headings, 8.5.1.3 "Production Process Verification" |
| IAQG, "9100:2016-Series Clarifications", February 2024 (<https://iaqg.org/wp-content/uploads/2023/04/9100-2016-Series-Clarification-Table-2024-02-12.pdf>) | `5edf42abd8c66e738a360b7ee349e7f1541171a6926a32b65d7a8c7173a22df0` | 8.4.1.1, 8.5.1.1, 8.5.1.2 as clause numbers (no headings); "operational risk management" |
| SIST EN 9100:2018 (identical to EN 9100:2018), publisher-licensed preview on standards.iteh.ai (<https://cdn.standards.iteh.ai/samples/63694/6a6173bd079540d8ac105d36230cb5d1/SIST-EN-9100-2018-EN-.pdf>), 15 pages | `d88f5d6d558a95fd751fff5f84c2f458c5dcc4e6ab0d66e806d3085893faf110` | the five aerospace terms in clause 3 (3.1 counterfeit part to 3.5 special requirements); its contents page lists top-level clauses only and the text stops at 4.4.2 |

What that does and does not establish:

- **8.1.1 heading.** The key-change summary prints "Operation risk management"; the clarification table
  writes "operational risk management". The row uses the latter. Both are IAQG's.
- **Three headings are ours.** No source in hand prints the headings of 8.4.1.1, 8.5.1.1 and 8.5.1.2, so
  those rows carry a description ("Special processes: validation and control"), `headingChecked: false`,
  and the page and the gap report mark them "(our description)".
- **Numbers only from IAQG, not from the standard itself.** `AS9100D_VERIFICATION.checkedAgainstCopy` is
  `false` and the page says the list was not checked against a full copy. The key-change summary compares
  IA9100 with 9100:2016; it lists the 2016 numbers on the left, which is what is used. Sub-clauses other
  sources name for 9100:2016 but none of these three does (8.3.4.1 and 8.3.4.2 on design verification and
  validation testing, for example) are left out until a source is in hand.
- **Additions inside ISO clauses are not rows.** AS9100D also adds text inside ISO clauses (on-time
  delivery in 9.1.2, foreign object prevention in 8.5.4, the 4.4.2 documented information list, and more).
  They are not separate rows, and the AS9100D note on the page tells the shop to read them in its own copy.
- **The rows are kept apart.** They have their own readiness figure and are not counted in the ISO 9001
  percentage, the dashboard card, or the internal audit clause list (`qualityClauseById` returns ISO rows
  only; the checklist service also accepts `aerospaceClauseById`). The gap report adds an AS9100D section
  only once a row has a status, an owner or a file.
- Records go in the same `quality_clause_record` and `quality_evidence_link` tables under ids
  `as9100d-<number>`, so no migration was needed.

## Document control (`src/shared/document-control.ts`)

No source text is quoted. ISO 9001:2015 is copyrighted, so the module names clause 7.5 ("Documented
information", the heading checked against the contents page above) and 7.5.3 as pointers only. The checks
are the app's own reading of what an auditor of a small shop asks to see, not requirements copied from the
standard: a master list of controlled documents; one approved revision in use at a time, with who approved
it and when; changes made as a new revision rather than an edit of the approved one; withdrawn documents
marked obsolete and kept rather than deleted; documents from outside (customer drawings, specifications)
identified with who issued them; and a review date where the shop sets one. The 12/24/36-month intervals
are choices the app offers, not periods the standard sets (it sets none). The revision counter follows
common shop practice (letters A to Z then AA, or zero-padded numbers); I and O are not skipped because
shops differ. AS9100D additions are not covered and need a source before they are.

The master list import (`src/shared/documents-import.ts`, 2026-11-28) quotes nothing either. Its header
words ("Doc No", "Rev Date", "Review Frequency") and status words ("Active", "Superseded") are this app's
reading of how small shops label their lists, not taken from any standard or checked against real files
yet. Its one rule, that a revision is recorded as released only where the row gives its approval date,
is the register's own rule (a release needs an approval date), applied to imported rows.

## Internal audits and corrective actions (`src/shared/internal-audits.ts`)

No source text is quoted. ISO 9001:2015 is copyrighted, so the module names clauses 9.2 ("Internal
audit") and 10.2 ("Nonconformity and corrective action"), headings checked against the contents page above,
as pointers only. The checks are the app's own reading of what an auditor of a small shop asks to see: an
audit programme that covers the quality system at intervals the shop plans; auditors who do not audit
their own work (read here as: the auditor is not the clause's owner on the ISO 9001 checklist, a check the
app can make, not the only way to show impartiality); findings recorded with what was seen; nonconformities
followed by correction, a root cause, an action, and a later check that the action worked. The finding
grades (major, minor, observation, opportunity for improvement) are the words certification bodies
commonly use; ISO 9001 itself does not grade findings. The 12-month coverage window, the 30-day and 14-day
warnings and the 90-day default before an effectiveness check are the app's choices, not periods the
standard sets (it sets none), and the page says so. AS9100D additions are not covered. The per-audit report
(`auditReportMarkdown`) lists only what the workspace holds and the clause headings already checked
against the contents page; its sections (scope, auditor, findings, follow-up, sign-off) are the app's
own layout, not a form the standard prescribes.

## Incidents (`src/shared/incidents.ts`)

Read on 2026-11-28 from the DITA source GSA publishes for acquisition.gov,
`https://raw.githubusercontent.com/GSA/GSA-Acquisition-DFARS/master/dita/252.204-7012.dita`, DFARS
252.204-7012 (MAY 2024), sha256 `99af021d6f34a1a2b8def660f9b7bd6d219c910c3dfd84a9db9591e5a73b18c1`.
All four `INCIDENT_QUOTES` are verbatim substrings of that file with tags removed and whitespace
collapsed, checked by script; `incidents.test.ts` pins their hash. The paragraph letters each checklist
step cites ((a), (b)(2)(ii)(D), (c)(1)(i), (c)(1)(ii), (c)(3), (d) to (h), (l), (m)(2)(ii)) were
checked against the same text. The checklist's wording and the applicability reading come from the
free front door, `ventures/machine-shop-guides/incident.mjs` (read from the same source 2026-11-25).

The app's own choices, not the clause's: the image-hold date adds one hour to 90 days of elapsed time
so a daylight-saving change can only make it later (the clause says "at least"); "closed" is the shop's
own close date. NIST SP 800-171 Rev. 2 3.6.1 to 3.6.3 are cited by number only.

## Incident response plan (`src/shared/incident-response.ts`)

The two `IR_QUOTES` are DFARS 252.204-7012 (MAY 2024) paragraph (c)(3), verbatim substrings of the same DITA
file the register pins (sha256 `99af021d…`, re-downloaded 2026-11-28 with the same hash), checked by script;
`incident-response.test.ts` pins their hash. The objective letters and wording (3.6.1[a]-[g], 3.6.2[c]-[d],
3.6.3[a]) are the control library's, and the test compares them to it. The phase hints, the 12-month default
test interval, the 60-day warning and the approval rule (every phase and both lists written) are the app's own
choices: NIST SP 800-171 Rev. 2 sets no test interval, and the UI and the downloads say so.

## Calibration (`src/shared/calibration.ts`)

No source text is quoted. ISO 9001:2015 is copyrighted, so the module names clause 7.1.5 ("Monitoring and
measuring resources", heading checked against the contents page above) as a pointer only. The checks are
the app's own reading of what an auditor of a machine shop asks to see at the inspection bench: each gauge
identified (its id) so its status can be told; calibrated at intervals the shop sets, against a standard
that traces to national or international measurement standards (a lab's certificate, or the shop's own
masters when done in house); and, when one is found out of tolerance, a record of whether results measured
with it since its last good calibration were affected and what was done. "Reference only", employee-owned
gauges and the as found / as left wording are common shop and lab practice, not terms the standard defines.
The 30-day "due soon" window and the 1 to 60 month interval range are the app's choices; ISO 9001 sets no
interval, and the page says intervals and tolerances are the shop's. A due date counts the interval in
calendar months from the calibration date (31 January plus one month is 28 February), and a gauge is
overdue on its due date. AS9100D additions are not covered.

## Management review (`src/shared/management-review.ts`)

No source text is quoted. ISO 9001:2015 is copyrighted, so the module names clause 9.3 and its letters
(9.3.2 a to f for the inputs, 9.3.3 a to c for the outputs; headings checked against the contents page
above) as pointers, and the twelve input headings and three output headings are the app's own plain-language
readings, with hints that are common machine-shop practice (on-time delivery, scrap, first article), not the
standard's words. The figures beside each input are counts of records the workspace holds, and every line
says what it counted ("logged as corrective actions", "CMMC flow-down register"), so a complaint nobody
logged is never reported as no complaints. The finalise check (every input either has figures or a note,
every output answered, every action with an owner and a due date, the meeting held and its attendees named)
is the app's reading of what an auditor asks of the minutes, not a requirement the standard spells out in
those terms. The twelve-month default interval and the 30-day "due soon" window are the app's choices; ISO
9001 says only "planned intervals". AS9100D's additions to 9.3 (on-time delivery performance as an input, for
one) are not covered separately; on-time delivery is suggested under process performance.

## Quality objectives (`src/shared/quality-objectives.ts`)

No source text is quoted. The module names ISO 9001:2015 clause 6.2 (quality objectives and planning to
achieve them) and 9.3.2 c 2 (the review input it feeds) as pointers only; the field names (measure, target,
owner, first month) are the app's own reading of what a shop records about an objective, not the standard's
words. "Met" is arithmetic against the target the shop typed (at least, or at most); the app does not judge
whether an objective is measurable or consistent with the quality policy, which is the shop's and its
auditor's call. A month counts as missing only once it has ended, and a month with no result is reported as
missing, never as met or missed. The example objectives (on-time delivery, returns in ppm, first article
passed first time) are common machine-shop practice, not taken from the standard.

## Nonconforming parts (`src/shared/nonconforming.ts`)

No source text is quoted. The module names ISO 9001:2015 clause 8.7 ("Control of nonconforming outputs",
the heading checked against the contents page above) as a pointer only, and 10.2 for the corrective action
an NCR can open. The NCR's fields (where found, part and revision, job, pieces, what is wrong, containment,
disposition, who decided and when, customer approval, re-inspection) are the app's own reading of what an
auditor of a small shop asks to see on a nonconforming-part record, not the standard's words. The five
disposition words (use as is, rework, repair, scrap, return to supplier) are common shop vocabulary. The
"customer approval" prompt on use-as-is and repair is a reminder, never a rule: whether a customer must
approve is set by the customer's purchase order and quality clauses, which the app cannot read, and the
page says to check them. "Repeat parts" (two or more NCRs on the same part number in the window, compared
case-insensitively) is the app's own heuristic for where a corrective action may be due. AS9100D's
additions to 8.7 are not covered.

## Receiving log (`src/shared/supplier-receipts.ts`)

No source text is quoted. The module names ISO 9001:2015 clause 8.4 (control of externally provided
processes, products and services) and 9.3.2 c 7 (the review input it feeds) as pointers only; ISO 9001 and
AS9100D are copyrighted, and AS9100D's mention of on-time delivery is described, not quoted. The fields
(PO, item, date promised, date received, quantity, rejected at receiving, NCR) are the app's own reading of
a machine shop's receiving clipboard. On time means received on or before the promised date, counted in the
month the delivery arrived; a delivery with no promised date is left out of the on-time share. Accepted is
pieces received less pieces rejected, over pieces received. The app sets no default pass mark for a supplier:
that is the shop's approved-supplier rule or its customer's flow-down (the shop types its own; next section).
All figures are arithmetic on the shop's own rows, checked in `supplier-receipts.test.ts` with hand-worked
cases.

## Supplier review (`src/shared/supplier-receipts.ts`, "Supplier review")

Added 2026-12-01 (as9100-additions-supplier-review). The source is one already in hand and hashed under
"AS9100D" above: IAQG's 9100:2016-Series Clarifications table, row 8.4.1.1, whose answer reads "Clause
8.4.1.1c requires a periodic review of external provider performance, including conformity and on-time
delivery" (excerpt in `test/fixtures/as9100d-sources.txt`). That is IAQG's own summary of the clause, not the
standard's text, which is not quoted. ISO 9001:2015 8.4.1 is named as a pointer only. Neither sets a number
or an interval, so:

- **The marks are the shop's.** An on-time share and an accepted share, each optional, compared with the
  last 365 days' figures. "Below" is strictly less than the mark. A figure that does not exist (no promised
  dates, so no on-time share) is never flagged. The app suggests no value.
- **The interval is the shop's.** 3, 6, 12 or 24 months, 12 by default (the app's choice, matching the
  management review's default). Next review = last review + the interval (a day the month lacks becomes
  its last day, `calendar-date.ts`); overdue on that date; "due soon" within 30 days, the app's choice.
  A supplier with deliveries in the window and no review recorded is "never reviewed".
- **The decision is the shop's.** The review is a date and a free-text note (kept approved, put on
  probation, removed). The app does not change the supplier's status on the strength of a flag.
- The management review's supplier input gains today's lines (below the marks; reviews due), computed when
  a draft is built and frozen with the rest once the review is final.

The import (`src/shared/receipts-import.ts`, added 2026-12-01) quotes nothing either. Its column hints are
the app's own guesses at the headers a shop's receiving log uses ("Date Rec'd", "Vendor", "Qty Rejected",
"Due Date"); none comes from a standard or another product. It reads on time only from a promised date
(never from an on-time yes/no, which no one can check), and it never creates a supplier from a receiving
row: the approved supplier list is its own record.

## Suspect and counterfeit parts (`src/shared/suspect-parts.ts`)

No source text is quoted. The 60-day notice and GIDEP report and holding a suspect item are FAR 52.246-26
(b)(2) to (b)(4), whose text is checked word for word on the marketing site's counterfeit parts page
(`apps/cmmc-site/src/counterfeit-parts.mjs`, eCFR point in time 2026-11-01, files hashed in
`apps/cmmc-site/test/counterfeit-parts.test.mjs`); this module takes only the number 60 and the three steps
from it. AS9100D 8.1.4 is named by number and heading (see "AS9100D" above). The fields, lists and check
wording are the template's Suspect items sheet; the order of the checks and the save rules (no report date
before the date aware, "used" only once shown authentic, closing needs a disposition) are ours.

## Suppliers (`src/shared/suppliers.ts`)

Read on 2026-11-26. ecfr.gov and acquisition.gov refused this environment that day, so the DFARS text came
from the DITA source GSA publishes for acquisition.gov:

| Source | File | sha256 |
| --- | --- | --- |
| DFARS 252.204-7021 (NOV 2025) | `https://raw.githubusercontent.com/GSA/GSA-Acquisition-DFARS/master/dita/252.204-7021.dita` | `c5bcbb3f0836e8ef7faeb941ca1a62619bb19a7910e84b90a33e817655911ac3` |
| DFARS 204.7502 | `.../dita/204.7502.dita` | `d1d7493b56df91a01464d92c036071ccbf4a4d7ed765f7250e43016ba9523d15` |

All 12 `SUPPLIER_QUOTES` are verbatim substrings of those files with tags removed and whitespace collapsed,
checked by script; `suppliers.test.ts` pins their hash. The file itself has a few run-together words
("basis,an", "requiredin"); the quotes stop short of them rather than correct them.

32 CFR 170.23 (Application to subcontractors) was read from eCFR on 2026-11-26, the text in force on
2026-11-01: `https://www.ecfr.gov/api/versioner/v1/full/2026-11-01/title-32.xml?part=170&section=170.23`
(needs `Accept-Encoding: gzip`, i.e. `curl --compressed`; without it eCFR answers 406, which is why the
first read failed), sha256 `05d63c9b120441134d9638c754568d7b4d644e8b5ffec143c123680e1fa85348`. All 6
`FLOWDOWN_RULE_QUOTES` are verbatim substrings of it with tags removed and whitespace collapsed, checked by
script; `suppliers.test.ts` pins their hash. `suggestFlowdownLevel` applies (a)(1)-(4): FCI only gives
Level 1 (Self); CUI gives Level 2 (Self), or Level 2 (C3PAO) when the prime contract requires Level 2
(C3PAO) or Level 3 (DIBCAC). Paragraph (b), DoD's own flow-down guidance, is why it stays a suggestion.

What the checks take from the clause: the "current" periods in paragraph (a) (Conditional 180 days, Final
Level 1 one year, Final Level 2 or 3 three years, affirmation one year), "or higher" from (d)(1)(i), the
affirmation before award from (d)(4), the clause in the subcontract unless the items are COTS or no FCI or
CUI goes with them from (f)(1), and the status check before award from (f)(2). 204.7502(b)(2) (Level 1 needs
a Final status for award) is shown as a note only: it governs DoD's awards, not a prime's.

**Not read: 32 CFR 170.23**, which the clause points to for the level a subcontract needs. The app does not
encode it: the shop picks the level it flows down. The one level rule the app applies, that a subcontract
flowing CUI needs Level 2 or higher because Level 1 covers FCI only, follows from 170.15 and 170.16 (read
2026-11-25, above) and is in the app's own words. Next: quote 170.23 from the eCFR versioner API when it
answers, and suggest the level from it.
