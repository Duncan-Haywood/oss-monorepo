// One evidence file, several requirements (control_evidence_link): a policy uploaded to 3.1.1
// linked to 3.1.2 shows on both pages, counts on both in the SSP and names both on the artifact
// hash list. Unlinking keeps the file; deleting the file removes its links. Never across orgs.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

interface FileDto {
  id: string;
  controlId: string | null;
  title: string;
  linkId?: string | null;
}

async function upload(t: Tenant, name: string, controlId?: string) {
  const fd = new FormData();
  fd.set("file", new File([`contents of ${name}`], name, { type: "application/pdf" }));
  fd.set("noCui", "true");
  if (controlId) fd.set("controlId", controlId);
  const res = await api(path(t, "/evidence"), { method: "POST", as: t.userId, body: fd });
  expect(res.status, await res.clone().text()).toBe(201);
  return (await res.json()) as FileDto;
}

const link = (t: Tenant, controlId: string, evidenceId: string, as = t.userId) =>
  api(path(t, `/controls/${controlId}/evidence-links`), {
    method: "POST",
    as,
    json: { evidenceId },
  });

async function controlFiles(t: Tenant, controlId: string) {
  const res = await api(path(t, `/controls/${controlId}`), { as: t.userId });
  expect(res.status).toBe(200);
  return ((await res.json()) as { evidence: FileDto[] }).evidence;
}

async function sspCount(t: Tenant, controlId: string) {
  const res = await api(path(t, "/ssp?level=2"), { as: t.userId });
  const { markdown } = (await res.json()) as { markdown: string };
  const section = markdown.split(`#### ${controlId} `)[1] ?? "";
  return Number(/Evidence files on record: (\d+)/.exec(section)?.[1]);
}

describe("evidence linked to several requirements", () => {
  it("shows a linked file on both requirements, in the SSP counts and on the hash list", async () => {
    const t = await setupTenant();
    const policy = await upload(t, "ac-policy.pdf", "AC.L2-3.1.1");

    const res = await link(t, "AC.L2-3.1.2", policy.id);
    expect(res.status, await res.clone().text()).toBe(201);
    // Linking twice is a no-op, not a second row.
    expect((await link(t, "AC.L2-3.1.2", policy.id)).status).toBe(201);

    const own = await controlFiles(t, "AC.L2-3.1.1");
    expect(own.map((f) => [f.id, f.linkId])).toEqual([[policy.id, null]]);
    const linked = await controlFiles(t, "AC.L2-3.1.2");
    expect(linked).toHaveLength(1);
    expect(linked[0]?.id).toBe(policy.id);
    expect(linked[0]?.controlId).toBe("AC.L2-3.1.1");
    expect(linked[0]?.linkId).toMatch(/^cln_/);

    expect(await sspCount(t, "AC.L2-3.1.1")).toBe(1);
    expect(await sspCount(t, "AC.L2-3.1.2")).toBe(1);
    expect(await sspCount(t, "AC.L2-3.1.3")).toBe(0);

    const csv = await (await api(path(t, "/evidence/artifact-list.csv"), { as: t.userId })).text();
    expect(csv).toContain(",SHA-256,AC.L2-3.1.1; AC.L2-3.1.2,");
  });

  it("treats a link to the requirement the file was uploaded to as a no-op", async () => {
    const t = await setupTenant();
    const f = await upload(t, "mfa.pdf", "IA.L2-3.5.3");
    const res = await link(t, "IA.L2-3.5.3", f.id);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { linked: boolean }).linked).toBe(false);
    expect(await controlFiles(t, "IA.L2-3.5.3")).toHaveLength(1);
    expect(await sspCount(t, "IA.L2-3.5.3")).toBe(1);
  });

  it("unlinking keeps the file; deleting the file removes every link", async () => {
    const t = await setupTenant();
    const a = await upload(t, "roster.pdf", "AT.L2-3.2.1");
    const b = await upload(t, "scope.pdf");
    await link(t, "AT.L2-3.2.2", a.id);
    await link(t, "AT.L2-3.2.2", b.id);
    const linked = await controlFiles(t, "AT.L2-3.2.2");
    expect(linked).toHaveLength(2);

    const linkA = linked.find((f) => f.id === a.id)?.linkId as string;
    const un = await api(path(t, `/evidence-links/${linkA}`), { method: "DELETE", as: t.userId });
    expect(un.status).toBe(200);
    expect((await controlFiles(t, "AT.L2-3.2.2")).map((f) => f.id)).toEqual([b.id]);
    expect((await controlFiles(t, "AT.L2-3.2.1")).map((f) => f.id)).toEqual([a.id]);
    const again = await api(path(t, `/evidence-links/${linkA}`), {
      method: "DELETE",
      as: t.userId,
    });
    expect(again.status).toBe(404);

    const del = await api(path(t, `/evidence/${b.id}`), { method: "DELETE", as: t.userId });
    expect(del.status).toBe(200);
    expect(await controlFiles(t, "AT.L2-3.2.2")).toEqual([]);
  });

  it("needs the Level 2 plan for a Level 2 requirement, not for Level 1, and an editor", async () => {
    const t = await setupTenant("owner", "Free Shop", null);
    const f = await upload(t, "policy.pdf", "AC.L1-b.1.i");
    expect((await link(t, "AC.L2-3.1.2", f.id)).status).toBe(402);
    expect((await link(t, "AC.L1-b.1.ii", f.id)).status).toBe(201);

    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await link(t, "AC.L1-b.1.iii", f.id, viewer.id)).status).toBe(403);
  });

  it("refuses an unknown requirement and another organization's file or link", async () => {
    const t = await setupTenant();
    const other = await setupTenant("owner", "Other Shop");
    const theirs = await upload(other, "theirs.pdf", "AC.L2-3.1.1");
    expect((await link(t, "AC.L2-3.1.2", theirs.id)).status).toBe(404);
    expect((await link(t, "XX.L2-9.9.9", theirs.id)).status).toBe(404);

    await link(other, "AC.L2-3.1.2", theirs.id);
    const theirLink = (await controlFiles(other, "AC.L2-3.1.2"))[0]?.linkId as string;
    const res = await api(path(t, `/evidence-links/${theirLink}`), {
      method: "DELETE",
      as: t.userId,
    });
    expect(res.status).toBe(404);
    expect(await controlFiles(other, "AC.L2-3.1.2")).toHaveLength(1);
  });
});
