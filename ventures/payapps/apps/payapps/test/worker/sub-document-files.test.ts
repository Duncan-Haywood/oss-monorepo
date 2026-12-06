// Subcontractors' W-9s and licenses, files: through the HTTP API on a local D1 and R2, each sub's
// record keeps its files (the license card, the signed W-9 by choice), listed with it and counted in
// the one storage limit; a W-9's file needs the consent to keep the TIN it shows, and a record with
// files cannot be turned into a W-9; deleting the record deletes its objects; the role gates; tenant
// isolation, by id and by another company's own record.
import { env } from "cloudflare:workers";
import type { SubDocumentDto, SubDocumentListDto } from "@shared/api/types";
import { beforeEach, describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, setupTenant } from "./helpers";

interface Listed {
  items: { id: string; fileName: string; category: string; sizeBytes: number }[];
  storage: { usedBytes: number; limitBytes: number };
}

const files = (env as unknown as { FILES: R2Bucket }).FILES;
const keysUnder = async (prefix: string) =>
  (await files.list({ prefix })).objects.map((o) => o.key);

function upload(
  path: string,
  as: string,
  name: string,
  body: string,
  extra: Record<string, string> = {},
) {
  const form = new FormData();
  form.set("file", new File([body], name));
  for (const [k, v] of Object.entries(extra)) form.set(k, v);
  return api(`${path}/attachments`, { method: "POST", as, body: form });
}

async function addRecord(orgId: string, as: string, json: Record<string, unknown>) {
  const doc = await call<SubDocumentDto>(`/api/orgs/${orgId}/sub-documents`, {
    method: "POST",
    as,
    expect: 201,
    json,
  });
  return { doc, path: `/api/orgs/${orgId}/sub-documents/${doc.id}` };
}

async function company() {
  const { orgId, userId: as } = await setupTenant("owner");
  const { doc, path } = await addRecord(orgId, as, {
    vendor: "Ace Drywall, Inc.",
    kind: "contractor_license",
    label: "C-9 Drywall",
    jurisdiction: "CA",
    number: "1012345",
    expiresOn: "2099-06-30",
  });
  return { orgId, as, doc, path };
}

describe("sub document files", () => {
  let t: Awaited<ReturnType<typeof company>>;
  beforeEach(async () => {
    t = await company();
  });

  it("keeps the sub's license card with the record: listed, on the record, downloaded, deleted", async () => {
    expect(t.doc.files).toEqual([]);
    const res = await upload(t.path, t.as, "Ace CSLB card.pdf", "%PDF-1.4 card");
    expect(res.status).toBe(201);
    const added = (await res.json()) as { id: string; contentType: string };
    expect(added.contentType).toBe("application/pdf");
    await upload(t.path, t.as, "board printout.png", "png", { category: "other" });

    const list = await call<Listed>(`${t.path}/attachments`, { as: t.as });
    expect(list.items.map((f) => [f.fileName, f.category])).toEqual(
      expect.arrayContaining([
        ["Ace CSLB card.pdf", "backup"],
        ["board printout.png", "other"],
      ]),
    );
    expect(list.storage.usedBytes).toBe("%PDF-1.4 card".length + "png".length);
    const records = await call<SubDocumentListDto>(`/api/orgs/${t.orgId}/sub-documents`, {
      as: t.as,
    });
    expect(records.items[0]?.files.map((f) => f.fileName).sort()).toEqual([
      "Ace CSLB card.pdf",
      "board printout.png",
    ]);
    // An edit answers with the files too.
    const edited = await call<SubDocumentDto>(t.path, {
      method: "PATCH",
      as: t.as,
      json: { notes: "renewed card on file" },
    });
    expect(edited.files).toHaveLength(2);

    const file = await api(`${t.path}/attachments/${added.id}`, { as: t.as });
    expect(file.status).toBe(200);
    expect(await file.text()).toBe("%PDF-1.4 card");
    expect(file.headers.get("Content-Disposition")).toMatch(/^attachment; filename="Ace CSLB card/);
    expect(file.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await keysUnder(`orgs/${t.orgId}/sub-documents/${t.doc.id}/`)).toHaveLength(2);

    await call(`${t.path}/attachments/${added.id}`, { method: "DELETE", as: t.as });
    expect((await call<Listed>(`${t.path}/attachments`, { as: t.as })).items).toHaveLength(1);
    expect(await keysUnder(`orgs/${t.orgId}/sub-documents/${t.doc.id}/`)).toHaveLength(1);
  });

  it("keeps a sub's signed W-9 only when told it may keep the TIN on it", async () => {
    const w9 = await addRecord(t.orgId, t.as, {
      vendor: "Ace Drywall, Inc.",
      kind: "w9",
      effectiveOn: "2026-01-05",
    });
    const refused = await upload(w9.path, t.as, "W-9 signed.pdf", "%PDF w9");
    expect(refused.status).toBe(400);
    expect(await refused.text()).toMatch(/taxpayer identification number/);
    expect((await upload(w9.path, t.as, "W-9.pdf", "%PDF w9", { keepTaxId: "no" })).status).toBe(
      400,
    );
    expect(await keysUnder(`orgs/${t.orgId}/sub-documents/${w9.doc.id}/`)).toEqual([]);
    expect((await upload(w9.path, t.as, "W-9.pdf", "%PDF w9", { keepTaxId: "yes" })).status).toBe(
      201,
    );
    // The record itself still holds no number.
    const listed = await call<SubDocumentListDto>(`/api/orgs/${t.orgId}/sub-documents`, {
      as: t.as,
    });
    const row = listed.items.find((d) => d.id === w9.doc.id);
    expect(row?.number).toBeNull();
    expect(row?.files).toHaveLength(1);
    // A license needs no such answer, and a record with files cannot become a W-9 silently.
    await upload(t.path, t.as, "card.pdf", "c");
    const turned = await api(t.path, {
      method: "PATCH",
      as: t.as,
      json: { kind: "w9", number: null },
    });
    expect(turned.status).toBe(400);
    expect(await turned.text()).toMatch(/delete its files first/);
  });

  it("refuses page-like types and unknown categories; counts in the shared storage limit", async () => {
    expect((await upload(t.path, t.as, "card.html", "<script>")).status).toBe(400);
    expect((await upload(t.path, t.as, "card.pdf", "x", { category: "secret" })).status).toBe(400);
    await upload(t.path, t.as, "card.pdf", "12345");
    // The company's own documents report the same storage total.
    const own = await call<{ id: string }>(`/api/orgs/${t.orgId}/documents`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: {
        kind: "contractor_license",
        jurisdiction: "CA",
        number: "1",
        expiresOn: "2099-01-01",
      },
    });
    const ownList = await call<Listed>(`/api/orgs/${t.orgId}/documents/${own.id}/attachments`, {
      as: t.as,
    });
    expect(ownList.storage.usedBytes).toBe(5);
  });

  it("deleting the record deletes its files", async () => {
    await upload(t.path, t.as, "card.pdf", "c");
    await upload(t.path, t.as, "renewal.pdf", "r", { category: "other" });
    await call(t.path, { method: "DELETE", as: t.as });
    expect(await keysUnder(`orgs/${t.orgId}/`)).toEqual([]);
    expect((await api(`${t.path}/attachments`, { as: t.as })).status).toBe(404);
  });

  it("viewers list and download; adding and deleting need an editor", async () => {
    const { id } = (await (await upload(t.path, t.as, "card.pdf", "c")).json()) as { id: string };
    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await call<Listed>(`${t.path}/attachments`, { as: viewer.id })).items).toHaveLength(1);
    expect((await api(`${t.path}/attachments/${id}`, { as: viewer.id })).status).toBe(200);
    expect((await upload(t.path, viewer.id, "x.pdf", "x")).status).toBe(403);
    expect(
      (await api(`${t.path}/attachments/${id}`, { method: "DELETE", as: viewer.id })).status,
    ).toBe(403);
  });

  it("another company sees 404 for the files", async () => {
    const { id } = (await (await upload(t.path, t.as, "card.pdf", "c")).json()) as { id: string };
    const other = await company();
    const crossed = t.path.replace(t.orgId, other.orgId);
    for (const [path, init] of [
      [`${crossed}/attachments`, {}],
      [`${crossed}/attachments/${id}`, {}],
      [`${crossed}/attachments/${id}`, { method: "DELETE" }],
      // Their own record id with our file id.
      [`${other.path}/attachments/${id}`, {}],
    ] as const) {
      expect((await api(path, { ...init, as: other.as })).status).toBe(404);
    }
    expect((await upload(crossed, other.as, "x.pdf", "x")).status).toBe(404);
    expect(await keysUnder(`orgs/${t.orgId}/sub-documents/${t.doc.id}/`)).toHaveLength(1);
  });
});
