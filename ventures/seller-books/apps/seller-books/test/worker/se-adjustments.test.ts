// Self-employed health insurance and retirement contributions: saved with the year's estimated-tax figures
// (owner and admin only), taken off the estimate's AGI and QBI, and off the Schedule C worksheet's Form 8995
// line 2; a viewer's worksheet leaves them out like the wages.
import { member } from "@worker/db/schema";
import { describe, expect, it } from "vitest";
import { api, createTestUser, json, setupTenant, testDb } from "./helpers";

type Ws = { form8995: { lines: { line: string; amountCents: number; note?: string }[] } };
type Est = {
  projected: { qbi: number; seHealthInsurance: number; seRetirement: number; agi: number } | null;
  warnings: string[];
};

const settings = {
  filing: "single",
  wages: 0,
  otherIncome: 0,
  withholding: 0,
  priorYearTax: null,
  priorAgiOver150k: false,
  mileageRate: null,
  qbiLossCarryforward: 0,
  seHealthInsurance: 3000,
  seRetirement: 2000,
  paid: [0, 0, 0, 0],
};

async function shopWithOneSale() {
  const { userId, orgId } = await setupTenant();
  // 2026: one $20,000 sale with no cost. SE base 18,470; tax 2,825.91; half 1,412.96 (1,412.955).
  const sale = await api(`/api/orgs/${orgId}/sales`, {
    method: "POST",
    as: userId,
    json: { date: "2026-02-10", title: "Mid-century credenza lot", itemCents: 2_000_000 },
  });
  expect(sale.status).toBe(201);
  return { userId, orgId };
}

const line2 = async (as: string, orgId: string) =>
  json<Ws>(await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026`, { as })).then((w) =>
    w.form8995.lines.find((l) => l.line === "2"),
  );

describe("self-employed health insurance and retirement contributions", () => {
  it("are saved, come off the worksheet's Form 8995 line 2, and stay hidden from a viewer", async () => {
    const { userId, orgId } = await shopWithOneSale();
    // Nothing saved: line 2 is 20,000 - 1,412.96 = 18,587.04.
    expect((await line2(userId, orgId))?.amountCents).toBe(1_858_704);

    const put = await api(`/api/orgs/${orgId}/reports/estimated-tax/settings/2026`, {
      method: "PUT",
      as: userId,
      json: settings,
    });
    expect(put.status).toBe(200);
    const got = await json<{ settings: { seHealthInsurance: number; seRetirement: number } }>(
      await api(`/api/orgs/${orgId}/reports/estimated-tax/settings/2026`, { as: userId }),
    );
    expect(got.settings).toMatchObject({ seHealthInsurance: 3000, seRetirement: 2000 });

    // Saved: 18,587.04 - 3,000 - 2,000 = 13,587.04.
    const owner = await line2(userId, orgId);
    expect(owner?.amountCents).toBe(1_358_704);
    expect(owner?.note).toMatch(/Less \$3,000\.00 self-employed health insurance and \$2,000\.00/);

    const viewer = await createTestUser();
    await testDb()
      .insert(member)
      .values({
        id: `mem_v_${viewer.id}`,
        organizationId: orgId,
        userId: viewer.id,
        role: "viewer",
      });
    const seen = await line2(viewer.id, orgId);
    expect(seen?.amountCents).toBe(1_858_704);
    expect(JSON.stringify(seen)).not.toMatch(/3,000\.00/);
  });

  it("come off the estimate's AGI and QBI", async () => {
    const { userId, orgId } = await shopWithOneSale();
    const post = (extra: Record<string, unknown>) =>
      api(`/api/orgs/${orgId}/reports/estimated-tax`, {
        method: "POST",
        as: userId,
        json: { year: 2026, asOf: "2026-12-31", ...extra },
      }).then((r) => json<Est>(r));
    const none = await post({});
    const with_ = await post({ seHealthInsurance: 3000, seRetirement: 2000 });
    expect(none.projected?.qbi).toBe(1_858_704);
    expect(with_.projected?.qbi).toBe(1_358_704);
    expect(with_.projected).toMatchObject({ seHealthInsurance: 300_000, seRetirement: 200_000 });
    expect((none.projected?.agi ?? 0) - (with_.projected?.agi ?? 0)).toBe(500_000);

    const bad = await api(`/api/orgs/${orgId}/reports/estimated-tax`, {
      method: "POST",
      as: userId,
      json: { year: 2026, seRetirement: -1 },
    });
    expect(bad.status).toBe(400);
  });
});
