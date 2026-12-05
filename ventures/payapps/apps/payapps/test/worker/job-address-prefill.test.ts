// The job's street address with its town and state (src/shared/property-place.ts, `jobAddress`)
// fills the forms' property blanks: Georgia's waiver property description and job location, the
// Wyoming notice's address, California's site description and Ohio's property location; and
// (2026-12-02, notice-property-address) the property description of Georgia's and Mississippi's
// affidavits of nonpayment on the notices panel, whose forms take the street address there. Before
// 2026-12-01 they printed the street alone ("12 Elm St"), since the new-job form keeps the town
// and state in their own fields. A job with no street address gets no invented one.

import type { PayAppDetailDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { call, grantPlan, setupTenant } from "./helpers";

let as: string;
let job: string;
let appId: string;

type Prefilled = { prefill: Record<string, string | number> };

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  await grantPlan(t.orgId);
  const p = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name: "Harbor Lofts", gcName: "Example Builders", originalContractSumCents: 4_000_000 },
  });
  job = `/api/orgs/${t.orgId}/projects/${p.id}`;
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
  appId = app.id;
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
});

describe("the job's address on the forms", () => {
  it("is not invented from the town and state alone", async () => {
    await call(job, { method: "PATCH", as, json: { propertyCity: "Atlanta", lienState: "GA" } });
    const ga = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=GA`, { as });
    expect(ga.prefill.jobLocation).toBeUndefined();
    expect(ga.prefill.propertyDescription).toBe("Harbor Lofts");
    const wy = await call<Prefilled>(`${job}/notices?state=WY`, { as });
    expect(wy.prefill.propertyAddress).toBeUndefined();
    expect(wy.prefill.propertyLocation).toBe("Harbor Lofts");
    const gaNotice = await call<Prefilled>(`${job}/notices?state=GA`, { as });
    expect(gaNotice.prefill.propertyDescription).toBe("Harbor Lofts");
  });

  it("prints the street with the town and the state on waivers and notices", async () => {
    await call(job, { method: "PATCH", as, json: { location: "12 Elm St" } });
    const full = "12 Elm St, Atlanta, GA";
    const ga = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=GA`, { as });
    expect(ga.prefill).toMatchObject({
      jobLocation: full,
      jobDescription: `Harbor Lofts, ${full}`,
      propertyDescription: `Harbor Lofts, ${full}`,
      cityOrTown: "Atlanta",
    });
    const wy = await call<Prefilled>(`${job}/notices?state=WY`, { as });
    expect(wy.prefill.propertyAddress).toBe(full);
    expect(wy.prefill.propertyLocation).toBe(full);
    expect(wy.prefill.siteDescription).toBe(`Harbor Lofts, ${full}`);
    expect(wy.prefill.projectDescription).toBe(`Harbor Lofts, ${full}`);
  });

  it("describes the property by its street address on Georgia's and Mississippi's affidavits", async () => {
    const ga = await call<Prefilled>(`${job}/notices?state=GA`, { as });
    expect(ga.prefill.propertyDescription).toBe("Harbor Lofts, 12 Elm St, Atlanta, GA");
    const ms = await call<Prefilled>(`${job}/notices?state=MS`, { as });
    expect(ms.prefill.propertyDescription).toBe("Harbor Lofts, 12 Elm St, Atlanta, GA");
    // A legal description is asked in Florida and Texas, and Wyoming prints the address on its own
    // line: the job's name stays the only prefill there.
    for (const st of ["FL", "TX", "WY"]) {
      const other = await call<Prefilled>(`${job}/notices?state=${st}`, { as });
      expect(other.prefill.propertyDescription).toBe("Harbor Lofts");
    }
  });

  it("keeps an address that already names its town and state as typed", async () => {
    await call(job, {
      method: "PATCH",
      as,
      json: { location: "12 Elm St, Atlanta GA 30303" },
    });
    const ga = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=GA`, { as });
    expect(ga.prefill.jobLocation).toBe("12 Elm St, Atlanta GA 30303");
  });
});
