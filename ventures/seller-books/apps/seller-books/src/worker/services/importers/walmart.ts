// Walmart Marketplace reconciliation report ("recon report": Seller Center > Payments > Statements, Download,
// or the Recon Report API's CSV). docs/IMPORTERS.md#walmart.
//
// The report is LONG: one row is one amount of one order line. A sale of one item with shipping is several rows
// sharing the order and line numbers, each with its own "Amount Type" (Product Price, Shipping, Product Tax,
// Product Tax Withheld, Commission on Product, ...) and "Amount". So rows are grouped back into one sale per
// order line, transaction type and day, then each amount goes to its place.
//
// Sources (2026-11-30): the column names are the keys of Walmart's own "Recon Report JSON" sample
// (developer.walmart.com/us-marketplace/docs/recon-report-json), with the Seller Center guide's spellings
// ("Walmart.com Order #", "Walmart.com PO #", "Walmart.com Order Line #", "Partner Item ID") as fallbacks; the
// Amount Type values and the two transaction types (sale, refund) are the guide's ("Payment statements and
// transactions", marketplacelearn.walmart.com). Neither page says how amounts are signed, so this importer never
// reads meaning from a sign on a sale or refund row: what an amount is comes from its Amount Type and the row's
// Transaction Type, and its size from the absolute value. Only "Fee/Reimbursement" is read by sign (negative is a
// charge, positive a reimbursement), as an accounting integrator's help page describes it (synder.com). The
// fixture is written to these names; it is not a real export.
import type { ChargeKind } from "@shared/enums";
import {
  emptyResult,
  type ImportParseResult,
  normHeader,
  type ParsedFee,
  parseDate,
  parseMoney,
  parseQuantity,
  readTable,
  rowKey,
  sumFees,
} from "./parse";

const SPEC = {
  type: { names: ["Transaction Type"], required: true },
  amountType: { names: ["Amount Type"], required: true },
  amount: { names: ["Amount"], required: true },
  date: {
    names: ["Transaction Posted Timestamp", "Transaction Date Time", "Transaction Date"],
    required: true,
  },
  orderId: { names: ["Customer Order #", "Walmart.com Order #", "Customer Order Number"] },
  poId: { names: ["Purchase Order #", "Walmart.com PO #", "Walmart.com P.O. #"] },
  line: {
    names: [
      "Purchase Order line #",
      "Walmart.com P.O. Line #",
      "Walmart.com Order Line #",
      "Customer Order line #",
    ],
  },
  title: { names: ["Partner Item Name"] },
  sku: { names: ["Partner Item Id", "Partner Item ID (SKU)", "SKU"] },
  quantity: { names: ["Ship Qty", "Shipped Qty"] },
  description: { names: ["Transaction Description"] },
  fulfillment: { names: ["Fulfillment Type"] },
  currency: { names: ["Currency"] },
} as const;

type Field = keyof typeof SPEC;

type Slot = "item" | "shipping" | "tax" | "withheld" | "commission" | "fulfillment" | "feeOrCredit";

/** Amount types by normalised name ("Commission on Product" -> "commissiononproduct"). */
const AMOUNT_TYPES: Record<string, Slot> = {
  productprice: "item",
  shipping: "shipping",
  shippingprice: "shipping",
  producttax: "tax",
  shippingtax: "tax",
  othertax: "tax",
  othertaxfees: "tax",
  producttaxwithheld: "withheld",
  shippingtaxwithheld: "withheld",
  othertaxwithheld: "withheld",
  othertaxfeeswithheld: "withheld",
  commissiononproduct: "commission",
  commissiononshipping: "commission",
  feereimbursement: "feeOrCredit",
};

/** Walmart Fulfillment Services fees ("WFS Fulfillment fee", "WFS Inventory Fee", "WFS StorageFee"...). */
const isWfs = (normalised: string) => normalised.startsWith("wfs");

type TxType = "sale" | "refund" | "adjustment" | "skip";

/** Transaction types by normalised name. The guide names sale and refund; the API also uses ADJMNT. */
const TX_TYPES: Record<string, TxType> = {
  sale: "sale",
  refund: "refund",
  refunded: "refund",
  return: "refund",
  adjmnt: "adjustment",
  adjustment: "adjustment",
  paymentsummary: "skip", // the statement's own total: money movement, not income
};

interface Group {
  type: "sale" | "refund";
  key: string;
  firstLine: number;
  date: string;
  orderId: string | null;
  title: string | null;
  sku: string | null;
  quantity: number;
  item: number;
  shipping: number;
  tax: number;
  withheld: number;
  fees: ParsedFee[];
}

export function parseWalmartReconReport(text: string): ImportParseResult {
  const out = emptyResult("walmart", "recon_report");
  const table = readTable<Field>(text, SPEC, "Walmart Marketplace reconciliation report");
  out.rowCount = table.rows.length;
  const groups = new Map<string, Group>();
  const seenCharges = new Map<string, number>();
  let credits = 0;

  for (const row of table.rows) {
    try {
      const rawType = row.get("type") ?? "";
      const tx = TX_TYPES[normHeader(rawType)];
      if (!tx) {
        out.skipped.push({
          line: row.line,
          reason: rawType
            ? `Transaction type "${rawType}" is not one Seller Books reads yet`
            : "Row with no transaction type",
        });
        continue;
      }
      if (tx === "skip") {
        out.skipped.push({ line: row.line, reason: `${rawType} row (money movement, not income)` });
        continue;
      }
      const currency = (row.get("currency") ?? "").toUpperCase();
      if (currency && currency !== "USD") {
        out.skipped.push({
          line: row.line,
          reason: `Currency ${currency} (only USD is supported)`,
        });
        continue;
      }
      const dateText = row.get("date") ?? "";
      const date = parseDate(dateText);
      if (!date) {
        out.skipped.push({ line: row.line, reason: `Unreadable date "${dateText}"` });
        continue;
      }
      const amount = parseMoney(row.get("amount"));
      if (amount == null || amount === 0) {
        out.skipped.push({ line: row.line, reason: `${rawType} row with no amount` });
        continue;
      }
      const rawAmountType = row.get("amountType") ?? "";
      const at = normHeader(rawAmountType);
      const slot: Slot | null = AMOUNT_TYPES[at] ?? (isWfs(at) ? "fulfillment" : null);
      if (!slot) {
        out.skipped.push({
          line: row.line,
          reason: rawAmountType
            ? `Amount type "${rawAmountType}" is not one Seller Books reads yet`
            : "Row with no amount type",
        });
        continue;
      }
      const orderId = row.get("orderId") || null;
      const poId = row.get("poId") || null;
      const description = row.get("description") || null;

      if (tx === "adjustment" || (!orderId && !poId)) {
        // An account-level fee or credit: WFS storage, a reimbursement, a correction. Negative = a cost.
        if (slot !== "feeOrCredit" && slot !== "fulfillment" && slot !== "commission") {
          out.skipped.push({
            line: row.line,
            reason: `${rawType} row of ${rawAmountType} with no order to put it on`,
          });
          continue;
        }
        const kind: ChargeKind =
          slot === "fulfillment" || /\bwfs\b/i.test(description ?? "")
            ? "fulfillment"
            : slot === "commission"
              ? "commission"
              : /advertis|sponsored/i.test(description ?? "")
                ? "advertising"
                : "other";
        const base = rowKey(
          "walmart",
          rawType,
          rawAmountType,
          orderId,
          poId,
          dateText,
          row.get("amount"),
          description,
        );
        const n = (seenCharges.get(base) ?? 0) + 1;
        seenCharges.set(base, n);
        if (amount > 0) credits++;
        out.charges.push({
          externalId: `${n === 1 ? base : `${base}#${n}`}:charge`,
          date,
          kind,
          amountCents: -amount,
          orderId: orderId ?? poId,
          description: [rawAmountType, description].filter(Boolean).join(": ") || null,
        });
        continue;
      }

      const line = row.get("line") || "";
      const key = [tx, orderId ?? "", poId ?? "", line, date].join("|");
      let g = groups.get(key);
      if (!g) {
        g = {
          type: tx,
          key,
          firstLine: row.line,
          date,
          orderId: orderId ?? poId,
          title: null,
          sku: null,
          quantity: 1,
          item: 0,
          shipping: 0,
          tax: 0,
          withheld: 0,
          fees: [],
        };
        groups.set(key, g);
      }
      g.title ??= row.get("title") || null;
      g.sku ??= row.get("sku") || null;
      const qty = parseQuantity(row.get("quantity")) ?? 0;
      if (qty > 1) g.quantity = Math.max(g.quantity, qty);
      const size = Math.abs(amount);
      const column = `Amount (${rawAmountType})`;
      // On a sale a fee is charged; on a refund the commission comes back, a negative fee.
      const feeSign = tx === "sale" ? 1 : -1;
      switch (slot) {
        case "item":
          g.item += size;
          break;
        case "shipping":
          g.shipping += size;
          break;
        case "tax":
          g.tax += size;
          break;
        case "withheld":
          g.withheld += size;
          break;
        case "commission":
          g.fees.push({ kind: "commission", amountCents: feeSign * size, sourceColumn: column });
          break;
        case "fulfillment":
          g.fees.push({ kind: "fulfillment", amountCents: feeSign * size, sourceColumn: column });
          break;
        case "feeOrCredit":
          // Signed in the report: negative is a charge (a positive fee), positive a reimbursement.
          if (amount > 0) credits++;
          g.fees.push({ kind: "other", amountCents: -amount, sourceColumn: column });
          break;
      }
    } catch (e) {
      out.skipped.push({ line: row.line, reason: (e as Error).message });
    }
  }

  let taxKept = 0;
  for (const g of groups.values()) {
    const ext = rowKey("walmart", g.key);
    // Tax Walmart withheld to remit as the marketplace facilitator never reaches the seller; tax not withheld
    // was paid out with the sale.
    const net = g.item + g.shipping + g.tax - g.withheld - sumFees(g.fees);
    if (g.type === "sale") {
      if (g.tax > g.withheld) taxKept++;
      out.sales.push({
        kind: "order",
        externalId: `${ext}:order`,
        orderId: g.orderId,
        date: g.date,
        title: g.title,
        sku: g.sku,
        quantity: g.quantity,
        itemCents: g.item,
        shippingChargedCents: g.shipping,
        salesTaxCents: g.tax,
        refundCents: 0,
        shippingLabelCents: 0,
        netCents: net,
        fees: g.fees,
      });
    } else {
      out.sales.push({
        kind: "refund",
        externalId: `${ext}:refund`,
        orderId: g.orderId,
        date: g.date,
        title: g.title ?? "Walmart refund",
        sku: g.sku,
        quantity: 1,
        itemCents: 0,
        shippingChargedCents: 0,
        salesTaxCents: 0,
        // The goods and shipping handed back; the tax goes back through Walmart, which collected it.
        refundCents: g.item + g.shipping,
        shippingLabelCents: 0,
        netCents: -(g.item + g.shipping) - sumFees(g.fees),
        fees: g.fees,
      });
    }
  }
  out.sales.sort(
    (a, b) => a.date.localeCompare(b.date) || a.externalId.localeCompare(b.externalId),
  );
  if (taxKept > 0) {
    out.warnings.push(
      `${taxKept} sales show more tax than Walmart withheld. Walmart collects and remits sales tax as the marketplace in the US states that tax online sales; check the statement before treating any of it as yours to file.`,
    );
  }
  if (credits > 0) {
    out.warnings.push(
      `${credits} reimbursements or fee credits are booked against fees, which lowers Schedule C line 10. A reimbursement for lost or damaged WFS stock may belong on line 6 (other income) instead: ask your preparer, and mark that stock written off.`,
    );
  }
  return out;
}
