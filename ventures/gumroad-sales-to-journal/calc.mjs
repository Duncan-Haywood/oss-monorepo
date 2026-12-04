// Gumroad sales export -> accounting journal.
//
// Gumroad pays creators a net deposit that hides the sales, the Gumroad fee and any refunds.
// Bookkeepers need those split out, and a payout that straddles a month end split in two.
// This module reads the sales CSV (Gumroad Analytics > Sales > Export, or the Payouts
// "download CSV"), splits every sale into sales, shipping income, tax you collected, fees and
// refunds, proves the rows add up to the payout, and writes balanced journals for Xero,
// QuickBooks Online, QuickBooks Desktop (IIF) and a plain CSV.
//
// Gumroad's real column names and amount definitions come from its open-source code
// (github.com/antiwork/gumroad at c58af153: app/services/exports/purchase_export_service.rb,
// app/services/exports/payouts/csv.rb and base.rb, app/modules/purchase/accounting.rb). The older
// alias path (a "Price" column excluding shipping) is kept for hand-made sheets. Each importer's
// layout is from memory of Xero and QuickBooks help documents; no real export or live import was tested. Column names are matched by several aliases, a sale whose
// parts do not add to its net is flagged, and a row no rule explains is never dropped: it lands in an
// "uncategorised" line and is reported, so the journal still equals the net.
//
// Everything is integer cents. Nothing here touches the network or the DOM.

export const CATEGORIES = {
  sales: { label: "Product sales (gross)", account: "Gumroad Sales" },
  shipping: { label: "Shipping charged to buyers", account: "Gumroad Shipping Income" },
  tax: { label: "Sales tax / VAT you collected (liability)", account: "Gumroad Sales Tax Payable" },
  refunds: { label: "Refunds", account: "Gumroad Refunds" },
  fees: { label: "Gumroad fees", account: "Gumroad Fees" },
  uncategorised: { label: "Uncategorised Gumroad items", account: "Gumroad Uncategorised" },
  clearing: { label: "Gumroad clearing (matches the payout deposit)", account: "Gumroad Clearing" },
};
export const CATEGORY_ORDER = Object.keys(CATEGORIES);

export const defaultMapping = () => Object.fromEntries(CATEGORY_ORDER.map((k) => [k, CATEGORIES[k].account]));

// One "key = Account name" per line; blank lines and # comments are ignored.
export function parseMapping(text) {
  const out = defaultMapping(), errors = [];
  String(text || "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const m = line.match(/^([a-z]+)\s*[=:]\s*(.+)$/i);
    if (!m) { errors.push(`Line ${i + 1}: expected "category = account", got "${line}"`); return; }
    const key = m[1].toLowerCase();
    if (!CATEGORIES[key]) { errors.push(`Line ${i + 1}: unknown category "${m[1]}" (use ${CATEGORY_ORDER.join(", ")})`); return; }
    out[key] = m[2].trim();
  });
  return { mapping: out, errors };
}
export const mappingText = (mapping = defaultMapping()) => CATEGORY_ORDER.map((k) => `${k} = ${mapping[k]}`).join("\n");

const dollars = (c) => ((t) => (c < 0 && /[1-9∞]/.test(t) ? "-" : "") + t)((Math.abs(c) / 100).toFixed(2));
// One formatter, built once: toLocaleString with options builds a new Intl.NumberFormat on every call,
// which was most of a large file's read time (same locale and options, so the same text).
const MONEY_FMT = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (c, cur = "USD") => ((t) => (c < 0 && /[1-9∞]/.test(t) ? "-" : "") + t)(MONEY_FMT.format(Math.abs(c / 100)) + " " + cur);

// ---- parsing ----------------------------------------------------------------

function splitLine(line, d) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const norm = (h) => h.trim().toLowerCase().replace(/^\uFEFF/, "").replace(/[\s_]+/g, "-").replace(/\(.*\)$/, "").replace(/-+$/, "");

export function parseAmount(s) {
  const t = String(s ?? "").trim().replace(/\s/g, "");
  if (t === "") return null;
  let u = t;
  if (/^-?\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t)) u = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d+,\d{1,2}$/.test(t)) u = t.replace(",", ".");
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) u = t.replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(u)) return NaN;
  return Math.round(parseFloat(u) * 100);
}

// Returns YYYY-MM-DD or null. Accepts ISO (with a time), DD.MM.YYYY, and slashed dates read per `order`.
export function parseDate(s, order = "mdy") {
  const t = String(s ?? "").trim();
  if (!t) return null;
  let y, m, d, x;
  if ((x = t.match(/^(\d{4})-(\d{2})-(\d{2})/))) [y, m, d] = [x[1], x[2], x[3]];
  else if ((x = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/))) [d, m, y] = [x[1], x[2], x[3]];
  else if ((x = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/))) { if (order === "dmy") [d, m, y] = [x[1], x[2], x[3]]; else [m, d, y] = [x[1], x[2], x[3]]; }
  else return null;
  const dt = new Date(Date.UTC(+y, +m - 1, +d));
  if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +m - 1 || dt.getUTCDate() !== +d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const UNPAID = "(no payout ID)";
const ALL = "all rows";
const TRUE = /^(true|yes|y|1|refunded)$/i;

// Rows are grouped by payout id when the export has one; otherwise the whole file is one group and
// the deposit is supplied by the caller (opts.expected, from the bank / PayPal / Gumroad payouts page).
// An optional `type` column containing "payout" states the deposit.
export function parsePayouts(text, opts = {}) {
  const findings = [];
  const add = (severity, title, detail, line) => findings.push({ severity, title, detail, line: line || 0 });
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
  const first = lines.findIndex((l) => l.trim());
  const none = { payouts: [], findings, summary: { rows: 0, payouts: 0 } };
  if (first < 0) { add("error", "The file is empty", "Paste or choose a Gumroad sales CSV."); return none; }
  const d = (lines[first].match(/\t/g) || []).length > (lines[first].match(/,/g) || []).length ? "\t" : ",";
  const head = splitLine(lines[first], d).map(norm);
  const col = (...names) => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
  const I = {
    payout: col("payout-id", "payout", "payout-reference"),
    effective: col("payout-date", "paid-out-on", "payout-created-at"),
    id: col("sale-id", "purchase-id", "order-id", "id"),
    created: col("date", "purchase-date", "sale-date", "created-at", "created"),
    currency: col("currency", "price-currency"),
    price: col("price", "product-price", "amount", "gross"),
    shipping: col("shipping", "shipping-price"),
    tax: col("taxes", "tax", "sales-tax", "vat"),
    fee: col("fees", "fee", "gumroad-fees", "gumroad-fee"),
    net: col("net-total", "net", "net-earnings", "seller-revenue", "you-receive"),
    refunded: col("refunded", "is-refunded", "refunded?", "refund"),
    refundAmt: col("refunded-amount", "amount-refunded"),
    item: col("item-name", "product-name", "product", "item"),
    type: col("type", "transaction-type"),
    // Gumroad's real exports (github.com/antiwork/gumroad, app/services/exports): "Sale Price ($)" includes shipping
    // and tax, and "Net Total ($)" is Sale Price minus the fee (app/modules/purchase/accounting.rb).
    salePrice: col("sale-price"),
    partial: col("partial-refund"),
    fully: col("fully-refunded?", "fully-refunded"),
  };
  const inclusive = I.salePrice >= 0;
  const missing = [];
  if (I.net < 0) missing.push("net total");
  if (I.price < 0 && !inclusive) missing.push("price");
  if (missing.length) {
    add("error", "This does not look like a Gumroad sales export", `Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. In Gumroad open Analytics > Sales (or Payouts) and choose Export / Download CSV, then paste the whole file here.`, first + 1);
    return none;
  }
  const get = (cells, k) => (I[k] >= 0 ? (cells[I[k]] ?? "").trim() : "");
  const byId = new Map();
  const bucket = (id) => { if (!byId.has(id)) byId.set(id, { id, effective: null, stated: null, currency: "", rows: [] }); return byId.get(id); };
  let rows = 0;
  for (let i = first + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const cells = splitLine(lines[i], d);
    const rid = get(cells, "id") || `line ${i + 1}`;
    const pid = I.payout >= 0 ? get(cells, "payout") || UNPAID : ALL;
    const s = bucket(pid);
    const eff = parseDate(get(cells, "effective"), opts.dateOrder);
    if (eff && !s.effective) s.effective = eff;
    const netS = get(cells, "net"), net = parseAmount(netS);
    const typ = get(cells, "type"), firstCell = (cells[0] || "").trim();
    // Gumroad appends a "Totals" row (and in the payout CSV, "Subtotal - ..." rows); they repeat the rows above.
    if (/^totals?$/i.test(typ) || /^totals?$/i.test(firstCell)) { if (inclusive && I.type >= 0 && net !== null && !Number.isNaN(net) && s.stated === null) s.stated = net; continue; }
    if (/^subtotal\b/i.test(typ) || /^subtotal\b/i.test(firstCell)) continue;
    if (inclusive) {
      if (net === null) { add("warning", "Row has no net total", `${rid} was skipped.`, i + 1); continue; }
      const v = {};
      let bad = Number.isNaN(net);
      for (const k of ["salePrice", "shipping", "tax", "fee", "partial"]) { const x = parseAmount(get(cells, k)); if (Number.isNaN(x)) bad = true; v[k] = x == null ? 0 : x; }
      if (bad) { add("error", `An amount on ${rid} is not a number`, "The row is left out, so its payout will not add up.", i + 1); continue; }
      const cur = get(cells, "currency").toUpperCase();
      if (cur && !s.currency) s.currency = cur;
      const parts = [];
      const push = (k, amt) => { if (amt) parts.push({ k, amt }); };
      let rowNet = net;
      const known = I.type < 0 || /^(sale|payout fee)$/i.test(typ) || /refund|chargeback/i.test(typ);
      if (!known) {
        // Affiliate credits, credits, PayPal / Stripe Connect payout deductions, technical adjustments: not a sale.
        push("uncategorised", net);
        add("info", `${rid}: "${typ}" row booked to uncategorised`, `${money(net)}. Gumroad writes these rows for affiliate credits, fee credits, sales paid out by PayPal or Stripe Connect directly, and adjustments; reclassify them in your books.`, i + 1);
      } else if (/refund|chargeback/i.test(typ)) {
        // payout CSV refund rows carry negative amounts; a returned fee is a negative fee
        push("refunds", v.salePrice - v.tax);
        push("tax", v.tax);
        push("fees", -v.fee);
      } else {
        push("sales", v.salePrice - v.shipping - v.tax);
        push("shipping", v.shipping);
        push("tax", v.tax);
        push("fees", -v.fee);
        // Sales export: one row per purchase, refund shown by flags; Net Total does not net the refund out.
        const full = I.type < 0 && (TRUE.test(get(cells, "fully")) || (TRUE.test(get(cells, "refunded")) && v.partial === 0));
        if (full) {
          push("refunds", -(v.salePrice - v.tax));
          push("tax", -v.tax);
          push("fees", v.fee);
          rowNet = 0;
          add("info", `${rid}: fully refunded, fee assumed returned`, "The Sales export does not show whether Gumroad kept part of its fee on this refund. The payout CSV does; use it for an exact journal.", i + 1);
        } else if (I.type < 0 && v.partial > 0) {
          push("refunds", -v.partial);
          rowNet = net - v.partial;
          add("info", `${rid}: partial refund of ${money(v.partial)}`, "Booked to refunds with the fee unchanged; the Sales export does not show any fee Gumroad returned on it. The payout CSV does.", i + 1);
        }
      }
      const residual = rowNet - parts.reduce((a, p) => a + p.amt, 0);
      if (residual !== 0) { push("uncategorised", residual); add("error", `Parts do not add up to the net total on ${rid}`, `Sale price ${money(v.salePrice)} - fee ${money(v.fee)} should equal the net total ${money(net)}. The ${money(residual)} difference is booked to uncategorised.`, i + 1); }
      s.rows.push({ line: i + 1, id: rid, item: get(cells, "item"), gross: v.salePrice, fee: v.fee, net: rowNet, refunded: parts.some((p) => p.k === "refunds"), parts, created: parseDate(get(cells, "created"), opts.dateOrder) });
      rows++;
      continue;
    }
    if (/^payout/i.test(get(cells, "type"))) { if (net !== null && !Number.isNaN(net)) s.stated = (s.stated || 0) + Math.abs(net); continue; } // the deposit itself
    if (net === null) { add("warning", "Row has no net total", `${rid} was skipped.`, i + 1); continue; }
    const amts = {};
    let bad = Number.isNaN(net);
    for (const k of ["price", "shipping", "tax", "fee", "refundAmt"]) { const v = parseAmount(get(cells, k)); if (Number.isNaN(v)) bad = true; amts[k] = v == null ? 0 : v; }
    if (bad) { add("error", `An amount on ${rid} is not a number`, "The row is left out, so its payout will not add up.", i + 1); continue; }
    const cur = get(cells, "currency").toUpperCase();
    if (cur && s.currency && cur !== s.currency) add("warning", `Mixed currencies in ${pid === ALL ? "the export" : `payout ${pid}`}`, `${cur} row among ${s.currency} rows. Journals assume one currency per payout.`, i + 1);
    if (cur && !s.currency) s.currency = cur;
    const refunded = TRUE.test(get(cells, "refunded")) || amts.refundAmt > 0;
    // Gumroad fee columns are usually positive numbers meaning a cost; a negative one is read as a cost too.
    const fee = Math.abs(amts.fee);
    const parts = [];
    const push = (k, amt) => { if (amt) parts.push({ k, amt }); };
    push("sales", amts.price);
    push("shipping", amts.shipping);
    // Tax is the buyer's, so it only belongs in the payout when the row's own arithmetic says Gumroad paid it out.
    const taxInNet = amts.tax !== 0 && amts.price + amts.shipping + amts.tax - fee === net + (refunded ? (amts.refundAmt || amts.price + amts.shipping + amts.tax) : 0);
    if (taxInNet) push("tax", amts.tax);
    push("fees", -fee);
    if (refunded) push("refunds", -(amts.refundAmt || amts.price + amts.shipping + (taxInNet ? amts.tax : 0)));
    let residual = net - parts.reduce((a, p) => a + p.amt, 0);
    if (residual !== 0) {
      if (refunded) { push("fees", residual); add("info", `${rid}: refunded sale's fee adjusted by ${money(residual)}`, "The net total on a refunded sale differs from price minus fee minus refund; the difference is booked to fees (Gumroad returning or keeping its fee).", i + 1); }
      else { push("uncategorised", residual); add("error", `Parts do not add up to the net total on ${rid}`, `Price ${money(amts.price)} + shipping ${money(amts.shipping)} - fee ${money(fee)} = ${money(amts.price + amts.shipping - fee)}, but the row says ${money(net)}. The ${money(residual)} difference is journalled to "uncategorised"; check the file was not edited.`, i + 1); }
    }
    s.rows.push({ line: i + 1, id: rid, item: get(cells, "item"), gross: amts.price, fee, net, refunded, parts, created: parseDate(get(cells, "created"), opts.dateOrder) });
    rows++;
  }
  const payouts = [...byId.values()].filter((s) => s.rows.length || s.stated !== null);
  if (!payouts.length) add("error", "No sales rows found", "The header was read but there were no data rows.");
  if (opts.expected != null && Number.isFinite(opts.expected)) {
    const real = payouts.filter((s) => s.id !== UNPAID);
    if (real.length === 1 && real[0].stated === null) real[0].stated = opts.expected;
    else if (real.length === 1 && real[0].stated !== opts.expected) {
      const cur = real[0].currency || "USD";
      add("error", `Payout ${real[0].id}: your bank deposit does not match the payout`, `The file says this payout was ${money(real[0].stated, cur)}, but you entered ${money(opts.expected, cur)} as the deposit in your bank. Check the deposit date and amount on your bank statement before posting this journal.`);
    } else if (real.length !== 1) add("info", "Expected deposit ignored", "It can only be applied when the file holds exactly one payout (or no payout column) without a deposit row of its own.");
  }
  return { payouts, findings, summary: { rows, payouts: payouts.length } };
}

// ---- journals ----------------------------------------------------------------

const lastDay = (ym) => { const [y, m] = ym.split("-").map(Number); return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };

// split: "month" (default) writes one journal per calendar month a payout touches.
export function buildJournals(payouts, opts = {}) {
  const mapping = opts.mapping || defaultMapping();
  const split = opts.split || "month";
  const findings = [];
  const journals = [];
  for (const s of payouts) {
    const sum = s.rows.reduce((a, r) => a + r.net, 0);
    const cur = s.currency || "USD";
    const endDate = s.effective || [...s.rows].map((r) => r.created).filter(Boolean).sort().pop() || null;
    if (s.id === UNPAID) findings.push({ severity: "warning", title: `${s.rows.length} row${s.rows.length === 1 ? "" : "s"} have no payout ID`, detail: "They have no payout ID in the report. They are journalled to Gumroad clearing as a separate group and will not match a bank deposit yet.", line: 0 });
    else if (s.stated === null) findings.push({ severity: "warning", title: `${s.id === ALL ? "The export" : `Payout ${s.id}`} has no payout row and no expected deposit`, detail: `The rows add up to ${money(sum, cur)}. Enter the deposit from your bank, PayPal or Gumroad payout in the box above to check it.`, line: 0 });
    else if (s.stated !== sum) findings.push({ severity: "error", title: `Payout ${s.id}: rows add up to ${money(sum, cur)} but the payout is ${money(s.stated, cur)}`, detail: `Off by ${money(s.stated - sum, cur)}. Rows are missing from the paste, or an amount was skipped. Do not post this journal until the figures agree.`, line: 0 });
    const periods = new Map();
    let undated = 0;
    for (const r of s.rows) {
      let ym = r.created ? r.created.slice(0, 7) : (endDate || "").slice(0, 7);
      if (!r.created) undated++;
      if (split === "none") ym = (endDate || ym || "").slice(0, 7);
      if (!ym) ym = "undated";
      if (!periods.has(ym)) periods.set(ym, new Map());
      const m = periods.get(ym);
      const add = (k, amt) => { if (!amt) return; const e = m.get(k) || { net: 0, count: 0 }; e.net += amt; e.count++; m.set(k, e); };
      for (const p of r.parts) add(p.k, p.amt);
    }
    if (undated) findings.push({ severity: "warning", title: `${undated} row${undated === 1 ? "" : "s"} in payout ${s.id} had no created date`, detail: "They were placed in the payout's final month.", line: 0 });
    const keys = [...periods.keys()].sort();
    if (keys.length > 1) findings.push({ severity: "info", title: `Payout ${s.id} spans ${keys.length} months`, detail: `Written as ${keys.length} journals (${keys.join(", ")}), each balanced to Gumroad clearing, so every month's revenue and fees land in the month they happened. The bank deposit of ${s.stated === null ? "the full amount" : money(s.stated, cur)} then clears both.`, line: 0 });
    keys.forEach((ym, idx) => {
      const m = periods.get(ym), last = idx === keys.length - 1;
      const date = ym === "undated" ? (endDate || "") : last && endDate && endDate.slice(0, 7) === ym ? endDate : lastDay(ym);
      const lines = [];
      for (const k of CATEGORY_ORDER) {
        if (k === "clearing" || !m.has(k)) continue;
        const { net, count } = m.get(k);
        if (net === 0) continue;
        lines.push({ category: k, account: mapping[k], debit: net < 0 ? -net : 0, credit: net > 0 ? net : 0, memo: `${CATEGORIES[k].label} (${count} row${count === 1 ? "" : "s"})` });
      }
      const net = lines.reduce((a, l) => a + l.credit - l.debit, 0);
      if (net !== 0 || !lines.length) lines.push({ category: "clearing", account: mapping.clearing, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0, memo: `Payout ${s.id}${keys.length > 1 ? ` (${ym})` : ""}` });
      journals.push({ payoutId: s.id, period: ym, date, deposit: s.effective, currency: cur, narration: `Gumroad payout ${s.id}${keys.length > 1 ? ` ${ym}` : ""}`, lines, clearing: net });
    });
    const unknown = s.rows.filter((r) => r.parts.some((p) => p.k === "uncategorised"));
    if (unknown.length) findings.push({ severity: "warning", title: `Payout ${s.id} has ${unknown.length} item${unknown.length === 1 ? "" : "s"} no rule recognised`, detail: `${[...new Set(unknown.map((r) => r.item || r.id))].slice(0, 5).join(", ")}. They are journalled to "${mapping.uncategorised}" so the journal still equals the net. Review them and reclassify by hand if needed.`, line: unknown[0].line });
  }
  return { journals, findings };
}

export function uncategorisedRows(payouts) {
  return payouts.flatMap((s) => s.rows.filter((r) => r.parts.some((p) => p.k === "uncategorised")).map((r) => ({ payout: s.id, ...r })));
}

export function reconciliation(payouts, journals) {
  return payouts.map((s) => {
    const js = journals.filter((j) => j.payoutId === s.id);
    const sum = js.reduce((a, j) => a + j.clearing, 0);
    return { id: s.id, deposit: s.effective, currency: s.currency || "USD", stated: s.id === UNPAID ? null : s.stated, journalled: sum, periods: js.map((j) => ({ period: j.period, date: j.date, clearing: j.clearing })), agrees: s.id === UNPAID || s.stated === null ? null : s.stated === sum };
  });
}

export function validate(text, opts = {}) {
  const p = parsePayouts(text, opts);
  const b = buildJournals(p.payouts, opts);
  const findings = [...p.findings, ...b.findings];
  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b2) => order[a.severity] - order[b2.severity]);
  return { payouts: p.payouts, journals: b.journals, findings, reconciliation: reconciliation(p.payouts, b.journals), summary: { ...p.summary, journals: b.journals.length } };
}

// ---- exports -----------------------------------------------------------------

const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d[\d,.]*$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; // formula injection guard (CWE-1236)
const csvRow = (a) => a.map(csvCell).join(",");
const fmtDate = (iso, order) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return order === "dmy" ? `${d}/${m}/${y}` : order === "mdy" ? `${m}/${d}/${y}` : iso; };
const journalsOf = (journals, id) => journals.filter((j) => j.payoutId === id).length;
const docNo = (journals, j) => `${j.payoutId}${j.period && j.period !== "undated" && journalsOf(journals, j.payoutId) > 1 ? "-" + j.period : ""}`;

// Xero manual journal import: debits positive, credits negative.
export function toXeroJournalCsv(journals, o = {}) {
  const tax = o.taxRate || "Tax Exempt";
  const rows = [csvRow(["*Narration", "*Date", "Description", "*AccountCode", "*TaxRate", "*Amount"])];
  for (const j of journals) for (const l of j.lines) rows.push(csvRow([j.narration, fmtDate(j.date, o.dateOrder || "dmy"), l.memo, l.account, tax, dollars(l.debit - l.credit)]));
  return rows.join("\r\n") + "\r\n";
}

// QuickBooks Online journal entry import.
export function toQboJournalCsv(journals, o = {}) {
  const rows = [csvRow(["*JournalNo", "*JournalDate", "*AccountName", "Debits", "Credits", "Description", "Name", "Currency"])];
  for (const j of journals) for (const l of j.lines) rows.push(csvRow([docNo(journals, j), fmtDate(j.date, o.dateOrder || "mdy"), l.account, l.debit ? dollars(l.debit) : "", l.credit ? dollars(l.credit) : "", l.memo, "", j.currency]));
  return rows.join("\r\n") + "\r\n";
}

// QuickBooks Desktop IIF general journal: positive = debit, a transaction's lines sum to zero.
export function toIif(journals) {
  const t = (s) => String(s ?? "").replace(/[\t\r\n]+/g, " ");
  const out = ["!TRNS\tTRNSID\tTRNSTYPE\tDATE\tACCNT\tAMOUNT\tDOCNUM\tMEMO", "!SPL\tSPLID\tTRNSTYPE\tDATE\tACCNT\tAMOUNT\tDOCNUM\tMEMO", "!ENDTRNS"];
  for (const j of journals) {
    const date = fmtDate(j.date, "mdy"), doc = t(docNo(journals, j));
    j.lines.forEach((l, i) => out.push(`${i === 0 ? "TRNS" : "SPL"}\t\tGENERAL JOURNAL\t${date}\t${t(l.account)}\t${((l.debit - l.credit) / 100).toFixed(2)}\t${doc}\t${t(l.memo)}`));
    out.push("ENDTRNS");
  }
  return out.join("\r\n") + "\r\n";
}

export function journalsCsv(journals) {
  const rows = [csvRow(["payout", "period", "date", "category", "account", "debit", "credit", "memo"])];
  for (const j of journals) for (const l of j.lines) rows.push(csvRow([j.payoutId, j.period, j.date, l.category, l.account, l.debit ? dollars(l.debit) : "", l.credit ? dollars(l.credit) : "", l.memo]));
  return rows.join("\r\n") + "\r\n";
}

export function findingsCsv(result) {
  return [csvRow(["severity", "line", "title", "detail"]), ...result.findings.map((f) => csvRow([f.severity, f.line || "", f.title, f.detail]))].join("\r\n") + "\r\n";
}

export function decodeBuffer(buf) {
  const u = new Uint8Array(buf);
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder("utf-16le").decode(u);
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder("utf-16be").decode(u);
  return new TextDecoder("utf-8").decode(u);
}

// ---- samples -----------------------------------------------------------------

const HEAD = ["Type", "Sale ID", "Item Name", "Date", "Price", "Shipping", "Taxes", "Fees", "Net Total", "Currency", "Refunded", "Payout ID"];

// items: [date, item, price, fee, refunded, shipping]. A deposit row is added when `withPayoutRow`
// (real exports usually have none, so the deposit is then typed in from the bank).
export function buildReport({ id = "P-2026-10", currency = "USD", items, withPayoutRow = false, totalOverride }) {
  const csv = (v) => (/[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const out = [HEAD.join(",")];
  let net = 0, n = 0;
  for (const [date, item, price, fee, refunded, shipping] of items) {
    n++;
    const bad = typeof price === "string";
    const ship = shipping || 0;
    const nn = bad ? NaN : refunded ? -fee : price + ship - fee;
    if (!Number.isNaN(nn)) net += Math.round(nn * 100);
    out.push(["sale", `S${1000 + n}`, item, `${date} 12:00:00`, bad ? price : price.toFixed(2), ship.toFixed(2), "0.00", fee.toFixed(2), bad ? price : nn.toFixed(2), currency, refunded ? "true" : "false", id].map(csv).join(","));
  }
  if (withPayoutRow) out.push(["payout", "", "", "", "", "", "", "", ((totalOverride ?? net / 100)).toFixed(2), currency, "", id].map(csv).join(","));
  return out.join("\n") + "\n";
}

const SAMPLE_ITEMS = [
  ["2026-09-28", "Notion template pack", 29.00, 3.70, false],
  ["2026-09-29", "Logo design course", 149.00, 15.40, false],
  ["2026-09-30", "Stock photo bundle", 19.00, 2.35, false],
  ["2026-10-01", "Logo design course", 149.00, 15.40, false],
  ["2026-10-02", "Notion template pack", 29.00, 3.70, true],
  ["2026-10-03", "Printed poster", 35.00, 4.25, false, 6.50],
];

const deposit = (items) => items.reduce((a, r) => a + Math.round(((r[4] ? 0 : r[2] + (r[5] || 0)) - r[3]) * 100), 0) / 100;
export const sampleReport = () => buildReport({ items: SAMPLE_ITEMS, withPayoutRow: true });
// The same export after a hand edit: a row dropped from the paste so the payout no longer agrees,
// one sale whose parts do not add to its net, and one amount that is not a number.
export function sampleBrokenReport() {
  const items = SAMPLE_ITEMS.filter((r) => r[1] !== "Printed poster");
  items.push(["2026-10-04", "Mystery item", 10.00, 1.00, false]);
  items.push(["2026-10-04", "Ebook", "12..5", 1.00, false]);
  return buildReport({ items, totalOverride: deposit(SAMPLE_ITEMS), withPayoutRow: true }).replace("10.00,0.00,0.00,1.00,9.00,", "10.00,0.00,0.00,1.00,7.00,");
}
