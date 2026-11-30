// The dashboard's getting-started checklist: each step ticked from the org's own records, the step
// list following the plan and level, and tenant isolation.
import type { GettingStartedResponse } from "@shared/getting-started";
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

const checklist = (t: Tenant) =>
  json<GettingStartedResponse>(api(path(t, "/getting-started"), { as: t.userId }));
const doneKeys = (r: GettingStartedResponse) => r.steps.filter((s) => s.done).map((s) => s.key);

describe("GET /getting-started", () => {
  it("ticks each Level 2 step from the record it names", async () => {
    const t = await setupTenant();
    const start = await checklist(t);
    expect(start.level).toBe(2);
    expect(start.steps.map((s) => s.key)).toEqual([
      "profile",
      "assess",
      "evidence",
      "assets",
      "team",
      "affirm",
    ]);
    expect(start.done).toBe(0);

    await json(
      api(path(t, "/profile"), {
        method: "PATCH",
        as: t.userId,
        json: { systemName: "Shop network", systemDescription: "Two CNC cells and an office LAN" },
      }),
    );
    await json(
      api(path(t, "/controls/AC.L2-3.1.1"), {
        method: "PATCH",
        as: t.userId,
        json: { status: "implemented" },
      }),
    );
    const fd = new FormData();
    fd.set("file", new File(["policy"], "policy.pdf", { type: "application/pdf" }));
    fd.set("title", "Access policy");
    fd.set("noCui", "true");
    await json(api(path(t, "/evidence"), { method: "POST", as: t.userId, body: fd }), 201);
    await json(
      api(path(t, "/assets"), {
        method: "POST",
        as: t.userId,
        json: { name: "Office laptop", category: "cui", assetType: "Laptop" },
      }),
      201,
    );
    const colleague = await createTestUser("IT lead");
    await addToOrg(t.orgId, colleague.id, "editor");
    await json(
      api(path(t, "/affirmations"), {
        method: "POST",
        as: t.userId,
        json: {
          level: 2,
          kind: "assessment",
          cmmcStatus: "final",
          cmmcStatusDate: "2026-03-02",
          affirmedOn: "2026-03-05",
          officialName: "J. Smith",
          officialTitle: "President",
          officialContact: "jsmith@example.test",
          sprsScore: 104,
        },
      }),
      201,
    );

    const after = await checklist(t);
    expect(doneKeys(after)).toEqual(["profile", "evidence", "assets", "team", "affirm"]);
    const assess = after.steps.find((s) => s.key === "assess");
    expect(assess?.detail).toContain("1 of 110 assessed");
    expect(assess?.tab).toBe("controls");
  });

  it("gives the free plan the Level 1 list, with no colleague step", async () => {
    const t = await setupTenant("owner", "Acme Machining", null);
    const r = await checklist(t);
    expect(r.level).toBe(1);
    expect(r.steps.map((s) => s.key)).toEqual(["profile", "assess", "evidence", "affirm"]);
    expect(r.steps[1]?.detail).toContain("0 of 15 assessed");
    expect(doneKeys(r)).toEqual([]);
  });

  it("is refused to someone outside the company", async () => {
    const t = await setupTenant();
    const outsider = await createTestUser("Outsider");
    const res = await api(path(t, "/getting-started"), { as: outsider.id });
    expect([403, 404]).toContain(res.status);
  });
});
