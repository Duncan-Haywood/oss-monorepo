// Miller Act notices sent, files (services/payapps/miller-notice-files.ts) through the HTTP API on a
// local D1 and R2: each recorded notice keeps its receipts and proof of delivery, counted on the log,
// against the shared storage limit and in the job history; deleting the record deletes its objects;
// the plan and role gates; tenant isolation.
import { env } from "cloudflare:workers";
import type {
  JobEventDto,
  MillerNoticeDto,
  MillerNoticeSendDto,
  ProjectDto,
} from "@shared/api/types";
import { beforeEach, describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

interface Listed {
  items: { id: string; fileName: string; category: string; sizeBytes: number }[];
  storage: { usedBytes: number; limitBytes: number };
}

const files = (env as unknown as { FILES: R2Bucket }).FILES;
const keysUnder = async (prefix: string) =>
  (await files.list({ prefix })).objects.map((o) => o.key);

const NOTICE = "Miller Act 90-day notice to the prime contractor";

async function federalJob() {
  const { orgId, userId: as } = await setupTenant("owner");
  await grantPlan(orgId, "crew", "active");
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Hangar 3 lighting",
      gcName: "Bayside Mechanical Inc.",
      originalContractSumCents: 2_000_000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${p.id}`;
  await call(base, {
    method: "PATCH",
    as,
    json: {
      lienState: "VA",
      publicOwner: "federal",
      millerTier: "second",
      lastFurnishedOn: "2026-10-01",
    },
  });
  const send = await call<MillerNoticeSendDto>(`${base}/notices/miller/sends`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      recipientNameAddress: "Granite Federal Builders Inc.\n400 Commerce St, Norfolk VA 23510",
      method: "certified-mail",
      sentOn: "2026-11-02",
      tracking: "9407 1111 2222",
    },
  });
  expect(send.fileCount).toBe(0);
  return {
    orgId,
    as,
    base,
    projectId: p.id,
    send,
    path: `${base}/notices/miller/sends/${send.id}`,
  };
}

function upload(path: string, as: string, name: string, body: string, category?: string) {
  const form = new FormData();
  form.set("file", new File([body], name));
  if (category) form.set("category", category);
  return api(`${path}/attachments`, { method: "POST", as, body: form });
}

const history = (base: string, as: string) =>
  call<{ items: JobEventDto[] }>(`${base}/history`, { as }).then((r) => r.items);
const overview = (base: string, as: string) =>
  call<MillerNoticeDto>(`${base}/notices/miller`, { as });

describe("Miller Act notices sent: receipts and proof of delivery", () => {
  let t: Awaited<ReturnType<typeof federalJob>>;
  beforeEach(async () => {
    t = await federalJob();
  });

  it("keeps a receipt with the record: listed, counted, downloaded, in the history", async () => {
    const res = await upload(t.path, t.as, "PS Form 3800 receipt.jpg", "jpeg-bytes", "backup");
    expect(res.status).toBe(201);
    const added = (await res.json()) as { id: string; contentType: string };
    expect(added.contentType).toBe("image/jpeg");
    await upload(t.path, t.as, "Green card.pdf", "%PDF-1.4", "photo");

    const list = await call<Listed>(`${t.path}/attachments`, { as: t.as });
    expect(list.items.map((f) => [f.fileName, f.category])).toEqual(
      expect.arrayContaining([
        ["PS Form 3800 receipt.jpg", "backup"],
        ["Green card.pdf", "photo"],
      ]),
    );
    expect((await overview(t.base, t.as)).sends[0]?.fileCount).toBe(2);

    // Entering the delivery date keeps the count on the record it returns.
    const patched = await call<MillerNoticeSendDto>(t.path, {
      method: "PATCH",
      as: t.as,
      json: { deliveredOn: "2026-11-05" },
    });
    expect(patched.fileCount).toBe(2);

    const file = await api(`${t.path}/attachments/${added.id}`, { as: t.as });
    expect(file.status).toBe(200);
    expect(file.headers.get("Content-Disposition")).toMatch(/^attachment; filename="PS Form 3800/);
    expect(file.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(
      await keysUnder(`orgs/${t.orgId}/projects/${t.projectId}/miller-notices/${t.send.id}/`),
    ).toHaveLength(2);

    await call(`${t.path}/attachments/${added.id}`, { method: "DELETE", as: t.as });
    const texts = (await history(t.base, t.as)).map((e) => e.text);
    expect(texts.slice(0, 3)).toEqual([
      `${NOTICE} sent 2026-11-02: file removed, PS Form 3800 receipt.jpg`,
      `${NOTICE}: delivery date set to 2026-11-05`,
      `${NOTICE} sent 2026-11-02: file attached, Green card.pdf`,
    ]);
    expect((await overview(t.base, t.as)).sends[0]?.fileCount).toBe(1);
  });

  it("refuses page-like types and bad categories, and counts in the one storage limit", async () => {
    expect((await upload(t.path, t.as, "receipt.html", "<script>")).status).toBe(400);
    expect((await upload(t.path, t.as, "receipt.pdf", "x", "secret")).status).toBe(400);
    expect((await upload(t.path, t.as, "receipt.pdf", "12345")).status).toBe(201);
    // A California notice's file list reads the same company-wide total.
    const p = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: {
        name: "Valley Clinic TI",
        gcName: "Sierra Builders Inc.",
        originalContractSumCents: 100,
      },
    });
    const ca = await call<{ id: string }>(
      `/api/orgs/${t.orgId}/projects/${p.id}/notices/ca/sends`,
      {
        method: "POST",
        as: t.as,
        expect: 201,
        json: {
          recipient: "owner",
          recipientNameAddress: "Valley Medical Partners LLC\n2100 Tulare St, Fresno CA 93721",
          method: "certified-mail",
          givenOn: "2026-11-10",
          place: "Fresno, California",
        },
      },
    );
    const caList = await call<Listed>(
      `/api/orgs/${t.orgId}/projects/${p.id}/notices/ca/sends/${ca.id}/attachments`,
      { as: t.as },
    );
    expect(caList.storage.usedBytes).toBe(5);
  });

  it("deleting the record deletes its files", async () => {
    await upload(t.path, t.as, "receipt.pdf", "r");
    await upload(t.path, t.as, "proof of service.pdf", "s", "signed");
    await call(t.path, { method: "DELETE", as: t.as });
    expect(await keysUnder(`orgs/${t.orgId}/`)).toEqual([]);
    expect((await overview(t.base, t.as)).sends).toEqual([]);
    expect((await api(`${t.path}/attachments`, { as: t.as })).status).toBe(404);
  });

  it("deleting the job deletes the files", async () => {
    await upload(t.path, t.as, "receipt.pdf", "r");
    await call(t.base, { method: "DELETE", as: t.as });
    expect(await keysUnder(`orgs/${t.orgId}/`)).toEqual([]);
  });

  it("viewers list and download; adding needs an editor and the Crew plan", async () => {
    const { id } = (await (await upload(t.path, t.as, "receipt.pdf", "r")).json()) as {
      id: string;
    };
    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await call<Listed>(`${t.path}/attachments`, { as: viewer.id })).items).toHaveLength(1);
    expect((await api(`${t.path}/attachments/${id}`, { as: viewer.id })).status).toBe(200);
    expect((await upload(t.path, viewer.id, "x.pdf", "x")).status).toBe(403);
    expect(
      (await api(`${t.path}/attachments/${id}`, { method: "DELETE", as: viewer.id })).status,
    ).toBe(403);

    await grantPlan(t.orgId, "free", "active");
    expect((await upload(t.path, t.as, "late.pdf", "x")).status).toBe(402);
    // A downgraded company still reads the proof it kept.
    expect((await api(`${t.path}/attachments/${id}`, { as: t.as })).status).toBe(200);
  });

  it("another company sees 404 for the record's files, by its own job too", async () => {
    const { id } = (await (await upload(t.path, t.as, "receipt.pdf", "r")).json()) as {
      id: string;
    };
    const other = await setupTenant("owner");
    await grantPlan(other.orgId, "crew", "active");
    const crossed = t.path.replace(t.orgId, other.orgId);
    for (const [path, init] of [
      [`${crossed}/attachments`, {}],
      [`${crossed}/attachments/${id}`, {}],
      [`${crossed}/attachments/${id}`, { method: "DELETE" }],
    ] as const) {
      expect((await api(path, { ...init, as: other.userId })).status).toBe(404);
    }
    expect((await upload(crossed, other.userId, "x.pdf", "x")).status).toBe(404);
    const theirs = await call<ProjectDto>(`/api/orgs/${other.orgId}/projects`, {
      method: "POST",
      as: other.userId,
      expect: 201,
      json: { name: "X", gcName: "Y", originalContractSumCents: 100 },
    });
    const viaTheirs = `/api/orgs/${other.orgId}/projects/${theirs.id}/notices/miller/sends/${t.send.id}`;
    expect((await api(`${viaTheirs}/attachments/${id}`, { as: other.userId })).status).toBe(404);
    expect((await upload(viaTheirs, other.userId, "x.pdf", "x")).status).toBe(404);
    expect(await keysUnder(`orgs/${other.orgId}/`)).toEqual([]);
  });
});
