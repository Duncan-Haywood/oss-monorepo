// The new part of a reply in an emailed RFQ's thread ("qty is now 200", "see rev C"): what the buyer
// just wrote, without the quoted earlier message the RFQ already holds (services/inbound). Pure, so
// the rules are unit tested beside it. First written on an unmerged branch (commit 9b009571b).

const REPLY_HEADER = [
  /^on .{1,300}\bwrote:\s*$/i, // Gmail, Apple Mail, Thunderbird
  /^-{2,}\s*(?:original|forwarded) message\s*-{2,}\s*$/i, // Outlook, Gmail forwards
];

/** Gmail wraps a long "On <date> <name> <address>" line, leaving "wrote:" alone on the next. */
const isWrappedHeader = (lines: string[], i: number) =>
  /^on\s.{1,300}$/i.test(lines[i]?.trim() ?? "") &&
  /^.{0,80}\bwrote:\s*$/i.test(lines[i + 1]?.trim() ?? "");

/** Outlook's quoted header block: "From: ..." with "Sent:" or "Date:" within the next lines. */
const isOutlookBlock = (lines: string[], i: number) =>
  /^from:\s/i.test(lines[i]?.trim() ?? "") &&
  lines.slice(i + 1, i + 4).some((l) => /^(?:sent|date):\s/i.test(l.trim()));

/**
 * Everything above the quoted earlier message ("On ... wrote:", "-----Original Message-----", an
 * Outlook "From: / Sent:" block), with ">" quoted lines dropped and blank runs collapsed.
 */
export function newReplyText(text: string): string {
  const out: string[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const [i, line] of lines.entries()) {
    const t = line.trim();
    if (
      REPLY_HEADER.some((re) => re.test(t)) ||
      isWrappedHeader(lines, i) ||
      isOutlookBlock(lines, i)
    ) {
      break;
    }
    if (t.startsWith(">")) continue;
    out.push(line);
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
