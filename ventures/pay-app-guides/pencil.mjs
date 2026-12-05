// Pencil draw reconciler: the subcontractor's pencil (draft) figures against the GC's marked-up
// figures, line by line, with the retainage effect and the cover note for the official application.
//
// Many GCs ask each sub for a "pencil" (pencil draw, pencil copy, pencil requisition) a few days
// before the official pay application is due. The GC's project manager walks the job, marks up the
// lines it will not approve this month, and expects the official application on its figures. This
// is the free, in-browser version of the PayApps pencil review (ventures/payapps/apps/payapps,
// src/shared/pencil-review.ts): it reads what a person types, no subcontract, no GC system.
//
// One line per schedule-of-values line the GC looked at:
//   item, description, our work this period, GC's work this period[, our stored, GC's stored][, response]
// A GC figure left blank, "-" or "same" means the GC left it as billed. The response is "accept"
// (the default) or "disagree: reason". Pure functions, no I/O. Money is cents.
import { fmt, toCents, toRate } from "./calc.mjs";

const lines = (text) =>
  String(text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

// Same field rule as shortpay.mjs and backcharge.mjs: a tab, or ", " / "; " (a bare comma is a
// thousands separator).
const fields = (line) => (line.includes("\t") ? line.split("\t") : line.split(/,\s+|;\s*/)).map((s) => s.trim());

const RESPONSE = /^(accept|agree|ok|disagree|dispute)\b\s*:?\s*(.*)$/i;
const SAME = /^(|-|same|as billed|ok)$/i;

/** A money field: blank or "same" is null (as billed); otherwise cents, NaN when unreadable. */
function money(v) {
  const s = String(v ?? "").trim();
  if (SAME.test(s)) return null;
  const c = toCents(s);
  return Number.isFinite(c) && c >= 0 ? c : NaN;
}

/** Parse the pasted lines. Returns { lines, errors }. */
export function parseLines(text) {
  const out = [];
  const errors = [];
  lines(text).forEach((line, i) => {
    const f = fields(line);
    if (f.length < 3) {
      errors.push(`Line ${i + 1}: needs at least item, description and your figure.`);
      return;
    }
    const [item, description, ...rest] = f;
    let response = "accept";
    let reason = "";
    const at = rest.findIndex((x) => RESPONSE.test(x));
    if (at >= 0) {
      const m = RESPONSE.exec(rest[at]);
      const word = m[1].toLowerCase();
      if (word === "disagree" || word === "dispute") {
        response = "disagree";
        reason = [m[2].trim(), ...rest.slice(at + 1)].filter(Boolean).join(", ");
      }
      rest.splice(at);
    }
    if (rest.length > 4) {
      errors.push(`Line ${i + 1}: more figures than "your work, GC's work, your stored, GC's stored".`);
      return;
    }
    const [oursWork, gcWork, oursStored, gcStored] = [0, 1, 2, 3].map((k) => money(rest[k]));
    const label = item || `line ${i + 1}`;
    if (oursWork === null || Number.isNaN(oursWork)) {
      errors.push(`Line ${i + 1} (${label}): "${rest[0] ?? ""}" is not your figure for work this period.`);
      return;
    }
    for (const [v, raw, what] of [[gcWork, rest[1], "the GC's work figure"], [oursStored, rest[2], "your stored figure"], [gcStored, rest[3], "the GC's stored figure"]]) {
      if (Number.isNaN(v)) {
        errors.push(`Line ${i + 1} (${label}): "${raw}" is not ${what}.`);
        return;
      }
    }
    const ourStored = oursStored ?? 0;
    out.push({
      item: label,
      description,
      oursWorkCents: oursWork,
      gcWorkCents: gcWork ?? oursWork,
      oursStoredCents: ourStored,
      gcStoredCents: gcStored ?? ourStored,
      response,
      reason,
    });
  });
  return { lines: out, errors };
}

/**
 * Compare the pencil with the GC's marks. `retainage` is the rate typed ("10" or "10%"; blank is
 * none). Returns totals, per-line changes, findings ({ level, text }) and errors.
 */
export function reconcile({ lines: rows = [], retainage = "" } = {}) {
  const errors = [];
  const rate = toRate(retainage);
  if (!Number.isFinite(rate) || rate < 0 || rate >= 1) errors.push(`"${retainage}" is not a retainage rate.`);
  const out = rows.map((l) => {
    const ours = l.oursWorkCents + l.oursStoredCents;
    const gc = l.gcWorkCents + l.gcStoredCents;
    return {
      ...l,
      oursCents: ours,
      gcCents: gc,
      changeCents: gc - ours,
      workChangeCents: l.gcWorkCents - l.oursWorkCents,
      storedChangeCents: l.gcStoredCents - l.oursStoredCents,
      changed: gc !== ours || l.gcWorkCents !== l.oursWorkCents,
    };
  });
  const oursCents = out.reduce((s, l) => s + l.oursCents, 0);
  const gcCents = out.reduce((s, l) => s + l.gcCents, 0);
  const changeCents = gcCents - oursCents;
  const r = Number.isFinite(rate) && rate >= 0 && rate < 1 ? rate : 0;
  // Retainage on each total, rounded the way a pay app rounds its line 5: once, on the total.
  const oursRetCents = Math.round(oursCents * r);
  const gcRetCents = Math.round(gcCents * r);
  const netChangeCents = gcCents - gcRetCents - (oursCents - oursRetCents);

  const findings = [];
  const changed = out.filter((l) => l.changed);
  const cut = changed.filter((l) => l.changeCents < 0);
  const raised = changed.filter((l) => l.changeCents > 0);
  const storedCut = out.filter((l) => l.storedChangeCents < 0);
  const disagreed = out.filter((l) => l.response === "disagree" && l.changed);
  const disagreedSame = out.filter((l) => l.response === "disagree" && !l.changed);

  if (!changed.length && out.length) {
    findings.push({ level: "low", text: "The GC left every line as billed: submit the official application on the pencil's figures." });
  }
  if (cut.length) {
    const carried = -cut.reduce((s, l) => s + l.workChangeCents, 0);
    findings.push({
      level: "medium",
      text: `${cut.length} line(s) cut by ${fmt(-cut.reduce((s, l) => s + l.changeCents, 0))} in all. Cut work is not lost: ${fmt(carried)} of work stays in those lines' balance to finish and is billed next month once it can be shown. Next month's "from previous" starts from the GC's figures, not the pencil's.`,
    });
  }
  for (const l of out) {
    if (l.oursWorkCents > 0 && l.gcWorkCents === 0) {
      findings.push({ level: "medium", text: `Item ${l.item}: the GC approved none of the ${fmt(l.oursWorkCents)} of work billed. Ask the PM what they need to see (photos, quantities, an inspection) before the next walk.` });
    } else if (l.oursWorkCents > 0 && l.workChangeCents < 0 && -l.workChangeCents * 4 >= l.oursWorkCents) {
      findings.push({ level: "medium", text: `Item ${l.item}: cut by a quarter or more (${fmt(l.oursWorkCents)} to ${fmt(l.gcWorkCents)}). Walk that area with the PM, or send dated photos and installed quantities, before next month's pencil.` });
    }
  }
  if (storedCut.length) {
    findings.push({
      level: "high",
      text: `Stored materials cut on ${storedCut.map((l) => `item ${l.item}`).join(", ")}. GCs usually pay stored material only with backup: the supplier's invoice, a bill of sale, photos, and for material stored off site the storage address and an insurance certificate. Ask which of these the GC is missing and send it with next month's pencil.`,
    });
  }
  if (raised.length) {
    findings.push({
      level: "medium",
      text: `The GC's figure is higher than yours on ${raised.map((l) => `item ${l.item}`).join(", ")} (${fmt(raised.reduce((s, l) => s + l.changeCents, 0))} in all). Bill it only if the work is really in place: billing ahead of the work is overbilling, and next month starts from it.`,
    });
  }
  if (disagreed.length) {
    findings.push({
      level: "high",
      text: `You disagree with ${disagreed.length} cut(s). Many GCs return an official application that does not match the agreed pencil, which can push the whole month to the next cycle; the usual course is to submit on the GC's figures and put the disagreement in writing separately, as the note below does. Check your subcontract's dispute clause for any deadline.`,
    });
  }
  if (disagreedSame.length) {
    findings.push({ level: "low", text: `${disagreedSame.map((l) => `Item ${l.item}`).join(", ")}: marked "disagree" but the GC left the line as billed, so there is nothing to dispute.` });
  }
  return { lines: out, oursCents, gcCents, changeCents, oursRetCents, gcRetCents, netChangeCents, rate: r, changedCount: changed.length, findings, errors };
}

/** The cover note for the official application: the revised lines, and any disagreement. */
export function noteText(result, { project = "", gc = "", period = "" } = {}) {
  const changed = result.lines.filter((l) => l.changed);
  const on = [period && `(${period})`, project && `for ${project}`].filter(Boolean).join(" ");
  const parts = [];
  parts.push(gc ? `${gc},` : "Hello,");
  if (!changed.length) {
    parts.push(`Attached is our official pay application${on ? ` ${on}` : ""}. It matches the pencil draft you reviewed; no lines were revised.`);
  } else {
    parts.push(`Attached is our official pay application${on ? ` ${on}` : ""}, revised to the figures from your pencil review. The lines that changed from our pencil:`);
    const items = changed.map((l) => {
      const bits = [];
      if (l.workChangeCents !== 0) bits.push(`work this period ${fmt(l.oursWorkCents)} to ${fmt(l.gcWorkCents)}`);
      if (l.storedChangeCents !== 0) bits.push(`stored materials ${fmt(l.oursStoredCents)} to ${fmt(l.gcStoredCents)}`);
      return `- Item ${l.item}${l.description ? `, ${l.description}` : ""}: ${bits.join("; ")}`;
    });
    parts.push(items.join("\n"));
    const ret = result.rate > 0 ? `, ${fmt(result.gcCents - result.gcRetCents)} after retainage` : "";
    parts.push(`Total this period (work and stored materials): ${fmt(result.gcCents)}${ret}. Our pencil showed ${fmt(result.oursCents)}.`);
    const disagreed = changed.filter((l) => l.response === "disagree");
    if (disagreed.length) {
      const why = disagreed.map((l) => `- Item ${l.item}: ${l.reason || "we believe the work billed is in place"}`).join("\n");
      parts.push(`We have billed your figures so this application is not held up, but we do not agree with these cuts and ask to review them with you before next month's pencil:\n${why}\nThe difference stays in each line's balance to finish, and we will bill it once you can approve it.`);
    } else if (changed.some((l) => l.changeCents < 0)) {
      parts.push("The work cut this month stays in each line's balance to finish, and we will bill it on next month's pencil.");
    }
  }
  parts.push("Thank you.");
  return parts.join("\n\n");
}

export const SAMPLE = {
  project: "Riverside Medical Office Building",
  gc: "Halvorsen Builders",
  period: "pay application 6, through March 31",
  retainage: "10",
  lines: [
    "3, Rough-in level 2, 18,400.00, 14,720.00",
    "4, Switchgear (stored off site), 0, -, 22,000.00, 0, disagree: bill of sale and insurance certificate sent 3/18",
    "5, Lighting fixtures, 6,250.00, same",
    "6, CO-2 added receptacles, 2,100.00, -",
    "7, Fire alarm devices, 4,800.00, 5,100.00",
  ].join("\n"),
};
