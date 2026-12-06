// The Profit & loss page as a spreadsheet (GET /reports/pnl.csv): a monthly statement with one column per
// month and a Total, the lines in the order a bookkeeper or a lender reads them (revenue, fees, postage, cost
// of goods, gross profit, expenses, net profit), then the fees by kind month by month, then the same range by
// platform. Every figure is buildPnl's own (pnl.ts), so the Total column equals the page's cards and the
// "By month" table to the cent. Pure function over a PnlReport so it is unit-tested without a database.
import { FEE_KIND_LABELS, type FeeKind } from "@shared/enums";
import type { PnlCell, PnlReport } from "./pnl";

const money = (cents: number) => (cents / 100).toFixed(2);

/** More months than this and the statement shows only the months with activity, not every calendar month. */
export const MAX_EMPTY_MONTH_COLUMNS = 36;

/** Every YYYY-MM from `from` to `to` inclusive (both YYYY-MM-DD). */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const endY = Number(to.slice(0, 4));
  const endM = Number(to.slice(5, 7));
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/**
 * The statement's month columns: every calendar month of the range (a quiet month shows as zeros, which a
 * monthly statement should), unless the range is longer than three years, when only the months with rows.
 */
export function statementMonths(report: PnlReport): string[] {
  const all = monthsBetween(report.from, report.to);
  if (all.length <= MAX_EMPTY_MONTH_COLUMNS) return all;
  return report.byMonth.map((c) => c.month);
}

const LINES: [label: string, value: (c: PnlCell) => number][] = [
  ["Item sales", (c) => c.itemSalesCents],
  ["Shipping charged to buyers", (c) => c.shippingChargedCents],
  ["Less: refunds", (c) => -c.refundsCents],
  ["Revenue", (c) => c.revenueCents],
  ["Marketplace fees", (c) => -c.feesCents],
  ["Postage (shipping labels)", (c) => -c.postageCents],
  ["Cost of goods sold", (c) => -c.cogsCents],
  ["Gross profit", (c) => c.grossProfitCents],
  ["Other expenses", (c) => -c.expensesCents],
  ["Net profit", (c) => c.netProfitCents],
];

const feeLabel = (k: string) => FEE_KIND_LABELS[k as FeeKind] ?? k;

/** CSV rows for the statement; amounts in dollars with two decimals, costs negative so each column adds up. */
export function pnlCsvRows(
  report: PnlReport,
  platformLabel: (p: string) => string,
): (string | number)[][] {
  const months = statementMonths(report);
  const byMonth = new Map(report.byMonth.map((c) => [c.month, c]));
  const t = report.total;
  const cellFor = (month: string): PnlCell | undefined => byMonth.get(month);
  const row = (label: string, value: (c: PnlCell) => number) => [
    label,
    ...months.map((m) => {
      const c = cellFor(m);
      return money(c ? value(c) : 0);
    }),
    money(value(t)),
  ];
  const countRow = (label: string, value: (c: PnlCell) => number) => [
    label,
    ...months.map((m) => {
      const c = cellFor(m);
      return c ? value(c) : 0;
    }),
    value(t),
  ];
  const feeKinds = Object.keys(t.feesByKind)
    .filter((k) => (t.feesByKind[k] ?? 0) !== 0 || report.byMonth.some((c) => c.feesByKind[k]))
    .sort((a, b) => feeLabel(a).localeCompare(feeLabel(b)));
  const platformRow = (label: string, c: PnlCell) => [
    label,
    c.orders,
    money(c.revenueCents),
    money(-c.feesCents),
    money(-c.postageCents),
    money(-c.cogsCents),
    money(c.grossProfitCents),
    money(-c.expensesCents),
    money(c.netProfitCents),
  ];
  const out: (string | number)[][] = [
    [`Profit and loss ${report.from} to ${report.to} (USD, cash basis)`],
    [
      "Built from the marketplace reports and expenses in Seller Books. Bookkeeping records, not a tax return and not tax advice.",
    ],
    [],
    ["", ...months, "Total"],
    ...LINES.map(([label, value]) => row(label, value)),
    [],
    countRow("Orders", (c) => c.orders),
    countRow("Orders with no cost linked", (c) => c.ordersWithoutCost),
    [],
    ["Sales tax (not revenue)"],
    row("Collected and sent by marketplaces", (c) => c.marketplaceSalesTaxCents),
    row("Collected by you (yours to file)", (c) => c.sellerSalesTaxCents),
    row("Refunded by you", (c) => c.sellerSalesTaxRefundedCents),
  ];
  if (feeKinds.length > 0) {
    out.push([], ["Marketplace fees by kind"]);
    for (const k of feeKinds) out.push(row(feeLabel(k), (c) => -(c.feesByKind[k] ?? 0)));
  }
  out.push(
    [],
    ["By platform"],
    [
      "Platform",
      "Orders",
      "Revenue",
      "Marketplace fees",
      "Postage",
      "Cost of goods sold",
      "Gross profit",
      "Other expenses",
      "Net profit",
    ],
    ...report.byPlatform.map((c) => platformRow(platformLabel(c.platform), c)),
    platformRow("Total", t),
    [],
    [
      "Cash basis: each amount is in the month its sale, refund, charge or expense is dated. Costs are negative, so each column adds up to its net profit. Expenses not tied to a platform are in the General row.",
    ],
  );
  if (t.ordersWithoutCost > 0)
    out.push([
      `${t.ordersWithoutCost} order(s) have no inventory item linked for some or all of the units sold, so their cost of goods is missing and profit is overstated. Link them on the Sales page.`,
    ]);
  return out;
}
