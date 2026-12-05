// Shop load and lead time (services/quotes/shop-load.ts): won quotes not shipped are the open jobs,
// each machine's hours a day turn them into booked days, and a new quote's lead time is planned
// behind them. Saving a job needs a won quote; hours a day need an admin; nothing crosses shops.
import type { QuoteDetailDto } from "@shared/api";
import type { CostInputs } from "@shared/costing";
import { describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

interface LoadDto {
  today: string;
  startOn: string;
  jobs: {
    id: string;
    label: string;
    finishOn: string | null;
    workingDays: number | null;
    hours: number;
    late: boolean;
    problems: string[];
    opsDone?: number;
    opsTotal?: number;
    machineWorkDone?: boolean;
  }[];
  machines: { id: string; hours: number; bookedDays: number; hoursPerDay: number | null }[];
}
interface LeadDto {
  openJobs: number;
  lines: {
    partNumber: string;
    breaks: {
      quantity: number;
      workingDays: number | null;
      hours: number;
      problems: string[];
      text: string | null;
    }[];
  }[];
  order: {
    quantities: { partNumber: string; quantity: number }[];
    machineDays: number | null;
    extraDays: number;
    totalDays: number | null;
    text: string | null;
    problems: string[];
  };
}

async function quote(t: Tenant, partNumber: string, inputs: Partial<CostInputs>, send = true) {
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany: "Acme" } }),
    201,
  );
  await json(
    api(t.path(`/quotes/${q.id}/lines`), {
      method: "POST",
      as: t.userId,
      json: { partNumber, inputs },
    }),
    201,
  );
  if (send) await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
  return json<QuoteDetailDto>(api(t.path(`/quotes/${q.id}`), { as: t.userId }));
}

const win = (t: Tenant, id: string) =>
  json(
    api(t.path(`/quotes/${id}/outcome`), {
      method: "POST",
      as: t.userId,
      json: { outcome: "won", poNumber: "PO-1" },
    }),
  );

const setHours = (t: Tenant, machineId: string, hoursPerDay: number | null, as = t.userId) =>
  api(t.path(`/shop-load/machines/${machineId}`), {
    method: "PUT",
    as,
    json: { hoursPerDay },
  });

const millOp = (machineId: string, setupMinutes: number, cycle: number | null) => ({
  machineId,
  label: "",
  setupMinutes,
  cycleMinutesPerPart: cycle,
});

describe("shop load", () => {
  it("books won quotes on the machines and plans a new quote behind them", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    // Without hours a day, the job is listed but not planned.
    const won = await quote(t, "BRK-1", {
      quantities: [100],
      customerSuppliedMaterial: true,
      material: null,
      operations: [millOp(r.mill, 60, 4.2)],
    });
    await win(t, won.id);
    let load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    expect(load.jobs).toHaveLength(1);
    expect(load.jobs[0]?.problems).toEqual(["Haas VF-2: set its hours per day"]);

    expect((await setHours(t, r.mill, 8)).status).toBe(200);
    load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    // 60 + 100 × 4.2 = 480 min = 8 h = one 8-hour day.
    expect(load.jobs[0]).toMatchObject({ hours: 8, workingDays: 1, problems: [] });
    expect(load.machines.find((m) => m.id === r.mill)).toMatchObject({
      hours: 8,
      bookedDays: 1,
      hoursPerDay: 8,
    });

    // A draft quote: 10 parts at 24 min + 0 setup = 4 h → half a day after the full day booked.
    const draft = await quote(
      t,
      "NEW-1",
      {
        quantities: [10, 40],
        customerSuppliedMaterial: true,
        material: null,
        operations: [millOp(r.mill, 0, 24)],
      },
      false,
    );
    const lead = await json<LeadDto>(
      api(t.path(`/quotes/${draft.id}/lead-time`), { as: t.userId }),
    );
    expect(lead.openJobs).toBe(1);
    // 10 → ends at 1.5 days (day 2); 40 → 16 h = 2 days → ends at 3.0 (day 3).
    expect(lead.lines[0]?.breaks.map((b) => b.workingDays)).toEqual([2, 3]);
    expect(lead.lines[0]?.breaks[0]?.text).toBe("1 week ARO");

    // The won quote's own lead time leaves itself out of the backlog.
    const own = await json<LeadDto>(api(t.path(`/quotes/${won.id}/lead-time`), { as: t.userId }));
    expect(own.openJobs).toBe(0);
    expect(own.lines[0]?.breaks[0]?.workingDays).toBe(1);

    // Shipped: it leaves the load.
    const saved = await json<{ shippedOn: string | null }>(
      api(t.path(`/quotes/${won.id}/job`), {
        method: "PUT",
        as: t.userId,
        json: { dueOn: "2026-12-18", shippedOn: "2026-12-10" },
      }),
    );
    expect(saved.shippedOn).toBe("2026-12-10");
    load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    expect(load.jobs).toHaveLength(0);
    expect(load.machines.find((m) => m.id === r.mill)?.hours).toBe(0);
  });

  it("plans the whole quote as one order, adds the typed days, and refuses a bad count", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    await setHours(t, r.mill, 8);
    const material = { customerSuppliedMaterial: true, material: null };
    // NEW-1 at its largest break: 40 x 24 min = 16 h (2 mill days); NEW-2: 20 x 24 min = 8 h.
    const draft = await quote(
      t,
      "NEW-1",
      { quantities: [10, 40], ...material, operations: [millOp(r.mill, 0, 24)] },
      false,
    );
    await json(
      api(t.path(`/quotes/${draft.id}/lines`), {
        method: "POST",
        as: t.userId,
        json: {
          partNumber: "NEW-2",
          inputs: { quantities: [20], ...material, operations: [millOp(r.mill, 0, 24)] },
        },
      }),
      201,
    );
    const lead = await json<LeadDto>(
      api(t.path(`/quotes/${draft.id}/lead-time?extra=3`), { as: t.userId }),
    );
    // Alone, each part looks done in 2 and 1 days; on the one mill together, 3.
    expect(lead.lines.map((l) => l.breaks.at(-1)?.workingDays)).toEqual([2, 1]);
    expect(lead.order).toMatchObject({
      quantities: [
        { partNumber: "NEW-1", quantity: 40 },
        { partNumber: "NEW-2", quantity: 20 },
      ],
      machineDays: 3,
      extraDays: 3,
      totalDays: 6,
      text: "2 weeks ARO",
      problems: [],
    });
    // No extra: machine days only.
    const plain = await json<LeadDto>(
      api(t.path(`/quotes/${draft.id}/lead-time`), { as: t.userId }),
    );
    expect(plain.order).toMatchObject({ totalDays: 3, text: "1 week ARO" });
    for (const bad of ["-1", "61", "1.5", "abc", "1e1"])
      expect(
        (await api(t.path(`/quotes/${draft.id}/lead-time?extra=${bad}`), { as: t.userId })).status,
      ).toBe(400);
    // The card's button saves the text through the quote's own PATCH.
    const saved = await json<QuoteDetailDto>(
      api(t.path(`/quotes/${draft.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { leadTimeText: lead.order.text },
      }),
    );
    expect(saved.leadTimeText).toBe("2 weeks ARO");
  });

  it("asks for the quantity ordered on a multi-break win, and takes the saved one", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    await setHours(t, r.mill, 8);
    const q = await quote(t, "SPC-220", {
      quantities: [10, 100],
      customerSuppliedMaterial: true,
      material: null,
      operations: [millOp(r.mill, 0, 4.8)],
    });
    await win(t, q.id);
    let load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    expect(load.jobs[0]?.problems).toEqual(["SPC-220: save the quantity ordered"]);
    const lineId = q.lines[0]?.id as string;
    await json(
      api(t.path(`/quotes/${q.id}/job`), {
        method: "PUT",
        as: t.userId,
        json: { quantities: { [lineId]: 100 } },
      }),
    );
    load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    // 100 × 4.8 = 480 min = 8 h.
    expect(load.jobs[0]).toMatchObject({ hours: 8, problems: [] });
  });

  it("records operations done: shop load plans only the rest, and refuses a count past the part's", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    await setHours(t, r.mill, 8);
    const lathe = await json<{ id: string }>(
      api(t.path("/rate-card/machines"), {
        method: "POST",
        as: t.userId,
        json: { name: "Okuma LB3000", kind: "lathe", hourlyRateCents: 8_500 },
      }),
      201,
    );
    await setHours(t, lathe.id, 8);
    // Mill 60 + 100 x 4.2 = 8 h, then the lathe 100 x 2.4 = 4 h.
    const q = await quote(t, "BRK-2", {
      quantities: [100],
      customerSuppliedMaterial: true,
      material: null,
      operations: [millOp(r.mill, 60, 4.2), millOp(lathe.id, 0, 2.4)],
    });
    await win(t, q.id);
    const lineId = q.lines[0]?.id as string;
    let load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    expect(load.jobs[0]).toMatchObject({ hours: 12, workingDays: 2, opsDone: 0, opsTotal: 2 });

    const put = (body: unknown, as = t.userId) =>
      api(t.path(`/quotes/${q.id}/job`), { method: "PUT", as, json: body });
    expect((await put({ dueOn: "2026-12-18", opsDone: { [lineId]: 1 } })).status).toBe(200);
    const saved = await json<{ opsDone: Record<string, number>; dueOn: string | null }>(
      api(t.path(`/quotes/${q.id}/job`), { as: t.userId }),
    );
    expect(saved).toMatchObject({ dueOn: "2026-12-18", opsDone: { [lineId]: 1 } });
    load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    expect(load.jobs[0]).toMatchObject({ hours: 4, workingDays: 1, opsDone: 1, problems: [] });
    expect(load.machines.find((m) => m.id === r.mill)).toMatchObject({ hours: 0 });

    // All done: off the machines, still open until shipped.
    await put({ dueOn: "2026-12-18", opsDone: { [lineId]: 2 } });
    load = await json<LoadDto>(api(t.path("/shop-load"), { as: t.userId }));
    expect(load.jobs[0]).toMatchObject({ machineWorkDone: true, hours: 0, finishOn: null });
    // 0 clears it and is not stored.
    await put({ dueOn: "2026-12-18", opsDone: { [lineId]: 0 } });
    expect(
      (await json<{ opsDone: object }>(api(t.path(`/quotes/${q.id}/job`), { as: t.userId })))
        .opsDone,
    ).toEqual({});

    // More operations than the part has, a fraction, a line not on the quote, a viewer.
    expect((await put({ opsDone: { [lineId]: 3 } })).status).toBe(400);
    expect((await put({ opsDone: { [lineId]: 1.5 } })).status).toBe(400);
    expect((await put({ opsDone: { nope: 1 } })).status).toBe(400);
    const viewer = await addMember(t.orgId, "viewer");
    expect((await put({ opsDone: { [lineId]: 1 } }, viewer)).status).toBe(403);
  });

  it("records one part's operations from the traveler's code page, keeping the rest of the job", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    await setHours(t, r.mill, 8);
    const q = await json<QuoteDetailDto>(
      api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany: "Acme" } }),
      201,
    );
    for (const partNumber of ["A-1", "B-2"]) {
      await json(
        api(t.path(`/quotes/${q.id}/lines`), {
          method: "POST",
          as: t.userId,
          json: {
            partNumber,
            inputs: {
              quantities: [10, 20],
              customerSuppliedMaterial: true,
              material: null,
              operations: [millOp(r.mill, 30, 3), millOp(r.mill, 0, 3), millOp(r.mill, 0, 3)],
            },
          },
        }),
        201,
      );
    }
    await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
    const sent = await json<QuoteDetailDto>(api(t.path(`/quotes/${q.id}`), { as: t.userId }));
    const [a, b] = sent.lines.map((l) => l.id) as [string, string];
    const opsDone = (lineId: string, n: unknown, as = t.userId, id = q.id, who = t) =>
      api(who.path(`/quotes/${id}/job/ops-done`), {
        method: "PUT",
        as,
        json: { lineId, opsDone: n },
      });
    // Not won yet.
    expect((await opsDone(a, 1)).status).toBe(409);
    await win(t, q.id);
    // The office saved the due date, quantities, the shipped day and B's first operation.
    const office = {
      dueOn: "2026-12-18",
      quantities: { [a]: 10, [b]: 20 },
      shippedOn: null,
      opsDone: { [b]: 1 },
    };
    expect(
      (await api(t.path(`/quotes/${q.id}/job`), { method: "PUT", as: t.userId, json: office }))
        .status,
    ).toBe(200);
    // The floor scans A's Op 20: only A's count changes.
    const after = await json<typeof office>(opsDone(a, 2));
    expect(after).toEqual({ ...office, opsDone: { [b]: 1, [a]: 2 } });
    // Back to none: 0 is not stored, B is untouched.
    expect(await json<typeof office>(opsDone(a, 0))).toMatchObject({ opsDone: { [b]: 1 } });
    // An estimator records; past the part's operations, a fraction, a line not on the quote,
    // extra fields: 400; a viewer: 403; another shop: 404.
    const estimator = await addMember(t.orgId, "estimator");
    expect((await opsDone(a, 3, estimator)).status).toBe(200);
    expect((await opsDone(a, 4)).status).toBe(400);
    expect((await opsDone(a, 1.5)).status).toBe(400);
    expect((await opsDone("nope", 1)).status).toBe(400);
    expect(
      (
        await api(t.path(`/quotes/${q.id}/job/ops-done`), {
          method: "PUT",
          as: t.userId,
          json: { lineId: a, opsDone: 1, dueOn: null },
        })
      ).status,
    ).toBe(400);
    const viewer = await addMember(t.orgId, "viewer");
    expect((await opsDone(a, 1, viewer)).status).toBe(403);
    const other = await setupTenant();
    expect((await opsDone(a, 1, other.userId, q.id, other)).status).toBe(404);
    expect(
      (await json<typeof office>(api(t.path(`/quotes/${q.id}/job`), { as: t.userId }))).opsDone,
    ).toEqual({ [b]: 1, [a]: 3 });
  });

  it("refuses a job on a quote not won, bad input, the wrong roles and another shop", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const sent = await quote(t, "P-1", {
      quantities: [1],
      customerSuppliedMaterial: true,
      material: null,
      operations: [millOp(r.mill, 10, 1)],
    });
    const put = (id: string, body: unknown, as = t.userId) =>
      api(t.path(`/quotes/${id}/job`), { method: "PUT", as, json: body });
    expect((await put(sent.id, { dueOn: "2026-12-18" })).status).toBe(409);
    await win(t, sent.id);
    expect((await put(sent.id, { dueOn: "2026-02-30" })).status).toBe(400);
    expect((await put(sent.id, { quantities: { nope: 3 } })).status).toBe(400);
    expect((await put(sent.id, { dueOn: "2026-12-18", extra: 1 })).status).toBe(400);

    const viewer = await addMember(t.orgId, "viewer");
    expect((await put(sent.id, { dueOn: "2026-12-18" }, viewer)).status).toBe(403);
    expect((await api(t.path("/shop-load"), { as: viewer })).status).toBe(200);
    const estimator = await addMember(t.orgId, "estimator");
    expect((await setHours(t, r.mill, 8, estimator)).status).toBe(403);
    expect((await setHours(t, r.mill, 30)).status).toBe(400);
    expect((await setHours(t, r.mill, 0)).status).toBe(400);

    const other = await setupTenant();
    const theirs = await seedRateCard(other);
    // Another shop's machine and quote are not found from this shop.
    expect((await setHours(t, theirs.mill, 8)).status).toBe(404);
    expect((await api(other.path(`/quotes/${sent.id}/job`), { as: other.userId })).status).toBe(
      404,
    );
    expect(
      (await api(other.path(`/quotes/${sent.id}/lead-time`), { as: other.userId })).status,
    ).toBe(404);
    expect(
      (
        await api(other.path(`/quotes/${sent.id}/job`), {
          method: "PUT",
          as: other.userId,
          json: { dueOn: "2026-12-18" },
        })
      ).status,
    ).toBe(404);
    // And another shop's load never shows this shop's job.
    const theirLoad = await json<LoadDto>(api(other.path("/shop-load"), { as: other.userId }));
    expect(theirLoad.jobs).toHaveLength(0);
  });
});

describe("days the shop is closed", () => {
  type Closed = { closedDays: { day: string; name: string }[] };
  const addDays = (t: Tenant, days: unknown, as = t.userId) =>
    api(t.path("/shop-load/closed-days"), { method: "POST", as, json: { days } });

  it("skips them in the load and the lead time, admins only, per shop", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    expect((await setHours(t, r.mill, 8)).status).toBe(200);
    const draft = await quote(
      t,
      "NEW-1",
      {
        quantities: [20],
        customerSuppliedMaterial: true,
        material: null,
        operations: [millOp(r.mill, 0, 24)], // 480 min: one mill day
      },
      false,
    );
    const before = await json<LoadDto & Closed>(api(t.path("/shop-load"), { as: t.userId }));
    expect(before.closedDays).toEqual([]);
    const lead = () =>
      json<LeadDto & { order: { shipOn: string | null; closedDays: string[] } }>(
        api(t.path(`/quotes/${draft.id}/lead-time?extra=2`), { as: t.userId }),
      );
    const open = await lead();
    expect(open.order).toMatchObject({ machineDays: 1, totalDays: 3, closedDays: [] });

    // Close the first working day: everything starts the next one.
    const first = before.startOn;
    const added = await json<Closed>(addDays(t, [{ day: first, name: "Shutdown" }]));
    expect(added.closedDays).toEqual([{ day: first, name: "Shutdown" }]);
    const after = await json<LoadDto & Closed>(api(t.path("/shop-load"), { as: t.userId }));
    expect(after.startOn > first).toBe(true);
    const closed = await lead();
    expect(closed.order).toMatchObject({ machineDays: 1, totalDays: 3 });
    expect((closed.order.shipOn ?? "") > (open.order.shipOn ?? "")).toBe(true);
    expect(closed.order.closedDays).toEqual([first]);

    // Adding the same day again keeps its name; a day twice in one request is added once.
    const again = await json<Closed>(
      addDays(t, [
        { day: first, name: "Other name" },
        { day: "2027-12-24", name: "Christmas Eve" },
        { day: "2027-12-24", name: "Christmas Eve" },
      ]),
    );
    expect(again.closedDays).toEqual([
      { day: first, name: "Shutdown" },
      { day: "2027-12-24", name: "Christmas Eve" },
    ]);

    // Bad input, roles and other shops.
    expect((await addDays(t, [{ day: "2027-02-30", name: "x" }])).status).toBe(400);
    expect((await addDays(t, [{ day: "2027-03-01", name: " " }])).status).toBe(400);
    expect((await addDays(t, [])).status).toBe(400);
    const estimator = await addMember(t.orgId, "estimator");
    expect((await addDays(t, [{ day: "2027-03-01", name: "x" }], estimator)).status).toBe(403);
    expect(
      (await api(t.path("/shop-load/closed-days/2027-12-24"), { method: "DELETE", as: estimator }))
        .status,
    ).toBe(403);
    const other = await setupTenant();
    const theirs = await json<LoadDto & Closed>(
      api(other.path("/shop-load"), { as: other.userId }),
    );
    expect(theirs.closedDays).toEqual([]);
    expect(
      (
        await api(other.path("/shop-load/closed-days/2027-12-24"), {
          method: "DELETE",
          as: other.userId,
        })
      ).status,
    ).toBe(404);

    // Delete: by day; a bad or unknown day is refused.
    expect(
      (await api(t.path("/shop-load/closed-days/24-12-2027"), { method: "DELETE", as: t.userId }))
        .status,
    ).toBe(400);
    const left = await json<Closed>(
      api(t.path("/shop-load/closed-days/2027-12-24"), { method: "DELETE", as: t.userId }),
    );
    expect(left.closedDays.map((d) => d.day)).toEqual([first]);
    expect(
      (await api(t.path("/shop-load/closed-days/2027-12-24"), { method: "DELETE", as: t.userId }))
        .status,
    ).toBe(404);
  });

  it("refuses a request that would pass 200 days, as a whole", async () => {
    const t = await setupTenant();
    const day = (i: number) =>
      new Date(Date.UTC(2030, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
    for (let b = 0; b < 4; b += 1)
      await json(
        addDays(
          t,
          Array.from({ length: 50 }, (_, i) => ({ day: day(b * 50 + i), name: "Closed" })),
        ),
      );
    const res = await addDays(t, [{ day: "2031-06-01", name: "One more" }]);
    expect(res.status).toBe(400);
    const load = await json<Closed>(api(t.path("/shop-load"), { as: t.userId }));
    expect(load.closedDays).toHaveLength(200);
  });
});

describe("shift start", () => {
  type Shift = { shiftStart: string | null; hoursGone: number };
  const setShift = (t: Tenant, shiftStart: unknown, as = t.userId) =>
    api(t.path("/shop-load/shift-start"), { method: "PUT", as, json: { shiftStart } });

  it("takes the hours of today already past off the plan, admins only, per shop", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    expect((await setHours(t, r.mill, 8)).status).toBe(200);
    const draft = await quote(
      t,
      "NEW-1",
      {
        quantities: [20],
        customerSuppliedMaterial: true,
        material: null,
        operations: [millOp(r.mill, 0, 24)], // 480 min: one mill day
      },
      false,
    );
    const load = () => json<LoadDto & Shift>(api(t.path("/shop-load"), { as: t.userId }));
    const lead = () =>
      json<LeadDto>(api(t.path(`/quotes/${draft.id}/lead-time`), { as: t.userId }));
    const before = await load();
    expect(before).toMatchObject({ shiftStart: null, hoursGone: 0 });
    expect((await lead()).order.machineDays).toBe(1);

    // Midnight on the shop's clock (UTC, no zone saved): every hour of today so far is gone.
    expect(await json<{ shiftStart: string }>(setShift(t, "0:00"))).toEqual({
      shiftStart: "00:00",
    });
    const after = await load();
    expect(after.shiftStart).toBe("00:00");
    const order = (await lead()).order;
    if (after.startOn === after.today) {
      const now = new Date();
      const expected = now.getUTCHours() + now.getUTCMinutes() / 60;
      expect(Math.abs(after.hoursGone - expected)).toBeLessThan(0.05);
      // One mill day of work from any hour after midnight runs into tomorrow.
      if (after.hoursGone > 0) expect(order.machineDays).toBe(2);
    } else {
      // A weekend or closed day: the plan starts at the next working day's start.
      expect(after.hoursGone).toBe(0);
      expect(order.machineDays).toBe(1);
    }

    // Bad input, roles and other shops.
    expect((await setShift(t, "25:00")).status).toBe(400);
    expect((await setShift(t, "7am")).status).toBe(400);
    expect((await setShift(t, 7)).status).toBe(400);
    const estimator = await addMember(t.orgId, "estimator");
    expect((await setShift(t, "07:00", estimator)).status).toBe(403);
    const other = await setupTenant();
    const theirs = await json<Shift>(api(other.path("/shop-load"), { as: other.userId }));
    expect(theirs.shiftStart).toBeNull();

    // Cleared: today counts in full again.
    expect(await json(setShift(t, null))).toEqual({ shiftStart: null });
    expect(await load()).toMatchObject({ shiftStart: null, hoursGone: 0 });
    expect((await lead()).order.machineDays).toBe(1);
  });
});
