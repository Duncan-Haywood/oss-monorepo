# Sources

Every regulatory statement on these pages traces to one of the sources below.
Checked on **24 November 2026**. Rules change; re-check before relying on a
page, and update the date here and on the pages that carry a status date when you do (the Level 1 vs Level 2 and SPRS submission guides moved to `/cmmc/` on 2026-11-28, `moved.mjs`; their sections below record what those copies rested on).

## How they were checked, and what was not

The session that built this venture could not open the official hosts directly
(`ecfr.gov`, `acq.osd.mil`, `acquisition.gov`, `war.gov`, `dowcio.war.gov` and
`nist.gov` were refused by the container's network proxy). The facts below were
checked through web-search excerpts of those official pages, restricted to the
official domains where possible. Two items are **transcribed rather than
re-read** and are the first thing a session with access should verify:

1. **Annex A point values** (`sprs-data.mjs`). Transcribed from the DoD
   Assessment Methodology v1.2.1 Annex A and first checked only by the sum
   (109 scored values add to 313, so all-unmet is −203). **Verified 25 Nov 2026
   against the regulation:** ecfr.gov answered that day, and 32 CFR
   170.24(c)(2)(i)(B)(1)–(4) lists by number every 5-point requirement (23
   basic, 19 derived, plus 3.5.3 and 3.13.11 at 5 or 3) and every 3-point one
   (7 basic, 7 derived), the rest being 1. All 110 values in `sprs-data.mjs`
   match; `sprs.test.mjs` pins them to those lists. The Methodology PDF itself
   (acq.osd.mil) still was not opened.
2. **The 32 CFR 170.21(a)(2)(iii) list** of requirements that may never be
   on a POA&M. Encoded from search excerpts, then **read directly** on the
   eCFR renderer API on 25 Nov 2026
   (`/api/renderer/v1/content/enhanced/current/title-32?part=170&section=170.21`):
   (A)-(F) are the six in `POAM_PROHIBITED`, titles identical.

## Sources

| Fact | Source |
|---|---|
| Start at 110; subtract 5/3/1 per unimplemented requirement; partial credit for 3.5.3 and 3.13.11; no SSP means no completed assessment; Basic assessment fields (date, score, date 110 will be reached) | NIST SP 800-171 DoD Assessment Methodology, Version 1.2.1, 24 June 2020, <https://www.acq.osd.mil/asda/dpc/cp/cyber/docs/safeguarding/NIST-SP-800-171-Assessment-Methodology-Version-1.2.1-6.24.2020.pdf> |
| Score range −203 to 110; 88 minimum passing | DoD CIO, "CMMC Alignment to NIST Standards" briefing, <https://dodcio.defense.gov/Portals/0/Documents/CMMC/CMMC-AlignmentNIST-Standards.pdf> |
| CMMC scoring; 3.5.3 (5 none / 3 remote+privileged only); 3.13.11 (5 none / 3 not FIPS-validated) | 32 CFR 170.24, <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.24> |
| Conditional status ≥ 80% (88); POA&M items generally 1-point only, 3.13.11 partial the exception; 180-day closeout | 32 CFR 170.21, <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.21>; 80% also in the final-rule preamble, 89 FR, 15 Oct 2024, <https://www.federalregister.gov/documents/2024/10/15/2024-22905/cybersecurity-maturity-model-certification-cmmc-program> |
| Level 1: 15 FAR 52.204-21 requirements, annual self-assessment and affirmation, results in SPRS, no POA&M | 32 CFR 170.15, <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.15>; DoW CIO "About CMMC", <https://dodcio.defense.gov/cmmc/About/> |
| Level 2 (Self): triennial, annual affirmation, SPRS, artifacts kept six years | 32 CFR 170.16, <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.16> |
| Phase 1 began 10 Nov 2025 with the DFARS rule | DFARS Case 2019-D041 final rule, Federal Register, 10 Sep 2025, <https://www.federalregister.gov/documents/2025/09/10/2025-17359/defense-federal-acquisition-regulation-supplement-assessing-contractor-implementation-of> |
| Phase 2 (planned 10 Nov 2026) suspended 13 Jul 2026; L1 (Self) and L2 (Self) remain; no C3PAO/DIBCAC requirements during suspension; DFARS 252.204-7012 continues; class deviation 2026-O0025 Rev. 3; Task Force RFI comments due 14 Aug 2026 | Department of War release, 13 Jul 2026, <https://www.war.gov/News/Releases/Release/Article/4542563/forging-the-arsenal-of-freedom-department-of-war-suspends-cmmc-phase-ii-require/>; DoW CIO implementing memo, <https://dowcio.war.gov/Portals/0/Documents/Library/ImplementingSuspensionCMMC-PhaseII.pdf>; deviation memo, <https://www.acq.osd.mil/dpap/dars/classdev/DFARS_RFO/Part-240/2026-O0025_Rev3_TAB_A_Deviation_Memo.pdf>; SBA Office of Advocacy, 20 Jul 2026, <https://advocacy.sba.gov/2026/07/20/dow-requests-information-for-cmmc-reform-task-force/> |
| No announced Phase 2 restart date as of 24 Nov 2026 | Absence of evidence: no official or secondary source found in searches on 24 Nov 2026. Re-check. |
| SPRS assessment no more than three years old | DFARS 252.204-7019 / 252.204-7020, <https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7019> |
| 3.12.2 and 3.12.4 requirement wording; requirement labels | NIST SP 800-171 Rev. 2, <https://csrc.nist.gov/pubs/sp/800/171/r2/upd1/final> (labels in `sprs-data.mjs` are paraphrases) |

## CMMC Level 1 self-assessment (added 25 November 2026)

| Fact | Source |
|---|---|
| The 15 requirement texts in `l1-data.mjs`, and the clause's paragraph (c) flow-down wording | FAR 52.204-21 (Nov 2021), **copied word for word** from GSA's published FAR source, <https://github.com/GSA/GSA-Acquisition-FAR/blob/master/dita/52.204-21.dita> (fetched 25 Nov 2026; file sha256 `5d9ff06ba3d5119fc8ac703902daca44ccec271865de1f7d697118bcc5fc832f`). A script compared all 15 texts to that file: 15 of 15 identical. `l1.test.mjs` pins their hash. The official page is <https://www.acquisition.gov/far/52.204-21>; `acquisition.gov` and `ecfr.gov` were not reachable from the building session. |
| Level 1 requirements are FAR 52.204-21(b)(1)(i)–(xv); identifier format AC.L1-b.1.i … SI.L1-b.1.xv; the table mapping them to NIST SP 800-171A objectives | 32 CFR 170.14(c)(2) and 170.15. **All 15 rows of Table 2 to 170.15(c)(1)(ii) read directly** from the eCFR versioner API (`/api/versioner/v1/full/2026-11-01/title-32.xml?part=170&section=170.15`, needs `Accept-Encoding: gzip`) by a second session on 25 Nov 2026; all 15 match `l1-data.mjs`, and `l1.test.mjs` pins them. The same session re-read the 15 texts on <https://www.acquisition.gov/far/52.204-21> (reachable that day) and found them identical to the GSA copy. |
| The 59 assessment objectives (`L1_OBJECTIVES`); "must be performed using the objectives defined in NIST SP 800-171A"; FCI read for CUI | 32 CFR 170.15(c)(1)(i), read directly 25 Nov 2026; objectives extracted with `pdftotext` from NIST SP 800-171A (June 2018), <https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171A.pdf>, read directly 25 Nov 2026: the "Determine if" items of the 17 mapped NIST numbers (6+2+6+5+3+3+2+4+6+8+2+6+2+1+3). CUI replaced by FCI in five (3.1.22[b], [d], [e]; 3.8.3[a], [b]), flagged `fciSubstituted`. |
| Every requirement MET for Final Level 1 (Self); annual self-assessment; SPRS entry records level, date, scope, CAGE codes and result | 32 CFR 170.15(a)(1) and (b), same excerpts |
| Level 2 requirements that may never be on a POA&M, 32 CFR 170.21(a)(2)(iii)(A)-(F): AC.L2-3.1.20 External Connections (CUI Data), AC.L2-3.1.22 Control Public Information (CUI Data), CA.L2-3.12.4 System Security Plan, PE.L2-3.10.3 Escort Visitors (CUI Data), PE.L2-3.10.4 Physical Access Logs (CUI Data), PE.L2-3.10.5 Manage Physical Access (CUI Data) | eCFR, <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.21>, read 25 Nov 2026 through web-search excerpts restricted to ecfr.gov, law.cornell.edu and govinfo.gov (the hosts themselves were refused by the session's proxy): one excerpt gave (A)-(D), another (E) and (F) with these titles. The count of six is confirmed by the DoD CIO CMMC FAQ ("not one of the (6) prohibited in accordance with 32 CFR 170.21(a)(2)(iii)"), <https://dodcio.defense.gov/Portals/0/Documents/CMMC/FAQsv6.pdf>. `sprs.test.mjs` pins the six. |
| No POA&M at Level 1 | 32 CFR 170.21, same excerpts |
| Affirmation at the end of the self-assessment and annually | 32 CFR 170.22(b)(1), same excerpts |
| MET / NOT MET / N/A findings; N/A objective "equivalent to ... MET"; evidence in final form, not drafts; Level 1 "scored as MET or NOT MET in their entirety" | 32 CFR 170.24(b) and (c)(1), read directly from the eCFR API 25 Nov 2026. (The first Level 1 build had no N/A because no excerpt it could read covered it; this is that text.) |
| "Examples of evidence" under each requirement | Ours. Not from any rule; the page says so. |

## Machining costs

No machining rate, material price, cycle time or markup appears anywhere in
this venture (the stock-size page's price field starts empty too). The quote calculator starts empty and uses only what the user
types; the pricing guide describes a method.

## NIST 800-171 SSP template (added 25 November 2026)

| Fact | Source |
|---|---|
| What an SSP must describe: system boundaries, environments of operation, how requirements are implemented, relationships with or connections to other systems | NIST SP 800-171 Rev. 2, requirement 3.12.4 (wording as already used on `ssp-and-poam.html`, row above). The section layout of the generated plan is ours; NIST prescribes no format. |
| No completed assessment without an SSP | DoD Assessment Methodology v1.2.1, row above |
| N/A at requirement level scored as met, only when every objective is N/A | 32 CFR 170.24(b), row above (objective level); the requirement-level reading is ours and the page says to give the reason |
| Date 110 will be achieved | DoD Assessment Methodology v1.2.1 Basic assessment fields, row above; the page derives it from the user's own milestone dates and leaves it unset if any gap has none |

The building session could not reach `nvlpubs.nist.gov`, `csrc.nist.gov` or
`ecfr.gov` (proxy 403), so the requirement titles in the plan are the same
paraphrased labels as the SPRS calculator, and the plan says so. NIST
publishes an OSCAL catalog for Rev. 3 only
(`usnistgov/oscal-content`, `nist.gov/SP800-171/rev3`), and CMMC Level 2 is
assessed against Rev. 2, so Rev. 3 text was not substituted.

## Stock size from a STEP or STL file (added 25 November 2026)

| Fact | Source |
|---|---|
| STEP file structure (Part 21 DATA section, simple and complex entities), B-rep entities (EDGE_CURVE same_sense, CIRCLE/ELLIPSE placement and parameter, B_SPLINE_CURVE_WITH_KNOTS and RATIONAL_B_SPLINE_CURVE, TOROIDAL_SURFACE, SURFACE_OF_REVOLUTION), length units (SI_UNIT prefix, CONVERSION_BASED_UNIT) | ISO 10303-21 and the ISO 10303-42 / AP214 entity definitions as written by Open CASCADE 8.0 (the fixtures in `fixtures/geometry/` are that writer's output). The ISO texts are paid documents and were not read in the building session; the reader was checked against the kernel's own answers, below. |
| Box, volume and round-bar figures the tests compare with | OpenCascade (`cadquery-ocp` 8.0.1.1 from PyPI): `BRepBndLib.AddOptimal` without shape tolerance for the box, `BRepGProp.VolumeProperties` for volume, and a 0.01–0.02 mm mesh for the round bar (a lower bound). `fixtures/geometry/make_fixtures.py` makes the files; `corpus_check.mjs` compares. |
| Accuracy stated on the page (68 parts, never smaller, 60 exact, rest at most 2.8 mm over) | 9 fixed fixtures (`truth.json`) plus 60 generated by `make_fixtures.py --random 60` with seed 20261125 (one skipped: a cut left an empty solid), run 25 Nov 2026. Worst over-statement: 2.78 mm on `spline-revolve` (B-spline profile); worst on the generated set 1.24 mm (B-spline fillet surfaces). Smallest box minus true box: never below -1e-7 mm. STL volumes within 0.2% of the kernel's. |
| Density presets: 6061 Al 2.70, 7075 Al 2.81, carbon steel 7.85, 304/316 stainless 8.00, C360 brass 8.50, Ti-6Al-4V 4.43, acetal 1.41 g/cm³ | Common handbook nominal values. **Not re-read from a primary source in the building session** (Wikipedia and supplier data sheets returned proxy 403). The page labels them typical and editable and asks for the supplier's data sheet; they only affect weight, and a cost only when the user types a price per weight. |
| 304/316 stainless preset 8.00 g/cm³, checked 1 Dec 2026 | Two mill-supplier data sheets read directly that day: Ulbrich/Upmet Alloy 304 (UNS S30400), "0.29 lb/in3 (8.03 g/cm3)", <https://www.upmet.com/sites/default/files/products/datasheet/304-datasheet.pdf> (sha256 first 16 hex `d3b2a40fc12afc50`); Alloy 316/316L (UNS S31600/S31603), "0.29 lb/in3 (8.027 g/cm3)", <https://www.upmet.com/sites/default/files/products/datasheet/316316l-datasheet.pdf> (`ca3dddcdeb85f0d9`); Rolled Alloys 316/316L, 0.29 lb/in³ (`4fbb1e09f4b3e8da`). Other published tables give 304 at 7.90 to 7.93. So 8.00 sits inside the published 7.90 to 8.03 spread for both grades (within 0.4% of either end), and one preset for both stays; the 2026-12-01 audit's "304 about 1% heavy" rested on the low end only. The other presets are still handbook nominals, not re-read. |
| 1 lb = 0.45359237 kg; 1 in = 25.4 mm | International yard and pound agreement (1959), exact definitions. |

## DFARS 252.204-7012 incident reporting (added 25 November 2026)

| Fact | Source |
|---|---|
| Clause version MAY 2024; "Rapidly report" = within 72 hours of discovery (paragraph (a)); review (c)(1)(i); report at dibnet.dod.mil (c)(1)(ii); report elements per DIBNet (c)(2); medium assurance certificate, public.cyber.mil/eca (c)(3); malware to DC3, not to the CO (d); images and monitoring/packet capture data kept at least 90 days from report submission (e); forensic access (f); damage assessment (g); marking attributional/proprietary information (h); other reporting not abrogated (l); flow-down and subcontractor report number to the higher tier (m); cloud providers meet (c)-(g) (b)(2)(ii)(D) | DFARS 252.204-7012 (MAY 2024), **read in full** from GSA's published DFARS source, <https://github.com/GSA/GSA-Acquisition-DFARS/blob/master/dita/252.204-7012.dita> (fetched 25 Nov 2026; file sha256 `99af021d6f34a1a2b8def660f9b7bd6d219c910c3dfd84a9db9591e5a73b18c1`). The three quotations on the page (`QUOTES` in `incident.mjs`) were checked as verbatim substrings of that file by script; `incident.test.mjs` pins their hashes. Official page: <https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.>; `acquisition.gov`, `ecfr.gov` and `dibnet.dod.mil` were not reachable from the building session. |
| The list of elements a DIBNet report must contain | **Not reproduced.** The clause points to dibnet.dod.mil for them and that host was not reachable, so the page sends the reader there rather than listing them. |
| 3.6.1 and 3.6.2 are 5-point requirements, 3.6.3 is 1 point | `sprs-data.mjs` (Annex A transcription, rows above) |
| The 72-hour and 90-day arithmetic | Ours: 72 elapsed hours from the typed discovery time; 90 calendar days from the typed report time, on the same local wall clock. "At least" in (e) means the date is a floor. |

## RFQ review checklist (added 25 November 2026)

| Fact | Source |
|---|---|
| The 13 clause numbers and titles in `CLAUSES` (`rfq.mjs`) | GSA's published FAR and DFARS source, the `.dita` file per clause in <https://github.com/GSA/GSA-Acquisition-FAR/tree/master/dita> and <https://github.com/GSA/GSA-Acquisition-DFARS/tree/master/dita>, fetched 25 Nov 2026 through raw.githubusercontent.com (`acquisition.gov` refused by the session's proxy). A script compared each title in `rfq.mjs` with the `<title>` of its file: 13 of 13 identical apart from whitespace. `rfq.test.mjs` pins the list (sha256 of the "id title" lines, first 16 hex: `3dc38d8abfae03ba`). |
| File hashes (sha256, first 16 hex) | 52.204-21 `5d9ff06ba3d51199` (same file as the Level 1 row above), 252.204-7012 `99af021d6f34a1a2`, 252.204-7019 `81ce994c4a52db16`, 252.204-7020 `9d410f5f46854f10`, 252.204-7021 `c5bcbb3f0836e8ef`, 252.225-7009 `f3b9821785f34dbb`, 252.225-7048 `04d84acec4fd7b5c`, 252.246-7007 `6b3a5a5899ebbbbc`, 252.246-7008 `c4c6081beea1072f`, 52.246-2 `1ab5bb386198b76d`, 52.246-11 `09573e4e085e39e2`, 52.246-15 `4992431fd3c44e62`, 52.211-15 `67ef6e27ab9e7cbe` |
| "Rapidly report" means within 72 hours of discovery (7012); SPRS score not more than 3 years old unless the solicitation says less (7019); specialty metals melted or produced in the US, its outlying areas or a qualifying country (7009(b)); export-controlled means EAR (15 CFR 730-774) or ITAR (22 CFR 120-130) (7048); government right to inspect at all places and times, including during manufacture (52.246-2(c)); comply with the listed higher-level quality standards and flow them down (52.246-11(a)-(b)); C of C in place of source inspection when the CAO authorizes it in writing (52.246-15); "This is a rated order" and follow 15 CFR 700 (52.211-15) | Read in the same `.dita` files. The `why` lines in `rfq.mjs` are our plain-language summaries, not clause text. |
| Manufacturing ITAR defense articles generally requires DDTC registration (22 CFR part 122) | Not re-read this session (`ecfr.gov` not reached); stated with "generally". Re-check against 22 CFR 122.1. |
| What the other patterns look for (AS9102, NADCAP, PPAP, MIL-PRF-8625, MIL-DTL-5541, AMS 2700, ASTM A967, MIL-STD-130 for IUID marking) | Spec names only, used as search patterns and in questions to the buyer; no requirement from those specs is restated. |
| ISO 9001:2015 and AS9100D clause 8.2.3, "review of the requirements for products and services" (named on `rfq-review.html`) | Not re-read: both standards are paywalled. Clause number and title from the published standards' tables of contents as commonly cited; re-check against a licensed copy. |
| AS9102 (rev C) form structure, Form 1/2/3 contents, FAI triggers and the Form 3 column names (`first-article-inspection.html`, `faiCsv` in `fai.mjs`) | Not read: AS9102 is sold by SAE. Taken from customer supplier guides found by search on 25 Nov 2026: GroundControl's "how to fill out AS9102 forms", GD-OTS AS9102 training (2016, 2019), Sonaca FAI_STD-001, and GKN Aerospace's "AS9102 FAIR common mistakes" (linked on the page). The page summarises, never quotes. Re-check against a licensed copy. |
| Full FAI after a production lapse of more than two years | Lockheed Martin Q2A rev 12, <https://www.lockheedmartin.com/content/dam/lockheed-martin/aero/documents/scm/Quality-Requirements/Clauses/q2a_rev12.pdf>, fetched 25 Nov 2026 (6 pages, "Revision 12"): "Seller shall complete a full FAI when a lapse in production for over two (2) years". The page attributes the rule to that customer clause, not to AS9102. |

## CMMC scoping worksheet (added 25 November 2026)

| Fact | Source |
|---|---|
| The five Level 2 asset categories, their descriptions, what the OSA documents and how each is assessed (table 3 to 170.19(c)(1)); ESP scoping by CUI / SPD and CSP / not (table 4 to (c)(2)(i)); SSP and customer responsibility matrix for an ESP ((c)(2)(ii)); Level 1 scope, Specialized Assets outside it, no documentation for out-of-scope assets ((b)) | 32 CFR 170.19, **read in full** from the eCFR versioner API, <https://www.ecfr.gov/api/versioner/v1/full/2026-11-20/title-32.xml?part=170&section=170.19> (fetched 25 Nov 2026; one content version, amended 16 Dec 2024; file sha256 `69465e2bd4fc5a15247db28a15728a36aa2988ad32c1d3c08ad6299de084f197`). The 17 strings in `QUOTES` (`scope.mjs`) were checked as verbatim substrings of that file by script; `scope.test.mjs` pins their hash, and `page.test.mjs` checks every `<q>` on the page is one of them. Official page: <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.19>. |
| Definitions of External Service Provider, Security Protection Data (log data, configuration data), Cloud Service Provider, Operational Technology, Test Equipment, GFE | 32 CFR 170.4, same API (file sha256 `0eecffcfcd034dfe52728d1ad2705e1bc303989cf77bc9af4909cf1e564994d4`), used for the wording of the page's prompts; not quoted. |
| A CSP holding CDI must meet "security requirements equivalent to those established by the Government for the Federal Risk and Authorization Management Program (FedRAMP) Moderate baseline" | DFARS 252.204-7012(b)(2)(ii)(D), GSA DFARS source (same file as the incident row above), re-read 25 Nov 2026. |
| The questions, their order and the tie-breaks (a security tool that holds CUI is a CUI Asset; a security tool is never out of scope; an asset that could reach CUI with no written policy is "not resolved", not a CRMA; unanswered counts in scope) | Ours, read from table 3 ("Assets that fall into any in-scope asset category cannot be considered an Out-of-Scope Asset"; the CRMA definition's "because of security policy, procedures, and practices in place"). The rule gives categories, not a decision tree. |
| DoD's CMMC Level 2 Scoping Guide (appendix A to part 170, paragraph (f)) | **Not read** in the building session; the page says it adds detail the page does not reproduce. |
| Which shop assets usually fall where (CNC controllers as OT, CMM as test equipment) | Our reading of the rule's list, phrased "most" and left to the shop: the "Cannot be fully secured" box decides, and unticking it makes a controller an ordinary CUI Asset. |

## CMMC affirmation due dates (`cmmc-affirmation-dates.html`, `affirm.mjs`), 26 Nov 2026

| Statement | Source |
|---|---|
| Affirmation "after every assessment, including POA&M closeout, and annually thereafter", entered in SPRS (the `affirm` quote) | 32 CFR 170.22(a), <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.22>. **Not re-read in this session** (ecfr.gov, govinfo.gov, federalregister.gov and law.cornell.edu were all refused by the proxy on 26 Nov 2026). The four strings in `QUOTES` are copied from the CMMC workspace's affirmation schedule (`private-monorepo/apps/cmmc/src/shared/affirmation.ts`), whose session recorded them as read on eCFR on 25 Nov 2026; the same wording is quoted in `docs/posts/2026-11-25-cmmc-level-1-self-assessment-checklist.md`. Re-check them against eCFR when it answers. `page.test.mjs` checks every `<q>` on the page is one of them. |
| Level 1 self-assessment "on an annual basis" (the `l1` quote) | 32 CFR 170.15(a)(1), same note |
| Level 2 self-assessment "every three years"; closeout "within 180 days" of the Conditional Level 2 (Self) status date (the `l2self` and `closeout` quotes) | 32 CFR 170.16(a)(1) and (a)(1)(ii)(B), same note |
| Level 2 (C3PAO): certification assessment every three years; C3PAO posts results in eMASS, which sends them to SPRS; POA&M closeout assessment by a C3PAO within 180 days of the Conditional status date, or the Conditional status expires; affirmation at each assessment and annually | 32 CFR 170.17, <https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.17>, and the final rule, 89 FR 83092 (15 Oct 2024), <https://www.federalregister.gov/documents/2024/10/15/2024-22905/cybersecurity-maturity-model-certification-cmmc-program>, **through web-search excerpts only** (restricted to ecfr.gov, law.cornell.edu, govinfo.gov, federalregister.gov) on 26 Nov 2026. The page summarises these and quotes none of them. |
| "Assessment will lapse upon failure to annually affirm" | The final rule's summary table (89 FR 83092), search excerpt, 26 Nov 2026; paraphrased on the page. |
| Three years counted from the status date, not a closeout | Final-rule preamble, search excerpt: "CMMC Status date is not based on the date of a POA&M closeout assessment"; the workspace's schedule applies the same reading to 170.16(a)(1). |
| 29 February rolls to 28 February a year on | A choice, not a rule: a reminder a day early is safe, a day late is not. |


## CMMC flow-down to subcontractors (`cmmc-subcontractor-flow-down.html`), 27 Nov 2026

Both texts were read directly on the eCFR versioner API on 27 Nov 2026 (the API
needs `Accept-Encoding: gzip`, or it answers 406), tags stripped and saved as
plain text in `fixtures/flow-down/`. `page.test.mjs` fails if any `<q>` on the
page is not found word for word in them.

- 32 CFR 170.23, Application to subcontractors:
  `https://www.ecfr.gov/api/versioner/v1/full/2026-11-01/title-32.xml?part=170&section=170.23`,
  saved as `fixtures/flow-down/32-cfr-170.23.txt` (sha256 `ae1f0211...4c24a5`). Paragraphs (a)(1)-(4) and (b).
- DFARS 252.204-7021, Contractor Compliance With the Cybersecurity Maturity
  Model Certification Level Requirements (NOV 2025), 90 FR 43575, 10 Sept 2025:
  `https://www.ecfr.gov/api/versioner/v1/full/2026-11-01/title-48.xml?part=252&section=252.204-7021`,
  saved as `fixtures/flow-down/dfars-252.204-7021.txt` (sha256 `b79ef71c...07abc`). Used: (a) "Current",
  (d)(1)(ii), (d)(4), (d)(5), (e)(1), (f)(1) (COTS excluded), (f)(2).
- Phase 2 status on the page is the 24 Nov 2026 check above, not re-read:
  `dodcio.defense.gov/CMMC/` answered 403 through the proxy on 27 Nov 2026.
- The machine-shop examples (outside processes, overflow machining, labs,
  material) are our reading of how the rule applies, not quotes; the page tells
  the reader that the marking and the prime's guidance decide what is CUI.

## CMMC cost (`cmmc-cost.html`, `cost.mjs`), 27 Nov 2026

- **Source:** the CMMC Program final rule, 89 FR 83092 (15 Oct 2024), regulatory impact analysis,
  "Small Entities" and "Other Than Small Entities" estimates for Level 1 (Self), Level 2 (Self) and
  Level 2 (C3PAO), pages 83179-83187. **Read directly** on 27 Nov 2026 from govinfo
  (`https://www.govinfo.gov/content/pkg/FR-2024-10-15/html/2024-22905.htm`; federalregister.gov's
  full-text URL answered with a bot check). The relevant lines are saved, tags stripped, in
  `fixtures/cost/89-fr-83092-cost.txt`; `cost.test.mjs` finds every hour, rate, stated total and
  quoted sentence in that file.
- **Totals (small business):** Level 1 (Self) $5,977 a year; Level 2 (Self) $34,277 plus two
  affirmations of $1,459, $37,196 over three years; Level 2 (C3PAO) $101,752 (C3PAO $31,234, 3
  people for 120 hours) plus two affirmations, $104,670. Recomputing the rule's lines gives these to
  within a few dollars of rounding.
- **One inconsistency in the rule:** the other-than-small Level 2 (C3PAO) reaffirmation lists the
  IT4 line as 8 hours but prices it at $1,560 (16 hours) and totals $2,712; `cost.mjs` uses 16.
- **What it leaves out, quoted:** implementation, maintenance and POA&M remediation of the Level 1
  and 2 requirements; the estimate assumes a first-attempt pass.
- The rate tables (TR15OC24.010, .011) are images in the rule; the rates used are the ones printed
  inline on each line.
- The Cyber AB marketplace link (`https://cyberab.org/Catalog`) answered 200 on 27 Nov 2026.

## CUI markings (`cui-markings.html`, `cui.mjs`), 28 Nov 2026

Every meaning on the page and in the checker is one of the 28 strings in `QUOTES` (`cui.mjs`), each
checked by script as a verbatim substring of its source file (tags stripped, entities decoded,
whitespace collapsed); `cui.test.mjs` pins their hash, and checks every `<q>` on the page is one of them.

| Source | Where it was read |
|---|---|
| 32 CFR 2002.20 Marking | eCFR versioner, `title-32.xml?part=2002&section=2002.20` at date 2026-11-01 (the server answers 406 unless the request allows gzip) |
| 32 CFR 2002.4 Definitions | same, `section=2002.4` |
| DFARS 252.204-7012 | same, `title-48.xml?part=252&section=252.204-7012` |
| CUI Registry, Controlled Technical Information (banner `CUI//SP-CTI`; page last reviewed 8 May 2025) | <https://www.archives.gov/cui/registry/category-detail/controlled-technical-info.html> |
| CUI Registry, Export Controlled (`CUI//SP-EXPT`, or `CUI`/`CUI//EXPT` for Basic authorities) | <https://www.archives.gov/cui/registry/category-detail/export-control.html> |
| CUI Registry, General Proprietary Business Information (`CUI//SP-PROPIN`, `CUI//PROPIN`) | <https://www.archives.gov/cui/registry/category-detail/proprietary-business-info.html> |
| CUI Registry, Limited Dissemination Controls (NOFORN/NF, FED ONLY, FEDCON, NOCON, DL ONLY, RELIDO, REL TO, DISPLAY ONLY; page last reviewed 14 Jul 2025) | <https://www.archives.gov/cui/registry/limited-dissemination> |

SHA-256 of each file as fetched, in the same order:

    2002.20   3cd860d36683d64f7df7afc398e4677c387483d5367fd4db1067831d07122714
    2002.4    134b57a637f416e17bb50d13e0d2bb2d54d46bf5e7bc428b04971d31a7cf7dcb
    7012      4801cdb4381ed1a10352a3213abf95aacf9a1a96e461081efbb8599a29a428c5
    cti       0cded5fde3ff7f4764f0c4db5585463c383891fad96da3a4f3b1b89a1069c420
    expt      5f36950bc9a35ee36d3057819d590ad0ce87cc7d9fd68fd12528bc1d5bfe2cc6
    propin    6c416ec6dd00ae4b85dab2a7c1a2b8fc13a2413be876fb7b8d1508a418032bc0
    ldc       7633ce00c6b3d3c01434277e25b8c5d7c731debc2cdb89b534d287981740f0ce

Not read, and so not relied on: DoDI 5200.48 (DoD's CUI instruction, 403 at esd.whs.mil) and DoDI
5230.24 (distribution statements). The page says statements B to F "limit distribution" without
giving each letter's audience, and names "Controlled by" from 2002.20(d) only; the CUI Category,
POC and decontrol lines are read when present but not said to be required. "FOUO" and "SBU" as
examples of legacy markings are our reading of 2002.4's definition of legacy material. The
treat-as-CUI rule for statements B to F is ours, from 252.204-7012's definition of controlled
technical information and the Registry's CTI description; the page says so and asks the buyer.

## SPRS submission guide (`how-to-submit-sprs-score.html`), 28 Nov 2026

Every step on the page comes from SPRS's own public pages and PDFs, fetched directly from
`www.sprs.csd.disa.mil` on 28 Nov 2026 (the proxy let them through; dodcio.defense.gov and ecfr.gov
were refused the same day). Text was read with `pdftotext -layout`; button and status names are
copied as printed. The files are not committed (DoD publications, but no need to mirror them);
their sha256 (first 16 hex) are recorded so a later run can tell whether a guide changed.

| Fact on the page | Source (sha256, first 16 hex) |
|---|---|
| PIEE needs SAM registration with an EBPOC, the CAGE in the PIEE vendor group structure, at least one CAM per CAGE ("typically" the EBPOC or a designee); no PKI certificate for vendors; SPRS tile "visible, but not active" until the CAM approves; status under My Account → Manage Roles; the Support Role request is also reviewed by the SPRS program office and "can take multiple business days" | Access Instructions, <https://www.sprs.csd.disa.mil/access.htm> (`56384e0c45830fe9`) |
| Cyber Vendor User (view/enter/edit/delete NIST and CMMC, all CAGEs in the hierarchy) vs Contractor/Vendor (Support Role) (view only); existing-user steps (My Account → Add Additional Roles … Location Code / CAGE … Justification, Summary, Agreement); new-user steps (New User → Getting Started Help → Register → Vendor → authentication method …); a sole CAM asking for their own access emails the DISA service desk address quoted on the page | SPRS Vendor Cyber Reports Access, Release V4.0, Dec 2024, <https://www.sprs.csd.disa.mil/pdf/SPRS_Access_CyberReports.pdf> (`98c73b0ef4b0fe81`) |
| SPRS stores the NIST module's fields (assessment date, score, scope, plan of action completion date, included CAGEs, SSP name, version, date, confidence level); "The NIST SP 800-171 Basic Assessment cannot be performed in SPRS …" (quoted); assessment-method questions to the program office, contracts representative or DCMA | SPRS NIST SP 800-171 page, <https://www.sprs.csd.disa.mil/nistsp.htm> (`215a36654cd8e296`) |
| Run Cyber Reports; first CAGE is the profile's, bracketed one the HLO; asterisk = Cyber Vendor User; Add New Assessment; hierarchy from SAM, fixed by the EBPOC, "typically flow to SPRS within 48 hours"; 10-character DoD UID, SB/SM/SH; methodology and SSP "should be completed prior"; pencil icon edits; only Basic is vendor-maintained; red after three years | NIST SP 800-171 Quick Entry Guide, Version 4.0, May 2024, <https://www.sprs.csd.disa.mil/pdf/NISTSP800-171QuickEntryGuide.pdf> (`23d7f1b7446fe480`) |
| Level 1: Add New Level 1 CMMC Self-Assessment; Continue to Affirmation; FAR 52.204-21 compliance required for a "Final Level 1 Self-Assessment"; Transfer to AO; Affirm; expires to "No CMMC Status (Expired Assessment)" after 1 year; Final is "the only CMMC Status Type that will be visible to Government Personnel" | CMMC Level 1 Self-Assessment Quick Entry Guide, Version 4.0, Dec 2024, <https://www.sprs.csd.disa.mil/pdf/CMMCQuickEntryGuide.pdf> (`99876f9d3cb41fca`) |
| Level 2: CMMC Level 2 (Self) tab; Requirement Objectives; compliance status per requirement; Save and Continue by family; answers complete before continuing; scope, employee count, CAGEs (Open CAGE Hierarchy or comma list); only 88–109 (Conditional) and 110 (Final) can be affirmed; non-POA&M requirement → "No CMMC Status regardless of score" (quoted); Conditional valid 180 days, Final valid 3 years with annual affirmations | CMMC Level 2 Self-Assessment Quick Entry Guide, Version 4.0, Feb 2025, <https://www.sprs.csd.disa.mil/pdf/CMMCL2SelfQuickEntryGuide.pdf> (`e43f4b6457fcfd47`) |
| AO definition quoted from 32 CFR 170 (as the tutorial quotes it); AO needs PIEE with Cyber Vendor User; Pending Affirmation; details pulled from PIEE; Continue to Affirmation → certify → Affirm; CMMC UID assigned; Level 2 annual affirmation from the Affirm button in the Affirmation Expiration Date column; "60-days prior" stated for C3PAO/DIBCAC records (the page says so and no more) | Affirming Official for CMMC tutorial transcript, <https://www.sprs.csd.disa.mil/pdf/training/AffirmingOfficialTutorialforCMMC-Transcript.pdf> (`8ccf392aac3ce96a`) |
| CMMC questions to the DoD CIO mailbox; SPRS stores CMMC Level 1 and Level 2 results | SPRS CMMC page, <https://www.sprs.csd.disa.mil/cmmc.htm> (`8bdb055d241eecb9`) |
| -7019(b) current assessment "not more than 3 years old unless a lesser time is specified in the solicitation" as a condition of award; -7020(g)(2) no covered subcontract unless the sub completed at least a Basic assessment within the last 3 years | The eCFR extracts in `ventures/cmmc/apps/cmmc-site/fixtures/dfars/dfars-252.204-7019.txt` and `-7020.txt` (2026-11-01 point in time; hashes pinned there) |

Our own wording, not from SPRS: the order of the steps, the "short list", and the advice to request the role weeks ahead.

## ISO 9001 internal audit checklist (2026-11-28)

| Claim | Source and status |
|---|---|
| The 47 clause numbers and headings of ISO 9001:2015, clauses 4 to 10 | CMMC Workspace's clause library (`ventures/cmmc/apps/cmmc/src/shared/quality/iso9001.ts`), checked there on 2026-11-26 against the contents page of ISO 9001:2015(E), fifth edition, in the publisher-licensed preview (that app's docs/SOURCES.md, "ISO 9001"). No requirement text is reproduced. |
| Clause 9.2 asks for an audit programme at planned intervals and auditors chosen for objectivity and impartiality; nonconformities lead to corrective action under 10.2 | Paraphrased in our words from the clause structure as commonly cited; the standard is paywalled and was not re-read in the building session. Re-check against a licensed copy. |
| Major / minor / observation / opportunity for improvement | Not in the standard: registrar and customer practice, and the four grades CMMC Workspace's Audits tab records (`internal-audits.ts`, pinned by `audit.test.mjs`). The page says the standard does not grade findings. |
| "Four audits a year" | Offered as one workable pattern, not as a requirement or a measured norm; ISO 9001 sets no interval. |

## Certificate of conformance template (added 28 November 2026)

| Fact | Source |
|---|---|
| FAR 52.246-15 (Apr 1984): the certificate's wording in (d), the CAO's written authorization and no shipment before it in (a), the government's inspection right kept in (a), rejection within a reasonable time in (c) | GSA's published FAR source, <https://raw.githubusercontent.com/GSA/GSA-Acquisition-FAR/master/dita/52.246-15.dita>, fetched 28 Nov 2026 (`acquisition.gov` and `ecfr.gov` refused by the session's proxy). Saved as `fixtures/coc/far-52.246-15.dita.txt`; sha256 first 16 hex `4992431fd3c44e62`, the same file the RFQ review row above recorded on 25 Nov 2026. `coc.test.mjs` finds every fixed fragment of `FAR_FRAGMENTS` in it in order, and every `FAR_QUOTES` sentence word for word; `page.test.mjs` checks every `<q>` on the page is one of them. |
| The shop statement | Job Shop Quote's `CONFORMANCE_STATEMENT` (`ventures/jobshop-quote/apps/jobshop-quote/src/shared/shipment.ts`); our own wording, not a regulation. |
| What a C of C usually lists, the C of C vs mill test report distinction, who signs | Our summary of common practice, stated on the page as such; no buyer's or standard's text is quoted. AS9100 and AS9102 are SAE/IAQG standards and are not reproduced. |
