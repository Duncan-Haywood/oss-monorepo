// Florida Notice to Owner, who hired the company on the job (Fla. Stat. § 713.06(2)(a)): saved with
// the job through the HTTP API; from a subcontractor down the contractor's copy joins the cash
// page's reminder and the log's `missing`, recording it ends the reminder, a supplier to a
// sub-subcontractor is told about the subcontractor's copy; the job history, the plan and role
// gates, bad input and tenant isolation.

import type { JobEventDto, NoticeOverviewDto, ProjectDto } from "@shared/api/types";
import type { CashReport } from "@shared/cash-report";
import { beforeAll, describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

let as: string;
let orgId: string;
let base: string;
let projectId: string;

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Channelside Lofts",
      location: "1100 Channelside Dr, Tampa FL 33602",
      gcName: "Harbor Drywall Inc",
      ownerName: "Channelside Lofts LLC",
      originalContractSumCents: 5_000_000,
    },
  });
  projectId = p.id;
  base = `/api/orgs/${orgId}/projects/${p.id}`;
});

const overview = (user = as) => call<NoticeOverviewDto>(`${base}/notices?state=FL`, { as: user });
const setTier = (tier: string | null, user = as) =>
  api(`${base}/notices/fl/tier`, { method: "PUT", as: user, json: { tier } });
const cashActions = async () => {
  const r = await call<CashReport>(`/api/orgs/${orgId}/reports/cash`, { as });
  return (r.projects.find((p) => p.id === projectId)?.actions ?? []).join(" ");
};
const history = () =>
  call<{ items: JobEventDto[] }>(`${base}/history`, { as }).then((r) => r.items);
const record = (recipient: string) =>
  call<{ id: string }>(`${base}/notices/fl/sends`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      recipient,
      recipientNameAddress: "Someone\n1 Main St, Tampa FL",
      method: "certified-mail",
      sentOn: day(0),
    },
  });

describe("Florida Notice to Owner: who hired you", () => {
  it("on Free: the tiers show, saving needs Crew (402)", async () => {
    const o = await overview();
    expect(o.fl?.tier).toBeNull();
    expect(o.fl?.tiers.map((t) => t.id)).toEqual([
      "contractor",
      "subcontractor",
      "sub-subcontractor",
    ]);
    expect((await setTier("subcontractor")).status).toBe(402);
  });

  it("no tier: the owner only, with the copy named as conditional", async () => {
    await grantPlan(orgId, "crew", "active");
    await call(`${base}/notices/fl/first-furnished`, {
      method: "PUT",
      as,
      json: { firstFurnishedOn: day(-30) },
    });
    expect((await overview()).fl?.missing).toEqual(["owner"]);
    expect(await cashActions()).toContain(
      "none recorded yet for the owner (with a copy to the contractor if you are a sub-subcontractor or a supplier to a subcontractor)",
    );
  });

  it("hired by a subcontractor: the contractor's copy joins the reminder until recorded", async () => {
    expect((await setTier("subcontractor")).status).toBe(200);
    const o = await overview();
    expect(o.fl?.tier).toBe("subcontractor");
    expect(o.fl?.missing).toEqual(["owner", "contractor"]);
    let a = await cashActions();
    expect(a).toContain("none recorded yet for the owner and the contractor (a copy).");
    expect(a).not.toContain("if you are a sub-subcontractor");

    const owner = await record("owner");
    expect((await overview()).fl?.missing).toEqual(["contractor"]);
    a = await cashActions();
    expect(a).toContain("none recorded yet for the contractor (a copy).");

    // Past the 45 days the late wording names the copy and how to undo a wrong tier.
    await call(`${base}/notices/fl/first-furnished`, {
      method: "PUT",
      as,
      json: { firstFurnishedOn: day(-50) },
    });
    a = await cashActions();
    expect(a).toContain("none is recorded for the contractor (a copy)");
    expect(a).toContain("if you served the contractor's copy, record it on the job");
    expect(a).toContain("change who hired you");

    await record("contractor");
    expect((await overview()).fl?.missing).toEqual([]);
    expect(await cashActions()).not.toMatch(/Notice to Owner/);

    // Deleting the owner's notice brings the reminder back for the owner alone.
    await call(`${base}/notices/fl/sends/${owner.id}`, { method: "DELETE", as });
    expect((await overview()).fl?.missing).toEqual(["owner"]);
  });

  it("hired by the contractor: the owner only, no copy named", async () => {
    await setTier("contractor");
    expect((await overview()).fl?.missing).toEqual(["owner"]);
    const a = await cashActions();
    expect(a).toContain("none is recorded for the owner.");
    expect(a).not.toContain("a copy");
  });

  it("a supplier to a sub-subcontractor is told about the subcontractor's copy", async () => {
    await call(`${base}/notices/fl/first-furnished`, {
      method: "PUT",
      as,
      json: { firstFurnishedOn: day(-10) },
    });
    await setTier("sub-subcontractor");
    // The owner's record was deleted above; the contractor's copy is still recorded.
    expect((await overview()).fl?.missing).toEqual(["owner"]);
    expect(await cashActions()).toContain(
      "(and the notice on the subcontractor, if you know its name and address)",
    );
  });

  it("history: set and cleared, each once", async () => {
    expect((await setTier("sub-subcontractor")).status).toBe(200); // unchanged: no new row
    expect((await setTier(null)).status).toBe(200);
    expect((await overview()).fl?.tier).toBeNull();
    const texts = (await history()).filter((e) => e.action === "fl_tier_set").map((e) => e.text);
    expect(texts).toHaveLength(4);
    expect(texts).toContain(
      "Hired by (Florida Notice to Owner) set to: A subcontractor (you are a sub-subcontractor, or a supplier to a subcontractor)",
    );
    expect(texts).toContain("Hired by (Florida Notice to Owner) cleared");
  });

  it("refuses bad input; viewers cannot save; another org sees 404", async () => {
    expect((await setTier("owner")).status).toBe(400);
    expect((await api(`${base}/notices/fl/tier`, { method: "PUT", as, json: {} })).status).toBe(
      400,
    );
    const viewer = await createTestUser();
    await addToOrg(orgId, viewer.id, "viewer");
    expect((await setTier("contractor", viewer.id)).status).toBe(403);
    const other = await setupTenant("owner");
    await grantPlan(other.orgId, "crew", "active");
    const res = await api(`${base.replace(orgId, other.orgId)}/notices/fl/tier`, {
      method: "PUT",
      as: other.userId,
      json: { tier: "contractor" },
    });
    expect(res.status).toBe(404);
    expect((await overview()).fl?.tier).toBeNull();
  });
});
