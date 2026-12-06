// Clocked cycle times into a saved routing (services/quotes/routing-clocked.ts): a won line built
// from a routing shows what its finished, clocked operations would change in that routing, and an
// estimator saves it. Setups stay; a routing edited since is refused; nothing across shops.
import type { QuoteDetailDto } from "@shared/api";
import type { RoutingClockedDto } from "@shared/routing-clocked";
import type { RoutingDto } from "@shared/routings";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { opTimeEntries } from "../../src/worker/db/schema";
import { addMember, api, json, seedRateCard, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const op = (machineId: string, label: string, setupMinutes: number, cycle: number) => ({
  machineId,
  label,
  setupMinutes,
  cycleMinutesPerPart: cycle,
});

async function routing(t: Tenant, name: string, operations: unknown[]) {
  return json<RoutingDto>(
    api(t.path("/routings"), {
      method: "POST",
      as: t.userId,
      json: { name, partFamily: null, operations, finishing: [] },
    }),
    201,
  );
}

async function wonLine(t: Tenant, operations: unknown[], routingIds: string[]) {
  const inputs = { quantities: [25], customerSuppliedMaterial: true, material: null, operations };
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany: "Acme" } }),
    201,
  );
  const withLine = await json<QuoteDetailDto>(
    api(t.path(`/quotes/${q.id}/lines`), {
      method: "POST",
      as: t.userId,
      json: {
        partNumber: "BRKT-1",
        inputs,
      },
    }),
    201,
  );
  const lineId = withLine.lines.at(-1)?.id as string;
  // The line records the routing it was built from, as the editor's "Use routing" saves it.
  const patched = await json<QuoteDetailDto>(
    api(t.path(`/quotes/${q.id}/lines/${lineId}`), {
      method: "PATCH",
      as: t.userId,
      json: { inputs, routingIds },
    }),
  );
  return { quoteId: q.id, lineId, line: patched.lines.find((l) => l.id === lineId) };
}

async function win(t: Tenant, quoteId: string) {
  await json(api(t.path(`/quotes/${quoteId}/send`), { method: "POST", as: t.userId }));
  await json(
    api(t.path(`/quotes/${quoteId}/outcome`), {
      method: "POST",
      as: t.userId,
      json: { outcome: "won", poNumber: "PO-1" },
    }),
  );
}

describe("clocked cycle times into a routing", () => {
  it("proposes, saves and refuses what it should", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    // The routing: rough 60 + 8, finish 30 + 3, inspect 10 + 1.
    const rt = await routing(t, "6061 brackets", [
      op(r.mill, "Rough", 60, 8),
      op(r.mill, "Finish", 30, 3),
      op(r.mill, "Inspect", 10, 1),
    ]);
    // The line dropped the inspection and added a chamfer op between the two.
    const job = await wonLine(
      t,
      [op(r.mill, "rough", 60, 8), op(r.mill, "Chamfer", 5, 0.5), op(r.mill, "Finish", 30, 3)],
      [rt.id],
    );
    expect(job.line?.routingIds).toEqual([rt.id]);
    const path = t.path(`/quotes/${job.quoteId}/job/routing-clocked`);
    const get = (as = t.userId) => json<RoutingClockedDto>(api(path, { as }));
    const save = (body: unknown, as = t.userId) => api(path, { method: "POST", as, json: body });

    // Not won yet: nothing listed, a save is 409.
    expect((await get()).items).toEqual([]);
    const body = (ifUpdatedAt = rt.updatedAt) => ({
      lineId: job.lineId,
      routingId: rt.id,
      ifUpdatedAt,
    });
    expect((await save(body())).status).toBe(409);

    await win(t, job.quoteId);
    let d = await get();
    expect(d.items).toHaveLength(1);
    expect(d.items[0]?.changes).toBe(0);
    expect(d.items[0]?.rows.map((x) => [x.lineOp, x.skip])).toEqual([
      [1, "no-clocked"],
      [3, "no-clocked"],
      [null, "no-match"],
    ]);
    // Won but nothing clocked: nothing to save.
    expect((await save(body())).status).toBe(409);

    // Clock job ops 1 and 3: 4 h 15 min and 1 h 40 min for 25 parts, both marked done.
    const clock = (o: number, action: "start" | "stop") =>
      json<{ entries: { id: string; op: number }[] }>(
        api(t.path(`/quotes/${job.quoteId}/job/op-time`), {
          method: "POST",
          as: t.userId,
          json: { lineId: job.lineId, op: o, action },
        }),
      );
    await clock(1, "start");
    await clock(3, "start");
    const e = await clock(3, "stop");
    const id = (o: number) => e.entries.find((x) => x.op === o)?.id as string;
    const at = (h0: number, m0: number, h1: number, m1: number) => ({
      startedAt: new Date(Date.UTC(2026, 11, 1, h0, m0)),
      endedAt: new Date(Date.UTC(2026, 11, 1, h1, m1)),
    });
    await testDb()
      .update(opTimeEntries)
      .set(at(8, 0, 12, 15))
      .where(eq(opTimeEntries.id, id(1)));
    await testDb()
      .update(opTimeEntries)
      .set(at(13, 0, 14, 40))
      .where(eq(opTimeEntries.id, id(3)));
    await json(
      api(t.path(`/quotes/${job.quoteId}/job`), {
        method: "PUT",
        as: t.userId,
        json: {
          dueOn: null,
          quantities: { [job.lineId]: 25 },
          shippedOn: null,
          opsDone: { [job.lineId]: 3 },
        },
      }),
    );

    d = await get();
    // Rough: (255 - 60) / 25 = 7.8; Finish: (100 - 30) / 25 = 2.8; Inspect not on the job.
    expect(d.items[0]?.changes).toBe(2);
    expect(d.items[0]?.rows.map((x) => [x.routingCycle, x.clockedCycle])).toEqual([
      [8, 7.8],
      [3, 2.8],
      [1, null],
    ]);

    // A viewer reads it but cannot save.
    const viewer = await addMember(t.orgId, "viewer");
    expect((await get(viewer)).items[0]?.changes).toBe(2);
    expect((await save(body(), viewer)).status).toBe(403);

    // Routing edited since the card loaded: refused.
    expect((await save(body("2020-01-01T00:00:00.000Z"))).status).toBe(409);
    // A line that does not record the routing, an unknown line, an extra field: 400.
    expect((await save({ ...body(), routingId: "rtg_nope" })).status).toBe(400);
    expect((await save({ ...body(), lineId: "nope" })).status).toBe(400);
    expect((await save({ ...body(), extra: 1 })).status).toBe(400);

    const saved = await json<RoutingDto>(save(body(d.items[0]?.routingUpdatedAt)));
    expect(saved.operations.map((o) => [o.label, o.setupMinutes, o.cycleMinutesPerPart])).toEqual([
      ["Rough", 60, 7.8],
      ["Finish", 30, 2.8],
      ["Inspect", 10, 1],
    ]);
    // Saved once: nothing left to change, a second save is 409.
    d = await get();
    expect(d.items[0]?.changes).toBe(0);
    expect(d.items[0]?.rows.map((x) => x.skip)).toEqual(["same", "same", "no-match"]);
    expect((await save(body(d.items[0]?.routingUpdatedAt))).status).toBe(409);

    // Another shop: the quote is a 404 either way.
    const other = await setupTenant();
    await seedRateCard(other);
    const theirPath = other.path(`/quotes/${job.quoteId}/job/routing-clocked`);
    expect((await api(theirPath, { as: other.userId })).status).toBe(404);
    expect((await api(theirPath, { method: "POST", as: other.userId, json: body() })).status).toBe(
      404,
    );
  });

  it("leaves out a routing deleted since the line was built", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const rt = await routing(t, "Gone", [op(r.mill, "", 60, 8)]);
    const job = await wonLine(t, [op(r.mill, "", 60, 8)], [rt.id]);
    await win(t, job.quoteId);
    await json(api(t.path(`/routings/${rt.id}`), { method: "DELETE", as: t.userId }));
    const d = await json<RoutingClockedDto>(
      api(t.path(`/quotes/${job.quoteId}/job/routing-clocked`), { as: t.userId }),
    );
    expect(d.items).toEqual([]);
  });
});
