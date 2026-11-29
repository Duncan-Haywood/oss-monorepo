// "New since the last read": what reached an RFQ after the AI (or the rule reader) last read it.
// A later email in the thread (services/rfq `addFollowUp`) appends its text to the RFQ's email text
// and stores its files, and "Re-extract" replaces only unconfirmed AI parts: confirmed and
// hand-entered parts are kept as the estimator left them. So a buyer's "make that 200 pcs" can land
// after the estimator confirmed the part at 100, and a re-read will not change it. This says what
// is new and which kept parts to check against it. Pure, so the rules are unit tested beside it.

export interface SinceReadPart {
  partNumber: string | null;
  origin: string;
  confirmed: boolean;
}

export interface SinceRead {
  /** The email text added after the last read (later replies in the thread); "" for none. */
  text: string;
  /** Files stored after the last read. */
  fileNames: string[];
  /** Parts a re-read keeps as they are (confirmed, or entered by hand): check them by eye. */
  keptParts: string[];
}

/**
 * What arrived since the last read, or null when nothing did or the RFQ was never read.
 * `readBodyChars` is the email text's length the last read saw (null for an RFQ read before that
 * was recorded: its text cannot be split, so only files count). The email text only grows by
 * appending (a later email) or is cleared, which resets the mark to 0, so the new part is the tail.
 */
export function sinceLastRead(input: {
  extractedAt: Date | null;
  readBodyChars: number | null;
  bodyText: string;
  files: readonly { fileName: string; createdAt: Date }[];
  parts: readonly SinceReadPart[];
}): SinceRead | null {
  const { extractedAt, readBodyChars, bodyText } = input;
  if (!extractedAt) return null;
  const text =
    readBodyChars != null && bodyText.length > readBodyChars
      ? bodyText.slice(readBodyChars).trim()
      : "";
  const at = extractedAt.getTime();
  const fileNames = input.files.filter((f) => f.createdAt.getTime() > at).map((f) => f.fileName);
  if (!text && fileNames.length === 0) return null;
  const keptParts = input.parts.flatMap((p, i) =>
    p.confirmed || p.origin !== "llm" ? [p.partNumber?.trim() || `Part ${i + 1}`] : [],
  );
  return { text, fileNames, keptParts };
}
