// Customers (pure): one row per customer the shop has quoted, built from its quotes and the saved
// addresses (services/customers.ts reads them; routes/customers.tsx shows them).
//
// Rules:
// - A customer is the quote's company keyed like the QuickBooks names and saved addresses
//   (`customerKey`: whitespace collapsed, case folded), so "Example Robotics LLC" and
//   " example robotics  llc" are one row, named as the newest quote spells it.
// - The contact and email are the newest quote's that has one.
// - A superseded quote is counted by the revision that replaced it, never twice; its value too.
// - Win rate is won / (won + lost), the quote log's measure; expired quotes are counted on their own.
// - "Open" is sent and awaiting an answer; its value is the smallest-quantity total, as the quote log
//   shows it. "Won" is the PO amount recorded when the quote was marked won.
// - Sorted by the newest quote first, so the customers the shop is working with now lead.
// - A merge (`customer_merges`, services/customers.ts) folds one spelling into another customer:
//   "Beta Inc" merged into "Beta Machining" counts its quotes, value and win rate under Beta
//   Machining, which keeps its own spelling; the row lists "Beta Inc" under `mergedFrom` so it can be
//   undone. Quotes are never rewritten (a sent quote's PDF stays as sent). A chain (A into B, B into
//   C) resolves to C; a loop is ignored rather than followed.
import type { QuoteStatus } from "./enums";
import { collapseSpaces, customerKey } from "./qbo-customer";
import { quoteLabel } from "./quote-label";

/** Quotes listed under each customer, newest first. */
export const RECENT_QUOTES_PER_CUSTOMER = 10;

export interface CustomerQuoteInput {
  id: string;
  quoteNumber: number;
  revNumber: number;
  status: QuoteStatus;
  customerCompany: string;
  customerContact: string | null;
  customerEmail: string | null;
  createdAt: string;
  headlineTotalCents: number | null;
  wonAmountCents: number | null;
}

export interface CustomerAddressInput {
  customerKey: string;
  billTo: string[];
  /** Every saved delivery address, the default first. */
  shipTos: string[][];
}

export interface CustomerMergeInput {
  fromKey: string;
  intoKey: string;
}

export interface CustomerQuoteDto {
  id: string;
  label: string;
  status: QuoteStatus;
  createdAt: string;
  /** The PO amount for a won quote, else the smallest-quantity total. */
  valueCents: number | null;
}

export interface CustomerDto {
  key: string;
  company: string;
  contact: string | null;
  email: string | null;
  /** Quotes, a superseded one counted by its revision. */
  quotes: number;
  drafts: number;
  open: number;
  won: number;
  lost: number;
  expired: number;
  /** won / (won + lost); null with nothing decided. */
  winRate: number | null;
  openCents: number;
  wonCents: number;
  firstQuoteAt: string;
  lastQuoteAt: string;
  billTo: string[];
  /** The default delivery address (the first of `shipTos`). */
  shipTo: string[];
  shipTos: string[][];
  /** Other spellings merged into this customer, newest spelling of each, sorted. */
  mergedFrom: string[];
  recent: CustomerQuoteDto[];
}

export interface CustomersDto {
  customers: CustomerDto[];
  /** More quotes than the service reads: the oldest are left out and the page says so. */
  truncated: boolean;
  /** Saved payment terms by customer key (services/customer-terms.ts); absent when none. */
  paymentTerms: Record<string, string>;
}

const value = (q: CustomerQuoteInput) =>
  q.status === "won" ? (q.wonAmountCents ?? q.headlineTotalCents) : q.headlineTotalCents;

/**
 * Each merged key to the customer it finally belongs to, following chains (A into B, B into C gives
 * A and B into C). A loop, which the service refuses to create, maps its keys to themselves.
 */
export function resolveMerges(merges: readonly CustomerMergeInput[]): Map<string, string> {
  const next = new Map(merges.map((m) => [m.fromKey, m.intoKey]));
  const out = new Map<string, string>();
  for (const from of next.keys()) {
    const seen = new Set([from]);
    let at = from;
    let looped = false;
    for (let step = next.get(at); step !== undefined; step = next.get(at)) {
      if (seen.has(step)) {
        looped = true;
        break;
      }
      seen.add(step);
      at = step;
    }
    if (!looped && at !== from) out.set(from, at);
  }
  return out;
}

/** The shop's customers from its quotes (any order), saved addresses and merges. */
export function customerList(
  quotes: readonly CustomerQuoteInput[],
  addresses: readonly CustomerAddressInput[],
  merges: readonly CustomerMergeInput[] = [],
): CustomerDto[] {
  const sorted = [...quotes].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.quoteNumber - a.quoteNumber,
  );
  const into = resolveMerges(merges);
  const byKey = new Map<string, CustomerDto>();
  // Rows named by their own spelling (not yet by a merged-in one), and merged spellings per row.
  const ownName = new Set<string>();
  const merged = new Map<string, Map<string, string>>();
  for (const q of sorted) {
    const own = customerKey(q.customerCompany);
    if (!own) continue;
    const key = into.get(own) ?? own;
    let c = byKey.get(key);
    if (!c) {
      c = {
        key,
        company: collapseSpaces(q.customerCompany),
        contact: null,
        email: null,
        quotes: 0,
        drafts: 0,
        open: 0,
        won: 0,
        lost: 0,
        expired: 0,
        winRate: null,
        openCents: 0,
        wonCents: 0,
        firstQuoteAt: q.createdAt,
        lastQuoteAt: q.createdAt,
        billTo: [],
        shipTo: [],
        shipTos: [],
        mergedFrom: [],
        recent: [],
      };
      byKey.set(key, c);
    }
    if (own === key) {
      if (!ownName.has(key)) c.company = collapseSpaces(q.customerCompany);
      ownName.add(key);
    } else {
      const spellings = merged.get(key) ?? new Map<string, string>();
      merged.set(key, spellings);
      if (!spellings.has(own)) spellings.set(own, collapseSpaces(q.customerCompany));
    }
    c.contact ??= q.customerContact?.trim() || null;
    c.email ??= q.customerEmail?.trim() || null;
    if (q.createdAt < c.firstQuoteAt) c.firstQuoteAt = q.createdAt;
    if (c.recent.length < RECENT_QUOTES_PER_CUSTOMER)
      c.recent.push({
        id: q.id,
        label: quoteLabel(q.quoteNumber, q.revNumber),
        status: q.status,
        createdAt: q.createdAt,
        valueCents: value(q),
      });
    if (q.status === "superseded") continue;
    c.quotes += 1;
    if (q.status === "draft") c.drafts += 1;
    else if (q.status === "sent") {
      c.open += 1;
      c.openCents += q.headlineTotalCents ?? 0;
    } else if (q.status === "won") {
      c.won += 1;
      c.wonCents += value(q) ?? 0;
    } else if (q.status === "lost") c.lost += 1;
    else if (q.status === "expired") c.expired += 1;
  }
  const saved = new Map(addresses.map((a) => [a.customerKey, a]));
  for (const c of byKey.values()) {
    const decided = c.won + c.lost;
    c.winRate = decided > 0 ? c.won / decided : null;
    const fromKeys = [...(merged.get(c.key)?.keys() ?? [])].sort();
    c.mergedFrom = [...(merged.get(c.key)?.values() ?? [])].sort((x, y) => x.localeCompare(y));
    // The customer's own address, else one saved under a merged spelling before the merge.
    const a = saved.get(c.key) ?? fromKeys.map((k) => saved.get(k)).find(Boolean);
    if (a) {
      c.billTo = a.billTo;
      c.shipTo = a.shipTos[0] ?? [];
      c.shipTos = a.shipTos;
    }
  }
  return [...byKey.values()];
}

/** Rows whose company, contact or email contains every word of `query` (case ignored). */
export function filterCustomers(
  customers: readonly CustomerDto[],
  query: string,
  /** Only customers with no bill-to saved: the ones whose quote PDF prints a bare company name. */
  noAddressOnly = false,
): CustomerDto[] {
  const words = collapseSpaces(query).toLowerCase().split(" ").filter(Boolean);
  const pool = noAddressOnly ? customers.filter((c) => c.billTo.length === 0) : customers;
  if (words.length === 0) return [...pool];
  return pool.filter((c) => {
    const hay = [
      c.company,
      c.contact ?? "",
      c.email ?? "",
      ...c.billTo,
      ...c.shipTos.flat(),
      ...c.mergedFrom,
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
