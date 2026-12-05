// The Schedule C worksheet names sales with no item linked when stock that could be what they sold is still
// counted in line 41; linking the sale clears it.
import { describe, expect, it } from "vitest";
import ebayCsv from "../fixtures/ebay-transaction-report.csv?raw";
import { api, json, setupTenant } from "./helpers";

type Ws = {
  partIII: { line: string; amountCents: number | null; note?: string }[];
  warnings: string[];
  unlinkedSales: { orders: number; itemsOnHand: number; itemsOnHandCents: number } | null;
};

describe("unlinked sales and line 41", () => {
  it("warns while a sale has no item, and stops once it is linked", async () => {
    const t = await setupTenant();
    const p = (s: string) => `/api/orgs/${t.orgId}${s}`;
    const item = await json<{ id: string }>(
      await api(p("/inventory/items"), {
        method: "POST",
        as: t.userId,
        json: { title: "Pyrex bowl", acquiredDate: "2026-02-01", costCents: 1000 },
      }),
    );
    const sale = await api(p("/sales"), {
      method: "POST",
      as: t.userId,
      json: { date: "2026-03-10", title: "Pyrex bowl, market stall", itemCents: 3000 },
    });
    expect(sale.status).toBe(201);
    const saleId = (await json<{ id: string }>(sale)).id;

    const ws = async () =>
      json<Ws>(await api(p("/reports/schedule-c?year=2026"), { as: t.userId }));
    let w = await ws();
    expect(w.unlinkedSales).toMatchObject({ orders: 1, itemsOnHand: 1, itemsOnHandCents: 1000 });
    expect(w.partIII.find((l) => l.line === "41")?.amountCents).toBe(1000);
    expect(w.warnings.join(" ")).toMatch(/1 sale in 2026 has no stock item linked/);

    const link = await api(p(`/sales/${saleId}/link-item`), {
      method: "POST",
      as: t.userId,
      json: { itemId: item.id },
    });
    expect(link.status).toBe(200);
    w = await ws();
    expect(w.unlinkedSales).toBeNull();
    expect(w.partIII.find((l) => l.line === "41")?.amountCents).toBe(0);
    expect(w.partIII.find((l) => l.line === "42")?.amountCents).toBe(1000);
    expect(w.warnings.join(" ")).not.toMatch(/no stock item linked/);
  });
});

describe("a crosslisted item sold twice", () => {
  it("the cancelled second order, refunded in full, is not a sale missing its item", async () => {
    const t = await setupTenant();
    const p = (s: string) => `/api/orgs/${t.orgId}${s}`;
    // The boots went to the Poshmark buyer; the eBay order the same hour was cancelled and refunded.
    await api(p("/inventory/items"), {
      method: "POST",
      as: t.userId,
      json: { title: "Leather boots", acquiredDate: "2026-02-01", costCents: 2200 },
    });
    // The fixture's own header row, so the columns are eBay's.
    const header = ebayCsv
      .split("\n")
      .find((l) => l.startsWith('"Transaction creation date"')) as string;
    const csv = [
      '"Transaction report"',
      '"Start date: Jan 1, 2026","End date: Dec 31, 2026"',
      "",
      header,
      '"Apr 18, 2026","Order","05-55555-66666","555555555555-0","buyer_two","B Buyer","Reno","NV","89501","US","81.24","USD","--","--","--","--","--","555555555555","T-2001","Leather boots","","1","85.00","9.00","--","0.00","-0.40","-12.36","--","--","--","--","94.00","USD","--","--","--"',
      '"Apr 18, 2026","Refund","05-55555-66666","555555555555-0","buyer_two","B Buyer","Reno","NV","89501","US","-81.24","USD","--","--","--","--","--","555555555555","T-2001","Leather boots","","1","--","--","--","0.00","0.40","12.36","--","--","--","--","-94.00","USD","--","--","Order cancelled"',
    ].join("\n");
    const imp = await api(p("/imports"), {
      method: "POST",
      as: t.userId,
      json: { report: "ebay_transaction_report", fileName: "ebay.csv", csv },
    });
    expect(imp.status).toBe(201);
    const w = await json<Ws & { lines: { line: string; amountCents: number | null }[] }>(
      await api(p("/reports/schedule-c?year=2026"), { as: t.userId }),
    );
    expect(w.unlinkedSales).toBeNull();
    expect(w.warnings.join(" ")).not.toMatch(/no stock item linked/);
    const line = (n: string) => w.lines.find((l) => l.line === n)?.amountCents;
    expect(line("1")).toBe(9400);
    expect(line("2")).toBe(9400);
    // The boots are still counted on hand: they went to the other platform's buyer only once that sale is in.
    expect(w.partIII.find((l) => l.line === "41")?.amountCents).toBe(2200);
    const pnl = await json<{ total: { ordersWithoutCost: number } }>(
      await api(p("/reports/pnl?from=2026-01-01&to=2026-12-31"), { as: t.userId }),
    );
    expect(pnl.total.ordersWithoutCost).toBe(0);
  });
});

describe("an order cancelled across December 31", () => {
  it("is not a sale missing its item, and its sale and refund stay in their own years", async () => {
    const t = await setupTenant();
    const p = (s: string) => `/api/orgs/${t.orgId}${s}`;
    await api(p("/inventory/items"), {
      method: "POST",
      as: t.userId,
      json: { title: "Leather boots", acquiredDate: "2026-02-01", costCents: 2200 },
    });
    const header = ebayCsv
      .split("\n")
      .find((l) => l.startsWith('"Transaction creation date"')) as string;
    // Ordered on December 30, cancelled and refunded on January 2: the boots went to another platform's buyer.
    const csv = [
      '"Transaction report"',
      '"Start date: Dec 1, 2026","End date: Jan 31, 2027"',
      "",
      header,
      '"Dec 30, 2026","Order","05-55555-77777","555555555556-0","buyer_two","B Buyer","Reno","NV","89501","US","81.24","USD","--","--","--","--","--","555555555556","T-2002","Leather boots","","1","85.00","9.00","--","0.00","-0.40","-12.36","--","--","--","--","94.00","USD","--","--","--"',
      '"Jan 2, 2027","Refund","05-55555-77777","555555555556-0","buyer_two","B Buyer","Reno","NV","89501","US","-81.24","USD","--","--","--","--","--","555555555556","T-2002","Leather boots","","1","--","--","--","0.00","0.40","12.36","--","--","--","--","-94.00","USD","--","--","Order cancelled"',
    ].join("\n");
    const imp = await api(p("/imports"), {
      method: "POST",
      as: t.userId,
      json: { report: "ebay_transaction_report", fileName: "ebay.csv", csv },
    });
    expect(imp.status).toBe(201);
    type Lines = Ws & { lines: { line: string; amountCents: number | null }[] };
    const ws = async (year: number) =>
      json<Lines>(await api(p(`/reports/schedule-c?year=${year}`), { as: t.userId }));
    const amount = (w: Lines, n: string) => w.lines.find((l) => l.line === n)?.amountCents;

    const w2026 = await ws(2026);
    expect(w2026.unlinkedSales).toBeNull();
    expect(w2026.warnings.join(" ")).not.toMatch(/no stock item linked/);
    // Cash method: the sale is 2026's gross receipts, the refund is 2027's returns.
    expect(amount(w2026, "1")).toBe(9400);
    expect(amount(w2026, "2")).toBe(0);
    const w2027 = await ws(2027);
    expect(amount(w2027, "1")).toBe(0);
    expect(amount(w2027, "2")).toBe(9400);

    const pnl = await json<{ total: { ordersWithoutCost: number } }>(
      await api(p("/reports/pnl?from=2026-01-01&to=2026-12-31"), { as: t.userId }),
    );
    expect(pnl.total.ordersWithoutCost).toBe(0);
    const ledgerCsv = await (
      await api(p("/reports/sales-ledger.csv?from=2026-01-01&to=2026-12-31"), { as: t.userId })
    ).text();
    expect(ledgerCsv).toMatch(/Refunded in full: nothing sold/);
    expect(ledgerCsv).not.toMatch(/No inventory item linked/);
  });
});
