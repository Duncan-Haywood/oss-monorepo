// A customer's payment terms (services/customer-terms.ts), saved once on the Customers page and used
// by every QuickBooks invoice to that customer.
//
// Rules:
// - Remembered per customer, keyed like the saved addresses and QuickBooks names (`customerKey`).
// - One line of at most 31 characters, the length of a QuickBooks Terms list name, so the same text
//   goes into the Desktop TERMS column unchanged. Control and bidi characters become spaces; too
//   long is refused, never cut. Blank forgets the terms.
// - The invoice's due days come from the terms ("Net 45" is 45; "Due on receipt" and COD are 0).
//   Terms that name no days ("2% 10th Prox") keep the card's own due days and are still written
//   as the Desktop terms name.
// - The shop's quote terms stay the default for a customer with nothing saved.
import { termsDueDays } from "./qbo-invoice";
import { cleanText } from "./shipment";

export const MAX_CUSTOMER_TERMS_LENGTH = 31;

export interface CustomerTermsDto {
  /** The quote's customer company the terms are saved under. */
  company: string;
  /** null when none are saved. */
  terms: string | null;
  /** Days until due the terms name; null when they name none. */
  dueDays: number | null;
  /** ISO time of the last save; null when none is saved. */
  updatedAt: string | null;
}

export class TermsError extends Error {}

/** The typed terms cleaned to one line; "" forgets them. Too long is refused. */
export function parseCustomerTerms(text: string): string {
  const t = cleanText(text);
  if (t.length > MAX_CUSTOMER_TERMS_LENGTH) {
    throw new TermsError(
      `Payment terms are at most ${MAX_CUSTOMER_TERMS_LENGTH} characters, as QuickBooks names them (e.g. "Net 30")`,
    );
  }
  return t;
}

/**
 * The due days and Desktop terms name an invoice to this customer uses: the saved terms when there
 * are some (their days when they name any, else `fallbackDays`), else the fallback and no name.
 */
export function invoiceTerms(
  saved: string | null | undefined,
  fallbackDays: number,
  fallbackTerms?: string | undefined,
): { dueDays: number; terms: string | undefined } {
  if (!saved) return { dueDays: fallbackDays, terms: fallbackTerms };
  return { dueDays: termsDueDays(saved) ?? fallbackDays, terms: saved };
}
