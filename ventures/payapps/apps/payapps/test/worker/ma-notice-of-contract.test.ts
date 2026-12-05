// Massachusetts notice of contract on the job (migration 0113): saved by the job's PATCH (yes, no,
// not known), shown on the waiver overview that starts § 32(4)'s form on a yes
// (src/shared/ma-notice-of-contract.ts), kept in the job's history, and set only by the job's company.

import type {
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
  WaiverOverviewDto,
} from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { api, call, setupTenant } from "./helpers";

let as: string;
let orgId: string;
let job: string;
let waivers: string;

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name: "Harbor Lofts", gcName: "Example Builders", originalContractSumCents: 4_000_000 },
  });
  job = `/api/orgs/${orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${job}/sov-lines`, {
    method: "POST",
    as,
    expect: 201,
    json: { itemNumber: "1", description: "Drywall", originalCents: 4_000_000 },
  });
  const app = await call<PayAppDetailDto>(`${job}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: "2026-10-01", periodTo: "2026-10-31", applicationDate: "2026-10-31" },
  });
  await call(`${job}/pay-apps/${app.id}/lines`, {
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
  waivers = `${job}/pay-apps/${app.id}/waivers?state=MA`;
});

describe("Massachusetts notice of contract on the job", () => {
  it("not known, then yes, then no, then not known; another field's PATCH leaves it", async () => {
    const overview = () => call<WaiverOverviewDto>(waivers, { as });
    const first = await overview();
    expect(first.maNoticeOfContract).toBeNull();
    expect(first.alternatives.map((f) => f.id)).toEqual([
      "MA/conditional-progress/statutory-partial-subordination",
    ]);

    const saved = await call<ProjectDetailDto>(job, {
      method: "PATCH",
      as,
      json: { maNoticeOfContract: true },
    });
    expect(saved.maNoticeOfContract).toBe(true);
    expect((await overview()).maNoticeOfContract).toBe(true);

    await call(job, { method: "PATCH", as, json: { billingDay: 25 } });
    expect((await overview()).maNoticeOfContract).toBe(true);

    await call(job, { method: "PATCH", as, json: { maNoticeOfContract: false } });
    expect((await overview()).maNoticeOfContract).toBe(false);
    await call(job, { method: "PATCH", as, json: { maNoticeOfContract: null } });
    expect((await overview()).maNoticeOfContract).toBeNull();

    const bad = await api(job, { method: "PATCH", as, json: { maNoticeOfContract: "yes" } });
    expect(bad.status).toBe(400);

    const history = await call<{ items: { text: string }[] }>(`${job}/history`, { as });
    expect(
      history.items.some((e) => e.text.includes("Massachusetts notice of contract filed")),
    ).toBe(true);
  });

  it("another company cannot set it", async () => {
    const other = await setupTenant("owner");
    const foreign = await api(job.replace(orgId, other.orgId), {
      method: "PATCH",
      as: other.userId,
      json: { maNoticeOfContract: true },
    });
    expect(foreign.status).toBe(404);
    const theirs = await api(job, {
      method: "PATCH",
      as: other.userId,
      json: { maNoticeOfContract: true },
    });
    expect([403, 404]).toContain(theirs.status);
    expect((await call<WaiverOverviewDto>(waivers, { as })).maNoticeOfContract).toBeNull();
  });
});
