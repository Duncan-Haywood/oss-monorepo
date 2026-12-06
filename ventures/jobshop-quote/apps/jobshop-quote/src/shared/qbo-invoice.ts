// A won quote as a QuickBooks Online invoice (docs/QUICKBOOKS.md). Pure: the worker loads the quote
// and the customer's online acceptance, this decides what the invoice says.
//
// Rules (the "no invented prices" rule of docs/ARCHITECTURE.md carried into the books):
// - Every invoice line is one quote line at one of its quoted quantity breaks, at that break's
//   stored unit price and total (total = unit price × quantity, as the costing engine stores it).
//   A quantity that was not quoted is refused, never priced by interpolation.
// - Which break: the one the estimator picks; else the one the customer accepted online; else the
//   line's only break. A line quoted at several breaks with none of these is named and refused.
// - A part the customer did not order (left out of an online acceptance, or left out by the
//   estimator) is not on the invoice; at least one line must be.
// - Nothing internal reaches the invoice: part number, revision, description, quantity and price
//   only, the same facts the customer PDF prints.
// - A partial shipment (docs/QUICKBOOKS.md, "Billing a partial shipment") bills the pieces shipped
//   at the ordered break's unit price, never at another break's: the price on the customer's PO.
//   Its amount is pieces × that price exactly; a count whose amount would be a fraction of a cent
//   (a price to the tenth of a cent) is refused with the counts that work, never rounded.

import { breakTotalAddsUp } from "./costing";
import { quoteLabel } from "./quote-label";

export interface InvoiceableLine {
  id: string;
  partNumber: string;
  revision: string | null;
  description: string | null;
  breaks:
    | {
        quantity: number;
        unitPriceCents: number;
        unitPriceMills?: number | null;
        totalCents: number;
      }[]
    | null;
}

export interface InvoiceChoice {
  lineId: string;
  /** A quoted quantity of that line, or 0 to leave the line off the invoice. */
  quantity: number;
  /**
   * Pieces shipped and billed on this invoice, at most the quantity ordered; omitted bills the
   * whole order. Fewer than ordered makes the invoice a partial shipment's.
   */
  shipped?: number | undefined;
}

export interface PlannedInvoiceLine {
  lineId: string;
  partNumber: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  /** Set when the quote priced the part to the tenth of a cent: the rate is then this, not cents. */
  unitPriceMills?: number;
  totalCents: number;
  /** Where the quantity came from, for the preview. */
  source: "picked" | "accepted" | "only-break";
  /** Set on a partial shipment's line: the quantity ordered, of which `quantity` ship now. */
  ordered?: number;
}

export type InvoicePlan =
  | {
      ok: true;
      lines: PlannedInvoiceLine[];
      totalCents: number;
      leftOff: string[];
      /** Some line bills fewer pieces than were ordered. */
      partial: boolean;
    }
  | { ok: false; error: string; missing?: string[] };

/** QuickBooks Online's DocNumber holds at most 21 characters. */
export const QBO_DOC_NUMBER_MAX = 21;
/** QuickBooks Online's line Description holds at most 4,000 characters. */
const QBO_LINE_DESCRIPTION_MAX = 4000;

/**
 * The invoice number in QuickBooks: "Q1001", or "Q1001-R2" for a revision. Stable per quote, so a
 * second send finds the first invoice instead of making another.
 */
export function qboDocNumber(quoteNumber: number, revNumber = 1, shipment?: number | null): string {
  const n = revNumber > 1 ? `Q${quoteNumber}-R${revNumber}` : `Q${quoteNumber}`;
  // A shipment's invoice: "Q1001-S2". Each shipment needs its own number, or QuickBooks' import
  // would merge the second into the first; the suffix stays (the base is at most 17 characters).
  return shipment != null
    ? `${n.slice(0, QBO_DOC_NUMBER_MAX - 4)}-S${shipment}`
    : n.slice(0, QBO_DOC_NUMBER_MAX);
}

/** The most shipments one order is numbered for ("-S1" to "-S99"). */
export const MAX_SHIPMENTS = 99;

/**
 * Pieces of a part priced to the tenth of a cent whose amount is whole cents: every count is a
 * multiple of this (1 for a whole-cent price, 2 for $0.155, 10 for $0.153).
 */
export function wholeCentStep(unitPriceMills: number | null | undefined): number {
  if (unitPriceMills == null || unitPriceMills % 10 === 0) return 1;
  return unitPriceMills % 5 === 0 ? 2 : unitPriceMills % 2 === 0 ? 5 : 10;
}

/** "BRK-114 Rev C, Mounting bracket": what the customer PDF names the part. */
export function invoiceLineDescription(
  line: Pick<InvoiceableLine, "partNumber" | "revision" | "description">,
) {
  const rev = line.revision?.trim();
  const desc = line.description?.replace(/\s+/g, " ").trim();
  const head = rev ? `${line.partNumber} Rev ${rev}` : line.partNumber;
  return (desc ? `${head}, ${desc}` : head).slice(0, QBO_LINE_DESCRIPTION_MAX);
}

/**
 * The message printed on the invoice: the customer's PO, the job's work order number and the quote
 * it came from. QuickBooks prints `CustomerMemo` on the customer's copy ("Message displayed on
 * invoice"), so the number on the traveler and the packing slip is the one the customer's
 * receiving dock and accounts payable see on the bill too.
 */
export function invoiceMemo(q: {
  quoteNumber: number;
  revNumber: number;
  poNumber: string | null;
  workOrderNumber?: string | null;
  /** A shipment's invoice: "Shipment 2." after the PO and work order. */
  shipment?: number | null;
}) {
  const po = q.poNumber?.replace(/\s+/g, " ").trim();
  const wo = q.workOrderNumber?.replace(/\s+/g, " ").trim();
  const parts = [
    po ? `Your PO ${po}.` : null,
    wo ? `Work order ${wo}.` : null,
    q.shipment != null ? `Shipment ${q.shipment}.` : null,
    `Per our quote ${quoteLabel(q.quoteNumber, q.revNumber)}.`,
  ];
  return parts
    .filter((p): p is string => p !== null)
    .join(" ")
    .slice(0, 1000);
}

export function planQuoteInvoice(
  lines: readonly InvoiceableLine[],
  picked: readonly InvoiceChoice[],
  accepted: ReadonlyArray<{ lineId: string; quantity: number }> | null,
): InvoicePlan {
  const byId = new Map(lines.map((l) => [l.id, l]));
  const pickedById = new Map<string, number>();
  const shippedById = new Map<string, number>();
  for (const c of picked) {
    const line = byId.get(c.lineId);
    if (!line) return { ok: false, error: "A quantity names a line not on this quote" };
    if (pickedById.has(c.lineId)) return { ok: false, error: `${line.partNumber} is picked twice` };
    pickedById.set(c.lineId, c.quantity);
    if (c.shipped !== undefined) shippedById.set(c.lineId, c.shipped);
  }

  const out: PlannedInvoiceLine[] = [];
  const leftOff: string[] = [];
  const missing: string[] = [];
  for (const line of lines) {
    const breaks = line.breaks ?? [];
    let quantity: number | undefined;
    let source: PlannedInvoiceLine["source"] = "picked";
    if (pickedById.has(line.id)) {
      quantity = pickedById.get(line.id);
    } else if (accepted) {
      quantity = accepted.find((c) => c.lineId === line.id)?.quantity ?? 0;
      source = "accepted";
    } else if (breaks.length === 1) {
      quantity = breaks[0]?.quantity;
      source = "only-break";
    }
    if (quantity === undefined) {
      if (breaks.length === 0) {
        return {
          ok: false,
          error: `${line.partNumber} has no price: finish the line before invoicing`,
        };
      }
      missing.push(line.partNumber);
      continue;
    }
    if (quantity === 0) {
      leftOff.push(line.partNumber);
      continue;
    }
    const b = breaks.find((x) => x.quantity === quantity);
    if (!b) {
      return {
        ok: false,
        error: `${line.partNumber} was not quoted at a quantity of ${quantity}; pick one of the quoted quantities, or revise the quote`,
      };
    }
    if (!breakTotalAddsUp(b)) {
      // The costing engine stores total = unit × quantity; anything else is not a price we made.
      return {
        ok: false,
        error: `${line.partNumber}'s stored price does not add up; re-price the quote`,
      };
    }
    const shipped = shippedById.get(line.id) ?? b.quantity;
    if (!Number.isSafeInteger(shipped) || shipped < 1) {
      return { ok: false, error: `${line.partNumber}: the pieces shipped must be 1 or more` };
    }
    if (shipped > b.quantity) {
      return {
        ok: false,
        error: `${line.partNumber}: ${shipped} shipped is more than the ${b.quantity} ordered; bill the order quantity, or revise the quote for the overrun`,
      };
    }
    if (shipped === b.quantity) {
      out.push({
        lineId: line.id,
        partNumber: line.partNumber,
        description: invoiceLineDescription(line),
        quantity: b.quantity,
        unitPriceCents: b.unitPriceCents,
        ...(b.unitPriceMills != null ? { unitPriceMills: b.unitPriceMills } : {}),
        totalCents: b.totalCents,
        source,
      });
      continue;
    }
    // A partial shipment: the ordered break's price each, for the pieces that ship now.
    const step = wholeCentStep(b.unitPriceMills);
    if (shipped % step !== 0) {
      return {
        ok: false,
        error: `${line.partNumber}: ${shipped} at the quoted price comes to a fraction of a cent; bill a multiple of ${step} pieces`,
      };
    }
    const totalCents =
      b.unitPriceMills != null ? (b.unitPriceMills * shipped) / 10 : b.unitPriceCents * shipped;
    out.push({
      lineId: line.id,
      partNumber: line.partNumber,
      description: partialLineDescription(line, shipped, b.quantity),
      quantity: shipped,
      unitPriceCents: b.unitPriceCents,
      ...(b.unitPriceMills != null ? { unitPriceMills: b.unitPriceMills } : {}),
      totalCents,
      source,
      ordered: b.quantity,
    });
  }
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Pick the quantity ordered for ${missing.join(", ")}: quoted at more than one quantity`,
      missing,
    };
  }
  if (out.length === 0)
    return { ok: false, error: "No part on this quote is picked for the invoice" };
  return {
    ok: true,
    lines: out,
    totalCents: out.reduce((s, l) => s + l.totalCents, 0),
    leftOff,
    partial: out.some((l) => l.ordered !== undefined),
  };
}

/**
 * "BRK-114 Rev C, Mounting bracket (60 of 100 ordered)": the customer's accounts payable matches
 * a short shipment to the PO line by the ordered quantity, so the invoice says it.
 */
function partialLineDescription(
  line: Pick<InvoiceableLine, "partNumber" | "revision" | "description">,
  shipped: number,
  ordered: number,
) {
  const tail = ` (${shipped} of ${ordered} ordered)`;
  return invoiceLineDescription(line).slice(0, QBO_LINE_DESCRIPTION_MAX - tail.length) + tail;
}

/**
 * Whether the shop's prices can go into this QuickBooks company: the company's home currency must
 * be the shop's. An unknown home currency is accepted only for a US-dollar shop (QuickBooks' own
 * default), never guessed for another.
 */
export function currencyMismatch(
  shopCurrency: string,
  homeCurrency: string | undefined,
): string | null {
  if (homeCurrency === undefined) {
    return shopCurrency === "USD"
      ? null
      : `Your QuickBooks company did not say its home currency, and this shop prices in ${shopCurrency}; nothing was sent`;
  }
  return homeCurrency === shopCurrency
    ? null
    : `Your QuickBooks company keeps its books in ${homeCurrency} and this shop prices in ${shopCurrency}; nothing was sent, since the amounts would land as ${homeCurrency}`;
}

// ---- The invoice as a QuickBooks Online import file (docs/QUICKBOOKS.md, "Without the connection") --
//
// QuickBooks Online imports invoices from a CSV (Settings > Import data > Invoices) and asks, on
// upload, which column is which and what date format the file uses. Intuit's help names the columns
// it needs: invoice number, customer, invoice date, due date and item amount, every line repeating
// its invoice's number, customer and dates; up to 1,000 rows and 100 invoices a file; no negative
// amounts; not available in a company that has set up sales tax. So the file is one row per billed
// line, money as plain decimals, dates as MM/DD/YYYY, and the same planned lines the API send uses.

export const INVOICE_CSV_HEADER = [
  "Invoice No",
  "Customer",
  "Invoice Date",
  "Due Date",
  "Product/Service",
  "Description",
  "Qty",
  "Rate",
  "Amount",
  "Message on invoice",
] as const;

/** QuickBooks' import takes at most 1,000 rows a file. */
export const QBO_IMPORT_MAX_ROWS = 1000;

/**
 * The due date the terms name, in days after the invoice date: "Net 30" is 30; 0 when the terms say
 * due on (or upon) receipt, COD or cash in advance; null when they name neither.
 */
export function termsDueDays(terms: string | null | undefined): number | null {
  const t = terms ?? "";
  const m = /\bnet\s*-?\s*(\d{1,3})\b/i.exec(t);
  const n = m ? Number(m[1]) : Number.NaN;
  if (Number.isInteger(n) && n >= 0 && n <= 365) return n;
  if (
    /\b(?:due\s+(?:up)?on\s+receipt|payable\s+(?:up)?on\s+receipt|c\.?o\.?d\.?|cash\s+(?:in\s+advance|on\s+delivery))(?![a-z])/i.test(
      t,
    )
  ) {
    return 0;
  }
  return null;
}

/**
 * The default due date, in days after the invoice date: "Net 30" in the quote terms; 0 when the
 * terms say due on (or upon) receipt, COD or cash in advance; else 30.
 */
export function dueDaysFromTerms(terms: string | null | undefined): number {
  return termsDueDays(terms) ?? 30;
}

/** "2026-11-28" -> "11/28/2026". */
export function usDate(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  // The pattern alone takes "2026-02-30", which Date.parse quietly rolls to 03/02: refuse it, so
  // the invoice date and the due date computed from it are always the same real day.
  const t = m ? Date.parse(`${day}T00:00:00Z`) : Number.NaN;
  if (!m || Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== day) {
    throw new Error(`not a calendar day: ${day}`);
  }
  return `${m[2]}/${m[3]}/${m[1]}`;
}

/** "2026-11-28" plus 30 days -> "2026-12-28" (calendar days: no time zone in play). */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole cents as a plain decimal: 123450 -> "1234.50". Refuses fractions and negatives. */
export const cents = (c: number) => {
  if (!Number.isInteger(c) || c < 0)
    throw new Error("an invoice amount must be whole, positive cents");
  return `${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;
};

/**
 * A line's unit price as QuickBooks' Rate (never rounded: the stored price exactly): "12.34", or
 * "0.153" for a part priced to the tenth of a cent.
 */
export const rate = (l: { unitPriceCents: number; unitPriceMills?: number | null }) => {
  if (l.unitPriceMills == null) return cents(l.unitPriceCents);
  const m = l.unitPriceMills;
  if (!Number.isInteger(m) || m < 0) throw new Error("a unit price must be whole, positive mills");
  return `${Math.floor(m / 1000)}.${String(m % 1000).padStart(3, "0")}`;
};

/** A CSV cell: quoted when needed, and a leading = + - @ made inert for spreadsheets. */
function cell(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export interface InvoiceCsvInput {
  docNumber: string;
  customer: string;
  /** The shop's calendar day, "YYYY-MM-DD". */
  invoiceDay: string;
  dueDays: number;
  memo: string;
  itemName: string;
  lines: readonly Pick<
    PlannedInvoiceLine,
    "description" | "quantity" | "unitPriceCents" | "unitPriceMills" | "totalCents"
  >[];
}

/** One invoice as QuickBooks import rows (CRLF, no BOM: the route adds one for Excel). */
export function invoiceImportCsv(inv: InvoiceCsvInput): string {
  return invoicesImportCsv([inv]);
}

/** QuickBooks' invoice import takes at most 100 invoices a file. */
export const QBO_IMPORT_MAX_INVOICES = 100;

/**
 * Several invoices in one QuickBooks import file: the header once, then each invoice's rows in
 * order, every row repeating its own invoice's number, customer and dates (how Intuit's import
 * tells invoices apart). Within QuickBooks' limits of 100 invoices and 1,000 rows, and no invoice
 * number twice (the import would merge the two into one invoice).
 */
export function invoicesImportCsv(invs: readonly InvoiceCsvInput[]): string {
  if (invs.length === 0) throw new Error("a file needs an invoice");
  if (invs.length > QBO_IMPORT_MAX_INVOICES) {
    throw new Error(`QuickBooks imports at most ${QBO_IMPORT_MAX_INVOICES} invoices a file`);
  }
  const lineCount = invs.reduce((n, inv) => n + inv.lines.length, 0);
  if (lineCount > QBO_IMPORT_MAX_ROWS) {
    throw new Error(`QuickBooks imports at most ${QBO_IMPORT_MAX_ROWS} rows a file`);
  }
  const seen = new Set<string>();
  const rows = [INVOICE_CSV_HEADER.map(cell).join(",")];
  for (const inv of invs) {
    if (seen.has(inv.docNumber)) throw new Error(`invoice ${inv.docNumber} is in the file twice`);
    seen.add(inv.docNumber);
    rows.push(...invoiceRows(inv));
  }
  return `${rows.join("\r\n")}\r\n`;
}

function invoiceRows(inv: InvoiceCsvInput): string[] {
  if (inv.lines.length === 0) throw new Error("an invoice needs a line");
  if (!Number.isInteger(inv.dueDays) || inv.dueDays < 0 || inv.dueDays > 365) {
    throw new Error("due days must be 0 to 365");
  }
  const customer = inv.customer.replace(/\s+/g, " ").trim().slice(0, 500);
  if (!customer) throw new Error("an invoice needs a customer");
  const invoiceDate = usDate(inv.invoiceDay);
  const due = addDays(inv.invoiceDay, inv.dueDays);
  const rows: string[] = [];
  for (const l of inv.lines) {
    if (!breakTotalAddsUp(l)) {
      throw new Error("a line's amount is not its quantity times its rate");
    }
    rows.push(
      [
        inv.docNumber,
        customer,
        invoiceDate,
        usDate(due),
        inv.itemName,
        l.description,
        String(l.quantity),
        rate(l),
        cents(l.totalCents),
        inv.memo,
      ]
        .map(cell)
        .join(","),
    );
  }
  return rows;
}
