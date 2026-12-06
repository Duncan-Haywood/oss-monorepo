// The profit and loss statement by month: the Profit & loss page's figures laid out the way a lender, a landlord, a
// preparer or a bookkeeper expects one (lines down the side, one column per month, a total column), as a CSV and
// a PDF. Built only from the P&L report (pnl.ts), so every figure in it is one the page shows: no second
// computation to drift. Every month of the range gets a column, including a month with no activity (a P&L by
// month that skips a quiet month misleads whoever reads it). Cash basis, as the page: each amount lands in the
// month its row is dated. No timestamp in either file, so the same range gives the same bytes.
import { toCsv } from "@shared/csv";
import { FEE_KIND_LABELS, type FeeKind } from "@shared/enums";
import { fitText, PdfDocument, type PdfPage, wrapText } from "../../lib/pdf";
import type { PnlCell, PnlReport } from "./pnl";
import { pdfAmount } from "./worksheet-pdf";

/** The longest range the statement lays out: five years of month columns. Longer ranges are refused. */
export const MAX_STATEMENT_MONTHS = 60;

export const PNL_STATEMENT_DISCLAIMER =
  "Your own records arranged as a profit and loss statement, cash basis: each amount is counted in the month it is dated. It is not an audited or reviewed financial statement, not a tax return and not tax or accounting advice. Mileage, home office, depreciation and inventory left unsold at year end are on the Schedule C worksheet, not here.";

/** Every month (YYYY-MM) from `from`'s month to `to`'s month, inclusive. */
export function monthsBetween(from: string, to: string): string[] {
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const endY = Number(to.slice(0, 4));
  const endM = Number(to.slice(5, 7));
  const out: string[] = [];
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "2026-03" -> "Mar 2026". */
export function monthLabel(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month.slice(5, 7)} ${month.slice(0, 4)}`;
}

export type StatementLineKind = "heading" | "line" | "subtotal" | "total";

export interface StatementLine {
  kind: StatementLineKind;
  label: string;
  /** One amount per month, in `months` order (empty for a heading). */
  monthCents: number[];
  /** The range's total (null for a heading). */
  totalCents: number | null;
  /** Indented under a subtotal (a fee kind under "Selling fees"). */
  indent?: boolean;
}

export interface PnlStatement {
  from: string;
  to: string;
  months: string[];
  lines: StatementLine[];
  /** Orders in the range with no inventory item linked for some or all units: cost of goods is short. */
  ordersWithoutCost: number;
  /** Sales tax left out of revenue: what marketplaces collected and sent, and what the seller collected. */
  marketplaceSalesTaxCents: number;
  sellerSalesTaxCents: number;
  notes: string[];
  disclaimer: string;
}

/** Fee kinds in the order the enum lists them, then any kind a report brought that the enum does not name. */
function feeKindsIn(total: PnlCell): string[] {
  const known = Object.keys(FEE_KIND_LABELS);
  const present = Object.keys(total.feesByKind).filter((k) => (total.feesByKind[k] ?? 0) !== 0);
  return [
    ...known.filter((k) => present.includes(k)),
    ...present.filter((k) => !known.includes(k)).sort(),
  ];
}

const feeLabel = (k: string) => FEE_KIND_LABELS[k as FeeKind] ?? k.replace(/_/g, " ");

export function buildPnlStatement(report: PnlReport): PnlStatement {
  const months = monthsBetween(report.from, report.to);
  const byMonth = new Map(report.byMonth.map((c) => [c.month, c]));
  const t = report.total;
  const line = (
    kind: StatementLineKind,
    label: string,
    pick: (c: PnlCell) => number,
    indent = false,
  ): StatementLine => ({
    kind,
    label,
    monthCents: months.map((m) => {
      const c = byMonth.get(m);
      return c ? pick(c) : 0;
    }),
    totalCents: pick(t),
    ...(indent ? { indent } : {}),
  });
  const heading = (label: string): StatementLine => ({
    kind: "heading",
    label,
    monthCents: [],
    totalCents: null,
  });
  // Refunds and costs are shown as positive amounts on lines that are subtracted, as a P&L prints them; the
  // subtotal lines say what they are.
  const fees = feeKindsIn(t);
  const lines: StatementLine[] = [
    heading("Income"),
    line("line", "Item sales", (c) => c.itemSalesCents),
    line("line", "Shipping charged to buyers", (c) => c.shippingChargedCents),
    line("line", "Less refunds", (c) => c.refundsCents),
    line("subtotal", "Net sales", (c) => c.revenueCents),
    heading("Cost of sales"),
    line("line", "Cost of goods sold", (c) => c.cogsCents),
    line("line", "Postage and shipping labels", (c) => c.postageCents),
    ...(fees.length > 1
      ? fees.map((k) => line("line", feeLabel(k), (c) => c.feesByKind[k] ?? 0, true))
      : []),
    line("line", fees.length > 1 ? "Selling fees, total" : "Selling fees", (c) => c.feesCents),
    line("subtotal", "Total cost of sales", (c) => c.cogsCents + c.postageCents + c.feesCents),
    line("subtotal", "Gross profit", (c) => c.grossProfitCents),
    heading("Operating expenses"),
    line("line", "Expenses and platform subscriptions", (c) => c.expensesCents),
    line("total", "Net profit (loss)", (c) => c.netProfitCents),
  ];
  const notes: string[] = [];
  if (t.ordersWithoutCost > 0)
    notes.push(
      `${t.ordersWithoutCost} order${t.ordersWithoutCost === 1 ? " has" : "s have"} no inventory item linked for some or all of the units sold, so cost of goods sold is short and profit is overstated. Link them on the Sales page and download again.`,
    );
  if (t.marketplaceSalesTaxCents > 0 || t.sellerSalesTaxCents > 0)
    notes.push(
      `Sales tax is not income and is left out: ${pdfAmount(t.marketplaceSalesTaxCents)} collected and sent to the state by marketplaces${t.sellerSalesTaxCents > 0 ? `, and ${pdfAmount(t.sellerSalesTaxCents)} you collected yourself and report on your own sales tax return` : ""}.`,
    );
  return {
    from: report.from,
    to: report.to,
    months,
    lines,
    ordersWithoutCost: t.ordersWithoutCost,
    marketplaceSalesTaxCents: t.marketplaceSalesTaxCents,
    sellerSalesTaxCents: t.sellerSalesTaxCents,
    notes,
    disclaimer: PNL_STATEMENT_DISCLAIMER,
  };
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** The statement as CSV rows: a title block, the month header, one row per line, then the notes. */
export function pnlStatementCsvRows(s: PnlStatement, shopName: string): string[][] {
  const width = s.months.length + 2;
  const pad = (r: string[]) => [...r, ...Array(Math.max(0, width - r.length)).fill("")];
  return [
    pad([`Profit and loss by month, ${s.from} to ${s.to}`]),
    pad([shopName]),
    pad([s.disclaimer]),
    pad([]),
    ["", ...s.months.map(monthLabel), "Total"],
    ...s.lines.map((l) =>
      l.kind === "heading"
        ? pad([l.label])
        : [
            l.indent ? `  ${l.label}` : l.label,
            ...l.monthCents.map(dollars),
            dollars(l.totalCents ?? 0),
          ],
    ),
    ...(s.notes.length ? [pad([]), ...s.notes.map((n) => pad([n]))] : []),
  ];
}

export function pnlStatementCsv(s: PnlStatement, shopName: string): string {
  return toCsv(pnlStatementCsvRows(s, shopName));
}

// US Letter, landscape: twelve month columns and a total fit across at 7.5 pt.
const W = 792;
const H = 612;
const LEFT = 36;
const RIGHT = W - 36;
const LABEL_W = 150;
const TOP = 48;
const PER_PAGE = 12;

/**
 * The statement as a PDF. Twelve months to a page; a longer range continues on more pages, the total column on
 * every page (the range's total, so it reads the same wherever it is cut). Our own layout, with the disclaimer
 * on the first page and the footer on every page.
 */
export function pnlStatementPdf(s: PnlStatement, shopName: string): Uint8Array<ArrayBuffer> {
  const doc = new PdfDocument({ title: `Profit and loss by month ${s.from} to ${s.to}` });
  const chunks: string[][] = [];
  for (let i = 0; i < Math.max(1, s.months.length); i += PER_PAGE)
    chunks.push(s.months.slice(i, i + PER_PAGE));
  chunks.forEach((chunk, ci) => {
    const page: PdfPage = doc.addPage(W, H);
    let y = TOP;
    page.text(
      LEFT,
      y,
      `Profit and loss by month, ${monthLabel(s.months[0] ?? s.from.slice(0, 7))} to ${monthLabel(s.months.at(-1) ?? s.to.slice(0, 7))}`,
      {
        size: 14,
        font: "bold",
      },
    );
    y += 16;
    page.text(
      LEFT,
      y,
      fitText(
        `${shopName ? `${shopName}  -  ` : ""}${s.from} to ${s.to}, cash basis`,
        RIGHT - LEFT,
        9,
      ),
      {
        size: 9,
      },
    );
    y += 10;
    if (ci === 0) {
      const disc = wrapText(s.disclaimer, RIGHT - LEFT - 16, 8);
      const boxH = disc.length * 10 + 8;
      page.rect(LEFT, y, RIGHT - LEFT, boxH, { fill: 0.93 });
      let dy = y + 13;
      for (const l of disc) {
        page.text(LEFT + 8, dy, l, { size: 8 });
        dy += 10;
      }
      y += boxH + 8;
    }
    y += 14;
    // Month columns share the width right of the labels; the total column gets the same width.
    const cols = chunk.length + 1;
    const colW = Math.min(64, (RIGHT - LEFT - LABEL_W) / cols);
    const colRight = (i: number) => LEFT + LABEL_W + colW * (i + 1);
    const start = s.months.indexOf(chunk[0] ?? "");
    chunk.forEach((m, i) => {
      page.text(colRight(i), y, monthLabel(m), { size: 7.5, font: "bold", align: "right" });
    });
    page.text(colRight(chunk.length), y, "Total", { size: 7.5, font: "bold", align: "right" });
    y += 5;
    page.line(LEFT, y, colRight(chunk.length), y, 0.75);
    y += 11;
    for (const l of s.lines) {
      if (l.kind === "heading") {
        y += 3;
        page.text(LEFT, y, l.label, { size: 8.5, font: "bold" });
        y += 12;
        continue;
      }
      const bold = l.kind !== "line";
      const font = bold ? "bold" : "regular";
      if (bold) page.line(LEFT + LABEL_W, y - 9, colRight(chunk.length), y - 9, 0.25);
      page.text(
        LEFT + (l.indent ? 18 : 8),
        y,
        fitText(l.label, LABEL_W - (l.indent ? 20 : 10), 7.5, font),
        { size: 7.5, font },
      );
      chunk.forEach((_, i) => {
        page.text(colRight(i), y, pdfAmount(l.monthCents[start + i] ?? 0), {
          size: 7,
          font,
          align: "right",
        });
      });
      page.text(colRight(chunk.length), y, pdfAmount(l.totalCents ?? 0), {
        size: 7,
        font,
        align: "right",
      });
      y += l.kind === "total" ? 14 : 11;
      if (l.kind === "total")
        page.line(LEFT + LABEL_W, y - 10, colRight(chunk.length), y - 10, 0.75);
    }
    if (ci === chunks.length - 1 && s.notes.length) {
      y += 10;
      for (const n of s.notes) {
        for (const t of wrapText(n, RIGHT - LEFT - 12, 8)) {
          page.text(LEFT, y, t, { size: 8 });
          y += 10;
        }
        y += 3;
      }
    }
  });
  const total = doc.pages.length;
  doc.pages.forEach((p, i) => {
    p.line(LEFT, H - 34, RIGHT, H - 34, 0.25);
    p.text(
      LEFT,
      H - 22,
      "Seller Books - profit and loss by month - your own records, not an audited statement",
      {
        size: 7,
        gray: 0.35,
      },
    );
    p.text(RIGHT, H - 22, `Page ${i + 1} of ${total}`, { size: 7, gray: 0.35, align: "right" });
  });
  return doc.toBytes();
}
