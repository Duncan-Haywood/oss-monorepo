// Self-employed health insurance and retirement contributions saved with the estimated-tax figures: the
// settings round-trip, the estimate POST, and Form 8995 line 2 on the Schedule C worksheet, kept from a
// viewer like the other saved figures.
import { member } from "@worker/db/schema";
import { describe, expect, it } from "vitest";
import { api, createTestUser, json, setupTenant, testDb } from "./helpers";

const FIGURES = {
  filing: "single",
  wages: 0,
  otherIncome: 0,
  withholding: 0,
  priorYearTax: null,
  priorAgiOver150k: false,
  mileageRate: null,
  paid: [0, 0, 0, 0],
};

async function saleIn2026(userId: string, orgId: string) {
  // One $20,000 sale with no cost: line 31 is $20,000; SE tax $2,825.91, half $1,412.96.
  const sale = await api(`/api/orgs/${orgId}/sales`, {
    method: "POST",
    as: userId,
    json: { date: "2026-02-10", title: "Mid-century credenza lot", itemCents: 2_000_000 },
  });
  expect(sale.status).toBe(201);
}

type Ws = { form8995: { lines: { line: string; amountCents: number; note?: string }[] } };
const line2 = async (as: string, orgId: string) => {
  const w = await json<Ws>(await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026`, { as }));
  return w.form8995.lines.find((l) => l.line === "2");
};

describe("self-employed health insurance and retirement contributions", () => {
  it("saves them per year, and figures saved without them read as none", async () => {
    const { userId, orgId } = await setupTenant();
    const path = `/api/orgs/${orgId}/reports/estimated-tax/settings/2026`;
    const old = await api(path, { method: "PUT", as: userId, json: FIGURES });
    expect(old.status).toBe(200);
    expect(
      (await json<{ settings: unknown }>(await api(path, { as: userId }))).settings,
    ).toMatchObject({
      seHealthInsurance: 0,
      seRetirement: 0,
    });
    const put = await api(path, {
      method: "PUT",
      as: userId,
      json: { ...FIGURES, seHealthInsurance: 6000.5, seRetirement: 4000 },
    });
    expect(put.status).toBe(200);
    expect(
      (await json<{ settings: unknown }>(await api(path, { as: userId }))).settings,
    ).toMatchObject({
      seHealthInsurance: 6000.5,
      seRetirement: 4000,
    });
    const bad = await api(path, {
      method: "PUT",
      as: userId,
      json: { ...FIGURES, seRetirement: -1 },
    });
    expect(bad.status).toBe(400);
  });

  it("takes them off the estimate's AGI and QBI", async () => {
    const { userId, orgId } = await setupTenant();
    await saleIn2026(userId, orgId);
    type Est = {
      projected: {
        agi: number;
        qbi: number;
        adjustments: { retirement: number; healthInsurance: number; limited: boolean };
      };
      warnings: string[];
    };
    const post = (extra: Record<string, unknown>) =>
      api(`/api/orgs/${orgId}/reports/estimated-tax`, {
        method: "POST",
        as: userId,
        json: { year: 2026, asOf: "2026-12-31", ...extra },
      }).then((r) => json<Est>(r));
    const without = await post({});
    const withThem = await post({ seHealthInsurance: 6000, seRetirement: 4000 });
    expect(without.projected.adjustments).toEqual({
      retirement: 0,
      healthInsurance: 0,
      limited: false,
    });
    expect(withThem.projected.adjustments).toEqual({
      retirement: 400_000,
      healthInsurance: 600_000,
      limited: false,
    });
    // 20,000 - 1,412.96 = 18,587.04, less 10,000.
    expect(withThem.projected.qbi).toBe(858_704);
    expect(without.projected.agi - withThem.projected.agi).toBe(1_000_000);
    expect(withThem.warnings.join(" ")).toMatch(/do not lower self-employment tax/);
  });

  it("puts them on Form 8995 line 2 for the owner, not for a viewer", async () => {
    const { userId, orgId } = await setupTenant();
    await saleIn2026(userId, orgId);
    expect((await line2(userId, orgId))?.amountCents).toBe(1_858_704);
    await api(`/api/orgs/${orgId}/reports/estimated-tax/settings/2026`, {
      method: "PUT",
      as: userId,
      json: { ...FIGURES, seHealthInsurance: 6123, seRetirement: 4000 },
    });
    const owner = await line2(userId, orgId);
    expect(owner?.amountCents).toBe(1_858_704 - 1_012_300);
    expect(owner?.note).toMatch(/\$6,123\.00 of self-employed health insurance/);
    const csv = await (
      await api(`/api/orgs/${orgId}/reports/schedule-c.csv?year=2026`, { as: userId })
    ).text();
    expect(csv).toMatch(/8995,2,[^\n]*,8464\.04/);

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
    expect(seen?.note).toMatch(/seen only by owners and admins/);
    const ws = await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026`, { as: viewer.id });
    expect(await ws.text()).not.toMatch(/6,?123/);
  });

  it("reads no other shop's saved figures", async () => {
    const a = await setupTenant();
    await api(`/api/orgs/${a.orgId}/reports/estimated-tax/settings/2026`, {
      method: "PUT",
      as: a.userId,
      json: { ...FIGURES, seHealthInsurance: 6123 },
    });
    const b = await setupTenant();
    await saleIn2026(b.userId, b.orgId);
    expect((await line2(b.userId, b.orgId))?.amountCents).toBe(1_858_704);
    const cross = await api(`/api/orgs/${a.orgId}/reports/estimated-tax/settings/2026`, {
      as: b.userId,
    });
    expect([403, 404]).toContain(cross.status);
  });
});
