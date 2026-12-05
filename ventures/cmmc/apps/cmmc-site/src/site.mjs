// Site-wide settings and the source register for apps/cmmc-site.
//
// Every number or rule the pages state comes from SOURCES, each with the date we last checked it.
// Copy rules (docs/CLAIMS.md, enforced by test/claims.test.mjs): never claim or imply certification,
// C3PAO status, DoD endorsement or a guaranteed score; no testimonials, logos or customer counts;
// prices are proposals while the product is in early access.

export const SITE_NAME = "Shop Compliance Workspace";
export const SHORT_NAME = "Compliance Workspace";
/** Production URL (origin + base path). The build reads env SITE_URL / BASE_PATH when set. */
export const DEFAULT_SITE_URL = "https://marisstella.app/cmmc";
export const DEFAULT_BASE_PATH = "/cmmc";

/**
 * Sibling product for the same shops. Linked at the catalogue's manufacturing page, which lists it,
 * until its own site (apps/jobshop-site, PR #19780) is served at /jobshop/.
 */
export const JOBSHOP = {
  name: "Job Shop Quote",
  url: "https://marisstella.app/industries/manufacturing/",
  pitch:
    "Turn an RFQ package (drawings, quantities, material) into a priced quote you check before it goes out.",
};

/**
 * The free machine-shop guides on the same domain (ventures/machine-shop-guides): the front door both products share.
 * Guide topics live on one of the two sites, never both (docs/reports/2026-11-28-cmmc-front-door-duplicates.md).
 */
export const GUIDES = {
  name: "Machine shop guides",
  url: "https://marisstella.app/machine-shop-guides/",
};

/** Date the CMMC phase status and the competitor prices were last re-verified. */
export const STATUS_CHECKED = "2026-11-24";

/** @typedef {{ id: string, title: string, url: string, publisher: string, checked: string, note?: string }} Source */

/** @type {readonly Source[]} */
export const SOURCES = [
  {
    id: "dod-cio-cmmc",
    title: "CMMC: About (program overview and implementation phases)",
    url: "https://dodcio.defense.gov/CMMC/About/",
    publisher: "DoD (Department of War) CIO",
    checked: STATUS_CHECKED,
    note: "Phase 1 began 10 Nov 2025 and focuses on Level 1 and Level 2 self-assessments.",
  },
  {
    id: "war-gov-phase2",
    title: "Department of War Suspends CMMC Phase II Requirements",
    url: "https://www.war.gov/News/Releases/Release/Article/4542563/forging-the-arsenal-of-freedom-department-of-war-suspends-cmmc-phase-ii-require/",
    publisher: "U.S. Department of War, news release",
    checked: STATUS_CHECKED,
    note: "Phase 2 (planned for 10 Nov 2026) suspended on 13 Jul 2026; a reform task force was set up to review the program.",
  },
  {
    id: "crowell-phase2",
    title:
      "Department of War Immediately Suspends CMMC Phase II Requirements, Launches 60-Day Reform Review",
    url: "https://www.crowell.com/en/insights/client-alerts/department-of-war-immediately-suspends-cmmc-phase-ii-requirements-launches-60-day-reform-review",
    publisher: "Crowell & Moring",
    checked: STATUS_CHECKED,
    note: "DFARS 252.204-7012 and Phase 1 self-assessment requirements are unaffected.",
  },
  {
    id: "wiley-pause",
    title: "DoD Pauses CMMC 2.0 Implementation: A Big Deal with Little Immediate Impact",
    url: "https://www.wiley.law/alert-DOD-Pauses-CMMC-2-0-Implementation-A-Big-Deal-with-Little-Immediate-Impact",
    publisher: "Wiley Rein",
    checked: STATUS_CHECKED,
    note: "Level 1 and Level 2 self-assessments remain required.",
  },
  {
    id: "igc-task-force",
    title: "CMMC Reform Task Force Updates (September 2026)",
    url: "https://www.insidegovernmentcontracts.com/2026/09/cmmc-reform-task-force-updates-september-2026/",
    publisher: "Covington, Inside Government Contracts",
    checked: STATUS_CHECKED,
    note: "Coverage through mid-October 2026 reported no published task-force report and no new Phase 2 date.",
  },
  {
    id: "cfr-170",
    title: "32 CFR Part 170, Cybersecurity Maturity Model Certification (CMMC) Program",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170",
    publisher: "eCFR",
    checked: STATUS_CHECKED,
  },
  {
    id: "cfr-170-3",
    title: "32 CFR 170.3, Applicability (the four implementation phases in (e))",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-A/section-170.3",
    publisher: "eCFR",
    checked: "2026-11-29",
    note: "Read from the eCFR versioner API at the 2026-11-01 point in time, 29 Nov 2026; one version listed, dated 16 Dec 2024.",
  },
  {
    id: "fr-2025-17359",
    title:
      "DFARS: Assessing Contractor Implementation of Cybersecurity Requirements (DFARS Case 2019-D041), final rule, 90 FR 43560",
    url: "https://www.federalregister.gov/documents/2025/09/10/2025-17359/defense-federal-acquisition-regulation-supplement-assessing-contractor-implementation-of",
    publisher: "Federal Register",
    checked: "2026-11-29",
    note: "Published 10 Sep 2025, effective 10 Nov 2025 (Federal Register API, read 29 Nov 2026); no later CMMC rule was listed there.",
  },
  {
    id: "cfr-170-21",
    title: "32 CFR 170.21, Plan of Action and Milestones requirements",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.21",
    publisher: "eCFR",
    checked: STATUS_CHECKED,
  },
  {
    id: "cfr-170-19",
    title: "32 CFR 170.19, CMMC scoping",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.19",
    publisher: "eCFR",
    checked: "2026-11-26",
    note: "Table 3 to (c)(1), the five Level 2 asset categories (read 25 Nov 2026), table 4 to (c)(2)(i), external service provider scoping, and (c)(2)(ii), the SSP, service description and CRM; read in full from the eCFR versioner API, 26 Nov 2026 (apps/cmmc/docs/SOURCES.md).",
  },
  {
    id: "cfr-170-4",
    title: "32 CFR 170.4, Acronyms and definitions",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-A/section-170.4",
    publisher: "eCFR",
    checked: "2026-11-30",
    note: "Operational Technology, Test Equipment, Specialized Assets and Enduring Exception; read on the eCFR versioner API (2026-11-01 point in time), 30 Nov 2026; text kept in fixtures/cfr170/.",
  },
  {
    id: "far-52-204-21",
    title: "FAR 52.204-21, Basic Safeguarding of Covered Contractor Information Systems",
    url: "https://www.acquisition.gov/far/52.204-21",
    publisher: "Acquisition.gov",
    checked: STATUS_CHECKED,
  },
  {
    id: "cfr-170-15",
    title: "32 CFR 170.15, CMMC Level 1 self-assessment and affirmation requirements",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.15",
    publisher: "eCFR",
    checked: "2026-11-25",
    note: "Level 1 (Self) is assessed annually and entered in SPRS; where an SP 800-171A objective says CUI, read FCI (170.15(c)(1)(i)).",
  },
  {
    id: "cfr-170-23",
    title: "32 CFR 170.23, Application to subcontractors",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-C/section-170.23",
    publisher: "eCFR",
    checked: "2026-11-26",
    note: "Level 1 (Self) for FCI only, at least Level 2 (Self) for CUI, Level 2 (C3PAO) for CUI under a Level 2 (C3PAO) or Level 3 prime; quoted verbatim and hash-pinned in apps/cmmc src/shared/suppliers.ts, read 26 Nov 2026.",
  },
  {
    id: "cfr-170-22",
    title: "32 CFR 170.22, Affirmation",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.22",
    publisher: "eCFR",
    checked: "2026-11-25",
    note: "The affirming official affirms continuing compliance in SPRS after every assessment and annually thereafter.",
  },
  {
    id: "cfr-170-16",
    title: "32 CFR 170.16, CMMC Level 2 self-assessment and affirmation requirements",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.16",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "Level 2 (Self): assessed against NIST SP 800-171A every three years, results in SPRS, affirmed at each assessment and annually; a POA&M closed out within 180 days. Read on the LII copy of the eCFR.",
  },
  {
    id: "cfr-170-17",
    title: "32 CFR 170.17, CMMC Level 2 certification assessment and affirmation requirements",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.17",
    publisher: "eCFR",
    checked: "2026-11-29",
    note: "Paragraph (c)(4), artifact retention and integrity, and (a)(1)(i), what goes into eMASS; read on the eCFR versioner API (2026-11-01 point in time), 29 Nov 2026; text kept in fixtures/cfr170/.",
  },
  {
    id: "fips-180-4",
    title: "FIPS 180-4, Secure Hash Standard (SHS)",
    url: "https://csrc.nist.gov/pubs/fips/180-4/upd1/final",
    publisher: "NIST",
    checked: "2026-11-29",
    note: 'Specifies the SHA family of hash algorithms, SHA-256 among them, used "to detect whether messages have been changed since the digests were generated".',
  },
  {
    id: "cfr-170-14",
    title: "32 CFR 170.14, CMMC model",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.14",
    publisher: "eCFR",
    checked: "2026-11-25",
    note: 'Paragraph (c)(3): "The security requirements in CMMC Level 2 are identical to the requirements in NIST SP 800-171 R2." Read on eCFR 2026-11-25 (apps/cmmc/docs/SOURCES.md).',
  },
  {
    id: "nist-800-171r3-oscal",
    title: "NIST SP 800-171 Rev. 3 catalog in OSCAL (usnistgov/oscal-content)",
    url: "https://github.com/usnistgov/oscal-content/blob/main/nist.gov/SP800-171/rev3/json/NIST_SP800-171_rev3_catalog.json",
    publisher: "NIST",
    checked: "2026-11-28",
    note: "NIST's machine-readable copy of SP 800-171 Rev. 3 (https://csrc.nist.gov/pubs/sp/800/171/r3/final): requirements, withdrawn ones with their incorporated-into and addressed-by links, parameters and determination statements. Catalog version 1.1.0; file hash pinned in test/rev2-vs-rev3.test.mjs.",
  },
  {
    id: "cfr-170-24",
    title: "32 CFR 170.24, CMMC Scoring Methodology",
    url: "https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170/subpart-D/section-170.24",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "A requirement is MET only when all applicable objectives are satisfied by evidence in final form; an objective that is N/A counts as MET. Read on the LII copy of the eCFR.",
  },
  {
    id: "nist-800-171a",
    title:
      "NIST SP 800-171A, Assessing Security Requirements for Controlled Unclassified Information",
    url: "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171A.pdf",
    publisher: "NIST",
    checked: "2026-11-25",
    note: "The assessment objectives Level 1 and Level 2 requirements are checked against.",
  },
  {
    id: "iso-9001-2015",
    title: "ISO 9001:2015, Quality management systems: Requirements",
    url: "https://www.iso.org/standard/62085.html",
    publisher: "ISO",
    checked: "2026-11-26",
    note: "Named for clause numbers and headings only (7.1.5, monitoring and measuring resources; 8.4, control of externally provided processes, products and services); no text of the standard is quoted. apps/cmmc checked the clause headings against the standard's contents page on 26 Nov 2026 (its docs/SOURCES.md).",
  },
  {
    id: "nist-800-88r2",
    title: "NIST SP 800-88 Rev. 2, Guidelines for Media Sanitization",
    url: "https://csrc.nist.gov/pubs/sp/800/88/r2/final",
    publisher: "NIST CSRC",
    checked: "2026-11-30",
    note: "September 2025. Section 4.6 lists what a certificate of sanitization should record; Appendix C is the sample certificate. Saved in apps/cmmc-site/fixtures/sanitization/.",
  },
  {
    id: "nist-800-88r2-faq",
    title: "Frequently Asked Questions for NIST SP 800-88r2",
    url: "https://csrc.nist.gov/files/pubs/sp/800/88/r2/final/docs/sp800-88r2-faq.pdf",
    publisher: "NIST CSRC",
    checked: "2026-11-30",
    note: "16 July 2026. Q6: multi-pass overwriting is unnecessary; Q8: degaussing is a purge technique, not destroy, and can fail on flash.",
  },
  {
    id: "nist-800-88r1",
    title: "NIST SP 800-88 Rev. 1 (withdrawn)",
    url: "https://csrc.nist.gov/pubs/sp/800/88/r1/final",
    publisher: "NIST CSRC",
    checked: "2026-11-30",
    note: "Withdrawn on 26 September 2025 and superseded by Rev. 2.",
  },
  {
    id: "nist-800-171r2",
    title: "NIST SP 800-171 Rev. 2, Protecting CUI in Nonfederal Systems and Organizations",
    url: "https://csrc.nist.gov/pubs/sp/800/171/r2/upd1/final",
    publisher: "NIST",
    checked: STATUS_CHECKED,
  },
  {
    id: "dod-methodology",
    title: "DoD Assessment Methodology for NIST SP 800-171, Version 1.2.1",
    url: "https://www.acq.osd.mil/asda/dpc/cp/cyber/docs/safeguarding/NIST-SP-800-171-Assessment-Methodology-Version-1.2.1-6.24.2020.pdf",
    publisher: "DoD, Defense Pricing and Contracting",
    checked: STATUS_CHECKED,
    note: "Scoring starts at 110 and subtracts 1, 3 or 5 points per requirement not met; the lowest score is -203.",
  },
  {
    id: "nist-cmvp",
    title: "Cryptographic Module Validation Program (CMVP)",
    url: "https://csrc.nist.gov/projects/cryptographic-module-validation-program",
    publisher: "NIST CSRC",
    checked: "2026-11-29",
    note: "FIPS 140-2 modules accepted for protecting CUI through September 21, 2026, then placed on the Historical list; saved in apps/cmmc-site/fixtures/fips/.",
  },
  {
    id: "nist-cmvp-modules",
    title: "CMVP Validated Modules (and the validated modules search)",
    url: "https://csrc.nist.gov/projects/cryptographic-module-validation-program/validated-modules",
    publisher: "NIST CSRC",
    checked: "2026-11-29",
    note: "What Active, Historical and Revoked certificates mean; certificates are issued for cryptographic modules.",
  },
  {
    id: "nist-cmvp-transition",
    title: "FIPS 140-3 Transition Effort",
    url: "https://csrc.nist.gov/projects/fips-140-3-transition-effort",
    publisher: "NIST CSRC",
    checked: "2026-11-29",
    note: "Transition schedule: all FIPS 140-2 certificates placed on the Historical List on September 22, 2026.",
  },
  {
    id: "far-52.246-26",
    title: "FAR 52.246-26, Reporting Nonconforming Items (AUG 2024)",
    url: "https://www.ecfr.gov/current/title-48/section-52.246-26",
    publisher: "eCFR",
    checked: "2026-12-01",
    note: "Counterfeit and suspect counterfeit items, the 60-day notice and GIDEP report, and the flow-down; read on the eCFR versioner API (2026-11-01 point in time), text kept in fixtures/counterfeit/.",
  },
  {
    id: "far-46.317",
    title: "FAR 46.317, Reporting nonconforming items (when 52.246-26 is used)",
    url: "https://www.ecfr.gov/current/title-48/section-46.317",
    publisher: "eCFR",
    checked: "2026-12-01",
    note: "Read on the eCFR versioner API; text kept in fixtures/counterfeit/.",
  },
  {
    id: "dfars-252.246-7008",
    title: "DFARS 252.246-7008, Sources of Electronic Parts (JAN 2023)",
    url: "https://www.ecfr.gov/current/title-48/section-252.246-7008",
    publisher: "eCFR",
    checked: "2026-12-01",
    note: "Read on the eCFR versioner API; text kept in fixtures/counterfeit/.",
  },
  {
    id: "dfars-252.246-7007",
    title:
      "DFARS 252.246-7007, Contractor Counterfeit Electronic Part Detection and Avoidance System (JAN 2023)",
    url: "https://www.ecfr.gov/current/title-48/section-252.246-7007",
    publisher: "eCFR",
    checked: "2026-12-01",
    note: "Read on the eCFR versioner API; text kept in fixtures/counterfeit/.",
  },
  {
    id: "dfars-246.870",
    title:
      "DFARS 246.870-2 and 246.870-3, contractors' counterfeit electronic part detection and avoidance: policy and clauses",
    url: "https://www.ecfr.gov/current/title-48/section-246.870-3",
    publisher: "eCFR",
    checked: "2026-12-01",
    note: "246.870-3(a)(2): 252.246-7007 is not used in small business set-asides. Read on the eCFR versioner API; text kept in fixtures/counterfeit/.",
  },
  {
    id: "dfars-231.205-71",
    title:
      "DFARS 231.205-71, Costs related to counterfeit electronic parts and suspect counterfeit electronic parts",
    url: "https://www.ecfr.gov/current/title-48/section-231.205-71",
    publisher: "eCFR",
    checked: "2026-12-01",
    note: "Read on the eCFR versioner API; text kept in fixtures/counterfeit/.",
  },
  {
    id: "iaqg-9100-key-changes",
    title: "IAQG, IA9100 Key Change Summary (November 2023)",
    url: "https://iaqg.org/wp-content/uploads/2019/10/IA9100-Key-Changes-Clause-View.pdf",
    publisher: "IAQG",
    checked: "2026-11-29",
    note: "Source of the AS9100D sub-clause numbers and headings (8.1.4, prevention of counterfeit parts) used here; apps/cmmc docs/SOURCES.md ('AS9100D') holds the file hash. No text of AS9100D is quoted.",
  },
  {
    id: "dfars-7012",
    title:
      "DFARS 252.204-7012, Safeguarding Covered Defense Information and Cyber Incident Reporting",
    url: "https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.",
    publisher: "Acquisition.gov",
    checked: STATUS_CHECKED,
  },
  {
    id: "cfr-2002-4",
    title: "32 CFR 2002.4, Definitions (Controlled Unclassified Information)",
    url: "https://www.ecfr.gov/current/title-32/subtitle-B/chapter-XX/part-2002/subpart-A/section-2002.4",
    publisher: "eCFR",
    checked: "2026-11-28",
    note: "CUI, CUI Basic and CUI Specified; read on the eCFR versioner API, 28 Nov 2026; text kept in fixtures/cui/.",
  },
  {
    id: "cfr-2002-14",
    title: "32 CFR 2002.14, Safeguarding (Controlled Unclassified Information)",
    url: "https://www.ecfr.gov/current/title-32/subtitle-B/chapter-XX/part-2002/subpart-B/section-2002.14",
    publisher: "eCFR",
    checked: "2026-12-01",
    note: "Reasonable precautions, shipping and mailing CUI, and NIST SP 800-171 for non-Federal systems; read on the eCFR versioner API, 1 Dec 2026; text kept in fixtures/cui-email/.",
  },
  {
    id: "cfr-2002-20",
    title: "32 CFR 2002.20, Marking (Controlled Unclassified Information)",
    url: "https://www.ecfr.gov/current/title-32/subtitle-B/chapter-XX/part-2002/subpart-B/section-2002.20",
    publisher: "eCFR",
    checked: "2026-11-28",
    note: "Banner, designation indicator, unmarked CUI, packages and transmittal documents; read 28 Nov 2026; text kept in fixtures/cui/.",
  },
  {
    id: "cui-registry",
    title: "CUI Registry: category list",
    url: "https://www.archives.gov/cui/registry/category-list",
    publisher: "National Archives (NARA), CUI Executive Agent",
    checked: "2026-11-28",
    note: "The categories and their markings, Basic or Specified.",
  },
  {
    id: "dfars-7008",
    title:
      "DFARS 252.204-7008, Compliance With Safeguarding Covered Defense Information Controls (OCT 2016)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7008",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "Read on the eCFR versioner API, 27 Nov 2026; text kept in fixtures/dfars/.",
  },
  {
    id: "dfars-7019",
    title: "DFARS 252.204-7019, Notice of NIST SP 800-171 DoD Assessment Requirements (NOV 2023)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7019",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "A current assessment is not more than 3 years old unless the solicitation says less; read 27 Nov 2026.",
  },
  {
    id: "dfars-7020",
    title: "DFARS 252.204-7020, NIST SP 800-171 DoD Assessment Requirements (NOV 2023)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7020",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "Basic, Medium and High Assessments; 14 business days to rebut; read 27 Nov 2026.",
  },
  {
    id: "dfars-7021",
    title:
      "DFARS 252.204-7021, Contractor Compliance With the Cybersecurity Maturity Model Certification Level Requirements (NOV 2025)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7021",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "Current status: 1 year (Final Level 1), 3 years (Final Level 2), 180 days (Conditional); read 27 Nov 2026.",
  },
  {
    id: "dfars-7024",
    title:
      "DFARS 252.204-7024, Notice on the Use of the Supplier Performance Risk System (MAR 2023)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7024",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "SPRS item, price and supplier risk ratings in evaluation; read 27 Nov 2026.",
  },
  {
    id: "dfars-7025",
    title:
      "DFARS 252.204-7025, Notice of Cybersecurity Maturity Model Certification Level Requirements (NOV 2025)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7025",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "The level is required before award, with CMMC UIDs in the proposal; read 27 Nov 2026.",
  },
  {
    id: "dfars-204-7304",
    title: "DFARS 204.7304, Solicitation provisions and contract clauses (7008, 7012, 7019, 7020)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-A/part-204/subpart-204.73/section-204.7304",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "All solicitations and contracts except COTS-only buys; read 27 Nov 2026.",
  },
  {
    id: "dfars-204-7504",
    title: "DFARS 204.7504, Solicitation provision and contract clause (7021, 7025)",
    url: "https://www.ecfr.gov/current/title-48/chapter-2/subchapter-A/part-204/subpart-204.75/section-204.7504",
    publisher: "eCFR",
    checked: "2026-11-27",
    note: "7021 where a level is set until 9 Nov 2028; where FCI or CUI is processed from 10 Nov 2028; read 27 Nov 2026.",
  },
  {
    id: "venable-size",
    title: "The Cybersecurity Maturity Model Certification Is Here",
    url: "https://www.venable.com/insights/publications/2025/09/the-cybersecurity-maturity-model-certification-is",
    publisher: "Venable",
    checked: STATUS_CHECKED,
    note: "DoD estimates 337,968 affected contractors, 229,818 of them small entities.",
  },
  {
    id: "preveil-costs",
    title: "Making CMMC Compliance Affordable for SMBs",
    url: "https://www.preveil.com/blog/making-cmmc-compliance-affordable-for-smbs",
    publisher: "PreVeil",
    checked: STATUS_CHECKED,
    note: "Policy and documentation development, including writing the SSP and POA&M: $3,000-$25,000 (in-house IT time and outside providers).",
  },
  {
    id: "secureframe-consultant",
    title: "CMMC Consultants: When You Need One & How to Choose",
    url: "https://secureframe.com/hub/cmmc/consultant",
    publisher: "Secureframe",
    checked: STATUS_CHECKED,
    note: "Consultant costs for small and mid-sized contractors roughly $3,500-$20,000.",
  },
  {
    id: "futurefeed-pricing",
    title: "FutureFeed pricing",
    url: "https://futurefeed.co/pricing",
    publisher: "FutureFeed",
    checked: "2026-11-28",
    note: "Innovator (25 or fewer FTEs) $99/mo billed annually, $198/mo billed monthly; Standard (26-999 FTEs) $399/mo billed annually; CMMC Level 1 included; Level 2 add-on $1,008/yr; unlimited users.",
  },
  {
    id: "preveil-pass",
    title: "PreVeil Pass",
    url: "https://www.preveil.com/preveil-pass/",
    publisher: "PreVeil",
    checked: "2026-11-28",
    note: "$450/mo for 3 users on a 12-month prepaid contract; includes encrypted email and file sharing for CUI.",
  },
  {
    id: "cuicktrac-pricing",
    title: "Cuick Trac pricing",
    url: "https://cuicktrac.com/pricing/",
    publisher: "Cuick Trac",
    checked: "2026-11-28",
    note: "No published price: quoted by users, applications, support and environment complexity; a managed enclave on GCC High and Azure Government.",
  },
  {
    id: "project-spectrum",
    title: "Project Spectrum",
    url: "https://www.projectspectrum.io/",
    publisher: "Project Spectrum",
    checked: "2026-11-28",
    note: "No published price (tailored packages); a cyber self-assessment against NIST SP 800-171 and CMMC Levels 1 and 2, training and advisory services.",
  },
  {
    id: "sprs-nist-qeg",
    title: "SPRS NIST SP 800-171 Quick Entry Guide, Version 4.0 (May 2024)",
    url: "https://www.sprs.csd.disa.mil/pdf/NISTSP800-171QuickEntryGuide.pdf",
    publisher: "DoD SPRS (NSLC Portsmouth)",
    checked: "2026-11-28",
    note: "How a vendor enters a Basic Assessment in SPRS's Cyber Reports module; read 28 Nov 2026.",
  },
  {
    id: "sprs-cmmc-l1-qeg",
    title: "SPRS CMMC Level 1 Self-Assessment Quick Entry Guide, Version 4.0 (Dec 2024)",
    url: "https://www.sprs.csd.disa.mil/pdf/CMMCQuickEntryGuide.pdf",
    publisher: "DoD SPRS (NSLC Portsmouth)",
    checked: "2026-11-28",
    note: "Entering and affirming a Level 1 self-assessment; a Final Level 1 expires after 1 year.",
  },
  {
    id: "sprs-cmmc-l2-qeg",
    title: "SPRS CMMC Level 2 Self-Assessment Quick Entry Guide, Version 4.0 (Feb 2025)",
    url: "https://www.sprs.csd.disa.mil/pdf/CMMCL2SelfQuickEntryGuide.pdf",
    publisher: "DoD SPRS (NSLC Portsmouth)",
    checked: "2026-11-28",
    note: "Only scores of 88 to 109 (Conditional) or 110 (Final) can be affirmed.",
  },
  {
    id: "sprs-access-piee",
    title: "SPRS Vendor Access, New User with a PIEE account, Version 4.1 (Jul 2025)",
    url: "https://www.sprs.csd.disa.mil/pdf/SPRS_Access_NewUser_withPIEE_Vendor.pdf",
    publisher: "DoD SPRS (NSLC Portsmouth)",
    checked: "2026-11-28",
  },
  {
    id: "sprs-access-new",
    title: "SPRS Vendor Access, New User without a PIEE account, Version 4.1 (Jul 2025)",
    url: "https://www.sprs.csd.disa.mil/pdf/SPRS_Access_NewUser_withoutPIEE_Vendor.pdf",
    publisher: "DoD SPRS (NSLC Portsmouth)",
    checked: "2026-11-28",
  },
  {
    id: "sprs-ao-tutorial",
    title: "SPRS Affirming Official (AO) for CMMC Tutorial, transcript",
    url: "https://www.sprs.csd.disa.mil/pdf/training/AffirmingOfficialTutorialforCMMC-Transcript.pdf",
    publisher: "DoD SPRS (NSLC Portsmouth)",
    checked: "2026-11-28",
  },
  {
    id: "itar-120",
    title:
      "22 CFR Part 120, ITAR: Purpose and Definitions (120.33, 120.50, 120.54, 120.56, 120.62, 120.63)",
    url: "https://www.ecfr.gov/current/title-22/chapter-I/subchapter-M/part-120",
    publisher: "eCFR",
    checked: "2026-11-29",
    note: "Technical data, export, activities that are not exports, release, U.S. person and foreign person; read on the eCFR versioner API (2026-11-01 point in time), 29 Nov 2026; text kept in fixtures/itar/.",
  },
  {
    id: "itar-122-1",
    title: "22 CFR 122.1, Registration: requirements, exemptions, and purpose (ITAR)",
    url: "https://www.ecfr.gov/current/title-22/chapter-I/subchapter-M/part-122/section-122.1",
    publisher: "eCFR",
    checked: "2026-11-29",
    note: "Read on the eCFR versioner API, 29 Nov 2026; text kept in fixtures/itar/.",
  },
  {
    id: "ear-734",
    title: "15 CFR 734.13 and 734.18, Export; activities that are not exports (EAR)",
    url: "https://www.ecfr.gov/current/title-15/subtitle-B/chapter-VII/subchapter-C/part-734",
    publisher: "eCFR",
    checked: "2026-11-29",
    note: "Deemed exports and the encryption carve-out; read on the eCFR versioner API, 29 Nov 2026; text kept in fixtures/itar/.",
  },
  {
    id: "cui-registry-expt",
    title: "CUI Registry, CUI Category: Export Controlled",
    url: "https://www.archives.gov/cui/registry/category-detail/export-control",
    publisher: "National Archives (NARA), CUI Executive Agent",
    checked: "2026-11-29",
    note: "Category description and banner markings (CUI//SP-EXPT); page text kept in fixtures/itar/.",
  },
  {
    id: "ms-logon-message",
    title:
      "Interactive logon: Message text for users attempting to log on (Windows security policy setting)",
    url: "https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/interactive-logon-message-text-for-users-attempting-to-log-on",
    publisher: "Microsoft Learn",
    checked: "2026-12-01",
    note: "The message title and text settings, their Group Policy location, defaults and the legal/HR approval advice; page text kept in fixtures/banner/.",
  },
  {
    id: "openbsd-sshd-config",
    title: "sshd_config(5), OpenSSH daemon configuration file",
    url: "https://man.openbsd.org/sshd_config",
    publisher: "OpenBSD manual pages",
    checked: "2026-12-01",
    note: "The Banner keyword; entry text kept in fixtures/banner/.",
  },
  {
    id: "nist-mscp-banner",
    title:
      "macOS Security Compliance Project: policy banner rules (os_policy_banner_loginwindow_enforce, os_policy_banner_ssh_enforce)",
    url: "https://github.com/usnistgov/macos_security/tree/main/rules/os",
    publisher: "NIST, with Apple and contributors (CC BY 4.0)",
    checked: "2026-12-02",
    note: "Rule files read at commit cc1cc8c8 and kept in fixtures/banner/; both rules map to CMMC AC.L2-3.1.9.",
  },
];

/** @param {string} id */
export function source(id) {
  const s = SOURCES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown source id: ${id}`);
  return s;
}

/** Wording shown next to the early-access form; stored with each signup (consent_text_version). */
export const CONSENT_VERSION = "2026-11-24";
export const CONSENT_TEXT =
  "Email me about early access to the Shop Compliance Workspace. I will get one email to confirm my address; nothing more is sent unless I confirm. I can leave the list at any time.";
