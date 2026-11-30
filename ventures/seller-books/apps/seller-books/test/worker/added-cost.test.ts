// "Add to cost" on the Inventory page: materials or hauling put into a piece bought on its own raise its cost, so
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

  it("refuses an item in a lot", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const lot = await json<{ id: string }>(
      await api(`${base}/inventory/lots`, {
        method: "POST",
        as,
        json: {
          name: "Estate sale",
          acquiredDate: "2026-05-02",
          totalCostCents: 6000,
          items: [{ title: "Lamp" }, { title: "Mirror" }],
        },
      }),
    );
    const items = await json<{ items: (Item & { lotId: string | null })[] }>(
      await api(`${base}/inventory/items`, { as }),
    );
    const lamp = items.items.find((i) => i.lotId === lot.id);
    expect(lamp).toBeTruthy();
    const res = await api(`${base}/inventory/items/${lamp?.id}/added-cost`, {
      method: "POST",
      as,
      json: { kind: "materials", amountCents: 500 },
    });
    expect(res.status).toBe(400);
  });
});
