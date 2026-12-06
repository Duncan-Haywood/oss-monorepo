// The facts behind /global-shop-solutions-alternative. Every statement about Global Shop Solutions is read
// from Global Shop Solutions' own public pages, with the page and the date it was read, so a later run can
// re-check each row before changing it (portfolio/monetization/bets.md: "re-check a price on the vendor's
// page before pricing against it"). Nothing here is from a review site, a forum or a guess: the vendor
// publishes no price, so neither does this page.
// The Job Shop Quote side says only what the hosted app does today; switched-off parts follow LAUNCH.

export const GSS_READ = "2026-12-05";

export interface GssSource {
  label: string;
  url: string;
}

const BASE = "https://www.globalshopsolutions.com/";

export const GSS_SOURCES = {
  home: { label: "its home page", url: BASE },
  about: { label: "its about page", url: `${BASE}about` },
  pricing: { label: "its pricing page", url: `${BASE}pricing` },
  quotes: {
    label: "its estimating and quoting page",
    url: `${BASE}estimating-and-quoting-software-for-manufacturing`,
  },
  services: {
    label: "its professional services page",
    url: `${BASE}erp-software-services-for-manufacturers`,
  },
  integrations: {
    label: "its integrations page",
    url: `${BASE}software-application-integrations`,
  },
  cloud: { label: "its cloud ERP page", url: `${BASE}cloud-erp-for-manufacturing` },
} as const satisfies Record<string, GssSource>;

/**
 * How many applications Global Shop Solutions' integrations page lists on GSS_READ (one card each, each
 * with a cost and an effort rating behind a form), and the ones a quoting-first shop asks about.
 */
export const GSS_INTEGRATION_COUNT = 142;
export const GSS_INTEGRATIONS_NAMED: readonly string[] = [
  "Paperless Parts",
  "SOLIDWORKS",
  "SigmaNEST",
  "HubSpot",
  "Salesforce",
];

/** One row of the side-by-side table: what Global Shop Solutions publishes, and what Job Shop Quote does. */
export interface GssRow {
  topic: string;
  gss: string;
  source: keyof typeof GSS_SOURCES;
  /** Job Shop Quote's side; a function so switched-off parts can follow the launch state. */
  ours: (s: { aiReading: boolean; paidPlans: boolean; from: string; freeRfqs: number }) => string;
}

export const GSS_ROWS: readonly GssRow[] = [
  {
    topic: "What it is",
    gss: "An ERP for manufacturers with “35+ applications from quote to cash”: scheduling, shop floor data collection, quality, inventory, shipping and purchasing, and job costing, AR, AP, payroll, human resources and financial statements. The home page calls the company debt free and family owned.",
    source: "home",
    ours: () =>
      "Quoting software that carries a won quote onto the floor: a work order number, a job traveler with operations signed off, the shop's load and quoted lead times, a packing slip and certificate of conformance, and an AS9102 Form 3 draft. No inventory, purchasing, scheduling board, accounting or payroll.",
  },
  {
    topic: "Price",
    gss: "No price published. The pricing page offers a concurrent user model (the number of employees in the system at once), with an upfront cost plus an ongoing quarterly cost, updates and support included in that ongoing cost, and a form to request a plan.",
    source: "pricing",
    ours: ({ paidPlans, from, freeRfqs }) =>
      `Published: free for up to ${freeRfqs} RFQs a month with no card; paid plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted, not by users. No upfront fee.`,
  },
  {
    topic: "Getting started",
    gss: "A fast-track implementation service that aims to have the system “fully implemented in less than 6 months”, with data import, training (boot camps, a learning platform, on-site consultants) and project managers offered as services.",
    source: "services",
    ours: () =>
      "Sign up, then load your machines, rates, materials and markups from a spreadsheet (or start from a sample rate card) and quote. No implementation project.",
  },
  {
    topic: "Estimating",
    gss: "Quotes from single-level and BOM estimate/routers, repeat orders from data already in the system, won quotes turned into sales orders automatically, won/lost trends by customer or salesperson, and estimated against actual time for each job sequence.",
    source: "quotes",
    ours: () =>
      "Your rate card's machine and labor rates, set-up and cycle times, quantity breaks, outside services, material, minimums and markups, every price shown line by line. A won quote gets a work order number and a traveler. Follow-up reminders and a win/loss page.",
  },
  {
    topic: "AI",
    gss: "“Enhanced with AI”: the pages name AI AP Automation and AI Sales Order Entry, plus AI-driven insights and predictive analytics across the ERP.",
    source: "quotes",
    ours: ({ aiReading }) =>
      aiReading
        ? "AI reads the RFQ email and drawings; every value is shown beside the line it came from, and prices come from your rate card, never from the model."
        : "AI reading is not switched on yet. Fixed rules read labelled lines and parts tables, each value shown with the line it came from; you enter the rest. Measures STEP, IGES and STL solids and DXF flat patterns.",
  },
  {
    topic: "Where it runs",
    gss: "On-premise, cloud or SaaS; the cloud page says its cloud ERP runs on Amazon Web Services with managed maintenance and backups.",
    source: "cloud",
    ours: () => "Hosted only: you sign in from a browser. Nothing to install, no server to keep.",
  },
  {
    topic: "Connections",
    gss: `${GSS_INTEGRATION_COUNT} applications listed on the page, ${GSS_INTEGRATIONS_NAMED.slice(0, -1).join(", ")} and ${GSS_INTEGRATIONS_NAMED[GSS_INTEGRATIONS_NAMED.length - 1]} among them, each with a cost and effort to integrate that you ask for through a form.`,
    source: "integrations",
    ours: () =>
      "QuickBooks: a won quote as an Online import CSV or a Desktop IIF file today; a direct QuickBooks Online connection is built and switches on once Intuit approves it. No ERP connection.",
  },
];
