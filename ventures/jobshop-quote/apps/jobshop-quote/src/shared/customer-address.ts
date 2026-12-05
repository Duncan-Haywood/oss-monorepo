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
import { cleanText, MAX_SHIP_TO_LINE_LENGTH, MAX_SHIP_TO_LINES } from "./shipment";

export const MAX_ADDRESS_LINES = MAX_SHIP_TO_LINES;
export const MAX_ADDRESS_LINE_LENGTH = MAX_SHIP_TO_LINE_LENGTH;

export interface CustomerAddressDto {
  /** The quote's customer company the address is saved under. */
  company: string;
  billTo: string[];
  /** Empty when deliveries go to the bill-to address. */
  shipTo: string[];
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

/** Where the parts go: the ship-to when one is saved, else the bill-to. */
export function deliveryLines(address: Pick<CustomerAddressDto, "billTo" | "shipTo">): string[] {
  return address.shipTo.length > 0 ? address.shipTo : address.billTo;
}

/** The packing slip's ship-to block: the company, "Attn:" the contact, then the address lines. */
export function shipToBlock(
  company: string,
  contact: string | null,
  lines: readonly string[],
): string[] {
  return [company, ...(contact ? [`Attn: ${contact}`] : []), ...lines];
}

/**
 * The bill-to (or ship-to) block for a QuickBooks invoice: the company on the first line, then the
 * saved address lines, in at most `maxLines` lines (QuickBooks Online's `BillAddr` has Line1 to
 * Line5; the Desktop IIF file writes ADDR1 to ADDR4). Lines past the last slot are joined onto it
 * with ", " rather than dropped, so a city and ZIP are never lost. No saved lines: none at all, so the
 * invoice is sent without an address of ours.
 */
export function invoiceAddressLines(
  company: string,
  lines: readonly string[],
  maxLines: number,
): string[] {
  const kept = lines.map((l) => l.trim()).filter(Boolean);
  if (kept.length === 0) return [];
  const all = [company.replace(/\s+/g, " ").trim(), ...kept].filter(Boolean);
  if (all.length <= maxLines) return all;
  return [...all.slice(0, maxLines - 1), all.slice(maxLines - 1).join(", ")];
}
