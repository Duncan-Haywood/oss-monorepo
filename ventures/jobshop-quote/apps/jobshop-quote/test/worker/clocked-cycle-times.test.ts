// Clocked cycle times on the next quote of the same part (services/quotes/history.ts and
// op-time.ts): the part history shows what each operation of a won job ran at by the time clock,
// and "Use clocked cycle times" copies the won line with those cycle times. Only a finished
// operation (marked done, no clock running) counts; nothing across shops.
import type { PartHistoryDto, QuoteDetailDto } from "@shared/api";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { opTimeEntries } from "../../src/worker/db/schema";
import { addMember, api, json, seedRateCard, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

async function quoteWithLine(t: Tenant, operations: unknown[]) {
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
        inputs: { quantities: [25], customerSuppliedMaterial: true, material: null, operations },
      },
    }),
    201,
  );
  return { quote: withLine, lineId: withLine.lines.at(-1)?.id as string };
}

const op = (machineId: string, setupMinutes: number, cycleMinutesPerPart: number) => ({
  machineId,
  label: "",
  setupMinutes,
  cycleMinutesPerPart,
});

describe("clocked cycle times", () => {
  it("shows what a won job ran at and copies it onto the next quote of the part", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    // Op 10: 60 min setup + 8 min a part; Op 20: 30 + 3.
    const past = await quoteWithLine(t, [op(r.mill, 60, 8), op(r.mill, 30, 3)]);
    await json(api(t.path(`/quotes/${past.quote.id}/send`), { method: "POST", as: t.userId }));
    await json(
      api(t.path(`/quotes/${past.quote.id}/outcome`), {
        method: "POST",
        as: t.userId,
        json: { outcome: "won", poNumber: "PO-1" },
      }),
    );
    const now = await quoteWithLine(t, []);
    const history = () =>
      json<PartHistoryDto>(
        api(t.path(`/quotes/${now.quote.id}/lines/${now.lineId}/history`), { as: t.userId }),
      );
    const copy = (cycleTimes: "quoted" | "clocked", as = t.userId) =>
      api(t.path(`/quotes/${now.quote.id}/lines/${now.lineId}/copy-from`), {
        method: "POST",
        as,
        json: { sourceLineId: past.lineId, cycleTimes },
      });

    // Won but never clocked: every operation "not clocked", no button's worth, a clocked copy 409s.
    let h = await history();
    expect(h.items[0]?.clockedOps).toBe(0);
    expect(h.items[0]?.operations.map((o) => o.clocked)).toEqual([
      { cycleMinutesPerPart: null, gap: "not-clocked" },
      { cycleMinutesPerPart: null, gap: "not-clocked" },
    ]);
    expect((await copy("clocked")).status).toBe(409);

    // Clock both operations, then set Op 10's stretch to 4 h 15 min and Op 20's to 1 h 40 min.
    const clock = (o: number, action: "start" | "stop") =>
      json<{ entries: { id: string; op: number }[] }>(
        api(t.path(`/quotes/${past.quote.id}/job/op-time`), {
          method: "POST",
          as: t.userId,
          json: { lineId: past.lineId, op: o, action },
        }),
      );
    await clock(1, "start");
    const d = await clock(2, "start");
    const at = (h0: number, m0: number, h1: number, m1: number) => ({
      startedAt: new Date(Date.UTC(2026, 11, 1, h0, m0)),
      endedAt: new Date(Date.UTC(2026, 11, 1, h1, m1)),
    });
    const id = (o: number) => d.entries.find((e) => e.op === o)?.id as string;
    await testDb()
      .update(opTimeEntries)
      .set(at(8, 0, 12, 15))
      .where(eq(opTimeEntries.id, id(1)));
    // Op 20 still running: not taken even once done.
    await testDb()
      .update(opTimeEntries)
      .set({ startedAt: new Date(Date.UTC(2026, 11, 1, 13, 0)) })
      .where(eq(opTimeEntries.id, id(2)));
    // 25 ordered, Op 10 marked done.
    const job = (opsDone: number) =>
      json(
        api(t.path(`/quotes/${past.quote.id}/job`), {
          method: "PUT",
          as: t.userId,
          json: {
            dueOn: null,
            quantities: { [past.lineId]: 25 },
            shippedOn: null,
            opsDone: { [past.lineId]: opsDone },
          },
        }),
      );
    await job(1);
    h = await history();
    // Op 10: (255 - 60) / 25 = 7.8 min a part.
    expect(h.items[0]?.operations[0]?.clocked).toEqual({
      cycleMinutesPerPart: 7.8,
      clockedMinutes: 255,
      starts: 25,
    });
    expect(h.items[0]?.operations[1]?.clocked).toEqual({
      cycleMinutesPerPart: null,
      gap: "running",
    });
    expect(h.items[0]?.clockedOps).toBe(1);

    // Stop Op 20 at 1 h 40 min: clocked, but not marked done yet.
    await clock(2, "stop");
    await testDb()
      .update(opTimeEntries)
      .set(at(13, 0, 14, 40))
      .where(eq(opTimeEntries.id, id(2)));
    h = await history();
    expect(h.items[0]?.operations[1]?.clocked).toEqual({
      cycleMinutesPerPart: null,
      gap: "not-done",
    });
    await job(2);
    h = await history();
    // Op 20: (100 - 30) / 25 = 2.8 min a part.
    expect(h.items[0]?.operations[1]?.clocked).toMatchObject({ cycleMinutesPerPart: 2.8 });
    expect(h.items[0]?.clockedOps).toBe(2);

    // A viewer sees the history but cannot copy.
    const viewer = await addMember(t.orgId, "viewer");
    expect((await copy("clocked", viewer)).status).toBe(403);

    // "Use these inputs" keeps the quoted cycle times; "Use clocked cycle times" takes the clocked.
    let q = await json<QuoteDetailDto>(copy("quoted"));
    expect(q.lines[0]?.inputs.operations.map((o) => o.cycleMinutesPerPart)).toEqual([8, 3]);
    q = await json<QuoteDetailDto>(copy("clocked"));
    const line = q.lines.find((l) => l.id === now.lineId);
    expect(line?.inputs.operations.map((o) => [o.setupMinutes, o.cycleMinutesPerPart])).toEqual([
      [60, 7.8],
      [30, 2.8],
    ]);
    // An unknown mode is a 400.
    expect(
      (
        await api(t.path(`/quotes/${now.quote.id}/lines/${now.lineId}/copy-from`), {
          method: "POST",
          as: t.userId,
          json: { sourceLineId: past.lineId, cycleTimes: "guessed" },
        })
      ).status,
    ).toBe(400);

    // Another shop's line is a 404 whichever cycle times are asked for.
    const other = await setupTenant();
    await seedRateCard(other);
    const theirs = await quoteWithLine(other, []);
    expect(
      (
        await api(other.path(`/quotes/${theirs.quote.id}/lines/${theirs.lineId}/copy-from`), {
          method: "POST",
          as: other.userId,
          json: { sourceLineId: past.lineId, cycleTimes: "clocked" },
        })
      ).status,
    ).toBe(404);
  });

  it("an open (not won) quote of the part carries no clocked figures", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    await quoteWithLine(t, [op(r.mill, 60, 8)]);
    const now = await quoteWithLine(t, []);
    const h = await json<PartHistoryDto>(
      api(t.path(`/quotes/${now.quote.id}/lines/${now.lineId}/history`), { as: t.userId }),
    );
    expect(h.items[0]?.operations[0]?.clocked).toBeNull();
    expect(h.items[0]?.clockedOps).toBe(0);
  });
});
