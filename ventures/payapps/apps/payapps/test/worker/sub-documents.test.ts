// Subcontractors' W-9s and licenses (/api/orgs/:orgId/sub-documents): added, listed with today's
// status, edited, archived and deleted by editors; read-only for viewers; checked against the
// subcontracts on open jobs; a W-9 never keeps a number or an expiry; renamed by a vendor merge;
// never reachable from another company.
import type { ProjectDto, SubDocumentDto, SubDocumentListDto } from "@shared/api/types";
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
  it("lists the subs missing a W-9 and the licenses lapsing", async () => {
    const { orgId, as, base, add, job } = await company();
    const clinic = await job("Mesa Clinic", ["Desert Insulation LLC", "Bay Paint"]);
    await job("Oak Ave", ["Bay Paint, Inc."]);
    const list0 = await call<SubDocumentListDto>(base, { as });
    expect(list0.items).toEqual([]);
    expect(list0.vendors).toEqual(["Bay Paint", "Bay Paint, Inc.", "Desert Insulation LLC"]);
    expect(list0.gaps.map((g) => [g.vendor, g.kind, g.problem, g.projectNames])).toEqual([
      ["Bay Paint", "w9", "missing", ["Mesa Clinic", "Oak Ave"]],
      ["Desert Insulation LLC", "w9", "missing", ["Mesa Clinic"]],
    ]);

    const w9 = await add({ vendor: "Desert Insulation", kind: "w9", receivedOn: "2026-10-02" });
    expect(w9).toMatchObject({
      kind: "w9",
      status: "on_file",
      daysLeft: null,
      number: null,
      receivedOn: "2026-10-02",
    });
    await add({ vendor: "bay paint", kind: "w9" });
    const lic = await add({
      vendor: "Bay Paint",
      kind: "license",
      label: "C-33 Painting",
      number: "998877",
      jurisdiction: "CA",
      expiresOn: inDays(10),
      email: "office@bay.example",
    });
    expect(lic).toMatchObject({ status: "expiring", daysLeft: 10, number: "998877" });
    // A license with no expiry is on file and never warned about.
    const noDate = await add({ vendor: "Desert Insulation", kind: "license", label: "Insulation" });
    expect(noDate.status).toBe("on_file");

    const list1 = await call<SubDocumentListDto>(base, { as });
    expect(list1.gaps.map((g) => [g.vendor, g.kind, g.problem, g.label])).toEqual([
      ["Bay Paint", "license", "expiring", "C-33 Painting (CA)"],
    ]);
    expect(list1.items.map((d) => [d.vendor, d.kind])).toEqual([
      ["bay paint", "w9"],
      ["Bay Paint", "license"],
      ["Desert Insulation", "w9"],
      ["Desert Insulation", "license"],
    ]);

    // The renewal clears it; archiving the old one keeps it out of the check either way.
    await add({
      vendor: "Bay Paint",
      kind: "license",
      label: "C-33 Painting",
      number: "998877",
      jurisdiction: "CA",
      expiresOn: inDays(400),
    });
    await call(`${base}/${lic.id}`, { method: "PATCH", as, json: { archived: true } });
    expect((await call<SubDocumentListDto>(base, { as })).gaps).toEqual([]);

    // A closed job's subs drop out.
    const desertW9 = w9.id;
    await call(`${base}/${desertW9}`, { method: "DELETE", as });
    expect((await call<SubDocumentListDto>(base, { as })).gaps.map((g) => g.vendor)).toEqual([
      "Desert Insulation LLC",
    ]);
    await call(`/api/orgs/${orgId}/projects/${clinic.id}`, {
      method: "PATCH",
      as,
      json: { status: "closed" },
    });
    expect((await call<SubDocumentListDto>(base, { as })).gaps).toEqual([]);
  });

  it("never keeps a number or an expiry on a W-9", async () => {
    const { base, as, add } = await company();
    const bad = await api(base, {
      method: "POST",
      as,
      json: { vendor: "Bay Paint", kind: "w9", number: "12-3456789" },
    });
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("never stores a tax ID");
    expect(
      (
        await api(base, {
          method: "POST",
          as,
          json: { vendor: "X", kind: "w9", expiresOn: inDays(9) },
        })
      ).status,
    ).toBe(400);
    // A license with a number cannot be turned into a W-9 that keeps it.
    const lic = await add({ vendor: "Bay Paint", kind: "license", number: "123", label: "Paint" });
    const turned = await api(`${base}/${lic.id}`, { method: "PATCH", as, json: { kind: "w9" } });
    expect(turned.status).toBe(400);
    const cleared = await call<SubDocumentDto>(`${base}/${lic.id}`, {
      method: "PATCH",
      as,
      json: { kind: "w9", number: null },
    });
    expect(cleared).toMatchObject({ kind: "w9", number: null, label: null, jurisdiction: null });
    // Dates in order.
    expect(
      (
        await api(base, {
          method: "POST",
          as,
          json: {
            vendor: "X",
            kind: "license",
            receivedOn: "2026-05-01",
            expiresOn: "2026-04-01",
          },
        })
      ).status,
    ).toBe(400);
  });

  it("follows a vendor merge", async () => {
    const { orgId, as, base, add, job } = await company();
    await job("Mesa Clinic", ["Ace Drywal"]);
    await add({ vendor: "Ace Drywal", kind: "w9" });
    await call(`/api/orgs/${orgId}/vendors/merge`, {
      method: "POST",
      as,
      json: { into: "Ace Drywall", from: ["Ace Drywal"], sameCompany: true },
    });
    const list = await call<SubDocumentListDto>(base, { as });
    expect(list.items.map((d) => d.vendor)).toEqual(["Ace Drywall"]);
    expect(list.gaps).toEqual([]);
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
    expect(
      (await api(`${base}/${d.id}`, { method: "PATCH", as: viewer.id, json: { notes: "x" } }))
        .status,
    ).toBe(403);
    expect((await api(`${base}/${d.id}`, { method: "DELETE", as: viewer.id })).status).toBe(403);
  });

  it("keeps companies apart", async () => {
    const a = await company();
    const b = await company();
    const mine = await a.add({ vendor: "Bay Paint", kind: "w9" });
    await b.job("Their Job", ["Bay Paint"]);
    const theirs = await call<SubDocumentListDto>(b.base, { as: b.as });
    expect(theirs.items).toEqual([]);
    expect(theirs.gaps.map((g) => g.vendor)).toEqual(["Bay Paint"]);
    expect(
      (await api(`${b.base}/${mine.id}`, { method: "PATCH", as: b.as, json: { notes: "x" } }))
        .status,
    ).toBe(404);
    expect((await api(`${b.base}/${mine.id}`, { method: "DELETE", as: b.as })).status).toBe(404);
    expect((await call<SubDocumentListDto>(a.base, { as: a.as })).vendors).toEqual([]);
  });
});
