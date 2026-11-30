// The sample workspace: created once per account as its own Level 1 organization, filled in,
// marked as sample in the SSP, kept out of the operator's counts, refused a plan or colleagues,
// and removable (only the sample, only by its owner).
import { organization } from "@worker/db/schema";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { acceptLegalDocs, addToOrg, api, createTestUser, setupTenant, testDb } from "./helpers";

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

async function newSample() {
  const u = await createTestUser("Sample Viewer");
  await acceptLegalDocs(u.id);
  const { orgId } = await json<{ orgId: string }>(
    api("/api/me/sample-workspace", { method: "POST", as: u.id, json: {} }),
    201,
  );
  return { userId: u.id, orgId };
}

describe("POST /api/me/sample-workspace", () => {
  it("needs the legal documents accepted first", async () => {
    const u = await createTestUser();
    const r = await api("/api/me/sample-workspace", { method: "POST", as: u.id, json: {} });
    expect(r.status).toBe(403);
  });

  it("creates a filled-in Level 1 workspace, once per account", async () => {
    const s = await newSample();
    const me = await json<{ memberships: { id: string; sample: boolean; role: string }[] }>(
      api("/api/me", { as: s.userId }),
    );
    expect(me.memberships).toEqual([
      expect.objectContaining({ id: s.orgId, sample: true, role: "owner" }),
    ]);
    const info = await json<{ org: { sample: boolean }; profile: { targetLevel: number } }>(
      api(`/api/orgs/${s.orgId}`, { as: s.userId }),
    );
    expect(info.org.sample).toBe(true);
    expect(info.profile.targetLevel).toBe(1);

    const started = await json<{ steps: { key: string; done: boolean; detail?: string }[] }>(
      api(`/api/orgs/${s.orgId}/getting-started`, { as: s.userId }),
    );
    expect(started.steps.find((x) => x.key === "profile")?.done).toBe(true);
    expect(started.steps.find((x) => x.key === "assess")?.done).toBe(false);

    const ssp = await (await api(`/api/orgs/${s.orgId}/ssp?level=1`, { as: s.userId })).text();
    expect(ssp).toContain("SAMPLE DATA");
    expect(ssp).toContain("Each employee signs in to Microsoft 365");

    const again = await api("/api/me/sample-workspace", { method: "POST", as: s.userId, json: {} });
    expect(again.status).toBe(409);
  });

  it("is refused a plan and colleagues", async () => {
    const s = await newSample();
    const other = await createTestUser("Colleague");
    const add = await api(`/api/orgs/${s.orgId}/members`, {
      method: "POST",
      as: s.userId,
      json: { email: other.email, role: "viewer" },
    });
    expect(add.status).toBe(400);
    const checkout = await api(`/api/orgs/${s.orgId}/billing/checkout`, {
      method: "POST",
      as: s.userId,
      json: { plan: "level2" },
    });
    expect(checkout.status).toBe(400);
    expect(await checkout.text()).toContain("sample workspace");
  });
});

describe("the Level 2 sample", () => {
  it("shows the paid workspace's score, SSP and POA&M on the free plan, read only", async () => {
    const s = await newSample();
    const { orgId } = await json<{ orgId: string }>(
      api("/api/me/sample-workspace", { method: "POST", as: s.userId, json: { level: 2 } }),
      201,
    );
    const me = await json<{ memberships: { id: string; sampleLevel: number | null }[] }>(
      api("/api/me", { as: s.userId }),
    );
    expect(me.memberships.find((m) => m.id === orgId)?.sampleLevel).toBe(2);
    expect(me.memberships.find((m) => m.id === s.orgId)?.sampleLevel).toBe(1);

    const info = await json<{
      org: { sample: boolean };
      profile: { targetLevel: number };
      plan: { level2: boolean };
    }>(api(`/api/orgs/${orgId}`, { as: s.userId }));
    expect(info.org.sample).toBe(true);
    expect(info.profile.targetLevel).toBe(2);
    expect(info.plan.level2).toBe(false);

    const score = await json<{
      level2: { score: number };
      conditional: { meetsPoamRules: boolean; blockers: { nistId: string }[] };
    }>(api(`/api/orgs/${orgId}/score?level=2`, { as: s.userId }));
    expect(score.level2.score).toBe(98);
    expect(score.conditional.meetsPoamRules).toBe(false);
    expect(score.conditional.blockers.map((b) => b.nistId)).toEqual(["3.11.2"]);

    const ssp = await json<{ markdown: string }>(
      api(`/api/orgs/${orgId}/ssp?level=2`, { as: s.userId }),
    );
    expect(ssp.markdown).toContain("SAMPLE DATA");
    expect(ssp.markdown).toContain("Application control allows only the software");

    const poam = await json<{
      items: { controlId: string; eligible: boolean; overdue: boolean }[];
    }>(api(`/api/orgs/${orgId}/poam`, { as: s.userId }));
    expect(poam.items).toHaveLength(6);
    expect(poam.items.filter((i) => !i.eligible).map((i) => i.controlId)).toEqual(["RA.L2-3.11.2"]);
    expect(poam.items.some((i) => i.overdue)).toBe(false);

    // Recording Level 2 still needs the Level 2 plan: the sample does not unlock it.
    const put = await api(`/api/orgs/${orgId}/controls/AC.L2-3.1.10`, {
      method: "PATCH",
      as: s.userId,
      json: { status: "implemented" },
    });
    expect(put.status).toBe(402);

    const again = await api("/api/me/sample-workspace", {
      method: "POST",
      as: s.userId,
      json: { level: 2 },
    });
    expect(again.status).toBe(409);
  });
});

describe("DELETE /api/orgs/:orgId", () => {
  it("removes the sample and everything in it", async () => {
    const s = await newSample();
    const fd = new FormData();
    fd.set("file", new File(["visitor log"], "log.pdf", { type: "application/pdf" }));
    fd.set("title", "Visitor log");
    fd.set("noCui", "true");
    await json(
      api(`/api/orgs/${s.orgId}/evidence`, { method: "POST", as: s.userId, body: fd }),
      201,
    );
    await json(api(`/api/orgs/${s.orgId}`, { method: "DELETE", as: s.userId }));
    const gone = await api(`/api/orgs/${s.orgId}`, { as: s.userId });
    expect(gone.status).toBe(404);
    const row = await testDb()
      .select()
      .from(organization)
      .where(eq(organization.id, s.orgId))
      .get();
    expect(row).toBeUndefined();
    // A new one can be opened after removing the old.
    await json(api("/api/me/sample-workspace", { method: "POST", as: s.userId, json: {} }), 201);
  });

  it("refuses a real organization, and anyone but an owner", async () => {
    const t = await setupTenant();
    const r = await api(`/api/orgs/${t.orgId}`, { method: "DELETE", as: t.userId });
    expect(r.status).toBe(400);
    expect(
      await testDb().select().from(organization).where(eq(organization.id, t.orgId)).get(),
    ).toBeDefined();

    const s = await newSample();
    const admin = await createTestUser("Admin");
    await addToOrg(s.orgId, admin.id, "admin");
    const denied = await api(`/api/orgs/${s.orgId}`, { method: "DELETE", as: admin.id });
    expect(denied.status).toBe(403);
  });
});

describe("the operator's console", () => {
  const bearer = { Authorization: "Bearer test-admin-service-token-0123456789abcdef" };
  it("leaves sample workspaces out of the org counts and account lists", async () => {
    const metrics = async () =>
      json<{ orgs: { total: number } }>(api("/api/admin/metrics", { headers: bearer }));
    const before = (await metrics()).orgs.total;
    const s = await newSample();
    const t = await setupTenant();
    expect((await metrics()).orgs.total).toBe(before + 1);
    const page = await json<{ items: { orgId: string }[] }>(
      api("/api/admin/accounts?list=recent&limit=200", { headers: bearer }),
    );
    const ids = page.items.map((i) => i.orgId);
    expect(ids).toContain(t.orgId);
    expect(ids).not.toContain(s.orgId);
  });
});
