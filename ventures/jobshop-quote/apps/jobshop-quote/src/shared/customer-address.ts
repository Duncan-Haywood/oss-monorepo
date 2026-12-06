// A customer's saved bill-to and ship-to address (services/customer-addresses.ts), typed once on a
// quote and used on every later quote and packing slip for that customer.
//
// Rules:
// - Remembered per customer, keyed like the QuickBooks names (`customerKey`: the quote's company,
//   whitespace collapsed and case folded), so every quote to "Acme Inc" shares one address.
// - The lines are the street, city, state and ZIP: the company name (and "Attn:" contact) print
//   above them, so they are not typed again.
// - At most 5 lines of 70 characters each, the packing slip's limits; control and bidi characters
//   become spaces and blank lines are dropped. Too many or too long is refused, never cut.
// - Ship-to blank means "same as bill-to".
// - Several ship-to addresses (a second plant, a plater's dock, a receiving warehouse) are typed in
//   the one field with a blank line between them, at most MAX_SHIP_TOS; the first is the default the
//   packing slip uses, and the slip can pick another. Stored in the same `ship_to` column, addresses
//   joined by an empty line, so a row saved before holds one address and reads the same.
import { cleanText, MAX_SHIP_TO_LINE_LENGTH, MAX_SHIP_TO_LINES } from "./shipment";

export const MAX_ADDRESS_LINES = MAX_SHIP_TO_LINES;
export const MAX_ADDRESS_LINE_LENGTH = MAX_SHIP_TO_LINE_LENGTH;
/** Saved delivery addresses per customer. */
export const MAX_SHIP_TOS = 10;

export interface CustomerAddressDto {
  /** The quote's customer company the address is saved under. */
  company: string;
  billTo: string[];
  /** The default delivery address (the first of `shipTos`); empty when deliveries go to the bill-to. */
  shipTo: string[];
  /** Every saved delivery address, the default first; empty when deliveries go to the bill-to. */
  shipTos: string[][];
  /** ISO time of the last save; null when none is saved. */
  updatedAt: string | null;
}

export class AddressError extends Error {}

/** Newline-separated text as address lines; `label` names the field in the error. */
export function parseAddressLines(text: string, label: string): string[] {
  const lines = text.split(/\r?\n/).map(cleanText).filter(Boolean);
  if (lines.length > MAX_ADDRESS_LINES)
    throw new AddressError(`The ${label} address is at most ${MAX_ADDRESS_LINES} lines`);
  if (lines.some((l) => l.length > MAX_ADDRESS_LINE_LENGTH))
    throw new AddressError(`Each ${label} line is at most ${MAX_ADDRESS_LINE_LENGTH} characters`);
  return lines;
}

/**
 * Ship-to text as addresses: a blank line starts the next one. Each address follows
 * `parseAddressLines`; more than MAX_SHIP_TOS is refused, never cut.
 */
export function parseShipTos(text: string): string[][] {
  const blocks = text.split(/\r?\n[ \t\u00a0]*\r?\n/).filter((b) => b.trim() !== "");
  if (blocks.length > MAX_SHIP_TOS)
    throw new AddressError(`At most ${MAX_SHIP_TOS} ship-to addresses per customer`);
  return blocks
    .map((b, i) => parseAddressLines(b, blocks.length > 1 ? `ship-to ${i + 1}` : "ship-to"))
    .filter((lines) => lines.length > 0);
}

/** The stored form: lines joined by a newline, addresses by an empty line. */
export function formatShipTos(addresses: readonly (readonly string[])[]): string {
  return addresses.map((lines) => lines.join("\n")).join("\n\n");
}

/** The stored ship-to column back as addresses (a row saved before 2026-12-03 is one address). */
export function readShipTos(stored: string): string[][] {
  if (stored === "") return [];
  return stored
    .split("\n\n")
    .map((block) => block.split("\n").filter(Boolean))
    .filter((lines) => lines.length > 0);
}

/**
 * Where the parts go: saved ship-to `index` (0, the default, when not given), else the bill-to.
 * An index past the saved addresses is null, so a stale link never ships to the wrong dock.
 */
export function deliveryLines(
  address: Pick<CustomerAddressDto, "billTo" | "shipTos">,
  index = 0,
): string[] | null {
  if (index === 0) return address.shipTos[0] ?? address.billTo;
  return address.shipTos[index] ?? null;
}

/** A short name for a saved ship-to in a picker: its first two lines. */
export function shipToLabel(lines: readonly string[]): string {
  return lines.slice(0, 2).join(", ");
}

/** The packing slip's ship-to block: the company, "Attn:" the contact, then the address lines. */
export function shipToBlock(
  company: string,
  contact: string | null,
  lines: readonly string[],
): string[] {
  return [company, ...(contact ? [`Attn: ${contact}`] : []), ...lines];
}

/** The most lines a QuickBooks bill-to holds: Online's `BillAddr.Line1`-`Line5`, Desktop IIF `ADDR1`-`ADDR5`. */
export const INVOICE_BILL_TO_LINES = 5;

/**
 * The QuickBooks invoice's bill-to lines: the customer company over the saved bill-to, as the quote
 * PDF's "Prepared for" prints it; the saved lines alone when the company would make a sixth line.
 * Empty when no bill-to is saved, so the invoice is written without one and QuickBooks keeps its
 * own (Online fills in the customer's billing address).
 */
export function invoiceBillTo(company: string, billTo: readonly string[]): string[] {
  if (billTo.length === 0) return [];
  const name = company.replace(/\s+/g, " ").trim();
  const withName = name ? [name, ...billTo] : [...billTo];
  return withName.length <= INVOICE_BILL_TO_LINES
    ? withName
    : billTo.slice(0, INVOICE_BILL_TO_LINES);
}

/**
 * The QuickBooks Online invoice's ship-to lines (`ShipAddr`): the company over where the parts go,
 * the default saved ship-to, else the bill-to, the same rule as the packing slip (`deliveryLines`), with
 * the company dropped when it would make a sixth line. Empty when neither is saved, so QuickBooks
 * keeps the customer's own shipping address.
 */
export function invoiceShipTo(
  company: string,
  address: Pick<CustomerAddressDto, "billTo" | "shipTos">,
): string[] {
  // The default (first) saved ship-to; index 0 always resolves, to the bill-to when none is saved.
  return invoiceBillTo(company, deliveryLines(address) ?? []);
}
