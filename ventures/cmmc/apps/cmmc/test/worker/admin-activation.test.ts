// The owner's metrics on onboarding: the getting-started checklist counted across organizations
// (`activation`) and the sample workspace counted across accounts (`sampleWorkspace`). Both are
// counted from rows, never tenant text; sample organizations stay out of the funnel; and the record
// of who opened the sample outlives the sample itself.
import type { ActivationCohort, ProductAdminMetrics } from "@admin-metrics";
import { CONTROLS } from "@shared/controls";
import {
  affirmation,
  asset,
  controlRecord,
  evidence,
  member,
  orgProfile,
  sampleOpening,
} from "@worker/db/schema";
import { newId } from "@worker/lib/ids";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { acceptLegalDocs, api, createTestUser, setupTenant, testDb } from "./helpers";

const bearer = { Authorization: "Bearer test-admin-service-token-0123456789abcdef" };

async function metrics(): Promise<ProductAdminMetrics> {
  const res = await api("/api/admin/metrics", { headers: bearer });
  const text = await res.text();
  expect(res.status, text).toBe(200);
  return JSON.parse(text) as ProductAdminMetrics;
}

const all = (m: ProductAdminMetrics): ActivationCohort => {
  const c = m.activation?.cohorts.find((x) => x.key === "all");
  if (!c) throw new Error("no activation cohort");
  return c;
};
const step = (c: ActivationCohort, key: string) => {
  const s = c.steps.find((x) => x.key === key);
  if (!s) throw new Error(`no step ${key}`);
  return s;
};

async function fillProfile(orgId: string, level: 1 | 2) {
  await testDb()
    .update(orgProfile)
    .set({
      targetLevel: level,
      legalName: "Acme Machining LLC",
      systemName: "Shop network",
      systemDescription: "Office PCs and the CNC cell",
    })
    .where(eq(orgProfile.orgId, orgId));
}

async function assessAll(orgId: string, level: 1 | 2) {
  const rows = CONTROLS[level].map((c) => ({
    id: newId("ctl"),
    orgId,
    controlId: c.id,
    status: "implemented" as const,
  }));
  for (let i = 0; i < rows.length; i += 10) {
    await testDb()
      .insert(controlRecord)
      .values(rows.slice(i, i + 10));
  }
}

async function addEvidence(orgId: string) {
  const id = newId("evd");
  await testDb()
    .insert(evidence)
    .values({
      id,
      orgId,
      title: "Visitor log",
      fileName: "log.pdf",
      contentType: "application/pdf",
      sizeBytes: 10,
      sha256: "0".repeat(64),
      r2Key: `orgs/${orgId}/evidence/${id}`,
    });
}

async function affirm(orgId: string, level: 1 | 2) {
  await testDb()
    .insert(affirmation)
    .values({
      id: newId("aff"),
      orgId,
      level,
      kind: "annual",
      cmmcStatus: "final",
      cmmcStatusDate: "2026-11-01",
      affirmedOn: "2026-11-02",
      officialName: "Pat Doe",
      officialTitle: "Owner",
      officialContact: "pat@example.test",
    });
}

async function openSample(userId: string) {
  const r = await api("/api/me/sample-workspace", { method: "POST", as: userId, json: {} });
  expect(r.status, await r.clone().text()).toBe(201);
  return ((await r.json()) as { orgId: string }).orgId;
}

describe("activation funnel in GET /api/admin/metrics", () => {
  it("counts each organization by its own checklist's rules, sample workspaces left out", async () => {
    const before = all(await metrics());

    // Free plan, nothing done beyond the legal name: stalls on the profile.
    await setupTenant("owner", "Stalled Profile Inc", null);
    // Free plan (so the Level 1 list even though the profile says Level 2), profile filled and all 15
    // Level 1 requirements assessed, no evidence: stalls on evidence.
    const b = await setupTenant("owner", "Stalled Evidence Inc", null);
    await fillProfile(b.orgId, 2);
    await assessAll(b.orgId, 1);
    // Level 2 on a multi-seat plan, every required step done; no colleague (optional).
    const c = await setupTenant("owner", "Complete Inc", "comp");
    await fillProfile(c.orgId, 2);
    await assessAll(c.orgId, 2);
    await addEvidence(c.orgId);
    await testDb()
      .insert(asset)
      .values({ id: newId("ast"), orgId: c.orgId, name: "Mill PC", category: "cui" });
    await affirm(c.orgId, 2);
    // A sample workspace (filled-in profile) is not a company.
    const viewer = await createTestUser("Viewer");
    await acceptLegalDocs(viewer.id);
    await openSample(viewer.id);

    const after = all(await metrics());
    expect(after.orgs - before.orgs).toBe(3);
    expect(after.complete - before.complete).toBe(1);
    const d = (key: string, f: "reached" | "stalledHere") =>
      (step(after, key)[f] ?? 0) - (step(before, key)[f] ?? 0);
    expect(d("profile", "stalledHere")).toBe(1);
    expect(d("profile", "reached")).toBe(2);
    expect(d("assess", "reached")).toBe(2);
    expect(d("assess", "stalledHere")).toBe(0);
    expect(d("evidence", "stalledHere")).toBe(1);
    expect(d("evidence", "reached")).toBe(1);
    expect(d("assets", "reached")).toBe(1);
    expect(step(after, "assets").stalledHere).toBeNull();
    expect(d("team", "reached")).toBe(0);
    expect(d("affirm", "reached")).toBe(1);

    // The org's own checklist agrees with where the funnel put it.
    const own = (await (
      await api(`/api/orgs/${b.orgId}/getting-started`, { as: b.userId })
    ).json()) as { level: number; steps: { key: string; done: boolean }[] };
    expect(own.level).toBe(1);
    expect(own.steps.find((s) => !s.done)?.key).toBe("evidence");
  });

  it("an affirmation at the other level does not count, and the body carries no tenant text", async () => {
    const before = all(await metrics());
    const t = await setupTenant("owner", "Secret Shop Name 7731", null);
    await fillProfile(t.orgId, 1);
    await assessAll(t.orgId, 1);
    await addEvidence(t.orgId);
    await affirm(t.orgId, 2); // Level 2 affirmation on a Level 1 checklist
    const m = await metrics();
    const after = all(m);
    expect(after.complete - before.complete).toBe(0);
    expect(
      (step(after, "affirm").stalledHere ?? 0) - (step(before, "affirm").stalledHere ?? 0),
    ).toBe(1);
    const body = JSON.stringify(m);
    for (const text of ["Secret Shop Name 7731", "Office PCs and the CNC cell", "Pat Doe"]) {
      expect(body).not.toContain(text);
    }
  });
});

describe("sample workspace counts in GET /api/admin/metrics", () => {
  it("counts accounts by when they opened the sample, and keeps the opening after removal", async () => {
    const before = (await metrics()).sampleWorkspace;
    if (!before) throw new Error("no sampleWorkspace");

    // 1. Opens the sample, removes it, then creates a real organization.
    const u1 = await createTestUser("Looker then buyer");
    await acceptLegalDocs(u1.id);
    const s1 = await openSample(u1.id);
    const del = await api(`/api/orgs/${s1}`, { method: "DELETE", as: u1.id });
    expect(del.status).toBe(200);
    const real = await setupTenant("owner", "Real Shop", null);
    await testDb()
      .insert(member)
      .values({
        id: newId("mem"),
        organizationId: real.orgId,
        userId: u1.id,
        role: "owner",
        createdAt: new Date(Date.now() + 60_000),
      });
    // Reopening keeps the first opening time.
    const first = await testDb()
      .select()
      .from(sampleOpening)
      .where(eq(sampleOpening.userId, u1.id))
      .get();
    await openSample(u1.id);
    const again = await testDb()
      .select()
      .from(sampleOpening)
      .where(eq(sampleOpening.userId, u1.id))
      .get();
    expect(again?.openedAt.getTime()).toBe(first?.openedAt.getTime());

    // 2. Opens the sample and has no real organization.
    const u2 = await createTestUser("Just looking");
    await acceptLegalDocs(u2.id);
    await openSample(u2.id);

    // 3. Already in a real organization, opens the sample afterwards.
    const t3 = await setupTenant("owner", "Existing Shop", null);
    await acceptLegalDocs(t3.userId);
    await openSample(t3.userId);

    const after = (await metrics()).sampleWorkspace;
    if (!after) throw new Error("no sampleWorkspace");
    expect(after.opened - before.opened).toBe(3);
    expect(after.openedInWindow - before.openedInWindow).toBe(3);
    expect(after.ownOrgAfter - before.ownOrgAfter).toBe(1);
    expect(after.noOwnOrg - before.noOwnOrg).toBe(1);
    expect(after.ownOrgBefore - before.ownOrgBefore).toBe(1);
    // u1's reopened sample, u2's and t3's.
    expect(after.stillOpen - before.stillOpen).toBe(3);
    // `real`'s first owner never opened a sample.
    expect(after.ownOrgWithoutSample - before.ownOrgWithoutSample).toBe(1);
  });
});
