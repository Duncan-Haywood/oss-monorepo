// The year-end 1099-NEC worksheet (/api/orgs/:orgId/vendors/1099): subcontract costs summed per sub
// across jobs and spellings for one calendar year, other categories shown but not counted, the
// year's threshold, a bad year refused, a viewer reads, and no reach into another company's costs.
import type { Form1099Dto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { addToOrg, call, createTestUser, grantPlan, setupTenant } from "./helpers";

async function company() {
  const t = await setupTenant("owner");
  await grantPlan(t.orgId, "crew", "active");
  return { orgId: t.orgId, as: t.userId };
}

async function job(orgId: string, as: string, name: string) {
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name, gcName: "Copper State Builders", originalContractSumCents: 10_000_000 },
  });
  const base = `/api/orgs/${orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Rough-in", originalCents: 10_000_000 }] },
  });
  return { jc: `${base}/job-cost`, line: d.sovLines[0]?.id ?? "" };
}

type Cost = { on: string; category: string; cents: number; vendor?: string };

async function costs(j: { jc: string; line: string }, as: string, list: Cost[]) {
  await call(`${j.jc}/entries`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      entries: list.map((c) => ({
        sovLineId: j.line,
        incurredOn: c.on,
        category: c.category,
        amountCents: c.cents,
        ...(c.vendor === undefined ? {} : { vendor: c.vendor }),
      })),
    },
  });
}

describe("year-end 1099 worksheet", () => {
  it("sums a sub's subcontract costs for the year across jobs and spellings", async () => {
    const { orgId, as } = await company();
    const a = await job(orgId, as, "Mesa Clinic TI");
    const b = await job(orgId, as, "Tempe Library");
    await costs(a, as, [
      { on: "2026-03-10", category: "subcontract", cents: 150_000, vendor: "Ace Drywall, Inc." },
      { on: "2026-06-01", category: "material", cents: 40_000, vendor: "Ace Drywall, Inc." },
      { on: "2026-02-01", category: "subcontract", cents: 90_000, vendor: "Sun Valley Electric" },
      { on: "2025-12-31", category: "subcontract", cents: 700_000, vendor: "Ace Drywall, Inc." },
      { on: "2026-05-05", category: "subcontract", cents: 30_000 },
      { on: "2026-05-05", category: "material", cents: 99_000, vendor: "ABC Supply" },
    ]);
    await costs(b, as, [
      { on: "2026-11-20", category: "subcontract", cents: 60_000, vendor: "ace drywall llc" },
    ]);
    const d = await call<Form1099Dto>(`/api/orgs/${orgId}/vendors/1099?year=2026`, { as });
    expect(d.year).toBe(2026);
    expect(d.thresholdCents).toBe(200_000);
    expect(d.dueDate).toBe("2027-02-01");
    expect(d.years).toContain(2025);
    expect(d.rows.map((r) => [r.name, r.subcontractCents, r.overThreshold, r.jobs])).toEqual([
      ["Ace Drywall, Inc.", 210_000, true, 2],
      ["Sun Valley Electric", 90_000, false, 1],
    ]);
    expect(d.rows[0]).toMatchObject({ alsoSavedAs: ["ace drywall llc"], otherCents: 40_000 });
    expect(d.overThreshold).toBe(1);
    expect(d.unnamedSubcontractCents).toBe(30_000);

    const last = await call<Form1099Dto>(`/api/orgs/${orgId}/vendors/1099?year=2025`, { as });
    expect(last.thresholdCents).toBe(60_000);
    expect(last.rows).toMatchObject([{ name: "Ace Drywall, Inc.", subcontractCents: 700_000 }]);
  });

  it("refuses a year outside the offered range or not a year", async () => {
    const { orgId, as } = await company();
    await call(`/api/orgs/${orgId}/vendors/1099?year=1999`, { as, expect: 400 });
    await call(`/api/orgs/${orgId}/vendors/1099?year=twenty`, { as, expect: 400 });
    const d = await call<Form1099Dto>(`/api/orgs/${orgId}/vendors/1099`, { as });
    expect(d.rows).toEqual([]);
    expect(d.years).toContain(d.year);
  });

  it("lets a viewer read and never shows another company's costs", async () => {
    const one = await company();
    const two = await company();
    const j = await job(one.orgId, one.as, "Mesa Clinic TI");
    await costs(j, one.as, [
      { on: "2026-04-01", category: "subcontract", cents: 250_000, vendor: "Ace Drywall" },
    ]);
    const viewer = await createTestUser();
    await addToOrg(one.orgId, viewer.id, "viewer");
    const seen = await call<Form1099Dto>(`/api/orgs/${one.orgId}/vendors/1099?year=2026`, {
      as: viewer.id,
    });
    expect(seen.rows).toHaveLength(1);
    const other = await call<Form1099Dto>(`/api/orgs/${two.orgId}/vendors/1099?year=2026`, {
      as: two.as,
    });
    expect(other.rows).toEqual([]);
    await call(`/api/orgs/${one.orgId}/vendors/1099?year=2026`, { as: two.as, expect: 404 });
  });
});
