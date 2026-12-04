// Subcontractors' W-9s and licenses (/api/orgs/:orgId/sub-documents): added, listed with today's
// status, edited, archived and deleted by editors; read-only for viewers; checked against the
// subcontracts on open jobs and shown on the job's cost page; a W-9's TIN refused; and never
// reachable from another company.
import type { JobCostDto, ProjectDto, SubDocumentDto, SubDocumentListDto } from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

const DAY_MS = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY_MS).toISOString().slice(0, 10);

async function company() {
  const t = await setupTenant("owner");
  await grantPlan(t.orgId, "crew", "active");
  const as = t.userId;
  const base = `/api/orgs/${t.orgId}/sub-documents`;
  const add = (json: Record<string, unknown>) =>
    call<SubDocumentDto>(base, { method: "POST", as, expect: 201, json });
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

describe("subcontractors' W-9s and licenses", () => {
  it("lists documents with status and the open-job subs missing a W-9", async () => {
    const { as, base, add, job } = await company();
    await job("Mesa Clinic", ["Desert Insulation LLC", "Bay Paint"]);
    const list0 = await call<SubDocumentListDto>(base, { as });
    expect(list0.items).toEqual([]);
    expect(list0.vendors).toEqual(["Bay Paint", "Desert Insulation LLC"]);
    expect(list0.gaps.map((g) => [g.vendor, g.problem])).toEqual([
      ["Bay Paint", "missing"],
      ["Desert Insulation LLC", "missing"],
    ]);

    const w9 = await add({
      vendor: "Desert Insulation, LLC",
      kind: "w9",
      effectiveOn: "2026-01-15",
    });
    expect(w9).toMatchObject({
      status: "no_expiry",
      daysLeft: null,
      number: null,
      expiresOn: null,
    });
    const lic = await add({
      vendor: "Bay Paint",
      kind: "contractor_license",
      label: "C-33 Painting",
      jurisdiction: "CA",
      number: "1012345",
      expiresOn: inDays(10),
      email: "office@baypaint.example",
    });
    expect(lic).toMatchObject({ status: "expiring", daysLeft: 10, number: "1012345" });
    const list = await call<SubDocumentListDto>(base, { as });
    expect(list.items.map((d) => d.vendor)).toEqual(["Bay Paint", "Desert Insulation, LLC"]);
    expect(list.gaps.map((g) => [g.vendor, g.kind, g.problem])).toEqual([
      ["Bay Paint", "w9", "missing"],
      ["Bay Paint", "contractor_license", "expiring"],
    ]);
  });

  it("refuses a W-9's number, bad dates, a blank vendor and a bad email", async () => {
    const { as, base } = await company();
    const post = (json: Record<string, unknown>) => api(base, { method: "POST", as, json });
    const tin = await post({ vendor: "Bay Paint", kind: "w9", number: "12-3456789" });
    expect(tin.status).toBe(400);
    expect(
      (
        await post({
          vendor: "Bay Paint",
          kind: "contractor_license",
          effectiveOn: inDays(10),
          expiresOn: inDays(5),
        })
      ).status,
    ).toBe(400);
    expect((await post({ vendor: " ", kind: "w9" })).status).toBe(400);
    expect((await post({ vendor: "Bay Paint", kind: "w9", email: "nope" })).status).toBe(400);
    expect((await post({ vendor: "Bay Paint", kind: "ssn" })).status).toBe(400);
    // Turning a numbered license into a W-9 keeps the number, so it is refused too.
    const lic = await call<SubDocumentDto>(base, {
      method: "POST",
      as,
      expect: 201,
      json: { vendor: "Bay Paint", kind: "contractor_license", number: "99" },
    });
    expect(
      (await api(`${base}/${lic.id}`, { method: "PATCH", as, json: { kind: "w9" } })).status,
    ).toBe(400);
  });

  it("warns on the job's cost page, missing W-9s once any document is kept", async () => {
    const { orgId, as, add, job } = await company();
    const clinic = await job("Mesa Clinic", ["Desert Insulation LLC"]);
    const cost = () =>
      call<JobCostDto>(`/api/orgs/${orgId}/projects/${clinic.id}/job-cost`, { as });
    expect((await cost()).subDocumentGaps).toEqual([]);
    await add({
      vendor: "Desert Insulation",
      kind: "contractor_license",
      jurisdiction: "AZ",
      expiresOn: inDays(-2),
    });
    expect((await cost()).subDocumentGaps?.map((g) => [g.kind, g.problem])).toEqual([
      ["w9", "missing"],
      ["contractor_license", "expired"],
    ]);
    await call(`/api/orgs/${orgId}/projects/${clinic.id}`, {
      method: "PATCH",
      as,
      json: { status: "closed" },
    });
    expect((await cost()).subDocumentGaps).toEqual([]);
  });

  it("edits, archives and deletes; an archived W-9 no longer counts", async () => {
    const { as, base, add, job } = await company();
    await job("Mesa Clinic", ["Bay Paint"]);
    const w9 = await add({ vendor: "Bay Paint", kind: "w9" });
    expect((await call<SubDocumentListDto>(base, { as })).gaps).toEqual([]);
    const edited = await call<SubDocumentDto>(`${base}/${w9.id}`, {
      method: "PATCH",
      as,
      json: { notes: "Received by mail" },
    });
    expect(edited.notes).toBe("Received by mail");
    await call(`${base}/${w9.id}`, { method: "PATCH", as, json: { archived: true } });
    const list = await call<SubDocumentListDto>(base, { as });
    expect(list.items[0]).toMatchObject({ id: w9.id, archived: true });
    expect(list.gaps.map((g) => g.problem)).toEqual(["missing"]);
    await call(`${base}/${w9.id}`, { method: "DELETE", as });
    expect((await call<SubDocumentListDto>(base, { as })).items).toEqual([]);
    expect((await api(`${base}/${w9.id}`, { method: "DELETE", as })).status).toBe(404);
  });

  it("lets viewers read but not change", async () => {
    const { orgId, base, add } = await company();
    const d = await add({ vendor: "Bay Paint", kind: "w9" });
    const viewer = await createTestUser();
    await addToOrg(orgId, viewer.id, "viewer");
    expect((await call<SubDocumentListDto>(base, { as: viewer.id })).items).toHaveLength(1);
    const post = await api(base, {
      method: "POST",
      as: viewer.id,
      json: { vendor: "X", kind: "w9" },
    });
    expect(post.status).toBe(403);
    expect((await api(`${base}/${d.id}`, { method: "DELETE", as: viewer.id })).status).toBe(403);
  });

  it("keeps companies apart", async () => {
    const a = await company();
    const b = await company();
    const mine = await a.add({ vendor: "Bay Paint", kind: "w9" });
    await b.job("Their Job", ["Bay Paint"]);
    expect((await call<SubDocumentListDto>(b.base, { as: b.as })).items).toEqual([]);
    expect(
      (await api(`${b.base}/${mine.id}`, { method: "PATCH", as: b.as, json: { notes: "x" } }))
        .status,
    ).toBe(404);
    expect((await api(`${b.base}/${mine.id}`, { method: "DELETE", as: b.as })).status).toBe(404);
    // A's list never shows B's subcontracts, and B's check never counts A's W-9.
    expect((await call<SubDocumentListDto>(a.base, { as: a.as })).vendors).toEqual([]);
    expect((await call<SubDocumentListDto>(b.base, { as: b.as })).gaps).toHaveLength(1);
  });
});
