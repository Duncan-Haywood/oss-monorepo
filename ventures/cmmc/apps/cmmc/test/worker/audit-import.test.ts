// Audit programme import: preview without writing, apply with the auditor linked when a member's
// name or email matches (else kept as an outside auditor), done audits only with their date, audits
// already on the programme left alone (so the programme's own export reads back as no change), the
// plan gate, roles, audit log and tenants.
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
const daysAhead = (n: number) => daysAgo(-n);

interface Preview {
  changes: {
    title: string;
    plannedOn: string;
    clauses: string[];
    auditor: string;
    auditorIs: string;
    status: string;
    completedOn: string | null;
  }[];
  alreadyListed: number;
  issues: { line: number | null; message: string }[];
  existing: number;
  applied: boolean;
}
interface Programme {
  audits: {
    title: string;
    status: string;
    clauseIds: string[];
    auditorUserId: string | null;
    auditorName: string;
    completedOn: string | null;
    timing: string;
  }[];
  coverage: { clauseId: string; lastAuditedOn: string | null }[];
}

const send = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/audits/import"), { method: "POST", as, json: body });
const programme = (t: Tenant) => json<Programme>(api(path(t, "/audits"), { as: t.userId }));

const done = daysAgo(40);
const scheduleFor = (auditor: string) =>
  [
    "Audit,Process,Clauses,Planned,Auditor,Date done",
    `Management review,Top management,9.3,${daysAgo(45)},${auditor},${done}`,
    `Receiving,Receiving inspection,8.4,${daysAhead(60)},Outside Consultant,`,
  ].join("\n");

describe("audit programme import", () => {
  it("previews without writing, then adds the schedule with auditors and done dates", async () => {
    const t = await setupTenant();
    const CSV = scheduleFor(t.user.email);
    const p = await json<Preview>(send(t, { csv: CSV }));
    expect(p.applied).toBe(false);
    expect(p.changes.map((c) => [c.title, c.auditor, c.auditorIs, c.status, c.clauses])).toEqual([
      ["Management review", t.user.name, "member", "done", ["9.3"]],
      ["Receiving", "Outside Consultant", "outside", "planned", ["8.4.1", "8.4.2", "8.4.3"]],
    ]);
    expect((await programme(t)).audits).toHaveLength(0);

    const applied = await json<Preview>(send(t, { csv: CSV, apply: true }));
    expect(applied.applied).toBe(true);
    const got = await programme(t);
    const by = Object.fromEntries(got.audits.map((a) => [a.title, a]));
    expect(by["Management review"]).toMatchObject({
      status: "done",
      completedOn: done,
      auditorUserId: t.userId,
      auditorName: t.user.name,
      clauseIds: ["iso9001-9.3"],
    });
    expect(by.Receiving).toMatchObject({
      status: "planned",
      auditorUserId: null,
      auditorName: "Outside Consultant",
      timing: "upcoming",
    });
    // The done audit counts toward clause coverage.
    expect(got.coverage.find((c) => c.clauseId === "iso9001-9.3")?.lastAuditedOn).toBe(done);

    // The programme's own export reads back as no change, and so does the same file again.
    const exported = await api(path(t, "/audits/export.csv"), { as: t.userId });
    expect(exported.headers.get("content-type")).toMatch(/text\/csv/);
    const text = await exported.text();
    expect(text.split("\r\n")[0]).toBe(
      "Audit,Process,ISO 9001 clauses,Planned,Auditor,Status,Done on,Summary",
    );
    for (const csv of [text, CSV]) {
      const round = await json<Preview>(send(t, { csv, apply: true }));
      expect(round).toMatchObject({ alreadyListed: 2, applied: false });
      expect(round.changes).toHaveLength(0);
    }
    expect((await programme(t)).audits).toHaveLength(2);

    const log = await json<{ items: { action: string }[] }>(
      api(path(t, "/audit-log"), { as: t.userId }),
    );
    expect(log.items.filter((e) => e.action === "internal_audit.import")).toHaveLength(1);
  });

  it("adds a month grid's marks as one planned audit each, and reads it back as no change", async () => {
    const t = await setupTenant();
    const year = Number(daysAhead(400).slice(0, 4));
    const GRID = [
      `Internal audit schedule ${year},,,,,,`,
      "Process,Clauses,Auditor,Jan,Feb,Mar,Apr",
      `Purchasing,8.4,${t.user.email},X,,,X`,
      "Shipping,8.5.4,Outside Consultant,,,Cancelled,",
    ].join("\n");
    const p = await json<Preview>(send(t, { csv: GRID }));
    expect(p.changes.map((c) => [c.title, c.plannedOn, c.auditorIs, c.status])).toEqual([
      ["Purchasing", `${year}-01-31`, "member", "planned"],
      ["Purchasing", `${year}-04-30`, "member", "planned"],
      ["Shipping", `${year}-03-31`, "outside", "cancelled"],
    ]);
    await json<Preview>(send(t, { csv: GRID, apply: true }));
    const got = await programme(t);
    expect(got.audits).toHaveLength(3);
    expect(got.audits.filter((a) => a.auditorUserId === t.userId)).toHaveLength(2);
    const again = await json<Preview>(send(t, { csv: GRID }));
    expect(again.changes).toEqual([]);
    expect(again.alreadyListed).toBe(3);
  });

  it("previews on every plan; adding needs Level 2 + Quality", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const p = await json<Preview>(send(t, { csv: scheduleFor("x") }));
      expect(p.changes).toHaveLength(2);
      const res = await send(t, { csv: scheduleFor("x"), apply: true });
      expect(res.status).toBe(402);
      expect((await programme(t)).audits).toEqual([]);
    }
  });

  it("keeps viewers out and tenants apart, and never links another tenant's member", async () => {
    const t = await setupTenant();
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await send(t, { csv: scheduleFor("x") }, viewer.id)).status).toBe(403);
    const other = await setupTenant("owner", "Other shop");
    expect((await send(t, { csv: scheduleFor("x") }, other.userId)).status).toBe(404);
    expect((await api(path(t, "/audits/export.csv"), { as: other.userId })).status).toBe(404);
    const p = await json<Preview>(send(t, { csv: scheduleFor(other.user.email), apply: true }));
    expect(p.changes[0]).toMatchObject({ auditorIs: "outside", auditor: other.user.email });
    expect((await programme(t)).audits.every((a) => a.auditorUserId === null)).toBe(true);
    expect((await programme(other)).audits).toEqual([]);
  });
});
