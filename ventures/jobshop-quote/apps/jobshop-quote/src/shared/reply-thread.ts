// A reply in an emailed RFQ's thread ("here's the STEP file", "add qty 200"): what it adds to
// the RFQ it answers (services/inbound). Pure, so the rules are unit tested here.
import { messageIdsIn } from "./quote-email";

/**
 * The Message-IDs a reply names as its parents (References, then In-Reply-To), newest first, so
 * the nearest RFQ in the thread is found before the thread's root.
 */
export function parentMessageIds(
  references: string | null | undefined,
  inReplyTo: string | null | undefined,
): string[] {
  const direct = messageIdsIn(inReplyTo);
  const chain = messageIdsIn(references).reverse();
  return [...new Set([...direct, ...chain])].slice(0, 40);
}

/** The domain of an address, lower case; null without one. */
export function domainOf(address: string | null | undefined): string | null {
  const a = address?.trim().toLowerCase() ?? "";
  const at = a.lastIndexOf("@");
  return at > 0 && at < a.length - 1 ? a.slice(at + 1) : null;
}

/**
 * Whether a reply may be added to an RFQ first emailed from `rfqFrom`: one of its sender addresses
 * shares that address's domain (the buyer, or a colleague at the same company). Anyone else who
 * replies on the thread gets an RFQ of their own, as before.
 */
export function sameSender(rfqFrom: string | null, senders: (string | null)[]): boolean {
  const want = domainOf(rfqFrom);
  return want !== null && senders.some((s) => domainOf(s) === want);
}

const REPLY_HEADER = [
  /^on .{1,300}\bwrote:\s*$/i, // Gmail, Apple Mail, Thunderbird
  /^-{2,}\s*(?:original|forwarded) message\s*-{2,}\s*$/i, // Outlook, Gmail forwards
];
/** Outlook's quoted header block: "From: ..." with "Sent:" or "Date:" within the next lines. */
const isOutlookBlock = (lines: string[], i: number) =>
  /^from:\s/i.test(lines[i]?.trim() ?? "") &&
  lines.slice(i + 1, i + 4).some((l) => /^(?:sent|date):\s/i.test(l.trim()));

/**
 * The new part of a reply's text: everything above the quoted earlier message ("On ... wrote:",
 * "-----Original Message-----", an Outlook "From: / Sent:" block) with ">" quoted lines dropped. The RFQ
 * already holds the earlier message, so only what the buyer just wrote is added.
 */
export function newReplyText(text: string): string {
  const out: string[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const [i, line] of lines.entries()) {
    const t = line.trim();
    if (REPLY_HEADER.some((re) => re.test(t)) || isOutlookBlock(lines, i)) break;
    if (t.startsWith(">")) continue;
    out.push(line);
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
