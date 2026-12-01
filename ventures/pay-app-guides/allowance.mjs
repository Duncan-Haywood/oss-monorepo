// Allowance reconciliation: for each allowance line on a subcontract's schedule of values, the
// difference between the allowance and what the allowance work actually cost, the change order
// that closes it (an add for an overrun, a deduct for unused money), the line's revised value and
// what is left to bill. Pure functions, no I/O. Money is integer cents.
//
// Per allowance:
//   variance    = actual cost - allowance amount            (positive = overrun, negative = unused)
//   markup      = variance x markup rate, on an overrun; on a credit only when the user says the
//                 contract takes markup off credits too (rounded to the cent, half away from zero)
//   adjustment  = variance + markup                         (the change order amount)
//   revised     = allowance amount + adjustment             (closed allowances only)
//   left to bill = revised - billed to date                 (closed), allowance - billed (open)
// An open allowance gets no change order yet: its variance is a running forecast.
//
// What an allowance covers (material only, or installed with labour, overhead and profit) and
// whether markup is allowed on an overrun are set by each contract; the user types both in.

// csvCell (colog.mjs) is the formula-injection guard: a cell starting =, +, -, @, tab or CR gets an apostrophe.
import { parseCsv, parseMoney, dollars, csvCell } from "./colog.mjs";

const HEADERS = {
  item: /^(item|item no\.?|item #|line|line item|sov item)$/,
  name: /^(allowance|name|description|desc|allowance name|scope)$/,
  amount: /^(allowance amount|amount|allowance \$|allowance value|scheduled value|value|budget)$/,
  actual: /^(actual|actual cost|cost|cost to date|actual to date|spent|invoiced cost|final cost)$/,
  billed: /^(billed|billed to date|invoiced|previously billed|completed to date|paid)$/,
  status: /^(status|state|closed|open\/closed|final)$/,
};

const CLOSED = /^(closed|close|final|done|complete|completed|selected|reconciled|yes|y|x)$/i;
const OPEN = /^(open|pending|in progress|not selected|tbd|no|n|)$/i;

function mapHeaders(row) {
  const idx = {};
  row.forEach((h, i) => {
    const t = String(h).trim().toLowerCase().replace(/\s+/g, " ");
    for (const [k, re] of Object.entries(HEADERS)) if (idx[k] == null && re.test(t)) { idx[k] = i; break; }
  });
  return idx;
}

// "10", "10%" and "10 %" read as 10%; blank is the fallback; anything else is null. Capped at 100%.
export function readRate(s, fallback = 0) {
  const t = String(s ?? "").trim().replace(/\s*%$/, "");
  if (t === "") return fallback;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = Number(t) / 100;
  return v > 1 ? null : v;
}

// Half away from zero, so a $0.005 credit and a $0.005 add round to the same size.
const roundCents = (x) => Math.sign(x) * Math.round(Math.abs(x));

/**
 * @param {string} text CSV or tab-separated, one allowance per row, with a header row
 * @param {{markup?: string, markupOnCredits?: boolean}} settings
 */
export function compute(text, settings = {}) {
  const out = { lines: [], errors: [], findings: [], totals: null };
  const rate = readRate(settings.markup, 0);
  if (rate == null) { out.errors.push("Markup must be a percentage from 0 to 100, such as 10."); return out; }
  const grid = parseCsv(text);
  if (grid.length < 2) { out.errors.push("Paste a header row and at least one allowance."); return out; }
  const idx = mapHeaders(grid[0]);
  if (idx.amount == null) { out.errors.push("No allowance amount column. Name a column 'Allowance amount'."); return out; }
  if (idx.actual == null) { out.errors.push("No actual cost column. Name a column 'Actual cost'."); return out; }

  for (let r = 1; r < grid.length; r++) {
    const row = grid[r], get = (k) => (idx[k] == null ? "" : String(row[idx[k]] ?? "").trim());
    const item = get("item"), name = get("name");
    const label = name ? `${item ? `${item} ` : ""}${name}` : item || `Row ${r + 1}`;
    const amount = parseMoney(get("amount")), actual = parseMoney(get("actual")), billed = parseMoney(get("billed"));
    if (amount == null) { out.errors.push(`Row ${r + 1} (${label}): allowance amount is not a dollar figure.`); continue; }
    if (actual == null) { out.errors.push(`Row ${r + 1} (${label}): actual cost is not a dollar figure.`); continue; }
    if (billed == null) { out.errors.push(`Row ${r + 1} (${label}): billed to date is not a dollar figure.`); continue; }
    if (amount < 0 || actual < 0) { out.errors.push(`Row ${r + 1} (${label}): an allowance and its cost cannot be negative.`); continue; }
    const st = get("status");
    let closed;
    if (CLOSED.test(st)) closed = true;
    else if (OPEN.test(st)) closed = false;
    else { out.errors.push(`Row ${r + 1} (${label}): status "${st}" is not open or closed.`); continue; }
    const variance = actual - amount;
    const markup = variance > 0 || settings.markupOnCredits ? roundCents(variance * rate) : 0;
    const adjustment = variance + markup;
    const revised = closed ? amount + adjustment : amount;
    out.lines.push({ row: r + 1, item, name, label, amount, actual, billed, closed, variance, markup, adjustment, revised, leftToBill: revised - billed });
  }
  if (out.errors.length) return out;
  if (!out.lines.length) { out.errors.push("No allowances found."); return out; }

  const sum = (xs, k) => xs.reduce((a, x) => a + x[k], 0);
  const C = out.lines.filter((x) => x.closed), O = out.lines.filter((x) => !x.closed);
  const adds = C.filter((x) => x.adjustment > 0), deducts = C.filter((x) => x.adjustment < 0);
  out.totals = {
    allowances: sum(out.lines, "amount"), actual: sum(out.lines, "actual"), billed: sum(out.lines, "billed"),
    closedCount: C.length, openCount: O.length,
    addTotal: sum(adds, "adjustment"), deductTotal: sum(deducts, "adjustment"), netAdjustment: sum(C, "adjustment"),
    markupTotal: sum(C, "markup"),
    revisedClosed: sum(C, "revised"), leftToBillClosed: sum(C, "leftToBill"),
    openAllowance: sum(O, "amount"), openActual: sum(O, "actual"), openLeft: sum(O, "amount") - sum(O, "actual"),
    rate,
  };

  const F = (severity, title) => out.findings.push({ severity, title });
  for (const x of O) {
    if (x.actual > x.amount) F("high", `${x.label}: cost is already ${dollars(x.variance)} over the ${dollars(x.amount)} allowance and the allowance is still open. Send the overrun as a change order request now, with the invoices, and bill no more than ${dollars(x.amount)} on the line until it is approved.`);
    if (x.billed > x.amount) F("high", `${x.label}: ${dollars(x.billed)} billed against a ${dollars(x.amount)} allowance with no change order. Billing past the allowance is over-billing until a change order raises the line.`);
    else if (x.billed > x.actual) F("info", `${x.label}: billed ${dollars(x.billed)} against ${dollars(x.actual)} of cost so far. Reviewers often pay allowance lines only on invoices; keep the backup for what you bill.`);
  }
  for (const x of C) {
    if (x.billed > x.revised) F("high", `${x.label}: billed ${dollars(x.billed)}, but the reconciled line is ${dollars(x.revised)}. The ${dollars(x.billed - x.revised)} difference is over-billed; take it back on the next pay application.`);
    if (x.adjustment < 0) F("info", `${x.label}: ${dollars(-x.adjustment)} of the allowance was not used. It comes off the contract as a deduct change order; do not bill the unused balance.`);
    if (x.adjustment > 0 && x.billed > x.amount) F("high", `${x.label}: ${dollars(x.billed)} billed, past the ${dollars(x.amount)} allowance, before the overrun's change order. Bill the overrun on the change order line once it is approved.`);
    if (x.actual === 0) F("info", `${x.label}: closed with no cost, so the whole ${dollars(x.amount)} is a credit. If the work was deleted rather than done for free, say so on the change order.`);
  }
  if (rate > 0 && !settings.markupOnCredits && deducts.length) F("info", `Markup of ${(rate * 100).toFixed(rate * 100 % 1 ? 2 : 0)}% is added to overruns only. If your contract also takes markup off credits, tick the box.`);
  out.findings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
  return out;
}

const cents = (c) => (c / 100).toFixed(2);
const pctText = (r) => `${(r * 100).toFixed((r * 100) % 1 ? 2 : 0)}%`;

/** Closed allowances with a non-zero adjustment as change order rows the change order log reads (status pending, nothing billed). */
export function changeOrderCsv(result) {
  const head = "Number,Description,Status,Amount,Billed";
  const rows = result.lines.filter((x) => x.closed && x.adjustment !== 0).map((x, i) =>
    [`ALW-${i + 1}`, `${x.name || x.item || "Allowance"} reconciliation (${x.adjustment > 0 ? "overrun" : "unused allowance"})`, "pending", cents(x.adjustment), "0.00"].map(csvCell).join(","));
  return [head, ...rows].join("\n");
}

/** One change order request per closed allowance with an adjustment, as plain text to paste into an email or letter. */
export function requestText(result, s = {}) {
  const C = result.lines.filter((x) => x.closed && x.adjustment !== 0);
  if (!C.length) return "No closed allowance needs a change order.";
  const rate = result.totals.rate;
  const parts = C.map((x, i) => {
    const lines = [
      `ALW-${i + 1}: ${x.name || x.item || "Allowance"}${x.item && x.name ? ` (schedule of values item ${x.item})` : ""}`,
      `  Allowance in the contract:  ${dollars(x.amount)}`,
      `  Actual cost (backup attached): ${dollars(x.actual)}`,
      `  ${x.variance > 0 ? "Overrun" : "Unused allowance"}: ${dollars(Math.abs(x.variance))}`,
    ];
    if (x.markup !== 0) lines.push(`  Markup at ${pctText(rate)}: ${dollars(x.markup)}`);
    lines.push(`  Change order ${x.adjustment > 0 ? "add" : "deduct"}: ${dollars(x.adjustment)}`);
    lines.push(`  Revised value of the allowance line: ${dollars(x.revised)}`);
    return lines.join("\n");
  });
  const t = result.totals;
  const head = `${s.project ? `${s.project}: ` : ""}allowance reconciliation`;
  return [head, "", ...parts.flatMap((p) => [p, ""]), `Net change to the contract sum: ${dollars(t.netAdjustment)}`, "Please issue change orders for the amounts above. The invoices for each allowance are attached."].join("\n");
}

export function summaryText(result) {
  const t = result.totals;
  if (!t) return "";
  const lines = [
    `Allowances: ${result.lines.length} (${t.closedCount} closed, ${t.openCount} open), ${dollars(t.allowances)} in the contract`,
    `Closed: net change order ${dollars(t.netAdjustment)} (adds ${dollars(t.addTotal)}, deducts ${dollars(t.deductTotal)}${t.markupTotal ? `, markup ${dollars(t.markupTotal)}` : ""})`,
    `Closed lines revised to ${dollars(t.revisedClosed)}; left to bill on them once the change orders are approved: ${dollars(t.leftToBillClosed)}`,
  ];
  if (t.openCount) lines.push(`Open: ${dollars(t.openActual)} spent of ${dollars(t.openAllowance)}, ${t.openLeft >= 0 ? `${dollars(t.openLeft)} left` : `${dollars(-t.openLeft)} over already`}`);
  for (const f of result.findings) lines.push(`${f.severity === "high" ? "Check" : "Note"}: ${f.title}`);
  return lines.join("\n");
}

export const SAMPLE_SETTINGS = { markup: "10", markupOnCredits: false, project: "Example Medical Office" };
export function sampleLog() {
  return [
    "Item,Allowance,Allowance amount,Actual cost,Billed to date,Status",
    "14,Light fixture allowance,25000,31240,25000,closed",
    "15,Door hardware allowance,12000,9850,9850,closed",
    "16,Signage allowance,6000,2100,2100,open",
  ].join("\n");
}
