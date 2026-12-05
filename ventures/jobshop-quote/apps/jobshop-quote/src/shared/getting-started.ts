// The getting-started checklist on the quote log: the steps from signing up to a first quote in a
// customer's hands, each done or not, computed on read from what the shop already has. Nothing is
// stored and nothing can be ticked by hand, so a step is done only when the work is. The sample RFQ
// and any quote made from it never count (they were built for the shop), and every open step names
// where to do it. Same shape as PayApps' checklist (ventures/payapps/.../shared/getting-started.ts).
import type { QuoteStatus } from "./enums";
import { quoteLabel } from "./quote-label";

export interface GettingStartedRfq {
  id: string;
  /** Subject, else customer, else "an RFQ". */
  title: string;
}

export interface GettingStartedQuote {
  id: string;
  quoteNumber: number;
  revNumber: number;
  status: QuoteStatus;
}

export interface GettingStartedInput {
  /** Active rate-card rows. */
  machineCount: number;
  materialCount: number;
  finishingCount: number;
  /** The shop has the sample RFQ open (shared/sample-rfq.ts). */
  hasSample: boolean;
  /** The shop's oldest real RFQ, and the newest real one not yet quoted (status new or extracted). */
  firstRfq: GettingStartedRfq | null;
  unquotedRfq: GettingStartedRfq | null;
  /** Real quotes (not from the sample RFQ): the oldest overall, the oldest draft, sent and decided. */
  firstQuote: GettingStartedQuote | null;
  draftQuote: GettingStartedQuote | null;
  /** Oldest quote that left the shop: sent, won, lost, expired or superseded. */
  firstSent: GettingStartedQuote | null;
  /** Oldest quote still "sent" (waiting on the customer). */
  awaiting: GettingStartedQuote | null;
  /** Oldest quote marked won or lost. */
  firstDecided: GettingStartedQuote | null;
  /** Members of the shop, including the one reading, and invitations not yet accepted. */
  memberCount: number;
  pendingInvitationCount: number;
  /** QuickBooks: connected, can be connected on this server, or not offered here at all. */
  quickbooks: "connected" | "available" | "unavailable";
}

export const GETTING_STARTED_STEPS = [
  "rate-card",
  "rfq",
  "quote",
  "send",
  "outcome",
  "team",
  "quickbooks",
] as const;
export type GettingStartedKey = (typeof GETTING_STARTED_STEPS)[number];

/** Where the step is done. */
export type GettingStartedTarget =
  | { page: "rate-card" }
  | { page: "rfqs" }
  | { page: "rfq"; rfqId: string }
  | { page: "quote"; quoteId: string }
  | { page: "team" };

export interface GettingStartedStep {
  key: GettingStartedKey;
  title: string;
  /** What to do next (or what was done), in one sentence or two. */
  detail: string;
  done: boolean;
  /** Optional steps never hold the checklist open. */
  optional: boolean;
  /** Where to go to do it; null once done. */
  target: GettingStartedTarget | null;
}

export interface GettingStarted {
  steps: GettingStartedStep[];
  /** Required steps done, of `requiredTotal`. */
  requiredDone: number;
  requiredTotal: number;
  /** Every required step is done: the quote log stops showing the checklist. */
  complete: boolean;
}

const label = (q: GettingStartedQuote) => quoteLabel(q.quoteNumber, q.revNumber);

export function gettingStarted(input: GettingStartedInput): GettingStarted {
  const steps: GettingStartedStep[] = [];
  const step = (s: Omit<GettingStartedStep, "target"> & { target: GettingStartedTarget }) =>
    steps.push({ ...s, target: s.done ? null : s.target });

  // Costing needs a machine rate for the operations and a material for the blank; finishing is
  // optional (many parts ship bare), so it is named but does not hold the step open.
  const rateDone = input.machineCount > 0 && input.materialCount > 0;
  const missing = [
    input.machineCount === 0 ? "a machine with its hourly rate" : null,
    input.materialCount === 0 ? "a material with its price" : null,
  ].filter((x): x is string => x !== null);
  step({
    key: "rate-card",
    title: "Set up your rate card",
    detail: rateDone
      ? `${plural(input.machineCount, "machine")}, ${plural(input.materialCount, "material")} and ${plural(input.finishingCount, "finish", "finishes")} on the card.`
      : `Add ${missing.join(" and ")}: every quote line is priced from them. Import your own spreadsheet or type them in; finishes and outside services can wait.`,
    done: rateDone,
    optional: false,
    target: { page: "rate-card" },
  });

  step({
    key: "rfq",
    title: "Bring in a real RFQ",
    detail: input.firstRfq
      ? `${input.firstRfq.title} is in.`
      : `Paste a customer's email with its drawings, or forward it to your RFQ address.${
          input.hasSample ? " The sample RFQ does not count; it is there to look around." : ""
        }`,
    done: input.firstRfq !== null,
    optional: false,
    target: { page: "rfqs" },
  });

  step({
    key: "quote",
    title: "Price it into a quote",
    detail: input.firstQuote
      ? `${label(input.firstQuote)} is started.`
      : "Check the parts read from the RFQ, then make a quote: each line is costed from your rate card at every quantity the customer asked for.",
    done: input.firstQuote !== null,
    optional: false,
    target: input.unquotedRfq
      ? { page: "rfq", rfqId: input.unquotedRfq.id }
      : input.firstRfq
        ? { page: "rfq", rfqId: input.firstRfq.id }
        : { page: "rfqs" },
  });

  step({
    key: "send",
    title: "Send it to the customer",
    detail: input.firstSent
      ? `${label(input.firstSent)} is sent.`
      : "Email the quote PDF from the app (or download it and send it yourself), then it sits in the quote log with a follow-up day.",
    done: input.firstSent !== null,
    optional: false,
    target: input.draftQuote ? { page: "quote", quoteId: input.draftQuote.id } : { page: "rfqs" },
  });

  step({
    key: "outcome",
    title: "Mark it won or lost",
    detail: input.firstDecided
      ? `${label(input.firstDecided)} is marked ${input.firstDecided.status}; the win rate counts it.`
      : "When the customer answers, mark the quote won (with the PO) or lost (with the reason), so the win rate and the won/lost report mean something.",
    done: input.firstDecided !== null,
    optional: true,
    target: input.awaiting ? { page: "quote", quoteId: input.awaiting.id } : { page: "rfqs" },
  });

  const teamDone = input.memberCount > 1 || input.pendingInvitationCount > 0;
  step({
    key: "team",
    title: "Invite your estimator or shop lead",
    detail: teamDone
      ? input.memberCount > 1
        ? `${plural(input.memberCount, "person", "people")} in the shop.`
        : `${plural(input.pendingInvitationCount, "invitation")} waiting to be accepted.`
      : "Estimators read RFQs and price quotes; viewers can look and download.",
    done: teamDone,
    optional: true,
    target: { page: "team" },
  });

  // Not offered on this server (no Intuit keys): leave the step out rather than point at a dead end.
  if (input.quickbooks !== "unavailable") {
    step({
      key: "quickbooks",
      title: "Connect QuickBooks Online",
      detail:
        input.quickbooks === "connected"
          ? "Connected: a won quote goes over as an invoice to the customer."
          : "Send each won quote to QuickBooks as an invoice, at the quantities the customer ordered.",
      done: input.quickbooks === "connected",
      optional: true,
      target: { page: "rate-card" },
    });
  }

  const required = steps.filter((s) => !s.optional);
  const requiredDone = required.filter((s) => s.done).length;
  return {
    steps,
    requiredDone,
    requiredTotal: required.length,
    complete: requiredDone === required.length,
  };
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
