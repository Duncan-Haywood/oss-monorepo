// The name a cost or purchase order imported from QuickBooks is saved under (docs/QUICKBOOKS.md,
// "Job costs from QuickBooks"). QuickBooks' own spelling is the last resort: a vendor this company
// already saved from QuickBooks keeps the name saved here (renamed by hand, or merged on the Subs
// and suppliers page), matched by QuickBooks' vendor id, which survives a rename in QuickBooks; a
// vendor new to the import takes the spelling already on the company's purchase orders and
// subcontracts when it is the same company ("ABC Supply" for "abc supply, inc.").

import { knownSpelling } from "./estimate";

/** "<realm>:<vendor id>", or null when the line names no vendor id (a payee that is not a vendor). */
export function qboVendorRef(realmId: string, vendorId: string | undefined | null): string | null {
  return vendorId ? `${realmId}:${vendorId}` : null;
}

const tidy = (s: string | undefined | null) => (s ?? "").trim().replace(/\s+/g, " ");

/**
 * The vendor name to save: the name already saved for that QuickBooks vendor id, else the company's
 * spelling of the same company, else QuickBooks' spelling. Null when QuickBooks names no vendor and
 * none is saved.
 */
export function importedVendorName(
  booksName: string | undefined | null,
  savedForId: string | undefined | null,
  known: readonly string[],
): string | null {
  const saved = tidy(savedForId);
  if (saved) return saved;
  const books = tidy(booksName);
  if (!books) return null;
  return knownSpelling(books, known) ?? books;
}

/** The saved name when it differs from QuickBooks' spelling (shown beside the line), else null. */
export function savedAs(booksName: string | undefined | null, saved: string | null): string | null {
  return saved && saved !== tidy(booksName) ? saved : null;
}

/** The line under a QuickBooks line not yet imported whose vendor will be saved under another name. */
export function savedAsNote(l: { savedAs: string | null; imported: unknown }): string | null {
  return l.savedAs && !l.imported ? `Imported as ${l.savedAs}, the name on your jobs` : null;
}
