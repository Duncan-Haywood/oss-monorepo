// The facts behind /paperless-parts-alternative. Every statement about Paperless Parts is read from
// its own public pages, with the page and the date it was read, so a later run can re-check each row
// before changing it (portfolio/monetization/bets.md: "re-check a price on the vendor's page before
// pricing against it"). Nothing here is from a demo, a review site's guess or a customer story.
// The Job Shop Quote side says only what the hosted app does today; switched-off parts follow LAUNCH.

export const PP_READ = "2026-12-01";

export interface PpSource {
  label: string;
  url: string;
}

export const PP_SOURCES = {
  home: { label: "paperlessparts.com", url: "https://www.paperlessparts.com/" },
  pricing: { label: "its pricing page", url: "https://www.paperlessparts.com/pricing/" },
  security: { label: "its security page", url: "https://www.paperlessparts.com/security/" },
  integrations: {
    label: "its integrations page",
    url: "https://www.paperlessparts.com/integrations/",
  },
} as const satisfies Record<string, PpSource>;

/** ERPs on Paperless Parts' integrations page, as written there on PP_READ. */
export const PP_ERPS: readonly string[] = [
  "E2 Shop",
  "JobBOSS",
  "JobBOSS²",
  "M1",
  "Epicor",
  "Fulcrum",
  "Genius ERP",
  "Global Shop Solutions",
  "Infor SyteLine",
  "Infor VISUAL",
  "Made2Manage",
  "MIE Trak Pro",
  "Plex",
  "ProShop",
  "StartProto",
];

/** One row of the side-by-side table: what Paperless Parts publishes, and what Job Shop Quote does. */
export interface PpRow {
  topic: string;
  paperless: string;
  source: keyof typeof PP_SOURCES;
  /** Job Shop Quote's side; a function so switched-off parts can follow the launch state. */
  ours: (s: { aiReading: boolean; paidPlans: boolean; from: string; freeRfqs: number }) => string;
}

export const PP_ROWS: readonly PpRow[] = [
  {
    topic: "Price",
    paperless:
      "No price published. The pricing page says its tiers “are designed to meet the unique needs of any sized business” and gives a phone number, an email and a contact form.",
    source: "pricing",
    ours: ({ paidPlans, from, freeRfqs }) =>
      `Published: free for up to ${freeRfqs} RFQs a month with no card; paid plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted.`,
  },
  {
    topic: "Processes",
    paperless:
      "Automated part file analysis for sheet metal, CNC machining, Swiss screw machining and additive manufacturing quotes.",
    source: "home",
    ours: () =>
      "Prices any process you put on your rate card. Measures STEP and IGES solids (blank size, holes), STL size and volume, and DXF flat patterns (cut length, pierces, bends, parts per sheet).",
  },
  {
    topic: "ERP connections",
    paperless: `${PP_ERPS.length} ERPs listed, among them ${PP_ERPS.slice(0, 4).join(", ")} and ${PP_ERPS[PP_ERPS.length - 1]}, plus HubSpot, Salesforce, QuickBooks, Power BI and Trello.`,
    source: "integrations",
    ours: () =>
      "No ERP connection. QuickBooks: a won quote as an Online import CSV or a Desktop IIF file today; a direct QuickBooks Online connection is built and switches on once Intuit approves it.",
  },
  {
    topic: "CUI and ITAR drawings",
    paperless:
      "Its security page lists ITAR registration, says it is “CMMC Level 2 Assessment-Ready” and hosted on AWS US GovCloud, and that customers pursuing CMMC Level 2 can use it to quote Controlled Unclassified Information.",
    source: "security",
    ours: () =>
      "Not for CUI or export-controlled drawings. Quote your commercial work in it and keep controlled drawings where they are.",
  },
  {
    topic: "Reading the RFQ",
    paperless:
      "Describes a \u201ccentralized, searchable platform\u201d for quoting information and automated analysis of part files.",
    source: "home",
    ours: ({ aiReading }) =>
      aiReading
        ? "AI reads the RFQ email and drawings; every value is shown beside the line it came from for the estimator to check."
        : "AI reading is not switched on yet. Fixed rules read labelled lines and parts tables, each value shown with the line it came from; you enter the rest.",
  },
];
