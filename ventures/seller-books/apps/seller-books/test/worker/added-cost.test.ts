// "Add to cost" on the Inventory page: materials or hauling put into an item (its own or a lot's) raise its cost, so
// they sit in closing inventory while it waits and leave it with the piece. Each kind is also kept apart, so the
// Schedule C worksheet fills Part III line 38 (materials and supplies) and line 39 (other costs) instead of
// folding them into line 36. The furniture flipping page on the site (/furniture-flipping-taxes) describes this.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Line = { line: string; amountCents: number | null };
type Item = {
  id: string;
  costCents: number;
  costIsManual: boolean;
  materialsCents: number;
  otherCostsCents: number;
};

async function partIII(base: string, as: string, year = 2026) {
  const ws = await json<{ partIII: Line[]; lines: Line[] }>(
    await api(`${base}/reports/schedule-c?year=${year}&mileageRate=70`, { as }),
  );
  return {
    part: Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents])),
    lines: ws.partIII.map((l) => l.line),
  };
}

describe("adding materials and other costs to a piece", () => {
  it("raises its cost and fills lines 38 and 39 apart from line 36", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const table = await json<Item>(
      await api(`${base}/inventory/items`, {
        method: "POST",
        as,
        json: { title: "Coffee table", acquiredDate: "2026-11-01", costCents: 2500 },
      }),
    );
    expect(table).toMatchObject({ materialsCents: 0, otherCostsCents: 0 });

    const add = (kind: string, amountCents: number) =>
      api(`${base}/inventory/items/${table.id}/added-cost`, {
        method: "POST",
        as,
        json: { kind, amountCents },
      });
    // Stain and polyurethane, $18.60; a hauler, $35.
    expect((await add("materials", 1860)).status).toBe(200);
    const after = await json<Item>(await add("other", 3500));
    expect(after).toMatchObject({
      costCents: 7860,
      materialsCents: 1860,
      otherCostsCents: 3500,
      costIsManual: true,
    });

    const { part, lines } = await partIII(base, as);
    expect(lines).toEqual(["35", "36", "38", "39", "40", "41", "42"]);
    expect(part["36"]).toBe(2500);
    expect(part["38"]).toBe(1860);
    expect(part["39"]).toBe(3500);
    expect(part["40"]).toBe(7860);
    expect(part["41"]).toBe(7860);
    expect(part["42"]).toBe(0);

    // The next year the table is opening inventory at its whole cost; nothing on lines 36 to 39.
    const next = await partIII(base, as, 2027);
    expect(next.part["35"]).toBe(7860);
    expect(next.lines).not.toContain("38");
    expect(next.lines).not.toContain("39");
  });

  it("takes back an amount typed by mistake, never below zero, and guards the typed cost", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const chair = await json<Item>(
      await api(`${base}/inventory/items`, {
        method: "POST",
        as,
        json: { title: "Chair", acquiredDate: "2026-03-01", costCents: 1000 },
      }),
    );
    const url = `${base}/inventory/items/${chair.id}/added-cost`;
    await api(url, { method: "POST", as, json: { kind: "materials", amountCents: 900 } });
    expect(
      (await api(url, { method: "POST", as, json: { kind: "materials", amountCents: -1000 } }))
        .status,
    ).toBe(400);
    expect(
      (await api(url, { method: "POST", as, json: { kind: "other", amountCents: -1 } })).status,
    ).toBe(400);
    expect(
      (await api(url, { method: "POST", as, json: { kind: "materials", amountCents: 0 } })).status,
    ).toBe(400);
    const back = await json<Item>(
      await api(url, { method: "POST", as, json: { kind: "materials", amountCents: -400 } }),
    );
    expect(back).toMatchObject({ costCents: 1500, materialsCents: 500 });

    // A typed cost below what was added would leave line 36 negative.
    const low = await api(`${base}/inventory/items/${chair.id}`, {
      method: "PATCH",
      as,
      json: { costCents: 400 },
    });
    expect(low.status).toBe(400);
    const ok = await api(`${base}/inventory/items/${chair.id}`, {
      method: "PATCH",
      as,
      json: { costCents: 1200 },
    });
    expect(ok.status).toBe(200);
    const { part } = await partIII(base, as);
    expect(part["36"]).toBe(700);
    expect(part["38"]).toBe(500);
  });

  it("counts a dated amount in its own year, and can remove it", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    // A chest bought December 1, 2026; new pulls on January 10, 2027.
    const chest = await json<Item>(
      await api(`${base}/inventory/items`, {
        method: "POST",
        as,
        json: { title: "Chest", acquiredDate: "2026-12-01", costCents: 2500 },
      }),
    );
    const url = `${base}/inventory/items/${chest.id}/added-cost`;
    const before = await api(url, {
      method: "POST",
      as,
      json: { kind: "materials", amountCents: 100, date: "2026-11-30" },
    });
    expect(before.status).toBe(400);
    const pulls = await api(url, {
      method: "POST",
      as,
      json: { kind: "materials", amountCents: 1000, date: "2027-01-10", note: "pulls" },
    });
    expect(await json<Item>(pulls)).toMatchObject({ costCents: 3500, materialsCents: 1000 });

    const y2026 = await partIII(base, as, 2026);
    expect(y2026.part).toMatchObject({ "36": 2500, "41": 2500, "42": 0 });
    expect(y2026.lines).not.toContain("38");
    const y2027 = await partIII(base, as, 2027);
    expect(y2027.part).toMatchObject({ "35": 2500, "38": 1000, "41": 3500 });

    const list = await json<{
      items: { id: string; date: string; note: string | null }[];
      boughtCents: number;
      undatedCents: number;
    }>(await api(url, { as }));
    expect(list).toMatchObject({ boughtCents: 2500, undatedCents: 0 });
    expect(list.items.map((a) => [a.date, a.note])).toEqual([["2027-01-10", "pulls"]]);
    const del = await api(`${url}/${list.items[0]?.id}`, { method: "DELETE", as });
    expect(del.status).toBe(200);
    expect((await partIII(base, as, 2027)).lines).not.toContain("38");

    // Once it has left inventory nothing more can be added.
    await api(`${base}/inventory/items/${chest.id}`, {
      method: "PATCH",
      as,
      json: { status: "written_off", disposedDate: "2027-02-01" },
    });
    const late = await api(url, {
      method: "POST",
      as,
      json: { kind: "materials", amountCents: 500, date: "2027-02-02" },
    });
    expect(late.status).toBe(400);
  });

  it("takes added cost on a lot item without moving the lot's split", async () => {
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
        await json<{ items: (Item & { title: string; costIsManual: boolean })[] }>(
          await api(`${base}/inventory/lots/${lot.id}`, { as }),
        )
      ).items;
    const dresser = (await lotItems()).find((i) => i.title === "Dresser");
    expect(dresser?.costCents).toBe(2000);
    const r = await api(`${base}/inventory/items/${dresser?.id}/added-cost`, {
      method: "POST",
      as,
      json: { kind: "materials", amountCents: 1000, date: "2026-06-10" },
    });
    expect(r.status).toBe(200);
    expect(await json<Item & { costIsManual: boolean }>(r)).toMatchObject({
      costCents: 3000,
      costIsManual: false,
    });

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
    const { part } = await partIII(base, as);
    expect(part).toMatchObject({ "36": 4000, "38": 1000, "41": 5000, "42": 0 });
  });
});
