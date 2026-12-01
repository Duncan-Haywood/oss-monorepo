// Time clock per operation (services/quotes/op-time.ts): start and stop on a won job's operation,
// one running clock per member (starting another stops it), quoted minutes from the traveler's
// quantity, corrections by deleting a stretch, the wrong roles, and nothing across shops.
import type { QuoteDetailDto } from "@shared/api";
import type { OpTimeSummary } from "@shared/op-time";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { opTimeEntries } from "../../src/worker/db/schema";
import { addMember, api, json, seedRateCard, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
interface OpTimeDto {
  entries: {
    id: string;
    lineId: string;
    op: number;
    userName: string | null;
    endedAt: number | null;
  }[];
  summary: OpTimeSummary;
  myRunning: { lineId: string; op: number; quoteId: string; thisJob: boolean } | null;
}

const millOp = (machineId: string, setupMinutes: number, cycle: number | null) => ({
  machineId,
  label: "",
  setupMinutes,
  cycleMinutesPerPart: cycle,
});

async function wonQuote(t: Tenant, mill: string, win = true) {
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany: "Acme" } }),
    201,
  );
  await json(
    api(t.path(`/quotes/${q.id}/lines`), {
      method: "POST",
      as: t.userId,
      json: {
        partNumber: "BRKT-1",
        inputs: {
          quantities: [10, 25],
          customerSuppliedMaterial: true,
          material: null,
          // Op 10: 60 min setup + 8 min a part; Op 20: 30 + 3.
          operations: [millOp(mill, 60, 8), millOp(mill, 30, 3)],
        },
      },
    }),
    201,
  );
  await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
  if (win)
    await json(
      api(t.path(`/quotes/${q.id}/outcome`), {
        method: "POST",
        as: t.userId,
        json: { outcome: "won", poNumber: "PO-1" },
      }),
    );
  return json<QuoteDetailDto>(api(t.path(`/quotes/${q.id}`), { as: t.userId }));
}

describe("op time clock", () => {
  it("starts, stops, moves between operations and compares with the quoted minutes", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const q = await wonQuote(t, r.mill);
    const lineId = q.lines[0]?.id as string;
    const clock = (op: number, action: "start" | "stop", as = t.userId) =>
      api(t.path(`/quotes/${q.id}/job/op-time`), {
        method: "POST",
        as,
        json: { lineId, op, action },
      });
    const read = () =>
      json<OpTimeDto>(api(t.path(`/quotes/${q.id}/job/op-time`), { as: t.userId }));

    // Two breaks and no quantity saved: nothing quoted yet, every operation listed.
    let d = await read();
    expect(d.summary.rows.map((x) => [x.op, x.quotedMinutes])).toEqual([
      [1, null],
      [2, null],
    ]);
    expect(d.myRunning).toBeNull();
    // The quantity ordered (10) makes Op 10 60 + 8 x 10 = 140 min and Op 20 30 + 3 x 10 = 60.
    await json(
      api(t.path(`/quotes/${q.id}/job`), {
        method: "PUT",
        as: t.userId,
        json: { dueOn: null, quantities: { [lineId]: 10 }, shippedOn: null, opsDone: {} },
      }),
    );
    d = await read();
    expect(d.summary.rows.map((x) => x.quotedMinutes)).toEqual([140, 60]);

    // Start Op 10; starting it again changes nothing.
    d = await json<OpTimeDto>(clock(1, "start"));
    expect(d.myRunning).toMatchObject({ lineId, op: 1, thisJob: true });
    d = await json<OpTimeDto>(clock(1, "start"));
    expect(d.entries).toHaveLength(1);
    // Start Op 20: Op 10's clock stops by itself.
    d = await json<OpTimeDto>(clock(2, "start"));
    expect(d.entries).toHaveLength(2);
    expect(d.entries.filter((e) => e.endedAt === null).map((e) => e.op)).toEqual([2]);
    expect(d.myRunning).toMatchObject({ op: 2 });
    // Stop Op 10 (not running): 409. Stop Op 20: nothing running.
    expect((await clock(1, "stop")).status).toBe(409);
    d = await json<OpTimeDto>(clock(2, "stop"));
    expect(d.myRunning).toBeNull();
    expect(d.entries.every((e) => e.endedAt !== null)).toBe(true);

    // Durations: set Op 10's stretch to 3 h 30 min (210 min against 140 quoted: +50%).
    const op10 = d.entries.find((e) => e.op === 1)?.id as string;
    await testDb()
      .update(opTimeEntries)
      .set({
        startedAt: new Date(Date.UTC(2026, 11, 1, 13, 0)),
        endedAt: new Date(Date.UTC(2026, 11, 1, 16, 30)),
      })
      .where(eq(opTimeEntries.id, op10));
    d = await read();
    expect(d.summary.rows[0]).toMatchObject({ actualMinutes: 210, overPercent: 50, entries: 1 });
    expect(d.entries[0]?.userName).toBeTruthy();

    // Two members run clocks at once, each on their own.
    const second = await addMember(t.orgId, "estimator");
    await json(clock(1, "start", second));
    await json(clock(1, "start"));
    d = await read();
    expect(d.summary.rows[0]?.running).toBe(2);
    await json(clock(1, "stop", second));
    d = await read();
    expect(d.summary.rows[0]?.running).toBe(1);

    // A correction: delete Op 10's 210 min stretch.
    d = await json<OpTimeDto>(
      api(t.path(`/quotes/${q.id}/job/op-time/${op10}`), { method: "DELETE", as: t.userId }),
    );
    expect(d.entries.some((e) => e.id === op10)).toBe(false);
    expect(
      (await api(t.path(`/quotes/${q.id}/job/op-time/${op10}`), { method: "DELETE", as: t.userId }))
        .status,
    ).toBe(404);
  });

  it("starting on another job stops the clock on this one", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const a = await wonQuote(t, r.mill);
    const b = await wonQuote(t, r.mill);
    const start = (q: QuoteDetailDto) =>
      json<OpTimeDto>(
        api(t.path(`/quotes/${q.id}/job/op-time`), {
          method: "POST",
          as: t.userId,
          json: { lineId: q.lines[0]?.id, op: 1, action: "start" },
        }),
      );
    await start(a);
    const d = await start(b);
    expect(d.myRunning).toMatchObject({ quoteId: b.id, thisJob: true });
    const onA = await json<OpTimeDto>(api(t.path(`/quotes/${a.id}/job/op-time`), { as: t.userId }));
    expect(onA.entries[0]?.endedAt).not.toBeNull();
    expect(onA.myRunning).toMatchObject({ quoteId: b.id, thisJob: false });
  });

  it("refuses a quote not won, a shipped job, bad input, the wrong roles and another shop", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const open = await wonQuote(t, r.mill, false);
    const q = await wonQuote(t, r.mill);
    const lineId = q.lines[0]?.id as string;
    const post = (body: unknown, as = t.userId, id = q.id, who = t) =>
      api(who.path(`/quotes/${id}/job/op-time`), { method: "POST", as, json: body });
    // Not won: 409.
    expect(
      (await post({ lineId: open.lines[0]?.id, op: 1, action: "start" }, t.userId, open.id)).status,
    ).toBe(409);
    // Past the part's operations, a line not on the quote, op 0, a fraction, an unknown action,
    // an extra field: 400.
    expect((await post({ lineId, op: 3, action: "start" })).status).toBe(400);
    expect((await post({ lineId: "nope", op: 1, action: "start" })).status).toBe(400);
    expect((await post({ lineId, op: 0, action: "start" })).status).toBe(400);
    expect((await post({ lineId, op: 1.5, action: "start" })).status).toBe(400);
    expect((await post({ lineId, op: 1, action: "pause" })).status).toBe(400);
    expect((await post({ lineId, op: 1, action: "start", userId: "x" })).status).toBe(400);
    // A viewer reads but does not clock: 403.
    const viewer = await addMember(t.orgId, "viewer");
    expect((await post({ lineId, op: 1, action: "start" }, viewer)).status).toBe(403);
    expect((await api(t.path(`/quotes/${q.id}/job/op-time`), { as: viewer })).status).toBe(200);
    // Another shop: 404 on read, clock and delete.
    const other = await setupTenant();
    expect((await post({ lineId, op: 1, action: "start" }, other.userId, q.id, other)).status).toBe(
      404,
    );
    expect(
      (await api(other.path(`/quotes/${q.id}/job/op-time`), { as: other.userId })).status,
    ).toBe(404);
    const mine = await json<OpTimeDto>(post({ lineId, op: 1, action: "start" }));
    const id = mine.entries[0]?.id as string;
    expect(
      (
        await api(other.path(`/quotes/${q.id}/job/op-time/${id}`), {
          method: "DELETE",
          as: other.userId,
        })
      ).status,
    ).toBe(404);
    // A shipped job takes no new clock; a running one can still be stopped.
    await json(
      api(t.path(`/quotes/${q.id}/job`), {
        method: "PUT",
        as: t.userId,
        json: { dueOn: null, quantities: { [lineId]: 10 }, shippedOn: "2026-12-01", opsDone: {} },
      }),
    );
    expect((await post({ lineId, op: 2, action: "start" })).status).toBe(409);
    expect((await post({ lineId, op: 1, action: "stop" })).status).toBe(200);
  });
});

describe("clocked time on the shop load", () => {
  interface LoadDto {
    jobs: {
      id: string;
      hours: number;
      clockedHours: number;
      opsPastQuote: number;
      opsOnMachineNow: number;
    }[];
  }

  it("takes clocked time off operations not marked done, this shop's clocks only", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    const r = await seedRateCard(t);
    const q = await wonQuote(t, r.mill);
    const lineId = q.lines[0]?.id as string;
    // Quantity 10: Op 10 is 140 min, Op 20 is 60 min, 200 min (3.33 h) in all.
    await json(
      api(t.path(`/quotes/${q.id}/job`), {
        method: "PUT",
        as: t.userId,
        json: { dueOn: null, quantities: { [lineId]: 10 }, shippedOn: null, opsDone: {} },
      }),
    );
    const load = async () =>
      (await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }))).jobs.find(
        (j) => j.id === q.id,
      );
    expect(await load()).toMatchObject({ hours: 3.33, clockedHours: 0, opsPastQuote: 0 });

    const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 1, h, m));
    const stretch = (op: number, from: Date, to: Date, orgId = t.orgId) => ({
      id: `ot_${op}_${from.getTime()}_${orgId}`,
      orgId,
      quoteId: q.id,
      lineId,
      op,
      userId: null,
      startedAt: from,
      endedAt: to,
    });
    await testDb()
      .insert(opTimeEntries)
      .values([
        // Op 10: 60 + 30 min of its 140; Op 20: 70 min, past its 60.
        stretch(1, at(8), at(9)),
        stretch(1, at(10), at(10, 30)),
        stretch(2, at(13), at(14, 10)),
        // Another shop's row on this quote (never written by the app) is not counted.
        stretch(1, at(15), at(17), other.orgId),
      ]);
    // Left: 140 - 90 = 50 min on Op 10, nothing on Op 20: 0.83 h. Credited: 90 + 60 = 150 min.
    expect(await load()).toMatchObject({ hours: 0.83, clockedHours: 2.5, opsPastQuote: 1 });

    // Op 10 marked done: its clocked time no longer counts; Op 20 is still flagged.
    await json(
      api(t.path(`/quotes/${q.id}/job`), {
        method: "PUT",
        as: t.userId,
        json: {
          dueOn: null,
          quantities: { [lineId]: 10 },
          shippedOn: null,
          opsDone: { [lineId]: 1 },
        },
      }),
    );
    expect(await load()).toMatchObject({ hours: 0, clockedHours: 1, opsPastQuote: 1 });
  });

  it("counts an operation with a clock running now as in the machine", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const q = await wonQuote(t, r.mill);
    // The mill needs hours a day to be planned (a job that can't be planned holds no machine).
    await json(
      api(t.path(`/shop-load/machines/${r.mill}`), {
        method: "PUT",
        as: t.userId,
        json: { hoursPerDay: 8 },
      }),
    );
    const lineId = q.lines[0]?.id as string;
    await json(
      api(t.path(`/quotes/${q.id}/job`), {
        method: "PUT",
        as: t.userId,
        json: { dueOn: null, quantities: { [lineId]: 10 }, shippedOn: null, opsDone: {} },
      }),
    );
    const load = async () =>
      (await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }))).jobs.find(
        (j) => j.id === q.id,
      );
    const clock = (op: number, action: "start" | "stop") =>
      json(
        api(t.path(`/quotes/${q.id}/job/op-time`), {
          method: "POST",
          as: t.userId,
          json: { lineId, op, action },
        }),
      );
    expect(await load()).toMatchObject({ opsOnMachineNow: 0 });
    // A clock on Op 20 while Op 10 is not marked done is not read as the machine being busy.
    await clock(2, "start");
    expect(await load()).toMatchObject({ opsOnMachineNow: 0 });
    // The clock moves to Op 10 (one clock a member): the part's next operation, in the machine.
    await clock(1, "start");
    expect(await load()).toMatchObject({ opsOnMachineNow: 1 });
    await clock(1, "stop");
    expect(await load()).toMatchObject({ opsOnMachineNow: 0 });
  });
});
