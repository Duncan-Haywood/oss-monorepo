// The facts behind /jobboss-alternative. Every statement about JobBOSS² is read from ECI's own public
// pages for it, with the page and the date it was read, so a later run can re-check each row before
// changing it (portfolio/monetization/bets.md: "re-check a price on the vendor's page before pricing
// against it"). Nothing here is from a demo, a review site's guess or a customer story. The /compare
// page's "about $3,000 a year" for JobBOSS² is a third-party listing (SoftwareConnect); this page
// quotes only ECI, which publishes no price.
// The Job Shop Quote side says only what the hosted app does today; switched-off parts follow LAUNCH.

export const JB_READ = "2026-12-01";

export interface JbSource {
  label: string;
  url: string;
}

const BASE = "https://www.ecisolutions.com/products/jobboss2/";

export const JB_SOURCES = {
  home: { label: "ECI's JobBOSS² page", url: BASE },
  pricing: { label: "its pricing page", url: `${BASE}job-shop-software-pricing/` },
  quotes: { label: "its estimating and quoting page", url: `${BASE}features/quotes/` },
  integrations: { label: "its integrations page", url: `${BASE}features/integrations/` },
  implementation: {
    label: "its implementation page",
    url: `${BASE}implementation-and-services/`,
  },
} as const satisfies Record<string, JbSource>;

/** Integrations named on JobBOSS²'s integrations page, as written there on JB_READ. */
export const JB_INTEGRATIONS: readonly string[] = [
  "ECI MES",
  "Payments and Commerce Suite",
  "KnowledgeSync",
  "uniPoint QMS",
  "QuickBooks",
  "Paperless Parts",
  "CADLink",
];

/** One row of the side-by-side table: what ECI publishes about JobBOSS², and what Job Shop Quote does. */
export interface JbRow {
  topic: string;
  jobboss: string;
  source: keyof typeof JB_SOURCES;
  /** Job Shop Quote's side; a function so switched-off parts can follow the launch state. */
  ours: (s: { aiReading: boolean; paidPlans: boolean; from: string; freeRfqs: number }) => string;
}

export const JB_ROWS: readonly JbRow[] = [
  {
    topic: "What it is",
    jobboss:
      "A job-shop ERP that “connects quoting through accounting”: quoting, production scheduling, inventory and purchasing, shop-floor and quality management, and job costing with its own accounting or a QuickBooks link.",
    source: "home",
    ours: () =>
      "Quoting software that carries a won quote onto the floor: a work order number, a job traveler with operations signed off, the shop's load and quoted lead times, a packing slip and certificate of conformance, and an AS9102 Form 3 draft. No inventory, purchasing, scheduling board or accounting.",
  },
  {
    topic: "Price",
    jobboss:
      "No price published. The pricing page says pricing “is tailored to the specific scale of your manufacturing operations and the depth of functionality required” and asks you to request pricing.",
    source: "pricing",
    ours: ({ paidPlans, from, freeRfqs }) =>
      `Published: free for up to ${freeRfqs} RFQs a month with no card; paid plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted.`,
  },
  {
    topic: "Getting started",
    jobboss:
      "Five implementation phases with a project manager and an ERP consultant: kick-off, data entry and conversions, quoting and orders, purchasing and inventory, then shop-floor data collection. ECI writes that “ERP implementations should not be taken lightly” and that the timeline depends on many variables.",
    source: "implementation",
    ours: () =>
      "Sign up, then load your machines, rates, materials and markups from a spreadsheet (or start from a sample rate card) and quote. No consultant and no data conversion project.",
  },
  {
    topic: "Estimating",
    jobboss:
      "Pre-set burden and labor rates, quantity breaks, set-up and run times, outside services and sales commission; markup or profit percentages; quotes become orders and work orders; win rates.",
    source: "quotes",
    ours: () =>
      "The same building blocks from your rate card (machine and labor rates, set-up and cycle times, quantity breaks, outside services, material, minimums, markups), every price shown line by line. Follow-up reminders and a win/loss page.",
  },
  {
    topic: "Reading the RFQ",
    jobboss:
      "ECI Ally, the AI built into JobBOSS², can draft a quote and a customer reply from an emailed RFQ; you review its proposed changes.",
    source: "home",
    ours: ({ aiReading }) =>
      aiReading
        ? "AI reads the RFQ email and drawings; every value is shown beside the line it came from, and prices come from your rate card, never from the model."
        : "AI reading is not switched on yet. Fixed rules read labelled lines and parts tables, each value shown with the line it came from; you enter the rest. Measures STEP, IGES and STL solids and DXF flat patterns.",
  },
  {
    topic: "Connections",
    jobboss: `${JB_INTEGRATIONS.length} named on the page: ${JB_INTEGRATIONS.slice(0, -1).join(", ")} and ${JB_INTEGRATIONS[JB_INTEGRATIONS.length - 1]}.`,
    source: "integrations",
    ours: () =>
      "QuickBooks: a won quote as an Online import CSV or a Desktop IIF file today; a direct QuickBooks Online connection is built and switches on once Intuit approves it. No ERP connection.",
  },
];
