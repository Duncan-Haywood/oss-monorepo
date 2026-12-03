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
  recent: CustomerQuoteDto[];
}

export interface CustomersDto {
  customers: CustomerDto[];
  /** More quotes than the service reads: the oldest are left out and the page says so. */
  truncated: boolean;
}

const value = (q: CustomerQuoteInput) =>
  q.status === "won" ? (q.wonAmountCents ?? q.headlineTotalCents) : q.headlineTotalCents;

/** The shop's customers from its quotes (any order) and saved addresses. */
export function customerList(
  quotes: readonly CustomerQuoteInput[],
  addresses: readonly CustomerAddressInput[],
): CustomerDto[] {
  const sorted = [...quotes].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.quoteNumber - a.quoteNumber,
  );
  const byKey = new Map<string, CustomerDto>();
  for (const q of sorted) {
    const key = customerKey(q.customerCompany);
    if (!key) continue;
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
        recent: [],
      };
      byKey.set(key, c);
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
    const a = saved.get(c.key);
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
    const hay = [c.company, c.contact ?? "", c.email ?? "", ...c.billTo, ...c.shipTos.flat()]
      .join(" ")
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
