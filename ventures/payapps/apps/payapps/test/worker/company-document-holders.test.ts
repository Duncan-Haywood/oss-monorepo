// Company documents, part 3, through the HTTP API on a local D1: which jobs' GCs have been sent each
// document (the license, W-9, bonding letter), replaced as a list, listed with the document, named in
// the weekly email's renewal line, gone with the job and the document; the role gate; tenant
// isolation by document and by job.
import { env } from "cloudflare:workers";
import type { CompanyDocumentDto, CompanyDocumentListDto, ProjectDto } from "@shared/api/types";
import { createAppContext, testFakes } from "@worker/context";
import { sendWeeklyDigests } from "@worker/services/payapps/digest";
import { beforeEach, describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

const job = (orgId: string, as: string, name: string, gcName: string) =>
  call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name, gcName, originalContractSumCents: 1_000_000 },
  });

async function company() {
  const { orgId, userId: as, user } = await setupTenant("owner");
  await grantPlan(orgId); // more than the Free plan's one active job
  const doc = await call<CompanyDocumentDto>(`/api/orgs/${orgId}/documents`, {
    method: "POST",
    as,
    expect: 201,
    json: { kind: "contractor_license", jurisdiction: "CA", expiresOn: "2026-12-10" },
  });
  return { orgId, as, user, doc, path: `/api/orgs/${orgId}/documents/${doc.id}/holders` };
}

const list = (orgId: string, as: string) =>
  call<CompanyDocumentListDto>(`/api/orgs/${orgId}/documents`, { as });

describe("company document holders", () => {
  let t: Awaited<ReturnType<typeof company>>;
  beforeEach(async () => {
    t = await company();
  });

  it("records which jobs' GCs hold a document, listed with it by job name, and replaces the list", async () => {
    const clinic = await job(t.orgId, t.as, "Clinic TI", "Sierra Builders");
    const annex = await job(t.orgId, t.as, "Annex", "Sierra Builders");
    const school = await job(t.orgId, t.as, "School", "Peak GC");
    const r = await call<{ holders: { projectId: string }[] }>(t.path, {
      method: "PUT",
      as: t.as,
      json: {
        holders: [
          { projectId: clinic.id, sentOn: "2026-06-01" },
          { projectId: annex.id },
          { projectId: school.id, sentOn: null },
        ],
      },
    });
    expect(r.holders).toHaveLength(3);
    const d = (await list(t.orgId, t.as)).items[0];
    expect(d?.holders).toEqual([
      { projectId: annex.id, projectName: "Annex", gcName: "Sierra Builders", sentOn: null },
      {
        projectId: clinic.id,
        projectName: "Clinic TI",
        gcName: "Sierra Builders",
        sentOn: "2026-06-01",
      },
      { projectId: school.id, projectName: "School", gcName: "Peak GC", sentOn: null },
    ]);

    await call(t.path, { method: "PUT", as: t.as, json: { holders: [{ projectId: school.id }] } });
    expect((await list(t.orgId, t.as)).items[0]?.holders.map((h) => h.projectName)).toEqual([
      "School",
    ]);
    // An edit of the document keeps its holders.
    const edited = await call<CompanyDocumentDto>(`/api/orgs/${t.orgId}/documents/${t.doc.id}`, {
      method: "PATCH",
      as: t.as,
      json: { number: "1234567" },
    });
    expect(edited.holders.map((h) => h.projectName)).toEqual(["School"]);
    await call(t.path, { method: "PUT", as: t.as, json: { holders: [] } });
    expect((await list(t.orgId, t.as)).items[0]?.holders).toEqual([]);
  });

  it("refuses a job listed twice and a bad date", async () => {
    const clinic = await job(t.orgId, t.as, "Clinic TI", "Sierra Builders");
    const twice = await api(t.path, {
      method: "PUT",
      as: t.as,
      json: { holders: [{ projectId: clinic.id }, { projectId: clinic.id }] },
    });
    expect(twice.status).toBe(400);
    const badDate = await api(t.path, {
      method: "PUT",
      as: t.as,
      json: { holders: [{ projectId: clinic.id, sentOn: "June 1" }] },
    });
    expect(badDate.status).toBe(400);
  });

  it("goes with the job, and with the document", async () => {
    const clinic = await job(t.orgId, t.as, "Clinic TI", "Sierra Builders");
    const school = await job(t.orgId, t.as, "School", "Peak GC");
    await call(t.path, {
      method: "PUT",
      as: t.as,
      json: { holders: [{ projectId: clinic.id }, { projectId: school.id }] },
    });
    await call(`/api/orgs/${t.orgId}/projects/${clinic.id}`, { method: "DELETE", as: t.as });
    expect((await list(t.orgId, t.as)).items[0]?.holders.map((h) => h.projectName)).toEqual([
      "School",
    ]);
    await call(`/api/orgs/${t.orgId}/documents/${t.doc.id}`, { method: "DELETE", as: t.as });
    expect((await api(t.path, { method: "PUT", as: t.as, json: { holders: [] } })).status).toBe(
      404,
    );
  });

  it("names the GCs holding a document in the weekly email's renewal line, each once", async () => {
    const clinic = await job(t.orgId, t.as, "Clinic TI", "Sierra Builders");
    const annex = await job(t.orgId, t.as, "Annex", "Sierra Builders");
    const school = await job(t.orgId, t.as, "School", "Peak GC");
    await call(t.path, {
      method: "PUT",
      as: t.as,
      json: {
        holders: [{ projectId: clinic.id }, { projectId: annex.id }, { projectId: school.id }],
      },
    });
    await call(`/api/orgs/${t.orgId}/digest`, { method: "PUT", as: t.as, json: { enabled: true } });
    const before = testFakes.email.sent.length;
    await sendWeeklyDigests(createAppContext(env, { now: () => new Date("2026-11-23T13:00:00Z") }));
    const mine = testFakes.email.sent.slice(before).filter((m) => m.to.includes(t.user.email));
    expect(mine).toHaveLength(1);
    expect(mine[0]?.text).toContain(
      "Contractor's license (CA): expires 2026-12-10, in 17 days. Start the renewal and send Peak GC and Sierra Builders the new copy when it comes.",
    );
  });

  it("lets viewers read the holders and only editors change them", async () => {
    const clinic = await job(t.orgId, t.as, "Clinic TI", "Sierra Builders");
    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    const r = await api(t.path, {
      method: "PUT",
      as: viewer.id,
      json: { holders: [{ projectId: clinic.id }] },
    });
    expect(r.status).toBe(403);
    await call(t.path, { method: "PUT", as: t.as, json: { holders: [{ projectId: clinic.id }] } });
    expect((await list(t.orgId, viewer.id)).items[0]?.holders).toHaveLength(1);
  });

  it("never links another company's job, or touches another company's document", async () => {
    const other = await company();
    const theirJob = await job(other.orgId, other.as, "Their job", "Their GC");
    const mine = await job(t.orgId, t.as, "Clinic TI", "Sierra Builders");
    // Their job on my document: not found, and nothing saved.
    const r1 = await api(t.path, {
      method: "PUT",
      as: t.as,
      json: { holders: [{ projectId: mine.id }, { projectId: theirJob.id }] },
    });
    expect(r1.status).toBe(404);
    expect((await list(t.orgId, t.as)).items[0]?.holders).toEqual([]);
    // My job on their document, through my company's path: not found.
    const r2 = await api(`/api/orgs/${t.orgId}/documents/${other.doc.id}/holders`, {
      method: "PUT",
      as: t.as,
      json: { holders: [{ projectId: mine.id }] },
    });
    expect(r2.status).toBe(404);
    // Their path as me: not a member.
    const r3 = await api(other.path, { method: "PUT", as: t.as, json: { holders: [] } });
    expect([403, 404]).toContain(r3.status);
    expect((await list(other.orgId, other.as)).items[0]?.holders).toEqual([]);
  });
});
