// A lot split by receipt (services/books/lots.ts, "receipt"; 2026-11-30, retail-arbitrage-taxes): one store
// run's receipt, its total tax included, shared over the items in proportion to their shelf prices, so each
// item's part of the sales tax is in its own cost and nothing is left unassigned. The even fallback while an
// item has no receipt price, a coupon taking the total below the prices, and a typed price changed later.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

interface LotRow {
  id: string;
  splitBy: string;
  missingReceiptPriceCount: number;
  unallocatedCents: number;
}
interface ItemRow {
  id: string;
  title: string;
  costCents: number;
  receiptPriceCents: number | null;
}

describe("lot cost split by receipt price", () => {
  it("puts each item's share of the sales tax in its cost", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const items = async () =>
      (await json<{ items: ItemRow[] }>(await api(`${base}/inventory/items`, { as }))).items;
    const costs = async () =>
      Object.fromEntries((await items()).map((i) => [i.title, i.costCents]));

    // $39.99 + $24.97 + $14.99 = $79.95 on the shelf; 7.25% tax ($5.80) makes $85.75 at the register.
    const created = await api(`${base}/inventory/lots`, {
      method: "POST",
      as,
      json: {
        name: "Clearance run",
        acquiredDate: "2026-03-14",
        vendor: "Big-box store",
        totalCostCents: 8575,
        splitBy: "receipt",
        items: [
          { title: "Lego set", receiptPriceCents: 3999 },
          { title: "Blender", receiptPriceCents: 2497 },
          { title: "Board game", receiptPriceCents: 1499 },
        ],
      },
    });
    expect(created.status).toBe(201);
    const lot = await json<{ id: string; splitUsed: string; warnings: string[] }>(created);
    expect(lot.splitUsed).toBe("receipt");
    expect(lot.warnings).toEqual([]);
    const c = await costs();
    // 8575 × 3999/7995 = 4289.18, × 2497/7995 = 2678.17, × 1499/7995 = 1607.75: largest remainders round up.
    expect(c).toEqual({ "Lego set": 4289, Blender: 2678, "Board game": 1608 });
    expect(Object.values(c).reduce((s, v) => s + v, 0)).toBe(8575);
    let lots = await json<{ items: LotRow[] }>(await api(`${base}/inventory/lots`, { as }));
    expect(lots.items[0]).toMatchObject({
      splitBy: "receipt",
      missingReceiptPriceCount: 0,
      unallocatedCents: 0,
    });

    // An item added with no receipt price: split evenly until it has one, and the lot says so.
    const added = await api(`${base}/inventory/items`, {
      method: "POST",
      as,
      json: { title: "Mugs", lotId: lot.id },
    });
    expect(added.status).toBe(201);
    const mugs = await json<ItemRow>(added);
    expect(mugs.costCents).toBe(2143); // 8575 / 4, leftover cents to the first items
    lots = await json<{ items: LotRow[] }>(await api(`${base}/inventory/lots`, { as }));
    expect(lots.items[0]).toMatchObject({ missingReceiptPriceCount: 1 });

    // Its price typed in later; the lot total corrected to the receipt with it ($5.00 + tax).
    const priced = await api(`${base}/inventory/items/${mugs.id}`, {
      method: "PATCH",
      as,
      json: { receiptPriceCents: 500 },
    });
    expect(priced.status).toBe(200);
    expect((await json<ItemRow>(priced)).receiptPriceCents).toBe(500);
    const fixed = await api(`${base}/inventory/lots/${lot.id}`, {
      method: "PATCH",
      as,
      json: { totalCostCents: 8575 + 536 },
    });
    expect(fixed.status).toBe(200);
    expect(await json(fixed)).toMatchObject({ splitUsed: "receipt", warnings: [] });
    const after = await costs();
    expect(Object.values(after).reduce((s, v) => s + v, 0)).toBe(9111);
    expect(after.Mugs).toBe(Math.round((9111 * 500) / 8495)); // 536.26

    // A coupon: the total below the shelf prices takes the discount off each item in proportion.
    await api(`${base}/inventory/lots/${lot.id}`, {
      method: "PATCH",
      as,
      json: { totalCostCents: 6796 },
    });
    const discounted = await costs();
    expect(Object.values(discounted).reduce((s, v) => s + v, 0)).toBe(6796);
    expect(discounted["Lego set"]).toBeLessThan(3999);
  });
});
