// The profit and loss statement by month: built only from the P&L report, so each column is that month's P&L
// and the total column is the report's total; every month of the range has a column, quiet ones as zero; fee
// kinds are itemised only when there is more than one; the CSV and the PDF carry the same figures.
import { parseCsv } from "@shared/csv";
import { buildPnl } from "@worker/services/books/pnl";
import {
  buildPnlStatement,
  monthLabel,
  monthsBetween,
  PNL_STATEMENT_DISCLAIMER,
  pnlStatementCsv,
  pnlStatementPdf,
} from "@worker/services/books/pnl-statement";
import { describe, expect, it } from "vitest";

const sale = (date: string, over: Record<string, unknown> = {}) => ({
  platform: "ebay",
  kind: "order" as const,
  date,
  itemCents: 10_000,
  shippingChargedCents: 1_000,
  salesTaxCents: 800,
  refundCents: 0,
  shippingLabelCents: 900,
  fees: [{ kind: "final_value", amountCents: 1_300 }],
  cogsCents: 3_000,
  ...over,
});

const report = () =>
  buildPnl("2026-01-01", "2026-04-30", {
    sales: [
      sale("2026-01-10"),
      sale("2026-03-05", {
        platform: "etsy",
        fees: [
          { kind: "transaction", amountCents: 650 },
          { kind: "listing", amountCents: 20 },
        ],
        cogsCents: null,
      }),
      sale("2026-03-20", {
        kind: "refund",
        itemCents: 0,
        shippingChargedCents: 0,
        salesTaxCents: 0,
        refundCents: 2_500,
        shippingLabelCents: 0,
        fees: [],
        cogsCents: null,
      }),
    ],
    charges: [{ platform: "ebay", date: "2026-01-31", kind: "subscription", amountCents: 2_195 }],
    expenses: [{ platform: null, date: "2026-04-02", amountCents: 1_299 }],
  });

/** One line's amount for month column i. */
const at = (s: ReturnType<typeof buildPnlStatement>, label: string, i: number) =>
  row(s, label).monthCents[i] ?? Number.NaN;

const row = (s: ReturnType<typeof buildPnlStatement>, label: string) => {
  const l = s.lines.find((x) => x.label === label);
  if (!l) throw new Error(`no line ${label}`);
  return l;
};

describe("monthsBetween", () => {
  it("lists every month across a year end, inclusive", () => {
    expect(monthsBetween("2025-11-15", "2026-02-01")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(monthsBetween("2026-05-01", "2026-05-31")).toEqual(["2026-05"]);
    expect(monthLabel("2026-03")).toBe("Mar 2026");
  });
});

describe("P&L statement by month", () => {
  it("has a column per month, quiet months as zero, and the report's total", () => {
    const r = report();
    const s = buildPnlStatement(r);
    expect(s.months).toEqual(["2026-01", "2026-02", "2026-03", "2026-04"]);
    expect(s.disclaimer).toBe(PNL_STATEMENT_DISCLAIMER);
    const net = row(s, "Net profit (loss)");
    expect(r.byMonth.map((c) => c.month)).toEqual(["2026-01", "2026-03", "2026-04"]);
    expect(net.monthCents).toEqual([
      r.byMonth[0]?.netProfitCents,
      0,
      r.byMonth[1]?.netProfitCents,
      r.byMonth[2]?.netProfitCents,
    ]);
    expect(net.totalCents).toBe(r.total.netProfitCents);
    // Each column adds up the way the page does.
    for (const [i, m] of s.months.entries()) {
      const c = r.byMonth.find((x) => x.month === m);
      expect(row(s, "Net sales").monthCents[i]).toBe(c?.revenueCents ?? 0);
      expect(row(s, "Gross profit").monthCents[i]).toBe(
        at(s, "Net sales", i) - at(s, "Total cost of sales", i),
      );
      expect(net.monthCents[i]).toBe(
        at(s, "Gross profit", i) - at(s, "Expenses and platform subscriptions", i),
      );
    }
    expect(row(s, "Less refunds").monthCents).toEqual([0, 0, 2_500, 0]);
    // Total of the month columns is the total column, on every line.
    for (const l of s.lines.filter((x) => x.kind !== "heading"))
      expect(
        l.monthCents.reduce((a, b) => a + b, 0),
        l.label,
      ).toBe(l.totalCents);
  });

  it("itemises fee kinds when there is more than one, in the enum's order", () => {
    const s = buildPnlStatement(report());
    const fees = s.lines.filter((l) => l.indent).map((l) => l.label);
    expect(fees).toEqual(["Final value fee", "Transaction fee", "Listing fees"]);
    expect(row(s, "Selling fees, total").totalCents).toBe(1_300 + 650 + 20);
    const one = buildPnlStatement(
      buildPnl("2026-01-01", "2026-01-31", {
        sales: [sale("2026-01-10")],
        charges: [],
        expenses: [],
      }),
    );
    expect(one.lines.some((l) => l.indent)).toBe(false);
    expect(row(one, "Selling fees").totalCents).toBe(1_300);
  });

  it("notes orders with no cost and the sales tax left out", () => {
    const s = buildPnlStatement(report());
    expect(s.ordersWithoutCost).toBe(1);
    expect(s.notes[0]).toMatch(/^1 order has no inventory item linked/);
    expect(s.notes[1]).toContain("$16.00 collected and sent to the state by marketplaces");
    const empty = buildPnlStatement(
      buildPnl("2026-01-01", "2026-12-31", { sales: [], charges: [], expenses: [] }),
    );
    expect(empty.months).toHaveLength(12);
    expect(empty.notes).toEqual([]);
    expect(row(empty, "Net profit (loss)").totalCents).toBe(0);
  });

  it("CSV: a header of months and Total, one row per line in dollars", () => {
    const s = buildPnlStatement(report());
    const rows = parseCsv(pnlStatementCsv(s, "Attic Finds"));
    expect(rows[0]?.[0]).toBe("Profit and loss by month, 2026-01-01 to 2026-04-30");
    expect(rows[1]?.[0]).toBe("Attic Finds");
    expect(rows[4]).toEqual(["", "Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026", "Total"]);
    const net = rows.find((r) => r[0] === "Net profit (loss)");
    expect(net?.at(-1)).toBe((report().total.netProfitCents / 100).toFixed(2));
    expect(rows.find((r) => r[0] === "  Transaction fee")?.[3]).toBe("6.50");
    // Every row is as wide as the header, so a spreadsheet lines them up.
    for (const r of rows) expect(r).toHaveLength(6);
  });

  it("PDF: well formed, one page per twelve months, the figures and the disclaimer in it", () => {
    const s = buildPnlStatement(report());
    const pdf = new TextDecoder().decode(pnlStatementPdf(s, "Attic Finds"));
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    for (const t of [
      "Attic Finds",
      "Mar 2026",
      "Net profit \\(loss\\)",
      "Gross profit",
      "Page 1 of 1",
    ])
      expect(pdf).toContain(t);
    expect(pdf).toContain("not an audited");
    expect(pdf).not.toMatch(/CreationDate/);
    const long = buildPnlStatement(
      buildPnl("2025-01-01", "2026-06-30", {
        sales: [sale("2025-02-01")],
        charges: [],
        expenses: [],
      }),
    );
    const two = new TextDecoder().decode(pnlStatementPdf(long, ""));
    expect(two).toContain("Page 2 of 2");
    // Same input, same bytes.
    expect(pnlStatementPdf(s, "Attic Finds")).toEqual(pnlStatementPdf(s, "Attic Finds"));
  });
});
