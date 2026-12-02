// The takeoff plan kept on an estimate (GET/PUT/DELETE .../estimates/:id/takeoff-plan): editors keep,
// replace and remove it, viewers read it, another company's estimate answers 404, a file that is not
// a plan JSON (or is over 512 KB) is refused, and deleting the estimate deletes its plan.
import type { EstimateDetailDto, EstimateTakeoffPlanDto } from "@shared/api/types";
import { estimateTakeoffPlans } from "@worker/db/schema";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addToOrg, call, createTestUser, setupTenant, testDb } from "./helpers";

const PLAN = JSON.stringify({
  walls: [{ id: "Front", length: 480, openings: [] }],
  stock: [{ length: 96, price: 1 }],
});

async function estimate() {
  const t = await setupTenant("owner");
  const base = `/api/orgs/${t.orgId}/estimates`;
  const e = await call<EstimateDetailDto>(base, {
    method: "POST",
    as: t.userId,
    expect: 201,
    json: { name: "Lot 12, framing", gcName: "Harbor Builders" },
  });
  return { ...t, base, id: e.id, path: `${base}/${e.id}/takeoff-plan` };
}

describe("estimate takeoff plan", () => {
  it("keeps, replaces and removes the plan", async () => {
    const { path, userId: as } = await estimate();
    expect(await call(path, { as })).toBeNull();
    const kept = await call<EstimateTakeoffPlanDto>(path, {
      method: "PUT",
      as,
      json: { fileName: "framing-plan.json", plan: PLAN },
    });
    expect(kept.fileName).toBe("framing-plan.json");
    expect(kept.plan).toBe(PLAN);
    expect(await call<EstimateTakeoffPlanDto>(path, { as })).toEqual(kept);
    const revised = JSON.stringify({ ...JSON.parse(PLAN), studSpacing: 24 });
    const again = await call<EstimateTakeoffPlanDto>(path, {
      method: "PUT",
      as,
      json: { fileName: "framing-plan rev B.json", plan: revised },
    });
    expect(again.plan).toBe(revised);
    expect(again.fileName).toBe("framing-plan rev B.json");
    await call(path, { method: "DELETE", as });
    expect(await call(path, { as })).toBeNull();
  });

  it("refuses what is not a takeoff plan", async () => {
    const { path, userId: as } = await estimate();
    for (const plan of ["{not json", "[]", JSON.stringify({ rooms: [] }), "null"])
      await call(path, { method: "PUT", as, expect: 400, json: { fileName: "x.json", plan } });
    const big = JSON.stringify({ walls: [], pad: "x".repeat(512 * 1024) });
    await call(path, { method: "PUT", as, expect: 400, json: { fileName: "x.json", plan: big } });
    await call(path, {
      method: "PUT",
      as,
      expect: 400,
      json: { fileName: "x.json", plan: PLAN, extra: 1 },
    });
  });

  it("lets viewers read and not write, and keeps companies apart", async () => {
    const a = await estimate();
    await call(a.path, {
      method: "PUT",
      as: a.userId,
      json: { fileName: "plan.json", plan: PLAN },
    });
    const viewer = await createTestUser();
    await addToOrg(a.orgId, viewer.id, "viewer");
    expect((await call<EstimateTakeoffPlanDto>(a.path, { as: viewer.id })).plan).toBe(PLAN);
    await call(a.path, {
      method: "PUT",
      as: viewer.id,
      expect: 403,
      json: { fileName: "plan.json", plan: PLAN },
    });
    await call(a.path, { method: "DELETE", as: viewer.id, expect: 403 });

    // Another company: its own route answers 404 for a's estimate, and its own estimate's plan
    // cannot reach a's row.
    const b = await estimate();
    const crossPath = `/api/orgs/${b.orgId}/estimates/${a.id}/takeoff-plan`;
    await call(crossPath, { as: b.userId, expect: 404 });
    await call(crossPath, {
      method: "PUT",
      as: b.userId,
      expect: 404,
      json: { fileName: "evil.json", plan: JSON.stringify({ walls: [] }) },
    });
    await call(crossPath, { method: "DELETE", as: b.userId, expect: 404 });
    // b's member is not a member of a's org at all: the org answers 404, as it does for any route
    await call(a.path, { as: b.userId, expect: 404 });
    expect((await call<EstimateTakeoffPlanDto>(a.path, { as: a.userId })).plan).toBe(PLAN);
  });

  it("goes with the estimate when the estimate is deleted", async () => {
    const { base, id, path, userId: as } = await estimate();
    await call(path, { method: "PUT", as, json: { fileName: "plan.json", plan: PLAN } });
    await call(`${base}/${id}`, { method: "DELETE", as });
    const rows = await testDb()
      .select()
      .from(estimateTakeoffPlans)
      .where(eq(estimateTakeoffPlans.estimateId, id));
    expect(rows).toEqual([]);
  });
});
