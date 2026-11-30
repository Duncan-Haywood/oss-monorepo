// Marking a written-off item donated (with its value), and the worksheet's donations list, CSV and PDF.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

describe("donated items", () => {
  it("records a donation's value, refuses it on stock, clears it on the way back", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const add = async (title: string, acquiredDate: string, costCents: number) =>
      json<{ id: string }>(
        await api(`${base}/inventory/items`, {
          method: "POST",
          as,
          json: { title, acquiredDate, costCents },
        }),
      );
    const coat = await add("Wool coat", "2025-10-04", 6000);
    const mixer = await add("Stand mixer", "2026-04-18", 5000);

    // Not written off: refused.
    const refused = await api(`${base}/inventory/items/${coat.id}`, {
      method: "PATCH",
      as,
      json: { donatedValueCents: 2500 },
    });
    expect(refused.status).toBe(400);

    // Written off and donated in one step.
    const donated = await api(`${base}/inventory/items/${coat.id}`, {
      method: "PATCH",
      as,
      json: { status: "written_off", disposedDate: "2026-03-14", donatedValueCents: 2500 },
    });
    expect(donated.status).toBe(200);
    expect(await json<{ donatedValueCents: number | null }>(donated)).toMatchObject({
      status: "written_off",
      donatedValueCents: 2500,
    });
    // Written off first, then the value.
    await api(`${base}/inventory/items/${mixer.id}`, {
      method: "PATCH",
      as,
      json: { status: "written_off", disposedDate: "2026-09-20" },
    });
    const valued = await api(`${base}/inventory/items/${mixer.id}`, {
      method: "PATCH",
      as,
      json: { donatedValueCents: 3000 },
    });
    expect(await json<{ donatedValueCents: number | null }>(valued)).toMatchObject({
      donatedValueCents: 3000,
    });

    const ws = await json<{
      donations: { items: { title: string; deductibleCents: number }[]; deductibleCents: number };
      warnings: string[];
    }>(await api(`${base}/reports/schedule-c?year=2026`, { as }));
    expect(ws.donations.items.map((d) => [d.title, d.deductibleCents])).toEqual([
      ["Wool coat", 2500],
      ["Stand mixer", 0],
    ]);
    expect(ws.warnings.some((w) => w.includes("Publication 526"))).toBe(true);

    const csv = await (await api(`${base}/reports/schedule-c.csv?year=2026`, { as })).text();
    expect(csv).toContain("Most a charitable deduction can be (USD)");
    expect(csv).toMatch(/2026-03-14,Wool coat,60\.00,25\.00,yes,25\.00/);

    const pdf = await api(`${base}/reports/schedule-c.pdf?year=2026`, { as });
    expect(pdf.status).toBe(200);

    // Back in stock: the donation goes with the write-off.
    const back = await api(`${base}/inventory/items/${coat.id}`, {
      method: "PATCH",
      as,
      json: { status: "in_stock" },
    });
    expect(await json<{ donatedValueCents: number | null }>(back)).toMatchObject({
      status: "in_stock",
      donatedValueCents: null,
    });
    // A blank value undoes the donation but keeps the write-off.
    const undone = await api(`${base}/inventory/items/${mixer.id}`, {
      method: "PATCH",
      as,
      json: { donatedValueCents: null },
    });
    expect(await json<{ donatedValueCents: number | null; status: string }>(undone)).toMatchObject({
      status: "written_off",
      donatedValueCents: null,
    });
    const after = await json<{ donations: unknown }>(
      await api(`${base}/reports/schedule-c?year=2026`, { as }),
    );
    expect(after.donations).toBeNull();
  });
});
