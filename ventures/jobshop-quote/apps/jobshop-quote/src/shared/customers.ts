// The customer list (services/customers.ts, routes/customers.tsx): every customer the shop has
// quoted, with its saved bill-to and ship-to, so an address can be typed or fixed without opening a
// quote first.
//
// Rules:
// - One row per customer, keyed like the saved addresses and the QuickBooks names (`customerKey`:
//   the quote's company, whitespace collapsed and case folded), so "Acme Inc" and " acme  inc" are
//   one customer.
// - The name shown is the spelling on the customer's most recent quote (what the next quote PDF
//   and packing slip will print).
// - Quotes are counted by quote number, so "Q-1001 Rev 2" is not a second quote; a quote number
//   counts as won when any of its revisions was won.
// - A saved address whose customer has no quotes left (all deleted) is still listed, under the
//   name it was saved with, so it can be fixed or forgotten.
// - Order: most recent quote first; customers with no quotes last, by name.
import { customerKey } from "./qbo-customer";

export interface CustomerRowDto {
  /** The spelling on the most recent quote (or, with no quotes, the saved key). */
  company: string;
  /** Distinct quote numbers to this customer. */
  quotes: number;
  /** Of those, the ones won (any revision). */
  won: number;
  /** The most recent quote: id for the link, ISO creation time. Null when none is left. */
  lastQuoteId: string | null;
  lastQuoteAt: string | null;
  billTo: string[];
  /** Empty when deliveries go to the bill-to address. */
  shipTo: string[];
  /** ISO time of the last address save; null when none is saved. */
  addressUpdatedAt: string | null;
}

export interface CustomerListDto {
  items: CustomerRowDto[];
  /** Customers with no bill-to saved (the ones whose quote PDF prints no address). */
  withoutAddress: number;
}

export interface QuoteForCustomers {
  id: string;
  quoteNumber: number;
  status: string;
  customerCompany: string;
  createdAt: Date;
}

export interface SavedAddressRow {
  customerKey: string;
  billTo: string[];
  shipTo: string[];
  updatedAt: Date;
}

/** Rows for the customer list, from the org's quotes and saved addresses. */
export function customerRows(
  quotes: readonly QuoteForCustomers[],
  addresses: readonly SavedAddressRow[],
): CustomerListDto {
  interface Acc {
    latest: QuoteForCustomers;
    numbers: Set<number>;
    wonNumbers: Set<number>;
  }
  const byKey = new Map<string, Acc>();
  for (const q of quotes) {
    const key = customerKey(q.customerCompany);
    if (!key) continue;
    let acc = byKey.get(key);
    if (!acc) {
      acc = { latest: q, numbers: new Set(), wonNumbers: new Set() };
      byKey.set(key, acc);
    }
    acc.numbers.add(q.quoteNumber);
    if (q.status === "won") acc.wonNumbers.add(q.quoteNumber);
    const t = q.createdAt.getTime();
    const lt = acc.latest.createdAt.getTime();
    // Ties (same millisecond) go to the higher quote number, then the id, so the order is stable.
    if (
      t > lt ||
      (t === lt &&
        (q.quoteNumber > acc.latest.quoteNumber ||
          (q.quoteNumber === acc.latest.quoteNumber && q.id > acc.latest.id)))
    )
      acc.latest = q;
  }
  const saved = new Map(addresses.map((a) => [a.customerKey, a]));
  const rows: CustomerRowDto[] = [];
  for (const [key, acc] of byKey) {
    const a = saved.get(key);
    rows.push({
      company: acc.latest.customerCompany.replace(/\s+/g, " ").trim(),
      quotes: acc.numbers.size,
      won: acc.wonNumbers.size,
      lastQuoteId: acc.latest.id,
      lastQuoteAt: acc.latest.createdAt.toISOString(),
      billTo: a?.billTo ?? [],
      shipTo: a?.shipTo ?? [],
      addressUpdatedAt: a ? a.updatedAt.toISOString() : null,
    });
  }
  rows.sort((x, y) => (y.lastQuoteAt ?? "").localeCompare(x.lastQuoteAt ?? ""));
  const orphans: CustomerRowDto[] = [];
  for (const a of addresses) {
    if (byKey.has(a.customerKey)) continue;
    orphans.push({
      company: a.customerKey,
      quotes: 0,
      won: 0,
      lastQuoteId: null,
      lastQuoteAt: null,
      billTo: a.billTo,
      shipTo: a.shipTo,
      addressUpdatedAt: a.updatedAt.toISOString(),
    });
  }
  orphans.sort((x, y) => x.company.localeCompare(y.company));
  const items = [...rows, ...orphans];
  return { items, withoutAddress: items.filter((r) => r.billTo.length === 0).length };
}

/** Case-insensitive filter on the name and the address lines. */
export function filterCustomers(items: readonly CustomerRowDto[], text: string): CustomerRowDto[] {
  const f = text.trim().toLowerCase();
  if (!f) return [...items];
  return items.filter((r) =>
    [r.company, ...r.billTo, ...r.shipTo].some((s) => s.toLowerCase().includes(f)),
  );
}
