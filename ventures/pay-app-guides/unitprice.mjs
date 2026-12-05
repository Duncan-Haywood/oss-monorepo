// Unit-price pay application: a schedule of values billed by quantity (CY, LF, SF, TON, EA) instead of
// by percent of a lump sum. Each line has a unit, a unit price and a contract quantity; each period the
// sub reports the quantity installed and the dollars follow. Pure functions, no I/O.
//
// Units of storage, the same as PayApps (ventures/payapps/apps/payapps/src/shared/unit-price.ts), so
// the free page and the hosted product round identically: quantities in thousandths (3 decimals),
// unit prices in millionths of a dollar (6 decimals), money in integer cents. Products use BigInt.
//
// Per line:
//   scheduled value   = round(contract qty x unit price)
//   this period       = round(this period qty x unit price)      (the way PayApps and most portals bill)
//   from previous     = previously billed $ if given, else round(previous qty x unit price)
//   completed to date = from previous + this period
//   expected to date  = round(qty to date x unit price)           (drift = completed - expected, in cents)
//   balance to finish = scheduled value - completed to date
//   overrun           = qty to date past the contract qty, and its value at the unit price
//   retainage         = completed to date x retainage rate, rounded half away from zero
// Rounding is half away from zero everywhere. Whether an overrun is paid on the same line or needs a
// change order is set by each subcontract; the page says "under most subcontracts" and nothing stronger.

// csvCell (colog.mjs) is the formula-injection guard: a cell starting =, +, -, @, tab or CR gets an apostrophe.
import { parseCsv, parseMoney, dollars, csvCell } from "./colog.mjs";

export const MAX_QUANTITY_MILLI = 1_000_000_000_000;
export const MAX_UNIT_PRICE_MICROS = 10_000_000_000_000;
const DIV_CENTS = 10_000_000n; // milli (1e3) x micros (1e6) -> dollars (1e9) -> cents (1e7)

/** quantity x unit price in cents, rounded half away from zero (PayApps' extendCents). */
export function extendCents(quantityMilli, unitPriceMicros) {
  const p = BigInt(quantityMilli) * BigInt(unitPriceMicros);
  const neg = p < 0n;
  const abs = neg ? -p : p;
  let q = abs / DIV_CENTS;
  if ((abs % DIV_CENTS) * 2n >= DIV_CENTS) q += 1n;
  const n = parseInt(q.toString(), 10); // q is a BigInt of digits only
  return neg ? -n : n;
}

function parseFixed(input, decimals, max) {
  const s = String(input ?? "").trim().replace(/,(?=\d{3}(\D|$))/g, "");
  const m = /^(-)?(\d+)?(?:\.(\d*))?$/.exec(s);
  if (!m || (m[2] === undefined && !m[3])) return null;
  const frac = m[3] ?? "";
  if (frac.length > decimals) return null;
  const v = parseInt(m[2] ?? "0", 10) * 10 ** decimals + parseInt(frac.padEnd(decimals, "0") || "0", 10); // digits only: the regex above admits nothing else
  if (!Number.isSafeInteger(v) || Math.abs(v) > max) return null;
  return m[1] && v !== 0 ? -v : v;
}

/** "1,200", "12.5", "-3" in thousandths; blank is 0; null when not a number with at most 3 decimals. */
export function parseQuantity(s) {
  return String(s ?? "").trim() === "" ? 0 : parseFixed(s, 3, MAX_QUANTITY_MILLI);
}

/** "$145.50", "0.875" in millionths of a dollar; null when blank, negative or unreadable. */
export function parseUnitPrice(s) {
  const t = String(s ?? "").trim().replace(/^\$/, "");
  if (t === "") return null;
  const v = parseFixed(t, 6, MAX_UNIT_PRICE_MICROS);
  return v == null || v < 0 ? null : v;
}

export function formatQuantity(milli) {
  const neg = milli < 0, abs = Math.abs(milli);
  const frac = String(abs % 1000).padStart(3, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${Math.floor(abs / 1000).toLocaleString("en-US")}${frac ? `.${frac}` : ""}`;
}
export function formatUnitPrice(micros) {
  let frac = String(micros % 1_000_000).padStart(6, "0").replace(/0+$/, "");
  if (frac.length < 2) frac = frac.padEnd(2, "0");
  return `$${Math.floor(micros / 1_000_000).toLocaleString("en-US")}.${frac}`;
}
const plainQty = (milli) => formatQuantity(milli).replace(/,/g, "");
const plainPrice = (micros) => formatUnitPrice(micros).slice(1).replace(/,/g, "");

// "10", "10%", "5.5 %" read as a rate; blank is 0; anything else, or over 100, is null.
export function readRate(s) {
  const t = String(s ?? "").trim().replace(/\s*%$/, "");
  if (t === "") return 0;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = Number(t) / 100;
  return v > 1 ? null : v;
}
const roundCents = (x) => Math.sign(x) * Math.round(Math.abs(x));
const pctText = (r) => `${(r * 100).toFixed((r * 100) % 1 ? 1 : 0)}%`;

const HEADERS = {
  item: /^(item|item no\.?|item #|no\.?|line|line item|bid item|pay item)$/,
  desc: /^(description|desc|work|scope|description of work)$/,
  unit: /^(unit|units|uom|u\/m|um)$/,
  price: /^(unit price|price|unit cost|rate|unit rate|\$\/unit|price per unit)$/,
  qty: /^(contract quantity|contract qty|quantity|qty|bid quantity|bid qty|estimated quantity|scheduled quantity)$/,
  prevQty: /^(previous quantity|previous qty|prev qty|qty previous|previously installed|quantity previous|qty to date last period|prior qty|prior quantity)$/,
  periodQty: /^(this period quantity|this period qty|this period|qty this period|quantity this period|installed this period|this month|qty this month)$/,
  prevBilled: /^(previously billed|from previous application|from previous|previous amount|billed to date last period|prior billed|previous \$)$/,
  scheduled: /^(scheduled value|contract amount|amount|extended|extended amount|total)$/,
  finalQty: /^(final quantity|estimated final quantity|forecast quantity|projected quantity|final qty|forecast qty)$/,
};

function mapHeaders(row) {
  const idx = {};
  row.forEach((h, i) => {
    const t = String(h).trim().toLowerCase().replace(/\s+/g, " ");
    for (const [k, re] of Object.entries(HEADERS)) if (idx[k] == null && re.test(t)) { idx[k] = i; break; }
  });
  return idx;
}

/**
 * @param {string} text CSV or tab-separated, one schedule-of-values line per row, with a header row
 * @param {{retainage?: string}} settings
 */
export function compute(text, settings = {}) {
  const out = { lines: [], errors: [], findings: [], totals: null };
  const rate = readRate(settings.retainage);
  if (rate == null) { out.errors.push("Retainage must be a percentage from 0 to 100, such as 10."); return out; }
  const grid = parseCsv(text);
  if (grid.length < 2) { out.errors.push("Paste a header row and at least one line."); return out; }
  const idx = mapHeaders(grid[0]);
  if (idx.price == null) { out.errors.push("No unit price column. Name a column 'Unit price'."); return out; }
  if (idx.qty == null) { out.errors.push("No contract quantity column. Name a column 'Contract quantity'."); return out; }
  if (idx.periodQty == null) { out.errors.push("No this-period column. Name a column 'This period quantity'."); return out; }

  for (let r = 1; r < grid.length; r++) {
    const row = grid[r], get = (k) => (idx[k] == null ? "" : String(row[idx[k]] ?? "").trim());
    const item = get("item"), desc = get("desc"), unit = get("unit");
    const label = desc ? `${item ? `${item} ` : ""}${desc}` : item || `Row ${r + 1}`;
    const price = parseUnitPrice(get("price"));
    const qty = parseQuantity(get("qty")), prevQty = parseQuantity(get("prevQty")), periodQty = parseQuantity(get("periodQty"));
    const bad = (what) => out.errors.push(`Row ${r + 1} (${label}): ${what}`);
    if (price == null) { bad("unit price is not a dollar figure (up to 6 decimals)."); continue; }
    if (qty == null || prevQty == null || periodQty == null) { bad("a quantity is not a number with at most 3 decimals."); continue; }
    if (qty <= 0) { bad("the contract quantity must be more than zero."); continue; }
    if (prevQty < 0) { bad("the previous quantity cannot be negative."); continue; }
    const prevBilledRaw = get("prevBilled"), scheduledRaw = get("scheduled"), finalRaw = get("finalQty");
    const prevBilledGiven = prevBilledRaw !== "" ? parseMoney(prevBilledRaw) : undefined;
    if (prevBilledGiven === null) { bad("previously billed is not a dollar figure."); continue; }
    const scheduledGiven = scheduledRaw !== "" ? parseMoney(scheduledRaw) : undefined;
    if (scheduledGiven === null) { bad("scheduled value is not a dollar figure."); continue; }
    const finalQty = finalRaw !== "" ? parseQuantity(finalRaw) : undefined;
    if (finalQty === null || (finalQty != null && finalQty < 0)) { bad("final quantity is not a number of zero or more."); continue; }

    const scheduled = extendCents(qty, price);
    const period = extendCents(periodQty, price);
    const fromPrevious = prevBilledGiven ?? extendCents(prevQty, price);
    const completed = fromPrevious + period;
    const toDateQty = prevQty + periodQty;
    const expected = extendCents(toDateQty, price);
    const overrunQty = Math.max(0, toDateQty - qty);
    const line = {
      row: r + 1, item, desc, unit, label, price, qty, prevQty, periodQty, toDateQty,
      scheduled, scheduledGiven, fromPrevious, period, completed, expected, drift: completed - expected,
      balance: scheduled - completed, retainage: roundCents(completed * rate),
      qtyShare: toDateQty / qty, overrunQty, overrunValue: overrunQty ? extendCents(overrunQty, price) : 0,
      finalQty, finalValue: finalQty != null ? extendCents(finalQty, price) : undefined,
    };
    out.lines.push(line);
  }
  if (out.errors.length) return out;
  if (!out.lines.length) { out.errors.push("No lines found."); return out; }

  const sum = (k) => out.lines.reduce((a, x) => a + (x[k] ?? 0), 0);
  const withFinal = out.lines.filter((x) => x.finalQty != null);
  out.totals = {
    scheduled: sum("scheduled"), fromPrevious: sum("fromPrevious"), period: sum("period"), completed: sum("completed"),
    balance: sum("balance"), retainage: sum("retainage"), overrunValue: sum("overrunValue"),
    periodRetainage: roundCents(sum("period") * rate), rate,
    forecastLines: withFinal.length,
    forecastChange: withFinal.reduce((a, x) => a + x.finalValue - x.scheduled, 0),
  };
  out.totals.currentDue = out.totals.period - out.totals.periodRetainage;

  const F = (severity, title) => out.findings.push({ severity, title });
  const q = (x, m) => `${formatQuantity(m)}${x.unit ? ` ${x.unit}` : ""}`;
  for (const x of out.lines) {
    if (x.scheduledGiven != null && x.scheduledGiven !== x.scheduled) F("high", `${x.label}: ${q(x, x.qty)} x ${formatUnitPrice(x.price)} is ${dollars(x.scheduled)}, but the scheduled value says ${dollars(x.scheduledGiven)}. A reviewer checks quantity x unit price first; fix the quantity, the price or the value before the pay app goes out.`);
    if (x.overrunQty > 0) F("high", `${x.label}: ${q(x, x.toDateQty)} installed against a contract quantity of ${q(x, x.qty)}, ${q(x, x.overrunQty)} over (${dollars(x.overrunValue)}). Under most subcontracts the overrun needs an approved change order before it is paid: bill up to the contract quantity here and the rest on a change order line, unless your subcontract pays measured quantities.`);
    else if (x.qtyShare >= 0.9 && x.balance > 0 && x.finalQty == null) F("info", `${x.label}: ${Math.floor(x.qtyShare * 100)}% of the contract quantity is used. If the field says more is coming, ask for the change order now, before the line runs over.`);
    if (x.periodQty < 0) F("info", `${x.label}: a negative quantity this period (${q(x, x.periodQty)}) takes ${dollars(-x.period)} back. Say why on the pay app (a re-measure, a correction), so the reviewer does not read it as a typo.`);
    if (x.completed < 0) F("high", `${x.label}: completed to date is below zero. The previous figures or this period's correction are wrong.`);
    if (Math.abs(x.drift) >= 1) F("info", `${x.label}: billed to date is ${dollars(x.completed)}, but ${q(x, x.toDateQty)} x ${formatUnitPrice(x.price)} is ${dollars(x.expected)} (${x.drift > 0 ? "+" : ""}${dollars(x.drift)}). Rounding each period's amount to the cent drifts from the to-date quantity; settle the cents on the final pay app, or bill this period as the difference if your GC prefers.`);
    if (x.finalQty != null && x.finalQty !== x.qty) {
      const d = x.finalValue - x.scheduled;
      F(d > 0 ? "high" : "info", `${x.label}: the final quantity you expect, ${q(x, x.finalQty)}, is ${d > 0 ? "over" : "under"} the contract ${q(x, x.qty)} by ${dollars(Math.abs(d))}. ${d > 0 ? "Ask for the change order with the measurement now." : "Expect the GC to deduct the unused quantity; check whether your subcontract re-prices a large underrun."}`);
    }
  }
  out.findings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
  return out;
}

const cents = (c) => (c / 100).toFixed(2);

/** The continuation sheet (G703 shape, quantity columns added) as CSV for a spreadsheet or a GC portal. */
export function continuationCsv(result) {
  const head = ["Item", "Description", "Unit", "Unit price", "Contract qty", "Scheduled value", "Previous qty", "This period qty", "Qty to date", "From previous application", "This period", "Total completed", "% complete", "Balance to finish", "Retainage"];
  const rows = result.lines.map((x) => [
    x.item, x.desc, x.unit, plainPrice(x.price), plainQty(x.qty), cents(x.scheduled), plainQty(x.prevQty), plainQty(x.periodQty), plainQty(x.toDateQty),
    cents(x.fromPrevious), cents(x.period), cents(x.completed), x.scheduled ? ((x.completed / x.scheduled) * 100).toFixed(1) : "0.0", cents(x.balance), cents(x.retainage),
  ].map(csvCell).join(","));
  const t = result.totals;
  const total = ["", "Totals", "", "", "", cents(t.scheduled), "", "", "", cents(t.fromPrevious), cents(t.period), cents(t.completed), t.scheduled ? ((t.completed / t.scheduled) * 100).toFixed(1) : "0.0", cents(t.balance), cents(t.retainage)].map(csvCell).join(",");
  return [head.join(","), ...rows, total].join("\n");
}

/** Each overrun as a pending change order row in the change order log's columns. */
export function changeOrderCsv(result) {
  const head = "Number,Description,Status,Amount,Billed";
  const rows = result.lines.filter((x) => x.overrunQty > 0).map((x, i) =>
    [`QTY-${i + 1}`, `${x.desc || x.item || "Line"} quantity overrun: ${plainQty(x.overrunQty)}${x.unit ? ` ${x.unit}` : ""} at ${formatUnitPrice(x.price)}`, "pending", cents(x.overrunValue), "0.00"].map(csvCell).join(","));
  return [head, ...rows].join("\n");
}

export function summaryText(result, s = {}) {
  const t = result.totals;
  if (!t) return "";
  const lines = [
    `${s.project ? `${s.project}: ` : ""}unit-price pay application, ${result.lines.length} line${result.lines.length === 1 ? "" : "s"}`,
    `Contract (quantity x unit price): ${dollars(t.scheduled)}`,
    `Work this period: ${dollars(t.period)}; completed to date: ${dollars(t.completed)} (${t.scheduled ? ((t.completed / t.scheduled) * 100).toFixed(1) : "0.0"}%)`,
    `Retainage at ${pctText(t.rate)}: ${dollars(t.periodRetainage)} this period, ${dollars(t.retainage)} to date`,
    `Due this period before any other deductions: ${dollars(t.currentDue)}`,
    `Balance to finish: ${dollars(t.balance)}`,
  ];
  if (t.overrunValue) lines.push(`Quantity overruns past the contract quantities: ${dollars(t.overrunValue)}, for change orders`);
  if (t.forecastLines) lines.push(`Forecast from final quantities (${t.forecastLines} line${t.forecastLines === 1 ? "" : "s"}): ${t.forecastChange >= 0 ? "+" : ""}${dollars(t.forecastChange)} against the contract`);
  for (const f of result.findings) lines.push(`${f.severity === "high" ? "Check" : "Note"}: ${f.title}`);
  return lines.join("\n");
}

export const SAMPLE_SETTINGS = { retainage: "10", project: "Example Commerce Park, Phase 2" };
export function sampleLog() {
  return [
    "Item,Description,Unit,Unit price,Contract quantity,Previous quantity,This period quantity,Final quantity",
    "1,Mobilization,LS,18500,1,1,0,",
    "2,Unclassified excavation,CY,6.85,12400,8150,3420,13100",
    "3,Storm pipe 18 in. RCP,LF,62.40,1860,1120,560,",
    "4,Catch basins,EA,3150,14,6,9,",
    "5,Aggregate base course,TON,28.75,5200,0,1873.42,",
    "6,Concrete curb and gutter,LF,24.10,3400,0,0,",
  ].join("\n");
}
