// The job's property state (lienState, set on the new-job form or the lien panel) preselects the
// waiver and notice panels' state pickers: before 2026-12-01 each panel asked the state again in a
// two-letter box. A waiver already made on the job still wins in the waiver panel, an explicit
// ?state= wins in both, and the waiver overview lists the statutory states the picker leads with.

import { STATUTORY_STATES } from "@lien-waivers";
import type {
  NoticeOverviewDto,
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
  WaiverDto,
  WaiverOverviewDto,
} from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { call, grantPlan, setupTenant } from "./helpers";

let as: string;
let job: string;
let app: string;

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  await grantPlan(t.orgId, "crew", "active");
  const p = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Mesa Clinic TI",
      gcName: "Copper State Builders",
      originalContractSumCents: 4_000_000,
    },
  });
  job = `/api/orgs/${t.orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${job}/sov-lines`, {
    method: "POST",
    as,
    expect: 201,
    json: { itemNumber: "1", description: "Drywall", originalCents: 4_000_000 },
  });
  const a = await call<PayAppDetailDto>(`${job}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: "2026-10-01", periodTo: "2026-10-31", applicationDate: "2026-10-31" },
  });
  app = `${job}/pay-apps/${a.id}`;
  await call(`${app}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: d.sovLines[0]?.id,
          workThisPeriodCents: 1_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
});

describe("the job's state preselects the waiver and notice pickers", () => {
  it("is null in both until the job has a state, and lists the statutory states", async () => {
    const w = await call<WaiverOverviewDto>(`${app}/waivers`, { as });
    expect(w.state).toBeNull();
    expect(w.forms).toEqual([]);
    expect(w.statutoryStates).toEqual(STATUTORY_STATES.map((s) => s.state));
    expect(w.statutoryStates).toContain("AZ");
    const n = await call<NoticeOverviewDto>(`${job}/notices`, { as });
    expect(n.state).toBeNull();
    expect(n.notices).toEqual([]);
  });

  it("comes from the job's saved state, with its forms and notice", async () => {
    await call(job, { method: "PATCH", as, json: { lienState: "AZ" } });
    const w = await call<WaiverOverviewDto>(`${app}/waivers`, { as });
    expect(w.state).toBe("AZ");
    expect(w.forms.length).toBeGreaterThan(0);
    const n = await call<NoticeOverviewDto>(`${job}/notices`, { as });
    expect(n.state).toBe("AZ");
    expect(n.notices.length).toBeGreaterThan(0);
  });

  it("gives way to an explicit ?state=", async () => {
    const w = await call<WaiverOverviewDto>(`${app}/waivers?state=TX`, { as });
    expect(w.state).toBe("TX");
    const n = await call<NoticeOverviewDto>(`${job}/notices?state=CA`, { as });
    expect(n.state).toBe("CA");
  });

  it("gives way to a waiver already made on the job, in the waiver panel", async () => {
    await call<WaiverDto>(`${app}/waivers`, {
      method: "POST",
      as,
      expect: 201,
      json: { state: "UT", kind: "unconditional-final", amountCents: 1_000_000, fields: {} },
    });
    const w = await call<WaiverOverviewDto>(`${app}/waivers`, { as });
    expect(w.state).toBe("UT");
    const n = await call<NoticeOverviewDto>(`${job}/notices`, { as });
    expect(n.state).toBe("AZ");
  });

  it("is ignored, not a 400, when the saved code is not a state the package knows", async () => {
    await call(job, { method: "PATCH", as, json: { lienState: "PR" } });
    const n = await call<NoticeOverviewDto>(`${job}/notices`, { as });
    expect(n.state).toBeNull();
  });
});
