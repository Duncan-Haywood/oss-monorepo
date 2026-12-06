// The first article inspection log (AS9100D 8.5.1.3): the D1 round trip with numbering, checks, the
// per-revision table and the CSV, the save rules, tenants, the plan gate and roles (only admins delete).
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
  check: string;
  checkText: string;
}
interface List {
  nextRef: string;
  summary: { total: number; parts: number; current: number; problems: number };
  parts: {
    partNumber: string;
    revision: string;
    latestRef: string;
    check: string;
    count: number;
  }[];
  items: Item[];
}

const fai = (p: Record<string, unknown> = {}) => ({
  partNumber: "1042-A",
  revision: "C",
  startedOn: daysAgo(10),
  ...p,
});
const add = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/first-articles"), { method: "POST", as, json: body });
const list = (t: Tenant, as = t.userId) => json<List>(api(path(t, "/first-articles"), { as }));

describe("first article inspection log", () => {
  it("numbers rows, supersedes by revision, and exports the CSV", async () => {
    const t = await setupTenant();
    const a = await json<Item>(add(t, fai()), 201);
    expect(a.ref).toBe("FAI-001");
    let l = await list(t);
    expect(l.items[0]?.check).toBe("open");

    await json(
      api(path(t, `/first-articles/${a.id}`), {
        method: "PATCH",
        as: t.userId,
        json: {
          result: "rejected",
          rejectedCount: 2,
          characteristics: 40,
          completedOn: daysAgo(9),
        },
      }),
    );
    l = await list(t);
    expect(l.items[0]?.checkText).toBe("Rejected with no NCR number");
    expect(l.summary.problems).toBe(1);

    await json(
      add(
        t,
        fai({
          startedOn: daysAgo(5),
          completedOn: daysAgo(4),
          result: "accepted",
          reason: "rerun",
          kind: "partial",
          basedOn: "FAI-001",
        }),
      ),
      201,
    );
    await json(add(t, fai({ ref: "FAI-020", revision: "D", reason: "design" })), 201);
    l = await list(t);
    expect(l.nextRef).toBe("FAI-021");
    expect(l.summary).toMatchObject({ total: 3, parts: 2, current: 1, problems: 0 });
    const byRef = Object.fromEntries(l.items.map((i) => [i.ref, i.check]));
    expect(byRef).toEqual({ "FAI-001": "superseded", "FAI-002": "current", "FAI-020": "open" });
    // Rows needing attention come first, superseded last.
    expect(l.items.map((i) => i.ref)).toEqual(["FAI-020", "FAI-002", "FAI-001"]);
    expect(l.parts.map((p) => [p.revision, p.latestRef, p.check, p.count])).toEqual([
      ["D", "FAI-020", "open", 1],
      ["C", "FAI-002", "current", 2],
    ]);

    const res = await api(path(t, "/first-articles/export.csv"), { as: t.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain("first-article-log.csv");
    const csv = await res.text();
    expect(csv.split("\r\n")[0]).toContain("FAI report no.,Part number,Part name,Revision");
    expect(csv).toContain("Superseded by a later FAI of this revision");
  });

  it("refuses rows the rules do not allow, and a number already in use", async () => {
    const t = await setupTenant();
    const bad = await add(
      t,
      fai({ result: "accepted", completedOn: daysAgo(1), rejectedCount: 1 }),
    );
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("is not accepted");
    expect((await add(t, fai({ kind: "partial" }))).status).toBe(400);
    expect((await add(t, fai({ revision: "" }))).status).toBe(400);
    expect((await add(t, fai({ startedOn: daysAgo(-2) }))).status).toBe(400);
    expect((await add(t, fai({ characteristics: -1 }))).status).toBe(400);
    await json(add(t, fai({ ref: "FAI-005" })), 201);
    expect((await add(t, fai({ ref: "FAI-005" }))).status).toBe(409);
  });

  it("keeps tenants apart", async () => {
    const t = await setupTenant();
    const other = await setupTenant("owner", "Other Shop");
    const a = await json<Item>(add(t, fai()), 201);
    expect((await list(other)).summary.total).toBe(0);
    expect((await json<Item>(add(other, fai()), 201)).ref).toBe("FAI-001");
    const patch = await api(path(other, `/first-articles/${a.id}`), {
      method: "PATCH",
      as: other.userId,
      json: { notes: "x" },
    });
    expect(patch.status).toBe(404);
    const del = await api(path(other, `/first-articles/${a.id}`), {
      method: "DELETE",
      as: other.userId,
    });
    expect(del.status).toBe(404);
    expect((await list(t)).summary.total).toBe(1);
  });

  it("is readable on every plan; recording needs Level 2 + Quality; only admins delete", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const res = await add(t, fai());
      expect(res.status).toBe(402);
      expect(await res.text()).toContain("needs the Level 2 + Quality plan");
      expect((await list(t)).summary.total).toBe(0);
    }
    const t = await setupTenant();
    const a = await json<Item>(add(t, fai()), 201);
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const editor = await createTestUser("Editor");
    await addToOrg(t.orgId, editor.id, "editor");
    expect((await list(t, viewer.id)).summary.total).toBe(1);
    expect((await add(t, fai(), viewer.id)).status).toBe(403);
    await json(add(t, fai(), editor.id), 201);
    const editorDel = await api(path(t, `/first-articles/${a.id}`), {
      method: "DELETE",
      as: editor.id,
    });
    expect(editorDel.status).toBe(403);
    await json(api(path(t, `/first-articles/${a.id}`), { method: "DELETE", as: t.userId }));
    expect((await list(t)).summary.total).toBe(1);
  });
});
