// Subcontractors' insurance (/api/orgs/:orgId/sub-certificates): the certificates a company collects
// from its own lower-tier subs, added, listed with today's status, edited, archived and deleted by
// editors; read-only for viewers; checked against the subcontracts on open jobs (a closed job drops
// out); and never reachable from another company, nor pointed at another company's job.
import type {
  JobCostDto,
  ProjectDto,
  SubCertificateDto,
  SubCertificateListDto,
} from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

const DAY_MS = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY_MS).toISOString().slice(0, 10);

async function company() {
  const t = await setupTenant("owner");
  await grantPlan(t.orgId, "crew", "active");
  const as = t.userId;
  const base = `/api/orgs/${t.orgId}/sub-certificates`;
  const add = (json: Record<string, unknown>) =>
    call<SubCertificateDto>(base, { method: "POST", as, expect: 201, json });
  const job = async (name: string, vendors: string[]) => {
    const p = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
      method: "POST",
      as,
      expect: 201,
      json: { name, gcName: "Copper State Builders", originalContractSumCents: 10_000_000 },
    });
    for (const vendor of vendors) {
      await call(`/api/orgs/${t.orgId}/projects/${p.id}/job-cost/commitments`, {
        method: "POST",
        as,
        expect: 201,
        json: {
          sovLineId: null,
          kind: "subcontract",
          category: "subcontract",
          vendor,
          committedOn: "2026-10-01",
          amountCents: 1_000_000,
        },
      });
    }
    return p;
  };
  return { ...t, as, base, add, job };
}

describe("subcontractors' insurance", () => {
  it("lists certificates with status and the open-job subs missing one", async () => {
    const { as, base, add, job } = await company();
    const clinic = await job("Mesa Clinic", ["Desert Insulation LLC", "Bay Paint"]);
    const list0 = await call<SubCertificateListDto>(base, { as });
    expect(list0.items).toEqual([]);
    expect(list0.vendors).toEqual(["Bay Paint", "Desert Insulation LLC"]);
    expect(list0.gaps).toHaveLength(4);
    expect(list0.gaps.every((g) => g.problem === "missing")).toBe(true);

    const gl = await add({
      vendor: "Desert Insulation, LLC",
      kind: "general_liability",
      carrier: "Acme Mutual",
      policyNumber: "GL-1",
      expiresOn: inDays(200),
      additionalInsured: true,
      email: "office@desert.example",
    });
    expect(gl).toMatchObject({
      status: "current",
      daysLeft: 200,
      projectId: null,
      projectName: null,
      additionalInsured: true,
      waiverOfSubrogation: false,
    });
    const wc = await add({
      vendor: "Desert Insulation",
      kind: "workers_comp",
      projectId: clinic.id,
      expiresOn: inDays(10),
    });
    expect(wc).toMatchObject({ status: "expiring", projectName: "Mesa Clinic" });
    await add({ vendor: "Bay Paint", kind: "general_liability", expiresOn: inDays(0) });

    const list = await call<SubCertificateListDto>(base, { as });
    expect(list.today).toBe(inDays(0));
    expect(list.items.map((c) => [c.vendor, c.kind, c.status])).toEqual([
      ["Bay Paint", "general_liability", "expired"],
      ["Desert Insulation", "workers_comp", "expiring"],
      ["Desert Insulation, LLC", "general_liability", "current"],
    ]);
    expect(list.gaps.map((g) => [g.vendor, g.kind, g.problem])).toEqual([
      ["Bay Paint", "workers_comp", "missing"],
      ["Bay Paint", "general_liability", "expired"],
      ["Desert Insulation LLC", "workers_comp", "expiring"],
    ]);
  });

  it("checks subs' limits against the job requirements marked as flowing down", async () => {
    const { orgId, as, base, add, job } = await company();
    const clinic = await job("Mesa Clinic", ["Desert Insulation"]);
    const gl = await add({
      vendor: "Desert Insulation",
      kind: "general_liability",
      expiresOn: inDays(200),
      eachOccurrenceCents: 50_000_000,
      aggregateCents: 200_000_000,
      primaryNoncontributory: true,
    });
    expect(gl).toMatchObject({
      eachOccurrenceCents: 50_000_000,
      aggregateCents: 200_000_000,
      primaryNoncontributory: true,
    });
    await add({ vendor: "Desert Insulation", kind: "workers_comp", expiresOn: inDays(200) });
    const reqPath = `/api/orgs/${orgId}/insurance/requirements/${clinic.id}`;
    const gl1m = { kind: "general_liability", eachOccurrenceCents: 100_000_000 };
    // Not flowed down: the company's own requirement says nothing about its subs.
    await call(reqPath, { method: "PUT", as, json: { requirements: [gl1m] } });
    expect((await call<SubCertificateListDto>(base, { as })).gaps).toEqual([]);

    const saved = await call<{ requirements: { flowsDown?: boolean }[] }>(reqPath, {
      method: "PUT",
      as,
      json: { requirements: [{ ...gl1m, flowsDown: true }] },
    });
    expect(saved.requirements[0]?.flowsDown).toBe(true);
    const short = await call<SubCertificateListDto>(base, { as });
    expect(short.gaps.map((g) => [g.vendor, g.kind, g.problem, g.shortfalls])).toEqual([
      [
        "Desert Insulation",
        "general_liability",
        "short",
        ["Each occurrence $500,000; the job's requirements ask for $1,000,000."],
      ],
    ]);

    // The renewal at the right limit clears it; a blank limit clears the typed one.
    const fixed = await call<SubCertificateDto>(`${base}/${gl.id}`, {
      method: "PATCH",
      as,
      json: { eachOccurrenceCents: 100_000_000, aggregateCents: null },
    });
    expect(fixed).toMatchObject({ eachOccurrenceCents: 100_000_000, aggregateCents: null });
    expect((await call<SubCertificateListDto>(base, { as })).gaps).toEqual([]);
    await call(base, {
      method: "POST",
      as,
      expect: 400,
      json: { vendor: "X", kind: "general_liability", expiresOn: inDays(9), aggregateCents: -1 },
    });
  });

  it("puts the job's own gaps on its job-cost page, missing ones once any certificate is kept", async () => {
    const { orgId, as, add, job } = await company();
    const clinic = await job("Mesa Clinic", ["Desert Insulation LLC"]);
    const other = await job("Oak Ave", ["Bay Paint"]);
    const cost = (id: string) =>
      call<JobCostDto>(`/api/orgs/${orgId}/projects/${id}/job-cost`, { as });
    // Subcontracts typed for job costing alone: nothing is flagged.
    expect((await cost(clinic.id)).subInsuranceGaps).toEqual([]);
    await add({ vendor: "Desert Insulation", kind: "general_liability", expiresOn: inDays(-3) });
    const gaps = (await cost(clinic.id)).subInsuranceGaps;
    expect(gaps.map((g) => [g.vendor, g.kind, g.problem, g.projectId])).toEqual([
      ["Desert Insulation LLC", "workers_comp", "missing", clinic.id],
      ["Desert Insulation LLC", "general_liability", "expired", clinic.id],
    ]);
    expect((await cost(other.id)).subInsuranceGaps.map((g) => g.vendor)).toEqual([
      "Bay Paint",
      "Bay Paint",
    ]);
    await call(`/api/orgs/${orgId}/projects/${clinic.id}`, {
      method: "PATCH",
      as,
      json: { status: "closed" },
    });
    expect((await cost(clinic.id)).subInsuranceGaps).toEqual([]);
  });

  it("drops a closed job's subs from the check", async () => {
    const { orgId, as, base, job } = await company();
    const p = await job("Old Job", ["Bay Paint"]);
    expect((await call<SubCertificateListDto>(base, { as })).gaps).toHaveLength(2);
    await call(`/api/orgs/${orgId}/projects/${p.id}`, {
      method: "PATCH",
      as,
      json: { status: "closed" },
    });
    const list = await call<SubCertificateListDto>(base, { as });
    expect(list.gaps).toEqual([]);
    expect(list.vendors).toEqual([]);
  });

  it("edits, archives and deletes; an archived certificate no longer counts", async () => {
    const { as, base, add, job } = await company();
    await job("Mesa Clinic", ["Bay Paint"]);
    const gl = await add({ vendor: "Bay Paint", kind: "general_liability", expiresOn: inDays(90) });
    await add({ vendor: "Bay Paint", kind: "workers_comp", expiresOn: inDays(90) });
    expect((await call<SubCertificateListDto>(base, { as })).gaps).toEqual([]);

    const edited = await call<SubCertificateDto>(`${base}/${gl.id}`, {
      method: "PATCH",
      as,
      json: { expiresOn: inDays(5), notes: "Renewal requested" },
    });
    expect(edited).toMatchObject({ status: "expiring", notes: "Renewal requested" });
    await call(`${base}/${gl.id}`, { method: "PATCH", as, json: { archived: true } });
    const list = await call<SubCertificateListDto>(base, { as });
    expect(list.items.at(-1)).toMatchObject({ id: gl.id, archived: true });
    expect(list.gaps.map((g) => g.problem)).toEqual(["missing"]);

    await call(`${base}/${gl.id}`, { method: "DELETE", as });
    expect((await call<SubCertificateListDto>(base, { as })).items).toHaveLength(1);
    expect((await api(`${base}/${gl.id}`, { method: "DELETE", as })).status).toBe(404);
  });

  it("refuses bad dates, a blank vendor and a bad email", async () => {
    const { as, base } = await company();
    const post = (json: Record<string, unknown>) => api(base, { method: "POST", as, json });
    expect(
      (
        await post({
          vendor: "Bay Paint",
          kind: "general_liability",
          effectiveOn: inDays(10),
          expiresOn: inDays(5),
        })
      ).status,
    ).toBe(400);
    expect(
      (await post({ vendor: " ", kind: "general_liability", expiresOn: inDays(5) })).status,
    ).toBe(400);
    expect(
      (await post({ vendor: "Bay Paint", kind: "auto", expiresOn: inDays(5), email: "nope" }))
        .status,
    ).toBe(400);
    expect((await post({ vendor: "Bay Paint", kind: "auto" })).status).toBe(400);
  });

  it("lets viewers read but not change", async () => {
    const { orgId, base, add } = await company();
    const c = await add({ vendor: "Bay Paint", kind: "auto", expiresOn: inDays(30) });
    const viewer = await createTestUser();
    await addToOrg(orgId, viewer.id, "viewer");
    expect((await call<SubCertificateListDto>(base, { as: viewer.id })).items).toHaveLength(1);
    const post = await api(base, {
      method: "POST",
      as: viewer.id,
      json: { vendor: "X", kind: "auto", expiresOn: inDays(30) },
    });
    expect(post.status).toBe(403);
    expect((await api(`${base}/${c.id}`, { method: "DELETE", as: viewer.id })).status).toBe(403);
  });

  it("keeps companies apart, including another company's job id", async () => {
    const a = await company();
    const b = await company();
    const mine = await a.add({ vendor: "Bay Paint", kind: "auto", expiresOn: inDays(30) });
    const theirJob = await b.job("Their Job", ["Bay Paint"]);
    expect((await call<SubCertificateListDto>(b.base, { as: b.as })).items).toEqual([]);
    expect(
      (await api(`${b.base}/${mine.id}`, { method: "PATCH", as: b.as, json: { notes: "x" } }))
        .status,
    ).toBe(404);
    expect((await api(`${b.base}/${mine.id}`, { method: "DELETE", as: b.as })).status).toBe(404);
    const cross = await api(a.base, {
      method: "POST",
      as: a.as,
      json: { vendor: "Bay Paint", kind: "auto", expiresOn: inDays(30), projectId: theirJob.id },
    });
    expect(cross.status).toBe(404);
    const crossEdit = await api(`${a.base}/${mine.id}`, {
      method: "PATCH",
      as: a.as,
      json: { projectId: theirJob.id },
    });
    expect(crossEdit.status).toBe(404);
    // A's list never shows B's subcontracts.
    expect((await call<SubCertificateListDto>(a.base, { as: a.as })).vendors).toEqual([]);
  });
});
