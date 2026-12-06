// The risk and opportunity register (ISO 9001 6.1; NIST SP 800-171 3.11.1): the D1 round trip with
// numbering, scores, checks and the CSV, the save rules, the management review's figures, tenants,
// the plan gate and roles.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

interface Item {
  id: string;
  ref: string;
  score: number;
  level: string;
  residualScore: number | null;
  nextReviewOn: string | null;
  check: string;
  checkText: string;
}
interface List {
  today: string;
  nextRef: string;
  summary: {
    total: number;
    open: number;
    openRisks: number;
    openOpportunities: number;
    problems: number;
    byLevel: Record<string, number>;
    heat: number[][];
    lastCyberAssessedOn: string | null;
  };
  items: Item[];
}

const risk = (p: Record<string, unknown> = {}) => ({
  title: "Single source for 17-4 bar",
  likelihood: 3,
  impact: 4,
  owner: "Dana",
  action: "Qualify a second mill",
  dueOn: daysAgo(-30),
  assessedOn: daysAgo(10),
  ...p,
});
const add = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/risks"), { method: "POST", as, json: body });
const list = (t: Tenant, as = t.userId) => json<List>(api(path(t, "/risks"), { as }));

describe("risk and opportunity register", () => {
  it("numbers rows, scores them, works out the checks and exports the CSV", async () => {
    const t = await setupTenant();
    const a = await json<Item>(add(t, risk()), 201);
    expect(a.ref).toBe("RISK-001");
    await json(
      add(
        t,
        risk({
          ref: "RISK-010",
          title: "Laptop with drawings lost",
          scope: "cyber",
          likelihood: 4,
          impact: 5,
          action: "",
        }),
      ),
      201,
    );
    await json(
      add(
        t,
        risk({
          title: "Second 5-axis for aerospace work",
          kind: "opportunity",
          treatment: "pursue",
          likelihood: 2,
          impact: 3,
        }),
      ),
      201,
    );
    const l = await list(t);
    expect(l.nextRef).toBe("RISK-012");
    expect(l.summary).toMatchObject({
      total: 3,
      open: 3,
      openRisks: 2,
      openOpportunities: 1,
      problems: 1,
      byLevel: { high: 1, very_high: 1 },
      lastCyberAssessedOn: daysAgo(10),
    });
    expect(l.summary.heat[4]?.[3]).toBe(1);
    // The row needing action comes first, then risks by score.
    expect(l.items.map((i) => i.ref)).toEqual(["RISK-010", "RISK-001", "RISK-011"]);
    expect(l.items[0]).toMatchObject({ score: 20, level: "very_high", check: "noAction" });
    expect(l.items[1]?.checkText).toBe("Action under way");

    const done = await json<Item>(
      api(path(t, `/risks/${a.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { doneOn: daysAgo(1), residualLikelihood: 1, residualImpact: 4 },
      }),
    );
    expect(done.ref).toBe("RISK-001");
    const after = await list(t);
    const row = after.items.find((i) => i.ref === "RISK-001");
    expect(row).toMatchObject({ check: "noEffect", residualScore: 4 });

    const res = await api(path(t, "/risks/export.csv"), { as: t.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain("risk-register.csv");
    const csv = await res.text();
    expect(csv.split("\r\n")[0]).toContain("No.,Kind,Scope,Title");
    expect(csv).toContain("Laptop with drawings lost");
  });

  it("refuses rows the rules do not allow, and a number already in use", async () => {
    const t = await setupTenant();
    expect((await add(t, risk({ likelihood: 6 }))).status).toBe(400);
    expect((await add(t, risk({ title: "" }))).status).toBe(400);
    expect((await add(t, risk({ assessedOn: daysAgo(-2) }))).status).toBe(400);
    const bad = await add(t, risk({ treatment: "pursue" }));
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("A risk is reduced");
    expect((await add(t, risk({ residualLikelihood: 2 }))).status).toBe(400);
    expect((await add(t, risk({ action: "", doneOn: daysAgo(1) }))).status).toBe(400);
    const a = await json<Item>(add(t, risk({ ref: "RISK-005" })), 201);
    expect((await add(t, risk({ ref: "RISK-005" }))).status).toBe(409);
    // A patch is checked as the row will be after it.
    const patch = await api(path(t, `/risks/${a.id}`), {
      method: "PATCH",
      as: t.userId,
      json: { kind: "opportunity" },
    });
    expect(patch.status).toBe(400);
  });

  it("feeds the management review's risks and opportunities input", async () => {
    const t = await setupTenant();
    await json(add(t, risk({ doneOn: daysAgo(3), effect: "Second mill shipped on time" })), 201);
    await json(add(t, risk({ title: "Old row", assessedOn: daysAgo(400) })), 201);
    const review = await json<{ facts: Record<string, string[]> }>(
      api(path(t, "/reviews"), {
        method: "POST",
        as: t.userId,
        json: { heldOn: daysAgo(0), periodFrom: daysAgo(60), periodTo: daysAgo(0) },
      }),
      201,
    );
    const lines = review.facts.risks ?? [];
    expect(lines).toContain(
      "Risk and opportunity register today: 2 open risks (2 high or very high), 0 open opportunities.",
    );
    expect(lines).toContain(
      "1 action on the register finished in the period, 1 with a recorded check that it worked.",
    );
    expect(lines).toContain("Today: 1 row past its re-assessment date.");
  });

  it("keeps tenants apart", async () => {
    const t = await setupTenant();
    const other = await setupTenant("owner", "Other Shop");
    const a = await json<Item>(add(t, risk()), 201);
    expect((await list(other)).summary.total).toBe(0);
    expect((await json<Item>(add(other, risk()), 201)).ref).toBe("RISK-001");
    const patch = await api(path(other, `/risks/${a.id}`), {
      method: "PATCH",
      as: other.userId,
      json: { title: "Elsewhere" },
    });
    expect(patch.status).toBe(404);
    const del = await api(path(other, `/risks/${a.id}`), { method: "DELETE", as: other.userId });
    expect(del.status).toBe(404);
    expect((await list(t)).summary.total).toBe(1);
  });

  it("is readable on every plan; recording needs Level 2 + Quality; only admins delete", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const res = await add(t, risk());
      expect(res.status).toBe(402);
      expect(await res.text()).toContain("needs the Level 2 + Quality plan");
      expect((await list(t)).summary.total).toBe(0);
    }
    const t = await setupTenant();
    const a = await json<Item>(add(t, risk()), 201);
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const editor = await createTestUser("Editor");
    await addToOrg(t.orgId, editor.id, "editor");
    expect((await list(t, viewer.id)).summary.total).toBe(1);
    expect((await add(t, risk(), viewer.id)).status).toBe(403);
    await json(add(t, risk(), editor.id), 201);
    const editorDel = await api(path(t, `/risks/${a.id}`), { method: "DELETE", as: editor.id });
    expect(editorDel.status).toBe(403);
    await json(api(path(t, `/risks/${a.id}`), { method: "DELETE", as: t.userId }));
    expect((await list(t)).summary.total).toBe(1);
  });
});
