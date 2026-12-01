// Evidence per assessment objective: a file on a requirement can be tagged to some of its
// SP 800-171A objectives ("3.1.1[a]"). Tags on an uploaded file live on the file, tags on a linked
// file live on the link, so one file can back 3.1.1[a] and 3.1.2[b] at once. Never across orgs.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

interface FileDto {
  id: string;
  controlId: string | null;
  objectiveIds?: string[] | null;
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

const tag = (t: Tenant, controlId: string, evidenceId: string, ids: string[], as = t.userId) =>
  api(path(t, `/controls/${controlId}/evidence/${evidenceId}/objectives`), {
    method: "PUT",
    as,
    json: { objectiveIds: ids },
  });

async function controlFiles(t: Tenant, controlId: string) {
  const res = await api(path(t, `/controls/${controlId}`), { as: t.userId });
  expect(res.status).toBe(200);
  return ((await res.json()) as { evidence: FileDto[] }).evidence;
}

describe("evidence tagged to assessment objectives", () => {
  it("tags an uploaded file, in library order, and clears back to the whole requirement", async () => {
    const t = await setupTenant();
    const f = await upload(t, "user-list.pdf", "AC.L2-3.1.1");
    expect((await controlFiles(t, "AC.L2-3.1.1"))[0]?.objectiveIds ?? null).toBeNull();

    const res = await tag(t, "AC.L2-3.1.1", f.id, ["3.1.1[d]", "3.1.1[a]", "3.1.1[d]"]);
    expect(res.status, await res.clone().text()).toBe(200);
    expect(((await res.json()) as { objectiveIds: string[] }).objectiveIds).toEqual([
      "3.1.1[a]",
      "3.1.1[d]",
    ]);
    expect((await controlFiles(t, "AC.L2-3.1.1"))[0]?.objectiveIds).toEqual([
      "3.1.1[a]",
      "3.1.1[d]",
    ]);

    expect((await tag(t, "AC.L2-3.1.1", f.id, [])).status).toBe(200);
    expect((await controlFiles(t, "AC.L2-3.1.1"))[0]?.objectiveIds ?? null).toBeNull();
  });

  it("keeps a linked file's tags on the link, apart from its own", async () => {
    const t = await setupTenant();
    const f = await upload(t, "ac-policy.pdf", "AC.L2-3.1.1");
    const linked = await api(path(t, "/controls/AC.L2-3.1.2/evidence-links"), {
      method: "POST",
      as: t.userId,
      json: { evidenceId: f.id },
    });
    expect(linked.status).toBe(201);

    expect((await tag(t, "AC.L2-3.1.1", f.id, ["3.1.1[a]"])).status).toBe(200);
    expect((await tag(t, "AC.L2-3.1.2", f.id, ["3.1.2[b]"])).status).toBe(200);
    expect((await controlFiles(t, "AC.L2-3.1.1"))[0]?.objectiveIds).toEqual(["3.1.1[a]"]);
    const onLink = (await controlFiles(t, "AC.L2-3.1.2"))[0];
    expect(onLink?.linkId).toMatch(/^cln_/);
    expect(onLink?.objectiveIds).toEqual(["3.1.2[b]"]);
  });

  it("refuses another requirement's objectives and a file not on the requirement", async () => {
    const t = await setupTenant();
    const f = await upload(t, "roster.pdf", "AT.L2-3.2.1");
    expect((await tag(t, "AT.L2-3.2.1", f.id, ["3.2.2[a]"])).status).toBe(400);
    expect((await tag(t, "AT.L2-3.2.1", f.id, ["nonsense"])).status).toBe(400);
    // Not uploaded to or linked to 3.2.2: tag it there only after linking.
    expect((await tag(t, "AT.L2-3.2.2", f.id, ["3.2.2[a]"])).status).toBe(404);
    expect((await tag(t, "XX.L2-9.9.9", f.id, [])).status).toBe(404);
    expect((await controlFiles(t, "AT.L2-3.2.1"))[0]?.objectiveIds ?? null).toBeNull();
  });

  it("needs an editor, the Level 2 plan for Level 2, and never reaches another org", async () => {
    const free = await setupTenant("owner", "Free Shop", null);
    const l1 = await upload(free, "policy.pdf", "AC.L1-b.1.i");
    const l1Objective = (
      (await (await api(path(free, "/controls/AC.L1-b.1.i"), { as: free.userId })).json()) as {
        objectives: { id: string }[];
      }
    ).objectives[0]?.id as string;
    expect((await tag(free, "AC.L1-b.1.i", l1.id, [l1Objective])).status).toBe(200);

    const viewer = await createTestUser();
    await addToOrg(free.orgId, viewer.id, "viewer");
    expect((await tag(free, "AC.L1-b.1.i", l1.id, [], viewer.id)).status).toBe(403);

    const t = await setupTenant();
    const theirs = await upload(t, "theirs.pdf", "AC.L2-3.1.1");
    expect((await tag(free, "AC.L2-3.1.1", theirs.id, ["3.1.1[a]"])).status).toBe(402);
    const other = await setupTenant("owner", "Other Shop");
    expect((await tag(other, "AC.L2-3.1.1", theirs.id, ["3.1.1[a]"])).status).toBe(404);
    expect((await controlFiles(t, "AC.L2-3.1.1"))[0]?.objectiveIds ?? null).toBeNull();
  });
});
