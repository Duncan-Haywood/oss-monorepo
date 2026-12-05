// The sample rate card (shared/sample-rate-card.ts, services/ratecard/sample.ts): a shop with an
// empty rate card adds made-up rows in one step; the sample RFQ opened before it is matched to them;
// an edit makes a row the shop's own; retiring takes only the rows still on a sample rate.
import type { QuoteDetailDto, RateCardDto, RfqDetailDto } from "@shared/api";
import type { GettingStarted } from "@shared/getting-started";
import { describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const addSample = (t: Tenant, as = t.userId) =>
  api(t.path("/rate-card/sample"), { method: "POST", as });
const card = (t: Tenant, as = t.userId) => json<RateCardDto>(api(t.path("/rate-card"), { as }));

describe("sample rate card", () => {
  it("adds flagged machines, materials and finishes to an empty card, once", async () => {
    const t = await setupTenant();
    const added = await json<{ machines: number; materials: number; finishingOps: number }>(
      addSample(t),
      201,
    );
    expect(added).toMatchObject({ machines: 2, materials: 2, finishingOps: 2, rematched: 0 });
    // Sample rows are not the shop's card: the checklist's rate-card step stays open.
    const g = await json<GettingStarted>(api(t.path("/getting-started"), { as: t.userId }));
    expect(g.steps.find((x) => x.key === "rate-card")?.done).toBe(false);
    const c = await card(t);
    expect(c.machines.map((m) => [m.name, m.isSample])).toEqual([
      ["3-axis mill", true],
      ["CNC lathe", true],
    ]);
    expect(c.materials.map((m) => m.name)).toEqual(["303 stainless bar", "6061-T6 aluminum plate"]);
    expect(c.materials.every((m) => m.isSample && m.densityLbPerIn3)).toBe(true);
    expect(c.finishingOps.map((f) => f.name)).toEqual(["Clear anodize Type II", "Passivate"]);

    // Asking again is refused: the card is no longer empty.
    const again = await addSample(t);
    expect(again.status).toBe(409);
  });

  it("is refused once the shop has its own machines or materials", async () => {
    const t = await setupTenant();
    await seedRateCard(t);
    const res = await addSample(t);
    expect(res.status).toBe(409);
    expect((await card(t)).machines.some((m) => m.isSample)).toBe(false);
  });

  it("matches the sample RFQ's parts that an empty card left unmatched", async () => {
    const t = await setupTenant();
    const rfq = await json<RfqDetailDto>(
      api(t.path("/rfqs/sample"), { method: "POST", as: t.userId }),
      201,
    );
    expect(rfq.parts.every((p) => p.materialId === null)).toBe(true);
    const added = await json<{ rematched: number }>(addSample(t), 201);
    expect(added.rematched).toBe(2);
    const c = await card(t);
    const byName = new Map([...c.materials, ...c.finishingOps].map((r) => [r.name, r.id] as const));
    const after = await json<RfqDetailDto>(api(t.path(`/rfqs/${rfq.id}`), { as: t.userId }));
    const [bracket, spacer] = after.parts;
    expect(bracket?.materialId).toBe(byName.get("6061-T6 aluminum plate"));
    expect(bracket?.finishingOpIds).toEqual([byName.get("Clear anodize Type II")]);
    expect(spacer?.materialId).toBe(byName.get("303 stainless bar"));
    expect(spacer?.finishingOpIds).toEqual([byName.get("Passivate")]);
  });

  it("an edit makes a row the shop's own; retiring takes only the rows left on sample rates", async () => {
    const t = await setupTenant();
    await json(addSample(t), 201);
    const c = await card(t);
    const mill = c.machines.find((m) => m.name === "3-axis mill");
    const alu = c.materials.find((m) => m.name.startsWith("6061"));
    const lathe = c.machines.find((m) => m.name === "CNC lathe");
    if (!mill || !alu || !lathe) throw new Error("sample rows missing");
    await json(
      api(t.path(`/rate-card/machines/${mill.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { hourlyRateCents: 12_500 },
      }),
    );
    // Confirming a price with the supplier also makes it the shop's.
    await json(
      api(t.path("/rate-card/materials/confirm-prices"), {
        method: "POST",
        as: t.userId,
        json: { materialIds: [alu.id] },
      }),
    );
    // Retiring one row by hand keeps its flag (it is still a sample, just retired).
    await json(api(t.path(`/rate-card/machines/${lathe.id}`), { method: "DELETE", as: t.userId }));
    const mid = await card(t);
    // The getting-started checklist counts the edited mill and the confirmed aluminum, not the rest.
    const g = await json<GettingStarted>(api(t.path("/getting-started"), { as: t.userId }));
    expect(g.steps.find((x) => x.key === "rate-card")?.done).toBe(true);
    expect(mid.machines.find((m) => m.id === mill.id)?.isSample).toBe(false);
    expect(mid.materials.find((m) => m.id === alu.id)?.isSample).toBe(false);
    expect(mid.machines.find((m) => m.id === lathe.id)).toMatchObject({
      isSample: true,
      active: false,
    });

    const res = await json<{ retired: number }>(
      api(t.path("/rate-card/sample"), { method: "DELETE", as: t.userId }),
    );
    // Left on sample rates and active: the stainless and both finishes.
    expect(res.retired).toBe(3);
    const end = await card(t);
    expect(end.machines.find((m) => m.id === mill.id)?.active).toBe(true);
    expect(end.materials.find((m) => m.id === alu.id)?.active).toBe(true);
    expect(end.materials.find((m) => m.name === "303 stainless bar")?.active).toBe(false);
    expect(end.finishingOps.every((f) => !f.active)).toBe(true);
  });

  it("is for admins: an estimator cannot add or retire it; other shops are untouched", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    const estimator = await addMember(t.orgId, "estimator");
    expect((await addSample(t, estimator)).status).toBe(403);
    expect(
      (await api(t.path("/rate-card/sample"), { method: "DELETE", as: estimator })).status,
    ).toBe(403);
    // Another shop's user cannot reach this shop's card (not found, as for any other shop's route).
    expect((await addSample(t, other.userId)).status).toBe(404);
    await json(addSample(other), 201);
    expect((await card(t)).machines).toHaveLength(0);
    await json(api(t.path("/rate-card/sample"), { method: "DELETE", as: t.userId }));
    expect((await card(other)).machines.every((m) => m.active)).toBe(true);
  });

  it("a quote from the sample RFQ prices with nothing typed: sample blanks and cycle times", async () => {
    const t = await setupTenant();
    await json(addSample(t), 201);
    const rfq = await json<RfqDetailDto>(
      api(t.path("/rfqs/sample"), { method: "POST", as: t.userId }),
      201,
    );
    for (const p of rfq.parts) {
      await json(
        api(t.path(`/rfqs/${rfq.id}/parts/${p.id}`), {
          method: "PATCH",
          as: t.userId,
          json: { confirmed: true },
        }),
      );
    }
    const c = await card(t);
    const mill = c.machines.find((m) => m.name === "3-axis mill");
    const lathe = c.machines.find((m) => m.name === "CNC lathe");
    const q = await json<QuoteDetailDto>(
      api(t.path("/quotes"), { method: "POST", as: t.userId, json: { rfqId: rfq.id } }),
      201,
    );
    const [bracket, spacer] = q.lines;
    expect(bracket?.inputs.material?.blank).toMatchObject({ shape: "rect", thicknessIn: 0.5 });
    expect(bracket?.inputs.operations.map((o) => o.machineId)).toEqual([mill?.id, mill?.id]);
    expect(spacer?.inputs.operations.map((o) => o.machineId)).toEqual([lathe?.id]);
    for (const line of q.lines) {
      expect(line.issues).toEqual([]);
      expect(line.breaks?.length).toBeGreaterThan(0);
      for (const o of line.inputs.operations) {
        expect(o.cycleMinutesPerPart).toBeGreaterThan(0);
        expect(o.label).toContain("sample time");
      }
    }
    expect(q.headlineTotalCents).toBeGreaterThan(0);

    // The sample machines run one 8-hour shift, so the lead time is planned, not "set its hours".
    // By hand (setup + cycle x qty on the one machine each part uses, rounded up to whole days):
    //  bracket 10: 90 + 11 x 10 = 200 min = 3.33 h -> day 1; 50: 640 min = 10.67 h -> day 2;
    //          100: 1,190 min = 19.83 h -> day 3.  spacer 250: 45 + 1.5 x 250 = 420 min = 7 h -> day 1.
    const lead = await json<{
      lines: { breaks: { workingDays: number | null }[] }[];
    }>(api(t.path(`/quotes/${q.id}/lead-time`), { as: t.userId }));
    expect(lead.lines.map((l) => l.breaks.map((b) => b.workingDays))).toEqual([[1, 2, 3], [1]]);
  });

  it("a real RFQ's quote gets no sample operations", async () => {
    const t = await setupTenant();
    await json(addSample(t), 201);
    const rfq = await json<RfqDetailDto>(
      api(t.path("/rfqs"), {
        method: "POST",
        as: t.userId,
        json: { bodyText: "Please quote." },
      }),
      201,
    );
    await json<RfqDetailDto>(
      api(t.path(`/rfqs/${rfq.id}/parts`), {
        method: "POST",
        as: t.userId,
        json: { partNumber: "SMP-1001", revision: null, quantities: [10], confirmed: true },
      }),
      201,
    );
    const q = await json<QuoteDetailDto>(
      api(t.path("/quotes"), { method: "POST", as: t.userId, json: { rfqId: rfq.id } }),
      201,
    );
    expect(q.lines[0]?.inputs.operations).toEqual([]);
  });
});
