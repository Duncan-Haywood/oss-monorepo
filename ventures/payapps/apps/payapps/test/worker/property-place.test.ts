// The property's county and city on the job (migration 0116, src/shared/property-place.ts): saved by
// the job's PATCH ("Travis County" kept as "Travis"), filling the county and city blanks of the
// Georgia waiver, the Arizona preliminary notice and the Texas lien affidavit, kept in the job's
// history, and set only by the job's company.

import type { PayAppDetailDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant } from "./helpers";

let as: string;
let orgId: string;
let job: string;
let appId: string;

type Prefilled = { prefill: Record<string, string | number> };

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  await grantPlan(orgId);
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

describe("the property's county and city on the job", () => {
  it("are blank on the forms until saved", async () => {
    const w = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=GA`, { as });
    expect(w.prefill.county).toBeUndefined();
    expect(w.prefill.cityOrTown).toBeUndefined();
  });

  it("save without 'County', and fill the waiver's, the notice's and the affidavit's blanks", async () => {
    const saved = await call<ProjectDetailDto>(job, {
      method: "PATCH",
      as,
      json: { propertyCounty: "Fulton County", propertyCity: "Atlanta" },
    });
    expect(saved.propertyCounty).toBe("Fulton");
    expect(saved.propertyCity).toBe("Atlanta");

    const ga = await call<Prefilled>(`${job}/pay-apps/${appId}/waivers?state=GA`, { as });
    expect(ga.prefill).toMatchObject({
      county: "Fulton",
      propertyCounty: "Fulton",
      cityOrTown: "Atlanta",
    });
    const az = await call<Prefilled>(`${job}/notices?state=AZ`, { as });
    expect(az.prefill.county).toBe("Fulton");
    const tx = await call<Prefilled>(`${job}/notices/tx/lien-affidavit`, { as });
    expect(tx.prefill.county).toBe("Fulton");

    // Another field's PATCH leaves them; a blank clears one.
    await call(job, { method: "PATCH", as, json: { billingDay: 25 } });
    const cleared = await call<ProjectDetailDto>(job, {
      method: "PATCH",
      as,
      json: { propertyCity: "" },
    });
    expect(cleared.propertyCounty).toBe("Fulton");
    expect(cleared.propertyCity).toBeNull();

    const tooLong = await api(job, {
      method: "PATCH",
      as,
      json: { propertyCounty: "x".repeat(81) },
    });
    expect(tooLong.status).toBe(400);

    const history = await call<{ items: { text: string }[] }>(`${job}/history`, { as });
    expect(history.items.some((e) => e.text.includes("property's county"))).toBe(true);
  });

  it("another company cannot set them", async () => {
    const other = await setupTenant("owner");
    const foreign = await api(job.replace(orgId, other.orgId), {
      method: "PATCH",
      as: other.userId,
      json: { propertyCounty: "Elsewhere" },
    });
    expect(foreign.status).toBe(404);
    const theirs = await api(job, {
      method: "PATCH",
      as: other.userId,
      json: { propertyCounty: "Elsewhere" },
    });
    expect([403, 404]).toContain(theirs.status);
    expect((await call<ProjectDetailDto>(job, { as })).propertyCounty).toBe("Fulton");
  });

  it("are saved when the job is created with them (the new-job form)", async () => {
    const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
      method: "POST",
      as,
      expect: 201,
      json: {
        name: "Peachtree Clinic",
        gcName: "Example Builders",
        originalContractSumCents: 1_000_000,
        lienState: "GA",
        propertyCounty: "DeKalb County",
        propertyCity: "Decatur",
      },
    });
    const d = await call<ProjectDetailDto>(`/api/orgs/${orgId}/projects/${p.id}`, { as });
    expect(d).toMatchObject({ lienState: "GA", propertyCounty: "DeKalb", propertyCity: "Decatur" });
  });

  it("keeps the job's street address from the new-job form and the lien panel", async () => {
    const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
      method: "POST",
      as,
      expect: 201,
      json: {
        name: "Ponce Annex",
        gcName: "Example Builders",
        originalContractSumCents: 1_000_000,
        location: "675 Ponce de Leon Ave NE",
        lienState: "GA",
      },
    });
    const path = `/api/orgs/${orgId}/projects/${p.id}`;
    expect((await call<ProjectDetailDto>(path, { as })).location).toBe("675 Ponce de Leon Ave NE");
    await call(path, { method: "PATCH", as, json: { location: "  680 Ponce de Leon Ave NE " } });
    expect((await call<ProjectDetailDto>(path, { as })).location).toBe("680 Ponce de Leon Ave NE");
    await call(path, { method: "PATCH", as, json: { location: null } });
    expect((await call<ProjectDetailDto>(path, { as })).location).toBeNull();
  });
});
