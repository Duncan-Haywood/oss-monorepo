// Backcharge response: sort the items of one GC backcharge into accepted, disputed and waiting on
// backup, say what the subcontractor should check before answering, and draft the written reply.
//
// Inputs are typed by a person: one item per line, "amount, what the GC charged for, response",
// where the response is "accept", "accept 600" (part of it), "dispute" or "dispute: reason", or
// "backup" (ask for the backup first; the default when the response is left off). Pure functions,
// no I/O. Money is cents. The tool reads no subcontract: every finding says to check the clause.
import { fmt, toCents } from "./calc.mjs";

const lines = (text) =>
  String(text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

// Same field rule as shortpay.mjs: a tab, or ", " / "; " (a bare comma is a thousands separator).
const fields = (line) => (line.includes("\t") ? line.split("\t") : line.split(/,\s+|;\s*/)).map((s) => s.trim());

const RESPONSE = /^(accept|agree|dispute|reject|backup|back-up|ask)\b\s*:?\s*(.*)$/i;

/** Parse "amount, description, response" lines. Returns { items, errors }. */
export function parseItems(text) {
  const items = [];
  const errors = [];
  lines(text).forEach((line, i) => {
    const [amount, ...rest] = fields(line);
    const cents = toCents(amount);
    if (!Number.isFinite(cents) || cents <= 0) {
      errors.push(`Line ${i + 1}: "${amount}" is not an amount.`);
      return;
    }
    let response = "backup";
    let note = "";
    let acceptCents = 0;
    // The response is the first field after the description that starts with a response word;
    // a dispute's reason may itself hold "; " or ", ", so everything after it is the reason.
    let at = rest.findIndex((f, j) => j >= 1 && RESPONSE.test(f));
    if (at < 0 && rest.length === 1 && RESPONSE.test(rest[0])) at = 0;
    const last = at >= 0 ? RESPONSE.exec(rest[at]) : null;
    if (last) {
      const after = rest.splice(at).slice(1);
      const word = last[1].toLowerCase();
      const tail = [last[2].trim(), ...after].filter(Boolean).join(", ");
      if (word === "accept" || word === "agree") {
        const part = tail ? toCents(tail) : cents;
        if (!Number.isFinite(part) || part <= 0) {
          errors.push(`Line ${i + 1}: "${tail}" is not an amount to accept.`);
          return;
        }
        if (part > cents) {
          errors.push(`Line ${i + 1}: accepting ${fmt(part)} of a ${fmt(cents)} charge.`);
          return;
        }
        response = part === cents ? "accept" : "partial";
        acceptCents = part;
      } else if (word === "dispute" || word === "reject") {
        response = "dispute";
        note = tail;
      } else {
        response = "backup";
      }
    }
    items.push({ cents, description: rest.join(", ") || "no description given", response, acceptCents, note });
  });
  return { items, errors };
}

const addDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * The review.
 * items: parsed list.
 * notice: did the GC give written notice of the problem before doing or hiring the work itself?
 *   "yes" | "no" | "unknown". cure: was there a chance to fix it first? same values.
 * backup: did the GC send its backup (hours, rates, invoices, photos)? "yes" | "no".
 * received: the day the backcharge arrived (YYYY-MM-DD), respondDays: the days the subcontract
 *   gives to answer (blank when it names none or you have not looked).
 */
export function review({ items = [], notice = "unknown", cure = "unknown", backup = "no", received = "", respondDays = "" }) {
  const errors = [];
  if (!items.length) errors.push("Enter at least one backcharge item: amount, what it is for, and your response.");
  if (received && !/^\d{4}-\d{2}-\d{2}$/.test(received)) errors.push("Enter the day it arrived as YYYY-MM-DD.");
  const daysTyped = String(respondDays ?? "").trim() !== "";
  const daysText = String(respondDays ?? "").trim();
  const days = /^\d+$/.test(daysText) ? Number(daysText) : daysTyped ? NaN : null;
  if (daysTyped && !(days > 0 && days <= 365)) errors.push("Days to respond must be a whole number from 1 to 365.");
  if (errors.length) return { errors };

  let claimed = 0, accepted = 0, disputed = 0, pending = 0;
  for (const it of items) {
    claimed += it.cents;
    if (it.response === "accept" || it.response === "partial") {
      accepted += it.acceptCents;
      disputed += it.cents - it.acceptCents;
    } else if (it.response === "dispute") disputed += it.cents;
    else pending += it.cents;
  }
  const respondBy = received && days ? addDays(received, days) : "";

  const findings = [];
  if (respondBy)
    findings.push({
      level: "high",
      text: `Answer in writing by ${respondBy} (${days} days from ${received}). Some subcontracts treat a backcharge you do not answer in time as accepted.`,
    });
  else
    findings.push({
      level: "medium",
      text: "Check your subcontract for a deadline to answer a backcharge, and answer in writing either way: a backcharge nobody disputes in writing is hard to dispute later.",
    });
  if (notice === "no")
    findings.push({
      level: "high",
      text: "You had no written notice before the GC did or hired the work. Many backcharge clauses require notice, and often a period to fix the problem, before the GC may charge you for it. Read yours and quote it in the reply if it does.",
    });
  else if (cure === "no")
    findings.push({
      level: "high",
      text: "You were told, but not given a chance to fix it yourself before the GC did. Check whether your backcharge clause gives you a period to cure; your own crew is usually cheaper than the GC's rates plus markup.",
    });
  else if (notice === "unknown")
    findings.push({
      level: "medium",
      text: "Find out whether the GC gave written notice before it did the work: an email, a daily report entry, a meeting note. The backcharge clause usually turns on it.",
    });
  if (backup !== "yes" && accepted + disputed < claimed)
    findings.push({
      level: "medium",
      text: `Ask for the backup before agreeing to ${fmt(pending)}: dated hours by worker, the rates and any markup, invoices for material or equipment, and photos of the work before and after.`,
    });
  if (disputed > 0)
    findings.push({
      level: "medium",
      text: `${fmt(disputed)} is disputed. If the GC takes it off a payment anyway, it is still owed until settled: track it as a disputed balance, not a write-off, and do not sign an unconditional waiver that covers it.`,
    });
  if (accepted > 0)
    findings.push({
      level: "low",
      text: `${fmt(accepted)} accepted. Agree it in writing as a deduction (or a deductive change order) so it is taken once, and record it in your books against the job, often as a credit memo on the pay application's invoice.`,
    });

  return { errors: [], items, claimed, accepted, disputed, pending, respondBy, notice, cure, backup, findings };
}

/** The written reply to the GC. */
export function letterText(r, { project = "", gc = "", reference = "" } = {}) {
  if (!r || r.errors?.length || !r.items?.length) return "";
  const job = project ? ` on ${project}` : "";
  const ref = reference ? ` (${reference})` : "";
  const out = [
    `${gc ? `${gc}, ` : ""}we have reviewed your backcharge${ref}${job}: ${r.items.length} item${r.items.length === 1 ? "" : "s"} totaling ${fmt(r.claimed)}.`,
  ];
  const listOf = (pick, line) => r.items.filter(pick).map(line);
  const acc = listOf((i) => i.response === "accept" || i.response === "partial", (i) =>
    i.response === "accept" ? `- ${i.description}: ${fmt(i.cents)}` : `- ${i.description}: ${fmt(i.acceptCents)} of the ${fmt(i.cents)} charged`);
  if (acc.length) out.push(`We accept ${fmt(r.accepted)}, as a deduction from our next payment:\n${acc.join("\n")}`);
  const dis = listOf((i) => i.response === "dispute" || i.response === "partial", (i) =>
    i.response === "dispute"
      ? `- ${i.description}: ${fmt(i.cents)}${i.note ? `. ${i.note[0].toUpperCase()}${i.note.slice(1).replace(/\.$/, "")}.` : ""}`
      : `- ${i.description}: the remaining ${fmt(i.cents - i.acceptCents)}`);
  if (dis.length) out.push(`We dispute ${fmt(r.disputed)}:\n${dis.join("\n")}`);
  const pend = listOf((i) => i.response === "backup", (i) => `- ${i.description}: ${fmt(i.cents)}`);
  if (pend.length)
    out.push(`Before we can agree to the following (${fmt(r.pending)}), please send the backup: the dates and hours by worker, the rates and any markup, invoices for material or equipment, and photos:\n${pend.join("\n")}`);
  if (r.notice === "no")
    out.push("We have no record of written notice of these items, or of an opportunity to correct the work ourselves, before it was done. Please point us to the notice you gave under the subcontract.");
  else if (r.cure === "no")
    out.push("We were not given an opportunity to correct this work ourselves before it was done. Please point us to the provision of the subcontract you relied on.");
  if (r.disputed + r.pending > 0)
    out.push(`Until these are resolved, please do not deduct the ${fmt(r.disputed + r.pending)} that is disputed or awaiting backup from our payments.`);
  out.push("This reply does not waive any of our rights under the subcontract.");
  return out.join("\n\n");
}

export const SAMPLE = {
  project: "Elm St clinic",
  gc: "Harbor Builders",
  reference: "backcharge notice BC-07",
  received: "2026-03-12",
  respondDays: "10",
  notice: "no",
  cure: "unknown",
  backup: "no",
  items: [
    "450.00, final cleanup of level 2, accept",
    "2,400.00, patch and paint corridor wall damaged by others, dispute: our work was complete and signed off on 2026-02-20; the damage came after",
    "1,800.00, GC labor to reset door frames, accept 600",
    "3,150.00, crane time, backup",
  ].join("\n"),
};
