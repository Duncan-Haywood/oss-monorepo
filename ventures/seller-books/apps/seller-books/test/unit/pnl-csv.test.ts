// The P&L statement CSV: one column per month and a Total, every figure buildPnl's own.
import { parseCsv, toCsv } from "@shared/csv";
import { buildPnl, type PnlSaleInput } from "@worker/services/books/pnl";
import { monthsBetween, pnlCsvRows, statementMonths } from "@worker/services/books/pnl-csv";
import { describe, expect, it } from "vitest";

const sale = (o: Partial<PnlSaleInput>): PnlSaleInput => ({
  platform: "ebay",
  kind: "order",
  date: "2026-03-02",
  itemCents: 0,
  shippingChargedCents: 0,
  salesTaxCents: 0,
  refundCents: 0,
  shippingLabelCents: 0,
  fees: [],
  cogsCents: null,
  ...o,
});

const report = () =>
  buildPnl("2026-01-01", "2026-06-30", {
    sales: [
      sale({
        itemCents: 5000,
        shippingChargedCents: 800,
        salesTaxCents: 400,
        shippingLabelCents: 650,
        fees: [
          { kind: "final_value", amountCents: 765 },
          { kind: "per_order", amountCents: 40 },
        ],
        cogsCents: 1200,
      }),
      sale({ platform: "square", date: "2026-03-20", itemCents: 2000, salesTaxCents: 160 }),
      sale({ kind: "refund", date: "2026-05-04", refundCents: 1000 }),
    ],
    charges: [{ platform: "ebay", date: "2026-05-01", kind: "advertising", amountCents: 300 }],
    expenses: [{ platform: null, date: "2026-02-10", amountCents: 1299 }],
  });

const label = (p: string) => (p === "general" ? "General" : p === "ebay" ? "eBay" : "Square");
const rows = () => parseCsv(toCsv(pnlCsvRows(report(), label)));
const line = (r: string[][], name: string) => r.find((x) => x[0] === name) ?? [];

describe("P&L statement CSV", () => {
  it("lists every month of the range, quiet ones as zeros, and a Total", () => {
    const r = rows();
    expect(r[0]?.[0]).toBe("Profit and loss 2026-01-01 to 2026-06-30 (USD, cash basis)");
    const header = r.find((x) => x[x.length - 1] === "Total" && x[0] === "") ?? [];
    expect(header).toEqual([
      "",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "Total",
    ]);
    expect(line(r, "Item sales")).toEqual([
      "Item sales",
      "0.00",
      "0.00",
      "70.00",
      "0.00",
      "0.00",
      "0.00",
      "70.00",
    ]);
    expect(line(r, "Less: refunds").slice(5)).toEqual(["-10.00", "0.00", "-10.00"]);
  });

  it("each total equals the report's own figure and each column adds up to its net profit", () => {
    const p = report();
    const r = rows();
    const total = (name: string) => Math.round(Number(line(r, name).at(-1)) * 100) / 100;
    expect(Math.round(total("Revenue") * 100)).toBe(p.total.revenueCents);
    expect(Math.round(total("Gross profit") * 100)).toBe(p.total.grossProfitCents);
    expect(Math.round(total("Net profit") * 100)).toBe(p.total.netProfitCents);
    expect(Math.round(total("Marketplace fees") * 100)).toBe(-p.total.feesCents);
    for (let col = 1; col <= 7; col++) {
      const v = (name: string) => Math.round(Number(line(r, name)[col]) * 100);
      expect(v("Item sales") + v("Shipping charged to buyers") + v("Less: refunds")).toBe(
        v("Revenue"),
      );
      expect(
        v("Revenue") +
          v("Marketplace fees") +
          v("Postage (shipping labels)") +
          v("Cost of goods sold"),
      ).toBe(v("Gross profit"));
      expect(v("Gross profit") + v("Other expenses")).toBe(v("Net profit"));
    }
  });

  it("keeps sales tax out of revenue, split by who collected it", () => {
    const r = rows();
    expect(line(r, "Collected and sent by marketplaces").at(-1)).toBe("4.00");
    expect(line(r, "Collected by you (yours to file)").at(-1)).toBe("1.60");
    expect(line(r, "Revenue").at(-1)).toBe("68.00");
  });

  it("breaks fees out by kind and the range by platform, with the General row for expenses", () => {
    const r = rows();
    expect(line(r, "Final value fee").at(-1)).toBe("-7.65");
    expect(line(r, "Ads / promoted listings")[5]).toBe("-3.00");
    const platformTotal = r.filter((x) => x[0] === "Total").at(-1) ?? [];
    expect(platformTotal.at(-1)).toBe(line(r, "Net profit").at(-1));
    expect(line(r, "General")).toEqual([
      "General",
      "0",
      "0.00",
      "0.00",
      "0.00",
      "0.00",
      "0.00",
      "-12.99",
      "-12.99",
    ]);
    expect(r.some((x) => x[0]?.includes("no inventory item linked"))).toBe(true);
  });

  it("names months across a year end, and shows only active months past three years", () => {
    expect(monthsBetween("2025-11-15", "2026-02-01")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    const long = buildPnl("2020-01-01", "2026-12-31", {
      sales: [sale({ itemCents: 100 })],
      charges: [],
      expenses: [],
    });
    expect(statementMonths(long)).toEqual(["2026-03"]);
  });
});
