// The facts behind /proshop-alternative. Every statement about ProShop is read from ProShop's own public
// pages, with the page and the date it was read, so a later run can re-check each row before changing it
// (portfolio/monetization/bets.md: "re-check a price on the vendor's page before pricing against it").
// Nothing here is from a demo, a review site's guess or a customer story. The /compare page's "$650 to
// $715 a month, as listed" for ProShop is a third-party listing (G2); this page quotes only ProShop,
// which publishes no price.
// The Job Shop Quote side says only what the hosted app does today; switched-off parts follow LAUNCH.

export const PS_READ = "2026-12-01";

export interface PsSource {
  label: string;
  url: string;
}

const BASE = "https://proshoperp.com/";

export const PS_SOURCES = {
  home: { label: "ProShop's home page", url: BASE },
  erp: { label: "its ERP page", url: `${BASE}product/erp/` },
  pricing: { label: "its pricing page", url: `${BASE}pricing/` },
  quotes: { label: "its estimating and quoting page", url: `${BASE}product/estimating-quoting/` },
  integrations: { label: "its integrations page", url: `${BASE}product/integrations/` },
  implementation: {
    label: "its implementation page",
    url: `${BASE}solutions/proshop-implementation/`,
  },
  cmmc: { label: "its CMMC and cybersecurity page", url: `${BASE}product/cmmc-cybersecurity/` },
} as const satisfies Record<string, PsSource>;

/** Integrations named on ProShop's integrations page, as written there on PS_READ. */
export const PS_INTEGRATIONS: readonly string[] = [
  "Sage 50",
  "Paperless Parts",
  "Datanomix",
  "Mastercam",
  "Net-Inspect",
  "QuickBooks",
  "HIGHQA",
  "GroundControl",
];

/** One row of the side-by-side table: what ProShop publishes about itself, and what Job Shop Quote does. */
export interface PsRow {
  topic: string;
  proshop: string;
  source: keyof typeof PS_SOURCES;
  /** Job Shop Quote's side; a function so switched-off parts can follow the launch state. */
  ours: (s: { aiReading: boolean; paidPlans: boolean; from: string; freeRfqs: number }) => string;
}

export const PS_ROWS: readonly PsRow[] = [
  {
    topic: "What it is",
    proshop:
      "A manufacturing ERP with a built-in quality system and shop-floor execution: “from quoting to shipping”, job tracking, quality, inventory, tooling and more in one paperless system, for AS9100, ISO 13485 and ITAR work.",
    source: "erp",
    ours: () =>
      "Quoting software that carries a won quote onto the floor: a work order number, a job traveler with operations signed off, the shop's load and quoted lead times, a packing slip and certificate of conformance, and an AS9102 Form 3 draft. No inventory, purchasing, scheduling board, tooling or calibration records.",
  },
  {
    topic: "Price",
    proshop:
      "No price published. The pricing page says pricing “is customized to match the unique needs of your shop”, is based on users, with a standard or a Government option, and asks you to fill out a form for a proposal.",
    source: "pricing",
    ours: ({ paidPlans, from, freeRfqs }) =>
      `Published: free for up to ${freeRfqs} RFQs a month with no card; paid plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted, not by users.`,
  },
  {
    topic: "Getting started",
    proshop:
      "An implementation of 16 to 18 weeks: discovery, workflow design, configuration, role-based training, two weeks of soft launch and two weeks of hypercare, with a project manager. Asked whether ProShop has a learning curve, the page answers “Yes.”",
    source: "implementation",
    ours: () =>
      "Sign up, then load your machines, rates, materials and markups from a spreadsheet (or start from a sample rate card) and quote. No implementation project.",
  },
  {
    topic: "Estimating",
    proshop:
      "Templates pre-loaded with the shop's labor, material and vendor costs; profit guards and quantity breaks, with estimates under the target margin flagged; an awarded quote becomes a customer purchase order and work orders carrying BOMs, raw stock and QC requirements.",
    source: "quotes",
    ours: () =>
      "Your rate card's machine and labor rates, set-up and cycle times, quantity breaks, outside services, material, minimums and markups, every price shown line by line. A won quote gets a work order number and a traveler. Follow-up reminders and a win/loss page.",
  },
  {
    topic: "AI",
    proshop:
      "Chip, its AI, “remembers what every job actually costs”, keeps setup notes and routing decisions from past runs, and flags problems before they reach the floor; the page says your data never leaves your environment.",
    source: "home",
    ours: ({ aiReading }) =>
      aiReading
        ? "AI reads the RFQ email and drawings; every value is shown beside the line it came from, and prices come from your rate card, never from the model."
        : "AI reading is not switched on yet. Fixed rules read labelled lines and parts tables, each value shown with the line it came from; you enter the rest. Measures STEP, IGES and STL solids and DXF flat patterns.",
  },
  {
    topic: "CUI and ITAR drawings",
    proshop:
      "Deployed in what it calls a FedRAMP Moderate equivalent cloud on FedCloud and AWS GovCloud; the page says shops can offload about 41 of the 110 NIST 800-171 controls, and it has SAFE+ CUI file management.",
    source: "cmmc",
    ours: () =>
      "Not for CUI or export-controlled drawings. Quote your commercial work in it and keep controlled drawings where they are.",
  },
  {
    topic: "Connections",
    proshop: `${PS_INTEGRATIONS.length} named on the page: ${PS_INTEGRATIONS.slice(0, -1).join(", ")} and ${PS_INTEGRATIONS[PS_INTEGRATIONS.length - 1]}.`,
    source: "integrations",
    ours: () =>
      "QuickBooks: a won quote as an Online import CSV or a Desktop IIF file today; a direct QuickBooks Online connection is built and switches on once Intuit approves it. No ERP connection.",
  },
];
