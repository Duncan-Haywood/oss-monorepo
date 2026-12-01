// The evidence coverage check on GET /score: requirements marked implemented with no file or kept
// artifact, counted per organization, never another organization's files.
import { describe, expect, it } from "vitest";
import { api, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function upload(t: Tenant, controlId: string) {
  const fd = new FormData();
  fd.set("file", new File(["evidence"], "evidence.pdf", { type: "application/pdf" }));
  fd.set("noCui", "true");
  fd.set("controlId", controlId);
  const res = await api(path(t, "/evidence"), { method: "POST", as: t.userId, body: fd });
  expect(res.status, await res.clone().text()).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

const implement = async (t: Tenant, id: string) => {
  const res = await api(path(t, `/controls/${id}`), {
    method: "PATCH",
    as: t.userId,
    json: { status: "implemented" },
  });
  expect(res.status, await res.clone().text()).toBe(200);
};

type Coverage = {
  implemented: number;
  withEvidence: number;
  withoutEvidence: { id: string }[];
  percentWithEvidence: number | null;
};
const coverage = async (t: Tenant, level: 1 | 2) =>
  (
    (await (await api(path(t, `/score?level=${level}`), { as: t.userId })).json()) as {
      evidenceCoverage: Coverage;
    }
  ).evidenceCoverage;

describe("evidence coverage on the score", () => {
  it("lists implemented requirements with no upload or kept artifact", async () => {
    const t = await setupTenant();
    for (const id of ["AC.L2-3.1.1", "AC.L2-3.1.2", "IA.L2-3.5.3"]) await implement(t, id);
    await upload(t, "AC.L2-3.1.1");
    const kept = await api(path(t, "/evidence/kept"), {
      method: "POST",
      as: t.userId,
      json: {
        fileName: "mfa.pdf",
        sizeBytes: 10,
        sha256: "a".repeat(64),
        controlId: "IA.L2-3.5.3",
        keptAt: "File server",
      },
    });
    expect(kept.status, await kept.clone().text()).toBe(201);

    const c = await coverage(t, 2);
    expect(c.implemented).toBe(3);
    expect(c.withEvidence).toBe(2);
    expect(c.withoutEvidence.map((m) => m.id)).toEqual(["AC.L2-3.1.2"]);
    expect(c.percentWithEvidence).toBe(67);
    const l1 = await coverage(t, 1);
    expect(l1.implemented).toBe(0);
  });

  it("counts a file linked from another requirement", async () => {
    const t = await setupTenant();
    for (const id of ["AC.L2-3.1.1", "AC.L2-3.1.2"]) await implement(t, id);
    const fileId = await upload(t, "AC.L2-3.1.1");
    expect((await coverage(t, 2)).withoutEvidence.map((m) => m.id)).toEqual(["AC.L2-3.1.2"]);
    const link = await api(path(t, "/controls/AC.L2-3.1.2/evidence-links"), {
      method: "POST",
      as: t.userId,
      json: { evidenceId: fileId },
    });
    expect(link.status, await link.clone().text()).toBeLessThan(300);
    const c = await coverage(t, 2);
    expect(c.withoutEvidence).toEqual([]);
    expect(c.withEvidence).toBe(2);
  });

  it("counts a provider's CRM file for the requirements it gives wholly to the provider", async () => {
    const t = await setupTenant();
    for (const id of ["SC.L2-3.13.11", "AC.L2-3.1.1", "AC.L2-3.1.2"]) await implement(t, id);
    const crmId = await upload(t, "AC.L2-3.1.2");
    const controls = [
      { controlId: "SC.L2-3.13.11", responsibility: "provider" },
      { controlId: "AC.L2-3.1.1", responsibility: "shared" },
    ];
    const body = { name: "Cloud email", data: "cui", isCsp: true, controls };
    // No CRM file linked yet: the provider's marks alone are not evidence.
    const created = await api(path(t, "/service-providers"), {
      method: "POST",
      as: t.userId,
      json: body,
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const providerId = ((await created.json()) as { id: string }).id;
    expect((await coverage(t, 2)).withoutEvidence.map((m) => m.id)).toEqual([
      "AC.L2-3.1.1",
      "SC.L2-3.13.11",
    ]);

    const linked = await api(path(t, `/service-providers/${providerId}`), {
      method: "PATCH",
      as: t.userId,
      json: { crmEvidenceId: crmId },
    });
    expect(linked.status, await linked.clone().text()).toBe(200);
    // The shared requirement still needs the shop's own file.
    const c = await coverage(t, 2);
    expect(c.withoutEvidence.map((m) => m.id)).toEqual(["AC.L2-3.1.1"]);
    expect(c.withEvidence).toBe(2);

    // Deleting the file unlinks it from the provider, and the requirement is uncovered again.
    const del = await api(path(t, `/evidence/${crmId}`), { method: "DELETE", as: t.userId });
    expect(del.status, await del.clone().text()).toBeLessThan(300);
    expect((await coverage(t, 2)).withoutEvidence.map((m) => m.id)).toEqual([
      "AC.L2-3.1.1",
      "AC.L2-3.1.2",
      "SC.L2-3.13.11",
    ]);
  });

  it("never counts another organization's files", async () => {
    const t = await setupTenant();
    const other = await setupTenant("owner", "Other Shop");
    await implement(t, "AC.L2-3.1.1");
    await upload(other, "AC.L2-3.1.1");
    const c = await coverage(t, 2);
    expect(c.withoutEvidence.map((m) => m.id)).toEqual(["AC.L2-3.1.1"]);
  });
});
