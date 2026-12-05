// Material price escalation worksheet: what an index-based escalation clause pays (or credits) on
// each material, and the change order request that goes with it.
//
// A typical clause names, per material, a base price or index value (at bid), a trigger or
// threshold, whether only the part of the change above the threshold is paid or the whole change
// once it is crossed, whether decreases are credited back (two-way), an optional cap, and whether
// overhead and profit may be added. The figures are the ones the person types: this reads no
// contract and no index. Pure functions, no I/O. Money is cents.
//
// One line per material:
//   description, material cost in the bid, base index or price, current index or price
// e.g. "Rebar, 84,000.00, 300, 330". Tab-separated columns pasted from a sheet work too.
import { fmt, toCents, toRate } from "./calc.mjs";

const lines = (text) =>
  String(text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

// Same field rule as pencil.mjs and shortpay.mjs: a tab, or ", " / "; " (a bare comma is a
// thousands separator).
const fields = (line) => (line.includes("\t") ? line.split("\t") : line.split(/,\s+|;\s*/)).map((s) => s.trim());

const NUM = /^\$?(\d+(\.\d+)?|\.\d+)$/;
const index = (v) => {
  const s = String(v ?? "").replace(/,/g, "").trim();
  return NUM.test(s) ? Number(s.replace("$", "")) : NaN;
};

/** Parse the pasted lines. Returns { lines, errors }. */
export function parseLines(text) {
  const out = [];
  const errors = [];
  lines(text).forEach((line, i) => {
    const f = fields(line);
    if (f.length !== 4) {
      errors.push(`Line ${i + 1}: needs four fields: description, material cost, base index, current index.`);
      return;
    }
    const [description, cost, base, current] = f;
    const label = description || `line ${i + 1}`;
    const costCents = toCents(cost);
    if (!Number.isFinite(costCents) || costCents <= 0) {
      errors.push(`Line ${i + 1} (${label}): "${cost}" is not a material cost.`);
      return;
    }
    const b = index(base);
    const c = index(current);
    if (!(b > 0)) {
      errors.push(`Line ${i + 1} (${label}): "${base}" is not a base index or price above zero.`);
      return;
    }
    if (!(c > 0)) {
      errors.push(`Line ${i + 1} (${label}): "${current}" is not a current index or price above zero.`);
      return;
    }
    out.push({ description: label, costCents, base: b, current: c });
  });
  return { lines: out, errors };
}

const pct = (r) => `${(r * 100).toFixed(2).replace(/\.?0+$/, "")}%`;

/**
 * settings: threshold (percent, default 0), mode "excess" (only the change beyond the threshold;
 * the default) or "full" (the whole change once it is past the threshold), twoWay (credit
 * decreases the same way), cap (percent of each line's cost, blank for none; it limits increases
 * only, as FAR 52.216-4 does), markup (percent on a net increase only, blank for none), noticeDays and
 * changeDate (YYYY-MM-DD) for a notice deadline.
 */
export function escalate({ lines: rows = [], threshold = "", mode = "excess", twoWay = false, cap = "", markup = "", noticeDays = "", changeDate = "" } = {}) {
  const errors = [];
  const t = toRate(threshold);
  const capRate = String(cap ?? "").trim() === "" ? null : toRate(cap);
  const mk = toRate(markup);
  if (!Number.isFinite(t) || t < 0) errors.push(`"${threshold}" is not a threshold percent.`);
  if (capRate !== null && (!Number.isFinite(capRate) || capRate <= 0)) errors.push(`"${cap}" is not a cap percent above zero.`);
  if (!Number.isFinite(mk) || mk < 0) errors.push(`"${markup}" is not a markup percent.`);
  if (mode !== "excess" && mode !== "full") errors.push(`Unknown mode "${mode}".`);
  let deadline = null;
  const nd = String(noticeDays ?? "").trim();
  const cd = String(changeDate ?? "").trim();
  if (nd || cd) {
    const days = Number(nd);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(cd) ? new Date(`${cd}T00:00:00Z`) : null;
    if (!nd || !Number.isInteger(days) || days < 0) errors.push(`"${noticeDays}" is not a number of days for notice.`);
    else if (!d || Number.isNaN(d.getTime())) errors.push(`"${changeDate}" is not a date (YYYY-MM-DD).`);
    else deadline = new Date(d.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  }
  if (errors.length) return { errors, lines: [], findings: [] };

  const findings = [];
  const out = rows.map((l) => {
    const change = l.current / l.base - 1;
    const mag = Math.abs(change);
    let rate = 0;
    let why = "";
    if (change < 0 && !twoWay) why = "decrease, not credited (one-way clause)";
    else if (mag <= t + 1e-12) why = change === 0 ? "no change" : `inside the ${pct(t)} threshold`;
    else rate = Math.sign(change) * (mode === "excess" ? mag - t : mag);
    let capped = false;
    if (capRate !== null && rate > capRate + 1e-12) {
      rate = capRate;
      capped = true;
    }
    // Round the rate to 6 places so binary floating point never moves a cent.
    const amountCents = Math.round(l.costCents * Math.round(rate * 1e6) / 1e6);
    return { ...l, change, rate, capped, why, amountCents };
  });

  const subtotalCents = out.reduce((s, l) => s + l.amountCents, 0);
  const markupCents = subtotalCents > 0 ? Math.round(subtotalCents * mk) : 0;
  const totalCents = subtotalCents + markupCents;

  for (const l of out) {
    if (l.capped) findings.push({ level: "medium", text: `${l.description}: the index moved ${pct(l.change)}, but the cap holds the adjustment to ${pct(capRate)} of the line, ${fmt(l.amountCents)}.` });
    if (l.why.startsWith("decrease")) findings.push({ level: "low", text: `${l.description}: the price fell ${pct(-l.change)}. Under a one-way clause nothing is credited; under a two-way clause (tick the box) it would be a deduct.` });
    if (l.why.startsWith("inside")) findings.push({ level: "low", text: `${l.description}: the ${pct(l.change)} change is inside the ${pct(t)} threshold, so the clause pays nothing on it.` });
  }
  if (out.length && subtotalCents === 0) findings.unshift({ level: "low", text: "No line moved past the threshold: there is nothing to request this period." });
  if (subtotalCents < 0) findings.unshift({ level: "medium", text: `The prices fell overall: under a two-way clause the GC can take a ${fmt(-subtotalCents)} deduct change order.` });
  if (markupCents > 0) findings.push({ level: "medium", text: `Markup of ${fmt(markupCents)} added. Add it only if the clause allows it: some escalation forms pay the cost change only.` });
  if (deadline) findings.push({ level: "high", text: `Notice: ${nd} days from ${cd} is ${deadline}. Send the written notice before then; many clauses pay nothing on material delivered before notice is given.` });
  if (totalCents > 0) findings.push({ level: "low", text: "Bill it only once the change order is signed: until then it belongs on the change order log, not the pay application." });

  return { errors: [], lines: out, subtotalCents, markupCents, totalCents, threshold: t, mode, twoWay: !!twoWay, cap: capRate, markup: mk, deadline, findings };
}

/** The change order request text. */
export function requestText(r, { project = "", gc = "", clause = "" } = {}) {
  if (!r || r.errors?.length || !r.lines.length) return "";
  const moved = r.lines.filter((l) => l.amountCents !== 0);
  const out = [];
  out.push(`To: ${gc || "[general contractor]"}`);
  out.push(`Re: ${project || "[project]"}, change order request, material price escalation${clause ? ` (${clause})` : ""}`);
  out.push("");
  if (!moved.length) {
    out.push("We have checked the materials listed in the escalation clause against the agreed index. No material has moved past the threshold, so we are not requesting an adjustment this period.");
    return out.join("\n");
  }
  const terms = [
    r.threshold > 0 ? `a ${pct(r.threshold)} threshold, ${r.mode === "excess" ? "with only the change beyond it adjusted" : "with the whole change adjusted once it is passed"}` : "no threshold",
    r.cap !== null ? `increases capped at ${pct(r.cap)} of each material's cost` : null,
    r.twoWay ? "decreases credited the same way" : null,
  ].filter(Boolean).join(", ");
  out.push(`Under the escalation terms of our subcontract (${terms}), we request a change order of ${fmt(r.totalCents)} for the following materials:`);
  out.push("");
  for (const l of moved) {
    out.push(`- ${l.description}: ${fmt(l.costCents)} in our bid; index ${l.base} at bid, ${l.current} now (${l.change >= 0 ? "+" : ""}${pct(l.change)}); adjustment ${l.rate >= 0 ? "+" : ""}${pct(l.rate)}${l.capped ? " (capped)" : ""} = ${fmt(l.amountCents)}`);
  }
  if (r.markupCents > 0) out.push(`- Markup at ${pct(r.markup)}: ${fmt(r.markupCents)}`);
  out.push("");
  out.push(`Total: ${fmt(r.totalCents)}. Supplier quotes or invoices and the index readings are attached. Please issue a change order so we can bill it on the schedule of values.`);
  return out.join("\n");
}

export const SAMPLE = {
  project: "Pine Street Medical Office",
  gc: "Northline Builders",
  clause: "Exhibit C, material price adjustment",
  threshold: "5",
  mode: "excess",
  twoWay: true,
  cap: "15",
  markup: "",
  noticeDays: "30",
  changeDate: "2026-11-10",
  lines: [
    "Rebar, 84,000.00, 300, 330",
    "Copper wire, 46,500.00, 410, 512.5",
    "Conduit, 12,000.00, 250, 260",
    "Lumber, 9,800.00, 280, 238",
  ].join("\n"),
};
