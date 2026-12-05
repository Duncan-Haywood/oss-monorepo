// "Returned to the store" (routes/org/inventory.ts, "return-to-store"; 2026-11-30): an item from a lot taken
// back for a refund in one step. The item leaves, the lot's total drops by the refund, the rest of the lot is
// split again, the lot's notes name the return, and a receipt kept on the item moves to the lot. A refund below
// the item's share stays in the lot. The refusals: an item outside a lot, not in stock, with costs added, a
// refund above the lot, a date before the lot, a viewer. A return in a later year than the lot (2026-11-30,
// return-later-year) keeps the lot and the year it was bought as they are: the item is written off that day
// and its refund lowers that year's line 36.
import { member } from "@worker/db/schema";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { api, json, setupTenant, testDb } from "./helpers";

interface ItemRow {
  id: string;
  title: string;
  costCents: number;
}
interface LotDetail {
  totalCostCents: number;
  notes: string | null;
  items: ItemRow[];
}

async function receiptRun(orgId: string, as: string) {
  // $39.99 + $24.97 + $14.99 = $79.95 on the shelf; 7.25% tax ($5.80) makes $85.75 at the register.
  const res = await api(`/api/orgs/${orgId}/inventory/lots`, {
    method: "POST",
    as,
    json: {
      name: "Clearance run",
      acquiredDate: "2026-03-14",
      vendor: "Big-box store",
      totalCostCents: 8575,
      splitBy: "receipt",
      notes: "Receipt 0412",
      items: [
        { title: "Lego set", receiptPriceCents: 3999 },
        { title: "Blender", sku: "BL-1", receiptPriceCents: 2497 },
        { title: "Board game", receiptPriceCents: 1499 },
      ],
    },
  });
  expect(res.status).toBe(201);
  const lotId = (await json<{ id: string }>(res)).id;
  const lot = async () =>
    json<LotDetail>(await api(`/api/orgs/${orgId}/inventory/lots/${lotId}`, { as }));
  const byTitle = async () => Object.fromEntries((await lot()).items.map((i) => [i.title, i]));
  return { lotId, lot, byTitle };
}

const giveBack = (orgId: string, as: string, itemId: string, body: unknown) =>
  api(`/api/orgs/${orgId}/inventory/items/${itemId}/return-to-store`, {
    method: "POST",
    as,
    json: body,
  });

describe("returned to the store", () => {
  it("takes the item out, lowers the lot by the refund and splits the rest again", async () => {
    const { userId: as, orgId } = await setupTenant();
    const { lotId, lot, byTitle } = await receiptRun(orgId, as);
    const blender = (await byTitle()).Blender as ItemRow;
    expect(blender.costCents).toBe(2678); // its shelf price plus its share of the tax

    // A receipt kept on the blender itself (the gift receipt) must not be deleted with it.
    const up = await api(
      `/api/orgs/${orgId}/inventory/items/${blender.id}/receipts?name=gift.pdf`,
      {
        method: "POST",
        as,
        headers: { "Content-Type": "application/octet-stream" },
        body: new TextEncoder().encode("%PDF-1.4\n% gift\n%%EOF\n"),
      },
    );
    expect(up.status).toBe(201);
    const receiptId = (await json<{ id: string }>(up)).id;

    // The store gives back its shelf price and its tax: $24.97 + $1.81.
    const res = await giveBack(orgId, as, blender.id, { refundCents: 2678, date: "2026-03-20" });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({
      ok: true,
      lotId,
      totalCostCents: 5897,
      keptInLotCents: 0,
      itemCount: 2,
      unallocatedCents: 0,
      splitUsed: "receipt",
      warnings: [],
    });

    const after = await lot();
    expect(after.totalCostCents).toBe(5897);
    expect(after.notes).toBe(
      "Receipt 0412\nReturned to the store 2026-03-20: Blender (BL-1), $26.78 back.",
    );
    const costs = Object.fromEntries(after.items.map((i) => [i.title, i.costCents]));
    // What is left is what the other two cost: unchanged, since the refund was the blender's whole share.
    expect(costs).toEqual({ "Lego set": 4289, "Board game": 1608 });

    const gone = await api(`/api/orgs/${orgId}/inventory/items/${blender.id}/receipts`, { as });
    expect(gone.status).toBe(404);
    const moved = await api(`/api/orgs/${orgId}/inventory/lots/${lotId}/receipts/${receiptId}`, {
      as,
    });
    expect(moved.status).toBe(200);
  });

  it("keeps a restocking fee in the lot, carried by what is left", async () => {
    const { userId: as, orgId } = await setupTenant();
    const { lot, byTitle } = await receiptRun(orgId, as);
    const blender = (await byTitle()).Blender as ItemRow;
    const res = await giveBack(orgId, as, blender.id, { refundCents: 2400, date: "2026-03-20" });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ totalCostCents: 6175, keptInLotCents: 278 });
    const items = (await lot()).items;
    expect(items.reduce((s, i) => s + i.costCents, 0)).toBe(6175);
  });

  it("refuses what it cannot do right", async () => {
    const { userId: as, orgId } = await setupTenant();
    const { byTitle } = await receiptRun(orgId, as);
    const items = await byTitle();
    const lego = items["Lego set"] as ItemRow;
    const game = items["Board game"] as ItemRow;
    const message = async (r: Response) => {
      expect(r.status).toBe(400);
      return JSON.stringify(await r.json());
    };

    expect(
      await message(await giveBack(orgId, as, lego.id, { refundCents: 9000, date: "2026-03-20" })),
    ).toContain("more than the lot's total");
    expect(
      await message(await giveBack(orgId, as, lego.id, { refundCents: 4289, date: "2026-03-01" })),
    ).toContain("cannot be before");

    // Outside a lot: deleting it is the way.
    const loose = await api(`/api/orgs/${orgId}/inventory/items`, {
      method: "POST",
      as,
      json: { title: "Toaster", costCents: 1200, acquiredDate: "2026-03-14" },
    });
    const looseId = (await json<{ id: string }>(loose)).id;
    expect(
      await message(await giveBack(orgId, as, looseId, { refundCents: 1200, date: "2026-03-20" })),
    ).toContain("Only an item in a lot");

    // Costs added after purchase were not bought from the store.
    const added = await api(`/api/orgs/${orgId}/inventory/items/${lego.id}/added-cost`, {
      method: "POST",
      as,
      json: { kind: "materials", amountCents: 300 },
    });
    expect(added.status).toBe(200);
    expect(
      await message(await giveBack(orgId, as, lego.id, { refundCents: 4289, date: "2026-03-20" })),
    ).toContain("take those back first");

    // No longer in stock.
    const off = await api(`/api/orgs/${orgId}/inventory/items/${game.id}`, {
      method: "PATCH",
      as,
      json: { status: "written_off", disposedDate: "2026-03-18" },
    });
    expect(off.status).toBe(200);
    expect(
      await message(await giveBack(orgId, as, game.id, { refundCents: 1608, date: "2026-03-20" })),
    ).toContain("still in stock");

    // A viewer cannot.
    await testDb()
      .update(member)
      .set({ role: "viewer" })
      .where(and(eq(member.organizationId, orgId), eq(member.userId, as)));
    const viewer = await giveBack(orgId, as, game.id, { refundCents: 1608, date: "2026-03-20" });
    expect(viewer.status).toBe(403);
  });
});

describe("returned to the store in a later year", () => {
  type Line = { line: string; amountCents: number; note?: string };
  const partIII = async (orgId: string, as: string, year: number) => {
    const ws = await json<{ partIII: Line[] }>(
      await api(`/api/orgs/${orgId}/reports/schedule-c?year=${year}&mileageRate=70`, { as }),
    );
    return Object.fromEntries(ws.partIII.map((l) => [l.line, l]));
  };

  it("leaves the year bought alone and takes the refund off the next year's purchases", async () => {
    const { userId: as, orgId } = await setupTenant();
    // A December haul: $90 split evenly over three items, $30 each.
    const made = await api(`/api/orgs/${orgId}/inventory/lots`, {
      method: "POST",
      as,
      json: {
        name: "December haul",
        acquiredDate: "2025-12-20",
        vendor: "Outlet",
        totalCostCents: 9000,
        items: [{ title: "Lamp" }, { title: "Mixer" }, { title: "Rug" }],
      },
    });
    expect(made.status).toBe(201);
    const lotId = (await json<{ id: string }>(made)).id;
    const lot = async () =>
      json<
        LotDetail & { items: (ItemRow & { status: string; storeRefundCents: number | null })[] }
      >(await api(`/api/orgs/${orgId}/inventory/lots/${lotId}`, { as }));
    const mixer = (await lot()).items.find((i) => i.title === "Mixer") as ItemRow;
    expect(mixer.costCents).toBe(3000);
    // Something bought in 2026 as well, so line 36 has purchases to lower.
    const shelf = await api(`/api/orgs/${orgId}/inventory/items`, {
      method: "POST",
      as,
      json: { title: "Shelf", costCents: 5000, acquiredDate: "2026-02-01" },
    });
    expect(shelf.status).toBe(201);

    const before2025 = await partIII(orgId, as, 2025);

    // Back on January 5 with a $2 restocking fee: $28 refunded.
    const res = await giveBack(orgId, as, mixer.id, { refundCents: 2800, date: "2026-01-05" });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({
      ok: true,
      laterYear: true,
      totalCostCents: 9000,
      notRefundedCents: 200,
      purchasesLoweredInYear: 2026,
    });

    // The lot is not rewritten: same total, same split, the item kept, written off with its refund.
    const after = await lot();
    expect(after.totalCostCents).toBe(9000);
    expect(after.items.map((i) => i.costCents)).toEqual([3000, 3000, 3000]);
    expect(after.notes).toContain("Returned to the store 2026-01-05: Mixer, $28.00 back.");
    const gone = after.items.find((i) => i.id === mixer.id);
    expect(gone).toMatchObject({ status: "written_off", storeRefundCents: 2800 });

    // 2025 as filed: $90 bought, $90 on hand at December 31.
    const y2025 = await partIII(orgId, as, 2025);
    expect(y2025["36"]?.amountCents).toBe(9000);
    expect(y2025["41"]?.amountCents).toBe(9000);
    expect(y2025).toEqual(before2025);

    // 2026: $90 opening, $50 bought less the $28 refund, $60 + $50 on hand, so $2 (the fee) in line 42.
    const y2026 = await partIII(orgId, as, 2026);
    expect(y2026["35"]?.amountCents).toBe(9000);
    expect(y2026["36"]?.amountCents).toBe(2200);
    expect(y2026["36"]?.note).toContain("$28.00 the store gave back");
    expect(y2026["41"]?.amountCents).toBe(11000);
    expect(y2026["42"]?.amountCents).toBe(200);

    // A returned item cannot also be donated; putting it back in stock undoes the return.
    const donate = await api(`/api/orgs/${orgId}/inventory/items/${mixer.id}`, {
      method: "PATCH",
      as,
      json: { donatedValueCents: 2000 },
    });
    expect(donate.status).toBe(400);
    const back = await api(`/api/orgs/${orgId}/inventory/items/${mixer.id}`, {
      method: "PATCH",
      as,
      json: { status: "in_stock" },
    });
    expect(back.status).toBe(200);
    expect((await lot()).items.find((i) => i.id === mixer.id)).toMatchObject({
      status: "in_stock",
      storeRefundCents: null,
    });
    expect((await partIII(orgId, as, 2026))["36"]?.amountCents).toBe(5000);
  });

  it("says so when the year's refunds are more than its purchases (line 36 below zero)", async () => {
    const { userId: as, orgId } = await setupTenant();
    const made = await api(`/api/orgs/${orgId}/inventory/lots`, {
      method: "POST",
      as,
      json: {
        name: "December haul",
        acquiredDate: "2025-12-20",
        vendor: "Outlet",
        totalCostCents: 9000,
        items: [{ title: "Lamp" }, { title: "Mixer" }, { title: "Rug" }],
      },
    });
    expect(made.status).toBe(201);
    const lotId = (await json<{ id: string }>(made)).id;
    const lot = await json<LotDetail>(
      await api(`/api/orgs/${orgId}/inventory/lots/${lotId}`, { as }),
    );
    const mixer = lot.items.find((i) => i.title === "Mixer") as ItemRow;
    // Only $10 bought in 2026, so a $28 refund takes line 36 to -$18.
    const small = await api(`/api/orgs/${orgId}/inventory/items`, {
      method: "POST",
      as,
      json: { title: "Mug", costCents: 1000, acquiredDate: "2026-02-01" },
    });
    expect(small.status).toBe(201);
    expect(
      (await giveBack(orgId, as, mixer.id, { refundCents: 2800, date: "2026-01-05" })).status,
    ).toBe(200);

    const ws = await json<{ partIII: Line[]; warnings: string[] }>(
      await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026&mileageRate=70`, { as }),
    );
    const p = Object.fromEntries(ws.partIII.map((l) => [l.line, l]));
    // $90 opening, -$18 purchases, $60 + $10 on hand: $2 (the restocking fee) in line 42.
    expect(p["36"]?.amountCents).toBe(-1800);
    expect(p["42"]?.amountCents).toBe(200);
    const w = ws.warnings.find((x) => x.startsWith("Line 36 is below zero"));
    expect(w).toContain("$28.00");
    expect(w).toContain("$10.00 of purchases");
    expect(w).toContain("$18.00 the refunds exceed purchases by");

    // With enough purchases the warning is gone.
    const y = await json<{ warnings: string[] }>(
      await api(`/api/orgs/${orgId}/reports/schedule-c?year=2025&mileageRate=70`, { as }),
    );
    expect(y.warnings.some((x) => x.startsWith("Line 36 is below zero"))).toBe(false);
  });
});
