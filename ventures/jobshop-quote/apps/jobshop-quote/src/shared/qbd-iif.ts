// A won quote as a QuickBooks Desktop invoice: an IIF file for File > Utilities > Import > IIF Files
// (docs/QUICKBOOKS.md, "QuickBooks Desktop"). Pure: the worker plans the lines exactly as for the
// QuickBooks Online send and the import CSV (planQuoteInvoice), and this writes them out.
//
// The format, from Intuit's IIF overview and the invoice examples on Intuit's community forum
// (read 2026-11-30, links in docs/QUICKBOOKS.md):
// - tab-separated; three header rows (!TRNS, !SPL, !ENDTRNS) name the columns, then each invoice is
//   one TRNS row, one SPL row per line, and an ENDTRNS row;
// - the TRNS row posts the invoice total to Accounts Receivable as a positive amount; each SPL row
//   posts its line to an income account as a negative amount with a negative quantity and a
//   positive price, and the rows must add up to zero to the cent, or QuickBooks refuses the
//   transaction as out of balance;
// - every SPL row carries the TRNS row's date (QuickBooks error 11091 otherwise);
// - a customer, item or account name QuickBooks does not have is added to that list on import, so
//   the names are written exactly as the shop's books spell them, never shortened;
// - TERMS on the TRNS row names an entry of the company's Terms list ("Net 30"); it sets the
//   invoice's terms but not its due date, which an imported invoice takes only from DUEDATE, so
//   both are written (header order from the invoice example on Intuit's community, read
//   2026-12-01, link in docs/QUICKBOOKS.md, "Payment terms").
//
// - ADDR1 to ADDR4 on the TRNS row are the invoice's bill-to address (the same example's header,
//   `... ADDR4 DUEDATE TERMS ...`): the company, then the customer's saved address lines.
//
// QuickBooks Desktop reads an IIF file as Windows ANSI, so the route sends `toWindows1252` bytes.

import { breakTotalAddsUp } from "./costing";
import { addDays, cents, type PlannedInvoiceLine, rate, usDate } from "./qbo-invoice";

/** QuickBooks Desktop's longest names: 41 characters for a customer, 31 for an item or account. */
export const QBD_LIMITS = {
  customer: 41,
  item: 31,
  account: 31,
  terms: 31,
  docNumber: 11,
} as const;

export const QBD_DEFAULTS = {
  arAccount: "Accounts Receivable",
  incomeAccount: "Sales",
  item: "Machined parts",
} as const;

const TRNS_HEADER = [
  "!TRNS",
  "TRNSID",
  "TRNSTYPE",
  "DATE",
  "ACCNT",
  "NAME",
  "AMOUNT",
  "DOCNUM",
  "MEMO",
  "CLEAR",
  "TOPRINT",
  "ADDR1",
  "ADDR2",
  "ADDR3",
  "ADDR4",
  "DUEDATE",
  "TERMS",
];

/** The TRNS row's bill-to columns: ADDR1 to ADDR4, as in the invoice example cited above. */
export const QBD_ADDRESS_LINES = 4;
const SPL_HEADER = [
  "!SPL",
  "SPLID",
  "TRNSTYPE",
  "DATE",
  "ACCNT",
  "NAME",
  "AMOUNT",
  "DOCNUM",
  "MEMO",
  "CLEAR",
  "QNTY",
  "PRICE",
  "INVITEM",
];

export interface InvoiceIifInput {
  docNumber: string;
  /** The customer exactly as the shop's QuickBooks customer list names it. */
  customer: string;
  /** The shop's calendar day, "YYYY-MM-DD". */
  invoiceDay: string;
  dueDays: number;
  memo: string;
  itemName: string;
  incomeAccount: string;
  arAccount?: string;
  /**
   * The payment terms as the company's Terms list names them ("Net 30", "Due on receipt"); blank
   * or omitted writes none, and the invoice still carries its due date.
   */
  terms?: string | undefined;
  /**
   * The invoice's bill-to block, company first (`invoiceAddressLines`), at most
   * QBD_ADDRESS_LINES lines; empty or omitted leaves the columns blank (what Desktop then
   * shows has not been checked in a real company file).
   */
  billTo?: readonly string[] | undefined;
  lines: readonly Pick<
    PlannedInvoiceLine,
    "description" | "quantity" | "unitPriceCents" | "unitPriceMills" | "totalCents"
  >[];
}

/**
 * A field: tabs and line breaks become spaces (they would split the row), a double quote becomes
 * two apostrophes (QuickBooks reads a quote as the start of a quoted field), and a leading
 * = + - @ that is not a number gets an apostrophe, so the file opened in Excel computes nothing.
 */
export function iifField(v: string): string {
  const flat = v
    .replace(/[\t\r\n]+/g, " ")
    .replace(/"/g, "''")
    .trim();
  return /^[=+\-@\t\r]/.test(flat) && !/^-?\d+(\.\d+)?$/.test(flat) ? `'${flat}` : flat;
}

/** A list name checked against QuickBooks Desktop's limit, never shortened (it would be a new name). */
function listName(kind: keyof typeof QBD_LIMITS, label: string, v: string): string {
  const name = iifField(v.replace(/\s+/g, " "));
  if (!name) throw new Error(`the ${label} is empty`);
  if (name.length > QBD_LIMITS[kind]) {
    throw new Error(
      `QuickBooks Desktop takes at most ${QBD_LIMITS[kind]} characters for the ${label}; "${name}" has ${name.length}: give the name your books use`,
    );
  }
  // A colon is QuickBooks' "sub-item of" / "subaccount of" / "job of": kept, as the books spell it.
  return name;
}

/** One invoice as a QuickBooks Desktop IIF file (CRLF lines, tab-separated). */
export function invoiceIif(inv: InvoiceIifInput): string {
  return invoicesIif([inv]);
}

/** The most invoices one batch file carries (the same cap as the Online import's file). */
export const QBD_BATCH_MAX_INVOICES = 100;

/**
 * Several invoices in one IIF file: the !TRNS/!SPL/!ENDTRNS header once, then one
 * TRNS ... SPL ... ENDTRNS block per invoice, each balanced on its own. No invoice number twice.
 */
export function invoicesIif(invs: readonly InvoiceIifInput[]): string {
  if (invs.length === 0) throw new Error("a file needs an invoice");
  if (invs.length > QBD_BATCH_MAX_INVOICES) {
    throw new Error(`one file carries at most ${QBD_BATCH_MAX_INVOICES} invoices`);
  }
  const seen = new Set<string>();
  const rows: string[][] = [TRNS_HEADER, SPL_HEADER, ["!ENDTRNS"]];
  for (const inv of invs) {
    const block = invoiceBlock(inv);
    const doc = block[0]?.[7] ?? "";
    if (seen.has(doc)) throw new Error(`invoice ${doc} is in the file twice`);
    seen.add(doc);
    rows.push(...block);
  }
  return `${rows.map((r) => r.join("\t")).join("\r\n")}\r\n`;
}

/** One invoice's TRNS, SPL and ENDTRNS rows. */
function invoiceBlock(inv: InvoiceIifInput): string[][] {
  if (inv.lines.length === 0) throw new Error("an invoice needs a line");
  if (!Number.isInteger(inv.dueDays) || inv.dueDays < 0 || inv.dueDays > 365) {
    throw new Error("due days must be 0 to 365");
  }
  const docNumber = listName("docNumber", "invoice number", inv.docNumber);
  const customer = listName("customer", "customer name", inv.customer);
  const item = listName("item", "item name", inv.itemName);
  const income = listName("account", "income account", inv.incomeAccount);
  const ar = listName("account", "receivables account", inv.arAccount ?? QBD_DEFAULTS.arAccount);
  const date = usDate(inv.invoiceDay);
  const due = usDate(addDays(inv.invoiceDay, inv.dueDays));
  const memo = iifField(inv.memo).slice(0, 4000);
  const terms = inv.terms?.trim() ? listName("terms", "terms", inv.terms) : "";
  const billTo = (inv.billTo ?? []).map(iifField).filter(Boolean);
  if (billTo.length > QBD_ADDRESS_LINES) {
    throw new Error(`the bill-to address is at most ${QBD_ADDRESS_LINES} lines in an IIF file`);
  }
  const addr = Array.from({ length: QBD_ADDRESS_LINES }, (_, i) => billTo[i] ?? "");

  let total = 0;
  const spl: string[][] = [];
  for (const l of inv.lines) {
    if (!breakTotalAddsUp(l)) throw new Error("a line's amount is not its quantity times its rate");
    if (!Number.isSafeInteger(l.quantity) || l.quantity <= 0) {
      throw new Error("a line's quantity must be a whole, positive number");
    }
    total += l.totalCents;
    spl.push([
      "SPL",
      "",
      "INVOICE",
      date,
      income,
      customer,
      `-${cents(l.totalCents)}`,
      docNumber,
      iifField(l.description).slice(0, 4000),
      "N",
      `-${l.quantity}`,
      rate(l),
      item,
    ]);
  }
  if (!Number.isSafeInteger(total)) throw new Error("the invoice total is too large");
  const trns = [
    "TRNS",
    "",
    "INVOICE",
    date,
    ar,
    customer,
    cents(total),
    docNumber,
    memo,
    "N",
    "N",
    ...addr,
    due,
    terms,
  ];
  return [trns, ...spl, ["ENDTRNS"]];
}

/** Windows-1252's bytes 0x80-0x9F, by the character each stands for. */
const CP1252_HIGH: Record<number, number> = {
  8364: 0x80,
  8218: 0x82,
  402: 0x83,
  8222: 0x84,
  8230: 0x85,
  8224: 0x86,
  8225: 0x87,
  710: 0x88,
  8240: 0x89,
  352: 0x8a,
  8249: 0x8b,
  338: 0x8c,
  381: 0x8e,
  8216: 0x91,
  8217: 0x92,
  8220: 0x93,
  8221: 0x94,
  8226: 0x95,
  8211: 0x96,
  8212: 0x97,
  732: 0x98,
  8482: 0x99,
  353: 0x9a,
  8250: 0x9b,
  339: 0x9c,
  382: 0x9e,
  376: 0x9f,
};

/**
 * The file as Windows-1252 bytes, the encoding QuickBooks Desktop reads IIF in. A character the
 * code page lacks becomes "?" (QuickBooks could not store it either); none of the numbers can.
 */
export function toWindows1252(text: string): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0x3f;
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) out.push(c);
    else out.push(CP1252_HIGH[c] ?? 0x3f);
  }
  return new Uint8Array(out);
}

/**
 * The name QuickBooks Desktop's own Terms list gives these due days, for a placeholder the
 * estimator can accept: "Due on receipt" for 0, "Net 15", "Net 30" and so on. The shop's list
 * may name them otherwise, so it is only ever a suggestion, never written unasked.
 */
export function suggestedTermsName(dueDays: number): string {
  return dueDays === 0 ? "Due on receipt" : `Net ${dueDays}`;
}
