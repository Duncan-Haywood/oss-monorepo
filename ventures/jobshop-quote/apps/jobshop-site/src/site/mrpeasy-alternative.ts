// The facts behind /mrpeasy-alternative. Every statement about MRPeasy is read from MRPeasy's own public
// pages (its home, pricing, manufacturing CRM, technology partners and user-manual pages), with the page
// and the date it was read, so a later run can re-check each row before changing it
// (portfolio/monetization/bets.md: "re-check a price on the vendor's page before pricing against it").
// Nothing here is from a review site, a forum or a guess. The prices are the "Billed monthly" figures on
// the pricing page; it also offers annual billing with one month free.
// The Job Shop Quote side says only what the hosted app does today; switched-off parts follow LAUNCH.

export const MRP_READ = "2026-12-02";

export interface MrpSource {
  label: string;
  url: string;
}

const BASE = "https://www.mrpeasy.com/";

export const MRP_SOURCES = {
  home: { label: "MRPeasy's home page", url: BASE },
  pricing: { label: "its pricing page", url: `${BASE}pricing/` },
  crm: { label: "its manufacturing CRM page", url: `${BASE}manufacturing-crm/` },
  orders: {
    label: "its user manual, Customer Order Details",
    url: `${BASE}resources/user-manual/crm/customer-orders/details/`,
  },
  partners: { label: "its technology partners page", url: `${BASE}techpartners/` },
} as const satisfies Record<string, MrpSource>;

/** One plan on MRPeasy's pricing page on MRP_READ, billed monthly, per user per month. */
export interface MrpPlan {
  name: string;
  perUser: number;
  /** A minimum number of users, where the page states one. */
  minUsers?: number;
}

export const MRP_PLANS: readonly MrpPlan[] = [
  { name: "Starter", perUser: 49 },
  { name: "Professional", perUser: 69 },
  { name: "Enterprise", perUser: 99 },
  { name: "Unlimited", perUser: 149, minUsers: 2 },
];

/** The pricing page's line under every plan: "From the 11th user $79 per 10 users". */
export const MRP_FROM_11TH_USER = 79;

/** A worked example for the page: what a shop with this many users pays a month on each plan, billed monthly. */
export const MRP_EXAMPLE_USERS = 3;

/** Monthly cost of `users` seats on a plan, by the pricing page's rules, for up to 10 users. */
export function mrpMonthly(plan: MrpPlan, users: number): number {
  if (users > 10)
    throw new Error("the example covers up to 10 users; past that the page adds $79 per 10 users");
  return plan.perUser * Math.max(users, plan.minUsers ?? 1);
}

/** Integrations listed on MRPeasy's technology partners page, as written there on MRP_READ. */
export const MRP_INTEGRATIONS: readonly string[] = [
  "Amazon",
  "BigCommerce",
  "Crossfire (EDI)",
  "Dropbox",
  "Google Drive",
  "OneDrive",
  "HubSpot",
  "Magento",
  "Microsoft Power BI",
  "Pipedrive",
  "QuickBooks Online",
  "Salesforce",
  "ShipStation",
  "Shopify",
  "Ware2Go",
  "WooCommerce",
  "Xero",
  "Zapier",
];

/** One row of the side-by-side table: what MRPeasy publishes about itself, and what Job Shop Quote does. */
export interface MrpRow {
  topic: string;
  mrpeasy: string;
  source: keyof typeof MRP_SOURCES;
  /** Job Shop Quote's side; a function so switched-off parts can follow the launch state. */
  ours: (s: { aiReading: boolean; paidPlans: boolean; from: string; freeRfqs: number }) => string;
}

const planList = MRP_PLANS.map(
  (p) => `${p.name} $${p.perUser}${p.minUsers ? ` (at least ${p.minUsers} users)` : ""}`,
).join(", ");

export const MRP_ROWS: readonly MrpRow[] = [
  {
    topic: "What it is",
    mrpeasy:
      "“AI-powered MRP software for small manufacturers”, “ideal for companies with 10–200 employees”: production planning, inventory, sales, workforce, procurement and finances in one system.",
    source: "home",
    ours: () =>
      "Quoting software for job shops that carries a won quote onto the floor: a work order number, a job traveler, the shop's load and quoted lead times, a packing slip, a certificate of conformance and an AS9102 Form 3 draft. No inventory, MRP, purchasing or accounting.",
  },
  {
    topic: "Price",
    mrpeasy: `Published, per user per month, billed monthly: ${planList}; from the 11th user, $${MRP_FROM_11TH_USER} per 10 users. Annual billing gives one month free. “No contracts. No module-based pricing.”`,
    source: "pricing",
    ours: ({ paidPlans, from, freeRfqs }) =>
      `Published: free for up to ${freeRfqs} RFQs a month with no card; paid plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted, not by users.`,
  },
  {
    topic: "Trying it",
    mrpeasy: "A free trial of “15 + 15 days”, no obligation and no credit card required.",
    source: "pricing",
    ours: ({ freeRfqs }) =>
      `A free plan with no time limit for up to ${freeRfqs} RFQs a month. Load your rates from a spreadsheet, or start from a sample rate card, and quote the same day.`,
  },
  {
    topic: "How a price is worked out",
    mrpeasy:
      "Inside a customer order, “Estimate costs and dates” simulates the manufacturing orders and purchases for each item and adds your markup. It needs the item's BOM, routing and purchase terms: when they are missing, the manual says, “the costs or dates cannot be calculated”.",
    source: "orders",
    ours: () =>
      "From the part itself: material, set-up and cycle time on your machines' rates, outside services, quantity breaks, minimums and markups, every line shown. A one-off drawing does not need an item, BOM or routing set up first.",
  },
  {
    topic: "Quotes and orders",
    mrpeasy:
      "Estimate production costs and lead times, send quotes, and track customer orders “from quotation to delivery”; markups, discounts and price lists per customer; pre-filled PDF quotes and invoices.",
    source: "crm",
    ours: () =>
      "A quote PDF priced line by line from your rate card, follow-up reminders and a win/loss page. A won quote gets a work order number and a traveler.",
  },
  {
    topic: "AI",
    mrpeasy:
      "Mr. Peasy, an AI assistant “trained to provide instant answers to any MRPeasy-related question”, free on MRPeasy.com.",
    source: "pricing",
    ours: ({ aiReading }) =>
      aiReading
        ? "AI reads the RFQ email and drawings; every value is shown beside the line it came from, and prices come from your rate card, never from the model."
        : "AI reading is not switched on yet. Fixed rules read labelled lines and parts tables, each value shown with the line it came from; you enter the rest. Measures STEP, IGES and STL solids and DXF flat patterns.",
  },
  {
    topic: "Connections",
    mrpeasy: `${MRP_INTEGRATIONS.length} listed on the page, among them ${MRP_INTEGRATIONS.filter((n) => ["QuickBooks Online", "Xero", "Shopify", "Zapier"].includes(n)).join(", ")}.`,
    source: "partners",
    ours: () =>
      "QuickBooks: a won quote as an Online import CSV or a Desktop IIF file today; a direct QuickBooks Online connection is built and switches on once Intuit approves it. No MRP or ERP connection.",
  },
];
