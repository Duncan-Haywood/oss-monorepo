// The facts behind /fulcrum-alternative. Every statement about Fulcrum is read from Fulcrum's own public
// pages (fulcrumpro.com), with the page and the date it was read, so a later run can re-check each row
// before changing it (portfolio/monetization/bets.md: "re-check a price on the vendor's page before
// pricing against it"). Nothing here is from a demo, a review site or a customer story. Fulcrum publishes
// no price, so this page quotes none.
// The Job Shop Quote side says only what the hosted app does today; switched-off parts follow LAUNCH.

export const FC_READ = "2026-12-01";

export interface FcSource {
  label: string;
  url: string;
}

const BASE = "https://fulcrumpro.com/";

export const FC_SOURCES = {
  faq: { label: "Fulcrum's FAQ", url: `${BASE}faq` },
  quotes: {
    label: "its quoting page",
    url: `${BASE}manufacturing-software/quoting-software-for-manufacturing`,
  },
  integrations: { label: "its integrations page", url: `${BASE}fulcrum-integrations` },
  implementation: { label: "its implementation page", url: `${BASE}implementation` },
  archie: { label: "its Archie page", url: `${BASE}manufacturing-software/archie` },
} as const satisfies Record<string, FcSource>;

/**
 * How many integrations Fulcrum's integrations page lists on FC_READ. The page says the list is "a
 * combination of integrations that are live for customers today and ones we see potential in", so the
 * row says that too rather than counting them all as live.
 */
export const FC_INTEGRATIONS_LISTED = 48;

/** A few of the listed names, as written on the integrations page on FC_READ. */
export const FC_INTEGRATION_EXAMPLES: readonly string[] = [
  "QuickBooks Online",
  "QuickBooks Desktop",
  "Xero",
  "NetSuite",
  "Paperless Parts",
  "SolidWorks",
  "Net-Inspect",
  "ProNest",
];

/** One row of the side-by-side table: what Fulcrum publishes about itself, and what Job Shop Quote does. */
export interface FcRow {
  topic: string;
  fulcrum: string;
  source: keyof typeof FC_SOURCES;
  /** Job Shop Quote's side; a function so switched-off parts can follow the launch state. */
  ours: (s: { aiReading: boolean; paidPlans: boolean; from: string; freeRfqs: number }) => string;
}

export const FC_ROWS: readonly FcRow[] = [
  {
    topic: "What it is",
    fulcrum:
      "A cloud manufacturing operations platform that “replaces traditional ERP, MRP, and MES systems” with one system for quoting, scheduling, production tracking, inventory, purchasing and quality, for high-mix CNC shops and sheet metal fabricators.",
    source: "faq",
    ours: () =>
      "Quoting software that carries a won quote onto the floor: a work order number, a job traveler with operations signed off, the shop's load and quoted lead times, a packing slip and certificate of conformance, and an AS9102 Form 3 draft. No inventory, purchasing, scheduling board or MES.",
  },
  {
    topic: "Price",
    fulcrum:
      "No price published. The FAQ says pricing “is based on company size, scope, and implementation requirements”, is not per user, and is “typically evaluated during a guided demo”.",
    source: "faq",
    ours: ({ paidPlans, from, freeRfqs }) =>
      `Published: free for up to ${freeRfqs} RFQs a month with no card; paid plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted, not by users.`,
  },
  {
    topic: "Trying it",
    fulcrum:
      "No self-serve free trial: the FAQ says Fulcrum “offers guided demos rather than a self-serve free trial”, and there is a self-guided tour.",
    source: "faq",
    ours: ({ freeRfqs }) =>
      `Sign up and quote real RFQs on the free plan (${freeRfqs} a month), no demo call needed.`,
  },
  {
    topic: "Getting started",
    fulcrum:
      "Four launch phases (define, build, validate, launch) with a dedicated Launch Manager who migrates your data and trains your team, for a “fixed, one-time launch fee”, then unlimited support and an account manager.",
    source: "implementation",
    ours: () =>
      "Load your machines, rates, materials and markups from a spreadsheet (or start from a sample rate card) and quote the same day. No launch project and no launch fee.",
  },
  {
    topic: "Estimating",
    fulcrum:
      "Quotes tied to BOMs, routings and past production data; BOMs imported from drawings or CAD; a DXF uploaded on a quote generates a nest that updates material and machine time; lead times from its autoschedule (“capable to promise”); a customer portal.",
    source: "quotes",
    ours: () =>
      "Your rate card's machine and labor rates, set-up and cycle times, quantity breaks, outside services, material, minimums and markups, every price shown line by line. DXF flat patterns and STEP, IGES and STL solids are measured; no nesting. Lead times from the shop's load. Follow-up reminders and a win/loss page.",
  },
  {
    topic: "AI",
    fulcrum:
      "Archie answers questions from your live Fulcrum data and can act on them (change a due date, update a record); its Builder makes custom apps. A quoting agent (“drop a drawing · get a quote”) is listed as coming soon.",
    source: "archie",
    ours: ({ aiReading }) =>
      aiReading
        ? "AI reads the RFQ email and drawings; every value is shown beside the line it came from, and prices come from your rate card, never from the model."
        : "AI reading is not switched on yet. Fixed rules read labelled lines and parts tables, each value shown with the line it came from; you enter the rest.",
  },
  {
    topic: "Accounting",
    fulcrum:
      "Not included: the FAQ says Fulcrum “doesn’t include native accounting or general ledger functionality” and integrates with accounting systems instead.",
    source: "faq",
    ours: () =>
      "Not included either. A won quote goes to QuickBooks as an Online import CSV or a Desktop IIF file today; a direct QuickBooks Online connection is built and switches on once Intuit approves it.",
  },
  {
    topic: "Connections",
    fulcrum: `${FC_INTEGRATIONS_LISTED} listed, which the page says mix integrations live today with ones it sees potential in; among them ${FC_INTEGRATION_EXAMPLES.slice(0, -1).join(", ")} and ${FC_INTEGRATION_EXAMPLES[FC_INTEGRATION_EXAMPLES.length - 1]}. APIs for custom integrations.`,
    source: "integrations",
    ours: () => "QuickBooks only (above). No ERP, CRM or nesting connection.",
  },
];
