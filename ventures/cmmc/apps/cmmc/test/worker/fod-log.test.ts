// The FOD log (foreign object prevention, ISO 9001 8.5.4 with AS9100D's addition): the D1 round trip
// with numbering, checks, areas and the CSV, the save rules, tenants, the plan gate and roles.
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
  on: string;
  check: string;
  checkText: string;
  resolvedOn: string | null;
}
interface List {
  today: string;
  nextRef: string;
  summary: {
    total: number;
    open: number;
    problems: number;
    last30: number;
    finds365: number;
    areas: { area: string; checks: number; stale: boolean }[];
  };
  items: Item[];
}

const walk = (p: Record<string, unknown> = {}) => ({ on: daysAgo(2), area: "Cell 3", ...p });
const add = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/fod-log"), { method: "POST", as, json: body });
const list = (t: Tenant, as = t.userId) => json<List>(api(path(t, "/fod-log"), { as }));

describe("FOD log", () => {
  it("numbers rows, works out the checks and areas, and exports the CSV", async () => {
    const t = await setupTenant();
    const a = await json<Item>(add(t, walk()), 201);
    expect(a.ref).toBe("FOD-001");
    const lost = await json<Item>(
      add(t, walk({ area: "Assembly", kind: "lost_item", result: "missing", what: "Torque bit" })),
      201,
    );
    await json(
      add(
        t,
        walk({
          ref: "FOD-010",
          on: daysAgo(45),
          area: "Deburr bench",
          result: "found",
          what: "Chips in a bore",
          productAffected: true,
          partRef: "P-1042",
        }),
      ),
      201,
    );
    const l = await list(t);
    expect(l.nextRef).toBe("FOD-011");
    expect(l.summary).toMatchObject({ total: 3, open: 2, problems: 2, last30: 2, finds365: 2 });
    // Rows needing action come first.
    expect(l.items.at(-1)?.ref).toBe("FOD-001");
    const byRef = Object.fromEntries(l.items.map((i) => [i.ref, i]));
    expect(byRef["FOD-001"]?.check).toBe("clear");
    expect(byRef["FOD-002"]?.check).toBe("missing");
    expect(byRef["FOD-010"]?.checkText).toBe("Reached a part: log an NCR");
    expect(l.summary.areas.map((x) => [x.area, x.stale])).toEqual([
      ["Deburr bench", true],
      ["Assembly", false],
      ["Cell 3", false],
    ]);

    const found = await json<Item>(
      api(path(t, `/fod-log/${lost.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { action: "Found in the tool crib", resolvedOn: daysAgo(1) },
      }),
    );
    expect(found.resolvedOn).toBe(daysAgo(1));
    const after = await list(t);
    expect(after.items.find((i) => i.ref === "FOD-002")?.check).toBe("closed");
    expect(after.summary.problems).toBe(1);

    const res = await api(path(t, "/fod-log/export.csv"), { as: t.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain("fod-log.csv");
    const csv = await res.text();
    expect(csv.split("\r\n")[0]).toContain("No.,Date,Kind,Area,By,Result");
    expect(csv).toContain("Chips in a bore");
  });

  it("refuses rows the rules do not allow, and a number already in use", async () => {
    const t = await setupTenant();
    const bad = await add(t, walk({ kind: "lost_item" }));
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("never clear");
    expect((await add(t, walk({ result: "found" }))).status).toBe(400);
    expect((await add(t, walk({ area: "" }))).status).toBe(400);
    expect((await add(t, walk({ on: daysAgo(-2) }))).status).toBe(400);
    expect(
      (await add(t, walk({ result: "found", what: "Rag", resolvedOn: daysAgo(5) }))).status,
    ).toBe(400);
    const a = await json<Item>(add(t, walk({ ref: "FOD-005" })), 201);
    expect((await add(t, walk({ ref: "FOD-005" }))).status).toBe(409);
    // A patch is checked as the row will be after it.
    const patch = await api(path(t, `/fod-log/${a.id}`), {
      method: "PATCH",
      as: t.userId,
      json: { result: "missing" },
    });
    expect(patch.status).toBe(400);
  });

  it("keeps tenants apart", async () => {
    const t = await setupTenant();
    const other = await setupTenant("owner", "Other Shop");
    const a = await json<Item>(add(t, walk()), 201);
    expect((await list(other)).summary.total).toBe(0);
    expect((await json<Item>(add(other, walk()), 201)).ref).toBe("FOD-001");
    const patch = await api(path(other, `/fod-log/${a.id}`), {
      method: "PATCH",
      as: other.userId,
      json: { area: "Elsewhere" },
    });
    expect(patch.status).toBe(404);
    const del = await api(path(other, `/fod-log/${a.id}`), { method: "DELETE", as: other.userId });
    expect(del.status).toBe(404);
    expect((await list(t)).summary.total).toBe(1);
  });

  it("is readable on every plan; recording needs Level 2 + Quality; only admins delete", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const res = await add(t, walk());
      expect(res.status).toBe(402);
      expect(await res.text()).toContain("needs the Level 2 + Quality plan");
      expect((await list(t)).summary.total).toBe(0);
    }
    const t = await setupTenant();
    const a = await json<Item>(add(t, walk()), 201);
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const editor = await createTestUser("Editor");
    await addToOrg(t.orgId, editor.id, "editor");
    expect((await list(t, viewer.id)).summary.total).toBe(1);
    expect((await add(t, walk(), viewer.id)).status).toBe(403);
    await json(add(t, walk(), editor.id), 201);
    const editorDel = await api(path(t, `/fod-log/${a.id}`), { method: "DELETE", as: editor.id });
    expect(editorDel.status).toBe(403);
    await json(api(path(t, `/fod-log/${a.id}`), { method: "DELETE", as: t.userId }));
    expect((await list(t)).summary.total).toBe(1);
  });
});
