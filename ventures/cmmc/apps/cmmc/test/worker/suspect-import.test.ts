// Suspect parts register import: preview then apply, numbering, numbers already in the register left
// alone (so the register's own export reads back as no change), the plan gate, roles and tenants.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

interface Preview {
  changes: { ref: string; refFrom: string; check: string; reportBy: string }[];
  alreadyListed: number;
  issues: { line: number | null; message: string }[];
  applied: boolean;
}

const FILE = [
  "Report no.,Date aware,Item,How found,Why suspect,Quarantined where",
  `CF-007,${daysAgo(10)},17-4 PH bar,Receiving inspection,Heat number does not match,MRB cage`,
  `,${daysAgo(70)},IC 74HC00,GIDEP or other alert,Alert on the date code,`,
].join("\n");

const run = (t: Tenant, csv: string, apply: boolean, as = t.userId) =>
  api(path(t, "/suspect-parts/import"), { method: "POST", as, json: { csv, apply } });

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

describe("suspect parts register import", () => {
  it("previews, applies, numbers and reads its own export back as no change", async () => {
    const t = await setupTenant();
    const p = await json<Preview>(run(t, FILE, false));
    expect(p.applied).toBe(false);
    expect(p.changes.map((c) => [c.ref, c.refFrom, c.check])).toEqual([
      ["CF-007", "file", "due"],
      ["CF-008", "numbered", "notHeld"],
    ]);
    expect(
      (await json<{ items: unknown[] }>(api(path(t, "/suspect-parts"), { as: t.userId }))).items,
    ).toHaveLength(0);

    const a = await json<Preview>(run(t, FILE, true));
    expect(a.applied).toBe(true);
    const list = await json<{ items: { ref: string; check: string }[] }>(
      api(path(t, "/suspect-parts"), { as: t.userId }),
    );
    expect(list.items.map((i) => i.ref).sort()).toEqual(["CF-007", "CF-008"]);

    const again = await json<Preview>(run(t, FILE.replace(/\n,/, "\nCF-008,"), true));
    expect(again.alreadyListed).toBe(2);
    expect(again.changes).toEqual([]);

    const exported = await (
      await api(path(t, "/suspect-parts/export.csv"), { as: t.userId })
    ).text();
    const back = await json<Preview>(run(t, exported, false));
    expect(back.alreadyListed).toBe(2);
    expect(back.changes).toEqual([]);
    expect(back.issues).toEqual([]);
  });

  it("previews on every plan; adding needs Level 2 + Quality", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const p = await json<Preview>(run(t, FILE, false));
      expect(p.changes).toHaveLength(2);
      const res = await run(t, FILE, true);
      expect(res.status).toBe(402);
    }
  });

  it("is for editors, and stays inside the tenant", async () => {
    const t = await setupTenant();
    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await run(t, FILE, false, viewer.id)).status).toBe(403);
    const other = await setupTenant("owner", "Other Shop");
    await json(run(t, FILE, true));
    const p = await json<Preview>(run(other, FILE, false));
    expect(p.alreadyListed).toBe(0);
    // Not a member of that org: it answers as if the org did not exist.
    expect((await run(t, FILE, false, other.userId)).status).toBe(404);
  });
});
