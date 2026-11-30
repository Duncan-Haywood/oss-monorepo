// Corrective-action log import: preview without writing, apply keeping the shop's own CAR numbers and
// numbering the rest after them, an owner linked only when a member's name or email matches, numbers
// already in the log left alone (so the log's own export reads back as no change), the plan gate,
// roles, audit and tenants.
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

interface Preview {
  changes: {
    ref: string;
    refFrom: string;
    stage: string;
    owner: string;
    closedOn: string | null;
  }[];
  alreadyListed: number;
  issues: { line: number | null; message: string }[];
  existing: number;
  applied: boolean;
}
interface CaList {
  correctiveActions: {
    ref: string;
    stage: string;
    ownerUserId: string | null;
    verificationNotes: string;
    closedOn: string | null;
  }[];
}

const send = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/corrective-actions/import"), { method: "POST", as, json: body });
const list = (t: Tenant) => json<CaList>(api(path(t, "/audits"), { as: t.userId }));

const d1 = daysAgo(120);
const d2 = daysAgo(100);
const d3 = daysAgo(30);
const logFor = (ownerName: string) =>
  [
    "CAR,Raised on,Source,Nonconformity,Root cause,Corrective action,Owner,Action done,Checked on,Effective,What was checked",
    `CAR-0042,${d1},Customer complaint,Burrs on brackets,No deburr step,Added op 30,${ownerName},${d2},${d3},Yes,Two lots inspected`,
    `,${d2},Internal audit,Caliper overdue,,,Nobody Here,,,,`,
  ].join("\n");

describe("corrective-action log import", () => {
  it("previews without writing, then adds the log with its own numbers and owners", async () => {
    const t = await setupTenant();
    const LOG = logFor(t.user.name);
    const p = await json<Preview>(send(t, { csv: LOG }));
    expect(p.applied).toBe(false);
    expect(p.changes.map((c) => [c.ref, c.refFrom, c.stage, c.owner])).toEqual([
      ["CAR-0042", "file", "closed", t.user.name],
      ["CA-0001", "numbered", "cause", ""],
    ]);
    expect(p.issues.some((i) => i.line === 3 && /Nobody Here.*not a member/.test(i.message))).toBe(
      true,
    );
    expect((await list(t)).correctiveActions).toHaveLength(0);

    const applied = await json<Preview>(send(t, { csv: LOG, apply: true }));
    expect(applied.applied).toBe(true);
    const by = Object.fromEntries((await list(t)).correctiveActions.map((c) => [c.ref, c]));
    expect(Object.keys(by).sort()).toEqual(["CA-0001", "CAR-0042"]);
    expect(by["CAR-0042"]).toMatchObject({
      stage: "closed",
      ownerUserId: t.userId,
      closedOn: d3,
      verificationNotes: "Two lots inspected",
    });
    expect(by["CA-0001"]).toMatchObject({ stage: "cause", ownerUserId: null });

    // Logging by hand counts on after the imported numbers.
    const next = await json<{ ref: string }>(
      api(path(t, "/corrective-actions"), {
        method: "POST",
        as: t.userId,
        json: { source: "other", nonconformity: "New", raisedOn: d3 },
      }),
      201,
    );
    expect(next.ref).toBe("CA-0002");

    // The log's own export reads back as no change.
    const exported = await api(path(t, "/corrective-actions/export.csv"), { as: t.userId });
    const round = await json<Preview>(send(t, { csv: await exported.text(), apply: true }));
    expect(round).toMatchObject({ alreadyListed: 3, applied: false });
    expect(round.changes).toHaveLength(0);

    const log = await json<{ items: { action: string }[] }>(
      api(path(t, "/audit-log"), { as: t.userId }),
    );
    expect(log.items.filter((e) => e.action === "corrective_action.import")).toHaveLength(1);
  });

  it("previews on every plan; adding needs Level 2 + Quality", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const p = await json<Preview>(send(t, { csv: logFor("x") }));
      expect(p.changes).toHaveLength(2);
      const res = await send(t, { csv: logFor("x"), apply: true });
      expect(res.status).toBe(402);
      expect((await list(t)).correctiveActions).toEqual([]);
    }
  });

  it("keeps viewers out and tenants apart, and never links another tenant's member", async () => {
    const t = await setupTenant();
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await send(t, { csv: logFor("x") }, viewer.id)).status).toBe(403);
    const other = await setupTenant("owner", "Other shop");
    expect((await send(t, { csv: logFor("x") }, other.userId)).status).toBe(404);
    const p = await json<Preview>(send(t, { csv: logFor(other.user.email), apply: true }));
    expect(p.changes[0]?.owner).toBe("");
    expect((await list(other)).correctiveActions).toEqual([]);
  });
});
