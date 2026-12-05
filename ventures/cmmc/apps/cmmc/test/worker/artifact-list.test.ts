// The artifact hash list (32 CFR 170.17(c)(4)): CSV and sha256sum downloads of the evidence files'
// stored hashes, readable by every role, never another organization's files.
import { ARTIFACT_CSV_HEADER } from "@shared/artifact-list";
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function upload(t: Tenant, name: string, contents: string, controlId?: string) {
  const fd = new FormData();
  fd.set("file", new File([contents], name, { type: "application/pdf" }));
  fd.set("noCui", "true");
  if (controlId) fd.set("controlId", controlId);
  const res = await api(path(t, "/evidence"), { method: "POST", as: t.userId, body: fd });
  expect(res.status, await res.clone().text()).toBe(201);
  return (await res.json()) as { id: string; sha256: string };
}

async function sha256(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("artifact hash list", () => {
  it("lists every evidence file with its SHA-256, as CSV and as a sha256sum file", async () => {
    const t = await setupTenant();
    const a = await upload(t, "mfa-settings.pdf", "MFA export", "IA.L2-3.5.3");
    await upload(t, "scope.pdf", "Scope diagram");
    expect(a.sha256).toBe(await sha256("MFA export"));

    const csvRes = await api(path(t, "/evidence/artifact-list.csv"), { as: t.userId });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    expect(csvRes.headers.get("cache-control")).toBe("private, no-store");
    const rows = (await csvRes.text()).trimEnd().split("\r\n");
    expect(rows[0]).toBe(ARTIFACT_CSV_HEADER.join(","));
    expect(rows).toHaveLength(3);
    const mfa = rows.find((r) => r.startsWith("mfa-settings.pdf,"));
    expect(mfa).toContain(`,${a.sha256},SHA-256,IA.L2-3.5.3,`);

    const sumRes = await api(path(t, "/evidence/artifact-list.sha256"), { as: t.userId });
    expect(sumRes.status).toBe(200);
    const sums = (await sumRes.text()).trimEnd().split("\n").sort();
    expect(sums).toEqual(
      [
        `${await sha256("MFA export")}  mfa-settings.pdf`,
        `${await sha256("Scope diagram")}  scope.pdf`,
      ].sort(),
    );
  });

  it("is readable by a viewer and on the free plan", async () => {
    const t = await setupTenant("owner", "Free Shop", null);
    await upload(t, "policy.pdf", "AC policy");
    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    const res = await api(path(t, "/evidence/artifact-list.csv"), { as: viewer.id });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("policy.pdf,");
  });

  it("never lists another organization's files", async () => {
    const t = await setupTenant();
    const other = await setupTenant("owner", "Other Shop");
    await upload(other, "secret-name.pdf", "theirs");
    const mine = await api(path(t, "/evidence/artifact-list.sha256"), { as: t.userId });
    expect(await mine.text()).toBe("");
    const outsider = await api(path(other, "/evidence/artifact-list.csv"), { as: t.userId });
    expect(outsider.status).toBe(404);
  });

  describe("kept artifacts (hash recorded, file left on the shop's systems)", () => {
    const kept = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
      api(path(t, "/evidence/kept"), { method: "POST", as, json: body });

    it("records name, size and hash only, and lists it beside the uploads", async () => {
      const t = await setupTenant();
      await upload(t, "policy.pdf", "AC policy", "AC.L2-3.1.1");
      const hash = await sha256("drawing with CUI");
      const res = await kept(t, {
        fileName: "C:\\eng\\drawing-1042.pdf",
        sizeBytes: 16,
        sha256: hash.toUpperCase(),
        controlId: "AC.L2-3.1.1",
        keptAt: "Engineering server",
      });
      expect(res.status, await res.clone().text()).toBe(201);
      const row = (await res.json()) as { id: string; fileName: string; sha256: string };
      expect(row.fileName).toBe("drawing-1042.pdf");
      expect(row.sha256).toBe(hash);

      const detail = (await (
        await api(path(t, "/controls/AC.L2-3.1.1"), { as: t.userId })
      ).json()) as { kept: { id: string }[]; evidence: unknown[] };
      expect(detail.kept.map((k) => k.id)).toEqual([row.id]);
      expect(detail.evidence).toHaveLength(1);

      const csv = await (
        await api(path(t, "/evidence/artifact-list.csv"), { as: t.userId })
      ).text();
      expect(csv).toContain(`drawing-1042.pdf,${hash},SHA-256,AC.L2-3.1.1,`);
      expect(csv).toContain("Kept on your systems: Engineering server");
      expect(csv).toContain("Uploaded to this workspace");
      const sums = await (
        await api(path(t, "/evidence/artifact-list.sha256"), { as: t.userId })
      ).text();
      expect(sums).toContain(`${hash}  drawing-1042.pdf\n`);
    });

    it("refuses a hash that is not SHA-256, a zero size and a viewer", async () => {
      const t = await setupTenant();
      expect(
        (await kept(t, { fileName: "a.pdf", sizeBytes: 5, sha256: "z".repeat(64) })).status,
      ).toBe(400);
      expect((await kept(t, { fileName: "a.pdf", sizeBytes: 5, sha256: "ab" })).status).toBe(400);
      expect(
        (await kept(t, { fileName: "a.pdf", sizeBytes: 0, sha256: "a".repeat(64) })).status,
      ).toBe(400);
      const viewer = await createTestUser();
      await addToOrg(t.orgId, viewer.id, "viewer");
      expect(
        (await kept(t, { fileName: "a.pdf", sizeBytes: 5, sha256: "a".repeat(64) }, viewer.id))
          .status,
      ).toBe(403);
    });

    it("needs the Level 2 plan for a Level 2 requirement, not for a Level 1 one", async () => {
      const t = await setupTenant("owner", "Free Shop", null);
      const body = { fileName: "a.pdf", sizeBytes: 5, sha256: "a".repeat(64) };
      expect((await kept(t, { ...body, controlId: "AC.L2-3.1.1" })).status).toBe(402);
      expect((await kept(t, { ...body, controlId: "AC.L1-b.1.i" })).status).toBe(201);
    });

    it("is removed only inside its own organization", async () => {
      const t = await setupTenant();
      const other = await setupTenant("owner", "Other Shop");
      const res = await kept(other, {
        fileName: "theirs.pdf",
        sizeBytes: 5,
        sha256: "a".repeat(64),
      });
      const { id } = (await res.json()) as { id: string };
      const cross = await api(`/api/orgs/${t.orgId}/evidence/kept/${id}`, {
        method: "DELETE",
        as: t.userId,
      });
      expect(cross.status).toBe(404);
      const mine = await api(path(other, `/evidence/kept/${id}`), {
        method: "DELETE",
        as: other.userId,
      });
      expect(mine.status).toBe(200);
      expect(
        await (
          await api(path(other, "/evidence/artifact-list.sha256"), { as: other.userId })
        ).text(),
      ).toBe("");
    });
  });
});
