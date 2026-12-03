// The facts behind /quotedpart-alternative. Every statement about QuotedPart is read from QuotedPart's
// own public pages, with the page and the date it was read, so a later run can re-check each row before
// changing it (portfolio/monetization/bets.md: "re-check a price on the vendor's page before pricing
// against it"). Nothing here is from a demo, a review site or a customer story.
//
// Read on QP_READ: the home page lists "$399 / month per shop, or $199 if you subscribe by December 31,
// kept for as long as you stay". The /compare row and bets.md had $199 from a third-party listing
// (Toolradar, read 2026-11-24); both now cite QuotedPart's own page.
//
// QuotedPart sells the same thing Job Shop Quote does (quoting for machine and sheet metal shops), so this
// page is a closer call than the ERP pages. It says plainly where QuotedPart is ahead today: ERP
// connections, an ITAR vault, unlimited users and quotes at one price. The Job Shop Quote side says only
// what the hosted app does today; switched-off parts follow LAUNCH.

export const QP_READ = "2026-12-03";

export interface QpSource {
  label: string;
  url: string;
}

const BASE = "https://quotedpart.com/";

export const QP_SOURCES = {
  home: { label: "QuotedPart's home page", url: BASE },
  integrations: { label: "its ERP integrations page", url: `${BASE}erp-integrations` },
  security: { label: "its security page", url: `${BASE}security` },
} as const satisfies Record<string, QpSource>;

/** Systems named on QuotedPart's ERP integrations page, as written there on QP_READ. */
export const QP_INTEGRATIONS: readonly string[] = [
  "QuickBooks Online",
  "QuickBooks Desktop",
  "JobBOSS²",
  "JobBOSS² on-premise (E2 Shop System)",
  "JobBOSS Classic",
  "ProShop",
  "Plex",
  "Fulcrum",
  "Epicor Kinetic",
  "Odoo",
  "MRPeasy",
  "Business Central",
];

/** QuotedPart's listed price per shop per month on QP_READ, and the early price it offers until year end. */
export const QP_PRICE = { list: 399, early: 199, earlyUntil: "December 31" } as const;

/** One row of the side-by-side table: what QuotedPart publishes about itself, and what Job Shop Quote does. */
export interface QpRow {
  topic: string;
  quotedpart: string;
  source: keyof typeof QP_SOURCES;
  /** Job Shop Quote's side; a function so switched-off parts can follow the launch state. */
  ours: (s: { aiReading: boolean; paidPlans: boolean; from: string; freeRfqs: number }) => string;
}

export const QP_ROWS: readonly QpRow[] = [
  {
    topic: "What it is",
    quotedpart: "“Quoting software for machine shops and sheet metal fab shops.”",
    source: "home",
    ours: () =>
      "Quoting software for job shops that carries a won quote onto the floor: a work order number, a job traveler, the shop's load and quoted lead times, a packing slip, a certificate of conformance and an AS9102 Form 3 draft.",
  },
  {
    topic: "Price",
    quotedpart: `$${QP_PRICE.list} a month per shop, or $${QP_PRICE.early} if you subscribe by ${QP_PRICE.earlyUntil}, kept for as long as you stay. Unlimited users, quotes and parts; no contract; prices exclude taxes.`,
    source: "home",
    ours: ({ paidPlans, from, freeRfqs }) =>
      `Free for up to ${freeRfqs} RFQs a month with no card; paid plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted.`,
  },
  {
    topic: "Trying it",
    quotedpart: "14 days free with no card, and a sample quote you can try with no account.",
    source: "home",
    ours: () =>
      "Sign up free, start from a sample rate card or import your own from Excel or CSV with a preview of every row, and quote.",
  },
  {
    topic: "Reading drawings",
    quotedpart:
      "Reads a PDF, a STEP model or both; its AI reads material, tolerances and notes off the drawing, and every minute is a formula you can open and change.",
    source: "home",
    ours: ({ aiReading }) =>
      aiReading
        ? "AI reads the RFQ email and drawings, each value shown beside the line it came from; measures STEP, IGES and STL solids and DXF flat patterns. Prices come from your rate card, never from the model, line by line."
        : "AI reading is not switched on yet. Fixed rules read labelled lines and parts tables, each value shown with the line it came from; you enter the rest. Measures STEP, IGES and STL solids and DXF flat patterns. Every price is shown line by line from your rate card.",
  },
  {
    topic: "Connections",
    quotedpart: `${QP_INTEGRATIONS.length} named on the page, among them ${QP_INTEGRATIONS.slice(0, 6).join(", ")} and Plex; won orders go to the connected system, and a REST API, webhooks and CSV or Excel export cover the rest.`,
    source: "integrations",
    ours: () =>
      "QuickBooks: a won quote as an Online import CSV or a Desktop IIF file today; a direct QuickBooks Online connection is built and switches on once Intuit approves it. No ERP connection.",
  },
  {
    topic: "ITAR and CUI",
    quotedpart:
      "An ITAR vault in every plan, with files encrypted in your browser before upload. The page says QuotedPart doesn't claim ITAR registration or CMMC certification and has not been assessed under CMMC.",
    source: "security",
    ours: () =>
      "Not for CUI or export-controlled drawings. Quote your commercial work in it and keep controlled drawings where they are.",
  },
  {
    topic: "Where data lives",
    quotedpart:
      "Stored with Convex on AWS in the United States (us-east-1), encrypted in transit and at rest; deleted within 30 days of the owner's request.",
    source: "security",
    ours: () =>
      "The privacy policy lists the services that process your data and how to have it deleted; drawings are never used to train AI models.",
  },
];
