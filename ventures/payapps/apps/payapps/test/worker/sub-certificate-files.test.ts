// Subcontractors' insurance, part 2, through the HTTP API on a local D1 and R2: each certificate a
// company collected from one of its own subs keeps its files (the ACORD 25 PDF, endorsements), listed
// on the certificate and counted in the one storage limit; deleting the certificate, or the job a
// job-specific certificate was issued for, deletes its objects; viewers read, editors write; another
// company sees nothing, by id or through its own certificate.
import { env } from "cloudflare:workers";
import type { ProjectDto, SubCertificateDto, SubCertificateListDto } from "@shared/api/types";
import { beforeEach, describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, setupTenant } from "./helpers";

interface Listed {
  items: { id: string; fileName: string; category: string; sizeBytes: number }[];
  storage: { usedBytes: number; limitBytes: number };
}

const files = (env as unknown as { FILES: R2Bucket }).FILES;
const keysUnder = async (prefix: string) =>
  (await files.list({ prefix })).objects.map((o) => o.key);

function upload(path: string, as: string, name: string, body: string, category?: string) {
  const form = new FormData();
  form.set("file", new File([body], name));
  if (category) form.set("category", category);
  return api(`${path}/attachments`, { method: "POST", as, body: form });
}

async function company(projectId?: (orgId: string, as: string) => Promise<string>) {
  const { orgId, userId: as } = await setupTenant("owner");
  const base = `/api/orgs/${orgId}/sub-certificates`;
  const job = projectId ? await projectId(orgId, as) : null;
  const cert = await call<SubCertificateDto>(base, {
    method: "POST",
    as,
    expect: 201,
    json: {
      vendor: "Desert Insulation LLC",
      kind: "general_liability",
      carrier: "Acme Mutual",
      expiresOn: "2099-06-30",
      ...(job ? { projectId: job } : {}),
    },
  });
  return { orgId, as, base, cert, job, path: `${base}/${cert.id}` };
}

async function newJob(orgId: string, as: string) {
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name: "Mesa Clinic", gcName: "Copper State Builders", originalContractSumCents: 1_000 },
  });
  return p.id;
}

describe("subcontractor certificate files", () => {
  let t: Awaited<ReturnType<typeof company>>;
  beforeEach(async () => {
    t = await company();
  });

  it("keeps the sub's ACORD 25 with the record: listed, on the certificate, downloaded", async () => {
    const res = await upload(t.path, t.as, "Desert ACORD 25.pdf", "%PDF-1.4 cert", "backup");
    expect(res.status).toBe(201);
    const added = (await res.json()) as { id: string; contentType: string };
    expect(added.contentType).toBe("application/pdf");
    await upload(t.path, t.as, "AI endorsement.pdf", "%PDF-1.4 ai", "signed");

    const list = await call<Listed>(`${t.path}/attachments`, { as: t.as });
    expect(list.items.map((f) => [f.fileName, f.category])).toEqual(
      expect.arrayContaining([
        ["Desert ACORD 25.pdf", "backup"],
        ["AI endorsement.pdf", "signed"],
      ]),
    );
    expect(list.storage.usedBytes).toBe("%PDF-1.4 cert".length + "%PDF-1.4 ai".length);
    const certs = await call<SubCertificateListDto>(t.base, { as: t.as });
    expect(certs.items[0]?.files.map((f) => f.fileName).sort()).toEqual([
      "AI endorsement.pdf",
      "Desert ACORD 25.pdf",
    ]);
    // An edit answers with the files still on the record.
    const edited = await call<SubCertificateDto>(t.path, {
      method: "PATCH",
      as: t.as,
      json: { policyNumber: "GL-9" },
    });
    expect(edited.files).toHaveLength(2);

    const file = await api(`${t.path}/attachments/${added.id}`, { as: t.as });
    expect(file.status).toBe(200);
    expect(await file.text()).toBe("%PDF-1.4 cert");
    expect(file.headers.get("Content-Disposition")).toMatch(/^attachment; filename="Desert ACORD/);
    expect(file.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await keysUnder(`orgs/${t.orgId}/sub-insurance/${t.cert.id}/`)).toHaveLength(2);

    await call(`${t.path}/attachments/${added.id}`, { method: "DELETE", as: t.as });
    expect((await call<Listed>(`${t.path}/attachments`, { as: t.as })).items).toHaveLength(1);
    expect(await keysUnder(`orgs/${t.orgId}/sub-insurance/${t.cert.id}/`)).toHaveLength(1);
  });

  it("refuses page-like types and unknown kinds; counts in the shared storage limit", async () => {
    expect((await upload(t.path, t.as, "cert.html", "<script>")).status).toBe(400);
    expect((await upload(t.path, t.as, "cert.svg", "<svg/>")).status).toBe(400);
    expect((await upload(t.path, t.as, "cert.pdf", "x", "secret")).status).toBe(400);
    await upload(t.path, t.as, "cert.pdf", "12345");
    // The company's own insurance certificate reads the same storage total.
    const own = await call<{ id: string }>(`/api/orgs/${t.orgId}/insurance`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: { kind: "general_liability", carrier: "Acme Mutual", expiresOn: "2099-06-30" },
    });
    const ownList = await call<Listed>(`/api/orgs/${t.orgId}/insurance/${own.id}/attachments`, {
      as: t.as,
    });
    expect(ownList.storage.usedBytes).toBe(5);
  });

  it("deleting the certificate deletes its files", async () => {
    await upload(t.path, t.as, "cert.pdf", "c");
    await upload(t.path, t.as, "endorsement.pdf", "e", "signed");
    await call(t.path, { method: "DELETE", as: t.as });
    expect(await keysUnder(`orgs/${t.orgId}/`)).toEqual([]);
    expect((await api(`${t.path}/attachments`, { as: t.as })).status).toBe(404);
  });

  it("deleting the job a certificate was issued for deletes its files, and only those", async () => {
    const j = await company(newJob);
    await upload(j.path, j.as, "job cert.pdf", "j");
    const blanket = await call<SubCertificateDto>(j.base, {
      method: "POST",
      as: j.as,
      expect: 201,
      json: { vendor: "Bay Paint", kind: "workers_comp", expiresOn: "2099-06-30" },
    });
    await upload(`${j.base}/${blanket.id}`, j.as, "blanket.pdf", "b");
    await call(`/api/orgs/${j.orgId}/projects/${j.job}`, { method: "DELETE", as: j.as });
    expect(await keysUnder(`orgs/${j.orgId}/sub-insurance/${j.cert.id}/`)).toEqual([]);
    expect(await keysUnder(`orgs/${j.orgId}/sub-insurance/${blanket.id}/`)).toHaveLength(1);
    const left = await call<SubCertificateListDto>(j.base, { as: j.as });
    expect(left.items.map((c) => c.vendor)).toEqual(["Bay Paint"]);
  });

  it("viewers list and download; adding and deleting need an editor", async () => {
    const { id } = (await (await upload(t.path, t.as, "cert.pdf", "c")).json()) as { id: string };
    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await call<Listed>(`${t.path}/attachments`, { as: viewer.id })).items).toHaveLength(1);
    expect((await api(`${t.path}/attachments/${id}`, { as: viewer.id })).status).toBe(200);
    expect((await upload(t.path, viewer.id, "x.pdf", "x")).status).toBe(403);
    expect(
      (await api(`${t.path}/attachments/${id}`, { method: "DELETE", as: viewer.id })).status,
    ).toBe(403);
  });

  it("another company sees 404 for the files, by id or through its own certificate", async () => {
    const { id } = (await (await upload(t.path, t.as, "cert.pdf", "c")).json()) as { id: string };
    const other = await company();
    const crossed = t.path.replace(t.orgId, other.orgId);
    for (const [path, init] of [
      [`${crossed}/attachments`, {}],
      [`${crossed}/attachments/${id}`, {}],
      [`${crossed}/attachments/${id}`, { method: "DELETE" }],
      // Their own certificate id with our file id.
      [`${other.path}/attachments/${id}`, {}],
      [`${other.path}/attachments/${id}`, { method: "DELETE" }],
    ] as const) {
      expect((await api(path, { ...init, as: other.as })).status).toBe(404);
    }
    expect((await upload(crossed, other.as, "x.pdf", "x")).status).toBe(404);
    expect(await keysUnder(`orgs/${other.orgId}/`)).toEqual([]);
    expect(await keysUnder(`orgs/${t.orgId}/sub-insurance/${t.cert.id}/`)).toHaveLength(1);
  });
});
