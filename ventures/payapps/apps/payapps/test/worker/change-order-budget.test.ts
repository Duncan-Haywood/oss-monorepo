// A change order's cost budget (POST .../change-orders with budgetCents/budgetSplit per item, moved
// by .../approve): approval moves each line's job-cost budget, a split line type by type; a new line
// the change order made gets the change as its budget; a line with no budget, or one the move would
// take below $0, is left for re-budgeting by hand; nothing moves on a plan without job costing, on
// a rejected change order, or when no budget change is stated.
import type { ChangeOrderDto, JobCostDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { call, grantPlan, setupTenant } from "./helpers";

async function job(plan: string | null = "crew") {
  const t = await setupTenant("owner");
  if (plan) await grantPlan(t.orgId, plan, "active");
  const as = t.userId;
  const p = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name: "Mesa Clinic TI", gcName: "Copper State Builders", originalContractSumCents: 0 },
  });
  const base = `/api/orgs/${t.orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      lines: [
        { itemNumber: "1", description: "Framing", originalCents: 6_000_000 },
        { itemNumber: "2", description: "Siding", originalCents: 4_000_000 },
        { itemNumber: "3", description: "Trim", originalCents: 1_000_000 },
      ],
    },
  });
  const [a, b, c] = d.sovLines.map((l) => l.id) as [string, string, string];
  const jc = `${base}/job-cost`;
  if (plan) {
    await call(`${jc}/budgets`, {
      method: "PUT",
      as,
      json: {
        lines: [
          { sovLineId: a, budgetCents: 4_500_000 },
          { sovLineId: b, budgetCents: 3_000_000 },
        ],
      },
    });
    // Framing split as bid; siding left unsplit; trim has no budget.
    await call(`${jc}/cost-type-budgets`, {
      method: "PUT",
      as,
      json: { lines: [{ sovLineId: a, split: { labor: 2_500_000, material: 2_000_000 } }] },
    });
  }
  return { ...t, as, base, jc, a, b, c };
}

async function addCo(base: string, as: string, number: string, items: unknown[]) {
  const d = await call<ProjectDetailDto>(`${base}/change-orders`, {
    method: "POST",
    as,
    expect: 201,
    json: { number, description: "Revised plans, sheet A2.1", items },
  });
  return d.changeOrders.find((c) => c.number === number) as ChangeOrderDto;
}

const approve = (base: string, as: string, id: string) =>
  call<ProjectDetailDto>(`${base}/change-orders/${id}/approve`, {
    method: "POST",
    as,
    json: { approvedOn: "2026-11-20" },
  });

const report = (jc: string, as: string) => call<JobCostDto>(jc, { as });

describe("change order cost budgets", () => {
  it("moves split and unsplit budgets, sets a new line's, and records what moved", async () => {
    const { as, base, jc, a, b } = await job();
    const co = await addCo(base, as, "CO-7", [
      {
        sovLineId: a,
        amountCents: 120_000,
        budgetCents: 92_400,
        budgetSplit: { material: 92_400 },
      },
      { sovLineId: b, amountCents: -50_000, budgetCents: -40_000 },
      {
        newLine: { itemNumber: "4", description: "Deck" },
        amountCents: 500_000,
        budgetCents: 400_000,
        budgetSplit: { labor: 150_000, material: 250_000 },
      },
    ]);
    expect(co.budgetCents).toBe(452_400);
    expect(co.budgetMovedCents).toBeNull();
    expect(co.items.find((i) => i.sovLineId === a)?.budgetSplit).toEqual({ material: 92_400 });

    // Pending: nothing has moved yet.
    const before = await report(jc, as);
    expect(before.report.lines.find((l) => l.sovLineId === a)?.budgetCents).toBe(4_500_000);

    const d = await approve(base, as, co.id);
    expect(d.changeOrders.find((c) => c.id === co.id)?.budgetMovedCents).toBe(452_400);
    const after = await report(jc, as);
    const line = (id: string) => after.report.lines.find((l) => l.sovLineId === id);
    expect(line(a)?.budgetCents).toBe(4_592_400);
    expect(after.costTypeSplits[a]).toEqual({ labor: 2_500_000, material: 2_092_400 });
    expect(line(b)?.budgetCents).toBe(2_960_000);
    expect(after.costTypeSplits[b]).toBeUndefined();
    const deck = d.sovLines.find((l) => l.description === "Deck")?.id as string;
    expect(line(deck)?.budgetCents).toBe(400_000);
    expect(after.costTypeSplits[deck]).toEqual({ labor: 150_000, material: 250_000 });
  });

  it("moves a split line's types when the change only moves cost between them ($0 total)", async () => {
    // Red team 2026-12-06: a revised takeoff that turns material into subcontract at the same cost
    // used to be accepted and then dropped on approval, leaving the types as bid.
    const { as, base, jc, a } = await job();
    const co = await addCo(base, as, "CO-9", [
      {
        sovLineId: a,
        amountCents: 10_000,
        budgetCents: 0,
        budgetSplit: { material: -500_000, subcontract: 500_000 },
      },
    ]);
    const d = await approve(base, as, co.id);
    expect(d.changeOrders.find((x) => x.id === co.id)?.budgetMovedCents).toBe(0);
    const after = await report(jc, as);
    expect(after.report.lines.find((l) => l.sovLineId === a)?.budgetCents).toBe(4_500_000);
    expect(after.costTypeSplits[a]).toEqual({
      labor: 2_500_000,
      material: 1_500_000,
      subcontract: 500_000,
    });
  });

  it("leaves a line with no budget, and a move below $0, for re-budgeting by hand", async () => {
    const { as, base, jc, b, c } = await job();
    const co = await addCo(base, as, "CO-8", [
      { sovLineId: c, amountCents: 30_000, budgetCents: 25_000 },
      { sovLineId: b, amountCents: -4_000_000, budgetCents: -3_500_000 },
    ]);
    const d = await approve(base, as, co.id);
    expect(d.changeOrders.find((x) => x.id === co.id)?.budgetMovedCents).toBeNull();
    const after = await report(jc, as);
    expect(after.report.lines.find((l) => l.sovLineId === c)?.budgetCents).toBeNull();
    expect(after.report.lines.find((l) => l.sovLineId === b)?.budgetCents).toBe(3_000_000);
  });

  it("moves nothing when rejected, when none is stated, or without job costing", async () => {
    const { as, base, jc, a } = await job();
    const rejected = await addCo(base, as, "CO-9", [
      { sovLineId: a, amountCents: 10_000, budgetCents: 8_000 },
    ]);
    await call(`${base}/change-orders/${rejected.id}/reject`, { method: "POST", as });
    const plain = await addCo(base, as, "CO-10", [{ sovLineId: a, amountCents: 10_000 }]);
    expect(plain.budgetCents).toBeNull();
    const d = await approve(base, as, plain.id);
    expect(d.changeOrders.find((x) => x.id === plain.id)?.budgetMovedCents).toBeNull();
    const after = await report(jc, as);
    expect(after.report.lines.find((l) => l.sovLineId === a)?.budgetCents).toBe(4_500_000);

    // A plan with no job costing: the change order keeps its stated budget, nothing moves.
    const free = await job(null);
    const co = await addCo(free.base, free.as, "CO-1", [
      { sovLineId: free.a, amountCents: 10_000, budgetCents: 8_000 },
    ]);
    const fd = await approve(free.base, free.as, co.id);
    const saved = fd.changeOrders.find((x) => x.id === co.id);
    expect(saved?.budgetCents).toBe(8_000);
    expect(saved?.budgetMovedCents).toBeNull();
  });

  it("refuses a split that does not add up to the item's budget change", async () => {
    const { as, base, a } = await job();
    await call(`${base}/change-orders`, {
      method: "POST",
      as,
      expect: 400,
      json: {
        number: "CO-11",
        description: "Bad split",
        items: [
          {
            sovLineId: a,
            amountCents: 10_000,
            budgetCents: 8_000,
            budgetSplit: { material: 5_000 },
          },
        ],
      },
    });
  });
});
