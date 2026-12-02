// Clocked cycle times averaged over several won jobs of the part (services/quotes/history.ts,
// shared/op-time.ts `averagedClockedCycles`): the part history shows each operation's pooled cycle
// time, and "Use average of N jobs" copies a line with those figures. Only won, clocked, finished
// operations count; nothing across shops.
import type { PartHistoryDto, QuoteDetailDto } from "@shared/api";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { opTimeEntries } from "../../src/worker/db/schema";
import { addMember, api, json, seedRateCard, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const op = (machineId: string, setupMinutes: number, cycleMinutesPerPart: number) => ({
  machineId,
  label: "",
  setupMinutes,
  cycleMinutesPerPart,
});

async function quoteWithLine(t: Tenant, quantity: number, operations: unknown[]) {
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
        inputs: {
          quantities: [quantity],
          customerSuppliedMaterial: true,
          material: null,
          operations,
        },
      },
    }),
    201,
  );
  return { quoteId: withLine.id, lineId: withLine.lines.at(-1)?.id as string };
}

/** A won job of `quantity` parts with Op 10 clocked for `minutes` and marked done. */
async function wonClockedJob(t: Tenant, mill: string, quantity: number, minutes: number) {
  const j = await quoteWithLine(t, quantity, [op(mill, 60, 8), op(mill, 30, 3)]);
  await json(api(t.path(`/quotes/${j.quoteId}/send`), { method: "POST", as: t.userId }));
  await json(
    api(t.path(`/quotes/${j.quoteId}/outcome`), {
      method: "POST",
      as: t.userId,
      json: { outcome: "won", poNumber: `PO-${quantity}` },
    }),
  );
  const d = await json<{ entries: { id: string }[] }>(
    api(t.path(`/quotes/${j.quoteId}/job/op-time`), {
      method: "POST",
      as: t.userId,
      json: { lineId: j.lineId, op: 1, action: "start" },
    }),
  );
  const start = Date.UTC(2026, 11, 1, 8, 0);
  await testDb()
    .update(opTimeEntries)
    .set({ startedAt: new Date(start), endedAt: new Date(start + minutes * 60_000) })
    .where(eq(opTimeEntries.id, d.entries[0]?.id as string));
  await json(
    api(t.path(`/quotes/${j.quoteId}/job`), {
      method: "PUT",
      as: t.userId,
      json: {
        dueOn: null,
        quantities: { [j.lineId]: quantity },
        shippedOn: null,
        opsDone: { [j.lineId]: 1 },
      },
    }),
  );
  return j;
}

describe("clocked cycle times averaged over won jobs", () => {
  it("pools the part's won jobs and copies the average onto the next quote", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    // Job A: 25 parts, Op 10 clocked 255 min: (255 - 60) / 25 = 7.8 min a part.
    const a = await wonClockedJob(t, r.mill, 25, 255);
    const now = await quoteWithLine(t, 50, []);
    const history = () =>
      json<PartHistoryDto>(
        api(t.path(`/quotes/${now.quoteId}/lines/${now.lineId}/history`), { as: t.userId }),
      );
    const copy = (sourceLineId: string, as = t.userId) =>
      api(t.path(`/quotes/${now.quoteId}/lines/${now.lineId}/copy-from`), {
        method: "POST",
        as,
        json: { sourceLineId, cycleTimes: "averaged" },
      });

    // One job: the average is that job's figure, and the page offers no "average" button (< 2).
    let h = await history();
    expect(h.items[0]?.operations[0]?.averaged).toEqual({
      cycleMinutesPerPart: 7.8,
      jobs: 1,
      starts: 25,
    });
    expect(h.items[0]?.averagedJobs).toBe(1);

    // Job B: 100 parts, Op 10 clocked 660 min. Pooled: (195 + 600) / 125 = 6.36 min a part.
    const b = await wonClockedJob(t, r.mill, 100, 660);
    // A lost quote of the part is never pooled.
    await quoteWithLine(t, 10, [op(r.mill, 60, 1)]);
    // Another shop's won job of the same part number is never pooled.
    const other = await setupTenant();
    const or = await seedRateCard(other);
    await wonClockedJob(other, or.mill, 10, 70);

    h = await history();
    const won = h.items.filter((i) => i.status === "won");
    expect(won).toHaveLength(2);
    for (const item of won) {
      expect(item.operations[0]?.averaged).toEqual({
        cycleMinutesPerPart: 6.36,
        jobs: 2,
        starts: 125,
      });
      // Op 20 never clocked on either job.
      expect(item.operations[1]?.averaged).toBeNull();
      expect(item.averagedJobs).toBe(2);
    }

    // A viewer cannot copy.
    const viewer = await addMember(t.orgId, "viewer");
    expect((await copy(a.lineId, viewer)).status).toBe(403);

    // The copy takes 6.36 for Op 10 and keeps Op 20 as quoted, from either won line.
    for (const source of [a.lineId, b.lineId]) {
      const q = await json<QuoteDetailDto>(copy(source));
      const line = q.lines.find((l) => l.id === now.lineId);
      expect(line?.inputs.operations.map((o) => [o.setupMinutes, o.cycleMinutesPerPart])).toEqual([
        [60, 6.36],
        [30, 3],
      ]);
      expect(line?.inputs.quantities).toEqual([50]);
    }

    // Another shop asking with this shop's line id: 404.
    const theirs = await quoteWithLine(other, 5, []);
    expect(
      (
        await api(other.path(`/quotes/${theirs.quoteId}/lines/${theirs.lineId}/copy-from`), {
          method: "POST",
          as: other.userId,
          json: { sourceLineId: a.lineId, cycleTimes: "averaged" },
        })
      ).status,
    ).toBe(404);
  });

  it("409s when no won job clocked the source line's operations", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const open = await quoteWithLine(t, 10, [op(r.mill, 60, 8)]);
    const now = await quoteWithLine(t, 10, []);
    const res = await api(t.path(`/quotes/${now.quoteId}/lines/${now.lineId}/copy-from`), {
      method: "POST",
      as: t.userId,
      json: { sourceLineId: open.lineId, cycleTimes: "averaged" },
    });
    expect(res.status).toBe(409);
    const h = await json<PartHistoryDto>(
      api(t.path(`/quotes/${now.quoteId}/lines/${now.lineId}/history`), { as: t.userId }),
    );
    expect(h.items[0]?.operations[0]?.averaged).toBeNull();
    expect(h.items[0]?.averagedJobs).toBe(0);
  });
});
