// "Returned to the store" (routes/org/inventory.ts, "return-to-store"; 2026-11-30): an item from a lot taken
// back for a refund in one step. The item leaves, the lot's total drops by the refund, the rest of the lot is
// split again, the lot's notes name the return, and a receipt kept on the item moves to the lot. A refund below
// the item's share stays in the lot. The refusals: an item outside a lot, not in stock, with costs added, a
// refund above the lot, a date before the lot, a return in a later year, a viewer.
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
    expect(
      await message(await giveBack(orgId, as, lego.id, { refundCents: 4289, date: "2027-01-05" })),
    ).toContain("same year");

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
