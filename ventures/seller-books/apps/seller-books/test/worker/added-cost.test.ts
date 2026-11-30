// "Add to cost" on the Inventory page: materials or hauling put into a piece bought on its own raise its typed
// cost (PATCH costCents), so they sit in closing inventory while it waits and leave it with the piece. The
// furniture flipping page on the site (/furniture-flipping-taxes) describes this.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Line = { line: string; amountCents: number | null };

describe("adding materials to a piece's cost", () => {
  it("moves the piece's cost, and closing inventory with it", async () => {
    const { userId: as, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const added = await api(`${base}/inventory/items`, {
      method: "POST",
      as,
      json: { title: "Coffee table", acquiredDate: "2026-11-01", costCents: 2500 },
    });
    expect(added.status).toBe(201);
    const table = await json<{ id: string; costCents: number }>(added);

    // Stain and polyurethane, $18.60, added the way the button does: the current cost plus the amount.
    const patched = await api(`${base}/inventory/items/${table.id}`, {
      method: "PATCH",
      as,
      json: { costCents: table.costCents + 1860 },
    });
    expect(patched.status).toBe(200);
    expect(await json<{ costCents: number; costIsManual: boolean }>(patched)).toMatchObject({
      costCents: 4360,
      costIsManual: true,
    });

    const ws = await json<{ partIII: Line[] }>(
      await api(`${base}/reports/schedule-c?year=2026&mileageRate=70`, { as }),
    );
    const part = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    expect(part["36"]).toBe(4360);
    expect(part["41"]).toBe(4360);
    expect(part["42"]).toBe(0);
  });
});
