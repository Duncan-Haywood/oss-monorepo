// ISO 9001 quality objectives (6.2): the register, monthly results, the management review's
// "Quality objectives" input filling itself from them, retire-not-delete, the CSV, the plan gate,
// roles and tenants.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

const day = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
const thisMonth = day(0).slice(0, 7);
function monthsAgo(n: number) {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

interface Objective {
  id: string;
  title: string;
  retiredOn: string | null;
  results: { month: string; value: number; note: string; correctiveActionRef?: string }[];
  standing: { met: number; recorded: number; missing: string[]; latest: { month: string } | null };
}

const body = (over: Record<string, unknown> = {}) => ({
  title: "On-time delivery",
  measure: "Orders shipped by the promised date / orders shipped",
  unit: "%",
  direction: "at_least",
  target: 95,
  owner: "Dana",
  startMonth: monthsAgo(3),
  ...over,
});
const create = (t: Tenant, b: unknown, as = t.userId) =>
  api(path(t, "/quality-objectives"), { method: "POST", as, json: b });
const setResult = (t: Tenant, id: string, month: string, value: number, as = t.userId) =>
  api(path(t, `/quality-objectives/${id}/results/${month}`), {
    method: "PUT",
    as,
    json: { value, note: "" },
  });
const list = (t: Tenant, as = t.userId) =>
  json<{ items: Objective[] }>(api(path(t, "/quality-objectives"), { as }));

describe("quality objectives", () => {
  it("records monthly results and fills the management review's objectives input", async () => {
    const t = await setupTenant();
    const o = await json<Objective>(create(t, body()), 201);
    await json(setResult(t, o.id, monthsAgo(3), 97));
    await json(setResult(t, o.id, monthsAgo(2), 91));
    // Corrected: the later write for a month wins.
    const fixed = await json<Objective>(setResult(t, o.id, monthsAgo(2), 92));
    expect(fixed.results.map((r) => [r.month, r.value])).toEqual([
      [monthsAgo(3), 97],
      [monthsAgo(2), 92],
    ]);
    expect(fixed.standing).toMatchObject({ met: 1, recorded: 2, missing: [monthsAgo(1)] });

    // A month not yet started, and a month before the objective's first, are refused.
    expect((await setResult(t, o.id, monthsAgo(-1), 99)).status).toBe(400);
    expect((await setResult(t, o.id, monthsAgo(4), 99)).status).toBe(400);
    // The first month cannot move past a recorded result.
    const late = await api(path(t, `/quality-objectives/${o.id}`), {
      method: "PATCH",
      as: t.userId,
      json: { startMonth: thisMonth },
    });
    expect(late.status).toBe(400);

    const review = await json<{ facts: Record<string, string[]>; problems: string[] }>(
      api(path(t, "/reviews"), { method: "POST", as: t.userId, json: { heldOn: day(0) } }),
      201,
    );
    expect(review.facts.objectives?.[0]).toBe(
      "1 quality objective tracked in the period; 0 of 1 met the target in the latest month recorded.",
    );
    expect(review.facts.objectives?.[1]).toContain("met in 1 of 2 months recorded");
    expect(review.problems.some((p) => p.startsWith("Quality objectives"))).toBe(false);

    const csv = await api(path(t, "/quality-objectives/export.csv"), { as: t.userId });
    expect(csv.status).toBe(200);
    expect(csv.headers.get("Content-Type")).toContain("text/csv");
    expect((await csv.text()).trim().split("\r\n")).toHaveLength(3);
  });

  it("retires an objective with results instead of deleting it", async () => {
    const t = await setupTenant();
    const o = await json<Objective>(create(t, body()), 201);
    await json(setResult(t, o.id, monthsAgo(1), 96));
    const del = await api(path(t, `/quality-objectives/${o.id}`), {
      method: "DELETE",
      as: t.userId,
    });
    expect(del.status).toBe(409);
    const retired = await json<Objective>(
      api(path(t, `/quality-objectives/${o.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { retiredOn: day(0) },
      }),
    );
    expect(retired.retiredOn).toBe(day(0));
    // Removing the last result makes it deletable.
    await json(
      api(path(t, `/quality-objectives/${o.id}/results/${monthsAgo(1)}`), {
        method: "DELETE",
        as: t.userId,
      }),
    );
    await json(api(path(t, `/quality-objectives/${o.id}`), { method: "DELETE", as: t.userId }));
    expect((await list(t)).items).toEqual([]);
  });

  it("raises a corrective action after two months missed running, once, and links it back", async () => {
    const t = await setupTenant();
    const o = await json<Objective>(create(t, body()), 201);
    const raise = (as = t.userId) =>
      api(path(t, `/quality-objectives/${o.id}/corrective-action`), {
        method: "POST",
        as,
        json: { dueOn: day(30) },
      });
    await json(setResult(t, o.id, monthsAgo(3), 97));
    await json(setResult(t, o.id, monthsAgo(2), 91));
    // One miss is not yet a run.
    expect((await raise()).status).toBe(409);
    await json(
      api(path(t, `/quality-objectives/${o.id}/results/${monthsAgo(1)}`), {
        method: "PUT",
        as: t.userId,
        json: { value: 88, note: "two late POs" },
      }),
    );
    const before = await list(t);
    expect(
      (before.items[0] as unknown as { standing: { missedRun: string[] } }).standing.missedRun,
    ).toEqual([monthsAgo(2), monthsAgo(1)]);

    const res = await json<{
      correctiveAction: {
        id: string;
        ref: string;
        source: string;
        clauseId: string;
        raisedOn: string;
        dueOn: string;
        nonconformity: string;
      };
      objective: Objective & { standing: { correctiveActionRef: string | null } };
    }>(raise(), 201);
    expect(res.correctiveAction).toMatchObject({
      ref: "CA-0001",
      source: "other",
      clauseId: "iso9001-6.2",
      raisedOn: day(0),
      dueOn: day(30),
    });
    expect(res.correctiveAction.nonconformity).toContain(
      `missed its target 2 months running: ${monthsAgo(2)} at 91%, ${monthsAgo(1)} at 88%.`,
    );
    expect(res.correctiveAction.nonconformity).toContain(`${monthsAgo(1)}: two late POs`);
    expect(res.objective.standing.correctiveActionRef).toBe("CA-0001");
    expect(res.objective.results.at(-1)).toMatchObject({ correctiveActionRef: "CA-0001" });

    // A second press is refused while CA-0001 exists, and a corrected figure keeps the link.
    expect((await raise()).status).toBe(409);
    const fixed = await json<Objective>(setResult(t, o.id, monthsAgo(1), 89));
    expect(fixed.results.at(-1)?.correctiveActionRef).toBe("CA-0001");

    // Viewers cannot raise one; another org cannot reach the objective.
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await raise(viewer.id)).status).toBe(403);
    const other = await setupTenant();
    const cross = await api(path(other, `/quality-objectives/${o.id}/corrective-action`), {
      method: "POST",
      as: other.userId,
      json: {},
    });
    expect(cross.status).toBe(404);

    // Deleting the action frees the run to raise a new one.
    const del = await api(path(t, `/corrective-actions/${res.correctiveAction.id}`), {
      method: "DELETE",
      as: t.userId,
    });
    expect(del.status).toBe(200);
    const again = await json<{ correctiveAction: { ref: string } }>(raise(), 201);
    expect(again.correctiveAction.ref).toBe("CA-0001");
  });

  it("fills an objective's months from the NCR log and refuses typed results on it", async () => {
    const t = await setupTenant();
    const ncr = (foundOn: string, quantity: number, costCents: number | null) =>
      json<{ id: string }>(
        api(path(t, "/ncrs"), {
          method: "POST",
          as: t.userId,
          json: {
            foundOn,
            source: "in_process",
            partNumber: "BRKT-114",
            partRev: "C",
            jobRef: "J5512",
            quantity,
            description: "Bore undersize",
            containment: "Tagged red",
            costCents,
          },
        }),
        201,
      );
    await ncr(`${monthsAgo(2)}-10`, 6, 12_050);
    await ncr(`${monthsAgo(2)}-20`, 4, null);
    const late = await ncr(`${monthsAgo(1)}-05`, 2, 3_000);
    // This month's NCR does not fill a month that has not ended.
    await ncr(day(0), 9, 99_900);

    const o = await json<Objective & { feed: string }>(
      create(
        t,
        body({
          title: "Scrap cost",
          measure: "Cost on NCRs",
          unit: "",
          direction: "at_most",
          target: 100,
          feed: "ncr_cost",
        }),
      ),
      201,
    );
    expect(o.feed).toBe("ncr_cost");
    expect(o.results.map((r) => [r.month, r.value])).toEqual([
      [monthsAgo(3), 0],
      [monthsAgo(2), 120.5],
      [monthsAgo(1), 30],
    ]);
    expect(o.results[1]?.note).toContain("1 with no cost recorded");
    expect(o.standing).toMatchObject({ met: 2, recorded: 3, missing: [] });

    // Typed results are refused while the log fills it.
    expect((await setResult(t, o.id, monthsAgo(1), 5)).status).toBe(409);
    expect(
      (
        await api(path(t, `/quality-objectives/${o.id}/results/${monthsAgo(1)}`), {
          method: "DELETE",
          as: t.userId,
        })
      ).status,
    ).toBe(409);

    // An NCR edited in the log shows on the next read.
    await json(
      api(path(t, `/ncrs/${late.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { costCents: 25_000 },
      }),
    );
    const after = (await list(t)).items.find((x) => x.id === o.id);
    expect(after?.results.at(-1)?.value).toBe(250);

    // Two months over the ceiling: a corrective action can be raised on the log's figures.
    const ca = await json<{ correctiveAction: { ref: string } }>(
      api(path(t, `/quality-objectives/${o.id}/corrective-action`), {
        method: "POST",
        as: t.userId,
        json: {},
      }),
      201,
    );
    const linked = (await list(t)).items.find((x) => x.id === o.id);
    expect(linked?.results.at(-1)?.correctiveActionRef).toBe(ca.correctiveAction.ref);

    // The management review reads the log's figures.
    const review = await json<{ facts: Record<string, string[]> }>(
      api(path(t, "/reviews"), { method: "POST", as: t.userId, json: { heldOn: day(0) } }),
      201,
    );
    expect(review.facts.objectives?.join(" ")).toContain("latest " + monthsAgo(1) + " at 250");

    // Counting pieces instead rewrites the months; back to typed keeps them and allows typing.
    const pieces = await json<Objective>(
      api(path(t, `/quality-objectives/${o.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { feed: "ncr_pieces" },
      }),
    );
    expect(pieces.results.map((r) => r.value)).toEqual([0, 10, 2]);
    const typed = await json<Objective>(
      api(path(t, `/quality-objectives/${o.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { feed: "manual" },
      }),
    );
    expect(typed.results.map((r) => r.value)).toEqual([0, 10, 2]);
    await json(setResult(t, o.id, monthsAgo(1), 3));
  });

  it("fills an objective's months from the gauge list: calibrations on time and out of tolerance", async () => {
    const t = await setupTenant();
    const g = await json<{ id: string }>(
      api(path(t, "/gauges"), {
        method: "POST",
        as: t.userId,
        json: {
          tag: "MIC-3",
          description: "0-1 in micrometer",
          kind: "micrometer",
          intervalMonths: 1,
        },
      }),
      201,
    );
    const calibrate = (calibratedOn: string, asFound = "in_tolerance") =>
      json(
        api(path(t, `/gauges/${g.id}/calibrations`), {
          method: "POST",
          as: t.userId,
          json: {
            calibratedOn,
            performer: "in_house",
            performedBy: "Dana",
            asFound,
            asLeft: asFound === "in_tolerance" ? "returned" : "adjusted",
            traceability: "Gauge blocks S/N 4471",
          },
        }),
        201,
      );
    // Due a month after the first calibration, done two days early (out of tolerance), then due
    // again last month and never done while the gauge stays in use.
    await calibrate(`${monthsAgo(3)}-05`);
    await calibrate(`${monthsAgo(2)}-03`, "out_of_tolerance");

    const onTime = await json<Objective & { feed: string }>(
      create(t, body({ title: "Gauges calibrated on time", target: 100, feed: "cal_on_time" })),
      201,
    );
    expect(onTime.results.map((r) => [r.month, r.value])).toEqual([
      [monthsAgo(3), 100],
      [monthsAgo(2), 100],
      [monthsAgo(1), 0],
    ]);
    expect(onTime.results[0]?.note).toBe(
      "From the gauge list: no calibrations fell due this month.",
    );
    expect(onTime.results[2]?.note).toContain(`late: MIC-3 (due ${monthsAgo(1)}-03)`);

    const oot = await json<Objective>(
      create(
        t,
        body({
          title: "Gauges found out of tolerance",
          unit: "gauges",
          direction: "at_most",
          target: 0,
          feed: "cal_out_of_tolerance",
        }),
      ),
      201,
    );
    expect(oot.results.map((r) => r.value)).toEqual([0, 1, 0]);

    // Typed results are refused, and the message names the gauge list.
    const refused = await setResult(t, onTime.id, monthsAgo(1), 100);
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain("the gauge list");

    // Taking the gauge out of use leaves the missed due date out (the list cannot say which came first).
    await json(
      api(path(t, `/gauges/${g.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { status: "retired", intervalMonths: null },
      }),
    );
    const after = (await list(t)).items.find((x) => x.id === onTime.id);
    expect(after?.results.at(-1)?.value).toBe(100);
  });

  it("validates the body", async () => {
    const t = await setupTenant();
    expect((await create(t, body({ title: "" }))).status).toBe(400);
    expect((await create(t, body({ direction: "about" }))).status).toBe(400);
    expect((await create(t, body({ startMonth: "2026-13" }))).status).toBe(400);
    expect((await create(t, body({ target: "95" }))).status).toBe(400);
    expect((await create(t, body({ feed: "erp" }))).status).toBe(400);
  });

  it("is readable on every plan; recording needs Level 2 + Quality", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      await list(t);
      const res = await create(t, body());
      expect(res.status).toBe(402);
      expect(await res.text()).toContain("needs the Level 2 + Quality plan");
    }
  });

  it("lets viewers read but not write, and keeps tenants apart", async () => {
    const t = await setupTenant();
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const o = await json<Objective>(create(t, body()), 201);
    expect((await list(t, viewer.id)).items).toHaveLength(1);
    expect((await create(t, body(), viewer.id)).status).toBe(403);
    expect((await setResult(t, o.id, monthsAgo(1), 90, viewer.id)).status).toBe(403);

    const other = await setupTenant();
    expect((await list(other)).items).toEqual([]);
    expect((await setResult(other, o.id, monthsAgo(1), 90)).status).toBe(404);
    const peek = await api(`/api/orgs/${t.orgId}/quality-objectives`, { as: other.userId });
    expect(peek.status).toBe(404);
  });
});
