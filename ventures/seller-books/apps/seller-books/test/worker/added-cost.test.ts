// "Add to cost" on the Inventory page: materials or hauling put into a piece after it was bought are dated rows
// (POST /inventory/items/:id/cost-additions) that raise the item's cost, so they sit in closing inventory while
// it waits and leave with it, and the Schedule C worksheet lists them on Part III line 38 (materials) or 39
// (hauling, freight) instead of line 36. The furniture flipping page on the site describes this.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Line = { line: string; amountCents: number | null };
type Item = { id: string; costCents: number; addedCostCents: number; costIsManual: boolean };

async function partIII(base: string, as: string, year = 2026) {
  const ws = await json<{ partIII: Line[] }>(
    await api(`${base}/reports/schedule-c?year=${year}&mileageRate=70`, { as }),
  );
  return Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
}

describe("adding materials to a piece's cost", () => {
  it("keeps the buying cost on line 36 and the additions on lines 38 and 39", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const table = await json<Item>(
      await api(`${base}/inventory/items`, {
        method: "POST",
        as,
        json: { title: "Coffee table", acquiredDate: "2026-11-01", costCents: 2500 },
      }),
    );
    const add = (body: Record<string, unknown>) =>
      api(`${base}/inventory/items/${table.id}/cost-additions`, { method: "POST", as, json: body });

    const stain = await add({
      date: "2026-11-20",
      kind: "materials",
      amountCents: 1860,
      note: "stain",
    });
    expect(stain.status).toBe(201);
    expect(await json<Item>(stain)).toMatchObject({ costCents: 4360, addedCostCents: 1860 });
    expect((await add({ date: "2026-11-01", kind: "other", amountCents: 4000 })).status).toBe(201);

    // Before the item was bought, or nothing at all: refused.
    expect((await add({ date: "2026-10-31", kind: "materials", amountCents: 100 })).status).toBe(
      400,
    );
    expect((await add({ date: "2026-11-02", kind: "materials", amountCents: 0 })).status).toBe(400);

    expect(await partIII(base, as)).toMatchObject({
      "36": 2500,
      "38": 1860,
      "39": 4000,
      "41": 8360,
      "42": 0,
    });

    // A typed cost is what it cost to buy: the additions stay on top.
    const typed = await api(`${base}/inventory/items/${table.id}`, {
      method: "PATCH",
      as,
      json: { costCents: 3000 },
    });
    expect(await json<Item>(typed)).toMatchObject({ costCents: 8860, addedCostCents: 5860 });

    const list = await json<{ items: { id: string; kind: string }[]; boughtCents: number }>(
      await api(`${base}/inventory/items/${table.id}/cost-additions`, { as }),
    );
    expect(list.boughtCents).toBe(3000);
    expect(list.items.map((a) => a.kind)).toEqual(["other", "materials"]);

    // Removing the hauling takes it off the item and line 39.
    const hauling = list.items[0]?.id;
    const del = await api(`${base}/inventory/items/${table.id}/cost-additions/${hauling}`, {
      method: "DELETE",
      as,
    });
    expect(del.status).toBe(200);
    const after = await partIII(base, as);
    expect(after).toMatchObject({ "36": 3000, "38": 1860, "41": 4860 });
    expect(after["39"]).toBeUndefined();

    // Once it has left inventory nothing more can be added.
    await api(`${base}/inventory/items/${table.id}`, {
      method: "PATCH",
      as,
      json: { status: "written_off", disposedDate: "2026-12-01" },
    });
    expect((await add({ date: "2026-12-02", kind: "materials", amountCents: 500 })).status).toBe(
      400,
    );
  });

  it("leaves a lot's split alone when one of its items takes added cost", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const lot = await json<{ id: string }>(
      await api(`${base}/inventory/lots`, {
        method: "POST",
        as,
        json: {
          name: "Estate sale",
          acquiredDate: "2026-06-01",
          totalCostCents: 4000,
          items: [{ title: "Dresser" }, { title: "Nightstand" }],
        },
      }),
    );
    const lotItems = async () =>
      (
        await json<{ items: (Item & { title: string })[] }>(
          await api(`${base}/inventory/lots/${lot.id}`, { as }),
        )
      ).items;
    const dresser = (await lotItems()).find((i) => i.title === "Dresser");
    expect(dresser?.costCents).toBe(2000);
    const r = await api(`${base}/inventory/items/${dresser?.id}/cost-additions`, {
      method: "POST",
      as,
      json: { date: "2026-06-10", kind: "materials", amountCents: 1000 },
    });
    expect(r.status).toBe(201);

    // A new item in the lot re-splits the $40 three ways; the dresser keeps its $10 on top of its share.
    await api(`${base}/inventory/items`, {
      method: "POST",
      as,
      json: { title: "Mirror", lotId: lot.id },
    });
    const costs = Object.fromEntries((await lotItems()).map((i) => [i.title, i.costCents]));
    expect(costs).toEqual({ Dresser: 1334 + 1000, Nightstand: 1333, Mirror: 1333 });

    const lots = await json<{ items: { id: string; unallocatedCents: number }[] }>(
      await api(`${base}/inventory/lots`, { as }),
    );
    expect(lots.items.find((l) => l.id === lot.id)?.unallocatedCents).toBe(0);
    expect(await partIII(base, as)).toMatchObject({ "36": 4000, "38": 1000, "41": 5000, "42": 0 });
  });
});
