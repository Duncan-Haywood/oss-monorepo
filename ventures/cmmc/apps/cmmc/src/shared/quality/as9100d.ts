// AS9100D (EN 9100:2018) aerospace additions: the numbered sub-clauses the aerospace standard adds
// to ISO 9001:2015 that have no ISO counterpart, each with this app's own reminder of what an
// aerospace machine shop usually keeps for it. Shown on the ISO 9001 tab under its own readiness
// figure, so a shop that does not build aerospace parts sees no change in its ISO 9001 numbers.
//
// What this is and is not (docs/SOURCES.md, "AS9100D"):
// - The requirement text of AS9100D (SAE) and EN 9100:2018 (CEN/ASD-STAN) is copyrighted and is NOT
//   reproduced. Only clause numbers and short headings appear; every `prompt` is this app's wording.
// - Where each number comes from, read 2026-11-29 (files hashed in docs/SOURCES.md):
//   * 8.1.1 to 8.1.4 and their headings: IAQG, "IA9100 Key Change Summary", November 2023, the
//     clause-by-clause comparison against 9100:2016 (it prints "Operation risk management" for 8.1.1;
//     IAQG's own clarification table says "operational risk management", which is used here).
//   * 8.5.1.3 and its heading: the same summary ("8.5.1.3 Production Process Verification").
//   * 8.4.1.1, 8.5.1.1 and 8.5.1.2: IAQG, "9100:2016-Series Clarifications", February 2024, which
//     answers questions filed under each number (8.5.1.2 called "Special Processes clause 8.5.1.2",
//     8.5.1.1 about "production equipment"); it prints no heading, so those titles are ours.
//   * The five aerospace terms (counterfeit part, critical items, key characteristic, product safety,
//     special requirements): clause 3 of the publisher-licensed preview of SIST EN 9100:2018 on
//     standards.iteh.ai, which stops at 4.4.2, before clause 8.
// - `headingChecked` is false where no source in hand prints the heading itself; those rows carry a
//   plain description in place of a heading. None of this was checked against a full copy of the
//   standard, so `AS9100D_VERIFICATION.checkedAgainstCopy` is false and the page says so.
// - AS9100D also adds requirements inside ISO 9001 clauses (on-time delivery in 9.1.2, foreign object
//   prevention in 8.5.4 and others, printed in bold italic in the standard). Those are not separate
//   rows here: the shop reads them in its own copy under the ISO clause.
import type { Iso9001Section, QualityClause } from "./iso9001";

export interface AerospaceClause extends QualityClause {
  /** True where a source in hand prints this heading; false where `title` is our description. */
  headingChecked: boolean;
  /** Which source gave the number (and the heading, where `headingChecked`). */
  source: "iaqg-key-changes-2023" | "iaqg-clarifications-2024";
  /** Other tabs in this app where the records usually already live. */
  seeAlso: readonly string[];
}

type Row = [
  number: string,
  title: string,
  headingChecked: boolean,
  source: AerospaceClause["source"],
  prompt: string,
  seeAlso?: string[],
];

const ROWS: Row[] = [
  [
    "8.1.1",
    "Operational risk management",
    true,
    "iaqg-key-changes-2023",
    "A risk register for delivery and product risks: each risk with an owner, how likelihood and consequence are judged, the mitigation, who accepted what is left, and a follow-up date. Special requirements and critical items found at contract review go in it.",
  ],
  [
    "8.1.2",
    "Configuration management",
    true,
    "iaqg-key-changes-2023",
    "How part numbers, drawing and model revisions are identified, how a change is approved (and by the customer where the contract says so), and a record that ties what was built to the revision that was ordered.",
    ["Documents"],
  ],
  [
    "8.1.3",
    "Product safety",
    true,
    "iaqg-key-changes-2023",
    "How safety-related characteristics are spotted on prints and travelers, who has been told why they matter (training records), and how a safety event or escape is reported to the customer.",
    ["People"],
  ],
  [
    "8.1.4",
    "Prevention of counterfeit parts",
    true,
    "iaqg-key-changes-2023",
    "A counterfeit-parts procedure: training, buying from the original manufacturer or authorised distributors, traceability back to the maker, checks or tests on receipt, watching for obsolete parts, quarantine of a suspect part and reporting it (for electronic parts under DFARS, also the 252.246-7007 and -7008 flow-downs).",
    ["Suppliers"],
  ],
  [
    "8.4.1.1",
    "External providers: approved list, approval scope and periodic performance review",
    false,
    "iaqg-clarifications-2024",
    "An approved supplier list with each supplier's status (approved, conditional, disapproved) and what it is approved for, a periodic review of each one's quality and on-time delivery, what happens when one falls short, and the customer-designated sources the shop must use.",
    ["Suppliers"],
  ],
  [
    "8.5.1.1",
    "Production equipment, tools and software programs",
    false,
    "iaqg-clarifications-2024",
    "Proof that machines, jigs, fixtures and CNC or CMM programs that shape or accept the part were proven out before first use, are kept under revision control, and are stored and checked periodically.",
    ["Gauges", "Documents"],
  ],
  [
    "8.5.1.2",
    "Special processes: validation and control",
    false,
    "iaqg-clarifications-2024",
    "For heat treat, plating, welding, NDT and similar: the process qualification, qualified operators and equipment, the records of each run, and for outsourced work the supplier's approval (Nadcap, customer approval or the shop's own audit).",
    ["Suppliers", "People"],
  ],
  [
    "8.5.1.3",
    "Production process verification",
    true,
    "iaqg-key-changes-2023",
    "A first article inspection report for each new part or revision (the AS9102 forms are the common format), and the rule for when it is redone: a new machine, location or process, a tooling move, or a long gap in production.",
    ["Documents"],
  ],
];

const sectionOf = (n: string) => n.split(".")[0] as Iso9001Section;

export const AS9100D_ADDITIONS: readonly AerospaceClause[] = ROWS.map(
  ([number, title, headingChecked, source, prompt, seeAlso]) => ({
    id: `as9100d-${number}`,
    number,
    section: sectionOf(number),
    title,
    prompt,
    relatedControls: [],
    headingChecked,
    source,
    seeAlso: seeAlso ?? [],
  }),
);

const BY_ID = new Map(AS9100D_ADDITIONS.map((c) => [c.id, c]));
export const aerospaceClauseById = (id: string) => BY_ID.get(id);

/** The five aerospace terms in EN 9100:2018 clause 3, by number, as listed in the licensed preview. */
export const AS9100D_TERMS = [
  ["3.1", "Counterfeit part"],
  ["3.2", "Critical items"],
  ["3.3", "Key characteristic"],
  ["3.4", "Product safety"],
  ["3.5", "Special requirements"],
] as const;

export const AS9100D_VERIFICATION = {
  standard: "AS9100D / EN 9100:2018 aerospace additions",
  checkedAgainstCopy: false,
  checkedOn: "2026-11-29",
  note: "The aerospace sub-clauses AS9100D adds with no ISO 9001 counterpart. Numbers come from IAQG's published key-change summary (2023) and 9100:2016-series clarification table (2024); they were not checked against a full copy of AS9100D or EN 9100. Headings marked as our description are not the standard's. Requirement text is not reproduced (SAE and CEN copyright), and AS9100D's additions inside the ISO clauses are not listed separately: read them in your own copy. Prompts are this app's wording, not the standard's.",
} as const;
