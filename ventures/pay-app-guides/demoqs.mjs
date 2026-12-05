// The demo question list on buildertrend-alternatives.html: a sub ticks what its office needs from
// billing software, and gets the questions to ask in any vendor's demo, worded for that vendor.
// Pure functions so the page and the tests share them; nothing is sent anywhere.

export const NEEDS = [
  {
    key: "aia",
    label: "Our GCs want an AIA-style application summary and continuation sheet (G702 and G703 layout)",
    question: "Can you show me a pay application printed as an application summary plus a continuation sheet, with columns for work from previous applications, this period, stored materials, completed to date, balance to finish and retainage?",
  },
  {
    key: "retainage",
    label: "Retainage is held on our jobs, sometimes at different rates for work and stored materials",
    question: "Where is retainage held per line, can the rate differ for work and stored materials or change partway through the job, and how do I bill a retainage release?",
  },
  {
    key: "changeOrders",
    label: "Change orders get added to the schedule of values",
    question: "When a change order is approved, does it become a line on the continuation sheet (or add to an existing line), and does the software stop me billing a change that is not signed yet?",
  },
  {
    key: "midJob",
    label: "We would move jobs that are already half billed",
    question: "Can I start a job from its last approved pay application, so the next one's previous-applications column matches what the GC already certified?",
  },
  {
    key: "portal",
    label: "Some GCs make us bill in Procore, Textura or GCPay",
    question: "What can I export for a GC who makes me bill in their portal (Procore, Textura, GCPay), and in what format?",
  },
  {
    key: "waivers",
    label: "We send lien waivers with each pay app",
    question: "Can it produce my state's statutory lien waiver forms, conditional and unconditional, progress and final, filled from the pay application?",
  },
  {
    key: "quickbooks",
    label: "We keep the books in QuickBooks",
    question: "What exactly goes to QuickBooks: the pay application as an invoice with retainage kept apart, the payments, or both? Online or Desktop?",
  },
  {
    key: "users",
    label: "Only one or two people in the office bill",
    question: "What does it cost for our number of users and jobs, billed monthly and billed yearly, and is there a setup or onboarding fee?",
  },
  {
    key: "leaving",
    label: "We want to be able to leave with our data",
    question: "If we cancel, what can we export (pay applications, change orders, waivers, attached files), and what can we still open afterwards?",
  },
];

/** The NEEDS rows whose keys are in `keys` (any iterable), in the list's order. Unknown keys are refused. */
export function pick(keys) {
  const wanted = new Set(keys);
  for (const k of wanted) if (!NEEDS.some((n) => n.key === k)) throw new Error(`unknown need: ${k}`);
  return NEEDS.filter((n) => wanted.has(n.key));
}

/**
 * The numbered question list for a demo with `vendor` (blank means "the vendor"), as plain text to
 * paste into an email or print. With nothing ticked it says so rather than returning an empty list.
 */
export function questionList(keys, vendor = "") {
  const name = String(vendor ?? "").trim().replace(/\s+/g, " ").slice(0, 60) || "the vendor";
  const rows = pick(keys);
  if (rows.length === 0) return "Tick at least one thing your office needs to get its questions.";
  const lines = rows.map((r, i) => `${i + 1}. ${r.question}`);
  return [`Questions for ${name}, from a subcontractor that bills general contractors:`, "", ...lines].join("\n");
}
